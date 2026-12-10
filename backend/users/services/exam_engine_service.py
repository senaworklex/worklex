# backend/users/services/exam_engine_service.py
import random
import logging
from typing import List, Dict, Optional, Any
from django.db.models import Q
from users.Models.modelsSENA import DigitalDictionary, Subject
from users.dictionary_programs import program_q, canonical_program_key, extract_ficha_code, clean_program_name, PROGRAM_NAMES, PROGRAM_ADSO, PROGRAM_MECANICA, PROGRAM_MULTIMEDIA
from users.services.storage_service import StorageService

logger = logging.getLogger(__name__)

CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2']
COMPETENCIES = ['Listening', 'Speaking', 'Writing', 'Reading', 'Grammar']
SPEAKING_PASS_THRESHOLD = 70

LEVEL_PASS_THRESHOLDS = {
    'A1': 60,
    'A2': 60,
    'B1': 65,
    'B2': 70,
}


def get_difficulty_tier(difficulty: int) -> str:
    if difficulty <= 3:
        return 'Easy'
    if difficulty <= 6:
        return 'Medium'
    return 'Hard'


# ============================================================================
# BANCOS PEDAGÓGICOS OFICIALES DE WRITING / GRAMMAR POR PROGRAMA FORMATIVO
# 100% AISLADOS POR NÚCLEO TÉCNICO:
#   Tipo A: Sintaxis (Sentence Ordering)
#   Tipo B: Morfología y Uso en Contexto (Collocations & Fill-in-the-blank)
#   Tipo C: Reemplazo por Sinónimo en Contexto
# ============================================================================

