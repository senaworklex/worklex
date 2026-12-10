"""
practice_bank.py - Banco curricular y evaluador formativo para los módulos independientes de:
- Gramática y Estructura (Sentence Building, Matching, Error Identification)
- Lectura y Comprensión Técnica (Reading)
- Escritura Guiada por Niveles (Guided Writing: Básico A1-A2, Intermedio B1, Avanzado B2)

Programas cubiertos:
- adso: Análisis y Desarrollo de Software (ADSO)
- mecanica: Mecánica Industrial / Taller

REGLA ESTRICTA: Módulo 100% formativo e independiente. No toca ni modifica la lógica,
tiempos, preguntas ni calificaciones del examen diagnóstico existente.
"""

from __future__ import annotations

import re
from typing import Any, Dict, List

PROGRAMS = [
    {
        'id': 'adso',
        'name': 'ADSO — Desarrollo de Software',
        'short_name': 'ADSO',
        'description': 'Vocabulario técnico, logs, APIs, bases de datos, pruebas unitarias y despliegues.',
    },
    {
        'id': 'mecanica',
        'name': 'Mecánica Industrial y Taller',
        'short_name': 'Mecánica',
        'description': 'Mantenimiento preventivo, herramientas de precisión, diagnóstico de fallas y seguridad.',
    },
    {
        'id': 'multimedia',
        'name': 'Producción Multimedia',
        'short_name': 'Multimedia',
        'description': 'Diseño vectorial, edición de video, audio, animación, tipografía y flujos de renderizado.',
    },
]

LEVELS = [
    {
        'id': 'basic',
        'label': 'Básico (A1–A2)',
        'focus': 'Imperativos, presente simple, rutinas técnicas y adverbios de frecuencia (always, usually, sometimes).',
    },
    {
        'id': 'intermediate',
        'label': 'Intermedio (B1)',
        'focus': 'Voz pasiva, comparativos técnicos y capacidades de herramientas/sistemas (can / cannot).',
    },
    {
        'id': 'advanced',
        'label': 'Avanzado (B2)',
        'focus': 'Condicionales (Second Conditional), análisis de causa raíz y redacción técnica profesional.',
    },
]


# ── 1. GRAMÁTICA Y ESTRUCTURA ────────────────────────────────────────────────

