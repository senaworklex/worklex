"""
import_project_dictionaries.py - Carga masiva e idempotente de los 3 diccionarios oficiales SENA
(ADSO, Mecánica Industrial y Producción Multimedia) desde el paquete ZIP o directorio extraído
hacia SeaweedFS/MinIO S3 y PostgreSQL.

Garantías:
1. Idempotente en PostgreSQL (sin duplicados por programa/término, búsqueda insensible a mayúsculas).
2. Idempotente en MinIO (claves canónicas planas con prefijo por programa `adso_`, `mecanica_`,
   `multimedia_` evitando colisiones entre programas y omitiendo resubidas idénticas salvo --force-upload).
3. Conversión automática de formatos no estándar (p. ej. AVIF sin extensión -> PNG) vía Pillow.
4. Vinculación exacta de audios e imágenes tolerando tildes, numeración y errores tipográficos conocidos.
5. Limpieza automática de directorios temporales si se suministra un archivo `.zip`.
"""

from __future__ import annotations

import io
import logging
import mimetypes
import os
import re
import shutil
import tempfile
import unicodedata
import zipfile
from collections import Counter
from pathlib import Path
from typing import Dict, List, Optional, Set, Tuple

import openpyxl
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from users.Models.modelsSENA import DigitalDictionary, Subject
from users.dictionary_catalog_meta import (
    ADSO_SPANISH_TRANSLATIONS,
    MECANICA_METADATA,
    infer_multimedia_level,
)
from users.dictionary_programs import PROGRAM_NAMES
from users.services.storage_service import StorageService

logger = logging.getLogger(__name__)

AUDIO_EXTS = {'.mp3', '.wav', '.ogg', '.m4a'}
IMAGE_EXTS = {'.png', '.jpg', '.jpeg', '.jfif', '.webp', '.gif', '.avif', ''}
COMPETENCES_CYCLE = ['Reading', 'Speaking', 'Grammar', 'Writing']

PROGRAM_CONFIG = {
    'ADSO': {
        'subject_id': 'ADSO',
        'subject_description': PROGRAM_NAMES['ADSO'],
        'program_name': PROGRAM_NAMES['ADSO'],
        'prefix': 'adso',
    },
    'MECANICA': {
        'subject_id': 'MECANICA',
        'subject_description': PROGRAM_NAMES['MECANICA'],
        'program_name': PROGRAM_NAMES['MECANICA'],
        'prefix': 'mecanica',
    },
    'MULTIMEDIA': {
        'subject_id': 'MULTIMEDIA',
        'subject_description': PROGRAM_NAMES['MULTIMEDIA'],
        'program_name': PROGRAM_NAMES['MULTIMEDIA'],
        'prefix': 'multimedia',
    },
}

# Alias explícitos para resolver discrepancias/errores tipográficos del paquete fuente
ADSO_AUDIO_ALIASES = {
    'api': 'apiasystemcommunicationinterface',
    'ide': 'idedevelopmentenvironment',
    'uml': 'umlmodelinglanguageforsystems',
}
ADSO_IMAGE_ALIASES = {
    'feature': 'features',
}

MECANICA_AUDIO_ALIASES = {
    'circuitopencircuit': 'circuit',
    'scantoolobdiiscanner': 'scantool',
    'armexcavatorarm': 'excavatorarm',
    'intakemanifold': 'intakemainfold',
    'diaphragm': 'diaphgram',
}
MECANICA_IMAGE_ALIASES = {
    'clutchplate': 'cluctchplate',
    'pressureregulator': 'powertrainpresureregulator',
    'hydrauliccylinder': 'hydrauliccilinder',
    'valveblock': 'valvebloock',
    'coolingjacket': 'coolignjacket',
    'oildipsticktube': 'oildispticktube',
    'intakemanifold': 'intakemainfold',
    'diaphragm': 'diaphgram',
}

MULTIMEDIA_IMAGE_ALIASES = {
    'coatedpaper': 'coaterpaper',
    'foilstamping': 'foilstamp',
    'userinterfaceui': 'interfazdelusuario',
    'userexperienceux': 'userexperience',
    'ctacalltoaction': 'calltoaction',
    'hoverstate': 'hoversatate',
    'squashandstretch': 'squashandstrech',
    'visualeffectsvfx': 'visualeffects',
}


def strip_accents(text: str) -> str:
    return ''.join(
        c for c in unicodedata.normalize('NFKD', str(text))
        if not unicodedata.combining(c)
    )


