"""
practice_views.py - Endpoints independientes de Práctica Formativa (Grammar, Reading y Guided Writing).

No interfiere con el examen diagnóstico, no modifica TestResult ni usa reconocimiento de voz.
"""

from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from ..authentication import OptionalJWTAuthentication
from ..services.practice_bank import (
    evaluate_grammar_attempt,
    evaluate_reading_attempt,
    evaluate_writing_attempt,
    get_filtered_practice_bank,
)


class PracticeModulesAPIView(APIView):
    """
    GET /api/practice/modules/?program=adso|mecanica&level=basic|intermediate|advanced&module=grammar|reading|writing
    """
    authentication_classes = [OptionalJWTAuthentication]
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        program = request.query_params.get('program', '')
        level = request.query_params.get('level', '')
        module = request.query_params.get('module', '')
        data = get_filtered_practice_bank(program=program, level=level, module=module)
        return Response(data, status=status.HTTP_200_OK)


class PracticeEvaluateGrammarAPIView(APIView):
    """
    POST /api/practice/evaluate-grammar/
    Body: { "exercise_id": "...", "sentence": "...", "tokens": [...], "matches": {...}, "selected_option": "..." }
    """
    authentication_classes = [OptionalJWTAuthentication]
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        exercise_id = str(request.data.get('exercise_id') or '').strip()
        if not exercise_id:
            return Response({'error': 'exercise_id es requerido.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            result = evaluate_grammar_attempt(exercise_id, request.data)
            return Response(result, status=status.HTTP_200_OK)
        except KeyError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_404_NOT_FOUND)
        except ValueError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)


class PracticeEvaluateReadingAPIView(APIView):
    """
    POST /api/practice/evaluate-reading/
    Body: { "passage_id": "...", "answers": { "q1": 0, "q2": 1, ... } }
    """
    authentication_classes = [OptionalJWTAuthentication]
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        passage_id = str(request.data.get('passage_id') or '').strip()
        answers = request.data.get('answers')
        if not passage_id or not isinstance(answers, dict):
            return Response(
                {'error': 'passage_id y answers (objeto) son requeridos.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            result = evaluate_reading_attempt(passage_id, answers)
            return Response(result, status=status.HTTP_200_OK)
        except KeyError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_404_NOT_FOUND)


class PracticeEvaluateWritingAPIView(APIView):
    """
    POST /api/practice/evaluate-writing/
    Body: { "prompt_id": "...", "text": "..." }
    """
    authentication_classes = [OptionalJWTAuthentication]
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        prompt_id = str(request.data.get('prompt_id') or '').strip()
        text = str(request.data.get('text') or '')
        if not prompt_id:
            return Response({'error': 'prompt_id es requerido.'}, status=status.HTTP_400_BAD_REQUEST)
        if not text.strip():
            return Response({'error': 'Escribe tu respuesta antes de evaluar.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            result = evaluate_writing_attempt(prompt_id, text)
            return Response(result, status=status.HTTP_200_OK)
        except KeyError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_404_NOT_FOUND)
