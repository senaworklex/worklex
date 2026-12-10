import { getValidAccessToken } from '../utils/sessionManager';

const API_BASE = (() => {
  const configured = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  return configured || '/api';
})();

export type PracticeProgramId = 'adso' | 'mecanica';
export type PracticeLevelId = 'basic' | 'intermediate' | 'advanced';
export type GrammarSubtype = 'sentence_building' | 'matching' | 'error_identification';

export interface PracticeProgramMeta {
  id: PracticeProgramId;
  name: string;
  short_name: string;
  description: string;
}

export interface PracticeLevelMeta {
  id: PracticeLevelId;
  label: string;
  focus: string;
}

export interface MatchingPair {
  id: string;
  left: string;
  right: string;
}

export interface GrammarExercise {
  id: string;
  program: PracticeProgramId;
  level: PracticeLevelId;
  subtype: GrammarSubtype;
  title: string;
  grammar_topic: string;
  instruction: string;
  explanation: string;
  // sentence_building
  tokens?: string[];
  correct_sentence?: string;
  // matching
  pairs?: MatchingPair[];
  // error_identification
  sentence?: string;
  error_segment?: string;
  options?: string[];
  correct_option?: string;
  corrected_sentence?: string;
}

export interface ReadingGlossaryItem {
  term: string;
  meaning: string;
}

export interface ReadingQuestion {
  id: string;
  question: string;
  options: string[];
  correct_index: number;
  explanation: string;
}

export interface ReadingPassage {
  id: string;
  program: PracticeProgramId;
  level: PracticeLevelId;
  title: string;
  scenario_badge: string;
  passage: string;
  glossary: ReadingGlossaryItem[];
  questions: ReadingQuestion[];
}

export interface WritingPrompt {
  id: string;
  program: PracticeProgramId;
  level: PracticeLevelId;
  title: string;
  grammar_focus: string;
  scenario: string;
  instructions: string[];
  min_words: number;
  max_words: number;
  model_answer: string;
}

export interface PracticeBankResponse {
  programs: PracticeProgramMeta[];
  levels: PracticeLevelMeta[];
  counts: {
    grammar: number;
    reading: number;
    writing: number;
    total: number;
  };
  grammar: GrammarExercise[];
  reading: ReadingPassage[];
  writing: WritingPrompt[];
}

export interface GrammarEvalResult {
  exercise_id: string;
  subtype: GrammarSubtype;
  is_correct: boolean;
  score: number;
  feedback: string;
  explanation: string;
  correct_answer?: string;
  correct_count?: number;
  total_pairs?: number;
  details?: Array<{
    pair_id: string;
    left: string;
    expected: string;
    submitted: string;
    is_correct: boolean;
  }>;
  error_segment?: string;
  correct_option?: string;
  corrected_sentence?: string;
}

export interface ReadingEvalResult {
  passage_id: string;
  correct_count: number;
  total_questions: number;
  score: number;
  is_passing: boolean;
  feedback: string;
  details: Array<{
    question_id: string;
    selected_index: number;
    correct_index: number;
    correct_option: string;
    is_correct: boolean;
    explanation: string;
  }>;
}

export interface WritingEvalResult {
  prompt_id: string;
  score: number;
  word_count: number;
  sentence_count: number;
  passed_criteria: number;
  total_criteria: number;
  checklist: Array<{
    id: string;
    label: string;
    passed: boolean;
    detail: string;
    matched_terms?: string[];
  }>;
  suggestions: string[];
  feedback: string;
  model_answer: string;
}

function getHeaders(): HeadersInit {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getValidAccessToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

async function parseJson<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error((data as any)?.error || `Error HTTP ${response.status}`);
  }
  return data as T;
}

export async function fetchPracticeModules(params?: {
  program?: PracticeProgramId | 'all';
  level?: PracticeLevelId | 'all';
  module?: 'grammar' | 'reading' | 'writing' | 'all';
}): Promise<PracticeBankResponse> {
  const qs = new URLSearchParams();
  if (params?.program && params.program !== 'all') qs.set('program', params.program);
  if (params?.level && params.level !== 'all') qs.set('level', params.level);
  if (params?.module && params.module !== 'all') qs.set('module', params.module);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const response = await fetch(`${API_BASE}/practice/modules/${suffix}`, {
    headers: getHeaders(),
  });
  return parseJson<PracticeBankResponse>(response);
}

export async function evaluateGrammarExercise(payload: {
  exercise_id: string;
  sentence?: string;
  tokens?: string[];
  matches?: Record<string, string>;
  selected_option?: string;
}): Promise<GrammarEvalResult> {
  const response = await fetch(`${API_BASE}/practice/evaluate-grammar/`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(payload),
  });
  return parseJson<GrammarEvalResult>(response);
}

export async function evaluateReadingPassage(
  passage_id: string,
  answers: Record<string, number>,
): Promise<ReadingEvalResult> {
  const response = await fetch(`${API_BASE}/practice/evaluate-reading/`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ passage_id, answers }),
  });
  return parseJson<ReadingEvalResult>(response);
}

export async function evaluateWritingPrompt(
  prompt_id: string,
  text: string,
): Promise<WritingEvalResult> {
  const response = await fetch(`${API_BASE}/practice/evaluate-writing/`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ prompt_id, text }),
  });
  return parseJson<WritingEvalResult>(response);
}
