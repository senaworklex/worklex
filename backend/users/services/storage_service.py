"""
StorageService - Servicio de almacenamiento interno para WorkLex basado en MinIO / S3.

Reglas del servicio:
1. Conexión lazy a MinIO mediante red interna Docker (minio:9000).
2. Cero URLs directas a MinIO: el servicio genera URIs relativas de proxy Django (/api/media/...).
3. Arranque desacoplado y resiliente: si MinIO está apagado o reiniciando, Django no se cae.
4. Soporte para streaming de archivos multimedia con FileResponse / StreamingHttpResponse.
"""

import io
import logging
import mimetypes
import os
from typing import Optional, Tuple, BinaryIO, Union
from urllib.parse import quote

from django.conf import settings

logger = logging.getLogger(__name__)


class StorageError(Exception):
    """Excepción base para errores de almacenamiento."""
    pass


class StorageUnavailableError(StorageError):
    """Excepción lanzada cuando MinIO o el servicio de almacenamiento no está accesible."""
    pass


class StorageFileNotFoundError(StorageError):
    """Excepción lanzada cuando el archivo solicitado no existe en el bucket."""
    pass


class StorageInvalidRangeError(StorageError):
    """Excepción lanzada cuando el rango de bytes solicitado no es válido (HTTP 416)."""
    pass