PROGRAM_WRITING_EXERCISES: Dict[str, List[Dict[str, Any]]] = {
    'ADSO': [
        # Nivel A1 (calibrado para principiantes en desarrollo de software)
        {
            'type_category': 'Tipo A - Sintaxis (A1)',
            'level': 'A1',
            'question': "Order the words to make a clear basic sentence:",
            'prompt': "saves / the / file / user / the",
            'options': [
                "The user saves the file.",
                "Saves the file user the.",
                "The file user saves the.",
                "User the saves file the."
            ],
            'correct_answer': "The user saves the file.",
            'difficulty': 1,
            'word': 'File',
        },
        {
            'type_category': 'Tipo B - Vocabulario en Contexto (A1)',
            'level': 'A1',
            'question': "Choose the best word to complete this basic sentence:",
            'prompt': "Please enter your email and _____ to log in to the application.",
            'options': ["password", "hammer", "screen", "loop"],
            'correct_answer': "password",
            'difficulty': 1,
            'word': 'Login',
        },
        {
            'type_category': 'Tipo B - Gramática Básica (A1)',
            'level': 'A1',
            'question': "Complete the sentence with the correct verb form:",
            'prompt': "The developer _____ clean code every day.",
            'options': ["writes", "write", "writing", "written"],
            'correct_answer': "writes",
            'difficulty': 2,
            'word': 'Code',
        },
        # Tipo A - Sintaxis (A2 calibrado — claro y progresivo)
        {
            'type_category': 'Tipo A - Sintaxis (A2)',
            'level': 'A2',
            'question': "Order the sentence components into a grammatically correct structure:",
            'prompt': "the / fixes / developer / bug / a / today",
            'options': [
                "The developer fixes a bug today.",
                "Fixes the bug developer a today.",
                "Today a bug fixes developer the.",
                "The bug developer today fixes a."
            ],
            'correct_answer': "The developer fixes a bug today.",
            'difficulty': 3,
            'word': 'Bug',
        },
        {
            'type_category': 'Tipo A - Sintaxis',
            'level': 'B1',
            'question': "Order the sentence components into a grammatically correct structure:",
            'prompt': "the / validates / middleware / token / authentication / before / request / the",
            'options': [
                "The middleware validates the authentication token before the request.",
                "The authentication validates the request middleware before token the.",
                "Before validates the middleware request token the authentication.",
                "The token middleware before the request authentication validates."
            ],
            'correct_answer': "The middleware validates the authentication token before the request.",
            'difficulty': 5,
            'word': 'Middleware',
        },
        {
            'type_category': 'Tipo A - Sintaxis',
            'level': 'B1',
            'question': "Order the sentence components into a grammatically correct structure:",
            'prompt': "database / the / relational / stores / records / user / table / in / a",
            'options': [
                "The relational database stores user records in a table.",
                "In a table relational stores the database user records.",
                "Stores records database user in the relational a table.",
                "The user table database stores in a relational records."
            ],
            'correct_answer': "The relational database stores user records in a table.",
            'difficulty': 5,
            'word': 'Database',
        },
        {
            'type_category': 'Tipo A - Sintaxis',
            'level': 'B2',
            'question': "Order the sentence components into a grammatically correct structure:",
            'prompt': "engineers / deployed / microservices / the / to / cluster / Kubernetes / the",
            'options': [
                "The engineers deployed the microservices to the Kubernetes cluster.",
                "Deployed the engineers to Kubernetes cluster the microservices the.",
                "The microservices deployed cluster Kubernetes to the engineers.",
                "Kubernetes to the cluster deployed microservices the engineers."
            ],
            'correct_answer': "The engineers deployed the microservices to the Kubernetes cluster.",
            'difficulty': 8,
            'word': 'Microservices',
        },
        # Tipo B - Morfología y Uso en Contexto
        {
            'type_category': 'Tipo B - Morfología y Contexto',
            'level': 'A2',
            'question': "Complete the sentence with the correct grammatical form or collocation:",
            'prompt': "Before pushing code to production, software engineers must _____ unit tests to ensure stability.",
            'options': ["run", "make", "speak", "does"],
            'correct_answer': "run",
            'difficulty': 3,
            'word': 'Testing',
        },
        {
            'type_category': 'Tipo B - Morfología y Contexto',
            'level': 'B1',
            'question': "Complete the sentence with the correct grammatical form or collocation:",
            'prompt': "The API gateway _____ incoming HTTP requests to microservices efficiently.",
            'options': ["routes", "route", "routing", "routed"],
            'correct_answer': "routes",
            'difficulty': 5,
            'word': 'Routing',
        },
        {
            'type_category': 'Tipo B - Morfología y Contexto',
            'level': 'B2',
            'question': "Complete the sentence with the correct grammatical form or collocation:",
            'prompt': "You should never _____ changes directly to the production branch without a peer pull request.",
            'options': ["commit", "make", "tell", "say"],
            'correct_answer': "commit",
            'difficulty': 7,
            'word': 'Git Commit',
        },
        # Tipo C - Reemplazo por Sinónimo en Contexto
        {
            'type_category': 'Tipo C - Sinónimo en Contexto',
            'level': 'B1',
            'question': "Which technical synonym can replace the bold term without altering the meaning?",
            'prompt': "The development team decided to **refactor** the legacy module to improve maintainability.",
            'options': ["restructure", "delete", "compile", "ignore"],
            'correct_answer': "restructure",
            'difficulty': 6,
            'word': 'Refactoring',
        },
        {
            'type_category': 'Tipo C - Sinónimo en Contexto',
            'level': 'B2',
            'question': "Which technical synonym can replace the bold term without altering the meaning?",
            'prompt': "We need to **deploy** the latest software patch to all regional edge servers.",
            'options': ["release", "terminate", "rollback", "delete"],
            'correct_answer': "release",
            'difficulty': 8,
            'word': 'Deployment',
        },
    ],
    'MECANICA': [
        # Nivel A1 (calibrado para principiantes en mecánica/taller)
        {
            'type_category': 'Tipo A - Sintaxis (A1)',
            'level': 'A1',
            'question': "Order the words to make a clear workshop safety sentence:",
            'prompt': "wear / goggles / always / safety",
            'options': [
                "Always wear safety goggles.",
                "Goggles safety always wear.",
                "Wear always goggles safety.",
                "Safety always goggles wear."
            ],
            'correct_answer': "Always wear safety goggles.",
            'difficulty': 1,
            'word': 'Safety Goggles',
        },
        {
            'type_category': 'Tipo B - Vocabulario en Contexto (A1)',
            'level': 'A1',
            'question': "Choose the right tool to complete the sentence:",
            'prompt': "The technician uses a _____ to tighten the bolt.",
            'options': ["wrench", "browser", "subtitle", "keyboard"],
            'correct_answer': "wrench",
            'difficulty': 2,
            'word': 'Wrench',
        },
        # Tipo A - Sintaxis (Sentence Ordering)
        {
            'type_category': 'Tipo A - Sintaxis',
            'level': 'A2',
            'question': "Order the sentence components into a grammatically correct structure:",
            'prompt': "caliper / precision / the / technician / measured / with / tolerance / the",
            'options': [
                "The technician measured the tolerance with the precision caliper.",
                "With tolerance precision measured the caliper technician the.",
                "The precision technician caliper measured with the tolerance.",
                "Measured tolerance the with technician the precision caliper."
            ],
            'correct_answer': "The technician measured the tolerance with the precision caliper.",
            'difficulty': 4,
            'word': 'Caliper',
        },
        {
            'type_category': 'Tipo A - Sintaxis',
            'level': 'B1',
            'question': "Order the sentence components into a grammatically correct structure:",
            'prompt': "lathe / workpiece / rotates / the / cutting / while / cylindrical / is / performed",
            'options': [
                "The lathe rotates the workpiece while cylindrical cutting is performed.",
                "Rotates the lathe while workpiece cylindrical is performed cutting.",
                "While cutting performed cylindrical is the workpiece lathe rotates.",
                "Cylindrical workpiece rotates while cutting performed the lathe is."
            ],
            'correct_answer': "The lathe rotates the workpiece while cylindrical cutting is performed.",
            'difficulty': 6,
            'word': 'Lathe',
        },
        {
            'type_category': 'Tipo A - Sintaxis',
            'level': 'B2',
            'question': "Order the sentence components into a grammatically correct structure:",
            'prompt': "hydraulic / pump / pressure / delivers / steady / actuator / cylinder / to / the",
            'options': [
                "The hydraulic pump delivers steady pressure to the actuator cylinder.",
                "Pressure delivers the hydraulic pump cylinder to steady actuator the.",
                "To actuator the cylinder hydraulic steady pressure pump delivers the.",
                "Delivers steady hydraulic pressure pump to cylinder actuator the the."
            ],
            'correct_answer': "The hydraulic pump delivers steady pressure to the actuator cylinder.",
            'difficulty': 7,
            'word': 'Hydraulic Pump',
        },
        # Tipo B - Morfología y Uso en Contexto
        {
            'type_category': 'Tipo B - Morfología y Contexto',
            'level': 'A2',
            'question': "Complete the sentence with the correct grammatical form or collocation:",
            'prompt': "The operator must _____ routine maintenance on the CNC milling machine every week.",
            'options': ["perform", "make", "tell", "say"],
            'correct_answer': "perform",
            'difficulty': 3,
            'word': 'Maintenance',
        },
        {
            'type_category': 'Tipo B - Morfología y Contexto',
            'level': 'B1',
            'question': "Complete the sentence with the correct grammatical form or collocation:",
            'prompt': "Bearings require constant lubrication to prevent them from _____ due to heavy mechanical friction.",
            'options': ["overheating", "overheat", "overheated", "overheats"],
            'correct_answer': "overheating",
            'difficulty': 5,
            'word': 'Lubrication',
        },
        {
            'type_category': 'Tipo B - Morfología y Contexto',
            'level': 'B2',
            'question': "Complete the sentence with the correct grammatical form or collocation:",
            'prompt': "The spindle speed was _____ adjusted to match the tensile strength of the alloy steel.",
            'options': ["carefully", "careful", "caring", "carefulness"],
            'correct_answer': "carefully",
            'difficulty': 7,
            'word': 'Spindle Speed',
        },
        # Tipo C - Reemplazo por Sinónimo en Contexto
        {
            'type_category': 'Tipo C - Sinónimo en Contexto',
            'level': 'B1',
            'question': "Which technical synonym can replace the bold term without altering the meaning?",
            'prompt': "The machinist must **inspect** the manufactured parts for surface imperfections.",
            'options': ["examine", "paint", "melt", "weld"],
            'correct_answer': "examine",
            'difficulty': 6,
            'word': 'Inspection',
        },
        {
            'type_category': 'Tipo C - Sinónimo en Contexto',
            'level': 'B2',
            'question': "Which technical synonym can replace the bold term without altering the meaning?",
            'prompt': "The mechanical engineers need to **calibrate** the CNC sensor for high-precision cutting.",
            'options': ["adjust", "replace", "discard", "disable"],
            'correct_answer': "adjust",
            'difficulty': 7,
            'word': 'Calibration',
        },
    ],
    'MULTIMEDIA': [
        # Nivel A1 (calibrado para principiantes en producción multimedia)
        {
            'type_category': 'Tipo A - Sintaxis (A1)',
            'level': 'A1',
            'question': "Order the words to make a clear multimedia sentence:",
            'prompt': "edits / designer / the / image / the",
            'options': [
                "The designer edits the image.",
                "Edits the image designer the.",
                "Image the designer edits the.",
                "Designer the edits image the."
            ],
            'correct_answer': "The designer edits the image.",
            'difficulty': 1,
            'word': 'Image',
        },
        {
            'type_category': 'Tipo B - Vocabulario en Contexto (A1)',
            'level': 'A1',
            'question': "Choose the best word to complete the sentence:",
            'prompt': "The editor adds text _____ at the bottom of the video.",
            'options': ["subtitles", "pistons", "bearings", "bolts"],
            'correct_answer': "subtitles",
            'difficulty': 2,
            'word': 'Subtitle',
        },
        # Tipo A - Sintaxis (Sentence Ordering)
        {
            'type_category': 'Tipo A - Sintaxis',
            'level': 'A2',
            'question': "Order the sentence components into a grammatically correct structure:",
            'prompt': "vector / graphics / exports / crisp / resolution / illustrations / high / in",
            'options': [
                "Vector graphics export crisp illustrations in high resolution.",
                "In resolution high export vector illustrations crisp graphics.",
                "Crisp illustrations graphics vector export in resolution high.",
                "Export graphics high vector resolution in illustrations crisp."
            ],
            'correct_answer': "Vector graphics export crisp illustrations in high resolution.",
            'difficulty': 4,
            'word': 'Vector',
        },
        {
            'type_category': 'Tipo A - Sintaxis',
            'level': 'B1',
            'question': "Order the sentence components into a grammatically correct structure:",
            'prompt': "animator / rendered / sequence / the / timeline / keyframes / on / thirty",
            'options': [
                "The animator rendered thirty keyframes on the animation timeline.",
                "Rendered keyframes thirty animator the timeline on animation.",
                "On the timeline animation keyframes thirty rendered the animator.",
                "The timeline animation rendered keyframes thirty on animator."
            ],
            'correct_answer': "The animator rendered thirty keyframes on the animation timeline.",
            'difficulty': 6,
            'word': 'Keyframes',
        },
        {
            'type_category': 'Tipo A - Sintaxis',
            'level': 'B2',
            'question': "Order the sentence components into a grammatically correct structure:",
            'prompt': "sound / designer / mixed / stereo / audio / channels / final / master / into / the",
            'options': [
                "The sound designer mixed audio channels into the final stereo master.",
                "Mixed audio channels into final stereo master the sound designer the.",
                "The stereo master sound designer mixed into final audio channels the.",
                "Into final audio channels the stereo master sound designer mixed the."
            ],
            'correct_answer': "The sound designer mixed audio channels into the final stereo master.",
            'difficulty': 7,
            'word': 'Sound Mixing',
        },
        # Tipo B - Morfología y Uso en Contexto
        {
            'type_category': 'Tipo B - Morfología y Contexto',
            'level': 'A2',
            'question': "Complete the sentence with the correct grammatical form or collocation:",
            'prompt': "The video editor needs to _____ the dialogue audio track with the video footage before export.",
            'options': ["synchronize", "make", "say", "synchronizing"],
            'correct_answer': "synchronize",
            'difficulty': 3,
            'word': 'Audio Sync',
        },
        {
            'type_category': 'Tipo B - Morfología y Contexto',
            'level': 'B1',
            'question': "Complete the sentence with the correct grammatical form or collocation:",
            'prompt': "Vectors ensure that complex graphic illustrations do not _____ resolution when enlarged.",
            'options': ["lose", "loose", "lost", "losing"],
            'correct_answer': "lose",
            'difficulty': 5,
            'word': 'Resolution',
        },
        {
            'type_category': 'Tipo B - Morfología y Contexto',
            'level': 'B2',
            'question': "Complete the sentence with the correct grammatical form or collocation:",
            'prompt': "The 3D artists _____ rigging character meshes for the animated short film all semester.",
            'options': ["have been", "is", "has", "was being"],
            'correct_answer': "have been",
            'difficulty': 7,
            'word': '3D Rigging',
        },
        # Tipo C - Reemplazo por Sinónimo en Contexto
        {
            'type_category': 'Tipo C - Sinónimo en Contexto',
            'level': 'B1',
            'question': "Which technical synonym can replace the bold term without altering the meaning?",
            'prompt': "We need to **render** the 3D animation sequence using GPU acceleration.",
            'options': ["process", "erase", "record", "handwrite"],
            'correct_answer': "process",
            'difficulty': 6,
            'word': 'Rendering',
        },
        {
            'type_category': 'Tipo C - Sinónimo en Contexto',
            'level': 'B2',
            'question': "Which technical synonym can replace the bold term without altering the meaning?",
            'prompt': "The graphic designer will **modify** the typography layout for mobile responsiveness.",
            'options': ["alter", "delete", "flatten", "print"],
            'correct_answer': "alter",
            'difficulty': 7,
            'word': 'Typography',
        },
    ]
}

