"""
media_optimizer.py - Validación y optimización eficiente de archivos multimedia (imágenes y audio)
antes de almacenarlos en MinIO.

Características:
- Validación estricta de formatos permitidos y límites de tamaño por categoría.
- Optimización automática de imágenes con Pillow: corrección de orientación EXIF,
  redimensionamiento proporcional (max 1600px por defecto) y conversión eficiente a WebP
  conservando transparencia (RGBA) cuando aplica.
- Validación de cabeceras y normalización MIME para archivos de audio (MP3, WAV, OGG, M4A, WebM).
"""

from __future__ import annotations

import io
import logging
import os
from dataclasses import dataclass
from typing import Optional

from django.conf import settings

logger = logging.getLogger(__name__)


class MediaValidationError(ValueError):
    """Error controlado cuando un archivo incumple formato, tamaño o integridad."""


ALLOWED_IMAGE_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg', '.jfif'}
ALLOWED_IMAGE_MIMES = {
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/svg+xml',
}

ALLOWED_AUDIO_EXTENSIONS = {'.mp3', '.wav', '.ogg', '.m4a', '.webm'}
ALLOWED_AUDIO_MIMES = {
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/x-wav',
    'audio/wave',
    'audio/ogg',
    'audio/mp4',
    'audio/x-m4a',
    'audio/m4a',
    'audio/webm',
    'video/webm',  # MediaRecorder en algunos navegadores reporta video/webm para audio
}

ALLOWED_VIDEO_EXTENSIONS = {'.mp4', '.webm', '.mov'}
ALLOWED_VIDEO_MIMES = {
    'video/mp4',
    'video/webm',
    'video/quicktime',
}

AUDIO_MIME_BY_EXT = {
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
    '.m4a': 'audio/mp4',
    '.webm': 'audio/webm',
}

IMAGE_MIME_BY_EXT = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.jfif': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
}


@dataclass
class ProcessedMedia:
    data: bytes
    extension: str
    content_type: str
    original_size: int
    optimized_size: int
    optimized: bool
    width: Optional[int] = None
    height: Optional[int] = None

    @property
    def saved_bytes(self) -> int:
        return max(0, self.original_size - self.optimized_size)

    @property
    def saved_percent(self) -> float:
        if self.original_size <= 0:
            return 0.0
        return round((self.saved_bytes / self.original_size) * 100.0, 1)


def _infer_media_category(bucket_name: str, ext: str, content_type: str) -> str:
    b = (bucket_name or '').lower()
    ct = (content_type or '').lower()
    if 'image' in b:
        return 'image'
    if 'audio' in b:
        return 'audio'
    if 'video' in b:
        return 'video'
    if ext in ALLOWED_IMAGE_EXTENSIONS or ct.startswith('image/'):
        return 'image'
    if ext in ALLOWED_AUDIO_EXTENSIONS or ct.startswith('audio/'):
        return 'audio'
    if ext in ALLOWED_VIDEO_EXTENSIONS or ct.startswith('video/'):
        return 'video'
    return 'unknown'


def _looks_like_text_script(raw_bytes: bytes) -> bool:
    head = raw_bytes[:128].lstrip().lower()
    return head.startswith((b'<!doctype html', b'<html', b'<script', b'<?php', b'#!/'))


def _validate_size(raw_size: int, max_mb: int, label: str) -> None:
    if raw_size <= 0:
        raise MediaValidationError(f'El archivo de {label} está vacío.')
    max_bytes = max_mb * 1024 * 1024
    if raw_size > max_bytes:
        actual_mb = round(raw_size / (1024 * 1024), 2)
        raise MediaValidationError(
            f'El archivo de {label} supera el límite permitido de {max_mb} MB (recibido: {actual_mb} MB).'
        )


