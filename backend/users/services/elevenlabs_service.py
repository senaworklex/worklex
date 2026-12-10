"""
elevenlabs_service.py - Módulo deshabilitado por política de WorkLex SENA.

WorkLex reproduce exclusivamente los archivos de audio reales almacenados en MinIO
(`dictionary-audios`), sin síntesis de voz externa (ElevenLabs) ni voces robóticas TTS.
"""

from .storage_service import StorageService


class ElevenLabsService:
    BUCKET_NAME = StorageService.BUCKETS.get('DICTIONARY_AUDIOS', 'dictionary-audios')

    @classmethod
    def get_or_create_audio(cls, text: str, question_id: str = None) -> dict:
        clean_text = (text or '').strip()
        if not clean_text:
            return {'audio_url': None, 'cached': False, 'error': 'Texto vacío'}

        candidate_key = f"{clean_text.lower().replace(' ', '_')}.mp3"
        resolved = StorageService.resolve_file_key(cls.BUCKET_NAME, candidate_key)
        if resolved:
            return {
                'audio_url': StorageService.get_proxy_url(cls.BUCKET_NAME, resolved),
                'file_key': resolved,
                'cached': True,
            }

        return {
            'audio_url': None,
            'cached': False,
            'message': 'Este término no cuenta con audio cargado en MinIO.',
        }
