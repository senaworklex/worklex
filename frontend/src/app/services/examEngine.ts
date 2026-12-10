/**
 * ExamEngine / ProgressionService - Motor adaptativo unificado CEFR (A1 -> B2)
 *
 * Características:
 * 1. Un solo flujo adaptativo continuo: unifica A1, A2, B1 y B2 (tipo Duolingo).
 * 2. Evalúa las 4 competencias: Grammar, Reading, Writing (rúbrica semántica) y Speaking.
 * 3. Progresión basada en precisión, consistencia y dificultad (Fácil 1-3, Medio 4-6, Difícil 7-10).
 * 4. Desbloqueo progresivo: A1 -> A2 -> B1 -> B2.
 * 5. Genera métricas compatibles con TestResult (level_scores, speaking_score, writing_score, CEFR final).
 */

import { questionsA1 } from "../data/questionsA1";
import { questionsA2 } from "../data/questionsA2";
import { questionsB1 } from "../data/questionsB1";
import { questionsB2 } from "../data/questionsB2";

export type CEFRLevel = "A1" | "A2" | "B1" | "B2";
export type Competency = "Listening" | "Speaking" | "Writing" | "Reading" | "Grammar";
export const EXAM_COMPETENCIES: Competency[] = ["Listening", "Speaking", "Writing", "Reading", "Grammar"];
export const SPEAKING_PASS_THRESHOLD = 70;
export type DifficultyTier = "Easy" | "Medium" | "Hard";
export type QuestionType = "multiple" | "writing" | "speaking" | "listening" | "sentence_order";

export interface WritingRubric {
  minWords: number;
  keywords: string[];
  expectedTopics?: string[];
  expectedStructures?: string[];
}

export interface UnifiedQuestion {
  id: number;
  uniqueKey: string;
  level: CEFRLevel;
  competency: Competency;
  type: QuestionType;
  question: string;
  prompt?: string;
  audio?: string;
  options?: string[];
  tokens?: string[];
  explanation?: string;
  passThreshold?: number;
  correctAnswer?: number | string;
  correctAnswerText?: string;
  difficulty: number; // 1 a 10
  difficultyTier: DifficultyTier;
  category: string;
  rubric?: WritingRubric;
  wordId?: string;
  definition?: string;
  image?: string;
  video?: string;
  isDictionaryTerm?: boolean;
}

export interface UserAnswerRecord {
  questionId: number;
  uniqueKey: string;
  question: string;
  level: CEFRLevel;
  competency: Competency;
  difficultyTier: DifficultyTier;
  difficultyNumber: number;
  type: QuestionType;
  userAnswer?: number;
  correctAnswer?: number;
  userAnswerText?: string;
  correctAnswerText?: string;
  isUnanswered?: boolean;
  isCorrect: boolean;
  scoreAwarded: number; // 0 - 100
  writingAnswer?: string;
  audioUrl?: string;
  audioBlob?: Blob;
  rubricFeedback?: string;
  category: string;
  timestamp: number;
  wordId?: string;
  definition?: string;
  image?: string;
  isDictionaryTerm?: boolean;
  options?: string[];
}

export interface LevelStats {
  answered: number;
  correct: number;
  percentage: number;
  passed: boolean;
}

export interface ExamSessionState {
  currentLevel: CEFRLevel;
  unlockedLevels: CEFRLevel[];
  currentQuestion: UnifiedQuestion;
  currentQuestionIndexInLevel: number;
  totalQuestionsAnswered: number;
  streak: number;
  answers: UserAnswerRecord[];
  isCompleted: boolean;
  canAdvanceLevel: boolean;
}

export interface ExamFinalSummary {
  finalScore: number;
  finalLevel: string;
  character: string;
  correctAnswers: number;
  totalQuestions: number;
  speakingScore: number;
  writingScore: number;
  levelScores: Record<CEFRLevel, number>;
  competencyScores: Record<Competency, number>;
  answers: UserAnswerRecord[];
  masteredTerms: string[];
  reinforceTerms: Array<{ wordId: string; level: string; definition: string; audioUrl?: string }>;
  passed: boolean;
  duration: string;
  autoFeedback: string;
}

// Umbrales CEFR europeos para avanzar o certificar
export const LEVEL_PASS_THRESHOLDS: Record<CEFRLevel, number> = {
  A1: 60,
  A2: 60,
  B1: 65,
  B2: 70,
};

// Mapeo de dificultad 1-10 a tier
export function getDifficultyTier(diff: number): DifficultyTier {
  if (diff <= 3) return "Easy";
  if (diff <= 6) return "Medium";
  return "Hard";
}