def _optimize_image_bytes(raw_bytes: bytes, ext: str, content_type: str) -> ProcessedMedia:
    original_size = len(raw_bytes)
    max_mb = int(getattr(settings, 'MEDIA_MAX_IMAGE_MB', 8))
    _validate_size(original_size, max_mb, 'imagen')

    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        allowed = ', '.join(sorted(ALLOWED_IMAGE_EXTENSIONS))
        raise MediaValidationError(
            f'Formato de imagen no permitido ({ext or "desconocido"}). Formatos válidos: {allowed}.'
        )

    if content_type and content_type not in ALLOWED_IMAGE_MIMES and content_type != 'application/octet-stream':
        raise MediaValidationError(
            f'Tipo MIME de imagen no permitido ({content_type}).'
        )

    # SVG se preserva sin rasterizar, validando que no contenga etiquetas <script>
    if ext == '.svg':
        lower_svg = raw_bytes.lower()
        if b'<script' in lower_svg:
            raise MediaValidationError('Archivo SVG rechazado por contener etiquetas de script no permitidas.')
        return ProcessedMedia(
            data=raw_bytes,
            extension='.svg',
            content_type='image/svg+xml',
            original_size=original_size,
            optimized_size=original_size,
            optimized=False,
        )

    try:
        from PIL import Image, ImageOps
    except ImportError:
        return ProcessedMedia(
            data=raw_bytes,
            extension=ext,
            content_type=IMAGE_MIME_BY_EXT.get(ext, 'image/png'),
            original_size=original_size,
            optimized_size=original_size,
            optimized=False,
        )

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img.load()
            # Preservar GIF animado sin romper fotogramas
            if ext == '.gif' and getattr(img, 'is_animated', False):
                return ProcessedMedia(
                    data=raw_bytes,
                    extension='.gif',
                    content_type='image/gif',
                    original_size=original_size,
                    optimized_size=original_size,
                    optimized=False,
                    width=img.width,
                    height=img.height,
                )

            img = ImageOps.exif_transpose(img)
            max_dim = int(getattr(settings, 'MEDIA_IMAGE_MAX_DIM', 1600))
            resized = False
            if max(img.width, img.height) > max_dim:
                img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
                resized = True

            convert_webp = bool(getattr(settings, 'MEDIA_CONVERT_TO_WEBP', True))
            webp_quality = int(getattr(settings, 'MEDIA_IMAGE_WEBP_QUALITY', 82))

            buf = io.BytesIO()
            if convert_webp:
                if img.mode not in ('RGB', 'RGBA'):
                    has_alpha = 'A' in img.getbands() or 'transparency' in img.info
                    img = img.convert('RGBA' if has_alpha else 'RGB')
                img.save(buf, format='WEBP', quality=webp_quality, method=4)
                out_ext = '.webp'
                out_mime = 'image/webp'
            elif ext in ('.jpg', '.jpeg', '.jfif'):
                if img.mode != 'RGB':
                    img = img.convert('RGB')
                img.save(buf, format='JPEG', quality=84, optimize=True, progressive=True)
                out_ext = '.jpg'
                out_mime = 'image/jpeg'
            else:
                img.save(buf, format='PNG', optimize=True)
                out_ext = '.png'
                out_mime = 'image/png'

            optimized_bytes = buf.getvalue()
            # Usar versión optimizada si redujo tamaño o si fue necesario redimensionar
            if resized or len(optimized_bytes) < original_size:
                return ProcessedMedia(
                    data=optimized_bytes,
                    extension=out_ext,
                    content_type=out_mime,
                    original_size=original_size,
                    optimized_size=len(optimized_bytes),
                    optimized=True,
                    width=img.width,
                    height=img.height,
                )

            return ProcessedMedia(
                data=raw_bytes,
                extension=ext,
                content_type=IMAGE_MIME_BY_EXT.get(ext, content_type or 'image/png'),
                original_size=original_size,
                optimized_size=original_size,
                optimized=False,
                width=img.width,
                height=img.height,
            )
    except MediaValidationError:
        raise
    except Exception as exc:
        raise MediaValidationError(f'La imagen está corrupta o no es un archivo gráfico válido: {exc}')