def norm_key(text: str) -> str:
    cleaned = strip_accents(text).lower().strip()
    cleaned = re.sub(r'^\d+\.?\s*', '', cleaned)
    return re.sub(r'[^a-z0-9]', '', cleaned)


def slugify_ascii(text: str) -> str:
    cleaned = strip_accents(text).lower().strip()
    cleaned = re.sub(r'[^a-z0-9]+', '_', cleaned)
    return cleaned.strip('_')


def prepare_image_payload(file_path: Path) -> Tuple[bytes, str, str]:
    """
    Lee una imagen física y garantiza formato/extensión web-estándar:
    - AVIF o archivos sin extensión se convierten a PNG vía Pillow.
    - .jfif / .jpeg se normalizan a .jpg (image/jpeg).
    Retorna (bytes, target_ext, content_type).
    """
    raw = file_path.read_bytes()
    ext = file_path.suffix.lower()

    # Detectar AVIF o archivos sin extensión por cabecera mágica
    is_avif = (len(raw) >= 12 and raw[4:12] == b'ftypavif') or ext == '.avif'
    if is_avif or not ext:
        from PIL import Image
        with Image.open(io.BytesIO(raw)) as img:
            img.load()
            buf = io.BytesIO()
            if img.mode not in ('RGB', 'RGBA'):
                has_alpha = 'A' in img.getbands() or 'transparency' in img.info
                img = img.convert('RGBA' if has_alpha else 'RGB')
            img.save(buf, format='PNG', optimize=True)
            return buf.getvalue(), '.png', 'image/png'

    if ext in ('.jfif', '.jpeg', '.jpg'):
        return raw, '.jpg', 'image/jpeg'
    if ext == '.png':
        return raw, '.png', 'image/png'
    if ext == '.webp':
        return raw, '.webp', 'image/webp'
    if ext == '.gif':
        return raw, '.gif', 'image/gif'

    guessed, _ = mimetypes.guess_type(str(file_path))
    return raw, ext, guessed or 'image/png'