// Función utilitaria para barajar arrays (Fisher-Yates)
export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildUnifiedQuestionBank(dictionaryQuestions?: any[]): UnifiedQuestion[] {
  const bank: UnifiedQuestion[] = [];

  // 0. Preguntas generadas dinámicamente desde DigitalDictionary con orden aleatorio (restringido a A1-B2)
  if (dictionaryQuestions && Array.isArray(dictionaryQuestions)) {
    const validDict = dictionaryQuestions.filter((dq) => {
      const lvl = String(dq?.level || "").toUpperCase();
      return lvl !== "C1" && lvl !== "C2";
    });
    const shuffledDict = shuffleArray(validDict);
    shuffledDict.forEach((dq, idx) => {
      const diff = dq.difficulty || (dq.level === 'A1' ? 2 : dq.level === 'A2' ? 4 : dq.level === 'B1' ? 6 : 8);

      let comp: Competency = "Reading";
      const cat = (dq.category || "").toLowerCase();
      const rawComp = (dq.competency || dq.competence || "").toLowerCase();
      const qText = (dq.question || "").toLowerCase();

      // Clasificación explícita en las competencias del examen:
      // Listening, Speaking (Pronunciación), Writing, Reading y Grammar (incluye ordenar frases tipo Duolingo)
      if (dq.type === "sentence_order") {
        comp = "Grammar";
      } else if (dq.type === "listening" || rawComp.includes("listen") || cat.includes("listening")) {
        comp = "Listening";
      } else if (dq.type === "speaking" || rawComp.includes("speak") || cat.includes("speaking") || cat.includes("pronunci")) {
        comp = "Speaking";
      } else if (dq.type === "writing" || (rawComp === "writing" && dq.type !== "multiple")) {
        comp = "Writing";
      } else if (
        rawComp === "grammar" ||
        cat.includes("grammar") ||
        cat.includes("gramática") ||
        cat.includes("sintaxis") ||
        cat.includes("morfología") ||
        cat.includes("morfol") ||
        cat.includes("sinónimo") ||
        cat.includes("synonym") ||
        qText.includes("order the sentence") ||
        qText.includes("order the words") ||
        qText.includes("ordena las palabras") ||
        qText.includes("correct grammatical form") ||
        qText.includes("which technical synonym")
      ) {
        comp = "Grammar";
      } else {
        comp = "Reading";
      }

      bank.push({
        id: dq.id || 9000 + idx,
        uniqueKey: dq.uniqueKey || `DICT-${dq.level || 'A1'}-${dq.id || idx}`,
        level: (dq.level || 'A1') as CEFRLevel,
        competency: comp,
        type: (dq.type || 'multiple') as QuestionType,
        question: dq.question,
        prompt: dq.prompt,
        audio: dq.audio,
        options: dq.options,
        tokens: Array.isArray(dq.tokens) ? dq.tokens : undefined,
        explanation: dq.explanation,
        passThreshold: dq.passThreshold ?? (dq.type === "speaking" ? SPEAKING_PASS_THRESHOLD : undefined),
        correctAnswer: dq.correctAnswer,
        correctAnswerText: dq.correctAnswerText || dq.correct_answer,
        difficulty: diff,
        difficultyTier: dq.difficultyTier || getDifficultyTier(diff),
        category: dq.category || `${comp} - Vocabulario Técnico`,
        rubric: dq.rubric,
        wordId: dq.wordId || dq.word,
        definition: dq.definition,
        image: dq.image,
        isDictionaryTerm: dq.isDictionaryTerm !== false,
      });
    });

    if (bank.length > 0) {
      return bank;
    }
  }

  // 1. Preguntas A1 (Fundamentos y Vocabulario Técnico -> Reading) con orden aleatorio
  shuffleArray(questionsA1).forEach((q, idx) => {
    const diff = q.difficulty || 2;
    bank.push({
      id: q.id,
      uniqueKey: `A1-${q.id}-${idx}`,
      level: "A1",
      competency: "Reading",
      type: "multiple",
      question: q.question,
      options: q.options || [],
      correctAnswer: q.correctAnswer ?? 0,
      difficulty: diff,
      difficultyTier: getDifficultyTier(diff),
      category: `${q.category || "ADSO"} Reading - Vocabulario`,
    });
  });

  // 2. Preguntas A2 (Gramática/Sintaxis -> Writing, Vocabulario -> Reading) con orden aleatorio
  shuffleArray(questionsA2).forEach((q, idx) => {
    const diff = (q as any).points ? 4 : 3;
    const cat = q.category || "General";
    let comp: Competency = "Reading";
    if ((q as any).skill === "grammar" || cat.toLowerCase().includes("grammar") || cat.toLowerCase().includes("workflow")) {
      comp = "Writing";
    } else {
      comp = "Reading";
    }

    bank.push({
      id: q.id,
      uniqueKey: `A2-${q.id}-${idx}`,
      level: "A2",
      competency: comp,
      type: "multiple",
      question: q.question,
      options: q.options || [],
      correctAnswer: q.correctAnswer ?? 0,
      difficulty: diff,
      difficultyTier: getDifficultyTier(diff),
      category: `${cat} ${comp === "Writing" ? "Writing - Gramática" : "Reading - Vocabulario"}`,
    });
  });

  // 3. Preguntas B1 con orden aleatorio
  shuffleArray(questionsB1).forEach((q, idx) => {
    const diff = q.difficulty || 5;
    let comp: Competency = "Reading";
    if (q.skill === "grammar" || q.type === "writing" || q.category.toLowerCase().includes("grammar")) {
      comp = "Writing";
    } else if (q.type === "speaking" || q.skill === "speaking") {
      comp = "Speaking";
    } else if (q.type === "listening" || q.skill === "listening") {
      comp = "Listening";
    } else {
      comp = "Reading";
    }

    const rubric: WritingRubric | undefined = q.type === "writing" ? {
      minWords: 25,
      keywords: ["daily", "work", "routine", "usually", "always", "code", "study", "project"],
    } : undefined;

    bank.push({
      id: q.id,
      uniqueKey: `B1-${q.id}-${idx}`,
      level: "B1",
      competency: comp,
      type: q.type as QuestionType,
      question: q.question,
      prompt: q.prompt,
      audio: q.audio,
      options: q.options,
      correctAnswer: q.correctAnswer,
      difficulty: diff,
      difficultyTier: getDifficultyTier(diff),
      category: q.category,
      rubric,
    });
  });

  // Agregar pregunta Speaking B1 dedicada si no existe
  if (!bank.some((q) => q.level === "B1" && q.type === "speaking")) {
    bank.push({
      id: 102,
      uniqueKey: "B1-speaking-102",
      level: "B1",
      competency: "Speaking",
      type: "speaking",
      question: "Explain how you solved a technical problem recently.",
      prompt: "Record a short spoken answer (15-45 seconds) describing a problem and your solution in English.",
      difficulty: 6,
      difficultyTier: "Medium",
      category: "ADSO - Technical Speaking",
    });
  }

  // 4. Preguntas B2 (Avanzado, Arquitectura, Writing Incident Report y Speaking Cybersecurity)
  questionsB2.forEach((q, idx) => {
    const diff = q.difficulty || 8;
    let comp: Competency = "Reading";
    if (q.type === "writing" || q.skill === "grammar" || q.category.toLowerCase().includes("grammar")) {
      comp = "Writing";
    } else if (q.type === "speaking") {
      comp = "Speaking";
    } else if (q.type === "listening") {
      comp = "Listening";
    } else {
      comp = "Reading";
    }

    bank.push({
      id: q.id,
      uniqueKey: `B2-${q.id}-${idx}`,
      level: "B2",
      competency: comp,
      type: q.type as QuestionType,
      question: q.question,
      prompt: q.prompt,
      audio: q.audio,
      options: q.options,
      correctAnswer: q.correctAnswer,
      difficulty: diff,
      difficultyTier: getDifficultyTier(diff),
      category: q.category,
    });
  });

  // Agregar Writing B2 profesional (Incident Report)
  if (!bank.some((q) => q.level === "B2" && q.type === "writing")) {
    bank.push({
      id: 41,
      uniqueKey: "B2-writing-41",
      level: "B2",
      competency: "Writing",
      type: "writing",
      question: "Write an Incident Report for a software defect in production.",
      prompt: "Describe the root cause, immediate impact on users, and the resolution plan (at least 35 words).",
      difficulty: 8,
      difficultyTier: "Hard",
      category: "ADSO - Incident Management",
      rubric: {
        minWords: 35,
        keywords: ["incident", "server", "error", "bug", "impact", "solution", "patch", "users", "database", "fix"],
      },
    });
  }

  // Agregar Speaking B2 profesional (Cybersecurity Recommendation)
  if (!bank.some((q) => q.level === "B2" && q.type === "speaking")) {
    bank.push({
      id: 42,
      uniqueKey: "B2-speaking-42",
      level: "B2",
      competency: "Speaking",
      type: "speaking",
      question: "Present a security recommendation for software deployment.",
      prompt: "Record a spoken recommendation for your team about secure coding and password policy (20-60 seconds).",
      difficulty: 8,
      difficultyTier: "Hard",
      category: "ADSO - Cybersecurity Recommendation",
    });
  }

  return bank.filter((q) => {
    const lvl = String(q.level || "").toUpperCase();
    return lvl !== "C1" && lvl !== "C2";
  });
}