# ============================================================================
# BANCOS DE WRITING GUIADO CON APOYO VISUAL Y RÚBRICA POR PROGRAMA Y NIVEL CEFR
# ============================================================================

PROGRAM_GUIDED_WRITING_PROMPTS: Dict[str, List[Dict[str, Any]]] = {
    'ADSO': [
        {
            'level': 'A1',
            'word': 'Database',
            'question': 'Write a short sentence describing how an application uses a database.',
            'prompt': 'Usa al menos 8 palabras en inglés e incluye términos como "database", "data" o "user". Ejemplo guía: "The application stores user data in a database."',
            'difficulty': 2,
            'rubric': {
                'minWords': 8,
                'keywords': ['database', 'data', 'user', 'table', 'store', 'stores', 'save', 'saves', 'application', 'app', 'system'],
                'expectedStructures': ['present_simple'],
            },
        },
        {
            'level': 'A2',
            'word': 'API',
            'question': 'Write 1–2 sentences explaining why developers test an API or fix a bug before deployment.',
            'prompt': 'Usa al menos 12 palabras en inglés. Incluye palabras clave como "API", "test", "bug", "code" o "must/should".',
            'difficulty': 4,
            'rubric': {
                'minWords': 12,
                'keywords': ['api', 'test', 'tests', 'bug', 'code', 'developer', 'developers', 'must', 'should', 'server', 'request', 'deploy'],
                'expectedStructures': ['modal_or_present'],
            },
        },
        {
            'level': 'B1',
            'word': 'Middleware',
            'question': 'Describe how backend security or automated testing protects a software application in production.',
            'prompt': 'Redacta al menos 18 palabras en inglés usando voz pasiva o conectores técnicos ("is tested", "are stored", "because", "before").',
            'difficulty': 6,
            'rubric': {
                'minWords': 18,
                'keywords': ['security', 'middleware', 'token', 'authentication', 'backend', 'tests', 'deployed', 'stored', 'protected', 'server', 'users', 'because', 'before'],
                'expectedStructures': ['passive_or_connector'],
            },
        },
        {
            'level': 'B2',
            'word': 'Deployment',
            'question': 'Write a brief incident response note explaining what you would do if a production server failed.',
            'prompt': 'Escribe al menos 24 palabras en inglés usando Second Conditional ("If ... failed, I would ...") y vocabulario técnico (logs, backup, database, users, recovery).',
            'difficulty': 8,
            'rubric': {
                'minWords': 24,
                'keywords': ['if', 'would', 'server', 'logs', 'backup', 'database', 'production', 'incident', 'users', 'restore', 'monitor', 'recovery', 'deployment'],
                'expectedStructures': ['second_conditional'],
            },
        },
    ],
    'MECANICA': [
        {
            'level': 'A1',
            'word': 'Caliper',
            'question': 'Write a short workshop sentence about safety or measuring a part with a caliper.',
            'prompt': 'Usa al menos 8 palabras en inglés e incluye términos como "caliper", "safety", "check", "tool" o "wear".',
            'difficulty': 2,
            'rubric': {
                'minWords': 8,
                'keywords': ['caliper', 'measure', 'measures', 'safety', 'goggles', 'wear', 'tool', 'wrench', 'check', 'workshop', 'part', 'bolt'],
                'expectedStructures': ['present_simple'],
            },
        },
        {
            'level': 'A2',
            'word': 'Torque',
            'question': 'Write 1–2 sentences explaining why technicians check engine oil or tighten bolts with a torque wrench.',
            'prompt': 'Usa al menos 12 palabras en inglés. Incluye vocabulario técnico como "torque", "wrench", "oil", "engine", "must" o "daily".',
            'difficulty': 4,
            'rubric': {
                'minWords': 12,
                'keywords': ['torque', 'wrench', 'bolts', 'tighten', 'oil', 'engine', 'technician', 'must', 'should', 'daily', 'safety', 'check'],
                'expectedStructures': ['modal_or_present'],
            },
        },
        {
            'level': 'B1',
            'word': 'Bearing',
            'question': 'Explain how preventive maintenance or lubrication protects bearings and hydraulic brakes.',
            'prompt': 'Redacta al menos 18 palabras en inglés usando voz pasiva o comparativos ("are inspected", "better than", "prevents overheating").',
            'difficulty': 6,
            'rubric': {
                'minWords': 18,
                'keywords': ['bearing', 'bearings', 'lubrication', 'maintenance', 'hydraulic', 'brake', 'inspected', 'replaced', 'friction', 'overheating', 'than', 'better'],
                'expectedStructures': ['passive_or_connector'],
            },
        },
        {
            'level': 'B2',
            'word': 'Piston',
            'question': 'Write a brief diagnostic analysis explaining what would happen if an engine overheated or a timing belt failed.',
            'prompt': 'Escribe al menos 24 palabras en inglés usando Second Conditional ("If ... overheated/failed, ... would ...") y términos técnicos (piston, coolant, valves, downtime, inspect).',
            'difficulty': 8,
            'rubric': {
                'minWords': 24,
                'keywords': ['if', 'would', 'piston', 'engine', 'overheated', 'coolant', 'timing', 'belt', 'valves', 'damage', 'inspect', 'downtime', 'maintenance'],
                'expectedStructures': ['second_conditional'],
            },
        },
    ],
    'MULTIMEDIA': [
        {
            'level': 'A1',
            'word': 'Layer',
            'question': 'Write a short sentence describing how a designer uses layers or images in a project.',
            'prompt': 'Usa al menos 8 palabras en inglés e incluye términos como "layer", "image", "design", "color" o "edit".',
            'difficulty': 2,
            'rubric': {
                'minWords': 8,
                'keywords': ['layer', 'layers', 'image', 'designer', 'edit', 'edits', 'color', 'project', 'vector', 'video', 'graphic'],
                'expectedStructures': ['present_simple'],
            },
        },
        {
            'level': 'A2',
            'word': 'Timeline',
            'question': 'Write 1–2 sentences explaining how you organize audio and video clips on a timeline.',
            'prompt': 'Usa al menos 12 palabras en inglés con palabras clave como "timeline", "audio", "video", "subtitle", "must" o "before".',
            'difficulty': 4,
            'rubric': {
                'minWords': 12,
                'keywords': ['timeline', 'audio', 'video', 'clips', 'subtitle', 'subtitles', 'sync', 'synchronize', 'must', 'should', 'before', 'export'],
                'expectedStructures': ['modal_or_present'],
            },
        },
        {
            'level': 'B1',
            'word': 'Vector',
            'question': 'Compare vector graphics and raster images, explaining when each format is used in multimedia.',
            'prompt': 'Redacta al menos 18 palabras en inglés usando comparativos o voz pasiva ("sharper than", "is rendered", "are exported", "resolution").',
            'difficulty': 6,
            'rubric': {
                'minWords': 18,
                'keywords': ['vector', 'raster', 'resolution', 'graphics', 'image', 'than', 'better', 'sharper', 'rendered', 'exported', 'logos', 'pixels'],
                'expectedStructures': ['passive_or_connector'],
            },
        },
        {
            'level': 'B2',
            'word': 'Keyframe',
            'question': 'Explain what would happen to an animation or 4K video delivery if audio tracks were out of sync.',
            'prompt': 'Escribe al menos 24 palabras en inglés usando Second Conditional ("If ... were, ... would ...") y vocabulario técnico (keyframe, timeline, rendering, audience, export).',
            'difficulty': 8,
            'rubric': {
                'minWords': 24,
                'keywords': ['if', 'would', 'keyframe', 'keyframes', 'timeline', 'audio', 'sync', 'render', 'rendering', 'export', 'video', 'resolution', 'quality'],
                'expectedStructures': ['second_conditional'],
            },
        },
    ],
}