GRAMMAR_EXERCISES: List[Dict[str, Any]] = [
    # ── Sentence Building: ADSO ──────────────────────────────────────────────
    {
        'id': 'sb-adso-basic-1',
        'program': 'adso',
        'level': 'basic',
        'subtype': 'sentence_building',
        'title': 'Monitoreo de Logs del Servidor',
        'grammar_topic': 'Presente Simple + Adverbios de Frecuencia',
        'instruction': 'Ordena las palabras para construir una oración técnica correcta en presente simple.',
        'tokens': ['logs.', 'monitors', 'regularly', 'The', 'administrator', 'server', 'system', 'the'],
        'correct_sentence': 'The system administrator regularly monitors the server logs.',
        'explanation': 'El adverbio de frecuencia ("regularly") se ubica antes del verbo principal ("monitors") en presente simple con sujeto en tercera persona singular ("The system administrator").',
    },
    {
        'id': 'sb-adso-basic-2',
        'program': 'adso',
        'level': 'basic',
        'subtype': 'sentence_building',
        'title': 'Estructura de Base de Datos Relacional',
        'grammar_topic': 'Presente Simple Técnico',
        'instruction': 'Construye la definición técnica ordenando correctamente los bloques.',
        'tokens': ['in', 'table.', 'stores', 'database', 'data', 'A', 'relational', 'structured', 'a'],
        'correct_sentence': 'A relational database stores structured data in a table.',
        'explanation': 'En inglés técnico, el adjetivo precede al sustantivo ("relational database", "structured data") y el verbo en 3.ª persona singular agrega -s ("stores").',
    },
    {
        'id': 'sb-adso-int-1',
        'program': 'adso',
        'level': 'intermediate',
        'subtype': 'sentence_building',
        'title': 'Pruebas Unitarias antes del Despliegue',
        'grammar_topic': 'Verbos Modales de Obligación (must)',
        'instruction': 'Ordena los términos para expresar una regla obligatoria de ingeniería de software.',
        'tokens': ['before', 'unit', 'Engineers', 'deployment.', 'run', 'must', 'tests'],
        'correct_sentence': 'Engineers must run unit tests before deployment.',
        'explanation': 'Después del verbo modal "must" siempre se utiliza el verbo base sin "to" ("must run").',
    },
    {
        'id': 'sb-adso-int-2',
        'program': 'adso',
        'level': 'intermediate',
        'subtype': 'sentence_building',
        'title': 'Despliegue Automatizado (Voz Pasiva)',
        'grammar_topic': 'Voz Pasiva en Presente Simple',
        'instruction': 'Forma una oración en voz pasiva describiendo un pipeline CI/CD.',
        'tokens': ['is', 'after', 'code', 'The', 'deployed', 'review.', 'automatically', 'build'],
        'correct_sentence': 'The build is automatically deployed after code review.',
        'explanation': 'La voz pasiva en presente sigue la estructura: Sujeto + is/are + (adverbio) + participio pasado ("is automatically deployed").',
    },
    {
        'id': 'sb-adso-adv-1',
        'program': 'adso',
        'level': 'advanced',
        'subtype': 'sentence_building',
        'title': 'Escenario Hipotético de Falla en API Gateway',
        'grammar_topic': 'Second Conditional',
        'instruction': 'Arma la oración condicional hipotética de arquitectura de sistemas.',
        'tokens': ['would', 'gateway', 'failed,', 'timeout', 'If', 'requests', 'return', 'the', 'API', 'errors.'],
        'correct_sentence': 'If the API gateway failed, requests would return timeout errors.',
        'explanation': 'El Second Conditional usa Past Simple en la cláusula condicional ("If ... failed") y "would + verbo base" en la cláusula de resultado ("would return").',
    },

    # ── Sentence Building: Mecánica / Taller ─────────────────────────────────
    {
        'id': 'sb-mec-basic-1',
        'program': 'mecanica',
        'level': 'basic',
        'subtype': 'sentence_building',
        'title': 'Seguridad Eléctrica en Taller',
        'grammar_topic': 'Imperativo de Seguridad',
        'instruction': 'Ordena las palabras para dar una instrucción segura de mantenimiento automotriz.',
        'tokens': ['cable', 'first.', 'the', 'negative', 'Disconnect', 'battery'],
        'correct_sentence': 'Disconnect the battery negative cable first.',
        'explanation': 'Las instrucciones de seguridad comienzan directamente con el verbo en forma base imperativa ("Disconnect") sin sujeto explícito.',
    },
    {
        'id': 'sb-mec-basic-2',
        'program': 'mecanica',
        'level': 'basic',
        'subtype': 'sentence_building',
        'title': 'Inspección Diaria de Lubricación',
        'grammar_topic': 'Verbo Modal (must) + Rutina',
        'instruction': 'Construye la norma diaria de mantenimiento preventivo.',
        'tokens': ['level', 'must', 'daily.', 'Technicians', 'the', 'oil', 'check'],
        'correct_sentence': 'Technicians must check the oil level daily.',
        'explanation': 'El modal "must" va seguido del verbo en infinitivo sin "to" ("must check") y el adverbio de tiempo ("daily") cierra la oración.',
    },
    {
        'id': 'sb-mec-int-1',
        'program': 'mecanica',
        'level': 'intermediate',
        'subtype': 'sentence_building',
        'title': 'Comparación de Lubricantes Industriales',
        'grammar_topic': 'Comparativos Técnicos',
        'instruction': 'Ordena los bloques para comparar aceite sintético frente a aceite mineral.',
        'tokens': ['oil.', 'better', 'mineral', 'than', 'stability', 'Synthetic', 'provides', 'oil', 'thermal'],
        'correct_sentence': 'Synthetic oil provides better thermal stability than mineral oil.',
        'explanation': 'El comparativo irregular de "good" es "better", siempre acompañado de "than" para introducir el segundo elemento comparado.',
    },
    {
        'id': 'sb-mec-int-2',
        'program': 'mecanica',
        'level': 'intermediate',
        'subtype': 'sentence_building',
        'title': 'Calibración con Torquímetro (Voz Pasiva)',
        'grammar_topic': 'Voz Pasiva en Procedimientos',
        'instruction': 'Construye la oración en voz pasiva sobre apriete de pernos.',
        'tokens': ['with', 'are', 'a', 'wrench.', 'torque', 'tightened', 'bolts', 'The'],
        'correct_sentence': 'The bolts are tightened with a torque wrench.',
        'explanation': 'Con sujeto plural ("The bolts") la voz pasiva usa "are + participio pasado" ("are tightened").',
    },
    {
        'id': 'sb-mec-adv-1',
        'program': 'mecanica',
        'level': 'advanced',
        'subtype': 'sentence_building',
        'title': 'Diagnóstico Hipotético de Correa de Distribución',
        'grammar_topic': 'Second Conditional en Diagnóstico',
        'instruction': 'Ordena la hipótesis de falla mecánica en motor de interferencia.',
        'tokens': ['the', 'If', 'would', 'valves.', 'snapped,', 'belt', 'the', 'pistons', 'strike', 'timing'],
        'correct_sentence': 'If the timing belt snapped, the pistons would strike the valves.',
        'explanation': 'En hipótesis técnicas de falla usamos Past Simple ("snapped") + "would + verbo base" ("would strike").',
    },

    # ── Matching: ADSO ───────────────────────────────────────────────────────
    {
        'id': 'mt-adso-basic-1',
        'program': 'adso',
        'level': 'basic',
        'subtype': 'matching',
        'title': 'Componentes Esenciales de Desarrollo',
        'grammar_topic': 'Vocabulario y Función Técnica',
        'instruction': 'Relaciona cada concepto de ingeniería de software con su función principal.',
        'pairs': [
            {
                'id': 'p1',
                'left': 'API Gateway',
                'right': 'Routes client requests, enforces authentication, and applies rate limits to backend services.',
            },
            {
                'id': 'p2',
                'left': 'Git Commits',
                'right': 'Record incremental snapshots of source code changes with traceable author history.',
            },
            {
                'id': 'p3',
                'left': 'Relational Database',
                'right': 'Stores structured records in normalized tables linked by primary and foreign keys.',
            },
            {
                'id': 'p4',
                'left': 'Quality Assurance (QA)',
                'right': 'Verifies software reliability through test plans before releasing updates to users.',
            },
        ],
        'explanation': 'Reconocer la función exacta de cada componente permite redactar documentación técnica y reportes de incidencias con precisión.',
    },
    {
        'id': 'mt-adso-int-1',
        'program': 'adso',
        'level': 'intermediate',
        'subtype': 'matching',
        'title': 'Causa e Impacto en Arquitectura Backend',
        'grammar_topic': 'Relación Causa — Efecto',
        'instruction': 'Empareja cada evento técnico con su impacto directo en el sistema.',
        'pairs': [
            {
                'id': 'p1',
                'left': 'Missing database index on a large table',
                'right': 'Causes full table scans and slow query response times under load.',
            },
            {
                'id': 'p2',
                'left': 'Expired TLS/SSL certificate',
                'right': 'Triggers browser security warnings and blocks trusted HTTPS connections.',
            },
            {
                'id': 'p3',
                'left': 'Unvalidated user input in SQL query',
                'right': 'Exposes the application to SQL injection attacks and data leaks.',
            },
            {
                'id': 'p4',
                'left': 'Automated unit testing in CI/CD',
                'right': 'Detects regressions early before defective code reaches production.',
            },
        ],
        'explanation': 'En inglés técnico de nivel B1, verbos como "causes", "triggers", "exposes" y "detects" conectan causas con impactos operativos.',
    },

    # ── Matching: Mecánica / Taller ──────────────────────────────────────────
    {
        'id': 'mt-mec-basic-1',
        'program': 'mecanica',
        'level': 'basic',
        'subtype': 'matching',
        'title': 'Herramientas de Diagnóstico y Mantenimiento',
        'grammar_topic': 'Herramientas y Función en Taller',
        'instruction': 'Relaciona cada herramienta o anomalía mecánica con su función o impacto.',
        'pairs': [
            {
                'id': 'p1',
                'left': 'Digital Multimeter',
                'right': 'Measures voltage, electrical current, and resistance in circuits.',
            },
            {
                'id': 'p2',
                'left': 'Torque Wrench',
                'right': 'Applies a precise rotational force to fasteners according to manufacturer specs.',
            },
            {
                'id': 'p3',
                'left': 'Worn Brake Pads',
                'right': 'Increase stopping distance and create metallic grinding noises when braking.',
            },
            {
                'id': 'p4',
                'left': 'Low Engine Oil Level',
                'right': 'Increases metal-to-metal friction and can cause severe engine overheating.',
            },
        ],
        'explanation': 'Dominar el vocabulario de herramientas y síntomas de falla facilita interpretar manuales de servicio y órdenes de trabajo.',
    },
    {
        'id': 'mt-mec-int-1',
        'program': 'mecanica',
        'level': 'intermediate',
        'subtype': 'matching',
        'title': 'Fallas Mecánicas y Acción Correctiva',
        'grammar_topic': 'Diagnóstico y Solución',
        'instruction': 'Empareja cada síntoma de taller con su acción correctiva recomendada.',
        'pairs': [
            {
                'id': 'p1',
                'left': 'Air trapped inside hydraulic brake lines',
                'right': 'Bleed the brake system until firm pedal pressure is restored.',
            },
            {
                'id': 'p2',
                'left': 'Coolant leak in radiator hose',
                'right': 'Replace the damaged hose, refill coolant, and pressure-test the system.',
            },
            {
                'id': 'p3',
                'left': 'Excessive spindle vibration on CNC lathe',
                'right': 'Inspect bearing alignment and balance the rotating assembly.',
            },
            {
                'id': 'p4',
                'left': 'Corroded battery terminals',
                'right': 'Disconnect the negative cable first, clean contacts, and apply dielectric grease.',
            },
        ],
        'explanation': 'Las acciones correctivas se expresan de forma clara usando imperativos directos y verbos técnicos específicos ("bleed", "pressure-test", "align").',
    },

    # ── Error Identification: ADSO ───────────────────────────────────────────
    {
        'id': 'err-adso-basic-1',
        'program': 'adso',
        'level': 'basic',
        'subtype': 'error_identification',
        'title': 'Concordancia de Verbo Modal en Pruebas',
        'grammar_topic': 'Verbo Modal (must + verbo base)',
        'instruction': 'Identifica el segmento con error gramatical y selecciona la corrección adecuada.',
        'sentence': 'Engineers must to run unit tests before every production deployment.',
        'error_segment': 'must to run',
        'options': [
            'must run',
            'must running',
            'must runs',
            'have run to',
        ],
        'correct_option': 'must run',
        'corrected_sentence': 'Engineers must run unit tests before every production deployment.',
        'explanation': 'Los verbos modales (must, should, can) nunca llevan la preposición "to" antes del verbo principal. Lo correcto es "must run".',
    },
    {
        'id': 'err-adso-int-1',
        'program': 'adso',
        'level': 'intermediate',
        'subtype': 'error_identification',
        'title': 'Voz Pasiva en Respaldo de Base de Datos',
        'grammar_topic': 'Voz Pasiva (was/were + participio pasado)',
        'instruction': 'Encuentra el error en la forma pasiva y elige la corrección correcta.',
        'sentence': 'The PostgreSQL database was backup automatically at midnight.',
        'error_segment': 'was backup',
        'options': [
            'was backed up',
            'was backing up',
            'is backup',
            'were backup',
        ],
        'correct_option': 'was backed up',
        'corrected_sentence': 'The PostgreSQL database was backed up automatically at midnight.',
        'explanation': '"Backup" (una sola palabra) es un sustantivo. El verbo frasal es "back up" y en voz pasiva pasada requiere participio: "was backed up".',
    },
    {
        'id': 'err-adso-adv-1',
        'program': 'adso',
        'level': 'advanced',
        'subtype': 'error_identification',
        'title': 'Second Conditional en Recuperación ante Desastres',
        'grammar_topic': 'Second Conditional (If + Past Simple, would + base)',
        'instruction': 'Corrige la estructura condicional incorrecta en este escenario de alta disponibilidad.',
        'sentence': 'If the primary node would fail, the failover cluster will take over traffic.',
        'error_segment': 'would fail ... will take over',
        'options': [
            'failed ... would take over',
            'fails ... would took over',
            'had failed ... will take over',
            'failing ... would take over',
        ],
        'correct_option': 'failed ... would take over',
        'corrected_sentence': 'If the primary node failed, the failover cluster would take over traffic.',
        'explanation': 'En el Second Conditional no se usa "would" dentro de la cláusula "If". Debe ir Past Simple ("failed") seguido de "would + verbo base" ("would take over").',
    },

    # ── Error Identification: Mecánica / Taller ──────────────────────────────
    {
        'id': 'err-mec-basic-1',
        'program': 'mecanica',
        'level': 'basic',
        'subtype': 'error_identification',
        'title': 'Imperativo de Seguridad en Taller',
        'grammar_topic': 'Modo Imperativo',
        'instruction': 'Identifica el error en la instrucción del procedimiento y elige la forma correcta.',
        'sentence': 'Always wearing safety goggles when grinding metal parts.',
        'error_segment': 'Always wearing',
        'options': [
            'Always wear',
            'Always wears',
            'Always to wear',
            'Always wore',
        ],
        'correct_option': 'Always wear',
        'corrected_sentence': 'Always wear safety goggles when grinding metal parts.',
        'explanation': 'Las normas e instrucciones directas de taller emplean el verbo en forma base imperativa ("Always wear"), no en gerundio ("wearing").',
    },
    {
        'id': 'err-mec-int-1',
        'program': 'mecanica',
        'level': 'intermediate',
        'subtype': 'error_identification',
        'title': 'Doble Comparativo en Propiedades de Materiales',
        'grammar_topic': 'Comparativos de Adjetivos Cortos',
        'instruction': 'Detecta el error en la comparación de materiales industriales.',
        'sentence': 'Hardened carbon steel is more harder than standard aluminum alloy.',
        'error_segment': 'more harder',
        'options': [
            'harder',
            'most harder',
            'more hard',
            'hardest',
        ],
        'correct_option': 'harder',
        'corrected_sentence': 'Hardened carbon steel is harder than standard aluminum alloy.',
        'explanation': 'Con adjetivos cortos de una sílaba como "hard" se agrega "-er" ("harder") y nunca se combina con "more".',
    },
    {
        'id': 'err-mec-adv-1',
        'program': 'mecanica',
        'level': 'advanced',
        'subtype': 'error_identification',
        'title': 'Condicional en Diagnóstico de Frenos',
        'grammar_topic': 'Second Conditional',
        'instruction': 'Selecciona la forma correcta para expresar una falla hipotética en el sistema de frenos.',
        'sentence': 'If the master cylinder seals leaked, the brake pedal will became spongy.',
        'error_segment': 'will became',
        'options': [
            'would become',
            'would became',
            'will becomes',
            'became',
        ],
        'correct_option': 'would become',
        'corrected_sentence': 'If the master cylinder seals leaked, the brake pedal would become spongy.',
        'explanation': 'Cuando la condición está en pasado simple ("leaked"), el resultado hipotético usa "would + verbo base" ("would become"), nunca pasado tras un modal.',
    },

    # ── Ejercicios ampliados Mecánica (EJERCICIOS - MECÁNICA_lili.docx) ──────
    {
        'id': 'sb-mec-basic-3',
        'program': 'mecanica',
        'level': 'basic',
        'subtype': 'sentence_building',
        'title': 'Uso de Calibrador Vernier (Word Order)',
        'grammar_topic': 'Presente Simple + Instrumentos de Medición',
        'instruction': 'Ordena las palabras para describir cómo el técnico mide el diámetro de un eje.',
        'tokens': ['shaft', 'with', 'measures', 'the', 'caliper.', 'The', 'a', 'mechanic', 'vernier'],
        'correct_sentence': 'The mechanic measures the shaft with a vernier caliper.',
        'explanation': 'Estructura afirmativa básica en presente simple: Sujeto ("The mechanic") + verbo en 3.ª persona ("measures") + objeto ("the shaft") + instrumento ("with a vernier caliper").',
    },
    {
        'id': 'sb-mec-int-3',
        'program': 'mecanica',
        'level': 'intermediate',
        'subtype': 'sentence_building',
        'title': 'Diagnóstico de Presión de Aceite (Word Order)',
        'grammar_topic': 'Verbo Modal (should) + Causa Técnica',
        'instruction': 'Ordena las palabras para redactar una acción recomendada ante baja presión de aceite.',
        'tokens': ['the', 'pressure', 'inspect', 'oil', 'Technicians', 'when', 'drops.', 'pump', 'should', 'the'],
        'correct_sentence': 'Technicians should inspect the oil pump when the pressure drops.',
        'explanation': 'El modal "should" introduce una recomendación técnica seguido del verbo base ("should inspect"), conectado con la cláusula temporal "when the pressure drops".',
    },
    {
        'id': 'mt-mec-basic-2',
        'program': 'mecanica',
        'level': 'basic',
        'subtype': 'matching',
        'title': 'Emparejamiento: Herramientas Manuales y de Precisión',
        'grammar_topic': 'Herramientas de Taller (Mecánica)',
        'instruction': 'Empareja cada herramienta mecánica con su función específica en el taller.',
        'pairs': [
            {
                'id': 'p1',
                'left': 'Vernier Caliper',
                'right': 'Measures internal, external, and depth dimensions with millimeter precision.',
            },
            {
                'id': 'p2',
                'left': 'Socket Wrench (Ratchet)',
                'right': 'Tightens or loosens hexagonal nuts and bolts in confined spaces.',
            },
            {
                'id': 'p3',
                'left': 'Micrometer',
                'right': 'Checks ultra-fine tolerances of pistons, shafts, and brake rotors.',
            },
            {
                'id': 'p4',
                'left': 'Hydraulic Jack',
                'right': 'Lifts heavy vehicle chassis safely before placing jack stands.',
            },
        ],
        'explanation': 'Identificar cada herramienta en inglés permite interpretar fichas técnicas y listas de alistamiento de taller.',
    },
    {
        'id': 'mt-mec-int-2',
        'program': 'mecanica',
        'level': 'intermediate',
        'subtype': 'matching',
        'title': 'Emparejamiento: Fallas de Vehículo y Diagnóstico',
        'grammar_topic': 'Diagnóstico de Fallas Automotrices',
        'instruction': 'Relaciona cada falla común del vehículo con su causa técnica más probable.',
        'pairs': [
            {
                'id': 'p1',
                'left': 'Engine overheating on highway',
                'right': 'Stuck thermostat valve or low coolant level in the radiator.',
            },
            {
                'id': 'p2',
                'left': 'Battery fails to hold charge while driving',
                'right': 'Faulty alternator or loose serpentine drive belt.',
            },
            {
                'id': 'p3',
                'left': 'Engine misfires and rough idling',
                'right': 'Worn spark plugs or clogged fuel injector.',
            },
            {
                'id': 'p4',
                'left': 'Slipping clutch during acceleration',
                'right': 'Worn friction disc or oil contamination on the flywheel.',
            },
        ],
        'explanation': 'Asociar síntomas con causas raíz en inglés es clave para redactar órdenes de diagnóstico y reportes de falla.',
    },
    {
        'id': 'mt-mec-adv-1',
        'program': 'mecanica',
        'level': 'advanced',
        'subtype': 'matching',
        'title': 'Emparejamiento: Conceptos Avanzados de Mecánica Industrial',
        'grammar_topic': 'Ingeniería de Mantenimiento y Confiabilidad',
        'instruction': 'Relaciona cada concepto mecánico avanzado con su definición operacional.',
        'pairs': [
            {
                'id': 'p1',
                'left': 'Predictive Maintenance (PdM)',
                'right': 'Uses vibration, thermal, and oil sensors to anticipate failures before breakdown.',
            },
            {
                'id': 'p2',
                'left': 'Hydraulic Cavitation',
                'right': 'Formation and collapse of vapor bubbles inside a pump causing metal pitting.',
            },
            {
                'id': 'p3',
                'left': 'Torque Calibration',
                'right': 'Periodic verification of tightening tools against traceable reference standards.',
            },
            {
                'id': 'p4',
                'left': 'Thermal Expansion Tolerance',
                'right': 'Calculated clearance that prevents seizure when metal components heat up.',
            },
        ],
        'explanation': 'En nivel avanzado (B2), la precisión terminológica distingue mantenimiento predictivo, fenómenos hidráulicos y tolerancias térmicas.',
    },
    {
        'id': 'err-mec-basic-2',
        'program': 'mecanica',
        'level': 'basic',
        'subtype': 'error_identification',
        'title': 'Concordancia de Sujeto y Verbo en Diagnóstico',
        'grammar_topic': 'Presente Simple (3.ª persona singular)',
        'instruction': 'Identifica el error verbal en esta descripción del sistema de refrigeración.',
        'sentence': 'The radiator fan cool the engine coolant when temperature rises.',
        'error_segment': 'cool',
        'options': [
            'cools',
            'cooling',
            'cooled',
            'to cool',
        ],
        'correct_option': 'cools',
        'corrected_sentence': 'The radiator fan cools the engine coolant when temperature rises.',
        'explanation': 'El sujeto "The radiator fan" es tercera persona singular (it), por lo que el verbo en presente simple lleva "-s": "cools".',
    },
    {
        'id': 'err-mec-int-2',
        'program': 'mecanica',
        'level': 'intermediate',
        'subtype': 'error_identification',
        'title': 'Voz Pasiva en Cambio de Filtros',
        'grammar_topic': 'Voz Pasiva en Mantenimiento Preventivo',
        'instruction': 'Corrige la estructura de voz pasiva en esta especificación del manual de servicio.',
        'sentence': 'The oil filter must be replace every 10,000 kilometers.',
        'error_segment': 'be replace',
        'options': [
            'be replaced',
            'be replacing',
            'been replace',
            'is replace',
        ],
        'correct_option': 'be replaced',
        'corrected_sentence': 'The oil filter must be replaced every 10,000 kilometers.',
        'explanation': 'La voz pasiva con modal sigue la regla: modal + be + participio pasado ("must be replaced").',
    },

    # ── Ejercicios ampliados ADSO (GRUPO 2.pdf) ──────────────────────────────
    {
        'id': 'mt-adso-adv-1',
        'program': 'adso',
        'level': 'advanced',
        'subtype': 'matching',
        'title': 'Emparejamiento Avanzado: Arquitectura Cloud y Seguridad',
        'grammar_topic': 'Arquitectura DevOps y Seguridad (B2)',
        'instruction': 'Empareja cada concepto avanzado de ingeniería de software con su función arquitectónica.',
        'pairs': [
            {
                'id': 'p1',
                'left': 'Secrets Management (Vault)',
                'right': 'Centralizes encryption keys and credentials in memory without hardcoding them in repos.',
            },
            {
                'id': 'p2',
                'left': 'Reverse Proxy & WAF',
                'right': 'Terminates TLS traffic, routes internal services, and filters malicious HTTP payloads.',
            },
            {
                'id': 'p3',
                'left': 'Database Migration',
                'right': 'Applies versioned, repeatable schema changes safely across staging and production.',
            },
            {
                'id': 'p4',
                'left': 'Container Healthcheck',
                'right': 'Probes service availability periodically so orchestrators can restart unhealthy nodes.',
            },
        ],
        'explanation': 'Reconocer el rol de cada capa de infraestructura permite redactar documentos de arquitectura e incidentes en inglés técnico.',
    },
    {
        'id': 'sb-adso-basic-3',
        'program': 'adso',
        'level': 'basic',
        'subtype': 'sentence_building',
        'title': 'Control de Versiones Diario (Sentence Building)',
        'grammar_topic': 'Presente Simple + Vocabulario Git',
        'instruction': 'Organiza la frase para describir una buena práctica diaria con Git.',
        'tokens': ['every', 'commits', 'changes', 'developer', 'The', 'afternoon.', 'code'],
        'correct_sentence': 'The developer commits code changes every afternoon.',
        'explanation': 'Orden estándar SVO + complemento de tiempo: "The developer" (S) + "commits" (V) + "code changes" (O) + "every afternoon" (T).',
    },

    # ── Ejercicios Multimedia (Producción Multimedia) ────────────────────────
    {
        'id': 'sb-multi-basic-1',
        'program': 'multimedia',
        'level': 'basic',
        'subtype': 'sentence_building',
        'title': 'Edición de Capas Vectoriales (Sentence Building)',
        'grammar_topic': 'Presente Simple Técnico',
        'instruction': 'Ordena las palabras para describir una tarea básica de diseño gráfico.',
        'tokens': ['layers', 'the', 'organizes', 'timeline.', 'in', 'designer', 'The'],
        'correct_sentence': 'The designer organizes layers in the timeline.',
        'explanation': 'En presente simple con sujeto singular ("The designer"), el verbo toma "-s" ("organizes") seguido del objeto directo ("layers").',
    },
    {
        'id': 'mt-multi-int-1',
        'program': 'multimedia',
        'level': 'intermediate',
        'subtype': 'matching',
        'title': 'Emparejamiento: Producción Audiovisual y Diseño',
        'grammar_topic': 'Vocabulario Multimedia en Contexto',
        'instruction': 'Relaciona cada concepto de producción multimedia con su función práctica.',
        'pairs': [
            {
                'id': 'p1',
                'left': 'Keyframe',
                'right': 'Defines the start or end point of a smooth motion or opacity transition.',
            },
            {
                'id': 'p2',
                'left': 'Vector Graphic (SVG)',
                'right': 'Scales infinitely without losing sharpness because it uses mathematical paths.',
            },
            {
                'id': 'p3',
                'left': 'Storyboard',
                'right': 'Plans camera shots, dialogue, and scene sequence visually before filming.',
            },
            {
                'id': 'p4',
                'left': 'Color Grading',
                'right': 'Adjusts exposure, contrast, and color tones to create a consistent visual mood.',
            },
        ],
        'explanation': 'Dominar esta terminología en inglés facilita el uso de software profesional de edición, animación y postproducción.',
    },
    {
        'id': 'err-multi-int-1',
        'program': 'multimedia',
        'level': 'intermediate',
        'subtype': 'error_identification',
        'title': 'Voz Pasiva en Renderizado de Video',
        'grammar_topic': 'Voz Pasiva en Flujo de Exportación',
        'instruction': 'Detecta el error en la oración sobre exportación de video en alta definición.',
        'sentence': 'The final promotional video was render in 4K resolution overnight.',
        'error_segment': 'was render',
        'options': [
            'was rendered',
            'was rendering',
            'were render',
            'is render',
        ],
        'correct_option': 'was rendered',
        'corrected_sentence': 'The final promotional video was rendered in 4K resolution overnight.',
        'explanation': 'La voz pasiva en pasado requiere "was/were + participio pasado" ("was rendered").',
    },
]