/**
 * Evaluación robusta por rúbrica para respuestas abiertas de Writing:
 * 1. Longitud mínima y contenido real (hasta 30%)
 * 2. Relevancia léxica / palabras clave del enunciado y término objetivo (hasta 40%)
 * 3. Estructura gramatical básica y estructuras esperadas por nivel (hasta 30%)
 */
export function evaluateWritingSubmission(
  answerText: string,
  rubric?: WritingRubric,
  targetWord?: string
): { score: number; isCorrect: boolean; feedback: string } {
  const text = (answerText || "").trim();
  if (!text) {
    return { score: 0, isCorrect: false, feedback: "No se proporcionó respuesta escrita." };
  }

  const lower = text.toLowerCase();
  const cleanedTarget = (targetWord || "").toLowerCase().trim();
  const words = text.split(/\s+/).filter((w) => /[a-zA-Z0-9]/.test(w));
  const wordCount = words.length;
  const uniqueWords = new Set(words.map((w) => w.toLowerCase().replace(/[^a-z0-9]/g, "")).filter(Boolean));
  const minRequired = rubric?.minWords || 10;

  // Coincidencia directa solo si la pregunta no exige redacción guiada (minWords <= 3)
  if (minRequired <= 3 && cleanedTarget && (lower === cleanedTarget || lower === `the ${cleanedTarget}`)) {
    return {
      score: 100,
      isCorrect: true,
      feedback: `¡Excelente! Coincidencia léxica exacta con el término técnico "${targetWord}".`,
    };
  }

  // Detección de spam / texto repetitivo sin sentido
  if (wordCount >= 4 && uniqueWords.size <= 2) {
    return {
      score: 10,
      isCorrect: false,
      feedback: "La respuesta repite las mismas palabras. Redacta una oración completa en inglés relacionada con el enunciado.",
    };
  }

  // 1. Longitud mínima y riqueza léxica (hasta 30%)
  const lengthRatio = Math.min(wordCount / minRequired, 1.0);
  const lengthPoints = Math.round(lengthRatio * 30);

  // 2. Relevancia al enunciado y palabras clave técnicas (hasta 40%)
  const allKeywords = [...(rubric?.keywords || [])];
  if (cleanedTarget && !allKeywords.some((k) => k.toLowerCase() === cleanedTarget)) {
    allKeywords.push(cleanedTarget);
  }
  const matchedKeywords = allKeywords.filter((kw) => lower.includes(kw.toLowerCase()));
  let keywordPoints = 20;
  if (allKeywords.length > 0) {
    const neededMatches = Math.min(3, Math.max(1, Math.ceil(allKeywords.length * 0.25)));
    keywordPoints = Math.round(Math.min(matchedKeywords.length / neededMatches, 1.0) * 40);
  }

  // 3. Estructura gramatical básica + estructuras esperadas por nivel (hasta 30%)
  const hasCapital = /^[A-Z]/.test(text);
  const hasPunctuation = /[.!?]$/.test(text);
  const hasClauseStructure =
    wordCount >= 4 &&
    /\b(is|are|was|were|be|can|must|should|would|will|has|have|do|does|uses?|stores?|checks?|wears?|measures?|tests?|edits?|fixes?|protects?|prevents?|inspects?|tightens?|monitors?|runs?|organizes?|helps?|keeps?|creates?|requires?|[a-z]+ed|[a-z]+ing)\b/i.test(lower);

  let structureBonus = (hasCapital ? 6 : 0) + (hasPunctuation ? 6 : 0) + (hasClauseStructure ? 10 : 0);
  const expected = rubric?.expectedStructures || [];
  let levelGrammarOk = true;
  if (expected.includes("second_conditional")) {
    levelGrammarOk = /\bif\b/.test(lower) && /\bwould\b/.test(lower);
    structureBonus += levelGrammarOk ? 8 : 0;
  } else if (expected.includes("passive_or_connector")) {
    levelGrammarOk =
      /\b(is|are|was|were)\s+\w+ed\b/.test(lower) ||
      /\b(because|before|after|than|better|faster|more|when|while)\b/.test(lower);
    structureBonus += levelGrammarOk ? 8 : 0;
  } else if (expected.includes("modal_or_present")) {
    levelGrammarOk = /\b(must|should|can|always|usually|daily|before|because)\b/.test(lower) || hasClauseStructure;
    structureBonus += levelGrammarOk ? 8 : 0;
  } else {
    structureBonus += hasClauseStructure ? 8 : 0;
  }
  const structurePoints = Math.min(structureBonus, 30);

  const totalScore = Math.min(lengthPoints + keywordPoints + structurePoints, 100);
  const isCorrect = totalScore >= 60;

  const hints: string[] = [];
  if (wordCount < minRequired) hints.push(`amplía a al menos ${minRequired} palabras`);
  if (matchedKeywords.length === 0 && targetWord) hints.push(`incluye vocabulario clave como "${targetWord}"`);
  if (!hasCapital || !hasPunctuation) hints.push("cuida mayúscula inicial y punto final");
  if (!levelGrammarOk) hints.push("incorpora la estructura gramatical sugerida para este nivel");

  const feedback = isCorrect
    ? `Buena producción escrita (${totalScore}%). Palabras: ${wordCount}/${minRequired}. Vocabulario clave detectado: ${matchedKeywords.slice(0, 4).join(", ") || "adecuado"}.`
    : `Puntaje obtenido: ${totalScore}% (${wordCount}/${minRequired} palabras). Recomendación: ${hints.join("; ") || "desarrolla una oración técnica completa en inglés"}.`;

  return { score: totalScore, isCorrect, feedback };
}

