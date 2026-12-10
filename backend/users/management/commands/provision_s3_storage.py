"""
provision_s3_storage.py - Aprovisionamiento automático e idempotente de buckets S3
y carga de semillas multimedia en SeaweedFS S3 usando boto3 (sin depender de minio/mc).
"""

from __future__ import annotations

import mimetypes
import os
import time
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand

from users.services.storage_service import StorageService


class Command(BaseCommand):
    help = 'Crea los buckets S3 requeridos en SeaweedFS y sincroniza las semillas de /seed de forma idempotente.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--timeout',
            type=int,
            default=30,
            help='Segundos máximos de espera a que SeaweedFS S3 responda (por defecto: 30).',
        )
        parser.add_argument(
            '--seed-dir',
            type=str,
            default=os.environ.get('S3_SEED_DIR', '/seed'),
            help='Directorio de semillas multimedia (por defecto: /seed).',
        )

    def handle(self, *args, **options):
        timeout = max(5, int(options['timeout']))
        seed_root = Path(options['seed_dir'])

        self.stdout.write('[S3 Provision] Esperando disponibilidad de SeaweedFS S3...')
        deadline = time.time() + timeout
        client = None
        last_error = None

        while time.time() < deadline:
            try:
                StorageService._client = None
                client = StorageService.get_client()
                client.list_buckets()
                break
            except Exception as exc:
                last_error = exc
                time.sleep(2)
        else:
            self.stderr.write(
                self.style.WARNING(
                    f'[S3 Provision] SeaweedFS S3 no respondió en {timeout}s ({last_error}). '
                    'Los buckets se crearán automáticamente bajo demanda al subir archivos.'
                )
            )
            return

        default_bucket = getattr(settings, 'MINIO_DEFAULT_BUCKET', 'worklex-media')
        required_buckets = list(dict.fromkeys([
            default_bucket,
            'dictionary-audios',
            'dictionary-images',
            'dictionary-videos',
            'exam-audios',
            'exam-submissions',
        ]))

        for bucket in required_buckets:
            ok = StorageService.ensure_bucket_exists(bucket)
            status_label = 'OK' if ok else 'PENDIENTE'
            self.stdout.write(f'  - Bucket "{bucket}": {status_label}')

        seed_buckets = ('dictionary-audios', 'dictionary-images', 'dictionary-videos')
        uploaded_total = 0
        skipped_total = 0

        for bucket in seed_buckets:
            bucket_dir = seed_root / bucket
            if not bucket_dir.is_dir():
                continue

            existing_keys = set()
            try:
                paginator = client.get_paginator('list_objects_v2')
                for page in paginator.paginate(Bucket=bucket):
                    for obj in page.get('Contents', []):
                        existing_keys.add(obj['Key'])
            except Exception:
                existing_keys = set()

            for file_path in sorted(bucket_dir.rglob('*')):
                if not file_path.is_file():
                    continue
                rel_key = file_path.relative_to(bucket_dir).as_posix()
                if rel_key in existing_keys:
                    skipped_total += 1
                    continue

                guessed_mime, _ = mimetypes.guess_type(rel_key)
                content_type = guessed_mime or 'application/octet-stream'
                try:
                    StorageService.upload_file(
                        bucket_name=bucket,
                        file_key=rel_key,
                        file_data=file_path.read_bytes(),
                        content_type=content_type,
                    )
                    uploaded_total += 1
                except Exception as exc:
                    self.stderr.write(f'  ! Error subiendo semilla {bucket}/{rel_key}: {exc}')

        self.stdout.write(
            self.style.SUCCESS(
                f'[S3 Provision] Completado: {len(required_buckets)} buckets verificados, '
                f'{uploaded_total} semillas nuevas subidas, {skipped_total} existentes omitidas.'
            )
        )