# ── 2. LECTURA Y COMPRENSIÓN TÉCNICA (READING) ───────────────────────────────

READING_PASSAGES: List[Dict[str, Any]] = [
    {
        'id': 'rd-adso-basic-1',
        'program': 'adso',
        'level': 'basic',
        'title': 'Server Monitoring Log & Daily Ops Check',
        'scenario_badge': 'Server Logs & Monitoring',
        'passage': (
            "[08:00 UTC] INFO  api-gateway: Health check passed (200 OK, latency 34ms).\n"
            "[08:15 UTC] WARN  postgres-db: Connection pool reached 85% capacity.\n"
            "[08:22 UTC] ERROR auth-service: Timeout connecting to Redis session cache.\n\n"
            "Every morning, the system administrator regularly monitors the server logs and checks CPU, "
            "memory, and database metrics. When a warning appears, the DevOps engineer inspects the active "
            "connections and restarts stalled worker processes before users notice slow response times."
        ),
        'glossary': [
            {'term': 'latency', 'meaning': 'Tiempo de respuesta entre solicitud y respuesta del servidor.'},
            {'term': 'connection pool', 'meaning': 'Conjunto reutilizable de conexiones activas hacia la base de datos.'},
            {'term': 'stalled', 'meaning': 'Bloqueado o detenido sin avanzar en su ejecución.'},
        ],
        'questions': [
            {
                'id': 'q1',
                'question': 'Which service reported an ERROR in the monitoring log?',
                'options': [
                    'api-gateway',
                    'postgres-db',
                    'auth-service',
                    'nginx-proxy',
                ],
                'correct_index': 2,
                'explanation': 'A las 08:22 UTC, el servicio "auth-service" registró un ERROR de timeout al conectar con Redis.',
            },
            {
                'id': 'q2',
                'question': 'Why does the DevOps engineer inspect active connections when a warning appears?',
                'options': [
                    'To prevent users from experiencing slow response times.',
                    'To delete the relational database tables.',
                    'To disable HTTPS encryption permanently.',
                    'To stop monitoring logs during the afternoon.',
                ],
                'correct_index': 0,
                'explanation': 'El texto indica que se inspeccionan las conexiones y se reinician workers bloqueados antes de que los usuarios perciban lentitud.',
            },
            {
                'id': 'q3',
                'question': 'In this context, what does "reached 85% capacity" mean?',
                'options': [
                    'The database is completely turned off.',
                    'Most of the available database connections are currently in use.',
                    '85% of the server logs were deleted.',
                    'Latency dropped by 85 milliseconds.',
                ],
                'correct_index': 1,
                'explanation': '"Reached 85% capacity" significa que el 85% de las conexiones disponibles en el pool estaban ocupadas.',
            },
        ],
    },
    {
        'id': 'rd-adso-int-1',
        'program': 'adso',
        'level': 'intermediate',
        'title': 'CI/CD Deployment & Automated QA Runbook',
        'scenario_badge': 'DevOps & Release Engineering',
        'passage': (
            "Before any feature branch is merged into main, engineers must run unit tests and static "
            "security scans. Once the pull request is approved by two reviewers, the Docker image is "
            "built automatically and deployed to the staging environment. Automated integration tests "
            "verify API endpoints and database migrations. Although manual exploratory testing can catch "
            "usability issues, automated pipelines are faster and more consistent than manual releases."
        ),
        'glossary': [
            {'term': 'merged', 'meaning': 'Integrado/fusionado en una rama principal de Git.'},
            {'term': 'staging environment', 'meaning': 'Entorno previo a producción que replica la infraestructura real.'},
            {'term': 'usability issues', 'meaning': 'Problemas de experiencia o facilidad de uso para el usuario final.'},
        ],
        'questions': [
            {
                'id': 'q1',
                'question': 'What must happen before a pull request is deployed to staging?',
                'options': [
                    'Unit tests, security scans, and approval from two reviewers.',
                    'Only a manual email to the system administrator.',
                    'Deleting the Docker container volumes.',
                    'Skipping integration tests to save time.',
                ],
                'correct_index': 0,
                'explanation': 'El procedimiento exige pruebas unitarias, escaneos de seguridad estática y aprobación de dos revisores antes del despliegue a staging.',
            },
            {
                'id': 'q2',
                'question': 'According to the text, what is an advantage of manual exploratory testing?',
                'options': [
                    'It builds Docker images automatically.',
                    'It can detect usability issues.',
                    'It is faster than CI/CD pipelines.',
                    'It replaces database migrations.',
                ],
                'correct_index': 1,
                'explanation': 'El texto aclara que las pruebas exploratorias manuales pueden detectar problemas de usabilidad ("can catch usability issues").',
            },
            {
                'id': 'q3',
                'question': 'Which grammatical structure appears in "the Docker image is built automatically"?',
                'options': [
                    'Second Conditional',
                    'Present Simple Passive Voice',
                    'Direct Imperative',
                    'Future Continuous',
                ],
                'correct_index': 1,
                'explanation': '"is built" corresponde a la voz pasiva en presente simple (is + participio pasado de build).',
            },
        ],
    },
    {
        'id': 'rd-adso-adv-1',
        'program': 'adso',
        'level': 'advanced',
        'title': 'Incident Post-Mortem: Cache Stampede & API Timeout',
        'scenario_badge': 'Root Cause Analysis',
        'passage': (
            "During peak enrollment traffic, a synchronized cache expiration caused 4,200 concurrent "
            "requests to query the primary PostgreSQL instance simultaneously. Because the API gateway "
            "lacked jittered TTLs and request coalescing, database CPU spiked to 99% for six minutes. "
            "If the team introduced staggered cache expiration and read replicas, sudden traffic bursts "
            "would not overwhelm the primary database. Remediation tickets have been prioritized for Sprint 14."
        ),
        'glossary': [
            {'term': 'cache stampede', 'meaning': 'Avalancha simultánea de consultas a la BD cuando expira una clave muy solicitada.'},
            {'term': 'jittered TTL', 'meaning': 'Tiempo de expiración con variación aleatoria para evitar vencimientos sincronizados.'},
            {'term': 'overwhelm', 'meaning': 'Saturar o sobrepasar la capacidad operativa de un sistema.'},
        ],
        'questions': [
            {
                'id': 'q1',
                'question': 'What was the root cause of the 99% database CPU spike?',
                'options': [
                    'A synchronized cache expiration sent thousands of simultaneous queries to PostgreSQL.',
                    'A syntax error in the React frontend stylesheet.',
                    'Insufficient disk space in MinIO object storage.',
                    'An expired DNS record on the public domain.',
                ],
                'correct_index': 0,
                'explanation': 'La expiración sincronizada de caché provocó 4,200 consultas concurrentes contra la instancia primaria de PostgreSQL.',
            },
            {
                'id': 'q2',
                'question': 'What preventive architecture changes are proposed in the Second Conditional sentence?',
                'options': [
                    'Removing the API gateway completely.',
                    'Introducing staggered cache expiration and database read replicas.',
                    'Reducing Sprint 14 to three days.',
                    'Blocking all enrollment traffic during peak hours.',
                ],
                'correct_index': 1,
                'explanation': 'La propuesta combina expiración escalonada ("staggered cache expiration") y réplicas de lectura ("read replicas").',
            },
            {
                'id': 'q3',
                'question': 'What does "overwhelm" mean in this incident report?',
                'options': [
                    'Optimize automatically',
                    'Overload beyond safe capacity',
                    'Encrypt end-to-end',
                    'Archive into cold storage',
                ],
                'correct_index': 1,
                'explanation': '"Overwhelm" indica sobrecargar un recurso por encima de su capacidad segura de procesamiento.',
            },
        ],
    },
    {
        'id': 'rd-mec-basic-1',
        'program': 'mecanica',
        'level': 'basic',
        'title': 'Pre-Shift Workshop Safety & Maintenance Checklist',
        'scenario_badge': 'Preventive Maintenance SOP',
        'passage': (
            "SAFETY PROTOCOL — BAY 04:\n"
            "1. Always wear safety glasses, ear protection, and steel-toe boots inside the workshop.\n"
            "2. Disconnect the battery negative cable first before servicing any electrical component.\n"
            "3. Technicians must check the oil level and coolant reservoir daily before starting engines.\n"
            "4. Keep the floor dry and clean up oil spills immediately to prevent slip hazards."
        ),
        'glossary': [
            {'term': 'coolant reservoir', 'meaning': 'Depósito de líquido refrigerante del motor.'},
            {'term': 'slip hazards', 'meaning': 'Riesgos de resbalón o caída en el área de trabajo.'},
            {'term': 'servicing', 'meaning': 'Realizar mantenimiento o reparación técnica.'},
        ],
        'questions': [
            {
                'id': 'q1',
                'question': 'What must technicians do before servicing an electrical component?',
                'options': [
                    'Start the engine at full RPM.',
                    'Disconnect the battery negative cable first.',
                    'Drain the hydraulic brake fluid.',
                    'Remove the safety glasses.',
                ],
                'correct_index': 1,
                'explanation': 'El paso 2 establece desconectar primero el cable negativo de la batería para evitar cortocircuitos.',
            },
            {
                'id': 'q2',
                'question': 'How often must technicians inspect the oil level and coolant reservoir?',
                'options': [
                    'Once a year',
                    'Only after an accident',
                    'Daily before starting engines',
                    'Every six months',
                ],
                'correct_index': 2,
                'explanation': 'El protocolo indica explícitamente "daily before starting engines".',
            },
            {
                'id': 'q3',
                'question': 'Why must oil spills be cleaned up immediately?',
                'options': [
                    'To improve engine compression',
                    'To prevent slip hazards on the workshop floor',
                    'To calibrate the torque wrench',
                    'To increase battery voltage',
                ],
                'correct_index': 1,
                'explanation': 'Limpiar derrames de aceite de inmediato evita riesgos de resbalones ("slip hazards").',
            },
        ],
    },
    {
        'id': 'rd-mec-int-1',
        'program': 'mecanica',
        'level': 'intermediate',
        'title': 'Hydraulic Brake Inspection & Torque Specifications',
        'scenario_badge': 'Diagnostic Service Bulletin',
        'passage': (
            "When a driver reports a spongy brake pedal, the hydraulic lines must be inspected for leaks "
            "and trapped air. Brake pads are measured with a vernier caliper; if pad thickness is lower "
            "than 3 mm, the set must be replaced immediately. After reassembly, caliper mounting bolts are "
            "tightened with a calibrated torque wrench. An impact gun can loosen seized nuts quickly, "
            "but it cannot guarantee accurate final torque values."
        ),
        'glossary': [
            {'term': 'spongy pedal', 'meaning': 'Pedal blando o esponjoso, síntoma típico de aire o fuga en el circuito hidráulico.'},
            {'term': 'vernier caliper', 'meaning': 'Pie de rey o calibrador vernier para mediciones de precisión.'},
            {'term': 'seized nuts', 'meaning': 'Tuercas agarrotadas u oxidadas difíciles de aflojar.'},
        ],
        'questions': [
            {
                'id': 'q1',
                'question': 'When must the brake pads be replaced according to the bulletin?',
                'options': [
                    'When thickness is lower than 3 mm.',
                    'Only when thickness exceeds 15 mm.',
                    'Whenever the battery is recharged.',
                    'Every time the windshield is cleaned.',
                ],
                'correct_index': 0,
                'explanation': 'El boletín fija un límite mínimo de 3 mm de espesor para reemplazar de inmediato las pastillas.',
            },
            {
                'id': 'q2',
                'question': 'Why should an impact gun NOT be used for final caliper bolt tightening?',
                'options': [
                    'Because it cannot guarantee accurate final torque values.',
                    'Because it is slower than a hand screwdriver.',
                    'Because it only measures electrical resistance.',
                    'Because it adds air to the brake lines.',
                ],
                'correct_index': 0,
                'explanation': 'La pistola de impacto sirve para aflojar tuercas agarrotadas, pero no garantiza el torque final preciso que sí ofrece el torquímetro.',
            },
            {
                'id': 'q3',
                'question': 'Which tool is used to measure brake pad thickness in this procedure?',
                'options': [
                    'Digital multimeter',
                    'Vernier caliper',
                    'Oscilloscope',
                    'Air compressor',
                ],
                'correct_index': 1,
                'explanation': 'El texto especifica: "Brake pads are measured with a vernier caliper".',
            },
        ],
    },
    {
        'id': 'rd-mec-adv-1',
        'program': 'mecanica',
        'level': 'advanced',
        'title': 'Predictive Maintenance Report: CNC Spindle Bearing',
        'scenario_badge': 'Industrial Failure Analysis',
        'passage': (
            "Vibration spectrum monitoring on CNC Machining Center #2 revealed high-frequency harmonics "
            "consistent with early outer-race bearing wear. Thermal imaging also showed a 14°C rise "
            "compared to baseline values. If the maintenance crew ignored these early indicators and "
            "continued running high-speed shifts, the spindle would seize unexpectedly and damage the "
            "precision shaft. Scheduling a controlled 4-hour bearing replacement prevents costly downtime."
        ),
        'glossary': [
            {'term': 'spindle', 'meaning': 'Husillo rotativo de alta precisión en una máquina CNC.'},
            {'term': 'seize', 'meaning': 'Griparse o bloquearse mecánicamente por fricción extrema.'},
            {'term': 'downtime', 'meaning': 'Tiempo de parada no planificada de la maquinaria.'},
        ],
        'questions': [
            {
                'id': 'q1',
                'question': 'What two diagnostic methods detected the early bearing wear?',
                'options': [
                    'Vibration spectrum monitoring and thermal imaging.',
                    'Visual paint inspection and tire pressure testing.',
                    'Manual hammering and fuel octane sampling.',
                    'Audio transcription and network ping.',
                ],
                'correct_index': 0,
                'explanation': 'El diagnóstico combinó monitoreo espectral de vibraciones y termografía infrarroja (+14°C).',
            },
            {
                'id': 'q2',
                'question': 'What would happen if the crew ignored the indicators?',
                'options': [
                    'The spindle would seize unexpectedly and damage the precision shaft.',
                    'The machining center would consume less energy.',
                    'The bearing temperature would drop below baseline.',
                    'Downtime would automatically become zero.',
                ],
                'correct_index': 0,
                'explanation': 'La cláusula Second Conditional advierte que el husillo se griparía y dañaría el eje de precisión.',
            },
            {
                'id': 'q3',
                'question': 'Why is a planned 4-hour bearing replacement recommended?',
                'options': [
                    'To avoid much more expensive unplanned downtime and shaft damage.',
                    'To eliminate the need for lubrication permanently.',
                    'To convert the CNC machine into a manual lathe.',
                    'To increase spindle vibration harmonics.',
                ],
                'correct_index': 0,
                'explanation': 'Una intervención controlada de 4 horas evita paradas costosas no planificadas y daños mayores.',
            },
        ],
    },
    {
        'id': 'rd-multi-int-1',
        'program': 'multimedia',
        'level': 'intermediate',
        'title': 'Audio-Video Sync & 4K Export Workflow',
        'scenario_badge': 'Producción Audiovisual',
        'passage': (
            "Before exporting the institutional promotional video in 4K resolution, the multimedia producer "
            "verifies that all vector logos are placed on separate layers and that voice-over audio tracks "
            "are synchronized with the timeline keyframes. Bilingual subtitles are added in SRT format so "
            "every SENA learner can follow the technical instructions clearly."
        ),
        'questions': [
            {
                'id': 'q1',
                'question': 'What must be verified before exporting the video in 4K?',
                'options': [
                    'Vector logos on separate layers and audio synchronized with timeline keyframes.',
                    'Engine oil pressure and brake pad thickness.',
                    'Database primary keys and firewall ports.',
                    'Only the background music volume.',
                ],
                'correct_index': 0,
                'explanation': 'El texto especifica verificar logos vectoriales en capas separadas y la sincronización del audio con los keyframes.',
            },
            {
                'id': 'q2',
                'question': 'Why are bilingual subtitles added in SRT format?',
                'options': [
                    'So every SENA learner can follow the technical instructions clearly.',
                    'To reduce the video frame rate to 12 fps.',
                    'To convert vector files into raster bitmaps.',
                    'To disable audio playback during rendering.',
                ],
                'correct_index': 0,
                'explanation': 'Los subtítulos bilingües garantizan accesibilidad y comprensión clara de las instrucciones técnicas.',
            },
        ],
    },
]