/**
 * Evalúa con precisión y tolerancia a formato si la opción seleccionada es la correcta:
 * - Soporta índices numéricos o representados como string ("0", "1").
 * - Soporta comparación de texto de la opción con normalización de mayúsculas,
 *   espacios en blanco múltiples y signos de puntuación terminales.
 * - Soporta ordenamiento de oraciones (Sentence Ordering).
 * - Soporta cotejo contra correctAnswer, correctAnswerText y wordId.
 */
export function isOptionAnswerCorrect(
  optionIndex: number,
  question: UnifiedQuestion
): boolean {
  const opts = question.options || [];
  if (optionIndex < 0 || optionIndex >= opts.length) {
    return false;
  }

  // 1. Comparación por índice numérico o string numérico ("0", "1")
  if (typeof question.correctAnswer === "number" && optionIndex === question.correctAnswer) {
    return true;
  }
  if (
    typeof question.correctAnswer === "string" &&
    !isNaN(Number(question.correctAnswer)) &&
    optionIndex === Number(question.correctAnswer)
  ) {
    return true;
  }

  // 2. Normalización de cadenas para comparación flexible (espacios, mayúsculas, puntuación)
  const norm = (s: any): string =>
    String(s ?? "")
      .trim()
      .toLowerCase()
      .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?"']/g, "")
      .replace(/\s+/g, " ");

  const selectedText = norm(opts[optionIndex]);

  // Si correctAnswer es el texto de la opción (ej. en Sentence Ordering)
  if (typeof question.correctAnswer === "string") {
    const expected = norm(question.correctAnswer);
    if (selectedText === expected && selectedText.length > 0) {
      return true;
    }
  }

  // Si existe correctAnswerText
  if (question.correctAnswerText) {
    const expected = norm(question.correctAnswerText);
    if (selectedText === expected && selectedText.length > 0) {
      return true;
    }
  }

  // Si coincide con wordId
  if (question.wordId) {
    const expected = norm(question.wordId);
    if (selectedText === expected && selectedText.length > 0) {
      return true;
    }
  }

  return false;
}

/**
 * Motor de Examen Adaptativo Unificado WorkLex
 */
export class ExamEngine {
  private allQuestions: UnifiedQuestion[];
  private answers: UserAnswerRecord[] = [];
  private currentLevel: CEFRLevel = "A1";
  private unlockedLevels: CEFRLevel[] = ["A1"];
  private currentQuestionIndex = 0;
  private currentLevelQuestionList: UnifiedQuestion[] = [];
  private streak = 0;
  private isFinished = false;
  private isInitialized = false;