# ============================================================================
# BANCO DE DINÁMICA INTERACTIVA TIPO DUOLINGO (ORDENAR / FORMAR LA FRASE)
# Aislado por programa (ADSO, MECANICA, MULTIMEDIA) y nivel CEFR (A1-B2)
# ============================================================================

PROGRAM_SENTENCE_ORDER_EXERCISES: Dict[str, List[Dict[str, Any]]] = {
    'ADSO': [
        {
            'level': 'A1',
            'word': 'Database',
            'question': 'Ordena las palabras para formar la frase técnica correcta:',
            'tokens': ['data.', 'stores', 'user', 'database', 'The'],
            'correct_sentence': 'The database stores user data.',
            'explanation': 'Estructura básica en presente simple: Sujeto (The database) + verbo en 3.ª persona (stores) + objeto (user data).',
            'difficulty': 1,
        },
        {
            'level': 'A1',
            'word': 'Variable',
            'question': 'Ordena las palabras para formar la frase técnica correcta:',
            'tokens': ['value.', 'holds', 'numeric', 'a', 'variable', 'The'],
            'correct_sentence': 'The variable holds a numeric value.',
            'explanation': 'El adjetivo ("numeric") va antes del sustantivo ("value") en inglés.',
            'difficulty': 2,
        },
        {
            'level': 'A2',
            'word': 'Server',
            'question': 'Ordena las palabras para formar la frase técnica correcta:',
            'tokens': ['logs.', 'monitors', 'regularly', 'The', 'administrator', 'server', 'system', 'the'],
            'correct_sentence': 'The system administrator regularly monitors the server logs.',
            'explanation': 'El adverbio de frecuencia ("regularly") precede al verbo principal ("monitors").',
            'difficulty': 3,
        },
        {
            'level': 'A2',
            'word': 'Testing',
            'question': 'Ordena las palabras para formar la frase técnica correcta:',
            'tokens': ['before', 'unit', 'Engineers', 'deployment.', 'run', 'must', 'tests'],
            'correct_sentence': 'Engineers must run unit tests before deployment.',
            'explanation': 'Después del modal "must" el verbo va en forma base sin "to" ("must run").',
            'difficulty': 4,
        },
        {
            'level': 'B1',
            'word': 'Deployment',
            'question': 'Ordena las palabras para formar la frase técnica correcta:',
            'tokens': ['is', 'after', 'code', 'The', 'deployed', 'review.', 'automatically', 'build'],
            'correct_sentence': 'The build is automatically deployed after code review.',
            'explanation': 'Voz pasiva en presente: Sujeto + is + adverbio + participio pasado ("is automatically deployed").',
            'difficulty': 5,
        },
        {
            'level': 'B2',
            'word': 'API',
            'question': 'Ordena las palabras para formar la frase técnica correcta:',
            'tokens': ['would', 'gateway', 'failed,', 'timeout', 'If', 'requests', 'return', 'the', 'API', 'errors.'],
            'correct_sentence': 'If the API gateway failed, requests would return timeout errors.',
            'explanation': 'Second Conditional: "If + Past Simple (failed)" + "would + verbo base (return)".',
            'difficulty': 8,
        },
    ],
    'MECANICA': [
        {
            'level': 'A1',
            'word': 'Wrench',
            'question': 'Ordena las palabras para formar la instrucción de taller correcta:',
            'tokens': ['goggles', 'always', 'workshop.', 'in', 'Wear', 'safety', 'the'],
            'correct_sentence': 'Wear safety goggles always in the workshop.',
            'explanation': 'Las instrucciones de seguridad inician con el verbo en imperativo ("Wear").',
            'difficulty': 1,
        },
        {
            'level': 'A1',
            'word': 'Battery',
            'question': 'Ordena las palabras para formar la instrucción de taller correcta:',
            'tokens': ['cable', 'first.', 'the', 'negative', 'Disconnect', 'battery'],
            'correct_sentence': 'Disconnect the battery negative cable first.',
            'explanation': 'El imperativo técnico comienza directamente con el verbo base ("Disconnect").',
            'difficulty': 2,
        },
        {
            'level': 'A2',
            'word': 'Torque',
            'question': 'Ordena las palabras para formar la norma de mantenimiento correcta:',
            'tokens': ['level', 'must', 'daily.', 'Technicians', 'the', 'oil', 'check'],
            'correct_sentence': 'Technicians must check the oil level daily.',
            'explanation': 'Modal de obligación "must" seguido del verbo base ("check") y expresión de frecuencia al final.',
            'difficulty': 3,
        },
        {
            'level': 'B1',
            'word': 'Torque',
            'question': 'Ordena las palabras para formar la frase técnica en voz pasiva:',
            'tokens': ['with', 'are', 'a', 'wrench.', 'torque', 'tightened', 'bolts', 'The'],
            'correct_sentence': 'The bolts are tightened with a torque wrench.',
            'explanation': 'Voz pasiva con sujeto plural: "The bolts are tightened".',
            'difficulty': 5,
        },
        {
            'level': 'B2',
            'word': 'Piston',
            'question': 'Ordena las palabras para formar la hipótesis técnica de diagnóstico:',
            'tokens': ['the', 'If', 'would', 'valves.', 'snapped,', 'belt', 'the', 'pistons', 'strike', 'timing'],
            'correct_sentence': 'If the timing belt snapped, the pistons would strike the valves.',
            'explanation': 'Second Conditional: condición en pasado ("snapped") y consecuencia con "would + verbo base" ("would strike").',
            'difficulty': 8,
        },
    ],
    'MULTIMEDIA': [
        {
            'level': 'A1',
            'word': 'Layer',
            'question': 'Ordena las palabras para formar la frase técnica correcta:',
            'tokens': ['image.', 'edits', 'the', 'designer', 'The'],
            'correct_sentence': 'The designer edits the image.',
            'explanation': 'Presente simple: Sujeto ("The designer") + verbo en 3.ª persona ("edits") + objeto ("the image").',
            'difficulty': 1,
        },
        {
            'level': 'A2',
            'word': 'Timeline',
            'question': 'Ordena las palabras para formar la frase técnica correcta:',
            'tokens': ['clips', 'the', 'organizes', 'editor', 'timeline.', 'The', 'on', 'video', 'the'],
            'correct_sentence': 'The editor organizes the video clips on the timeline.',
            'explanation': 'Sujeto + verbo en presente + complemento directo + complemento de lugar ("on the timeline").',
            'difficulty': 3,
        },
        {
            'level': 'B1',
            'word': 'Vector',
            'question': 'Ordena las palabras para formar la comparación técnica correcta:',
            'tokens': ['for', 'are', 'logos.', 'graphics', 'sharper', 'Vector', 'printing'],
            'correct_sentence': 'Vector graphics are sharper for printing logos.',
            'explanation': 'Comparativo corto formado con "-er" ("sharper") seguido de "for + gerundio".',
            'difficulty': 5,
        },
        {
            'level': 'B2',
            'word': 'Keyframe',
            'question': 'Ordena las palabras para formar la oración condicional técnica:',
            'tokens': ['would', 'export', 'If', 'sync,', 'the', 'audio', 'fail.', 'lost', 'timeline', 'the'],
            'correct_sentence': 'If the timeline lost audio sync, the export would fail.',
            'explanation': 'Second Conditional: "If ... lost" (Past Simple) + "would fail" (resultado hipotético).',
            'difficulty': 8,
        },
    ],
}