# ── 3. ESCRITURA GUIADA POR NIVELES (GUIDED WRITING) ─────────────────────────

WRITING_PROMPTS: List[Dict[str, Any]] = [
    # ── Básico (A1–A2) ───────────────────────────────────────────────────────
    {
        'id': 'wr-adso-basic-1',
        'program': 'adso',
        'level': 'basic',
        'title': 'Rutina Diaria de un Desarrollador (Simple Present & Frequency Adverbs)',
        'grammar_focus': 'Presente Simple, Imperativos y adverbios de frecuencia (always, usually, sometimes)',
        'scenario': (
            'Describe tu rutina técnica diaria como aprendiz/desarrollador ADSO y agrega al menos una '
            'recomendación en imperativo para tu equipo.'
        ),
        'instructions': [
            'Escribe entre 35 y 90 palabras en inglés.',
            'Incluye al menos 2 adverbios de frecuencia (always, usually, sometimes, regularly, daily).',
            'Usa vocabulario técnico de software (code, commit, tests, logs, database, server, git, bug).',
            'Incluye al menos 1 instrucción en imperativo (por ejemplo: "Always run...", "Check...", "Commit...").',
        ],
        'min_words': 30,
        'max_words': 120,
        'required_groups': [
            {
                'id': 'freq_adverbs',
                'label': 'Adverbios de frecuencia (always / usually / sometimes / daily / regularly)',
                'min_matches': 2,
                'patterns': [r'\balways\b', r'\busually\b', r'\bsometimes\b', r'\bregularly\b', r'\bdaily\b', r'\boften\b'],
            },
            {
                'id': 'tech_vocab',
                'label': 'Vocabulario técnico ADSO (code, tests, logs, server, database, git, api, bug)',
                'min_matches': 3,
                'patterns': [
                    r'\bcode\b', r'\btests?\b', r'\blogs?\b', r'\bserver\b', r'\bdatabase\b',
                    r'\bgit\b', r'\bcommits?\b', r'\bapi\b', r'\bbugs?\b', r'\bdeploy\w*\b',
                ],
            },
            {
                'id': 'imperative_or_routine',
                'label': 'Verbos de rutina o imperativo técnico (check, monitor, run, review, test, commit, back up)',
                'min_matches': 2,
                'patterns': [
                    r'\bcheck\w*\b', r'\bmonitor\w*\b', r'\brun\w*\b', r'\breview\w*\b',
                    r'\bwrite\w*\b', r'\bcommit\w*\b', r'\bverify\w*\b', r'\bupdate\w*\b',
                ],
            },
        ],
        'model_answer': (
            "In the morning, I always check the server logs and review new Jira tickets. "
            "I usually write clean Python code and run unit tests before every git commit. "
            "Sometimes I inspect the relational database tables to fix small bugs. "
            "Before deployment, always verify your tests and back up the configuration."
        ),
    },
    {
        'id': 'wr-mec-basic-1',
        'program': 'mecanica',
        'level': 'basic',
        'title': 'Procedimiento de Mantenimiento y Rutina de Taller',
        'grammar_focus': 'Imperativos de seguridad + Presente Simple + adverbios de frecuencia',
        'scenario': (
            'Redacta una guía breve de inicio de turno y seguridad preventiva para un taller mecánico.'
        ),
        'instructions': [
            'Escribe entre 35 y 90 palabras en inglés.',
            'Usa al menos 2 verbos en imperativo (Disconnect, Check, Wear, Inspect, Clean, Measure).',
            'Incluye al menos 2 adverbios de frecuencia (always, usually, sometimes, daily).',
            'Incorpora vocabulario técnico de taller (battery, oil, brake, wrench, multimeter, engine, safety).',
        ],
        'min_words': 30,
        'max_words': 120,
        'required_groups': [
            {
                'id': 'freq_adverbs',
                'label': 'Adverbios de frecuencia (always / usually / sometimes / daily)',
                'min_matches': 2,
                'patterns': [r'\balways\b', r'\busually\b', r'\bsometimes\b', r'\bdaily\b', r'\bregularly\b'],
            },
            {
                'id': 'imperatives',
                'label': 'Verbos de instrucción / seguridad (disconnect, check, wear, inspect, clean, tighten)',
                'min_matches': 2,
                'patterns': [
                    r'\bdisconnect\w*\b', r'\bcheck\w*\b', r'\bwear\w*\b', r'\binspect\w*\b',
                    r'\bclean\w*\b', r'\btighten\w*\b', r'\bmeasure\w*\b',
                ],
            },
            {
                'id': 'workshop_vocab',
                'label': 'Vocabulario de taller/mecánica (battery, oil, brake, wrench, engine, multimeter, safety)',
                'min_matches': 3,
                'patterns': [
                    r'\bbattery\b', r'\boil\b', r'\bbrakes?\b', r'\bwrench\b', r'\bengine\b',
                    r'\bmultimeter\b', r'\bsafety\b', r'\bcable\b', r'\btools?\b', r'\bcoolant\b',
                ],
            },
        ],
        'model_answer': (
            "Always wear safety goggles and gloves inside the workshop. "
            "Before electrical repairs, disconnect the battery negative cable first. "
            "Technicians usually check the engine oil level and coolant daily. "
            "Sometimes we inspect brake pads and clean the work bench to prevent accidents."
        ),
    },

    # ── Intermedio (B1) ──────────────────────────────────────────────────────
    {
        'id': 'wr-adso-int-1',
        'program': 'adso',
        'level': 'intermediate',
        'title': 'Comparación de Herramientas y Flujo en Voz Pasiva',
        'grammar_focus': 'Voz Pasiva (is/are + participio), Comparativos (-er / more ... than) y can / cannot',
        'scenario': (
            'Explica a un cliente técnico cómo se despliega tu aplicación (voz pasiva), compara dos '
            'herramientas o bases de datos y aclara qué puede y qué no puede hacer el sistema (can / cannot).'
        ),
        'instructions': [
            'Escribe entre 45 y 110 palabras en inglés.',
            'Incluye al menos 1 estructura en Voz Pasiva (ej. "is deployed", "are stored", "is tested", "are verified").',
            'Incluye al menos 1 comparación técnica ("faster than", "more reliable than", "better than", "safer than").',
            'Usa "can" y "cannot" (o "can\'t") para describir capacidades y límites del sistema.',
        ],
        'min_words': 40,
        'max_words': 150,
        'required_groups': [
            {
                'id': 'passive_voice',
                'label': 'Voz pasiva técnica (is/are + participio pasado)',
                'min_matches': 1,
                'patterns': [
                    r'\b(?:is|are|was|were)\s+(?:automatically\s+)?(?:built|deployed|stored|tested|checked|verified|encrypted|monitored|executed|managed|processed)\b',
                ],
            },
            {
                'id': 'comparatives',
                'label': 'Comparativos técnicos (...er than / more ... than / better than)',
                'min_matches': 1,
                'patterns': [
                    r'\b(?:faster|slower|safer|stronger|cheaper|easier|better|more\s+[a-z]+|less\s+[a-z]+)\s+than\b',
                ],
            },
            {
                'id': 'can_cannot',
                'label': 'Capacidades y límites (can + cannot / can\'t)',
                'min_matches': 2,
                'patterns': [r'\bcan\b', r"\b(?:cannot|can't)\b"],
            },
        ],
        'model_answer': (
            "In our architecture, user records are stored in PostgreSQL and media assets are managed in MinIO. "
            "Automated Docker deployments are faster and more reliable than manual server setups. "
            "The API gateway can handle hundreds of concurrent requests securely, "
            "but it cannot accept unauthenticated uploads to protected dictionary buckets."
        ),
    },
    {
        'id': 'wr-mec-int-1',
        'program': 'mecanica',
        'level': 'intermediate',
        'title': 'Capacidades de Herramientas y Proceso en Voz Pasiva',
        'grammar_focus': 'Voz Pasiva, Comparativos técnicos y can / cannot',
        'scenario': (
            'Describe cómo se inspecciona un sistema mecánico usando voz pasiva, compara dos herramientas '
            'o materiales y especifica qué puede y no puede hacer una herramienta del taller.'
        ),
        'instructions': [
            'Escribe entre 45 y 110 palabras en inglés.',
            'Incluye al menos 1 oración en Voz Pasiva (ej. "are tightened", "is measured", "is inspected").',
            'Incluye al menos 1 comparativo técnico ("more accurate than", "better than", "stronger than").',
            'Incluye "can" y "cannot" (o "can\'t") describiendo una herramienta (multimeter, torque wrench, impact gun).',
        ],
        'min_words': 40,
        'max_words': 150,
        'required_groups': [
            {
                'id': 'passive_voice',
                'label': 'Voz pasiva técnica (is/are + participio pasado)',
                'min_matches': 1,
                'patterns': [
                    r'\b(?:is|are|was|were)\s+(?:carefully\s+)?(?:measured|tightened|inspected|replaced|calibrated|checked|lubricated|tested|aligned|cleaned)\b',
                ],
            },
            {
                'id': 'comparatives',
                'label': 'Comparativos técnicos (...er than / more ... than / better than)',
                'min_matches': 1,
                'patterns': [
                    r'\b(?:harder|stronger|faster|safer|better|higher|lower|more\s+[a-z]+|less\s+[a-z]+)\s+than\b',
                ],
            },
            {
                'id': 'can_cannot',
                'label': 'Capacidades y límites (can + cannot / can\'t)',
                'min_matches': 2,
                'patterns': [r'\bcan\b', r"\b(?:cannot|can't)\b"],
            },
        ],
        'model_answer': (
            "During brake maintenance, caliper bolts are tightened with a calibrated torque wrench and "
            "pad thickness is measured with a vernier caliper. Synthetic oil provides better thermal protection "
            "than mineral oil under heavy load. A digital multimeter can detect voltage drops quickly, "
            "but it cannot measure mechanical torque."
        ),
    },

    # ── Avanzado (B2) ────────────────────────────────────────────────────────
    {
        'id': 'wr-adso-adv-1',
        'program': 'adso',
        'level': 'advanced',
        'title': 'Diagnóstico Condicional (Second Conditional) y Perfil Técnico',
        'grammar_focus': 'Second Conditional (If + Past Simple, would + base) + Personal Statement técnico',
        'scenario': (
            'Redacta un breve perfil técnico (personal statement) para una vacante junior de ADSO e incluye '
            'un análisis hipotético (Second Conditional) sobre cómo mitigarías una caída crítica en producción.'
        ),
        'instructions': [
            'Escribe entre 60 y 140 palabras en inglés.',
            'Incluye al menos 1 oración en Second Conditional ("If ... [past], ... would ...").',
            'Presenta tu enfoque profesional con vocabulario técnico avanzado (architecture, reliability, scalability, security, monitoring, troubleshooting).',
            'Usa conectores formales (however, therefore, furthermore, in addition, consequently).',
        ],
        'min_words': 55,
        'max_words': 180,
        'required_groups': [
            {
                'id': 'second_conditional',
                'label': 'Estructura Second Conditional (If ... + would ...)',
                'min_matches': 2,
                'patterns': [r'\bif\b', r'\bwould\b'],
            },
            {
                'id': 'connectors',
                'label': 'Conectores formales (however, therefore, furthermore, in addition, because, although)',
                'min_matches': 1,
                'patterns': [
                    r'\bhowever\b', r'\btherefore\b', r'\bfurthermore\b',
                    r'\bin addition\b', r'\bconsequently\b', r'\balthough\b', r'\bbecause\b',
                ],
            },
            {
                'id': 'advanced_vocab',
                'label': 'Vocabulario técnico avanzado (architecture, reliability, security, scalability, incident, production)',
                'min_matches': 3,
                'patterns': [
                    r'\barchitecture\b', r'\breliability\b', r'\bsecurity\b', r'\bscalability\b',
                    r'\bincident\w*\b', r'\bproduction\b', r'\bmonitoring\b', r'\btroubleshooting\b',
                    r'\bdeveloper\b', r'\bsoftware\b', r'\bbackup\w*\b', r'\bvault\b',
                ],
            },
        ],
        'model_answer': (
            "I am a SENA ADSO software developer focused on backend security, API architecture, and system reliability. "
            "I specialize in building maintainable Django and React applications backed by PostgreSQL and automated testing. "
            "If the production database failed during peak demand, I would immediately inspect the monitoring logs, "
            "switch traffic to a healthy replica, and restore the latest verified snapshot. "
            "Furthermore, I would document the root cause to prevent future downtime."
        ),
    },
    {
        'id': 'wr-mec-adv-1',
        'program': 'mecanica',
        'level': 'advanced',
        'title': 'Análisis Hipotético de Falla (Second Conditional) y Perfil Técnico',
        'grammar_focus': 'Second Conditional + Personal Statement de Técnico en Mantenimiento',
        'scenario': (
            'Escribe un perfil profesional breve como técnico en mecánica industrial e incluye una hipótesis '
            'en Second Conditional explicando el impacto y la mitigación ante una falla crítica de maquinaria.'
        ),
        'instructions': [
            'Escribe entre 60 y 140 palabras en inglés.',
            'Incluye al menos 1 oración en Second Conditional ("If ... [past], ... would ...").',
            'Emplea vocabulario técnico de diagnóstico avanzado (bearing, hydraulic, calibration, downtime, preventive, alignment, inspection).',
            'Incluye al menos 1 conector lógico formal (therefore, however, consequently, furthermore, because).',
        ],
        'min_words': 55,
        'max_words': 180,
        'required_groups': [
            {
                'id': 'second_conditional',
                'label': 'Estructura Second Conditional (If ... + would ...)',
                'min_matches': 2,
                'patterns': [r'\bif\b', r'\bwould\b'],
            },
            {
                'id': 'connectors',
                'label': 'Conectores formales (therefore, however, consequently, furthermore, because, although)',
                'min_matches': 1,
                'patterns': [
                    r'\bhowever\b', r'\btherefore\b', r'\bfurthermore\b',
                    r'\bin addition\b', r'\bconsequently\b', r'\balthough\b', r'\bbecause\b',
                ],
            },
            {
                'id': 'advanced_vocab',
                'label': 'Vocabulario técnico avanzado (preventive, diagnostic, calibration, hydraulic, downtime, bearing, alignment)',
                'min_matches': 3,
                'patterns': [
                    r'\bpreventive\b', r'\bdiagnostic\w*\b', r'\bcalibration\b', r'\bhydraulic\b',
                    r'\bdowntime\b', r'\bbearing\w*\b', r'\balignment\b', r'\binspection\w*\b',
                    r'\btechnician\b', r'\bmaintenance\b', r'\bsafety\b', r'\bspindle\b',
                ],
            },
        ],
        'model_answer': (
            "I am a SENA industrial mechanics technician specializing in preventive maintenance, hydraulic diagnostics, "
            "and precision tool calibration. My priority is keeping workshop equipment safe and maximizing operational reliability. "
            "If a CNC spindle bearing overheated during a production shift, I would halt the machine immediately, "
            "verify shaft alignment, and schedule a controlled replacement before severe damage occurred. "
            "Therefore, the plant would avoid costly unplanned downtime."
        ),
    },
    {
        'id': 'wr-mec-int-2',
        'program': 'mecanica',
        'level': 'intermediate',
        'title': 'Reporte Práctico de Falla de Vehículo (Guided Writing)',
        'grammar_focus': 'Diagnóstico técnico en contexto + Voz pasiva + Recomendación con should/must',
        'scenario': (
            'Un cliente ingresa un vehículo al taller con sobrecalentamiento y ruido metálico al frenar. '
            'Redacta un breve informe de diagnóstico en inglés explicando qué componentes fueron inspeccionados '
            'y qué acciones correctivas se deben realizar.'
        ),
        'instructions': [
            'Escribe entre 45 y 110 palabras en inglés.',
            'Incluye al menos 1 oración en Voz Pasiva ("were inspected", "was replaced", "is checked").',
            'Usa al menos 1 modal de recomendación/obligación ("should", "must").',
            'Menciona vocabulario de fallas de vehículo (brake pads, coolant, radiator, thermostat, oil, engine).',
        ],
        'min_words': 40,
        'max_words': 150,
        'required_groups': [
            {
                'id': 'passive_voice',
                'label': 'Voz pasiva de inspección/reparación (was/were/is/are + participio)',
                'min_matches': 1,
                'patterns': [
                    r'\b(?:is|are|was|were)\s+(?:carefully\s+)?(?:inspected|checked|replaced|tested|flushed|measured|repaired|cleaned)\b',
                ],
            },
            {
                'id': 'modal_action',
                'label': 'Modal de acción correctiva (must / should)',
                'min_matches': 1,
                'patterns': [r'\bmust\b', r'\bshould\b'],
            },
            {
                'id': 'vehicle_fault_vocab',
                'label': 'Vocabulario de fallas de vehículo (brake, coolant, radiator, engine, thermostat, rotor, oil)',
                'min_matches': 3,
                'patterns': [
                    r'\bbrakes?\b', r'\bpads?\b', r'\bcoolant\b', r'\bradiator\b',
                    r'\bengine\b', r'\bthermostat\b', r'\boverheat\w*\b', r'\boil\b',
                ],
            },
        ],
        'model_answer': (
            "During the workshop inspection, the cooling system and front brake pads were checked carefully. "
            "A small leak was found in the radiator hose, and the brake pads are severely worn. "
            "The technician must replace the brake pads and flush the old coolant immediately. "
            "After reassembly, the engine temperature should be tested to ensure safe driving."
        ),
    },
    {
        'id': 'wr-multi-basic-1',
        'program': 'multimedia',
        'level': 'basic',
        'title': 'Flujo de Trabajo en Edición Multimedia (Guided Writing)',
        'grammar_focus': 'Presente Simple + Adverbios de frecuencia + Vocabulario Multimedia',
        'scenario': (
            'Describe tu rutina de producción digital en un proyecto multimedia SENA (organización de archivos, '
            'edición en línea de tiempo y exportación final).'
        ),
        'instructions': [
            'Escribe entre 35 y 90 palabras en inglés.',
            'Incluye al menos 2 adverbios de frecuencia (always, usually, sometimes, daily).',
            'Usa vocabulario multimedia (timeline, layer, vector, audio, video, render, resolution, subtitle).',
        ],
        'min_words': 30,
        'max_words': 120,
        'required_groups': [
            {
                'id': 'freq_adverbs',
                'label': 'Adverbios de frecuencia (always / usually / sometimes / daily)',
                'min_matches': 2,
                'patterns': [r'\balways\b', r'\busually\b', r'\bsometimes\b', r'\bdaily\b', r'\bregularly\b'],
            },
            {
                'id': 'multi_vocab',
                'label': 'Vocabulario multimedia (timeline, layer, vector, audio, video, render, resolution, subtitle)',
                'min_matches': 3,
                'patterns': [
                    r'\btimeline\b', r'\blayers?\b', r'\bvector\w*\b', r'\baudio\b',
                    r'\bvideo\b', r'\brender\w*\b', r'\bresolution\b', r'\bsubtitles?\b', r'\bkeyframe\w*\b',
                ],
            },
        ],
        'model_answer': (
            "I always organize my video clips and audio tracks before starting a new multimedia project. "
            "I usually edit vector icons on separate layers and place keyframes on the timeline. "
            "Sometimes I add bilingual subtitles to improve accessibility, and I always check the final resolution before rendering."
        ),
    },
]