  private readonly QUESTIONS_PER_LEVEL = 6; // Cantidad adaptativa óptima por nivel

  constructor(customBank?: UnifiedQuestion[]) {
    this.allQuestions = customBank || buildUnifiedQuestionBank();
    this.prepareLevelQuestions("A1");
  }

  /**
   * Inicializa o fija el banco adaptativo de manera inmutable para la sesión actual
   */
  public initialize(dictQuestions?: any[]) {
    if (this.isInitialized) return;
    this.allQuestions = buildUnifiedQuestionBank(dictQuestions);
    this.prepareLevelQuestions("A1");
    this.isInitialized = true;
  }

  /**
   * Carga o actualiza preguntas dinámicas desde el backend de DigitalDictionary
   */
  public loadDictionaryQuestions(dictQuestions: any[]) {
    if (!dictQuestions || !Array.isArray(dictQuestions) || dictQuestions.length === 0) return;
    if (this.isInitialized) return;
    this.allQuestions = buildUnifiedQuestionBank(dictQuestions);
    this.prepareLevelQuestions(this.currentLevel);
    this.isInitialized = true;
  }

  private prepareLevelQuestions(level: CEFRLevel) {
    this.currentLevel = level;
    if (!this.unlockedLevels.includes(level)) {
      this.unlockedLevels.push(level);
    }

    const usedKeys = new Set(this.answers.map((a) => a.uniqueKey));
    const levelPool = shuffleArray(this.allQuestions.filter((q) => q.level === level && !usedKeys.has(q.uniqueKey)));
    const fallbackAllPool = shuffleArray(this.allQuestions.filter((q) => !usedKeys.has(q.uniqueKey)));
    const selected: UnifiedQuestion[] = [];

    // Garantizar al menos 1 pregunta de CADA habilidad en el nivel:
    // Listening, Speaking (Pronunciación), Writing, Reading y Grammar (priorizando dinámica estilo Duolingo: sentence_order)
    for (const skill of EXAM_COMPETENCIES) {
      if (skill === "Grammar") {
        const orderFromLevel = levelPool.find(
          (q) => q.type === "sentence_order" && !selected.some((s) => s.uniqueKey === q.uniqueKey)
        );
        if (orderFromLevel) {
          selected.push(orderFromLevel);
          continue;
        }
        const orderFromAny = fallbackAllPool.find(
          (q) => q.type === "sentence_order" && !selected.some((s) => s.uniqueKey === q.uniqueKey)
        );
        if (orderFromAny) {
          selected.push({ ...orderFromAny, level, uniqueKey: `${orderFromAny.uniqueKey}-${level}` });
          continue;
        }
      }

      const fromLevel = levelPool.find(
        (q) => q.competency === skill && !selected.some((s) => s.uniqueKey === q.uniqueKey)
      );
      if (fromLevel) {
        selected.push(fromLevel);
        continue;
      }
      const fromAny = fallbackAllPool.find(
        (q) => q.competency === skill && !selected.some((s) => s.uniqueKey === q.uniqueKey)
      );
      if (fromAny) {
        selected.push({ ...fromAny, level, uniqueKey: `${fromAny.uniqueKey}-${level}` });
      }
    }

    // Completar hasta QUESTIONS_PER_LEVEL (6 preguntas) priorizando Reading / Grammar / Listening del nivel
    const extras = shuffleArray([...levelPool, ...fallbackAllPool]).filter(
      (q) => q.competency !== "Speaking"
    );
    for (const q of extras) {
      if (selected.length >= this.QUESTIONS_PER_LEVEL) break;
      if (!selected.some((s) => s.uniqueKey === q.uniqueKey)) {
        selected.push(q.level === level ? q : { ...q, level, uniqueKey: `${q.uniqueKey}-${level}` });
      }
    }

    this.currentLevelQuestionList = shuffleArray(selected);
    this.currentQuestionIndex = 0;
  }

  public getCurrentQuestion(): UnifiedQuestion | null {
    if (this.isFinished) return null;
    return this.currentLevelQuestionList[this.currentQuestionIndex] || null;
  }

  public getSessionState(): ExamSessionState {
    const q = this.getCurrentQuestion();
    return {
      currentLevel: this.currentLevel,
      unlockedLevels: [...this.unlockedLevels],
      currentQuestion: q || this.currentLevelQuestionList[0],
      currentQuestionIndexInLevel: this.currentQuestionIndex,
      totalQuestionsAnswered: this.answers.length,
      streak: this.streak,
      answers: [...this.answers],
      isCompleted: this.isFinished,
      canAdvanceLevel: this.checkCanAdvanceCurrentLevel(),
    };
  }