class ExamEngineService:
    """
    Motor de Evaluación Lingüística CEFR Adaptativo (A1-B2).
    Garantiza aislamiento estricto por programa formativo:
      - ADSO: Solo términos y distractores de Análisis y Desarrollo de Software.
      - MECANICA: Solo términos y distractores de Mecánica Industrial.
      - MULTIMEDIA: Solo términos y distractores de Producción Multimedia.
    """

    @staticmethod
    def _strip_key(val: Any) -> str:
        """Limpia una clave de texto o referencia multimedia."""
        return val.strip() if isinstance(val, str) else (str(val) if val is not None else "")

    @classmethod
    def normalize_program_key(cls, program: Optional[str]) -> str:
        """
        Normaliza de manera canónica e inequívoca el código del programa formativo:
        'ADSO' | 'MECANICA' | 'MULTIMEDIA'
        """
        if not program:
            return PROGRAM_ADSO
        canon = canonical_program_key(program)
        if canon:
            return canon
        if not program or not str(program).strip():
            return PROGRAM_ADSO
        p_upper = str(program).upper()
        if 'MECAN' in p_upper or '3520681' in p_upper:
            return PROGRAM_MECANICA
        if 'MULTI' in p_upper or '2554901' in p_upper:
            return PROGRAM_MULTIMEDIA
        if 'ADSO' in p_upper or 'SOFTWARE' in p_upper or '2670142' in p_upper:
            return PROGRAM_ADSO
        return 'CUSTOM'

    @classmethod
    def get_terms_by_level(cls, level: str, program: Optional[str] = None) -> List[Any]:
        """
        Obtiene los términos activos filtrados por nivel CEFR y programa de formación aislado.
        """
        norm_prog = cls.normalize_program_key(program)
        qs = DigitalDictionary.objects.filter(program_q(norm_prog), level__iexact=level).exclude(
            Q(audio__isnull=True) | Q(audio='')
        ).select_related('subject')
        return list(qs.order_by('?'))

    @classmethod
    def generate_questions_from_dictionary(
        cls,
        program: Optional[str] = None,
        level: Optional[str] = None,
        competence: Optional[str] = None,
        limit_per_level: int = 5,
        total_questions: int = 15
    ) -> List[Dict[str, Any]]:
        """
        Construye un banco de preguntas 100% AISLADO por programa formativo:
        - Términos de Reading extraídos ÚNICAMENTE del programa indicado.
        - Distractores extraídos ÚNICAMENTE del mismo programa (PROHIBIDO mezclar núcleos).
        - Banco de Writing/Grammar extraído ÚNICAMENTE del núcleo correspondiente.
        """
        if program in CEFR_LEVELS and level is None:
            level = program
            program = None

        norm_program = cls.normalize_program_key(program)
        if norm_program == 'CUSTOM':
            clean_p = clean_program_name(program or '')
            f_code = extract_ficha_code(program)
            official_prog_name = clean_p or str(program or 'Formación Técnica').strip()
            p_filter = Q()
            if clean_p:
                p_filter |= Q(program__icontains=clean_p)
            if f_code:
                p_filter |= Q(ficha__icontains=f_code) | Q(program__icontains=f_code)
            if not p_filter:
                return []
        else:
            official_prog_name = PROGRAM_NAMES.get(norm_program, 'Análisis y Desarrollo de Software')
            p_filter = program_q(norm_program)

        # ── 1. Queryset Base Estrictamente Filtrado por Programa (solo términos con audio real) ──
        qs = DigitalDictionary.objects.filter(p_filter).exclude(
            Q(audio__isnull=True) | Q(audio='')
        ).select_related('subject')
        available_audios = StorageService.list_bucket_keys('dictionary-audios')
        if available_audios is not None:
            qs = qs.filter(audio__in=available_audios)
        all_program_terms = list(qs)

        # Índice rápido palabra -> registro de diccionario para vincular imágenes/audios reales de MinIO
        term_lookup = {
            (getattr(t, 'word_id', '') or '').strip().lower(): t
            for t in all_program_terms
            if getattr(t, 'word_id', None)
        }

        def _clean_media(val: Optional[str]) -> str:
            raw = (val or '').strip()
            if not raw:
                return ''
            if raw.startswith('/api/media/'):
                return raw.split('/')[-1]
            return raw.lstrip('/')

        def _img_url_for(term_obj=None, fallback_word: str = '') -> Optional[str]:
            candidates = []
            if term_obj and getattr(term_obj, 'image', None):
                k = _clean_media(term_obj.image)
                if k:
                    candidates.append(k)
            if fallback_word:
                matched = term_lookup.get(fallback_word.strip().lower())
                if matched and getattr(matched, 'image', None):
                    k = _clean_media(matched.image)
                    if k:
                        candidates.append(k)
                slug = fallback_word.strip().lower().replace(' ', '_')
                candidates.append(f"{slug}.png")

            for cand in candidates:
                resolved = StorageService.resolve_file_key('dictionary-images', cand)
                if resolved:
                    return f"/api/media/dictionary-images/{resolved}"
            if candidates:
                return f"/api/media/dictionary-images/{candidates[0]}"
            return None

        def _audio_url_for(term_obj=None, fallback_word: str = '') -> Optional[str]:
            candidates = []
            if term_obj and getattr(term_obj, 'audio', None):
                k = _clean_media(term_obj.audio)
                if k:
                    candidates.append(k)
            if fallback_word:
                matched = term_lookup.get(fallback_word.strip().lower())
                if matched and getattr(matched, 'audio', None):
                    k = _clean_media(matched.audio)
                    if k:
                        candidates.append(k)
                slug = fallback_word.strip().lower().replace(' ', '_')
                candidates.append(f"{slug}.mp3")

            for cand in candidates:
                resolved = StorageService.resolve_file_key('dictionary-audios', cand)
                if resolved:
                    return f"/api/media/dictionary-audios/{resolved}"
            if candidates:
                return f"/api/media/dictionary-audios/{candidates[0]}"
            return None

        def _has_real_minio_audio(term_obj) -> bool:
            raw_a = _clean_media(getattr(term_obj, 'audio', '') or '')
            if not raw_a:
                w = (getattr(term_obj, 'word_id', '') or '').strip().lower().replace(' ', '_')
                raw_a = f"{w}.mp3" if w else ''
            return bool(raw_a and StorageService.resolve_file_key('dictionary-audios', raw_a))

        def _has_real_minio_image(term_obj) -> bool:
            raw_i = _clean_media(getattr(term_obj, 'image', '') or '')
            if not raw_i:
                w = (getattr(term_obj, 'word_id', '') or '').strip().lower().replace(' ', '_')
                raw_i = f"{w}.png" if w else ''
            return bool(raw_i and StorageService.resolve_file_key('dictionary-images', raw_i))

        # Si la ficha/programa no tiene diccionario cargado en PostgreSQL, retornar lista vacía (Diccionario en construcción)
        if not all_program_terms:
            logger.info("Diccionario en construcción para '%s' (0 términos homologados). Examen deshabilitado.", program or norm_program)
            return []

        if competence and competence != 'all':
            qs = qs.filter(competence__iexact=competence)

        if level and level != 'all':
            terms = list(qs.filter(level__iexact=level).order_by('?')[:total_questions])
        else:
            terms = []
            for lvl in CEFR_LEVELS:
                lvl_pool = list(qs.filter(level__iexact=lvl).order_by('?')[:max(limit_per_level, 5)])
                terms.extend(lvl_pool)
            random.shuffle(terms)

        if not terms:
            terms = list(all_program_terms)
            random.shuffle(terms)

        prog_fallback_words = {
            'ADSO': ['Framework', 'Algorithm', 'Database', 'Middleware', 'Repository', 'Endpoint'],
            'MECANICA': ['Caliper', 'Lathe', 'Bearing', 'Spindle', 'Micrometer', 'Gearbox'],
            'MULTIMEDIA': ['Keyframe', 'Rendering', 'Vector', 'Storyboard', 'Timeline', 'Typography'],
        }
        fb_list = prog_fallback_words.get(norm_program, prog_fallback_words['ADSO'])

        def _build_distractors(target_term_obj) -> List[str]:
            clean_target = (getattr(target_term_obj, 'word_id', '') or '').strip().lower()
            pool_words = [
                (getattr(t, 'word_id', '') or '').strip()
                for t in all_program_terms
                if t.id != target_term_obj.id and (getattr(t, 'word_id', '') or '').strip().lower() != clean_target
            ]
            random.shuffle(pool_words)
            picked: List[str] = []
            for w in pool_words:
                if len(picked) >= 3:
                    break
                if w and w not in picked:
                    picked.append(w)
            for fb_w in fb_list:
                if len(picked) >= 3:
                    break
                if fb_w.lower() != clean_target and fb_w not in picked:
                    picked.append(fb_w)
            while len(picked) < 3:
                picked.append(f"Option {len(picked) + 1}")
            return picked

        questions: List[Dict[str, Any]] = []

        # ── 2. MÓDULO READING: Vocabulario Técnico & Comprensión Lectora con Imagen MinIO ──
        reading_terms = sorted(terms, key=lambda t: 0 if _has_real_minio_image(t) else 1)[:16]
        for term in reading_terms:
            term_word = getattr(term, 'word_id', None) or getattr(term, 'word', '')
            term_def = getattr(term, 'definition', '') or ''
            term_lvl = (getattr(term, 'level', 'A1') or 'A1').upper()
            if term_lvl not in CEFR_LEVELS:
                term_lvl = 'A1'

            distractors = _build_distractors(term)
            options = distractors + [term_word]
            random.shuffle(options)
            correct_index = options.index(term_word)

            diff_val = 2 if term_lvl == 'A1' else (4 if term_lvl == 'A2' else (6 if term_lvl == 'B1' else 8))
            audio_url = _audio_url_for(term, term_word)
            image_url = _img_url_for(term, term_word)

            questions.append({
                'id': term.id,
                'word': term_word,
                'wordId': term_word,
                'definition': term_def,
                'level': term_lvl,
                'competence': 'Reading',
                'competency': 'Reading',
                'type': 'multiple',
                'question': "What technical term matches this definition and visual cue?",
                'prompt': f'"{term_def}"',
                'options': options,
                'correctAnswer': correct_index,
                'correct_answer': term_word,
                'correctAnswerText': term_word,
                'difficulty': diff_val,
                'difficultyTier': get_difficulty_tier(diff_val),
                'program': official_prog_name,
                'program_key': norm_program,
                'category': f"{official_prog_name} - Reading (Vocabulario)",
                'audio': audio_url,
                'image': image_url,
                'uniqueKey': f"READ-{norm_program}-{term_lvl}-{term.id}",
                'isDictionaryTerm': True,
            })

        # ── 3. MÓDULO LISTENING: Comprensión Auditiva priorizando Audios Reales de MinIO ──
        # Garantiza al menos 2 ítems de Listening por cada nivel CEFR (A1, A2, B1, B2)
        used_listening_ids = set()
        for lvl in CEFR_LEVELS:
            if level and level != 'all' and lvl != level.upper():
                continue
            lvl_candidates = [
                t for t in all_program_terms
                if (getattr(t, 'level', 'A1') or 'A1').upper() == lvl and t.id not in used_listening_ids
            ]
            if not lvl_candidates:
                lvl_candidates = [t for t in all_program_terms if t.id not in used_listening_ids]
            random.shuffle(lvl_candidates)
            # Priorizar términos con audio real cargado en MinIO para no depender de síntesis
            lvl_candidates.sort(key=lambda t: (0 if _has_real_minio_audio(t) else 1, 0 if _has_real_minio_image(t) else 1))
            for l_term in lvl_candidates[:2]:
                used_listening_ids.add(l_term.id)
                l_word = getattr(l_term, 'word_id', None) or ''
                l_def = getattr(l_term, 'definition', '') or ''
                distractors = _build_distractors(l_term)
                options = distractors + [l_word]
                random.shuffle(options)
                correct_index = options.index(l_word)
                diff_val = 2 if lvl == 'A1' else (4 if lvl == 'A2' else (6 if lvl == 'B1' else 8))
                questions.append({
                    'id': 5000 + l_term.id,
                    'word': l_word,
                    'wordId': l_word,
                    'definition': l_def,
                    'level': lvl,
                    'competence': 'Listening',
                    'competency': 'Listening',
                    'type': 'listening',
                    'question': "Listen carefully to the technical audio and select the matching term:",
                    'prompt': l_word,
                    'options': options,
                    'correctAnswer': correct_index,
                    'correct_answer': l_word,
                    'correctAnswerText': l_word,
                    'difficulty': diff_val,
                    'difficultyTier': get_difficulty_tier(diff_val),
                    'program': official_prog_name,
                    'program_key': norm_program,
                    'category': f"{official_prog_name} - Listening (Audio Técnico)",
                    'audio': _audio_url_for(l_term, l_word),
                    'image': _img_url_for(l_term, l_word),
                    'uniqueKey': f"LIST-{norm_program}-{lvl}-{l_term.id}",
                    'isDictionaryTerm': True,
                })

        # ── 3.5 MÓDULO SPEAKING (Pronunciación con porcentaje obtenido y umbral mínimo 70%) ──
        used_speaking_ids = set()
        for lvl in CEFR_LEVELS:
            if level and level != 'all' and lvl != level.upper():
                continue
            spk_candidates = [
                t for t in all_program_terms
                if (getattr(t, 'level', 'A1') or 'A1').upper() == lvl
                and t.id not in used_speaking_ids
                and t.id not in used_listening_ids
            ]
            if not spk_candidates:
                spk_candidates = [t for t in all_program_terms if t.id not in used_speaking_ids]
            random.shuffle(spk_candidates)
            spk_candidates.sort(key=lambda t: (0 if _has_real_minio_audio(t) else 1, 0 if _has_real_minio_image(t) else 1))
            for s_term in spk_candidates[:2]:
                used_speaking_ids.add(s_term.id)
                s_word = getattr(s_term, 'word_id', None) or ''
                s_def = getattr(s_term, 'definition', '') or ''
                diff_val = 2 if lvl == 'A1' else (4 if lvl == 'A2' else (6 if lvl == 'B1' else 8))
                questions.append({
                    'id': 6000 + s_term.id,
                    'word': s_word,
                    'wordId': s_word,
                    'definition': s_def,
                    'level': lvl,
                    'competence': 'Speaking',
                    'competency': 'Speaking',
                    'type': 'speaking',
                    'question': f'Escucha el audio del diccionario y pronuncia en inglés el término "{s_word}":',
                    'prompt': s_def,
                    'difficulty': diff_val,
                    'difficultyTier': get_difficulty_tier(diff_val),
                    'program': official_prog_name,
                    'program_key': norm_program,
                    'category': f"{official_prog_name} - Speaking (Pronunciación)",
                    'audio': _audio_url_for(s_term, s_word),
                    'image': _img_url_for(s_term, s_word),
                    'passThreshold': SPEAKING_PASS_THRESHOLD,
                    'uniqueKey': f"SPK-{norm_program}-{lvl}-{s_term.id}",
                    'isDictionaryTerm': True,
                })

        # ── 4. MÓDULO GRAMMAR (Dinámica estilo Duolingo: ordenar la frase correcta + opción múltiple) ──
        prog_sentence_order = list(PROGRAM_SENTENCE_ORDER_EXERCISES.get(norm_program, []))
        for so_idx, so_ex in enumerate(prog_sentence_order):
            so_level = so_ex.get('level', 'A1').upper()
            if level and level != 'all' and so_level != level.upper():
                continue
            so_word = so_ex.get('word', 'Grammar')
            so_tokens = list(so_ex.get('tokens', []))
            # Garantizar que los bloques lleguen desordenados
            expected_tokens = so_ex['correct_sentence'].split()
            if so_tokens == expected_tokens and len(so_tokens) > 2:
                random.shuffle(so_tokens)
            so_diff = so_ex.get('difficulty', 3)
            questions.append({
                'id': 6500 + so_idx,
                'word': so_word,
                'wordId': so_word,
                'definition': so_ex.get('explanation', ''),
                'level': so_level,
                'competence': 'Grammar',
                'competency': 'Grammar',
                'type': 'sentence_order',
                'question': so_ex['question'],
                'prompt': 'Selecciona los bloques en orden para construir la frase correcta en inglés.',
                'tokens': so_tokens,
                'correctAnswer': so_ex['correct_sentence'],
                'correct_answer': so_ex['correct_sentence'],
                'correctAnswerText': so_ex['correct_sentence'],
                'explanation': so_ex.get('explanation', ''),
                'difficulty': so_diff,
                'difficultyTier': get_difficulty_tier(so_diff),
                'program': official_prog_name,
                'program_key': norm_program,
                'category': f"{official_prog_name} - Grammar (Formar la frase)",
                'audio': None,
                'image': _img_url_for(fallback_word=so_word),
                'uniqueKey': f"ORD-{norm_program}-{so_level}-{so_idx}",
                'isDictionaryTerm': False,
            })

        prog_grammar = list(PROGRAM_WRITING_EXERCISES.get(norm_program, []))
        if level and level != 'all':
            grammar_picks = [ex for ex in prog_grammar if ex.get('level', '').upper() == level.upper()] or prog_grammar[:4]
        else:
            grammar_picks = []
            for lvl in CEFR_LEVELS:
                lvl_ex = [ex for ex in prog_grammar if ex.get('level', '').upper() == lvl]
                random.shuffle(lvl_ex)
                grammar_picks.extend(lvl_ex[:2])

        for g_idx, ex in enumerate(grammar_picks):
            options = list(ex['options'])
            correct_text = ex['correct_answer']
            if correct_text not in options:
                options.append(correct_text)
            random.shuffle(options)
            correct_idx = options.index(correct_text)

            g_level = ex.get('level', 'A2').upper()
            g_diff = ex.get('difficulty', 4)
            g_word = ex.get('word', 'Grammar Exercise')

            questions.append({
                'id': 7000 + g_idx,
                'word': g_word,
                'wordId': g_word,
                'definition': ex.get('prompt', ''),
                'level': g_level,
                'competence': 'Grammar',
                'competency': 'Grammar',
                'type': 'multiple',
                'question': ex['question'],
                'prompt': ex['prompt'],
                'options': options,
                'correctAnswer': correct_idx,
                'correct_answer': correct_text,
                'correctAnswerText': correct_text,
                'difficulty': g_diff,
                'difficultyTier': get_difficulty_tier(g_diff),
                'program': official_prog_name,
                'program_key': norm_program,
                'category': f"{official_prog_name} - Grammar ({ex.get('type_category', 'Sintaxis')})",
                'audio': None,
                'image': _img_url_for(fallback_word=g_word),
                'uniqueKey': f"GRAM-{norm_program}-{g_level}-{g_idx}",
                'isDictionaryTerm': False,
            })

        # ── 5. MÓDULO WRITING: Producción Escrita Guiada con Rúbrica e Imagen MinIO ──
        prog_writing = list(PROGRAM_GUIDED_WRITING_PROMPTS.get(norm_program, []))
        for w_idx, w_ex in enumerate(prog_writing):
            w_level = w_ex.get('level', 'A1').upper()
            if level and level != 'all' and w_level != level.upper():
                continue
            w_word = w_ex.get('word', 'Writing')
            w_diff = w_ex.get('difficulty', 4)
            questions.append({
                'id': 8000 + w_idx,
                'word': w_word,
                'wordId': w_word,
                'definition': w_ex.get('prompt', ''),
                'level': w_level,
                'competence': 'Writing',
                'competency': 'Writing',
                'type': 'writing',
                'question': w_ex['question'],
                'prompt': w_ex['prompt'],
                'rubric': w_ex.get('rubric'),
                'difficulty': w_diff,
                'difficultyTier': get_difficulty_tier(w_diff),
                'program': official_prog_name,
                'program_key': norm_program,
                'category': f"{official_prog_name} - Writing (Producción Guiada {w_level})",
                'audio': None,
                'image': _img_url_for(fallback_word=w_word),
                'uniqueKey': f"WRIT-{norm_program}-{w_level}-{w_idx}",
                'isDictionaryTerm': False,
            })

        random.shuffle(questions)
        return questions

    @classmethod
    def evaluate_adaptive_step(
        cls,
        current_level: str,
        recent_answers: List[Dict[str, Any]]
    ) -> Dict[str, Any]:
        """
        Evalúa si el estudiante consolida la competencia en el nivel actual para
        desbloquear el siguiente nivel CEFR de manera fluida.
        """
        if current_level not in CEFR_LEVELS:
            current_level = 'A1'

        level_answers = [a for a in recent_answers if a.get('level') == current_level]
        total_in_level = len(level_answers)
        correct_in_level = sum(1 for a in level_answers if a.get('is_correct'))
        percentage = round((correct_in_level / total_in_level) * 100) if total_in_level > 0 else 0

        threshold = LEVEL_PASS_THRESHOLDS.get(current_level, 60)
        curr_idx = CEFR_LEVELS.index(current_level)

        if total_in_level >= 4 and percentage >= threshold:
            if curr_idx < len(CEFR_LEVELS) - 1:
                next_level = CEFR_LEVELS[curr_idx + 1]
                return {
                    'action': 'level_up',
                    'next_level': next_level,
                    'message': f"¡Felicitaciones! Has demostrado dominio en {current_level} ({percentage}%). Desbloqueando nivel {next_level}.",
                    'percentage': percentage,
                    'passed': True
                }
            else:
                return {
                    'action': 'exam_completed',
                    'next_level': current_level,
                    'message': f"¡Examen completado exitosamente en el nivel más alto ({current_level})!",
                    'percentage': percentage,
                    'passed': True
                }

        return {
            'action': 'next_question',
            'next_level': current_level,
            'message': f"Continuando evaluación en nivel {current_level} ({percentage}%).",
            'percentage': percentage,
            'passed': False
        }