class Command(BaseCommand):
    help = (
        "Importa de forma idempotente los 3 diccionarios SENA (ADSO, Mecánica, Multimedia) "
        "y sus audios/imágenes desde un archivo ZIP o carpeta extraída hacia MinIO y PostgreSQL."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--source',
            type=str,
            required=True,
            help='Ruta al archivo .zip o directorio raíz extraído que contiene ADSO, MECÁNICA y MULTIMEDIA.',
        )
        parser.add_argument(
            '--programs',
            type=str,
            default='all',
            help='Programas a importar separados por coma: ADSO,MECANICA,MULTIMEDIA o all (predeterminado).',
        )
        parser.add_argument(
            '--prune-stale',
            action='store_true',
            help='Elimina términos obsoletos (semillas sintéticas previas) del programa que no estén en el Excel oficial.',
        )
        parser.add_argument(
            '--force-upload',
            action='store_true',
            help='Fuerza la resubida de todos los objetos a MinIO aunque ya existan con igual tamaño.',
        )
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Analiza e informa el emparejamiento sin modificar MinIO ni PostgreSQL.',
        )

    def handle(self, *args, **options):
        source_path = Path(options['source']).expanduser().resolve()
        if not source_path.exists():
            raise CommandError(f"La ruta origen no existe: {source_path}")

        raw_programs = options['programs'].strip().upper()
        if raw_programs == 'ALL':
            selected_programs = ['ADSO', 'MECANICA', 'MULTIMEDIA']
        else:
            selected_programs = [p.strip() for p in raw_programs.split(',') if p.strip()]
            invalid = [p for p in selected_programs if p not in PROGRAM_CONFIG]
            if invalid:
                raise CommandError(f"Programas inválidos: {invalid}. Usa ADSO, MECANICA, MULTIMEDIA o all.")

        prune_stale = bool(options['prune_stale'])
        force_upload = bool(options['force_upload'])
        dry_run = bool(options['dry_run'])

        temp_extract_dir: Optional[Path] = None
        try:
            if source_path.is_file() and source_path.suffix.lower() == '.zip':
                temp_extract_dir = Path(tempfile.mkdtemp(prefix='worklex_dict_import_'))
                self.stdout.write(f"Extrayendo paquete ZIP temporalmente en {temp_extract_dir}...")
                with zipfile.ZipFile(source_path, 'r') as zf:
                    zf.extractall(temp_extract_dir)
                work_root = self._locate_package_root(temp_extract_dir)
            else:
                work_root = self._locate_package_root(source_path)

            self.stdout.write(self.style.MIGRATE_HEADING(
                f"=== IMPORTACIÓN IDEMPOTENTE DE DICCIONARIOS WORKLEX ({', '.join(selected_programs)}) ==="
            ))
            self.stdout.write(f"Origen detectado: {work_root}")
            if dry_run:
                self.stdout.write(self.style.WARNING("[DRY-RUN] No se realizarán escrituras en MinIO ni PostgreSQL."))

            s3_client = None
            existing_audio_sizes: Dict[str, int] = {}
            existing_image_sizes: Dict[str, int] = {}
            if not dry_run:
                StorageService.ensure_all_buckets()
                s3_client = StorageService.get_client()
                existing_audio_sizes = self._list_bucket_sizes(s3_client, 'dictionary-audios')
                existing_image_sizes = self._list_bucket_sizes(s3_client, 'dictionary-images')
                self.stdout.write(
                    f"Estado inicial MinIO: {len(existing_audio_sizes)} audios, {len(existing_image_sizes)} imágenes."
                )

            program_dirs = self._locate_program_dirs(work_root)

            for prog_key in selected_programs:
                prog_dir = program_dirs.get(prog_key)
                if not prog_dir:
                    self.stderr.write(self.style.ERROR(f"[{prog_key}] Carpeta no encontrada en {work_root}."))
                    continue
                self._import_program(
                    prog_key=prog_key,
                    prog_dir=prog_dir,
                    s3_client=s3_client,
                    existing_audio_sizes=existing_audio_sizes,
                    existing_image_sizes=existing_image_sizes,
                    prune_stale=prune_stale,
                    force_upload=force_upload,
                    dry_run=dry_run,
                )

            if not dry_run:
                StorageService._key_catalog.clear()
                StorageService._resolved_keys_cache.clear()
                total_db = DigitalDictionary.objects.count()
                self.stdout.write(self.style.SUCCESS(
                    f"\n=== IMPORTACIÓN COMPLETADA | Total registros en DigitalDictionary: {total_db} ==="
                ))
        finally:
            if temp_extract_dir and temp_extract_dir.exists():
                shutil.rmtree(temp_extract_dir, ignore_errors=True)
                self.stdout.write(f"Directorio temporal de extracción eliminado: {temp_extract_dir}")

    # ------------------------------------------------------------------
    # Descubrimiento de carpetas
    # ------------------------------------------------------------------

    def _locate_package_root(self, base: Path) -> Path:
        if self._locate_program_dirs(base):
            return base
        for child in base.iterdir():
            if child.is_dir() and self._locate_program_dirs(child):
                return child
        return base

    def _locate_program_dirs(self, root: Path) -> Dict[str, Path]:
        found: Dict[str, Path] = {}
        if not root.is_dir():
            return found
        for child in root.iterdir():
            if not child.is_dir():
                continue
            clean = strip_accents(child.name).upper()
            if 'ADSO' in clean:
                found['ADSO'] = child
            elif 'MECANIC' in clean:
                found['MECANICA'] = child
            elif 'MULTIMEDIA' in clean:
                found['MULTIMEDIA'] = child
        return found

    def _locate_subfolders(self, prog_dir: Path) -> Tuple[Optional[Path], Optional[Path], Optional[Path]]:
        sounds_dir = None
        images_dir = None
        excel_path = None
        for item in prog_dir.iterdir():
            clean = strip_accents(item.name).lower()
            if item.is_dir():
                if 'sonido' in clean or 'audio' in clean:
                    sounds_dir = item
                elif 'imag' in clean:
                    images_dir = item
                elif 'lista' in clean or 'palabr' in clean or 'palbr' in clean:
                    for sub in item.rglob('*.xlsx'):
                        if not sub.name.startswith('~$'):
                            excel_path = sub
                            break
            elif item.suffix.lower() == '.xlsx' and not item.name.startswith('~$'):
                excel_path = item
        if not excel_path:
            for sub in prog_dir.rglob('*.xlsx'):
                if not sub.name.startswith('~$'):
                    excel_path = sub
                    break
        return sounds_dir, images_dir, excel_path

    # ------------------------------------------------------------------
    # Indexación de archivos multimedia
    # ------------------------------------------------------------------

    def _index_audios(self, folder: Optional[Path]) -> Tuple[Dict[int, Path], Dict[str, Path]]:
        by_num: Dict[int, Path] = {}
        by_norm: Dict[str, Path] = {}
        if not folder or not folder.is_dir():
            return by_num, by_norm

        files = sorted(
            [p for p in folder.rglob('*') if p.is_file() and not p.name.startswith(('.', '~$'))],
            key=lambda p: (('(1)' in p.name or '(2)' in p.name), p.name.lower()),
        )
        for fp in files:
            if fp.suffix.lower() not in AUDIO_EXTS:
                continue
            stem = fp.stem.strip()
            # Numeración opcional al inicio: "145. ..." o "145 ..."
            m = re.match(r'^(\d+)\.?\s+(.+)$', stem)
            if not m:
                m = re.match(r'^(\d+)\.(.+)$', stem)
            if m:
                num = int(m.group(1))
                by_num.setdefault(num, fp)
                by_norm.setdefault(norm_key(m.group(2)), fp)
            nk = norm_key(stem)
            if nk:
                by_norm.setdefault(nk, fp)
        return by_num, by_norm

    def _index_images(self, folder: Optional[Path]) -> Tuple[Dict[int, Path], Dict[str, Path]]:
        by_num: Dict[int, Path] = {}
        by_norm: Dict[str, Path] = {}
        if not folder or not folder.is_dir():
            return by_num, by_norm

        # Preferir archivos sin sufijo duplicado "(1)" y sin versión secundaria " 2"/" 3"
        def sort_key(p: Path):
            n = p.name.lower()
            has_dup = '(1)' in n or '(2)' in n
            has_ver = bool(re.search(r'\s+[23]\.[^.]+$', n))
            return (has_dup, has_ver, n)

        files = sorted(
            [p for p in folder.rglob('*') if p.is_file() and not p.name.startswith(('.', '~$'))],
            key=sort_key,
        )
        for fp in files:
            ext = fp.suffix.lower()
            if ext not in IMAGE_EXTS:
                continue
            if ext == '.docx' or ext == '.xlsx':
                continue
            stem = fp.stem.strip()
            m = re.match(r'^(\d+)\.?\s+(.+)$', stem)
            if not m:
                m = re.match(r'^(\d+)\.(.+)$', stem)
            if m:
                num = int(m.group(1))
                by_num.setdefault(num, fp)
                clean_part = re.sub(r'\s+[23]$', '', m.group(2)).strip()
                by_norm.setdefault(norm_key(clean_part), fp)
            clean_stem = re.sub(r'\s+[23]$', '', stem).strip()
            nk = norm_key(clean_stem)
            if nk:
                by_norm.setdefault(nk, fp)
        return by_num, by_norm

    def _resolve_media(
        self,
        raw_word: str,
        display_word: str,
        index_num: Optional[int],
        by_num: Dict[int, Path],
        by_norm: Dict[str, Path],
        aliases: Dict[str, str],
        use_num_priority: bool = False,
    ) -> Optional[Path]:
        if use_num_priority and index_num is not None and index_num in by_num:
            return by_num[index_num]

        candidates = [norm_key(display_word), norm_key(raw_word)]
        # También probar quitando paréntesis finales ej. "User Interface (UI)" -> "userinterface"
        for w in (display_word, raw_word):
            no_paren = re.sub(r'\([^)]*\)', '', w).strip()
            if no_paren:
                candidates.append(norm_key(no_paren))

        for cand in candidates:
            if not cand:
                continue
            if cand in by_norm:
                return by_norm[cand]
            alias_target = aliases.get(cand)
            if alias_target and alias_target in by_norm:
                return by_norm[alias_target]

        if index_num is not None and index_num in by_num:
            return by_num[index_num]
        return None

    # ------------------------------------------------------------------
    # Lectura de Excel por programa
    # ------------------------------------------------------------------

    def _parse_adso_excel(self, excel_path: Path) -> List[dict]:
        wb = openpyxl.load_workbook(excel_path, data_only=True)
        ws = wb['ADSO'] if 'ADSO' in wb.sheetnames else wb.active
        terms_by_key: Dict[str, dict] = {}
        order: List[str] = []

        for idx, row in enumerate(list(ws.iter_rows(values_only=True))[1:]):
            if not row or not row[0] or not str(row[0]).strip():
                continue
            raw_word = str(row[0]).strip()
            definition = str(row[1]).strip() if len(row) > 1 and row[1] else ''
            synonyms = str(row[2]).strip() if len(row) > 2 and row[2] else ''
            raw_diff = row[3] if len(row) > 3 and row[3] is not None else 5.0
            try:
                diff_val = float(raw_diff)
            except (ValueError, TypeError):
                diff_val = 5.0

            if diff_val <= 4.0:
                level = 'A1'
            elif diff_val <= 5.0:
                level = 'A2'
            elif diff_val <= 6.0:
                level = 'B1'
            else:
                level = 'B2'

            k = raw_word.lower()
            if k in terms_by_key:
                # Consolidar sinónimos de filas duplicadas sin duplicar el término
                existing = terms_by_key[k]
                if synonyms and synonyms.lower() not in existing['synonyms'].lower():
                    existing['synonyms'] = f"{existing['synonyms']}, {synonyms}".strip(', ')
                continue

            terms_by_key[k] = {
                'index_num': None,
                'raw_word': raw_word,
                'word_id': raw_word[:50],
                'definition': (definition or f"Technical software engineering term: {raw_word}.")[:255],
                'synonyms': synonyms[:255],
                'spanish_translation': ADSO_SPANISH_TRANSLATIONS.get(k, '')[:255],
                'level': level,
                'competence': COMPETENCES_CYCLE[len(order) % len(COMPETENCES_CYCLE)],
            }
            order.append(k)

        return [terms_by_key[k] for k in order]

    def _parse_mecanica_excel(self, excel_path: Path) -> List[dict]:
        wb = openpyxl.load_workbook(excel_path, data_only=True)
        ws = wb.active
        terms_by_key: Dict[str, dict] = {}
        order: List[str] = []

        for row in list(ws.iter_rows(values_only=True))[1:]:
            if len(row) <= 2 or not row[2] or not str(row[2]).strip():
                continue
            raw_word = str(row[2]).strip()
            if raw_word.lower() == 'english word':
                continue

            meta = MECANICA_METADATA.get(raw_word.lower())
            if meta:
                display_word, definition, synonyms, spanish_translation, level = meta
            else:
                display_word = raw_word
                definition = f"Technical mechanical and industrial maintenance component: {raw_word}."
                synonyms = 'mechanical component'
                spanish_translation = ''
                level = 'A2'

            k = display_word.lower()
            if k in terms_by_key:
                continue

            terms_by_key[k] = {
                'index_num': None,  # La numeración de imágenes en Mecánica no coincide 1:1 con filas Excel
                'raw_word': raw_word,
                'word_id': display_word[:50],
                'definition': definition[:255],
                'synonyms': synonyms[:255],
                'spanish_translation': spanish_translation[:255],
                'level': level,
                'competence': COMPETENCES_CYCLE[len(order) % len(COMPETENCES_CYCLE)],
            }
            order.append(k)

        return [terms_by_key[k] for k in order]

    def _parse_multimedia_excel(self, excel_path: Path) -> List[dict]:
        wb = openpyxl.load_workbook(excel_path, data_only=True)
        ws = wb.active
        terms_by_key: Dict[str, dict] = {}
        order: List[str] = []
        current_section = 'Diseño Multimedia'

        ignore_headers = {
            'MULTIMEDIA', 'SENA', 'INSTRUCTORAS',
            'VOCABULARIO TÉCNICO INGLÉS - ESPAÑOL', 'TÉRMINO (EN)',
        }

        for row in ws.iter_rows(values_only=True):
            c0 = row[0] if len(row) > 0 else None
            c1 = row[1] if len(row) > 1 else None
            c2 = row[2] if len(row) > 2 else None
            c3 = row[3] if len(row) > 3 else None

            if isinstance(c0, (int, float)) and c1 and str(c1).strip():
                num = int(c0)
                raw_word = str(c1).strip()
                spanish_translation = str(c2).strip() if c2 else ''
                definition = str(c3).strip() if c3 else f"Technical multimedia term: {raw_word}."
                k = raw_word.lower()
                if k in terms_by_key:
                    continue
                terms_by_key[k] = {
                    'index_num': num,
                    'raw_word': raw_word,
                    'word_id': raw_word[:50],
                    'definition': definition[:255],
                    'synonyms': current_section[:255],
                    'spanish_translation': spanish_translation[:255],
                    'level': infer_multimedia_level(num, current_section, raw_word),
                    'competence': COMPETENCES_CYCLE[len(order) % len(COMPETENCES_CYCLE)],
                }
                order.append(k)
            elif c0 is None and c1 and str(c1).strip():
                header_txt = str(c1).strip()
                if header_txt.upper() not in ignore_headers:
                    current_section = header_txt

        return [terms_by_key[k] for k in order]

    # ------------------------------------------------------------------
    # Utilidades S3 / MinIO
    # ------------------------------------------------------------------

    def _list_bucket_sizes(self, s3_client, bucket: str) -> Dict[str, int]:
        sizes: Dict[str, int] = {}
        try:
            paginator = s3_client.get_paginator('list_objects_v2')
            for page in paginator.paginate(Bucket=bucket):
                for obj in page.get('Contents', []):
                    sizes[obj['Key']] = int(obj.get('Size', -1))
        except Exception as exc:
            logger.warning("No se pudo listar bucket %s: %s", bucket, exc)
        return sizes

    def _upload_if_needed(
        self,
        s3_client,
        bucket: str,
        key: str,
        payload: bytes,
        content_type: str,
        cache_control: str,
        existing_sizes: Dict[str, int],
        force_upload: bool,
    ) -> str:
        if not force_upload and existing_sizes.get(key) == len(payload):
            return 'skipped'
        s3_client.put_object(
            Bucket=bucket,
            Key=key,
            Body=payload,
            ContentType=content_type,
            CacheControl=cache_control,
        )
        existing_sizes[key] = len(payload)
        return 'uploaded'

    # ------------------------------------------------------------------
    # Importación por programa
    # ------------------------------------------------------------------

    def _import_program(
        self,
        prog_key: str,
        prog_dir: Path,
        s3_client,
        existing_audio_sizes: Dict[str, int],
        existing_image_sizes: Dict[str, int],
        prune_stale: bool,
        force_upload: bool,
        dry_run: bool,
    ):
        cfg = PROGRAM_CONFIG[prog_key]
        sounds_dir, images_dir, excel_path = self._locate_subfolders(prog_dir)
        if not excel_path:
            raise CommandError(f"[{prog_key}] No se encontró archivo .xlsx en {prog_dir}")

        if prog_key == 'ADSO':
            items = self._parse_adso_excel(excel_path)
            aud_aliases, img_aliases, use_num = ADSO_AUDIO_ALIASES, ADSO_IMAGE_ALIASES, False
        elif prog_key == 'MECANICA':
            items = self._parse_mecanica_excel(excel_path)
            aud_aliases, img_aliases, use_num = MECANICA_AUDIO_ALIASES, MECANICA_IMAGE_ALIASES, False
        else:
            items = self._parse_multimedia_excel(excel_path)
            aud_aliases, img_aliases, use_num = {}, MULTIMEDIA_IMAGE_ALIASES, True

        aud_by_num, aud_by_norm = self._index_audios(sounds_dir)
        img_by_num, img_by_norm = self._index_images(images_dir)

        self.stdout.write(self.style.NOTICE(
            f"\n[{prog_key}] Excel: {excel_path.name} ({len(items)} términos únicos) | "
            f"Audios indexados: {len(aud_by_norm)} | Imágenes indexadas: {len(img_by_norm)}"
        ))

        subject = None
        if not dry_run:
            subject, _ = Subject.objects.update_or_create(
                subject_id=cfg['subject_id'],
                defaults={'description': cfg['subject_description']},
            )

        stats = Counter()
        cefr_counts = Counter()
        missing_audios: List[str] = []
        missing_images: List[str] = []
        kept_ids: Set[int] = set()

        for item in items:
            word_id = item['word_id']
            slug = slugify_ascii(word_id)
            prefix = cfg['prefix']

            audio_path = self._resolve_media(
                raw_word=item['raw_word'],
                display_word=word_id,
                index_num=item['index_num'],
                by_num=aud_by_num,
                by_norm=aud_by_norm,
                aliases=aud_aliases,
                use_num_priority=use_num,
            )
            image_path = self._resolve_media(
                raw_word=item['raw_word'],
                display_word=word_id,
                index_num=item['index_num'],
                by_num=img_by_num,
                by_norm=img_by_norm,
                aliases=img_aliases,
                use_num_priority=use_num,
            )

            audio_key = ''
            if audio_path and audio_path.is_file():
                aud_ext = audio_path.suffix.lower() or '.mp3'
                audio_key = f"{prefix}_{slug}{aud_ext}"
                if not dry_run:
                    aud_bytes = audio_path.read_bytes()
                    aud_mime = 'audio/mpeg' if aud_ext == '.mp3' else (mimetypes.guess_type(audio_key)[0] or 'audio/mpeg')
                    res = self._upload_if_needed(
                        s3_client=s3_client,
                        bucket='dictionary-audios',
                        key=audio_key,
                        payload=aud_bytes,
                        content_type=aud_mime,
                        cache_control='public, max-age=604800',
                        existing_sizes=existing_audio_sizes,
                        force_upload=force_upload,
                    )
                    stats[f'audio_{res}'] += 1
                else:
                    stats['audio_matched'] += 1
            else:
                missing_audios.append(word_id)

            image_key = ''
            if image_path and image_path.is_file():
                if not dry_run:
                    img_bytes, img_ext, img_mime = prepare_image_payload(image_path)
                    image_key = f"{prefix}_{slug}{img_ext}"
                    res = self._upload_if_needed(
                        s3_client=s3_client,
                        bucket='dictionary-images',
                        key=image_key,
                        payload=img_bytes,
                        content_type=img_mime,
                        cache_control='public, max-age=31536000, immutable',
                        existing_sizes=existing_image_sizes,
                        force_upload=force_upload,
                    )
                    stats[f'image_{res}'] += 1
                else:
                    image_key = f"{prefix}_{slug}{image_path.suffix.lower() or '.png'}"
                    stats['image_matched'] += 1
            else:
                missing_images.append(word_id)

            cefr_counts[item['level']] += 1

            if dry_run:
                continue

            defaults = {
                'definition': item['definition'],
                'synonyms': item['synonyms'],
                'audio': audio_key,
                'image': image_key,
                'video': '',
                'level': item['level'],
                'competence': item['competence'],
                'program': cfg['program_name'],
                'spanish_translation': item['spanish_translation'],
                'ficha': '',
            }

            with transaction.atomic():
                # Búsqueda insensible a mayúsculas para evitar duplicados por capitalización
                matches = list(
                    DigitalDictionary.objects.filter(subject=subject, word_id__iexact=word_id).order_by('id')
                )
                if matches:
                    primary = matches[0]
                    for dup in matches[1:]:
                        dup.delete()
                        stats['dups_removed'] += 1
                    changed = False
                    if primary.word_id != word_id:
                        primary.word_id = word_id
                        changed = True
                    for field, val in defaults.items():
                        if getattr(primary, field) != val:
                            setattr(primary, field, val)
                            changed = True
                    if changed:
                        primary.save()
                        stats['db_updated'] += 1
                    else:
                        stats['db_unchanged'] += 1
                    kept_ids.add(primary.id)
                else:
                    obj = DigitalDictionary.objects.create(
                        word_id=word_id,
                        subject=subject,
                        **defaults,
                    )
                    kept_ids.add(obj.id)
                    stats['db_created'] += 1

        if not dry_run and prune_stale and subject is not None:
            stale_qs = DigitalDictionary.objects.filter(subject=subject).exclude(id__in=kept_ids)
            stale_count = stale_qs.count()
            if stale_count:
                stale_qs.delete()
                stats['db_pruned'] = stale_count

        total_now = DigitalDictionary.objects.filter(subject=subject).count() if (not dry_run and subject) else len(items)
        self.stdout.write(self.style.SUCCESS(
            f"  -> [{prog_key}] Total BD: {total_now} | "
            f"BD creados={stats['db_created']} actualizados={stats['db_updated']} "
            f"sin_cambios={stats['db_unchanged']} depurados={stats['db_pruned']} dups={stats['dups_removed']}"
        ))
        self.stdout.write(
            f"     Audios: subidos={stats['audio_uploaded']} omitidos={stats['audio_skipped']} "
            f"sin_archivo={len(missing_audios)} {missing_audios if missing_audios else ''}"
        )
        self.stdout.write(
            f"     Imágenes: subidas={stats['image_uploaded']} omitidas={stats['image_skipped']} "
            f"sin_archivo={len(missing_images)} {missing_images if missing_images else ''}"
        )
        self.stdout.write(f"     Distribución CEFR: {dict(sorted(cefr_counts.items()))}")