  /**
   * Registra una respuesta de opción múltiple o listening
   */
  public submitMultipleChoiceAnswer(optionIndex: number): UserAnswerRecord {
    const q = this.getCurrentQuestion();
    if (!q) throw new Error("No hay pregunta activa.");

    const opts = q.options || [];
    const isAnswered = optionIndex >= 0 && optionIndex < opts.length;
    const isCorrect = isAnswered && isOptionAnswerCorrect(optionIndex, q);
    if (isCorrect) {
      this.streak += 1;
    } else {
      this.streak = 0;
    }

    const userAnsText = isAnswered ? opts[optionIndex] : "INCORRECTO / SIN RESPONDER";
    const correctAnsText = (q.correctAnswer !== undefined && typeof q.correctAnswer === "number" && q.correctAnswer >= 0 && q.correctAnswer < opts.length)
      ? opts[q.correctAnswer]
      : (q.correctAnswerText || q.wordId || (typeof q.correctAnswer === "string" ? q.correctAnswer : "Respuesta correcta"));

    const record: UserAnswerRecord = {
      questionId: q.id,
      uniqueKey: q.uniqueKey,
      question: q.question,
      level: q.level,
      competency: q.competency,
      difficultyTier: q.difficultyTier,
      difficultyNumber: q.difficulty,
      type: q.type,
      userAnswer: optionIndex,
      correctAnswer: q.correctAnswer,
      userAnswerText: userAnsText,
      correctAnswerText: correctAnsText,
      isUnanswered: !isAnswered,
      isCorrect,
      scoreAwarded: isCorrect ? 100 : 0,
      category: q.category,
      timestamp: Date.now(),
      wordId: q.wordId,
      definition: q.definition,
      image: q.image,
      isDictionaryTerm: q.isDictionaryTerm,
      options: q.options,
    };

    this.answers.push(record);
    return record;
  }

  /**
   * Registra una respuesta de dinámica estilo Duolingo (formar la frase correcta ordenando bloques)
   */
  public submitSentenceOrderAnswer(selectedTokens: string[]): UserAnswerRecord {
    const q = this.getCurrentQuestion();
    if (!q) throw new Error("No hay pregunta activa.");

    const norm = (s: string) =>
      s
        .toLowerCase()
        .replace(/[.,!?;:]+/g, "")
        .replace(/\s+/g, " ")
        .trim();

    const assembled = selectedTokens.join(" ").trim();
    const expected = (q.correctAnswerText || (typeof q.correctAnswer === "string" ? q.correctAnswer : "") || "").trim();
    const isCorrect = Boolean(assembled && expected && norm(assembled) === norm(expected));

    if (isCorrect) {
      this.streak += 1;
    } else {
      this.streak = 0;
    }

    const feedback = isCorrect
      ? `¡Frase correcta! ${q.explanation || ""}`.trim()
      : `La frase correcta es: "${expected}". ${q.explanation || ""}`.trim();

    const record: UserAnswerRecord = {
      questionId: q.id,
      uniqueKey: q.uniqueKey,
      question: q.question,
      level: q.level,
      competency: "Grammar",
      difficultyTier: q.difficultyTier,
      difficultyNumber: q.difficulty,
      type: "sentence_order",
      userAnswerText: assembled || "INCORRECTO / SIN RESPONDER",
      correctAnswerText: expected || "Oración correcta",
      isUnanswered: !assembled,
      isCorrect,
      scoreAwarded: isCorrect ? 100 : 0,
      rubricFeedback: feedback,
      category: q.category,
      timestamp: Date.now(),
      wordId: q.wordId,
      definition: q.definition,
      image: q.image,
      isDictionaryTerm: q.isDictionaryTerm,
    };

    this.answers.push(record);
    return record;
  }

  /**
   * Registra una respuesta de escritura con rúbrica
   */
  public submitWritingAnswer(text: string): UserAnswerRecord {
    const q = this.getCurrentQuestion();
    if (!q) throw new Error("No hay pregunta activa.");

    const evalResult = evaluateWritingSubmission(text, q.rubric, q.wordId);
    if (evalResult.isCorrect) {
      this.streak += 1;
    } else {
      this.streak = 0;
    }

    const userText = text && text.trim() ? text.trim() : "INCORRECTO / SIN RESPONDER";
    const record: UserAnswerRecord = {
      questionId: q.id,
      uniqueKey: q.uniqueKey,
      question: q.question,
      level: q.level,
      competency: "Writing",
      difficultyTier: q.difficultyTier,
      difficultyNumber: q.difficulty,
      type: "writing",
      isCorrect: evalResult.isCorrect,
      scoreAwarded: evalResult.score,
      writingAnswer: text,
      userAnswerText: userText,
      correctAnswerText: q.prompt || q.wordId || "Rúbrica de redacción técnica",
      isUnanswered: !text || !text.trim(),
      rubricFeedback: evalResult.feedback,
      category: q.category,
      timestamp: Date.now(),
      wordId: q.wordId,
      definition: q.definition,
      image: q.image,
      isDictionaryTerm: q.isDictionaryTerm,
    };

    this.answers.push(record);
    return record;
  }

  /**
   * Registra una respuesta de speaking con audio URL / Blob y evaluación pedagógica
   */
  public submitSpeakingAnswer(
    audioUrl: string,
    audioBlob?: Blob,
    evaluation?: { score?: number; isCorrect?: boolean; feedback?: string; transcription?: string }
  ): UserAnswerRecord {
    const q = this.getCurrentQuestion();
    if (!q) throw new Error("No hay pregunta activa.");

    const score = evaluation?.score !== undefined ? evaluation.score : 100;
    const isCorrect = evaluation?.isCorrect !== undefined ? evaluation.isCorrect : score >= 70;

    if (isCorrect) {
      this.streak += 1;
    } else {
      this.streak = 0;
    }

    const userText = evaluation?.transcription || (audioUrl ? "Audio grabado por el aprendiz" : "INCORRECTO / SIN RESPONDER");
    const record: UserAnswerRecord = {
      questionId: q.id,
      uniqueKey: q.uniqueKey,
      question: q.question,
      level: q.level,
      competency: "Speaking",
      difficultyTier: q.difficultyTier,
      difficultyNumber: q.difficulty,
      type: "speaking",
      isCorrect,
      scoreAwarded: score,
      audioUrl,
      audioBlob,
      userAnswerText: userText,
      correctAnswerText: q.wordId || q.question || "Término en inglés",
      isUnanswered: !audioUrl && !evaluation?.transcription,
      rubricFeedback: evaluation?.feedback || (isCorrect ? "Pronunciación correcta superó el umbral requerido." : "Pronunciación requiere mayor claridad."),
      category: q.category,
      timestamp: Date.now(),
      wordId: q.wordId,
      definition: q.definition,
      image: q.image,
      isDictionaryTerm: q.isDictionaryTerm,
    };

    this.answers.push(record);
    return record;
  }