def _validate_audio_bytes(raw_bytes: bytes, ext: str, content_type: str) -> ProcessedMedia:
    original_size = len(raw_bytes)
    max_mb = int(getattr(settings, 'MEDIA_MAX_AUDIO_MB', 15))
    _validate_size(original_size, max_mb, 'audio')

    if ext not in ALLOWED_AUDIO_EXTENSIONS:
        allowed = ', '.join(sorted(ALLOWED_AUDIO_EXTENSIONS))
        raise MediaValidationError(
            f'Formato de audio no permitido ({ext or "desconocido"}). Formatos válidos: {allowed}.'
        )

    if content_type and content_type not in ALLOWED_AUDIO_MIMES and content_type != 'application/octet-stream':
        raise MediaValidationError(
            f'Tipo MIME de audio no permitido ({content_type}).'
        )

    if _looks_like_text_script(raw_bytes):
        raise MediaValidationError('El archivo no corresponde a contenido binario de audio válido.')

    normalized_mime = AUDIO_MIME_BY_EXT.get(ext, 'audio/mpeg')
    return ProcessedMedia(
        data=raw_bytes,
        extension=ext,
        content_type=normalized_mime,
        original_size=original_size,
        optimized_size=original_size,
        optimized=False,
    )


def _validate_video_bytes(raw_bytes: bytes, ext: str, content_type: str) -> ProcessedMedia:
    original_size = len(raw_bytes)
    max_mb = int(getattr(settings, 'MEDIA_MAX_VIDEO_MB', 100))
    _validate_size(original_size, max_mb, 'video')

    if ext not in ALLOWED_VIDEO_EXTENSIONS:
        allowed = ', '.join(sorted(ALLOWED_VIDEO_EXTENSIONS))
        raise MediaValidationError(
            f'Formato de video no permitido ({ext or "desconocido"}). Formatos válidos: {allowed}.'
        )

    if content_type and content_type not in ALLOWED_VIDEO_MIMES and content_type != 'application/octet-stream':
        raise MediaValidationError(
            f'Tipo MIME de video no permitido ({content_type}).'
        )

    if _looks_like_text_script(raw_bytes):
        raise MediaValidationError('El archivo no corresponde a contenido binario de video válido.')

    return ProcessedMedia(
        data=raw_bytes,
        extension=ext,
        content_type=content_type if content_type in ALLOWED_VIDEO_MIMES else 'video/mp4',
        original_size=original_size,
        optimized_size=original_size,
        optimized=False,
    )


def validate_and_optimize_upload(
    file_obj,
    bucket_name: str,
    filename: Optional[str] = None,
    content_type: Optional[str] = None,
) -> ProcessedMedia:
    """
    Valida y optimiza un archivo subido según el bucket y tipo de medio.
    """
    name = filename or getattr(file_obj, 'name', '') or ''
    ext = os.path.splitext(name)[1].lower()
    ct = (content_type or getattr(file_obj, 'content_type', '') or '').split(';')[0].strip().lower()

    if hasattr(file_obj, 'seek'):
        file_obj.seek(0)
    raw_bytes = file_obj.read() if hasattr(file_obj, 'read') else bytes(file_obj)

    category = _infer_media_category(bucket_name, ext, ct)
    if category == 'image':
        return _optimize_image_bytes(raw_bytes, ext, ct)
    if category == 'audio':
        return _validate_audio_bytes(raw_bytes, ext, ct)
    if category == 'video':
        return _validate_video_bytes(raw_bytes, ext, ct)

    raise MediaValidationError(
        'Tipo de archivo no soportado para el bucket seleccionado. '
        'Usa imágenes (.jpg, .png, .webp, .svg), audio (.mp3, .wav, .ogg, .m4a, .webm) o video (.mp4, .webm).'
    )