class StorageService:
    """
    Cliente de almacenamiento S3/MinIO con inicialización lazy y manejo desacoplado de errores.
    """

    _client = None
    _buckets_verified = set()
    _key_catalog = {}
    _resolved_keys_cache = {}
    _bucket_keys_cache = {}  # bucket_name -> (expires_at_monotonic, set[str])

    # Buckets estándar del sistema WorkLex
    BUCKETS = getattr(settings, 'MINIO_BUCKETS', {
        'DICTIONARY_IMAGES': 'dictionary-images',
        'DICTIONARY_AUDIOS': 'dictionary-audios',
        'DICTIONARY_VIDEOS': 'dictionary-videos',
        'EXAM_AUDIOS': 'exam-audios',
        'EXAM_SUBMISSIONS': 'exam-submissions',
    })

    @classmethod
    def get_client(cls):
        """
        Obtiene el cliente boto3 S3 de manera lazy.
        Si boto3 no está disponible o falla la instanciación, genera una excepción controlada.
        """
        if cls._client is not None:
            return cls._client

        try:
            import boto3
            from botocore import UNSIGNED
            from botocore.client import Config
        except ImportError:
            logger.error("boto3 no está instalado en el entorno de Python.")
            raise StorageUnavailableError("El cliente boto3 no está disponible en el backend.")

        raw_endpoint = str(
            getattr(settings, 'MINIO_ENDPOINT', '') or
            os.getenv('MINIO_ENDPOINT', '') or
            'http://minio:9000'
        ).strip().strip('\'"')
        raw_endpoint = "".join(raw_endpoint.split())
        if not raw_endpoint:
            raw_endpoint = 'http://minio:9000'

        use_ssl = getattr(settings, 'MINIO_USE_SSL', False)

        # Parsear protocolo y host:puerto
        if raw_endpoint.startswith(('http://', 'https://')):
            from urllib.parse import urlparse
            parsed = urlparse(raw_endpoint)
            protocol = parsed.scheme or ('https' if use_ssl else 'http')
            host_port = parsed.netloc or parsed.path
        else:
            protocol = 'https' if use_ssl else 'http'
            host_port = raw_endpoint

        host_port = host_port.strip('/')

        # En la red docker 'worklex_network', 'worklex_minio' tiene el alias DNS 'minio'.
        # Los guiones bajos ('_') violan el estándar DNS RFC 1123 y son rechazados por botocore
        # como "Invalid endpoint: http://worklex_minio:9000". Sanitizamos hacia el alias RFC válido:
        if 'worklex_minio' in host_port:
            host_port = host_port.replace('worklex_minio', 'minio')

        endpoint_url = f"{protocol}://{host_port}"

        access_key = (
            getattr(settings, 'AWS_ACCESS_KEY_ID', None) or
            getattr(settings, 'MINIO_ACCESS_KEY', None) or
            os.getenv('AWS_ACCESS_KEY_ID') or
            os.getenv('MINIO_ROOT_USER') or
            os.getenv('MINIO_ACCESS_KEY') or
            os.getenv('MINIO_USER', 'admin')
        )
        secret_key = (
            getattr(settings, 'AWS_SECRET_ACCESS_KEY', None) or
            getattr(settings, 'MINIO_SECRET_KEY', None) or
            os.getenv('AWS_SECRET_ACCESS_KEY') or
            os.getenv('MINIO_ROOT_PASSWORD') or
            os.getenv('MINIO_SECRET_KEY') or
            os.getenv('MINIO_PASSWORD') or
            ''
        )
        allow_anonymous = bool(getattr(settings, 'S3_ALLOW_ANONYMOUS', True))
        if not secret_key and not allow_anonymous:
            raise StorageUnavailableError(
                "Credencial MINIO_SECRET_KEY no disponible (verifica HashiCorp Vault o entorno local)."
            )

        try:
            use_unsigned = (not secret_key) and allow_anonymous
            s3_config = Config(
                signature_version=UNSIGNED if use_unsigned else 's3v4',
                s3={'addressing_style': 'path'},
                connect_timeout=5,
                read_timeout=15,
                retries={'max_attempts': 3}
            )
            client_kwargs = {
                'endpoint_url': endpoint_url,
                'config': s3_config,
                'region_name': 'us-east-1',
            }
            if not use_unsigned:
                client_kwargs['aws_access_key_id'] = access_key
                client_kwargs['aws_secret_access_key'] = secret_key

            cls._client = boto3.client('s3', **client_kwargs)
            return cls._client
        except Exception as e:
            logger.error(f"Error inicializando cliente S3 ({endpoint_url}): {e}")
            raise StorageUnavailableError(f"No fue posible conectar con el almacenamiento S3 ({endpoint_url}): {e}")

    @classmethod
    def ensure_bucket_exists(cls, bucket_name: str) -> bool:
        """
        Verifica si un bucket existe de forma idempotente, creándolo si es necesario.
        Retorna True si el bucket está listo, False si no pudo verificarse por desconexión.
        """
        if bucket_name in cls._buckets_verified:
            return True

        try:
            client = cls.get_client()
            client.head_bucket(Bucket=bucket_name)
            cls._buckets_verified.add(bucket_name)
            return True
        except StorageUnavailableError:
            return False
        except Exception as e:
            # Puede ser 404 Not Found -> crearlo
            error_code = getattr(getattr(e, 'response', {}), 'get', lambda _: {})('Error', {}).get('Code', '')
            if error_code in ('404', 'NoSuchBucket', 'NotFound') or '404' in str(e):
                try:
                    client = cls.get_client()
                    client.create_bucket(Bucket=bucket_name)
                    cls._buckets_verified.add(bucket_name)
                    logger.info(f"Bucket creado exitosamente: {bucket_name}")
                    default_bucket = getattr(settings, 'MINIO_DEFAULT_BUCKET', 'worklex-media')
                    if bucket_name in {default_bucket, 'dictionary-images', 'dictionary-audios', 'dictionary-videos'}:
                        cls.set_public_policy(bucket_name)
                    return True
                except Exception as create_err:
                    create_code = getattr(getattr(create_err, 'response', {}), 'get', lambda _: {})('Error', {}).get('Code', '')
                    if create_code in ('BucketAlreadyOwnedByYou', 'BucketAlreadyExists') or 'already exists' in str(create_err).lower():
                        cls._buckets_verified.add(bucket_name)
                        return True
                    logger.warning(f"No se pudo crear el bucket '{bucket_name}': {create_err}")
                    return False
            else:
                logger.warning(f"Verificación de bucket '{bucket_name}' no disponible: {e}")
                return False

    @classmethod
    def set_public_policy(cls, bucket_name: str):
        """Aplica política pública de lectura y descarga (anónima) al bucket."""
        try:
            import json
            client = cls.get_client()
            policy = {
                "Version": "2012-10-17",
                "Statement": [
                    {
                        "Sid": "PublicReadGetObject",
                        "Effect": "Allow",
                        "Principal": "*",
                        "Action": ["s3:GetObject"],
                        "Resource": [f"arn:aws:s3:::{bucket_name}/*"]
                    }
                ]
            }
            client.put_bucket_policy(Bucket=bucket_name, Policy=json.dumps(policy))
            logger.info(f"Política pública de descarga configurada exitosamente para '{bucket_name}'.")
        except Exception as e:
            # SeaweedFS S3 en modo pruebas puede responder NotImplemented para PutBucketPolicy
            if 'NotImplemented' in str(e) or 'MethodNotAllowed' in str(e):
                logger.debug(f"PutBucketPolicy no requerido/soportado por el proveedor S3 para '{bucket_name}'.")
            else:
                logger.warning(f"No se pudo aplicar política pública S3 para '{bucket_name}': {e}")

    @classmethod
    def ensure_all_buckets(cls):
        """Intenta asegurar todos los buckets estándar de forma silenciosa y no bloqueante con permisos públicos."""
        default_bucket = getattr(settings, 'MINIO_DEFAULT_BUCKET', 'worklex-media')
        public_buckets = {default_bucket, 'dictionary-images', 'dictionary-audios', 'dictionary-videos'}
        for name in cls.BUCKETS.values():
            try:
                cls.ensure_bucket_exists(name)
                if name in public_buckets:
                    cls.set_public_policy(name)
            except Exception as e:
                logger.warning(f"Bucket '{name}' pendiente de inicialización: {e}")

    @classmethod
    def upload_file(
        cls,
        bucket_name: str,
        file_key: str,
        file_data: Union[bytes, BinaryIO, io.BytesIO],
        content_type: Optional[str] = None,
        cache_control: Optional[str] = None
    ) -> str:
        """
        Sube un archivo a MinIO y retorna la URL relativa de proxy para el frontend.
        Ejemplo retornado: '/api/media/dictionary-images/word-123.webp'
        """
        # Determinar tipo de contenido si no se proporcionó
        if not content_type:
            guessed_type, _ = mimetypes.guess_type(file_key)
            content_type = guessed_type or 'application/octet-stream'

        if not cache_control:
            if content_type.startswith('image/'):
                cache_control = 'public, max-age=31536000, immutable'
            elif content_type.startswith(('audio/', 'video/')):
                cache_control = 'public, max-age=604800'
            else:
                cache_control = 'public, max-age=86400'

        # Normalizar datos a bytes o archivo binario
        body = file_data
        if hasattr(file_data, 'read'):
            # Objeto tipo archivo (Django UploadedFile, BytesIO)
            if hasattr(file_data, 'seek'):
                file_data.seek(0)
            body = file_data.read()
        elif not isinstance(file_data, bytes):
            body = bytes(file_data)

        try:
            client = cls.get_client()
            cls.ensure_bucket_exists(bucket_name)
            try:
                client.put_object(
                    Bucket=bucket_name,
                    Key=file_key,
                    Body=body,
                    ContentType=content_type,
                    CacheControl=cache_control
                )
            except Exception as put_err:
                if 'NoSuchBucket' in str(put_err):
                    cls._buckets_verified.discard(bucket_name)
                    cls.ensure_bucket_exists(bucket_name)
                    client.put_object(
                        Bucket=bucket_name,
                        Key=file_key,
                        Body=body,
                        ContentType=content_type,
                        CacheControl=cache_control
                    )
                else:
                    raise
            # Invalidar caché de catálogo para que el nuevo archivo sea visible de inmediato
            cls._key_catalog.pop(bucket_name, None)
            cls._bucket_keys_cache.pop(bucket_name, None)
            cls._resolved_keys_cache.pop((bucket_name, file_key.strip('/').lower()), None)
            logger.info(f"Archivo subido exitosamente a S3 ({bucket_name}/{file_key})")
            return cls.get_proxy_url(bucket_name, file_key)
        except Exception as e:
            logger.warning(f"Advertencia al almacenar archivo en MinIO ({bucket_name}/{file_key}): {e}. Retornando URL de proxy.")
            return cls.get_proxy_url(bucket_name, file_key)

    @classmethod
    def _normalize_key_component(cls, s: str) -> str:
        """Normaliza una cadena eliminando espacios, guiones bajos, guiones y convirtiendo a minúsculas."""
        import re
        return re.sub(r'[\s_\-]+', '', s).lower()

    @classmethod
    def _detect_content_type(cls, file_key: str, raw_content_type: Optional[str] = None) -> str:
        guessed_type, _ = mimetypes.guess_type(file_key)
        ext = os.path.splitext(file_key)[1].lower()
        extension_mime_map = {
            '.mp3': 'audio/mpeg',
            '.wav': 'audio/wav',
            '.ogg': 'audio/ogg',
            '.m4a': 'audio/mp4',
            '.png': 'image/png',
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.jfif': 'image/jpeg',
            '.webp': 'image/webp',
            '.svg': 'image/svg+xml',
            '.mp4': 'video/mp4',
            '.webm': 'video/webm',
        }
        if ext in extension_mime_map:
            return extension_mime_map[ext]
        if guessed_type:
            return guessed_type
        if raw_content_type and raw_content_type != 'application/octet-stream':
            return raw_content_type
        return 'application/octet-stream'

    @classmethod
    def resolve_file_key(cls, bucket_name: str, file_key: str) -> Optional[str]:
        """
        Resuelve una clave de archivo en MinIO de manera case-insensitive y tolerante a variaciones.
        Resuelve 'input.png' -> 'Input.png', 'input.mp3' -> 'Input.mp3', etc.
        """
        clean_key = (file_key or '').strip('/')
        if not clean_key:
            return None

        cache_key = (bucket_name, clean_key.lower())
        if cache_key in cls._resolved_keys_cache:
            return cls._resolved_keys_cache[cache_key]

        # 1. Candidatos rápidos directos
        stem, ext = os.path.splitext(clean_key)
        ext_lower = ext.lower()
        clean_stem = stem.replace('adso_', '').strip()

        quick_candidates = [
            clean_key,
            f"{stem.capitalize()}{ext_lower}",
            f"{stem.title()}{ext_lower}",
            f"{stem.lower()}{ext_lower}",
            f"{stem.upper()}{ext_lower}",
            f"{clean_stem.capitalize()}{ext_lower}",
            f"{clean_stem.title()}{ext_lower}",
            f"{clean_stem.lower()}{ext_lower}",
            f"{stem.replace('_', ' ').capitalize()}{ext_lower}",
            f"{stem.replace('_', ' ').title()}{ext_lower}",
            f"{stem.replace(' ', '_').capitalize()}{ext_lower}",
            f"{stem.replace(' ', '_').title()}{ext_lower}",
            f"{clean_stem.replace('_', ' ').capitalize()}{ext_lower}",
            f"{clean_stem.replace('_', ' ').title()}{ext_lower}",
            f"{clean_stem.replace(' ', '_').capitalize()}{ext_lower}",
            f"{clean_stem.replace(' ', '_').title()}{ext_lower}",
        ]

        seen = set()
        for cand in quick_candidates:
            if cand and cand not in seen:
                seen.add(cand)
                if cls.file_exists(bucket_name, cand):
                    cls._resolved_keys_cache[cache_key] = cand
                    return cand

        # 2. Catálogo completo del bucket (list_objects_v2) si los candidatos directos fallan
        try:
            client = cls.get_client()
            if bucket_name not in cls._key_catalog:
                catalog = {}
                paginator = client.get_paginator('list_objects_v2')
                for page in paginator.paginate(Bucket=bucket_name):
                    for obj in page.get('Contents', []):
                        real_key = obj['Key']
                        obj_stem, obj_ext = os.path.splitext(real_key)
                        norm_stem = cls._normalize_key_component(obj_stem.replace('adso_', ''))
                        norm_ext = obj_ext.lower().strip('.')

                        catalog[f"{norm_stem}.{norm_ext}"] = real_key
                        catalog[cls._normalize_key_component(real_key)] = real_key
                        if norm_stem not in catalog:
                            catalog[norm_stem] = real_key
                        # También indexar la primera palabra cuando el archivo incluye descripción (ej. "API A system...mp3")
                        first_token = obj_stem.replace('adso_', '').strip().split(' ')[0].strip('_-()')
                        norm_first = cls._normalize_key_component(first_token)
                        if norm_first and len(norm_first) >= 2 and f"first:{norm_first}" not in catalog:
                            catalog[f"first:{norm_first}"] = real_key

                cls._key_catalog[bucket_name] = catalog

            bucket_map = cls._key_catalog.get(bucket_name, {})
            req_norm_stem = cls._normalize_key_component(clean_stem)
            req_norm_ext = ext_lower.strip('.')

            # Prioridad 1: stem normalizado + extensión exacta
            match_key = bucket_map.get(f"{req_norm_stem}.{req_norm_ext}")
            if match_key:
                cls._resolved_keys_cache[cache_key] = match_key
                return match_key

            # Prioridad 2: clave completa normalizada
            match_key = bucket_map.get(cls._normalize_key_component(clean_key))
            if match_key:
                cls._resolved_keys_cache[cache_key] = match_key
                return match_key

            # Prioridad 3: stem coincidente (ej: solicitó .png pero en MinIO está en .jpg o .jfif)
            match_key = bucket_map.get(req_norm_stem)
            if match_key:
                cls._resolved_keys_cache[cache_key] = match_key
                return match_key

            # Prioridad 4: coincidencia por primera palabra del archivo (ej. "api.mp3" -> "API A system communication interface.mp3")
            match_key = bucket_map.get(f"first:{req_norm_stem}")
            if match_key:
                cls._resolved_keys_cache[cache_key] = match_key
                return match_key

            # Prioridad 5: alias semánticos directos hacia archivos reales existentes en MinIO
            stem_aliases = {
                'condition': ('conditional',),
                'asynchronous': ('async',),
                'docker': ('containerization',),
                'continuousintegration': ('cicd',),
                'gitcommit': ('commit',),
                'backup': ('backup', 'back_up'),
                'callback': ('callback', 'call_back'),
                'feature': ('features', 'feature'),
                'features': ('feature', 'features'),
                'scalability': ('scalabilitytesting',),
                'code': ('codereview', 'script'),
                'microservices': ('service',),
                'vulnerability': ('security', 'firewall'),
                'sqlquery': ('query', 'sql'),
                'unit_testing': ('testing',),
                'unittesting': ('testing',),
            }
            for alias in stem_aliases.get(req_norm_stem, ()):
                alias_norm = cls._normalize_key_component(alias)
                match_key = (
                    bucket_map.get(f"{alias_norm}.{req_norm_ext}")
                    or bucket_map.get(alias_norm)
                    or bucket_map.get(f"first:{alias_norm}")
                )
                if match_key:
                    cls._resolved_keys_cache[cache_key] = match_key
                    return match_key

        except Exception as cat_err:
            logger.warning(f"No fue posible consultar catálogo de objetos en '{bucket_name}': {cat_err}")

        return None

    @classmethod
    def get_file_stream(cls, bucket_name: str, file_key: str, byte_range: Optional[str] = None) -> Tuple[BinaryIO, str, int, Optional[str]]:
        """
        Obtiene el stream de lectura de un objeto en MinIO.
        Retorna (stream, content_type, content_length, content_range).
        Lanza StorageFileNotFoundError si el objeto no existe.
        Lanza StorageUnavailableError si MinIO no responde.
        """
        client = cls.get_client()

        try:
            params = {'Bucket': bucket_name, 'Key': file_key}
            if byte_range:
                params['Range'] = byte_range
            response = client.get_object(**params)
            stream = response['Body']
            content_type = cls._detect_content_type(file_key, response.get('ContentType'))
            content_length = response.get('ContentLength', 0)
            content_range = response.get('ContentRange', None)
            return stream, content_type, content_length, content_range
        except StorageUnavailableError:
            raise
        except Exception as e:
            error_code = getattr(getattr(e, 'response', {}), 'get', lambda _: {})('Error', {}).get('Code', '')
            if error_code in ('NoSuchKey', '404', 'NotFound') or 'NoSuchKey' in str(e):
                resolved_key = cls.resolve_file_key(bucket_name, file_key)
                if resolved_key and resolved_key != file_key:
                    try:
                        logger.info(f"StorageService: Clave normalizada case-insensitive '{file_key}' -> '{resolved_key}' en bucket '{bucket_name}'")
                        params = {'Bucket': bucket_name, 'Key': resolved_key}
                        if byte_range:
                            params['Range'] = byte_range
                        response = client.get_object(**params)
                        stream = response['Body']
                        content_type = cls._detect_content_type(resolved_key, response.get('ContentType'))
                        content_length = response.get('ContentLength', 0)
                        content_range = response.get('ContentRange', None)
                        return stream, content_type, content_length, content_range
                    except Exception as retry_err:
                        logger.warning(f"Error al reintentar clave resuelta '{resolved_key}': {retry_err}")
                raise StorageFileNotFoundError(f"Archivo '{file_key}' no encontrado en el bucket '{bucket_name}'.")
            if error_code in ('InvalidRange', '416') or 'InvalidRange' in str(e):
                raise StorageInvalidRangeError(f"Rango de bytes no satisfacible para '{file_key}'.")
            
            # Posible caída de red o timeout
            logger.error(f"Error al consultar archivo en MinIO ({bucket_name}/{file_key}): {e}")
            raise StorageUnavailableError(f"Servicio de almacenamiento no accesible: {e}")

    @classmethod
    def delete_file(cls, bucket_name: str, file_key: str) -> bool:
        """
        Elimina un archivo de MinIO e invalida cachés locales. Retorna True si se ejecutó con éxito.
        """
        client = cls.get_client()
        try:
            clean_key = (file_key or '').strip('/')
            client.delete_object(Bucket=bucket_name, Key=clean_key)
            cls._key_catalog.pop(bucket_name, None)
            cls._bucket_keys_cache.pop(bucket_name, None)
            cls._resolved_keys_cache.pop((bucket_name, clean_key.lower()), None)
            return True
        except Exception as e:
            logger.warning(f"Error al eliminar archivo '{file_key}' de '{bucket_name}': {e}")
            return False

    @classmethod
    def head_file(cls, bucket_name: str, file_key: str) -> Tuple[str, str, int, Optional[str]]:
        """
        Obtiene los metadatos de un objeto en MinIO vía S3 HEAD sin descargar su cuerpo.
        Retorna (resolved_key, content_type, content_length, etag).
        """
        client = cls.get_client()
        clean_key = (file_key or '').strip('/')

        def _do_head(key: str) -> Tuple[str, str, int, Optional[str]]:
            meta = client.head_object(Bucket=bucket_name, Key=key)
            ct = cls._detect_content_type(key, meta.get('ContentType'))
            cl = int(meta.get('ContentLength') or 0)
            raw_etag = meta.get('ETag')
            etag = str(raw_etag).strip('"') if raw_etag else None
            return key, ct, cl, etag

        try:
            return _do_head(clean_key)
        except StorageUnavailableError:
            raise
        except Exception as e:
            error_code = getattr(getattr(e, 'response', {}), 'get', lambda _: {})('Error', {}).get('Code', '')
            if error_code in ('NoSuchKey', '404', 'NotFound') or '404' in str(e) or 'NoSuchKey' in str(e):
                resolved_key = cls.resolve_file_key(bucket_name, clean_key)
                if resolved_key and resolved_key != clean_key:
                    try:
                        return _do_head(resolved_key)
                    except Exception:
                        pass
                raise StorageFileNotFoundError(f"Archivo '{clean_key}' no encontrado en el bucket '{bucket_name}'.")
            logger.error(f"Error en HEAD de archivo MinIO ({bucket_name}/{clean_key}): {e}")
            raise StorageUnavailableError(f"Servicio de almacenamiento no accesible: {e}")

    @classmethod
    def list_bucket_keys(cls, bucket_name: str, ttl_seconds: int = 60) -> Optional[set]:
        """
        Lista y cachea brevemente todas las claves reales existentes en un bucket S3/MinIO.
        Retorna None si MinIO no está disponible (degradación controlada).
        """
        import time
        now = time.monotonic()
        cached = cls._bucket_keys_cache.get(bucket_name)
        if cached and cached[0] > now:
            return cached[1]
        try:
            client = cls.get_client()
            keys = set()
            paginator = client.get_paginator('list_objects_v2')
            for page in paginator.paginate(Bucket=bucket_name):
                for obj in page.get('Contents', []):
                    if obj.get('Size', 0) > 0:
                        keys.add(obj['Key'])
            cls._bucket_keys_cache[bucket_name] = (now + ttl_seconds, keys)
            return keys
        except Exception as exc:
            logger.warning(f"No se pudo listar claves del bucket '{bucket_name}': {exc}")
            return cached[1] if cached else None

    @classmethod
    def get_file_etag(cls, bucket_name: str, file_key: str) -> Optional[str]:
        """Obtiene el ETag de un objeto para validación condicional HTTP 304."""
        try:
            client = cls.get_client()
            meta = client.head_object(Bucket=bucket_name, Key=file_key.strip('/'))
            etag = meta.get('ETag')
            return str(etag).strip('"') if etag else None
        except Exception:
            return None

    @classmethod
    def file_exists(cls, bucket_name: str, file_key: str) -> bool:
        """
        Verifica si un archivo existe en MinIO sin descargarlo.
        """
        client = cls.get_client()
        try:
            client.head_object(Bucket=bucket_name, Key=file_key)
            return True
        except Exception:
            return False

    @classmethod
    def get_proxy_url(cls, bucket_name: str, file_key: str) -> str:
        """
        Genera la URL relativa de proxy para el frontend.
        Cero exposición de MinIO: el frontend consulta directamente a Django.
        Ejemplo: /api/media/dictionary-images/sample.jpg
        """
        prefix = getattr(settings, 'MINIO_PUBLIC_URL_PREFIX', '/api/media/').rstrip('/')
        return f"{prefix}/{bucket_name}/{file_key}"