  /**
   * Calcula estadísticas del nivel actual
   */
  public getCurrentLevelStats(): LevelStats {
    const levelAnswers = this.answers.filter((a) => a.level === this.currentLevel);
    const answered = levelAnswers.length;
    const correct = levelAnswers.filter((a) => a.isCorrect).length;

    // Ponderación por las 4 competencias activas del examen (Listening, Writing, Reading, Grammar)
    const levelComps = EXAM_COMPETENCIES.filter(
      (c) => levelAnswers.some((a) => a.competency === c)
    );

    let percentage = 0;
    if (levelComps.length > 0) {
      const compPercentages = levelComps.map((c) => {
        const answersInComp = levelAnswers.filter((a) => a.competency === c);
        const sumScores = answersInComp.reduce((acc, curr) => acc + curr.scoreAwarded, 0);
        return sumScores / answersInComp.length;
      });
      percentage = Math.round(compPercentages.reduce((a, b) => a + b, 0) / levelComps.length);
    } else {
      percentage = answered > 0 ? Math.round((correct / answered) * 100) : 0;
    }

    const threshold = LEVEL_PASS_THRESHOLDS[this.currentLevel] || 60;
    const passed = percentage >= threshold;

    return { answered, correct, percentage, passed };
  }

  private checkCanAdvanceCurrentLevel(): boolean {
    const stats = this.getCurrentLevelStats();
    return stats.answered >= this.currentLevelQuestionList.length && stats.passed;
  }

  /**
   * Avanza a la siguiente pregunta o nivel adaptativamente.
   * Retorna 'next_question' | 'level_up' | 'exam_completed'.
   */
  public nextStep(): "next_question" | "level_up" | "exam_completed" {
    // Si aún hay preguntas dentro del nivel actual
    if (this.currentQuestionIndex + 1 < this.currentLevelQuestionList.length) {
      this.currentQuestionIndex += 1;
      return "next_question";
    }

    // Fin de preguntas del nivel actual -> evaluar si aprueba y avanza de nivel
    const stats = this.getCurrentLevelStats();
    const levelsOrder: CEFRLevel[] = ["A1", "A2", "B1", "B2"];
    const currentIdx = levelsOrder.indexOf(this.currentLevel);

    // Si aprobó y aún hay niveles superiores disponibles
    if (stats.passed && currentIdx < levelsOrder.length - 1) {
      const nextLevel = levelsOrder[currentIdx + 1];
      this.prepareLevelQuestions(nextLevel);
      return "level_up";
    }

    // Si reprobó o terminó B2 -> examen finalizado
    this.isFinished = true;
    return "exam_completed";
  }

