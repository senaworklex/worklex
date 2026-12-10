"""
media_views.py - Vistas para el streaming y proxy de archivos multimedia de MinIO a través de Django.

Garantiza:
1. Cero URLs directas a MinIO (ni localhost:9000 ni minio:9000).
2. Streaming transparente con StreamingHttpResponse y cabeceras de rango/caché.
3. Resiliencia total: si MinIO está inactivo, responde con JSON controlado sin tumbar Django.
"""

import logging
from django.http import StreamingHttpResponse, JsonResponse, HttpResponse
from rest_framework import permissions, status
from rest_framework.views import APIView
from rest_framework.response import Response

from ..authentication import OptionalJWTAuthentication
from ..services.media_optimizer import (
    MediaValidationError,
    validate_and_optimize_upload,
)
from ..services.storage_service import (
    StorageService,
    StorageError,
    StorageUnavailableError,
    StorageFileNotFoundError,
    StorageInvalidRangeError,
)

logger = logging.getLogger(__name__)

# Trama binaria válida de silencio MP3 (MPEG-1 Layer 3, 128kbps, 44.1kHz)
SILENT_MP3_FRAME = (
    b'\xff\xfb\x90\x44\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00'
    b'\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00'
    b'\xff\xfb\x90\x44\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00'
    b'\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00'
)