def _normalize_sentence(text: str) -> str:
    cleaned = re.sub(r'\s+', ' ', (text or '').strip())
    cleaned = re.sub(r'\s+([.,!?;:])', r'\1', cleaned)
    return cleaned.lower()


def get_filtered_practice_bank(
    program: str = '',
    level: str = '',
    module: str = '',
) -> Dict[str, Any]:
    prog = (program or '').strip().lower()
    lvl = (level or '').strip().lower()
    mod = (module or '').strip().lower()

    def _matches(item: Dict[str, Any]) -> bool:
        if prog and prog != 'all' and item['program'] != prog:
            return False
        if lvl and lvl != 'all' and item['level'] != lvl:
            return False
        return True

    grammar = [item for item in GRAMMAR_EXERCISES if _matches(item)] if mod in ('', 'all', 'grammar') else []
    reading = [item for item in READING_PASSAGES if _matches(item)] if mod in ('', 'all', 'reading') else []
    writing = [item for item in WRITING_PROMPTS if _matches(item)] if mod in ('', 'all', 'writing') else []

    return {
        'programs': PROGRAMS,
        'levels': LEVELS,
        'counts': {
            'grammar': len(grammar),
            'reading': len(reading),
            'writing': len(writing),
            'total': len(grammar) + len(reading) + len(writing),
        },
        'grammar': grammar,
        'reading': reading,
        'writing': writing,
    }