  /**
   * Genera el resumen final del examen compatible con TestResult
   */
  public generateFinalSummary(elapsedSeconds = 0, isAbandoned = false): ExamFinalSummary {
    const totalAnswered = this.answers.length;
    const correctCount = this.answers.filter((a) => a.isCorrect).length;
    const plannedLevelQuestions = Math.max(this.currentLevelQuestionList.length, this.QUESTIONS_PER_LEVEL);
    const effectiveTotalQuestions = isAbandoned ? Math.max(plannedLevelQuestions, totalAnswered) : Math.max(totalAnswered, 1);

    // Calcular puntajes desglosados por las 4 competencias del examen: Listening, Writing, Reading y Grammar
    const compScores: Record<Competency, number> = {
      Listening: 0,
      Writing: 0,
      Reading: 0,
      Grammar: 0,
      Speaking: 0,
    };
    ([...EXAM_COMPETENCIES, "Speaking"] as Competency[]).forEach((c) => {
      const cAnswers = this.answers.filter((a) => a.competency === c);
      if (cAnswers.length > 0) {
        const sum = cAnswers.reduce((acc, curr) => acc + curr.scoreAwarded, 0);
        compScores[c] = Math.round(sum / cAnswers.length);
      }
    });

    // Ponderación global equitativa entre las competencias evaluadas (Listening, Writing, Reading, Grammar)
    const activeCompetencies = EXAM_COMPETENCIES.filter(
      (c) => this.answers.some((a) => a.competency === c)
    );

    let overallScore = 0;
    if (activeCompetencies.length > 0) {
      const sumComp = activeCompetencies.reduce((acc, c) => acc + compScores[c], 0);
      overallScore = Math.round(sumComp / activeCompetencies.length);
    } else {
      overallScore = effectiveTotalQuestions > 0 ? Math.round((correctCount / effectiveTotalQuestions) * 100) : 0;
    }

    if (isAbandoned) {
      const completionRatio = Math.min(totalAnswered / Math.max(effectiveTotalQuestions, 1), 1);
      overallScore = Math.round(overallScore * completionRatio);
    }

    // Calcular puntajes por nivel CEFR ponderando las 4 competencias del nivel
    const levelScores: Record<CEFRLevel, number> = { A1: 0, A2: 0, B1: 0, B2: 0 };
    (["A1", "A2", "B1", "B2"] as CEFRLevel[]).forEach((lvl) => {
      const lvlAnswers = this.answers.filter((a) => a.level === lvl);
      if (lvlAnswers.length > 0) {
        const lvlComps = EXAM_COMPETENCIES.filter(
          (c) => lvlAnswers.some((a) => a.competency === c)
        );
        if (lvlComps.length > 0) {
          const compScoresLvl = lvlComps.map((c) => {
            const ansInComp = lvlAnswers.filter((a) => a.competency === c);
            const sumScores = ansInComp.reduce((acc, curr) => acc + curr.scoreAwarded, 0);
            return sumScores / ansInComp.length;
          });
          levelScores[lvl] = Math.round(compScoresLvl.reduce((a, b) => a + b, 0) / lvlComps.length);
        } else {
          const correct = lvlAnswers.filter((a) => a.isCorrect).length;
          const denominator = isAbandoned && lvl === this.currentLevel ? Math.max(lvlAnswers.length, plannedLevelQuestions) : lvlAnswers.length;
          levelScores[lvl] = Math.round((correct / denominator) * 100);
        }
      }
    });

    // Nivel final alcanzado (si aprueba el umbral del nivel, un fallo aislado no lo reprueba)
    let finalLevel: string = "Sin Nivel";
    let passed = false;
    let character = "No Presentado";

    if (isAbandoned) {
      finalLevel = "Incompleto";
      character = "Incompleto";
      passed = false;
    } else if (totalAnswered === 0 || (correctCount === 0 && overallScore === 0)) {
      finalLevel = "Sin Nivel";
      character = "No Presentado";
      passed = false;
    } else if (levelScores.B2 >= LEVEL_PASS_THRESHOLDS.B2) {
      finalLevel = "B2";
      character = "Experto";
      passed = true;
    } else if (levelScores.B1 >= LEVEL_PASS_THRESHOLDS.B1) {
      finalLevel = "B1";
      character = "Avanzado";
      passed = true;
    } else if (levelScores.A2 >= LEVEL_PASS_THRESHOLDS.A2) {
      finalLevel = "A2";
      character = "Intermedio";
      passed = true;
    } else if (overallScore >= (LEVEL_PASS_THRESHOLDS.A1 || 60)) {
      finalLevel = "A1";
      character = "Principiante";
      passed = true;
    } else if (overallScore >= 20 || correctCount > 0) {
      finalLevel = "A1";
      character = "Principiante";
      passed = false;
    } else {
      finalLevel = "Sin Nivel";
      character = "No Presentado";
      passed = false;
    }

    // Duración formateada MM:SS
    const mins = Math.floor(elapsedSeconds / 60);
    const secs = elapsedSeconds % 60;
    const duration = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

    // Speaking y writing scores específicos
    const speakingAnswers = this.answers.filter((a) => a.type === "speaking");
    const speakingScore = speakingAnswers.length > 0 ? compScores.Speaking : 0;

    const writingAnswers = this.answers.filter((a) => a.type === "writing");
    const writingScore = writingAnswers.length > 0 ? compScores.Writing : 0;

    // Términos del Diccionario ADSO dominados y recomendados para reforzar
    const masteredTermsSet = new Set<string>();
    const reinforceTermsMap = new Map<string, { wordId: string; level: string; definition: string; audioUrl?: string }>();

    this.answers.forEach((ans) => {
      const q = this.allQuestions.find((item) => item.uniqueKey === ans.uniqueKey);
      const wId = ans.wordId || q?.wordId;
      if (wId) {
        if (ans.isCorrect) {
          masteredTermsSet.add(wId);
        } else {
          reinforceTermsMap.set(wId, {
            wordId: wId,
            level: ans.level,
            definition: ans.definition || q?.definition || ans.question,
            audioUrl: q?.audio,
          });
        }
      }
    });

    const masteredTerms = Array.from(masteredTermsSet);
    const reinforceTerms = Array.from(reinforceTermsMap.values()).filter((t) => !masteredTermsSet.has(t.wordId));

    // Feedback resumen
    const feedbackLines = [
      `Resultado global: ${overallScore}% en nivel CEFR ${finalLevel} (${character}).`,
      `Desglose por habilidades: Listening ${compScores.Listening}%, Speaking ${compScores.Speaking}%, Writing ${compScores.Writing}%, Reading ${compScores.Reading}%, Grammar ${compScores.Grammar}%.`,
      `Términos técnicos dominados: ${masteredTerms.length}.`,
    ];
    if (reinforceTerms.length > 0) {
      feedbackLines.push(`Términos a reforzar: ${reinforceTerms.map(t => t.wordId).join(", ")}.`);
    }
    if (passed) {
      feedbackLines.push(`¡Felicitaciones! Has demostrado dominio satisfactorio en el nivel ${finalLevel}.`);
    } else {
      feedbackLines.push(`Continúa practicando los conceptos técnicos ADSO y vocabulario en el Espacio de Estudio para consolidar el nivel ${finalLevel}.`);
    }

    return {
      finalScore: overallScore,
      finalLevel,
      character,
      correctAnswers: correctCount,
      totalQuestions: isAbandoned ? effectiveTotalQuestions : totalAnswered,
      speakingScore,
      writingScore,
      levelScores,
      competencyScores: compScores,
      answers: this.answers,
      masteredTerms,
      reinforceTerms,
      passed,
      duration,
      autoFeedback: feedbackLines.join(" "),
    };
  }
}