def build_media_fallback_response(clean_bucket: str, clean_key: str, reason: str = 'Not Found') -> HttpResponse:
    """
    Genera un fallback visual o auditivo predeterminado en lugar de arrojar un error de red
    404 o 503 que rompa la UI del frontend al interactuar con los diccionarios.
    """
    lower_k = clean_key.lower()
    is_image = (
        clean_bucket == 'dictionary-images'
        or lower_k.endswith(('.png', '.jpg', '.jpeg', '.webp', '.svg', '.jfif', '.gif'))
    )
    is_audio = (
        clean_bucket in ('dictionary-audios', 'exam-audios')
        or lower_k.endswith(('.mp3', '.wav', '.ogg', '.webm', '.m4a'))
    )

    if is_image:
        from html import escape as html_escape
        raw_stem = clean_key.split('/')[-1].rsplit('.', 1)[0]
        term_label = raw_stem.replace('_', ' ').replace('-', ' ').strip().title() or 'Technical Term'

        # Detectar programa real desde la BD si el nombre de archivo no contiene el prefijo
        detected_program = ''
        detected_level = ''
        detected_translation = ''
        try:
            from ..Models.modelsSENA import DigitalDictionary
            from django.db.models import Q
            match = DigitalDictionary.objects.select_related('subject').filter(
                Q(image__iexact=clean_key.split('/')[-1]) | Q(word_id__iexact=term_label)
            ).first()
            if match:
                term_label = match.word_id or term_label
                detected_program = (match.program or (match.subject.subject_id if match.subject else '') or '').lower()
                detected_level = (match.level or '').upper()
                detected_translation = (match.spanish_translation or '').strip()
        except Exception:
            pass

        ctx_text = f"{lower_k} {term_label.lower()} {detected_program}"

        # Paleta por especialidad SENA
        if any(k in ctx_text for k in ('mecanic', 'mecánica', 'torque', 'gearbox', 'caliper', 'bearing', 'piston', 'lathe', 'wrench', 'spindle', 'hydraulic', 'brake', 'valve', 'clutch', 'crankshaft', 'micrometer', 'coolant', 'welding', 'gasket', 'shaft', 'pulley', 'milling', 'chasis', 'engine')):
            primary_color = "#d97706"
            secondary_color = "#92400e"
            accent_color = "#f59e0b"
            badge_text = "Mecánica Industrial"
            # Ilustración contextual por sub-concepto de mecánica
            if any(k in ctx_text for k in ('caliper', 'micrometer', 'gauge', 'tolerance', 'vernier', 'measure')):
                visual_svg = (
                    '<rect x="70" y="70" width="160" height="24" rx="4" fill="#fff" stroke="#d97706" stroke-width="2.5"/>'
                    '<path d="M90 70v10M110 70v14M130 70v10M150 70v14M170 70v10M190 70v14M210 70v10" stroke="#92400e" stroke-width="2"/>'
                    '<path d="M95 94v34h16V94M155 94v34h16V94" fill="#fef3c7" stroke="#d97706" stroke-width="2.5"/>'
                    '<line x1="111" y1="115" x2="155" y2="115" stroke="#b45309" stroke-width="2" stroke-dasharray="4 3"/>'
                )
            elif any(k in ctx_text for k in ('multimeter', 'voltage', 'circuit', 'battery', 'sensor', 'alternator', 'spark')):
                visual_svg = (
                    '<rect x="108" y="48" width="84" height="104" rx="12" fill="#fff" stroke="#d97706" stroke-width="2.5"/>'
                    '<rect x="120" y="60" width="60" height="26" rx="4" fill="#fef3c7" stroke="#d97706" stroke-width="1.5"/>'
                    '<text x="150" y="78" text-anchor="middle" font-family="monospace" font-size="13" font-weight="700" fill="#92400e">12.6V</text>'
                    '<circle cx="150" cy="116" r="18" fill="#fffbeb" stroke="#d97706" stroke-width="2.2"/>'
                    '<line x1="150" y1="116" x2="162" y2="106" stroke="#92400e" stroke-width="2.5" stroke-linecap="round"/>'
                )
            elif any(k in ctx_text for k in ('piston', 'hydraulic', 'cylinder', 'valve', 'brake', 'clutch', 'pump')):
                visual_svg = (
                    '<rect x="108" y="54" width="84" height="90" rx="8" fill="#fff" stroke="#d97706" stroke-width="2.5"/>'
                    '<rect x="116" y="72" width="68" height="24" rx="4" fill="#fde68a" stroke="#b45309" stroke-width="2"/>'
                    '<line x1="150" y1="96" x2="150" y2="146" stroke="#92400e" stroke-width="7" stroke-linecap="round"/>'
                    '<circle cx="150" cy="146" r="8" fill="#d97706"/>'
                    '<path d="M126 62h48" stroke="#d97706" stroke-width="2" stroke-dasharray="5 4"/>'
                )
            else:
                visual_svg = (
                    '<circle cx="132" cy="96" r="28" fill="#fff" stroke="#d97706" stroke-width="5" stroke-dasharray="8 5"/>'
                    '<circle cx="132" cy="96" r="10" fill="#fde68a" stroke="#92400e" stroke-width="2"/>'
                    '<circle cx="176" cy="114" r="20" fill="#fff" stroke="#b45309" stroke-width="4.5" stroke-dasharray="7 4"/>'
                    '<circle cx="176" cy="114" r="7" fill="#fef3c7" stroke="#92400e" stroke-width="2"/>'
                )
        elif any(k in ctx_text for k in ('multi', 'multimedia', 'vector', 'raster', 'layer', 'timeline', 'keyframe', 'render', 'frame', 'pixel', 'codec', 'subtitle', 'typography', 'storyboard', 'audio', 'rigging', 'shader', 'resolution', 'aspect', 'color', 'chroma', 'animation')):
            primary_color = "#4f46e5"
            secondary_color = "#3730a3"
            accent_color = "#6366f1"
            badge_text = "Producción Multimedia"
            if any(k in ctx_text for k in ('timeline', 'keyframe', 'frame', 'render', 'video', 'codec', 'subtitle', 'animation', 'storyboard')):
                visual_svg = (
                    '<rect x="74" y="54" width="152" height="92" rx="10" fill="#fff" stroke="#4f46e5" stroke-width="2.5"/>'
                    '<rect x="86" y="68" width="54" height="16" rx="4" fill="#c7d2fe"/>'
                    '<rect x="148" y="68" width="66" height="16" rx="4" fill="#a5b4fc"/>'
                    '<rect x="102" y="92" width="84" height="16" rx="4" fill="#818cf8"/>'
                    '<rect x="86" y="116" width="128" height="14" rx="4" fill="#e0e7ff"/>'
                    '<line x1="138" y1="50" x2="138" y2="150" stroke="#ef4444" stroke-width="2.5"/>'
                    '<polygon points="132,50 144,50 138,59" fill="#ef4444"/>'
                )
            elif any(k in ctx_text for k in ('audio', 'sound', 'mix', 'voice', 'wave', 'podcast')):
                visual_svg = (
                    '<rect x="76" y="58" width="148" height="84" rx="12" fill="#fff" stroke="#4f46e5" stroke-width="2.5"/>'
                    '<path d="M96 100v-14M110 100v-26M124 100v-10M138 100v-32M152 100v-20M166 100v-28M180 100v-14M194 100v-22" stroke="#4f46e5" stroke-width="5" stroke-linecap="round"/>'
                    '<path d="M96 100v14M110 100v26M124 100v10M138 100v32M152 100v20M166 100v28M180 100v14M194 100v22" stroke="#818cf8" stroke-width="5" stroke-linecap="round"/>'
                )
            else:
                visual_svg = (
                    '<rect x="88" y="64" width="96" height="68" rx="8" fill="#e0e7ff" stroke="#4f46e5" stroke-width="2"/>'
                    '<rect x="106" y="76" width="96" height="68" rx="8" fill="#fff" stroke="#4f46e5" stroke-width="2.5"/>'
                    '<path d="M120 124 C136 86, 170 86, 188 124" fill="none" stroke="#4f46e5" stroke-width="3"/>'
                    '<circle cx="120" cy="124" r="4.5" fill="#4f46e5"/><circle cx="154" cy="96" r="4.5" fill="#ec4899"/><circle cx="188" cy="124" r="4.5" fill="#4f46e5"/>'
                )
        else:
            primary_color = "#059669"
            secondary_color = "#065f46"
            accent_color = "#10b981"
            badge_text = "ADSO - Software"
            if any(k in ctx_text for k in ('database', 'sql', 'table', 'query', 'key', 'index', 'schema', 'acid')):
                visual_svg = (
                    '<ellipse cx="150" cy="64" rx="48" ry="14" fill="#d1fae5" stroke="#059669" stroke-width="2.5"/>'
                    '<path d="M102 64v68c0 8 21 14 48 14s48-6 48-14V64" fill="#fff" stroke="#059669" stroke-width="2.5"/>'
                    '<path d="M102 88c0 8 21 14 48 14s48-6 48-14M102 112c0 8 21 14 48 14s48-6 48-14" fill="none" stroke="#10b981" stroke-width="2"/>'
                )
            elif any(k in ctx_text for k in ('api', 'http', 'endpoint', 'cloud', 'network', 'server', 'docker', 'deploy', 'cache', 'middleware')):
                visual_svg = (
                    '<rect x="76" y="76" width="48" height="44" rx="8" fill="#fff" stroke="#059669" stroke-width="2.5"/>'
                    '<rect x="176" y="76" width="48" height="44" rx="8" fill="#d1fae5" stroke="#059669" stroke-width="2.5"/>'
                    '<line x1="124" y1="92" x2="176" y2="92" stroke="#059669" stroke-width="2.5"/>'
                    '<line x1="176" y1="106" x2="124" y2="106" stroke="#10b981" stroke-width="2.5" stroke-dasharray="4 3"/>'
                    '<circle cx="150" cy="99" r="9" fill="#059669"/><text x="150" y="103" text-anchor="middle" font-family="monospace" font-size="9" font-weight="700" fill="#fff">IO</text>'
                )
            else:
                visual_svg = (
                    '<rect x="82" y="54" width="136" height="92" rx="10" fill="#fff" stroke="#059669" stroke-width="2.5"/>'
                    '<rect x="82" y="54" width="136" height="20" rx="10" fill="#d1fae5"/>'
                    '<circle cx="96" cy="64" r="3.5" fill="#059669"/><circle cx="108" cy="64" r="3.5" fill="#10b981"/><circle cx="120" cy="64" r="3.5" fill="#34d399"/>'
                    '<text x="150" y="114" text-anchor="middle" font-family="monospace" font-size="26" font-weight="800" fill="#065f46">&lt;/&gt;</text>'
                )

        safe_label = html_escape(term_label[:30])
        safe_sub = html_escape(detected_translation[:36]) if detected_translation else f"{badge_text} · Visual Guide"
        level_chip = (
            f'<rect x="394" y="18" width="66" height="26" rx="13" fill="{primary_color}"/>'
            f'<text x="427" y="35" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#ffffff">{html_escape(detected_level)}</text>'
            if detected_level else ''
        )

        svg_content = f"""<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320" viewBox="0 0 480 320">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="{primary_color}" stop-opacity="0.10"/>
      <stop offset="100%" stop-color="{accent_color}" stop-opacity="0.22"/>
    </linearGradient>
  </defs>
  <rect width="480" height="320" rx="20" fill="url(#bgGrad)"/>
  <rect x="2" y="2" width="476" height="316" rx="18" fill="none" stroke="{primary_color}" stroke-opacity="0.28" stroke-width="2"/>
  {level_chip}
  <g transform="translate(90, 12)">
    {visual_svg}
  </g>
  <text x="240" y="206" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="800" fill="#0f172a">{safe_label}</text>
  <text x="240" y="232" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="500" fill="#475569">{safe_sub}</text>
  <rect x="148" y="250" width="184" height="28" rx="14" fill="{primary_color}" fill-opacity="0.15"/>
  <text x="240" y="269" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="12" font-weight="700" fill="{secondary_color}">{badge_text}</text>
  <text x="240" y="302" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="10.5" font-weight="600" fill="#64748b">WorkLex SENA</text>
</svg>"""

        response = HttpResponse(svg_content.encode('utf-8'), content_type='image/svg+xml; charset=utf-8', status=status.HTTP_200_OK)
        response['Cache-Control'] = 'public, max-age=86400'
        response['X-Content-Type-Options'] = 'nosniff'
        response['X-Media-Fallback'] = 'true'
        return response

    if is_audio:
        response = HttpResponse(SILENT_MP3_FRAME, content_type='audio/mpeg', status=status.HTTP_200_OK)
        response['Content-Length'] = str(len(SILENT_MP3_FRAME))
        response['Cache-Control'] = 'public, max-age=86400, immutable'
        response['X-Content-Type-Options'] = 'nosniff'
        response['X-Media-Fallback'] = 'true'
        return response

    return JsonResponse(
        {'error': reason, 'bucket': clean_bucket, 'file_key': clean_key},
        status=status.HTTP_404_NOT_FOUND
    )