def evaluate_grammar_attempt(exercise_id: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    exercise = next((e for e in GRAMMAR_EXERCISES if e['id'] == exercise_id), None)
    if not exercise:
        raise KeyError(f"Ejercicio de gramática '{exercise_id}' no encontrado.")

    subtype = exercise['subtype']

    if subtype == 'sentence_building':
        user_sentence = payload.get('sentence')
        if not user_sentence and isinstance(payload.get('tokens'), list):
            user_sentence = ' '.join(str(t) for t in payload['tokens'])
        is_correct = _normalize_sentence(user_sentence or '') == _normalize_sentence(exercise['correct_sentence'])
        return {
            'exercise_id': exercise_id,
            'subtype': subtype,
            'is_correct': is_correct,
            'score': 100 if is_correct else 0,
            'correct_answer': exercise['correct_sentence'],
            'explanation': exercise['explanation'],
            'feedback': (
                '¡Excelente! La estructura gramatical y el orden técnico de la oración son correctos.'
                if is_correct
                else f"Revisa el orden de la oración. Forma esperada: \"{exercise['correct_sentence']}\""
            ),
        }

    if subtype == 'matching':
        user_matches = payload.get('matches') or {}
        pairs = exercise['pairs']
        results = []
        correct_count = 0
        for p in pairs:
            expected_right = p['right']
            submitted_right = user_matches.get(p['id']) or user_matches.get(p['left']) or ''
            ok = submitted_right.strip() == expected_right.strip()
            if ok:
                correct_count += 1
            results.append({
                'pair_id': p['id'],
                'left': p['left'],
                'expected': expected_right,
                'submitted': submitted_right,
                'is_correct': ok,
            })
        score = round((correct_count / max(1, len(pairs))) * 100)
        return {
            'exercise_id': exercise_id,
            'subtype': subtype,
            'is_correct': correct_count == len(pairs),
            'correct_count': correct_count,
            'total_pairs': len(pairs),
            'score': score,
            'details': results,
            'explanation': exercise['explanation'],
            'feedback': (
                '¡Emparejamiento perfecto! Relacionaste todos los conceptos técnicos correctamente.'
                if correct_count == len(pairs)
                else f'Acertaste {correct_count} de {len(pairs)} parejas. Revisa las definiciones marcadas.'
            ),
        }

    if subtype == 'error_identification':
        selected = str(payload.get('selected_option') or '').strip()
        is_correct = selected.lower() == exercise['correct_option'].lower()
        return {
            'exercise_id': exercise_id,
            'subtype': subtype,
            'is_correct': is_correct,
            'score': 100 if is_correct else 0,
            'error_segment': exercise['error_segment'],
            'correct_option': exercise['correct_option'],
            'corrected_sentence': exercise['corrected_sentence'],
            'explanation': exercise['explanation'],
            'feedback': (
                '¡Correcto! Identificaste y corregiste el error gramatical con precisión.'
                if is_correct
                else f"La corrección adecuada es \"{exercise['correct_option']}\"."
            ),
        }

    raise ValueError(f'Subtipo no soportado: {subtype}')


def evaluate_reading_attempt(passage_id: str, answers: Dict[str, Any]) -> Dict[str, Any]:
    passage = next((p for p in READING_PASSAGES if p['id'] == passage_id), None)
    if not passage:
        raise KeyError(f"Lectura '{passage_id}' no encontrada.")

    questions = passage['questions']
    details = []
    correct_count = 0
    for q in questions:
        raw_ans = answers.get(q['id'])
        try:
            selected_idx = int(raw_ans) if raw_ans is not None else -1
        except (TypeError, ValueError):
            selected_idx = -1
        is_correct = selected_idx == q['correct_index']
        if is_correct:
            correct_count += 1
        details.append({
            'question_id': q['id'],
            'selected_index': selected_idx,
            'correct_index': q['correct_index'],
            'correct_option': q['options'][q['correct_index']],
            'is_correct': is_correct,
            'explanation': q['explanation'],
        })

    score = round((correct_count / max(1, len(questions))) * 100)
    return {
        'passage_id': passage_id,
        'correct_count': correct_count,
        'total_questions': len(questions),
        'score': score,
        'is_passing': score >= 67,
        'details': details,
        'feedback': (
            '¡Excelente comprensión técnica! Respondiste correctamente todas las preguntas.'
            if correct_count == len(questions)
            else f'Obtuviste {correct_count} de {len(questions)} respuestas correctas ({score}%). Revisa las explicaciones.'
        ),
    }


def evaluate_writing_attempt(prompt_id: str, text: str) -> Dict[str, Any]:
    prompt = next((p for p in WRITING_PROMPTS if p['id'] == prompt_id), None)
    if not prompt:
        raise KeyError(f"Consigna de escritura '{prompt_id}' no encontrada.")

    clean_text = (text or '').strip()
    words = re.findall(r"[A-Za-z0-9'’-]+", clean_text)
    word_count = len(words)
    sentences = [s.strip() for s in re.split(r'[.!?]+', clean_text) if s.strip()]
    sentence_count = len(sentences)

    min_words = prompt['min_words']
    max_words = prompt['max_words']
    length_ok = min_words <= word_count <= max_words
    punctuation_ok = sentence_count >= 2 and bool(re.search(r'[.!?]\s*$', clean_text))
    capitalization_ok = bool(clean_text and clean_text[0].isupper())

    checklist: List[Dict[str, Any]] = [
        {
            'id': 'word_count',
            'label': f'Extensión adecuada ({min_words}–{max_words} palabras)',
            'passed': length_ok,
            'detail': f'Escribiste {word_count} palabras.',
        },
        {
            'id': 'structure',
            'label': 'Puntuación y estructura mínima (al menos 2 oraciones completas)',
            'passed': punctuation_ok and capitalization_ok,
            'detail': (
                f'Se detectaron {sentence_count} oraciones bien delimitadas.'
                if punctuation_ok and capitalization_ok
                else 'Inicia con mayúscula, divide tus ideas en al menos 2 oraciones y cierra con punto final.'
            ),
        },
    ]

    lower_text = clean_text.lower()
    for group in prompt['required_groups']:
        matched_terms = []
        for pattern in group['patterns']:
            found = re.findall(pattern, lower_text)
            if found:
                matched_terms.extend(found)
        unique_matches = sorted(set(m.strip() for m in matched_terms if str(m).strip()))
        passed = len(unique_matches) >= group['min_matches']
        checklist.append({
            'id': group['id'],
            'label': group['label'],
            'passed': passed,
            'matched_terms': unique_matches[:8],
            'detail': (
                f"Detectado: {', '.join(unique_matches[:6])}."
                if unique_matches
                else f"Incluye al menos {group['min_matches']} elemento(s) de este criterio."
            ),
        })

    passed_count = sum(1 for item in checklist if item['passed'])
    score = round((passed_count / max(1, len(checklist))) * 100)

    suggestions: List[str] = []
    if word_count < min_words:
        suggestions.append(f'Amplía tu respuesta hasta al menos {min_words} palabras para desarrollar mejor tus ideas técnicas.')
    elif word_count > max_words:
        suggestions.append(f'Sintetiza tu redacción para mantenerla por debajo de {max_words} palabras.')
    if not (punctuation_ok and capitalization_ok):
        suggestions.append('Asegúrate de comenzar con mayúscula, separar las oraciones con punto y terminar con signo de puntuación.')
    for item in checklist[2:]:
        if not item['passed']:
            suggestions.append(f"Refuerza el criterio: {item['label']}.")

    if score >= 85:
        summary_feedback = '¡Excelente redacción técnica! Cumples con la estructura gramatical y el vocabulario del nivel.'
    elif score >= 60:
        summary_feedback = 'Buen avance formativo. Aplica las sugerencias indicadas para perfeccionar tu redacción.'
    else:
        summary_feedback = 'Sigue practicando: revisa el checklist de estructuras clave y apóyate en la respuesta modelo.'

    return {
        'prompt_id': prompt_id,
        'score': score,
        'word_count': word_count,
        'sentence_count': sentence_count,
        'passed_criteria': passed_count,
        'total_criteria': len(checklist),
        'checklist': checklist,
        'suggestions': suggestions,
        'feedback': summary_feedback,
        'model_answer': prompt['model_answer'],
    }