class MediaProxyAPIView(APIView):
    """
    GET /api/media/<str:bucket_name>/<path:file_key>
    
    Proxy de streaming seguro para archivos multimedia desde MinIO.
    Permite que etiquetas <img>, <audio> y <video> consuman los recursos
    directamente desde la URL pública de Django sin exponer MinIO y sin
    requerir cabeceras de autorización manuales (AllowAny sin autenticación).
    """
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def _serve_optimized_image(
        self,
        request,
        clean_bucket: str,
        clean_key: str,
        stream,
        final_content_type: str,
        content_length: int,
        etag: str,
    ):
        """
        Optimiza imágenes pesadas de MinIO en caliente con caché en /tmp/worklex_img_cache:
        - Redimensiona según `?w=` (por defecto tope de 1200px para fotos gigantes de varios MB)
        - Convierte a WebP si el navegador lo soporta (Accept: image/webp) o JPEG/PNG optimizado
        - Responde 304 Not Modified con ETag + Cache-Control inmutable
        """
        import hashlib
        import io
        import os

        lower_k = clean_key.lower()
        if lower_k.endswith(('.svg', '.gif')) or final_content_type in ('image/svg+xml', 'image/gif'):
            return None
        if request.GET.get('raw') in ('1', 'true'):
            return None

        raw_w = request.GET.get('w')
        raw_q = request.GET.get('q')
        # Optimizar si se solicitó ancho explícito o si la imagen original pesa más de 220 KB
        if not raw_w and (not content_length or content_length <= 220 * 1024):
            return None

        try:
            target_w = int(raw_w) if raw_w else 1080
        except (ValueError, TypeError):
            target_w = 1080
        target_w = max(96, min(1600, target_w))

        try:
            quality = int(raw_q) if raw_q else 78
        except (ValueError, TypeError):
            quality = 78
        quality = max(45, min(90, quality))

        accept_header = (request.META.get('HTTP_ACCEPT') or '').lower()
        use_webp = 'image/webp' in accept_header
        out_fmt = 'WEBP' if use_webp else ('PNG' if lower_k.endswith('.png') else 'JPEG')
        out_mime = 'image/webp' if use_webp else ('image/png' if out_fmt == 'PNG' else 'image/jpeg')

        cache_seed = f"{clean_bucket}:{clean_key}:{etag or content_length}:{target_w}:{quality}:{out_fmt}"
        cache_hash = hashlib.sha256(cache_seed.encode('utf-8')).hexdigest()[:32]
        quoted_etag = f'"opt-{cache_hash}"'

        if request.META.get('HTTP_IF_NONE_MATCH') == quoted_etag:
            if hasattr(stream, 'close'):
                try:
                    stream.close()
                except Exception:
                    pass
            not_mod = HttpResponse(status=status.HTTP_304_NOT_MODIFIED)
            not_mod['ETag'] = quoted_etag
            not_mod['Cache-Control'] = 'public, max-age=31536000, immutable'
            not_mod['Vary'] = 'Accept'
            return not_mod

        cache_dir = '/tmp/worklex_img_cache'
        cache_path = os.path.join(cache_dir, f"{cache_hash}.{out_fmt.lower()}")

        if os.path.isfile(cache_path):
            if hasattr(stream, 'close'):
                try:
                    stream.close()
                except Exception:
                    pass
            try:
                with open(cache_path, 'rb') as cf:
                    cached_bytes = cf.read()
                resp = HttpResponse(cached_bytes, content_type=out_mime, status=status.HTTP_200_OK)
                resp['Content-Length'] = str(len(cached_bytes))
                resp['Cache-Control'] = 'public, max-age=31536000, immutable'
                resp['ETag'] = quoted_etag
                resp['Vary'] = 'Accept'
                resp['X-Content-Type-Options'] = 'nosniff'
                resp['X-Image-Optimized'] = 'cache'
                return resp
            except Exception:
                pass

        try:
            from PIL import Image, ImageOps
        except ImportError:
            return None

        try:
            raw_bytes = stream.read()
        finally:
            if hasattr(stream, 'close'):
                try:
                    stream.close()
                except Exception:
                    pass

        try:
            with Image.open(io.BytesIO(raw_bytes)) as img:
                img.load()
                if getattr(img, 'is_animated', False):
                    resp = HttpResponse(raw_bytes, content_type=final_content_type, status=status.HTTP_200_OK)
                    resp['Content-Length'] = str(len(raw_bytes))
                    resp['Cache-Control'] = 'public, max-age=31536000, immutable'
                    return resp

                img = ImageOps.exif_transpose(img)
                if img.width > target_w:
                    ratio = target_w / float(img.width)
                    new_h = max(1, int(round(img.height * ratio)))
                    img = img.resize((target_w, new_h), Image.Resampling.LANCZOS)

                buf = io.BytesIO()
                if out_fmt == 'WEBP':
                    if img.mode not in ('RGB', 'RGBA'):
                        has_alpha = 'A' in img.getbands() or 'transparency' in img.info
                        img = img.convert('RGBA' if has_alpha else 'RGB')
                    img.save(buf, format='WEBP', quality=quality, method=4)
                elif out_fmt == 'JPEG':
                    if img.mode != 'RGB':
                        img = img.convert('RGB')
                    img.save(buf, format='JPEG', quality=quality, optimize=True, progressive=True)
                else:
                    img.save(buf, format='PNG', optimize=True)
                optimized_bytes = buf.getvalue()

            # Guardar en caché local de disco sin bloquear si hay carrera concurrente
            try:
                os.makedirs(cache_dir, exist_ok=True)
                tmp_path = f"{cache_path}.{os.getpid()}.tmp"
                with open(tmp_path, 'wb') as out_f:
                    out_f.write(optimized_bytes)
                os.replace(tmp_path, cache_path)
            except Exception:
                pass

            resp = HttpResponse(optimized_bytes, content_type=out_mime, status=status.HTTP_200_OK)
            resp['Content-Length'] = str(len(optimized_bytes))
            resp['Cache-Control'] = 'public, max-age=31536000, immutable'
            resp['ETag'] = quoted_etag
            resp['Vary'] = 'Accept'
            resp['X-Content-Type-Options'] = 'nosniff'
            resp['X-Image-Optimized'] = 'true'
            return resp
        except Exception as opt_err:
            logger.debug(f"Fallback a bytes originales en MediaProxy para {clean_key}: {opt_err}")
            resp = HttpResponse(raw_bytes, content_type=final_content_type, status=status.HTTP_200_OK)
            resp['Content-Length'] = str(len(raw_bytes))
            resp['Cache-Control'] = 'public, max-age=31536000, immutable'
            resp['X-Content-Type-Options'] = 'nosniff'
            return resp

    def _resolve_content_type(self, clean_bucket: str, clean_key: str, raw_content_type: str = '') -> str:
        import mimetypes
        if raw_content_type and raw_content_type != 'application/octet-stream':
            return raw_content_type
        guessed_type, _ = mimetypes.guess_type(clean_key)
        lower_k = clean_key.lower()
        if not guessed_type:
            if lower_k.endswith('.png'):
                guessed_type = 'image/png'
            elif lower_k.endswith(('.jpg', '.jpeg', '.jfif')):
                guessed_type = 'image/jpeg'
            elif lower_k.endswith('.webp'):
                guessed_type = 'image/webp'
            elif lower_k.endswith('.svg'):
                guessed_type = 'image/svg+xml'
            elif lower_k.endswith('.mp3'):
                guessed_type = 'audio/mpeg'
            elif lower_k.endswith('.wav'):
                guessed_type = 'audio/wav'
            elif lower_k.endswith('.webm'):
                guessed_type = 'audio/webm'
            elif clean_bucket == 'dictionary-images':
                guessed_type = 'image/png'
            elif clean_bucket in ('dictionary-audios', 'exam-audios'):
                guessed_type = 'audio/mpeg'
            else:
                guessed_type = 'application/octet-stream'
        return guessed_type or 'application/octet-stream'

    def _resolve_cache_control(self, clean_bucket: str, content_type: str) -> str:
        if clean_bucket == 'dictionary-images' or content_type.startswith('image/'):
            return 'public, max-age=31536000, immutable'
        if content_type.startswith(('audio/', 'video/')):
            return 'public, max-age=604800'
        return 'public, max-age=86400'

    def _build_head_fallback(self, clean_bucket: str, clean_key: str) -> HttpResponse:
        """Respuesta HEAD estrictamente sin cuerpo (RFC 9110) señalando recurso faltante vía X-Media-Fallback."""
        ct = self._resolve_content_type(clean_bucket, clean_key)
        response = HttpResponse(b'', content_type=ct, status=status.HTTP_200_OK)
        response['Content-Length'] = '0'
        response['Cache-Control'] = 'no-cache'
        response['X-Content-Type-Options'] = 'nosniff'
        response['X-Media-Fallback'] = 'true'
        return response

    def head(self, request, bucket_name: str, file_key: str):
        """
        HEAD /api/media/<bucket_name>/<file_key>
        Implementación dedicada sin cuerpo de respuesta (cumple RFC 9110 §9.3.2):
        evita que Gunicorn envíe bytes de StreamingHttpResponse tras Connection: close
        y elimina los errores 502 en proxies HTTP (Vite/Nginx).
        """
        from urllib.parse import unquote
        clean_key = unquote(file_key).strip('/')
        clean_bucket = bucket_name.strip()

        try:
            resolved_key, content_type, content_length, etag = StorageService.head_file(
                bucket_name=clean_bucket,
                file_key=clean_key,
            )
            final_content_type = self._resolve_content_type(clean_bucket, resolved_key, content_type)
            cache_control = self._resolve_cache_control(clean_bucket, final_content_type)

            if etag:
                quoted_etag = f'"{etag}"'
                if request.META.get('HTTP_IF_NONE_MATCH') == quoted_etag:
                    not_mod = HttpResponse(b'', status=status.HTTP_304_NOT_MODIFIED)
                    not_mod['ETag'] = quoted_etag
                    not_mod['Cache-Control'] = cache_control
                    return not_mod

            response = HttpResponse(b'', content_type=final_content_type, status=status.HTTP_200_OK)
            if content_length:
                response['Content-Length'] = str(content_length)
            response['Accept-Ranges'] = 'bytes'
            response['Content-Disposition'] = 'inline'
            response['Cache-Control'] = cache_control
            if etag:
                response['ETag'] = f'"{etag}"'
            response['X-Content-Type-Options'] = 'nosniff'
            return response

        except StorageFileNotFoundError as e:
            logger.debug(f"MediaProxy HEAD 404 para {clean_bucket}/{clean_key}: {e}")
            return self._build_head_fallback(clean_bucket, clean_key)
        except StorageUnavailableError as e:
            logger.warning(f"MediaProxy HEAD 503 (MinIO inaccesible) para {clean_bucket}/{clean_key}: {e}")
            return self._build_head_fallback(clean_bucket, clean_key)
        except Exception as e:
            logger.error(f"MediaProxy HEAD error controlado para {clean_bucket}/{clean_key}: {e}")
            return self._build_head_fallback(clean_bucket, clean_key)

    def get(self, request, bucket_name: str, file_key: str):
        if request.method == 'HEAD':
            return self.head(request, bucket_name, file_key)
        from urllib.parse import unquote
        clean_key = unquote(file_key).strip('/')
        clean_bucket = bucket_name.strip()
        byte_range = request.META.get('HTTP_RANGE')

        try:
            try:
                stream, content_type, content_length, content_range = StorageService.get_file_stream(
                    bucket_name=clean_bucket,
                    file_key=clean_key,
                    byte_range=byte_range
                )
            except StorageFileNotFoundError:
                # Fallback resiliente usando resolve_file_key de StorageService y variaciones comunes
                resolved_key = StorageService.resolve_file_key(clean_bucket, clean_key)
                if resolved_key and resolved_key != clean_key:
                    stream, content_type, content_length, content_range = StorageService.get_file_stream(
                        bucket_name=clean_bucket,
                        file_key=resolved_key,
                        byte_range=byte_range
                    )
                    clean_key = resolved_key
                else:
                    import os
                    stem, ext = os.path.splitext(clean_key)
                    fallback_keys = [
                        clean_key.capitalize(),
                        clean_key.title(),
                        f"{stem.capitalize()}{ext.lower()}",
                        f"{stem.title()}{ext.lower()}",
                        clean_key.lower(),
                        clean_key.upper(),
                        clean_key.replace("adso_", ""),
                        clean_key.replace("_", " "),
                        clean_key.replace(" ", "_"),
                        clean_key.lower().replace("adso_", ""),
                        f"adso_{clean_key.lower()}",
                    ]
                    found = False
                    for fb_key in fallback_keys:
                        if fb_key != clean_key:
                            try:
                                stream, content_type, content_length, content_range = StorageService.get_file_stream(
                                    bucket_name=clean_bucket,
                                    file_key=fb_key,
                                    byte_range=byte_range
                                )
                                clean_key = fb_key
                                found = True
                                break
                            except StorageFileNotFoundError:
                                continue
                    if not found:
                        raise

            # Generador en trozos para evitar cargar archivos grandes en memoria
            def file_iterator(body_stream, chunk_size=65536):
                try:
                    while True:
                        chunk = body_stream.read(chunk_size)
                        if not chunk:
                            break
                        yield chunk
                finally:
                    if hasattr(body_stream, 'close'):
                        body_stream.close()

            status_code = status.HTTP_206_PARTIAL_CONTENT if content_range else status.HTTP_200_OK

            final_content_type = self._resolve_content_type(clean_bucket, clean_key, content_type)
            etag = StorageService.get_file_etag(clean_bucket, clean_key)

            # Optimización automática y en caliente para imágenes de MinIO (reduce fotos de 5-14MB a ~25-80KB WebP/JPEG)
            if not byte_range and (clean_bucket == 'dictionary-images' or final_content_type.startswith('image/')):
                opt_resp = self._serve_optimized_image(
                    request=request,
                    clean_bucket=clean_bucket,
                    clean_key=clean_key,
                    stream=stream,
                    final_content_type=final_content_type,
                    content_length=content_length or 0,
                    etag=etag or '',
                )
                if opt_resp is not None:
                    return opt_resp

            cache_control = self._resolve_cache_control(clean_bucket, final_content_type)
            if etag:
                quoted_etag = f'"{etag}"'
                if not byte_range and request.META.get('HTTP_IF_NONE_MATCH') == quoted_etag:
                    if hasattr(stream, 'close'):
                        try:
                            stream.close()
                        except Exception:
                            pass
                    not_mod = HttpResponse(status=status.HTTP_304_NOT_MODIFIED)
                    not_mod['ETag'] = quoted_etag
                    not_mod['Cache-Control'] = cache_control
                    return not_mod

            response = StreamingHttpResponse(
                file_iterator(stream),
                content_type=final_content_type,
                status=status_code
            )

            if content_length:
                response['Content-Length'] = str(content_length)

            if content_range:
                response['Content-Range'] = content_range

            response['Accept-Ranges'] = 'bytes'
            response['Content-Disposition'] = 'inline'
            response['Cache-Control'] = cache_control
            if etag:
                response['ETag'] = f'"{etag}"'
            response['X-Content-Type-Options'] = 'nosniff'

            return response

        except StorageFileNotFoundError as e:
            logger.warning(f"MediaProxy 404 detectado para {clean_bucket}/{clean_key} - activando fallback controlado: {e}")
            return build_media_fallback_response(clean_bucket, clean_key, reason='File not found')

        except StorageInvalidRangeError as e:
            logger.warning(f"MediaProxy 416: {clean_bucket}/{clean_key} - {e}")
            return JsonResponse(
                {'error': 'Rango solicitado no satisfacible', 'bucket': clean_bucket, 'file_key': clean_key},
                status=status.HTTP_416_REQUESTED_RANGE_NOT_SATISFIABLE
            )

        except StorageUnavailableError as e:
            logger.warning(f"MediaProxy 503 (MinIO inaccesible): {clean_bucket}/{clean_key} - activando fallback: {e}")
            return build_media_fallback_response(clean_bucket, clean_key, reason='MinIO unavailable')

        except Exception as e:
            logger.error(f"MediaProxy controlado fallback por error: {e}")
            return build_media_fallback_response(clean_bucket, clean_key, reason='Internal Error')

    def delete(self, request, bucket_name: str, file_key: str):
        """
        DELETE /api/media/<bucket_name>/<file_key>/
        Permite eliminar un archivo multimedia en MinIO (solo usuarios autenticados ADMIN/SUPERADMIN/TEACHER).
        """
        from urllib.parse import unquote
        from ..authentication import CustomJWTAuthentication

        jwt_auth = CustomJWTAuthentication()
        try:
            auth_result = jwt_auth.authenticate(request)
        except Exception:
            auth_result = None

        if not auth_result:
            return Response({'error': 'Autenticación requerida para eliminar archivos.'}, status=status.HTTP_401_UNAUTHORIZED)

        user, _ = auth_result
        user_role = str(getattr(user, 'role_id', '') or getattr(user, 'role', '')).upper()
        if user_role not in ('SUPERADMIN', 'ADMIN', 'TEACHER'):
            return Response({'error': 'No tienes permisos para eliminar archivos multimedia.'}, status=status.HTTP_403_FORBIDDEN)

        clean_bucket = bucket_name.strip()
        clean_key = unquote(file_key).strip('/')
        if clean_bucket in ('exam-audios', 'exam-submissions') and user_role != 'SUPERADMIN':
            return Response({'error': 'No se permite eliminar recursos del examen.'}, status=status.HTTP_403_FORBIDDEN)

        deleted = StorageService.delete_file(clean_bucket, clean_key)
        if not deleted:
            return Response({'error': 'No se pudo eliminar el archivo en MinIO.'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        return Response({'deleted': True, 'bucket': clean_bucket, 'file_key': clean_key}, status=status.HTTP_200_OK)


class MediaUploadAPIView(APIView):
    """
    POST /api/media/upload/
    
    Subida directa de archivos multimedia al storage interno de MinIO con:
    - Validación estricta de formato y tamaño por tipo de archivo.
    - Optimización automática de imágenes (redimensionamiento + compresión WebP).
    - Reemplazo seguro opcional (replace_key / previous_url) eliminando el recurso previo.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        uploaded_file = request.FILES.get('file')
        bucket_name = (request.data.get('bucket') or 'dictionary-images').strip()
        replace_key = (request.data.get('replace_key') or '').strip()
        previous_url = (request.data.get('previous_url') or '').strip()

        if not uploaded_file:
            return Response({'error': 'No se proporcionó ningún archivo.'}, status=status.HTTP_400_BAD_REQUEST)

        # Validación RBAC: Diccionario restringido a ADMIN y SUPERADMIN
        user = request.user
        user_role = str(getattr(user, 'role_id', '') or getattr(user, 'role', '')).upper()
        if bucket_name.startswith('dictionary-') and user_role not in ('SUPERADMIN', 'ADMIN'):
            return Response(
                {'error': 'Acceso restringido: Solo ADMIN y SUPERADMIN pueden subir multimedia al diccionario.'},
                status=status.HTTP_403_FORBIDDEN
            )

        try:
            processed = validate_and_optimize_upload(
                file_obj=uploaded_file,
                bucket_name=bucket_name,
                filename=uploaded_file.name,
                content_type=uploaded_file.content_type,
            )
        except MediaValidationError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        import uuid
        unique_filename = f"{uuid.uuid4().hex}{processed.extension}"

        try:
            proxy_url = StorageService.upload_file(
                bucket_name=bucket_name,
                file_key=unique_filename,
                file_data=processed.data,
                content_type=processed.content_type,
            )

            # Limpieza opcional de archivo reemplazado (solo dentro del mismo bucket)
            old_key = replace_key
            if not old_key and previous_url and f"/{bucket_name}/" in previous_url:
                old_key = previous_url.split(f"/{bucket_name}/", 1)[1].strip('/')
            replaced = False
            if old_key and old_key != unique_filename:
                replaced = StorageService.delete_file(bucket_name, old_key)

            return Response({
                'file_key': unique_filename,
                'bucket': bucket_name,
                'proxy_url': proxy_url,
                'url': proxy_url,
                'size': processed.optimized_size,
                'original_size': processed.original_size,
                'saved_bytes': processed.saved_bytes,
                'saved_percent': processed.saved_percent,
                'optimized': processed.optimized,
                'width': processed.width,
                'height': processed.height,
                'content_type': processed.content_type,
                'replaced_previous': replaced,
            }, status=status.HTTP_201_CREATED)

        except StorageUnavailableError as e:
            return Response({
                'error': 'No se pudo guardar el archivo: MinIO no disponible.',
                'detail': str(e)
            }, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except Exception as e:
            return Response({'error': f'Error al subir archivo: {str(e)}'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
