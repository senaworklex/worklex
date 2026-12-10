import { motion, AnimatePresence } from "motion/react";
import { useNavigate, useSearchParams, useLocation } from "react-router-dom";
import { useEffect, useState, useMemo, useRef } from "react";

import {
  Target,
  BarChart3,
  Clock,
  ChevronRight,
  Play,
  History,
  MessageSquare,
  Calendar,
  X,
  BookOpen,
  BookMarked,
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  PenTool,
  Search,
  CheckCircle,
  GraduationCap,
  Sparkles,
  ShieldCheck,
  Eye,
  ArrowRight,
  RotateCcw,
  Code,
  Code2,
  Terminal,
  FileCode,
  Cpu,
  ZoomIn,
  Home,
  Menu,
  SlidersHorizontal,
  FileQuestion,
  Trophy,
  Layers,
  Languages,
  LifeBuoy,
  GitBranch,
  Pause,
  AlertTriangle,
  ExternalLink,
} from "lucide-react";
import {
  IconCode,
  IconDatabase,
  IconTerminal2,
  IconServer,
  IconNetwork,
  IconShieldCheck,
  IconHeadphones,
  IconPencil,
  IconBook2,
  IconSettings,
  IconMovie,
} from "@tabler/icons-react";
import { getLevelFromScore } from "../data/questionsA1";
import { UserAccountMenu } from "../components/UserAccountMenu";
import { useAuth } from "../context/AuthContext";
import * as api from "../services/api";
import { resolveMediaUrl } from "../services/api";
import { ImageLightboxModal, LightboxDocItem } from "../components/ImageLightboxModal";
import { SafeImage } from "../components/SafeImage";
import { DictionaryProgramModal } from "../components/DictionaryProgramModal";
import { HeaderActionTools } from "../components/HeaderActionTools";
import { getTermsForProgram } from "../data/dictionariesByFicha";
import { questions } from "../data";
import { toast } from "../components/Toast";
import { QuestionAuditCard } from "../components/QuestionAuditCard";
import { BrandLogo } from "../components/BrandLogo";
import { RoleSwitcher } from "../components/RoleSwitcher";

const normalizeCompetency = (raw?: string): "Reading" | "Listening" | "Writing" | "Speaking" => {
  if (!raw) return "Reading";
  const lower = raw.trim().toLowerCase();
  if (lower.includes("listen") || lower.includes("escucha") || lower.includes("audio")) return "Listening";
  if (lower.includes("speak") || lower.includes("habla") || lower.includes("pronun") || lower.includes("oral")) return "Speaking";
  if (lower.includes("writ") || lower.includes("escrit") || lower.includes("redac")) return "Writing";
  return "Reading";
};

const getOptionSemanticText = (ans: any, answerValue: any): string => {
  if (answerValue === undefined || answerValue === null || answerValue === "") {
    return "Sin responder";
  }
  if (typeof answerValue === "string" && isNaN(Number(answerValue))) {
    return answerValue;
  }
  const idx = Number(answerValue);
  if (Array.isArray(ans.options) && ans.options[idx]) {
    return ans.options[idx];
  }
  const match = questions.find(
    (q) => q.id === ans.questionId || (q.question && ans.question && q.question.trim().toLowerCase() === ans.question.trim().toLowerCase())
  );
  if (match && Array.isArray(match.options) && match.options[idx]) {
    return match.options[idx];
  }
  if (ans.writingAnswer) {
    return ans.writingAnswer;
  }
  return typeof answerValue === "number" ? `Respuesta #${idx + 1}` : String(answerValue);
};

// ── Validación Estricta de Ficha ADSO (Análisis y Desarrollo de Software) ────
export const isAdsoFicha = (prog?: string | null): boolean => {
  if (!prog) return false;
  const p = prog.toLowerCase().trim();
  return (
    (p.includes("adso") || p.includes("software") || p.includes("2670142")) &&
    !p.includes("datos") &&
    !p.includes("data") &&
    !p.includes("analítica")
  );
};

// ── Banco de Respaldo de 32 Términos Técnicos ADSO (CEFR A1-B2) ─────────────────
const FALLBACK_ADSO_TERMS: api.ApiDocument[] = [
  // A1
  {
    id: "adso-1",
    name: "Variable",
    wordId: "Variable",
    level: "A1",
    competence: "Reading",
    definition: "A named storage location in memory containing data that can be modified during program execution.",
    synonyms: "identifier, container, data holder",
    audio: "variable.mp3",
    image: "variable.png",
    audioUrl: "/api/media/dictionary-audios/variable.mp3",
    imageUrl: "/api/media/dictionary-images/variable.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-2",
    name: "Button",
    wordId: "Button",
    level: "A1",
    competence: "Reading",
    definition: "A graphical user interface element clicked by a user to trigger a specific action or event in the system.",
    synonyms: "UI control, clickable element, trigger",
    audio: "button.mp3",
    image: "button.png",
    audioUrl: "/api/media/dictionary-audios/button.mp3",
    imageUrl: "/api/media/dictionary-images/button.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-3",
    name: "Code",
    wordId: "Code",
    level: "A1",
    competence: "Reading",
    definition: "Instructions written in a structured programming language for a computer to execute.",
    synonyms: "source code, script, program instructions",
    audio: "code.mp3",
    image: "code.png",
    audioUrl: "/api/media/dictionary-audios/code.mp3",
    imageUrl: "/api/media/dictionary-images/code.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-4",
    name: "Input",
    wordId: "Input",
    level: "A1",
    competence: "Speaking",
    definition: "Data or signals provided to a computer program for processing by an external user or device.",
    synonyms: "entry data, user input, parameter",
    audio: "input.mp3",
    image: "input.png",
    audioUrl: "/api/media/dictionary-audios/input.mp3",
    imageUrl: "/api/media/dictionary-images/input.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-5",
    name: "Output",
    wordId: "Output",
    level: "A1",
    competence: "Speaking",
    definition: "Information produced and delivered by a software program after processing input data.",
    synonyms: "result, displayed data, return value",
    audio: "output.mp3",
    image: "output.png",
    audioUrl: "/api/media/dictionary-audios/output.mp3",
    imageUrl: "/api/media/dictionary-images/output.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-6",
    name: "File",
    wordId: "File",
    level: "A1",
    competence: "Reading",
    definition: "A digital resource recorded on a storage device that contains structured text, code, or media data.",
    synonyms: "document, record, digital resource",
    audio: "file.mp3",
    image: "file.png",
    audioUrl: "/api/media/dictionary-audios/file.mp3",
    imageUrl: "/api/media/dictionary-images/file.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-7",
    name: "Integer",
    wordId: "Integer",
    level: "A1",
    competence: "Reading",
    definition: "A primitive numeric data type representing whole numbers without fractional components.",
    synonyms: "whole number, int, digit",
    audio: "integer.mp3",
    image: "integer.png",
    audioUrl: "/api/media/dictionary-audios/integer.mp3",
    imageUrl: "/api/media/dictionary-images/integer.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-8",
    name: "String",
    wordId: "String",
    level: "A1",
    competence: "Reading",
    definition: "An immutable sequence of characters used in programming to represent textual information.",
    synonyms: "text sequence, literal, string literal",
    audio: "string.mp3",
    image: "string.png",
    audioUrl: "/api/media/dictionary-audios/string.mp3",
    imageUrl: "/api/media/dictionary-images/string.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },

  // A2
  {
    id: "adso-9",
    name: "Function",
    wordId: "Function",
    level: "A2",
    competence: "Reading",
    definition: "A reusable block of organized code designed to perform a single specific computation and optionally return a value.",
    synonyms: "method, procedure, routine",
    audio: "function.mp3",
    image: "function.png",
    audioUrl: "/api/media/dictionary-audios/function.mp3",
    imageUrl: "/api/media/dictionary-images/function.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-10",
    name: "Database",
    wordId: "Database",
    level: "A2",
    competence: "Reading",
    definition: "An organized collection of electronic data stored and accessed digitally through a database management system.",
    synonyms: "data store, DB, relational storage",
    audio: "database.mp3",
    image: "database.png",
    audioUrl: "/api/media/dictionary-audios/database.mp3",
    imageUrl: "/api/media/dictionary-images/database.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-11",
    name: "Array",
    wordId: "Array",
    level: "A2",
    competence: "Reading",
    definition: "An ordered data structure that stores a collection of elements accessible by numerical indices.",
    synonyms: "list, vector, ordered collection",
    audio: "array.mp3",
    image: "array.png",
    audioUrl: "/api/media/dictionary-audios/array.mp3",
    imageUrl: "/api/media/dictionary-images/array.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-12",
    name: "Loop",
    wordId: "Loop",
    level: "A2",
    competence: "Speaking",
    definition: "A programming control flow structure that repeats a block of instructions continuously until a termination condition is met.",
    synonyms: "iteration, cycle, repetition",
    audio: "loop.mp3",
    image: "loop.png",
    audioUrl: "/api/media/dictionary-audios/loop.mp3",
    imageUrl: "/api/media/dictionary-images/loop.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-13",
    name: "Frontend",
    wordId: "Frontend",
    level: "A2",
    competence: "Reading",
    definition: "The client-side presentation layer of a software system with which end-users interact directly.",
    synonyms: "client-side, user interface, UI",
    audio: "frontend.mp3",
    image: "frontend.png",
    audioUrl: "/api/media/dictionary-audios/frontend.mp3",
    imageUrl: "/api/media/dictionary-images/frontend.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-14",
    name: "Backend",
    wordId: "Backend",
    level: "A2",
    competence: "Writing",
    definition: "The server-side component of an application responsible for data persistence, authentication, and core business logic.",
    synonyms: "server-side, API layer, core architecture",
    audio: "backend.mp3",
    image: "backend.png",
    audioUrl: "/api/media/dictionary-audios/backend.mp3",
    imageUrl: "/api/media/dictionary-images/backend.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-15",
    name: "Boolean",
    wordId: "Boolean",
    level: "A2",
    competence: "Reading",
    definition: "A logical data type that expresses binary truth values: either true or false.",
    synonyms: "logical flag, binary condition, truth value",
    audio: "boolean.mp3",
    image: "boolean.png",
    audioUrl: "/api/media/dictionary-audios/boolean.mp3",
    imageUrl: "/api/media/dictionary-images/boolean.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-16",
    name: "Condition",
    wordId: "Condition",
    level: "A2",
    competence: "Reading",
    definition: "A logical statement evaluated by an if-statement or switch structure to decide program branching.",
    synonyms: "predicate, logic branch, decision rule",
    audio: "condition.mp3",
    image: "condition.png",
    audioUrl: "/api/media/dictionary-audios/condition.mp3",
    imageUrl: "/api/media/dictionary-images/condition.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },

  // B1
  {
    id: "adso-17",
    name: "Framework",
    wordId: "Framework",
    level: "B1",
    competence: "Reading",
    definition: "A foundational software architecture providing standardized libraries and patterns to accelerate application development.",
    synonyms: "development platform, software scaffold, architecture suite",
    audio: "framework.mp3",
    image: "framework.png",
    audioUrl: "/api/media/dictionary-audios/framework.mp3",
    imageUrl: "/api/media/dictionary-images/framework.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-18",
    name: "Algorithm",
    wordId: "Algorithm",
    level: "B1",
    competence: "Reading",
    definition: "A finite, unambiguous sequence of computational instructions designed to solve a problem or calculate an outcome.",
    synonyms: "procedure, logical sequence, computational recipe",
    audio: "algorithm.mp3",
    image: "algorithm.png",
    audioUrl: "/api/media/dictionary-audios/algorithm.mp3",
    imageUrl: "/api/media/dictionary-images/algorithm.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-19",
    name: "Authentication",
    wordId: "Authentication",
    level: "B1",
    competence: "Writing",
    definition: "The security mechanism that validates the identity of a client or user before granting access to protected resources.",
    synonyms: "identity verification, login validation, credential check",
    audio: "authentication.mp3",
    image: "authentication.png",
    audioUrl: "/api/media/dictionary-audios/authentication.mp3",
    imageUrl: "/api/media/dictionary-images/authentication.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-20",
    name: "Endpoint",
    wordId: "Endpoint",
    level: "B1",
    competence: "Speaking",
    definition: "A dedicated URL address exposed by a web service or API where client HTTP requests are received and handled.",
    synonyms: "API route, service URI, web hook",
    audio: "endpoint.mp3",
    image: "endpoint.png",
    audioUrl: "/api/media/dictionary-audios/endpoint.mp3",
    imageUrl: "/api/media/dictionary-images/endpoint.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-21",
    name: "Refactoring",
    wordId: "Refactoring",
    level: "B1",
    competence: "Writing",
    definition: "The disciplined engineering practice of improving software internal structure and readability without altering external behavior.",
    synonyms: "code modernization, architectural cleanup, optimization",
    audio: "refactoring.mp3",
    image: "refactoring.png",
    audioUrl: "/api/media/dictionary-audios/refactoring.mp3",
    imageUrl: "/api/media/dictionary-images/refactoring.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-22",
    name: "Repository",
    wordId: "Repository",
    level: "B1",
    competence: "Reading",
    definition: "A centralized version-controlled directory where software source files, branches, and historical commits are tracked.",
    synonyms: "codebase store, version control repo, Git archive",
    audio: "repository.mp3",
    image: "repository.png",
    audioUrl: "/api/media/dictionary-audios/repository.mp3",
    imageUrl: "/api/media/dictionary-images/repository.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-23",
    name: "Middleware",
    wordId: "Middleware",
    level: "B1",
    competence: "Reading",
    definition: "A software layer that intercepts incoming HTTP requests to perform authentication, logging, or header processing.",
    synonyms: "interceptor, request filter, pipeline handler",
    audio: "middleware.mp3",
    image: "middleware.png",
    audioUrl: "/api/media/dictionary-audios/middleware.mp3",
    imageUrl: "/api/media/dictionary-images/middleware.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-24",
    name: "Debugging",
    wordId: "Debugging",
    level: "B1",
    competence: "Speaking",
    definition: "The analytical process of finding, diagnosing, and resolving bugs or performance bottlenecks in computer programs.",
    synonyms: "troubleshooting, error isolation, code auditing",
    audio: "debugging.mp3",
    image: "debugging.png",
    audioUrl: "/api/media/dictionary-audios/debugging.mp3",
    imageUrl: "/api/media/dictionary-images/debugging.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },

  // B2
  {
    id: "adso-25",
    name: "Microservices",
    wordId: "Microservices",
    level: "B2",
    competence: "Reading",
    definition: "A distributed architectural style where an enterprise application is partitioned into independently deployable small services.",
    synonyms: "distributed services, decoupled architecture, modular backend",
    audio: "microservices.mp3",
    image: "microservices.png",
    audioUrl: "/api/media/dictionary-audios/microservices.mp3",
    imageUrl: "/api/media/dictionary-images/microservices.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-26",
    name: "Continuous Integration",
    wordId: "Continuous Integration",
    level: "B2",
    competence: "Writing",
    definition: "A modern DevOps engineering practice where team developers regularly merge code commits into a central branch with automated tests.",
    synonyms: "CI/CD pipeline, automated build, trunk integration",
    audio: "continuous_integration.mp3",
    image: "continuous_integration.png",
    audioUrl: "/api/media/dictionary-audios/continuous_integration.mp3",
    imageUrl: "/api/media/dictionary-images/continuous_integration.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-27",
    name: "Scalability",
    wordId: "Scalability",
    level: "B2",
    competence: "Speaking",
    definition: "The architectural capability of a system to sustain increased concurrent workloads by scaling hardware or software nodes.",
    synonyms: "elastic capacity, load tolerance, horizontal scaling",
    audio: "scalability.mp3",
    image: "scalability.png",
    audioUrl: "/api/media/dictionary-audios/scalability.mp3",
    imageUrl: "/api/media/dictionary-images/scalability.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-28",
    name: "Polymorphism",
    wordId: "Polymorphism",
    level: "B2",
    competence: "Reading",
    definition: "An object-oriented principle that allows distinct classes to respond to identical method signatures with specialized implementations.",
    synonyms: "dynamic dispatch, interface contract, method override",
    audio: "polymorphism.mp3",
    image: "polymorphism.png",
    audioUrl: "/api/media/dictionary-audios/polymorphism.mp3",
    imageUrl: "/api/media/dictionary-images/polymorphism.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-29",
    name: "Vulnerability",
    wordId: "Vulnerability",
    level: "B2",
    competence: "Writing",
    definition: "A flaw in software code or configuration that can be leveraged by a malicious actor to breach system confidentiality or integrity.",
    synonyms: "security loophole, exploit surface, attack vector",
    audio: "vulnerability.mp3",
    image: "vulnerability.png",
    audioUrl: "/api/media/dictionary-audios/vulnerability.mp3",
    imageUrl: "/api/media/dictionary-images/vulnerability.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-30",
    name: "Asynchronous",
    wordId: "Asynchronous",
    level: "B2",
    competence: "Speaking",
    definition: "A non-blocking concurrency paradigm allowing long-running operations to execute without freezing the primary program thread.",
    synonyms: "non-blocking execution, event-driven, concurrent worker",
    audio: "asynchronous.mp3",
    image: "asynchronous.png",
    audioUrl: "/api/media/dictionary-audios/asynchronous.mp3",
    imageUrl: "/api/media/dictionary-images/asynchronous.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-31",
    name: "Deployment",
    wordId: "Deployment",
    level: "B2",
    competence: "Writing",
    definition: "The release workflow of packaging, configuring, and publishing tested software artifacts to a target production cloud server.",
    synonyms: "production release, system provisioning, software delivery",
    audio: "deployment.mp3",
    image: "deployment.png",
    audioUrl: "/api/media/dictionary-audios/deployment.mp3",
    imageUrl: "/api/media/dictionary-images/deployment.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
  {
    id: "adso-32",
    name: "Encryption",
    wordId: "Encryption",
    level: "B2",
    competence: "Reading",
    definition: "The cryptographic transformation of plain text into cipher text using mathematical keys to safeguard data at rest and in transit.",
    synonyms: "cryptographic cipher, data protection, secure hashing",
    audio: "encryption.mp3",
    image: "encryption.png",
    audioUrl: "/api/media/dictionary-audios/encryption.mp3",
    imageUrl: "/api/media/dictionary-images/encryption.png",
    subjectName: "ADSO",
    program: "ADSO",
    fileType: "DICT",
    size: "-",
    uploadedBy: "Sistema",
    uploadedAt: null,
    subjectId: "ADSO",
  },
];

// ─── Tarjeta de Vocabulario para Aprendiz (16:9, Audio Resiliente 404, Práctica de Voz, Sin Edición) ───
function StudentVocabCard({
  term,
  index,
  isPlaying,
  isListening,
  feedback,
  isAudioUnavailable,
  onPlayPronunciation,
  onVoicePractice,
  onOpenLightbox,
}: {
  term: api.ApiDocument;
  index: number;
  isPlaying: boolean;
  isListening: boolean;
  feedback?: { success: boolean; heard: string; message: string };
  isAudioUnavailable?: boolean;
  onPlayPronunciation: (term: api.ApiDocument) => void;
  onVoicePractice: (term: api.ApiDocument) => void;
  onOpenLightbox?: (term: api.ApiDocument) => void;
}) {
  const [imgError, setImgError] = useState(false);
  const termKey = term.wordId || term.name;
  const lvl = (term.level || "A1").toUpperCase();
  const competence = term.competence || "Grammar";

  const levelColors: Record<string, string> = {
    A1: "bg-emerald-50 text-emerald-700 border-emerald-200",
    A2: "bg-teal-50 text-teal-700 border-teal-200",
    B1: "bg-blue-50 text-blue-700 border-blue-200",
    B2: "bg-indigo-50 text-indigo-700 border-indigo-200",
  };
  const levelBadge = levelColors[lvl] || "bg-emerald-50 text-emerald-700 border-emerald-200";

  const compColors: Record<string, string> = {
    Speaking: "bg-cyan-50 text-cyan-700 border-cyan-200",
    Writing: "bg-rose-50 text-rose-700 border-rose-200",
    Grammar: "bg-purple-50 text-purple-700 border-purple-200",
    Reading: "bg-amber-50 text-amber-700 border-amber-200",
  };
  const compBadge = compColors[competence] || "bg-purple-50 text-purple-700 border-purple-200";

  const getTablerFallbackIcon = (t: api.ApiDocument) => {
    const prog = (t.program || t.subjectName || "").toLowerCase();
    const word = (t.wordId || t.name || "").toLowerCase();
    const comp = (t.competence || (t as any).skill || (t as any).category || "").toLowerCase();

    // 1. Especialidad: Mecánica Industrial
    if (
      prog.includes("mecanica") ||
      prog.includes("mecánica") ||
      prog.includes("3520681") ||
      word.includes("torque") ||
      word.includes("gearbox") ||
      word.includes("lathe") ||
      word.includes("caliper") ||
      word.includes("bearing") ||
      word.includes("piston") ||
      word.includes("valve")
    ) {
      return { Icon: IconSettings, color: "text-amber-600" };
    }

    // 2. Especialidad: Producción Multimedia
    if (
      prog.includes("multimedia") ||
      prog.includes("2554901") ||
      prog.includes("diseño") ||
      word.includes("storyboard") ||
      word.includes("keyframe") ||
      word.includes("rendering") ||
      word.includes("vector") ||
      word.includes("raster") ||
      word.includes("typography") ||
      word.includes("aspect") ||
      word.includes("timeline")
    ) {
      return { Icon: IconMovie, color: "text-purple-600" };
    }

    // 3. Especialidad: ADSO (Bases de datos, Terminal, Servidor, Código)
    if (word.includes("database") || word.includes("sql") || word.includes("data") || comp.includes("data")) {
      return { Icon: IconDatabase, color: "text-blue-600" };
    }
    if (word.includes("terminal") || word.includes("cli") || word.includes("command") || word.includes("shell") || word.includes("bash")) {
      return { Icon: IconTerminal2, color: "text-slate-700 dark:text-slate-300" };
    }
    if (word.includes("server") || word.includes("backend") || word.includes("api") || word.includes("endpoint") || word.includes("microservice")) {
      return { Icon: IconServer, color: "text-indigo-600" };
    }
    if (word.includes("network") || word.includes("cloud") || word.includes("deploy") || word.includes("docker")) {
      return { Icon: IconNetwork, color: "text-cyan-600" };
    }
    if (word.includes("security") || word.includes("encrypt") || word.includes("auth") || word.includes("vulnerab")) {
      return { Icon: IconShieldCheck, color: "text-rose-600" };
    }
    if (comp.includes("speaking") || word.includes("listen") || word.includes("speak") || word.includes("audio")) {
      return { Icon: IconHeadphones, color: "text-cyan-600" };
    }
    if (comp.includes("writing") || word.includes("write") || word.includes("text")) {
      return { Icon: IconPencil, color: "text-rose-600" };
    }
    if (comp.includes("reading") || comp.includes("grammar") || word.includes("read") || word.includes("book")) {
      return { Icon: IconBook2, color: "text-amber-600" };
    }
    return { Icon: IconCode, color: "text-emerald-600" };
  };
  const { Icon: FallbackIcon, color: iconColor } = getTablerFallbackIcon(term);

  const rawImageSrc = term.imageUrl || term.image;
  const imageKey = term.image || (term.imageUrl ? term.imageUrl.replace(/^\/api\/media\/dictionary-images\//, "") : `${termKey.toLowerCase().replace(/\s+/g, "_")}.png`);
  const imageSrc = rawImageSrc
    ? api.resolveOptimizedImageUrl(rawImageSrc, 480)
    : api.resolveOptimizedImageUrl(imageKey, 480);

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.04, 0.4) }}
      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-md hover:border-emerald-500/40 transition-all flex flex-col justify-between overflow-hidden"
    >
      <div>
        {/* 1. Imagen Técnica con Fallback Visual Elegante Estilo MatDash (404) */}
        <div className="p-3 pb-0">
          {!imgError && imageSrc ? (
            <div className="relative w-full h-36 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100/80 dark:border-slate-800 flex items-center justify-center overflow-hidden group/img">
              <img
                src={imageSrc}
                alt={termKey}
                loading="lazy"
                decoding="async"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = "none";
                  setImgError(true);
                }}
                onClick={() => onOpenLightbox && onOpenLightbox(term)}
                className="w-full h-full object-contain p-2 transition-transform duration-300 group-hover/img:scale-105 cursor-pointer"
              />
              {onOpenLightbox && (
                <div
                  onClick={() => onOpenLightbox(term)}
                  className="absolute inset-0 bg-black/20 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center cursor-pointer pointer-events-none"
                  title="Clic para ampliar imagen"
                >
                  <div className="w-8 h-8 rounded-full bg-white/95 text-slate-800 flex items-center justify-center shadow-md">
                    <ZoomIn className="w-4 h-4 text-emerald-700" strokeWidth={1.8} />
                  </div>
                </div>
              )}
              {/* Badges sobre la imagen cuando cargó correctamente */}
              <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 z-10 pointer-events-none">
                <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border shadow-2xs ${levelBadge}`}>
                  {lvl}
                </span>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border shadow-2xs inline-flex items-center gap-1 ${compBadge}`}>
                  {competence === "Speaking" && <Mic className="w-3 h-3 shrink-0" />}
                  {competence === "Writing" && <PenTool className="w-3 h-3 shrink-0" />}
                  {competence === "Grammar" && <Languages className="w-3 h-3 shrink-0" />}
                  {competence === "Reading" && <BookOpen className="w-3 h-3 shrink-0" />}
                  <span>{competence}</span>
                </span>
              </div>
            </div>
          ) : (
            <div className="w-full h-36 rounded-2xl bg-slate-50 border border-slate-100/80 dark:bg-slate-800/50 dark:border-slate-800 flex flex-col items-center justify-center gap-2 group-hover:bg-slate-100/60 dark:group-hover:bg-slate-800/80 transition-colors">
              <FallbackIcon size={36} className={iconColor} stroke={1.75} />
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-300 shadow-xs">
                  {lvl}
                </span>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border shadow-2xs inline-flex items-center gap-1 ${compBadge}`}>
                  {competence === "Speaking" && <Mic className="w-3 h-3 shrink-0" />}
                  {competence === "Writing" && <PenTool className="w-3 h-3 shrink-0" />}
                  {competence === "Grammar" && <Languages className="w-3 h-3 shrink-0" />}
                  {competence === "Reading" && <BookOpen className="w-3 h-3 shrink-0" />}
                  <span>{competence}</span>
                </span>
              </div>
            </div>
          )}
        </div>

        {/* 2. Fila de Título y Botón de Altavoz en 1 Clic con Tolerancia 404 */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">{termKey}</h4>
            <button
              type="button"
              onClick={() => onPlayPronunciation(term)}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                isPlaying
                  ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/30 ring-4 ring-emerald-100"
                  : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
              }`}
              title={isPlaying ? `Pausar pronunciación de ${termKey}` : `Escuchar pronunciación de ${termKey}`}
            >
              {isPlaying ? (
                <Pause className="w-4 h-4" strokeWidth={1.8} />
              ) : (
                <Volume2 className="w-4 h-4" strokeWidth={1.8} />
              )}
            </button>
          </div>

          <p className="text-xs text-foreground/90 leading-relaxed min-h-[2.8rem]">
            {term.definition || `Concepto técnico clave para ${term.program || term.subjectName || "formación SENA"}.`}
          </p>

          {term.synonyms && (
            <div className="pt-2 border-t border-border/60">
              <p className="text-[11px] text-muted-foreground">
                <span className="font-semibold text-foreground/80">Sinónimos: </span>
                {term.synonyms}
              </p>
            </div>
          )}

          {/* Video Embebido por URL (YouTube/Vimeo o Video Técnico) */}
          {Boolean(term.videoUrl) && (
            <div className="pt-2 border-t border-border/60">
              {api.getEmbedVideoUrl(term.videoUrl) ? (
                <div className="relative aspect-video w-full rounded-xl overflow-hidden border border-border bg-black shadow-xs">
                  <iframe
                    src={api.getEmbedVideoUrl(term.videoUrl)!}
                    title={`Video demostrativo de ${termKey}`}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              ) : (
                <a
                  href={api.resolveMediaUrl(term.videoUrl!)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-sena-blue hover:underline py-1"
                >
                  <Play className="w-3.5 h-3.5" />
                  Ver video técnico complementario
                </a>
              )}
            </div>
          )}

          {/* Feedback de voz si está activo */}
          {feedback && (
            <div
              className={`mt-2 p-2.5 rounded-xl text-xs border ${
                feedback.success
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : "bg-amber-50 text-amber-800 border-amber-200"
              }`}
            >
              <div className="flex items-center gap-1.5">
                {feedback.success ? (
                  <CheckCircle className="w-3.5 h-3.5 flex-shrink-0 text-emerald-600" strokeWidth={1.8} />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 text-amber-600" strokeWidth={1.8} />
                )}
                <p className="text-[11px] leading-tight">{feedback.message}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Práctica de Pronunciación por Voz (Modo Estudio Aprendiz) */}
      <div className="px-4 pb-3 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
        <span>Programa: <strong className="text-slate-700 dark:text-slate-300">{term.program || activeProgram || 'Formación Técnica'}</strong></span>
        <button
          type="button"
          onClick={() => onVoicePractice(term)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shadow-xs cursor-pointer ${
            isPlaying
              ? "bg-amber-600 text-white animate-pulse"
              : isListening
              ? "bg-destructive text-white animate-pulse"
              : "bg-emerald-600 text-white hover:bg-emerald-700"
          }`}
          title={isPlaying ? `Pausar audio de ${termKey}` : `Practicar pronunciación de ${termKey}`}
        >
          {isPlaying ? (
            <>
              <Pause className="w-3.5 h-3.5" strokeWidth={1.8} />
              <span>Pausar Voz</span>
            </>
          ) : isListening ? (
            <>
              <MicOff className="w-3.5 h-3.5" strokeWidth={1.8} />
              <span>Escuchando...</span>
            </>
          ) : (
            <>
              <Mic className="w-3.5 h-3.5" strokeWidth={1.8} />
              <span>Practicar Voz</span>
            </>
          )}
        </button>
      </div>
    </motion.div>
  );
}

export function formatProgramFichaHeader(raw?: string | null): string {
  if (!raw) return "Sin Ficha / Programa Asignado";
  const str = raw.trim();
  if (str.toLowerCase().startsWith("programa:") && str.toLowerCase().includes("ficha:")) {
    return str;
  }
  // Check pattern "Programa Name - Ficha 123456" or "Programa Name - 123456"
  const match = str.match(/^(.*?)\s*[-–—]\s*(?:ficha\s*:?\s*)?(\d+.*)$/i);
  if (match) {
    const prog = match[1].replace(/^programa\s*:?\s*/i, "").trim();
    const ficha = match[2].trim();
    return `Programa: ${prog} - Ficha: ${ficha}`;
  }
  // Check pattern "ADSO (2670142)"
  const matchParen = str.match(/^(.*?)\s*\((?:ficha\s*:?\s*)?(\d+.*)\)$/i);
  if (matchParen) {
    const prog = matchParen[1].replace(/^programa\s*:?\s*/i, "").trim();
    const ficha = matchParen[2].trim();
    return `Programa: ${prog} - Ficha: ${ficha}`;
  }
  return `Programa: ${str}`;
}

export function DashboardPage({ defaultTab }: { defaultTab?: "overview" | "study" } = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, updateUser, logout } = useAuth();
  const userName = user?.name || sessionStorage.getItem("userName") || "Usuario";

  // Tab de navegación principal: 'overview' (Evaluación y Progreso) vs 'study' (Espacio de Estudio)
  const isDictionaryPath = location.pathname.startsWith("/dictionary") || location.pathname.startsWith("/diccionario");
  const queryTab = searchParams.get("tab");
  const [activeMainTab, setActiveMainTab] = useState<"overview" | "study">(
    defaultTab === "study" || queryTab === "study" || isDictionaryPath ? "study" : "overview"
  );

  // Sub-vista de overview: 'main' (Progreso, Quiz CTA, Diccionario) vs 'stats' (Métricas e Historial)
  const [overviewSubTab, setOverviewSubTab] = useState<"main" | "stats">("main");
  const [showStatsDrawer, setShowStatsDrawer] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);


  // Soporte Multiprograma SENA y Contextos
  const [activeProgramKey, setActiveProgramKey] = useState(0);

  useEffect(() => {
    const handleProgChanged = () => {
      setActiveProgramKey((k) => k + 1);
    };
    window.addEventListener("programChanged", handleProgChanged);
    window.addEventListener("storage", handleProgChanged);
    return () => {
      window.removeEventListener("programChanged", handleProgChanged);
      window.removeEventListener("storage", handleProgChanged);
    };
  }, []);

  const availableContexts = user?.available_contexts || (user as any)?.availableContexts || [];

  const enrolledPrograms = useMemo(() => {
    let list: string[] = user?.enrolledPrograms || [];
    if (!list || list.length === 0) {
      if (availableContexts.length > 0) {
        list = availableContexts.map((c: any) => c.program_name || c.ficha_code).filter(Boolean);
      } else {
        try {
          const stored = sessionStorage.getItem("userEnrolledPrograms");
          if (stored) {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed)) list = parsed;
          }
        } catch {}
      }
    }
    if (list.length > 0) {
      return Array.from(new Set(list.filter(Boolean)));
    }
    const prog = user?.program || sessionStorage.getItem("userProgram");
    return prog ? [prog] : [];
  }, [user, availableContexts, activeProgramKey]);

  // Si active_context guardado en sessionStorage ya no existe en el perfil, seleccionar primer válido
  const activeProgram = useMemo(() => {
    const saved = sessionStorage.getItem("userProgram") || sessionStorage.getItem("activeProgram");
    if (availableContexts.length > 0) {
      const match = availableContexts.find((c: any) => c.program_name === saved || c.ficha_code === saved);
      if (match) return match.program_name || match.ficha_code;
      return availableContexts[0].program_name || availableContexts[0].ficha_code;
    }
    if (saved && enrolledPrograms.includes(saved)) {
      return saved;
    }
    return user?.ficha?.programa || user?.program || enrolledPrograms[0] || "";
  }, [user, availableContexts, enrolledPrograms]);

  const handleProgramSwitch = async (targetProg: string) => {
    if (targetProg === activeProgram) return;
    try {
      const updated = await api.switchProgram(targetProg);
      updateUser(updated);
      setSelectedDictProgram(targetProg);
      sessionStorage.setItem("activeProgram", targetProg);
      sessionStorage.setItem("userProgram", targetProg);
      toast.success(`Ficha activa: ${targetProg}`);
    } catch (err) {
      console.error("Error al conmutar programa SENA:", err);
    }
  };

  // Smart Auto-hide Header al hacer scroll (Libera lienzo hacia abajo, reaparece hacia arriba)
  const [isHeaderVisible, setIsHeaderVisible] = useState(true);
  const [lastScrollY, setLastScrollY] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      if (currentScrollY <= 40) {
        setIsHeaderVisible(true);
      } else if (currentScrollY < lastScrollY) {
        // Al hacer el más mínimo scroll hacia arriba (incluso 1px), reaparece de inmediato
        setIsHeaderVisible(true);
      } else if (currentScrollY > lastScrollY + 4 && currentScrollY > 40) {
        // Scroll hacia abajo: ocultar suavemente
        setIsHeaderVisible(false);
      }
      setLastScrollY(currentScrollY);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [lastScrollY]);

  // Aislamiento Multi-tenant de Diccionario por Ficha
  const [selectedDictProgram, setSelectedDictProgram] = useState<string>(() => {
    const qProg = searchParams.get("program");
    const savedActiveProg = sessionStorage.getItem("activeProgram") || sessionStorage.getItem("userProgram");
    return qProg || savedActiveProg || activeProgram;
  });
  const [isDictModalOpen, setIsDictModalOpen] = useState(false);

  useEffect(() => {
    const qProg = searchParams.get("program");
    if (qProg) {
      setSelectedDictProgram(qProg);
    } else if (activeProgram) {
      setSelectedDictProgram(activeProgram);
    }
  }, [activeProgram, searchParams]);

  const [testResults, setTestResults] = useState<api.ApiTestResult[]>([]);
  const [selectedTest, setSelectedTest] = useState<{
    id: string;
    date: string;
    score: number;
    level: string;
    duration: string;
    correctAnswers: number;
    totalQuestions: number;
    feedback?: string;
    competencyScores?: Record<"Listening" | "Speaking" | "Writing" | "Reading" | "Grammar", number>;
    answers?: Array<{
      questionId?: number;
      question: string;
      userAnswer?: any;
      correctAnswer?: any;
      isCorrect?: boolean;
      category?: string;
    }>;
  } | null>(null);

  const isInstructor = Boolean(
    user?.role === "teacher" ||
    user?.role === "admin" ||
    user?.role === "superadmin" ||
    user?.permissions?.canGiveFeedback
  );
  const [editingFeedback, setEditingFeedback] = useState<string>("");
  const [isSavingFeedback, setIsSavingFeedback] = useState<boolean>(false);

  useEffect(() => {
    if (selectedTest) {
      setEditingFeedback(selectedTest.feedback || "");
    }
  }, [selectedTest?.id, selectedTest?.feedback]);

  const handleSaveModalFeedback = async () => {
    if (!selectedTest) return;
    setIsSavingFeedback(true);
    try {
      if (selectedTest.id && selectedTest.id !== "fallback") {
        await api.addFeedback(selectedTest.id, editingFeedback);
      }
      setSelectedTest((prev) => (prev ? { ...prev, feedback: editingFeedback } : null));
      setTestResults((prev) =>
        prev.map((t) => (t.id === selectedTest.id ? { ...t, feedback: editingFeedback } : t))
      );
      toast.success("Retroalimentación guardada con éxito");
    } catch (err: any) {
      toast.error(err?.message || "Error al guardar la retroalimentación");
    } finally {
      setIsSavingFeedback(false);
    }
  };

  // Estados del Espacio de Estudio de Vocabulario (Aislamiento Estricto por Ficha)
  const [studyTerms, setStudyTerms] = useState<api.ApiDocument[]>([]);
  const [isLoadingTerms, setIsLoadingTerms] = useState(true);
  const [selectedLevel, setSelectedLevel] = useState<string>("all");
  const [selectedCompetence, setSelectedCompetence] = useState<string>("all");
  const [selectedLetter, setSelectedLetter] = useState<string>("all");
  const initialSearch = searchParams.get("term") || "";
  const [searchQuery, setSearchQuery] = useState<string>(initialSearch);
  const [showDictionaryModal, setShowDictionaryModal] = useState<boolean>(false);

  // Estados de audio y pronunciación por voz (reproductor controlado play/pause con fallback nativo)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingTermId, setPlayingTermId] = useState<string | null>(null);
  const [audioErrorMap, setAudioErrorMap] = useState<Record<string, boolean>>({});
  const [listeningTerm, setListeningTerm] = useState<string | null>(null);
  const [speechFeedback, setSpeechFeedback] = useState<
    Record<string, { success: boolean; heard: string; message: string }>
  >({});
  const [selectedLightboxDoc, setSelectedLightboxDoc] = useState<LightboxDocItem | null>(null);

  const lastScore = Number(sessionStorage.getItem("quizScore") || "0");
  const lastCorrectAnswers = Number(sessionStorage.getItem("correctAnswers") || "0");
  const lastTotalQuestions = Number(sessionStorage.getItem("totalQuestions") || "0");
  const lastDuration = sessionStorage.getItem("quizDuration") || "00:00";

  const userId = user?.id || sessionStorage.getItem("userId") || undefined;

  // Sincronizar tab con URL query y rutas reactivas
  useEffect(() => {
    if (defaultTab === "study" || queryTab === "study" || isDictionaryPath) {
      setActiveMainTab("study");
    } else if (queryTab === "overview") {
      setActiveMainTab("overview");
    }
    const qProg = searchParams.get("program") || searchParams.get("ficha");
    if (qProg) {
      setSelectedDictProgram(qProg);
    }
    if (searchParams.get("term")) {
      setSearchQuery(searchParams.get("term") || "");
    }
  }, [defaultTab, queryTab, isDictionaryPath, searchParams]);

  // Cargar resultados de exámenes
  const [isLoadingResults, setIsLoadingResults] = useState(true);

  useEffect(() => {
    const fetchResults = async () => {
      if (!userId) {
        setIsLoadingResults(false);
        return;
      }

      setIsLoadingResults(true);
      try {
        const results = await api.getTestResults(userId);
        const sortedResults = Array.isArray(results)
          ? results.sort(
              (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
            )
          : [];
        setTestResults(sortedResults);
      } catch (error) {
        console.error("No se pudieron cargar los resultados desde la base de datos:", error);
      } finally {
        setIsLoadingResults(false);
      }
    };

    fetchResults();
  }, [userId, activeProgram, activeProgramKey]);

  // Cargar términos del Diccionario Digital filtrado por el programa activo (ADSO / Mecánica / Multimedia)
  useEffect(() => {
    let isCancelled = false;
    const fetchDictionary = async () => {
      setIsLoadingTerms(true);
      try {
        const fichaMatch = (selectedDictProgram || "").match(/\b(\d{6,8})\b/);
        const docs = await api.getDocuments({
          program: selectedDictProgram || activeProgram || "ADSO",
          fichaId: fichaMatch ? fichaMatch[1] : undefined,
        });
        if (isCancelled) return;
        if (Array.isArray(docs) && docs.length > 0) {
          setStudyTerms(docs);
        } else {
          setStudyTerms([]);
        }
      } catch (err) {
        console.warn("Fallo al conectar con diccionario en API:", err);
        if (isCancelled) return;
        setStudyTerms([]);
      } finally {
        if (!isCancelled) {
          setIsLoadingTerms(false);
        }
      }
    };

    fetchDictionary();
    return () => {
      isCancelled = true;
    };
  }, [selectedDictProgram, activeProgram]);

  const latestResult = testResults[0];
  const hasQuizResult = Boolean(latestResult) || lastTotalQuestions > 0;
  const displayScore = latestResult?.score ?? lastScore;
  const displayCorrectAnswers = latestResult?.correctAnswers ?? lastCorrectAnswers;
  const displayTotalQuestions = latestResult?.totalQuestions ?? lastTotalQuestions;
  const displayDuration = latestResult?.duration ?? lastDuration;

  // Filtrado de evaluaciones por el programa/ficha activo
  const activeProgramFilteredResults = useMemo(() => {
    if (!activeProgram) return testResults;
    const cleanActive = activeProgram.toLowerCase().trim();
    const fichaMatch = cleanActive.match(/\d{4,8}/);
    const fichaCode = fichaMatch ? fichaMatch[0] : null;

    const hasTaggedResults = testResults.some(
      (r) => Boolean(r.studentProgram || (r as any).student_program || (r as any).program)
    );
    if (!hasTaggedResults) return testResults;

    return testResults.filter((r) => {
      const prog = (r.studentProgram || (r as any).student_program || (r as any).program || "").toLowerCase().trim();
      if (!prog) return true;
      if (fichaCode && prog.includes(fichaCode)) return true;
      return prog.includes(cleanActive) || cleanActive.includes(prog);
    });
  }, [testResults, activeProgram]);

  // Protección del Promedio Histórico y Nivel del Estudiante:
  // Solo se computan pruebas formalmente completadas (excluyendo 'Sin Nivel', 'No Presentado', 'Invalidada' e 'Incompleto')
  const validFinishedTests = useMemo(() => {
    return activeProgramFilteredResults.filter(
      (r) =>
        r.level !== "Sin Nivel" &&
        r.level !== "No Presentado" &&
        r.level !== "Invalidada" &&
        r.level !== "Incompleto" &&
        r.character !== "No Presentado" &&
        r.character !== "Incompleto" &&
        (r.totalQuestions > 0 || r.score > 0)
    );
  }, [activeProgramFilteredResults]);

  const latestValidResult = validFinishedTests[0] || (hasQuizResult && lastScore > 0 ? latestResult : null);
  const currentLevel = latestValidResult?.level ?? (hasQuizResult && lastScore > 0 ? getLevelFromScore(displayScore).level : "Sin nivel");

  const stats = {
    testsCompleted: validFinishedTests.length > 0 ? validFinishedTests.length : (hasQuizResult && lastScore > 0 ? 1 : 0),
    averageScore: (() => {
      const val =
        validFinishedTests.length > 0
          ? Math.round(
              validFinishedTests.reduce((sum: number, result: api.ApiTestResult) => sum + result.score, 0) /
                validFinishedTests.length
            )
          : (hasQuizResult && lastScore > 0 ? displayScore : 0);
      return Number.isFinite(val) ? Math.min(Math.max(val, 0), 100) : 0;
    })(),
    currentLevel,
    currentStreak: 3, // Preservar indicador de racha activa
    quizDuration: displayDuration,
  };

  const extractSkillScores = (
    test: any
  ): Record<"Listening" | "Speaking" | "Writing" | "Reading" | "Grammar", number> | undefined => {
    if (!test) return undefined;
    const raw =
      test.competencyScores ||
      test.competency_scores ||
      test.process?.competencyScores ||
      null;
    const byAbility = test.breakdown?.by_ability || test.process?.breakdown?.by_ability || null;
    if (
      raw ||
      byAbility ||
      test.listeningScore !== undefined ||
      test.speakingScore !== undefined ||
      test.writingScore !== undefined ||
      test.readingScore !== undefined ||
      test.grammarScore !== undefined
    ) {
      const pick = (skill: "Listening" | "Speaking" | "Writing" | "Reading" | "Grammar", camel: string, snake: string) => {
        const direct = raw?.[skill];
        if (direct !== undefined && direct !== null) return Math.round(Number(direct) || 0);
        const abilityScore = byAbility?.[skill]?.score ?? byAbility?.[skill]?.accuracy;
        if (abilityScore !== undefined && abilityScore !== null) return Math.round(Number(abilityScore) || 0);
        const field = test[camel] ?? test[snake];
        if (field !== undefined && field !== null) return Math.round(Number(field) || 0);
        return 0;
      };
      return {
        Listening: pick("Listening", "listeningScore", "listening_score"),
        Speaking: pick("Speaking", "speakingScore", "speaking_score"),
        Writing: pick("Writing", "writingScore", "writing_score"),
        Reading: pick("Reading", "readingScore", "reading_score"),
        Grammar: pick("Grammar", "grammarScore", "grammar_score"),
      };
    }

    const ansList = test.answers || test.process?.userAnswers || test.process?.answers || [];
    if (Array.isArray(ansList) && ansList.length > 0) {
      const buckets: Record<"Listening" | "Speaking" | "Writing" | "Reading" | "Grammar", number[]> = {
        Listening: [],
        Speaking: [],
        Writing: [],
        Reading: [],
        Grammar: [],
      };
      ansList.forEach((a: any) => {
        const label = String(a?.competency || a?.category || a?.type || "").toLowerCase();
        const key: "Listening" | "Speaking" | "Writing" | "Reading" | "Grammar" =
          label.includes("speak") || label.includes("pronun")
            ? "Speaking"
            : label.includes("listen")
            ? "Listening"
            : label.includes("gram") || label.includes("sintax") || label.includes("error") || label.includes("frase") || label.includes("sentence_order")
            ? "Grammar"
            : label.includes("writ") || label.includes("escrit")
            ? "Writing"
            : "Reading";
        const val =
          a?.scoreAwarded !== undefined
            ? Number(a.scoreAwarded)
            : a?.isCorrect || a?.is_correct
            ? 100
            : 0;
        buckets[key].push(Number.isFinite(val) ? val : 0);
      });
      const avg = (arr: number[]) => (arr.length > 0 ? Math.round(arr.reduce((s, n) => s + n, 0) / arr.length) : 0);
      return {
        Listening: avg(buckets.Listening),
        Speaking: avg(buckets.Speaking),
        Writing: avg(buckets.Writing),
        Reading: avg(buckets.Reading),
        Grammar: avg(buckets.Grammar),
      };
    }
    return undefined;
  };

  const latestSkillScores = useMemo(() => {
    const valid = testResults.find(
      (r) =>
        r.totalQuestions > 0 &&
        r.level !== "Sin Nivel" &&
        r.level !== "No Presentado" &&
        !String(r.level || "").toLowerCase().includes("incompleto")
    );
    return extractSkillScores(valid || latestResult);
  }, [testResults, latestResult]);

  const recentTests = testResults.length > 0
    ? testResults.slice(0, 10).map((test) => ({
        id: test.id,
        date: new Date(test.completedAt).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" }),
        score: test.score,
        level: test.level,
        duration: test.duration || displayDuration,
        correctAnswers: test.correctAnswers,
        totalQuestions: test.totalQuestions,
        feedback: test.feedback,
        competencyScores: extractSkillScores(test),
        answers: test.answers || (test.process as any)?.answers || (test.process as any)?.userAnswers || [],
      }))
    : hasQuizResult
    ? [
        {
          id: "fallback",
          date: "Última prueba",
          score: displayScore,
          level: currentLevel,
          duration: displayDuration,
          correctAnswers: displayCorrectAnswers,
          totalQuestions: displayTotalQuestions,
          feedback: latestResult?.feedback,
          competencyScores: extractSkillScores(latestResult),
          answers: latestResult?.answers || (latestResult?.process as any)?.answers || [],
        },
      ]
    : [];

  const feedbacks: Array<{ id: string; teacher: string; date: string; message: string }> = useMemo(() => {
    const list: Array<{ id: string; teacher: string; date: string; message: string }> = [];
    testResults.forEach((t) => {
      if (t.feedback && t.feedback.trim()) {
        list.push({
          id: t.id,
          teacher: "Instructor",
          date: new Date(t.completedAt).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" }),
          message: t.feedback,
        });
      }
    });
    if (list.length === 0 && latestResult?.feedback && latestResult.feedback.trim()) {
      list.push({
        id: latestResult.id,
        teacher: "Instructor",
        date: new Date(latestResult.completedAt).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" }),
        message: latestResult.feedback,
      });
    }
    return list;
  }, [testResults, latestResult]);

  const availableLetters = useMemo(() => {
    const letters = new Set<string>();
    studyTerms.forEach((t) => {
      const w = (t.wordId || t.name || "").trim();
      if (w) letters.add(w[0].toUpperCase());
    });
    return Array.from(letters).sort();
  }, [studyTerms]);

  const activePracticeProgramSlug = useMemo(() => {
    const p = (selectedDictProgram || activeProgram || "").toLowerCase();
    if (p.includes("mecanic") || p.includes("mecánica") || p.includes("3520681")) return "mecanica";
    if (p.includes("multi") || p.includes("2554901")) return "multimedia";
    return "adso";
  }, [selectedDictProgram, activeProgram]);

  // Filtrado estricto acumulativo (AND) de términos para el Espacio de Estudio
  const filteredTerms = useMemo(() => {
    return studyTerms
      .filter((term) => {
        // 1. Filtro por búsqueda de texto
        const termName = (term.wordId || term.name || "").toLowerCase();
        const def = (term.definition || "").toLowerCase();
        const syn = (term.synonyms || "").toLowerCase();
        const query = searchQuery.trim().toLowerCase();
        const matchesSearch = !query || 
          termName.includes(query) ||
          def.includes(query) ||
          syn.includes(query);

        // 2. Filtro por Habilidad (Category / Skill / Competence)
        const termSkill = (term.competence || (term as any).skill || (term as any).category || "Grammar").toLowerCase();
        const targetSkill = selectedCompetence.toLowerCase();
        const matchesSkill = selectedCompetence === "all" || 
          selectedCompetence === "Todas" || 
          selectedCompetence === "Todos" ||
          termSkill === targetSkill ||
          (targetSkill === "listening" && (termSkill.includes("listen") || termSkill.includes("read") || Boolean(term.audio || (term as any).audio_url || (term as any).audioUrl)));

        // 3. Filtro por Nivel CEFR (A1, A2, B1, B2)
        const termLevel = (term.level || "A1").toUpperCase();
        const targetLevel = selectedLevel.toUpperCase();
        const matchesLevel = selectedLevel === "all" || 
          selectedLevel === "Todos" || 
          selectedLevel === "Todas" ||
          termLevel === targetLevel;

        // 4. Filtro alfabético A-Z
        const matchesLetter = selectedLetter === "all" || termName.startsWith(selectedLetter.toLowerCase());

        return matchesSearch && matchesSkill && matchesLevel && matchesLetter;
      })
      .sort((a, b) => (a.wordId || a.name || "").localeCompare(b.wordId || b.name || ""));
  }, [studyTerms, selectedLevel, selectedCompetence, selectedLetter, searchQuery]);

  // Reproducción exclusiva de audios reales de MinIO (sin voz robótica)
  const playPronunciation = async (word: string, audioUrl?: string, termId?: string) => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }

    const tId = termId || word;
    const candidate = audioUrl || `${word.toLowerCase().replace(/\s+/g, "_")}.mp3`;
    const resolved = resolveMediaUrl(candidate, "dictionary-audios");

    if (!resolved || !(await api.hasRealMinioAudio(resolved))) {
      setPlayingTermId(null);
      setAudioErrorMap((prev) => ({ ...prev, [tId]: true }));
      toast.info(`"${word}" aún no tiene audio cargado en el diccionario.`);
      return;
    }

    setAudioErrorMap((prev) => ({ ...prev, [tId]: false }));
    const audio = new Audio(resolved);
    audio.loop = false;
    audioRef.current = audio;
    setPlayingTermId(tId);

    audio.onended = () => {
      setPlayingTermId(null);
      audioRef.current = null;
    };

    audio.onerror = () => {
      audioRef.current = null;
      setPlayingTermId(null);
      setAudioErrorMap((prev) => ({ ...prev, [tId]: true }));
      toast.info(`No se pudo cargar el audio de "${word}".`);
    };

    audio.play().catch(() => {
      audioRef.current = null;
      setPlayingTermId(null);
      toast.info(`No se pudo reproducir el audio de "${word}".`);
    });
  };

  const handlePlayPronunciation = (term: api.ApiDocument) => {
    const termKey = term.wordId || term.name;

    if (playingTermId === termKey) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
        audioRef.current = null;
      }
      setPlayingTermId(null);
      return;
    }

    const mediaPath = term.audioUrl || term.audio;
    playPronunciation(termKey, mediaPath, termKey);
  };

  const handleVoicePractice = (term: api.ApiDocument) => {
    const termKey = term.wordId || term.name;

    if (playingTermId === termKey) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
        audioRef.current = null;
      }
      setPlayingTermId(null);
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setPlayingTermId(null);

    const mediaPath = term.audioUrl || term.audio;
    playPronunciation(termKey, mediaPath, termKey);
  };

  // Conteo de términos dinámico por nivel y por competencia lingüística
  const dynamicLevelCounts = useMemo(() => {
    const counts: Record<string, number> = { all: filteredTerms.length, A1: 0, A2: 0, B1: 0, B2: 0 };
    studyTerms.forEach((t) => {
      const termSkill = (t.competence || (t as any).skill || (t as any).category || "Grammar").toLowerCase();
      const targetSkill = selectedCompetence.toLowerCase();
      const matchesSkill =
        selectedCompetence === "all" ||
        selectedCompetence === "Todas" ||
        selectedCompetence === "Todos" ||
        termSkill === targetSkill ||
        (targetSkill === "reading" && termSkill.includes("read"));

      const termName = (t.wordId || t.name || "").toLowerCase();
      const def = (t.definition || "").toLowerCase();
      const query = searchQuery.trim().toLowerCase();
      const matchesSearch = !query || termName.includes(query) || def.includes(query);

      if (matchesSkill && matchesSearch) {
        const lvl = (t.level || "A1").toUpperCase();
        if (counts[lvl] !== undefined) counts[lvl]++;
      }
    });
    return counts;
  }, [studyTerms, selectedCompetence, searchQuery, filteredTerms.length]);

  const dynamicCompCounts = useMemo(() => {
    const counts: Record<string, number> = { all: filteredTerms.length, Speaking: 0, Writing: 0, Grammar: 0, Reading: 0 };
    studyTerms.forEach((t) => {
      const termLevel = (t.level || "A1").toUpperCase();
      const targetLevel = selectedLevel.toUpperCase();
      const matchesLevel =
        selectedLevel === "all" ||
        selectedLevel === "Todos" ||
        selectedLevel === "Todas" ||
        termLevel === targetLevel;

      const termName = (t.wordId || t.name || "").toLowerCase();
      const def = (t.definition || "").toLowerCase();
      const query = searchQuery.trim().toLowerCase();
      const matchesSearch = !query || termName.includes(query) || def.includes(query);

      if (matchesLevel && matchesSearch) {
        const c = t.competence || "Grammar";
        if (counts[c] !== undefined) counts[c]++;
        else if (c.toLowerCase().includes("read")) counts.Reading++;
      }
    });
    return counts;
  }, [studyTerms, selectedLevel, searchQuery, filteredTerms.length]);

  // Métricas reactivas derivadas directamente de filteredTerms en tiempo real
  const dictionaryMetrics = useMemo(() => {
    const words = filteredTerms.length;
    const images = filteredTerms.filter((t) =>
      Boolean(t.image || t.imageUrl || (t as any).image_url || (t as any).has_image)
    ).length;
    const audios = filteredTerms.filter((t) =>
      Boolean(t.audio || t.audioUrl || (t as any).audio_url || (t as any).has_audio)
    ).length;
    const videos = filteredTerms.filter((t) =>
      Boolean(t.video || t.videoUrl || (t as any).video_url || (t as any).has_video)
    ).length;
    return { words, images, audios, videos };
  }, [filteredTerms]);

  const levelCounts = dynamicLevelCounts;

  return (
    <div className="min-h-screen bg-background">
      {/* ─── Encabezado Dinámico y Accesible (Smart Auto-hide con Scroll) ─── */}
      <header
        className={`sticky top-0 h-16 sm:h-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 z-40 transition-transform duration-300 ease-in-out ${
          isHeaderVisible ? "translate-y-0" : "-translate-y-full"
        }`}
      >
        <div className="container mx-auto px-4 lg:px-8">
          <div className="h-16 sm:h-20 flex items-center justify-between gap-3">
            {/* Isotipo/Logos e Identidad Institucional Worklex */}
            <div className="flex items-center gap-3 sm:gap-4">
              <BrandLogo size="md" onClick={() => navigate("/")} />
              <div className="hidden lg:flex items-center">
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs sm:text-sm font-medium bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Ecosistema Digital Worklex
                </span>
              </div>
            </div>

            {/* Menú de navegación centrado con enlaces limpios */}
            <nav className="hidden md:flex items-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveMainTab("overview");
                  setOverviewSubTab("main");
                }}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  activeMainTab === "overview" && overviewSubTab === "main"
                    ? "text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 font-semibold"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                Evaluación y Progreso
              </button>
              <button
                type="button"
                onClick={() => setActiveMainTab("study")}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  activeMainTab === "study"
                    ? "text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 font-semibold"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                Diccionario Técnico
              </button>
              <button
                type="button"
                onClick={() => navigate("/practice")}
                className="px-3 py-1.5 rounded-lg text-sm font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
                title="Práctica formativa independiente de Gramática, Lectura y Escritura"
              >
                Práctica Formativa
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveMainTab("overview");
                  setOverviewSubTab("stats");
                  setShowStatsDrawer(true);
                }}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  activeMainTab === "overview" && overviewSubTab === "stats"
                    ? "text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 font-semibold"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                Historial y Métricas
              </button>
            </nav>

            {/* Acciones del Header: Menú y Perfil */}
            <div className="flex items-center gap-2">
              <RoleSwitcher />
              <HeaderActionTools />

              {/* Botón Móvil Hamburguesa */}
              <button
                type="button"
                onClick={() => setShowMobileMenu(!showMobileMenu)}
                className="md:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                title="Abrir menú de navegación móvil"
                aria-label="Menú móvil"
              >
                <Menu className="w-5 h-5" strokeWidth={1.8} />
              </button>

              <UserAccountMenu accent="green" />
            </div>
          </div>

          {/* Menú Colapsable Móvil (100% Limpio para Aprendiz) */}
          <AnimatePresence>
            {showMobileMenu && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="md:hidden mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-2"
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveMainTab("overview");
                    setShowMobileMenu(false);
                  }}
                  className="text-left px-3 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Evaluación y Progreso
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveMainTab("study");
                    setShowMobileMenu(false);
                  }}
                  className="text-left px-3 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Diccionario Técnico
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 lg:px-8 py-6">
        {/* Welcome Section */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 space-y-2"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-2 mb-2 px-3.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60 text-xs sm:text-sm font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Plataforma Inteligente de Aprendizaje
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
                Hola, {userName.split(" ")[0]}
              </h1>
              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-400 mt-1">
                Continúa fortaleciendo tus competencias en inglés técnico para {activeProgram ? formatProgramFichaHeader(activeProgram) : "tu formación profesional SENA"}.
              </p>
            </div>
            <div
              className="inline-flex items-center gap-2 self-start sm:self-auto px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs sm:text-sm font-medium border border-slate-200 dark:border-slate-700"
              title={`Programa SENA actualmente seleccionado: ${activeProgram}`}
            >
              <GraduationCap className="w-4 h-4 text-[#39A900] flex-shrink-0" strokeWidth={1.8} />
              <span className="truncate max-w-[420px]">{formatProgramFichaHeader(activeProgram)}</span>
            </div>
          </div>
        </motion.div>

        {/* Aviso de Aprendiz Sin Ficha Asignada */}
        {user?.role === "student" && !activeProgram && enrolledPrograms.length === 0 && (
          <div className="mb-6 p-6 rounded-2xl bg-amber-50/80 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" strokeWidth={1.8} />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Sin Ficha o Programa Asignado
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                  Tu cuenta de aprendiz no cuenta actualmente con una ficha de formación vinculada. Comunícate con tu instructor líder o coordinador académico en el centro SENA para ser asignado.
                </p>
              </div>
            </div>
            <a
              href="https://oferta.senasofiaplus.edu.co/sofia-oferta/"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-amber-600 hover:bg-amber-700 text-white shrink-0 flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Portal SOFIA Plus
            </a>
          </div>
        )}

        {/* Sistema de Pestañas (Tabs) Formal y Plano */}
        <div className="flex items-center gap-6 mb-6 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              setActiveMainTab("overview");
              setSearchParams({});
            }}
            title="Ver tu progreso actual y realizar pruebas de nivel"
            className={`inline-flex items-center gap-2 pb-3 px-1 border-b-2 text-sm transition-colors whitespace-nowrap cursor-pointer -mb-px ${
              activeMainTab === "overview"
                ? "border-[#39A900] text-slate-900 dark:text-white font-bold"
                : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 font-medium"
            }`}
          >
            <FileQuestion className="w-4 h-4" strokeWidth={1.8} />
            <span>Evaluación y Progreso</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveMainTab("study");
            }}
            title="Explorar el Diccionario Técnico especializado de tu ficha"
            className={`inline-flex items-center gap-2 pb-3 px-1 border-b-2 text-sm transition-colors whitespace-nowrap cursor-pointer -mb-px ${
              activeMainTab === "study"
                ? "border-[#39A900] text-slate-900 dark:text-white font-bold"
                : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 font-medium"
            }`}
          >
            <BookOpen className="w-4 h-4" strokeWidth={1.8} />
            <span>Diccionario Técnico SENA</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                activeMainTab === "study"
                  ? "bg-emerald-50 text-[#39A900] border border-emerald-200"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {studyTerms.length}
            </span>
          </button>
        </div>

        {/* ═════════════════════════════════════════════════════════════════════════ */}
        {/* VISTA 1: EVALUACIÓN Y PROGRESO                                            */}
        {/* ═════════════════════════════════════════════════════════════════════════ */}
        {activeMainTab === "overview" && (
          <div className="space-y-5">
            {/* 1. Tarjeta de "Prueba de Nivel" (Con Bloqueo Condicional si no hay Diccionario Asignado) */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-l-4 border-l-[#39A900] rounded-2xl p-6 sm:p-7 shadow-sm"
            >
              {studyTerms.length === 0 ? (
                /* Estado bloqueado si no hay diccionario asignado a la ficha */
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                  <div className="space-y-2 max-w-2xl">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        Diccionario en construcción
                      </span>
                    </div>

                    <h3 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                      Diccionario en construcción — Examen Deshabilitado
                    </h3>
                    <p className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 text-xs sm:text-sm leading-relaxed">
                      Aún no existen términos homologados para tu ficha activa. El Placement Test adaptativo se habilitará automáticamente cuando exista contenido homologado para tu especialidad.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-shrink-0">
                    <button
                      type="button"
                      disabled={true}
                      title="No hay un diccionario asignado a tu ficha actualmente. El examen estará disponible una vez tu instructor asigne el contenido."
                      className="h-12 px-6 bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 rounded-xl font-semibold text-sm sm:text-base flex items-center justify-center gap-2.5 cursor-not-allowed opacity-50 shadow-none border border-slate-200 dark:border-slate-700"
                    >
                      <FileQuestion className="w-5 h-5" strokeWidth={1.8} />
                      <span>Comenzar Prueba de Nivel</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#39A900] uppercase tracking-wider">
                        Evaluación Adaptativa A1 → B2
                      </span>
                    </div>

                    <h3 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                      Prueba de Nivel de Inglés Técnico
                    </h3>
                    <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
                      Diagnostica y certifica tus competencias comunicativas en inglés con nuestro motor adaptativo y retroalimentación pedagógica instantánea.
                    </p>
                  </div>

                  {/* Progreso compacto y Botón de Acción a la derecha */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 lg:gap-6 flex-shrink-0">
                    <div className="flex items-center gap-4 sm:border-r sm:border-slate-200 dark:sm:border-slate-700 sm:pr-5">
                      <div>
                        <p className="text-[11px] text-slate-500 font-medium">Nivel actual</p>
                        <p className="text-lg font-bold text-slate-900 dark:text-white">{stats.currentLevel}</p>
                      </div>
                      <div className="w-32">
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-slate-500 font-medium">Promedio</span>
                          <span className="font-semibold text-slate-900 dark:text-white">{stats.averageScore}%</span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#39A900] rounded-full transition-all duration-500"
                            style={{ width: `${Math.min(Math.max(stats.averageScore, 0), 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => navigate("/quiz")}
                        title="Haz clic para iniciar tu evaluación de nivel con instrucciones previas y temporizador adaptativo"
                        className="h-12 px-6 bg-[#39A900] hover:bg-[#2e8600] text-white rounded-xl font-semibold text-sm sm:text-base flex items-center justify-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap shadow-sm"
                      >
                        <FileQuestion className="w-5 h-5" strokeWidth={1.8} />
                        <span>Comenzar Prueba de Nivel</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const histEl = document.getElementById("historial-pruebas-section");
                          histEl?.scrollIntoView({ behavior: "smooth" });
                        }}
                        title="Ver el historial de intentos anteriores y detalles de puntuación"
                        className="h-12 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs sm:text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <History className="w-4 h-4" strokeWidth={1.8} />
                        <span className="hidden sm:inline">Intentos</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>

            {/* 2. Accesos Directos al Diccionario Técnico */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3.5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600 shrink-0">
                    <BookOpen className="w-5 h-5 text-blue-600" strokeWidth={1.8} />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 dark:text-white text-base">
                      Diccionario Técnico Centralizado
                    </h4>
                    <p className="text-xs text-slate-500">
                      Base de datos multimedia compartida con aprendices e instructores SENA
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsDictModalOpen(true)}
                  title="Seleccionar ficha y abrir el catálogo técnico de términos especializados"
                  className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-sena-blue text-white text-xs font-semibold hover:bg-sena-blue/90 transition-all cursor-pointer shadow-xs self-start sm:self-auto"
                >
                  <span>Abrir Diccionario Completo</span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.8} />
                </button>
              </div>

              {/* Atajos por Competencia Lingüística */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                {[
                  { comp: "Speaking", label: "Speaking", desc: "Pronunciación y fluidez", icon: Mic, color: "cyan" },
                  { comp: "Writing", label: "Writing", desc: "Redacción y ortografía", icon: PenTool, color: "rose" },
                  { comp: "Grammar", label: "Grammar", desc: "Estructuras y sintaxis", icon: Languages, color: "purple" },
                  { comp: "Reading", label: "Reading", desc: "Comprensión de lectura", icon: BookOpen, color: "amber" },
                ].map((item) => {
                  const CompIcon = item.icon;
                  return (
                    <button
                      key={item.comp}
                      type="button"
                      onClick={() => {
                        setActiveMainTab("study");
                        setSelectedCompetence(item.comp);
                        setSearchParams({ tab: "study" });
                      }}
                      title={`Explorar términos de ${item.label}`}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-300 bg-slate-50/60 dark:bg-slate-800/50 hover:bg-slate-100/80 text-left cursor-pointer group transition-colors"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-1.5">
                          <CompIcon className="w-4 h-4 text-sena-blue" strokeWidth={1.8} />
                          <p className="font-semibold text-xs text-slate-900 dark:text-white">
                            {item.label}
                          </p>
                        </div>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" strokeWidth={1.8} />
                      </div>
                      <p className="text-[11px] text-slate-500 line-clamp-1">{item.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. SECCIÓN ORDENADA EN LA PARTE INFERIOR: RENDIMIENTO, MÉTRICAS Y HISTORIAL */}
            <div id="historial-pruebas-section" className="space-y-4 pt-0">
              <div className="flex items-center justify-between pb-1">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <BarChart3 className="w-4 h-4 text-emerald-600" strokeWidth={1.8} />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 dark:text-white text-base tracking-tight">
                      Métricas de Rendimiento Académico
                    </h4>
                    <p className="text-xs text-slate-500">
                      Progreso real, promedio general e historial de evaluaciones del aprendiz
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowStatsDrawer(true)}
                  title="Abrir panel lateral rápido de métricas"
                  className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-sena-blue" strokeWidth={1.8} />
                  <span>Panel Lateral</span>
                </button>
              </div>

              {/* Cuadrícula de 4 Métricas Profesionales MatDash */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    label: "Pruebas Realizadas",
                    value: stats.testsCompleted,
                    icon: BarChart3,
                    iconBox: "bg-blue-50 text-blue-600",
                    tip: "Total de evaluaciones completadas por el aprendiz",
                  },
                  {
                    label: "Nivel CEFR Actual",
                    value: stats.currentLevel || "A1",
                    icon: GraduationCap,
                    iconBox: "bg-emerald-50 text-emerald-600",
                    tip: "Nivel de competencia lingüística según el MCER",
                  },
                  {
                    label: "Tiempo Invertido",
                    value: stats.quizDuration,
                    icon: Clock,
                    iconBox: "bg-blue-50 text-blue-600",
                    tip: "Tiempo invertido en la evaluación",
                  },
                  {
                    label: "Promedio General",
                    value: `${stats.averageScore}%`,
                    icon: Trophy,
                    iconBox: "bg-amber-50 text-amber-500",
                    tip: "Calificación promedio real sobre 100",
                  },
                ].map((stat, index) => (
                  <div
                    key={index}
                    title={stat.tip}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm flex items-center justify-between"
                  >
                    <div>
                      <p className="text-xs font-medium text-slate-500">{stat.label}</p>
                      <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{stat.value}</p>
                    </div>
                    <div className={`w-10 h-10 rounded-lg ${stat.iconBox} flex items-center justify-center shrink-0`}>
                      <stat.icon className="w-5 h-5" strokeWidth={1.8} />
                    </div>
                  </div>
                ))}
              </div>

              {/* Desglose por Habilidades del Último Examen */}
              {latestSkillScores && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
                  <div className="flex items-center justify-between mb-3.5">
                    <div className="flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-sena-blue" strokeWidth={1.8} />
                      <h5 className="font-bold text-slate-900 dark:text-white text-sm">
                        Desglose por Habilidades (Última Evaluación)
                      </h5>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500">
                      Listening • Speaking • Writing • Reading • Grammar
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                    {(
                      [
                        { key: "Listening", label: "Listening", subtitle: "Comprensión Auditiva", icon: Volume2, accent: "text-cyan-700 bg-cyan-50 border-cyan-200" },
                        { key: "Speaking", label: "Speaking", subtitle: "Pronunciación (mín. 70%)", icon: Mic, accent: "text-emerald-700 bg-emerald-50 border-emerald-200" },
                        { key: "Writing", label: "Writing", subtitle: "Producción Escrita", icon: PenTool, accent: "text-rose-700 bg-rose-50 border-rose-200" },
                        { key: "Reading", label: "Reading", subtitle: "Lectura y Vocabulario", icon: BookOpen, accent: "text-blue-700 bg-blue-50 border-blue-200" },
                        { key: "Grammar", label: "Grammar", subtitle: "Gramática y Frases", icon: Languages, accent: "text-violet-700 bg-violet-50 border-violet-200" },
                      ] as const
                    ).map((skill) => {
                      const val = latestSkillScores[skill.key] ?? 0;
                      const SkillIcon = skill.icon;
                      const barColor =
                        val >= 70 ? "bg-[#39A900]" : val >= 50 ? "bg-amber-500" : "bg-rose-500";
                      return (
                        <div
                          key={skill.key}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/60 dark:bg-slate-800/40"
                        >
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${skill.accent}`}>
                                <SkillIcon className="w-3.5 h-3.5" strokeWidth={1.8} />
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{skill.label}</p>
                                <p className="text-[10px] text-slate-500 truncate">{skill.subtitle}</p>
                              </div>
                            </div>
                            <span className="text-base font-extrabold text-slate-900 dark:text-white">{val}%</span>
                          </div>
                          <div className="h-1.5 bg-slate-200/80 dark:bg-slate-700 rounded-full overflow-hidden mt-2">
                            <div
                              className={`h-full ${barColor} rounded-full transition-all duration-500`}
                              style={{ width: `${Math.min(Math.max(val, 0), 100)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Historial de Pruebas Realizadas y Retroalimentación */}
              <div className="grid lg:grid-cols-3 gap-6">
                {/* Historial */}
                <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
                  <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 mb-4">
                    <div className="flex items-center gap-2.5">
                      <History className="w-5 h-5 text-sena-blue" strokeWidth={1.8} />
                      <div>
                        <h4 className="font-bold text-slate-900 dark:text-white text-sm">Historial de Pruebas Realizadas</h4>
                        <p className="text-xs text-slate-500">Listado de evaluaciones y desglose de aciertos</p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                      {recentTests.length} {recentTests.length === 1 ? "prueba" : "pruebas"}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {isLoadingResults ? (
                      <div className="py-6 px-3 space-y-4">
                        {[1, 2, 3].map((item) => (
                          <div key={item} className="flex items-center justify-between animate-pulse">
                            <div className="flex items-center gap-3">
                              <div className="w-11 h-11 rounded-lg bg-slate-200" />
                              <div className="space-y-2">
                                <div className="h-4 bg-slate-200 rounded w-28" />
                                <div className="h-3 bg-slate-100 rounded w-40" />
                              </div>
                            </div>
                            <div className="w-6 h-6 bg-slate-100 rounded" />
                          </div>
                        ))}
                      </div>
                    ) : recentTests.length > 0 ? (
                      recentTests.map((test) => (
                        <div
                          key={test.id}
                          className="py-3.5 flex items-center justify-between hover:bg-slate-50/80 dark:hover:bg-slate-800/50 px-3 rounded-lg transition-colors group cursor-pointer"
                          onClick={() => setSelectedTest(test)}
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-10 h-10 rounded-lg flex items-center justify-center font-bold text-xs border ${
                                test.score >= 80
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : test.score >= 60
                                  ? "bg-amber-50 text-amber-700 border-amber-200"
                                  : "bg-red-50 text-red-700 border-red-200"
                              }`}
                            >
                              {test.score}%
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded text-xs font-bold bg-slate-100 text-slate-800 border border-slate-200">
                                  {test.level}
                                </span>
                                <span className="text-xs text-slate-500 font-medium">
                                  {test.correctAnswers}/{test.totalQuestions} aciertos
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
                                <Calendar className="w-3 h-3" strokeWidth={1.8} />
                                <span>{test.date}</span>
                                <span>•</span>
                                <Clock className="w-3 h-3" strokeWidth={1.8} />
                                <span>{test.duration}</span>
                              </p>
                              {test.competencyScores && (
                                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                  {(["Listening", "Speaking", "Writing", "Reading", "Grammar"] as const).map((sk) => (
                                    <span
                                      key={sk}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[10px] font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                      <span className="text-slate-500">{sk}:</span>
                                      <span>{test.competencyScores?.[sk] ?? 0}%</span>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTest(test);
                            }}
                            title="Ver detalles pedagógicos y respuestas de esta prueba"
                            className="p-2 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                          >
                            <ChevronRight className="w-5 h-5 group-hover:translate-x-0.5 transition-transform" strokeWidth={1.8} />
                          </button>
                        </div>
                      ))
                    ) : (
                      <div className="py-10 text-center space-y-2">
                        <History className="w-10 h-10 text-slate-300 mx-auto" strokeWidth={1.8} />
                        <p className="text-xs text-slate-500">
                          Aún no has completado ninguna prueba de nivel.
                        </p>
                        <button
                          type="button"
                          onClick={() => navigate("/quiz")}
                          className="text-xs text-[#39A900] font-semibold hover:underline"
                        >
                          Comenzar tu primera evaluación →
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Retroalimentación docente */}
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 space-y-4">
                  <div className="flex items-center gap-2.5 pb-4 border-b border-slate-200 dark:border-slate-800">
                    <MessageSquare className="w-5 h-5 text-[#39A900]" strokeWidth={1.8} />
                    <div>
                      <h4 className="font-bold text-slate-900 dark:text-white text-sm">Retroalimentación del Instructor</h4>
                      <p className="text-xs text-slate-500">Observaciones pedagógicas</p>
                    </div>
                  </div>

                  {feedbacks.length > 0 ? (
                    feedbacks.map((f) => (
                      <div key={f.id} className="p-3.5 bg-slate-50 rounded-lg space-y-1.5 border border-slate-200">
                        <p className="text-xs font-semibold text-slate-900">{f.teacher} • {f.date}</p>
                        <p className="text-xs text-slate-600 leading-relaxed">{f.message}</p>
                      </div>
                    ))
                  ) : (
                    <div className="py-8 px-4 bg-slate-50/70 rounded-lg border border-dashed border-slate-200 flex items-center gap-3 text-slate-500">
                      <Clock className="w-5 h-5 text-slate-400 shrink-0" strokeWidth={1.8} />
                      <p className="text-xs leading-relaxed">
                        Pendiente de retroalimentación por parte del instructor asignado.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* ── Panel Lateral Colapsable (Slide-over Drawer) ── */}
            <AnimatePresence>
              {showStatsDrawer && (
                <>
                  <div
                    className="fixed inset-0 bg-black/40 z-50 backdrop-blur-xs"
                    onClick={() => setShowStatsDrawer(false)}
                  />
                  <motion.div
                    initial={{ x: "100%" }}
                    animate={{ x: 0 }}
                    exit={{ x: "100%" }}
                    transition={{ type: "spring", damping: 25, stiffness: 200 }}
                    className="fixed right-0 top-0 bottom-0 w-full max-w-md bg-white z-50 shadow-2xl p-6 overflow-y-auto border-l border-border flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between pb-4 border-b border-border mb-6">
                        <div className="flex items-center gap-2">
                          <SlidersHorizontal className="w-5 h-5 text-sena-blue" strokeWidth={1.8} />
                          <h3 className="font-bold text-base text-foreground">Panel de Métricas</h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowStatsDrawer(false)}
                          className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                        >
                          <X className="w-5 h-5" strokeWidth={1.8} />
                        </button>
                      </div>

                      {/* Métricas compactas */}
                      <div className="grid grid-cols-2 gap-3 mb-6">
                        <div className="p-4 bg-muted/40 rounded-xl border border-border">
                          <p className="text-xs text-muted-foreground">Pruebas</p>
                          <p className="text-xl font-bold text-foreground">{stats.testsCompleted}</p>
                        </div>
                        <div className="p-4 bg-muted/40 rounded-xl border border-border">
                          <p className="text-xs text-muted-foreground">Promedio</p>
                          <p className="text-xl font-bold text-sena-green">{stats.averageScore}%</p>
                        </div>
                        <div className="p-4 bg-muted/40 rounded-xl border border-border">
                          <p className="text-xs text-muted-foreground">Nivel Asignado</p>
                          <p className="text-xl font-bold text-sena-blue">{stats.currentLevel}</p>
                        </div>
                        <div className="p-4 bg-muted/40 rounded-xl border border-border">
                          <p className="text-xs text-muted-foreground">Programa</p>
                          <p className="text-xl font-bold text-sena-green">ADSO</p>
                        </div>
                      </div>

                      {/* Historial reciente rápido */}
                      <div>
                        <h4 className="font-semibold text-xs text-muted-foreground uppercase tracking-wider mb-3">
                          Últimas Evaluaciones
                        </h4>
                        <div className="space-y-2">
                          {recentTests.slice(0, 3).map((t) => (
                            <div
                              key={t.id}
                              className="p-3 bg-muted/30 hover:bg-muted/60 rounded-xl border border-border flex items-center justify-between text-xs"
                            >
                              <div>
                                <p className="font-semibold text-foreground">{t.level} • {t.score}%</p>
                                <p className="text-muted-foreground text-[11px]">{t.date}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedTest(t);
                                  setShowStatsDrawer(false);
                                }}
                                className="text-sena-blue hover:underline font-medium"
                              >
                                Ver detalle
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="pt-6 border-t border-border mt-6">
                      <button
                        type="button"
                        onClick={() => {
                          setOverviewSubTab("stats");
                          setShowStatsDrawer(false);
                        }}
                        className="w-full py-2.5 rounded-xl bg-sena-green text-white font-semibold text-xs hover:bg-sena-green/90 transition-all cursor-pointer"
                      >
                        Abrir Historial Completo
                      </button>
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* ═════════════════════════════════════════════════════════════════════════ */}
        {/* VISTA 2: ESPACIO DE ESTUDIO (TARJETA ÚNICA ADSO Y MODAL DE ESTUDIO)      */}
        {/* ═════════════════════════════════════════════════════════════════════════ */}
        {activeMainTab === "study" && (
          <div className="space-y-6">
            {/* 1. Header Informativo Institucional */}
            <div className="bg-white rounded-2xl p-6 border border-border shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shadow-2xs">
                    <BookMarked className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold text-foreground tracking-tight">
                      Diccionario Técnico SENA — {selectedDictProgram || activeProgram || "SENA"}
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Centro institucional de vocabulario técnico en inglés especializado por ficha de formación.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setIsDictModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100 transition-colors shadow-2xs"
                    title="Cambiar ficha o programa de formación"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-700" strokeWidth={1.8} />
                    <span>Cambiar Ficha ({selectedDictProgram})</span>
                  </button>
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold self-start sm:self-auto">
                    <Eye className="w-3.5 h-3.5 text-emerald-600" strokeWidth={1.8} />
                    <span>Espacio de Estudio y Práctica</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. PANTALLA PRINCIPAL: TARJETA ENCAPSULADA DEL PROGRAMA */}
            <div className="bg-white rounded-2xl border border-border shadow-sm p-6 sm:p-8 space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-6">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-bold tracking-wider uppercase px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
                      PROGRAMA DE FORMACIÓN SENA
                    </span>
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                      CEFR A1 — B2
                    </span>
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">
                    {selectedDictProgram} — Diccionario Técnico Especializado
                  </h3>
                  <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
                    Consulta el vocabulario técnico, imágenes y audios de pronunciación de tu programa de formación.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsDictModalOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors self-start md:self-auto"
                >
                  <SlidersHorizontal className="w-4 h-4 text-slate-500" />
                  <span>Explorar Otra Ficha</span>
                </button>
              </div>

              {/* Contadores del diccionario: Palabras, Imágenes y Audios */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-slate-50 border border-slate-100 rounded-xl p-4">
                  <span className="text-xs text-slate-500 font-medium block mb-1">Palabras</span>
                  <span className="text-2xl font-bold text-slate-800 font-mono">
                    {dictionaryMetrics.words}
                  </span>
                  <span className="text-[10px] text-emerald-600 block mt-0.5 font-medium">Términos disponibles</span>
                </div>
                <div className="bg-slate-50 border border-slate-100 rounded-xl p-4">
                  <span className="text-xs text-slate-500 font-medium block mb-1">Imágenes</span>
                  <span className="text-2xl font-bold text-slate-800 font-mono">
                    {dictionaryMetrics.images}
                  </span>
                  <span className="text-[10px] text-emerald-600 block mt-0.5 font-medium">Imágenes técnicas</span>
                </div>
                <div className="bg-slate-50 border border-slate-100 rounded-xl p-4">
                  <span className="text-xs text-slate-500 font-medium block mb-1">Audios</span>
                  <span className="text-2xl font-bold text-slate-800 font-mono">
                    {dictionaryMetrics.audios}
                  </span>
                  <span className="text-[10px] text-emerald-600 block mt-0.5 font-medium">Audios del diccionario</span>
                </div>
              </div>

              {/* Botonera de Acción en la Tarjeta o Estado Vacío Formal */}
              {studyTerms.length === 0 ? (
                <div className="bg-slate-50/70 rounded-2xl border border-dashed border-border p-8 sm:p-10 text-center space-y-3">
                  <BookOpen className="w-12 h-12 text-slate-400 mx-auto mb-3" strokeWidth={1.8} />
                  <h4 className="text-xl font-bold text-foreground">Diccionario en construcción</h4>
                  <p className="text-xs sm:text-sm text-muted-foreground max-w-lg mx-auto leading-relaxed">
                    Actualmente no hay términos técnicos registrados para el programa{" "}
                    <strong className="text-foreground">{selectedDictProgram}</strong>. Tu instructor cargará el vocabulario técnico próximamente.
                  </p>
                  <div className="pt-3 flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setIsDictModalOpen(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sena-green hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                      <span>Cambiar Ficha de Formación</span>
                    </button>
                    {(user?.role === "admin" || user?.role === "superadmin" || user?.role === "teacher") && (
                      <button
                        type="button"
                        onClick={() => navigate(user?.role === "teacher" ? "/teacher/dictionaries" : "/admin?tab=documents")}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-border hover:bg-muted text-foreground text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Plus className="w-4 h-4 text-sena-green" />
                        <span>Cargar Vocabulario</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-6 pt-2">
                  <div className="flex items-center justify-between gap-3 pt-2 flex-wrap">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowDictionaryModal(true)}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium px-4 py-2 rounded-xl shadow-xs transition-all flex items-center gap-2 text-xs cursor-pointer"
                      >
                        <BookOpen className="w-4 h-4" strokeWidth={1.8} />
                        <span>Modo Enfoque Pantalla Completa</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/practice?program=${activePracticeProgramSlug}&tab=grammar`)}
                        className="bg-[#00324D] hover:bg-[#004569] text-white font-medium px-3.5 py-2 rounded-xl shadow-xs transition-all flex items-center gap-1.5 text-xs cursor-pointer"
                      >
                        <span>Practicar Gramática / Matching</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/practice?program=${activePracticeProgramSlug}&tab=reading`)}
                        className="border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 font-semibold px-3.5 py-2 rounded-xl transition-all text-xs cursor-pointer"
                      >
                        Reading Técnico
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/practice?program=${activePracticeProgramSlug}&tab=writing`)}
                        className="border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold px-3.5 py-2 rounded-xl transition-all text-xs cursor-pointer"
                      >
                        Escritura Guiada
                      </button>
                    </div>

                    {(user?.role === "admin" || user?.role === "superadmin") && (
                      <button
                        type="button"
                        onClick={() => navigate("/admin?tab=documents")}
                        className="border border-emerald-600 text-emerald-700 hover:bg-emerald-50 font-medium px-4 py-2 rounded-xl transition-all flex items-center gap-1.5 text-xs shadow-2xs cursor-pointer"
                      >
                        <span>+ Agregar Término</span>
                      </button>
                    )}
                  </div>

                  {/* Barra de Filtros y Búsqueda Directa en la Página */}
                  <div className="bg-slate-50/80 dark:bg-slate-800/40 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 p-4 sm:p-5 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
                    {/* Buscador en Vivo */}
                    <div className="relative flex-1">
                      <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" strokeWidth={1.8} />
                      <input
                        type="text"
                        placeholder="Buscar por término técnico o definición (ej. Polymorphism, Database, API)..."
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        className="w-full h-12 pl-12 pr-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#39A900]/40 focus:border-[#39A900] transition-all"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery("")}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        >
                          <X className="w-5 h-5" strokeWidth={1.8} />
                        </button>
                      )}
                    </div>

                    {/* Filtro por Competencia con Contadores Dinámicos (4 Habilidades + Gramática) */}
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
                      <span className="text-xs text-slate-500 font-medium mr-1 whitespace-nowrap">Habilidad:</span>
                      {["all", "Reading", "Writing", "Listening", "Speaking", "Grammar"].map(comp => (
                        <button
                          key={comp}
                          type="button"
                          onClick={() => setSelectedCompetence(comp)}
                          className={`h-10 px-3.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                            selectedCompetence === comp
                              ? "bg-[#39A900] text-white shadow-xs font-semibold"
                              : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700"
                          }`}
                        >
                          {comp === "all" ? `Todas (${dynamicCompCounts.all || filteredTerms.length})` : `${comp} (${dynamicCompCounts[comp] || 0})`}
                        </button>
                      ))}
                    </div>

                    {/* Filtro por Nivel CEFR con Contadores Dinámicos */}
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
                      <span className="text-xs text-slate-500 font-medium mr-1 whitespace-nowrap">Nivel:</span>
                      {["all", "A1", "A2", "B1", "B2"].map(lvl => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setSelectedLevel(lvl)}
                          className={`h-10 px-3.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                            selectedLevel === lvl
                              ? "bg-[#39A900] text-white shadow-xs font-semibold"
                              : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700"
                          }`}
                        >
                          {lvl === "all" ? `Todos (${dynamicLevelCounts.all || filteredTerms.length})` : `${lvl} (${dynamicLevelCounts[lvl] || 0})`}
                        </button>
                      ))}

                      {(selectedLevel !== "all" || selectedCompetence !== "all" || selectedLetter !== "all" || searchQuery) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedLevel("all");
                            setSelectedCompetence("all");
                            setSelectedLetter("all");
                            setSearchQuery("");
                          }}
                          className="ml-2 text-xs text-rose-600 hover:underline flex items-center gap-1 font-medium whitespace-nowrap cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.8} />
                          Restablecer
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Índice Alfabético A–Z */}
                  {availableLetters.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 bg-white dark:bg-slate-900/60 px-4 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">A–Z:</span>
                      <button
                        type="button"
                        onClick={() => setSelectedLetter("all")}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          selectedLetter === "all"
                            ? "bg-[#39A900] text-white"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                        }`}
                      >
                        Todas
                      </button>
                      {availableLetters.map((letter) => (
                        <button
                          key={letter}
                          type="button"
                          onClick={() => setSelectedLetter(selectedLetter === letter ? "all" : letter)}
                          className={`w-7 h-7 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center ${
                            selectedLetter === letter
                              ? "bg-[#00324D] text-white"
                              : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-emerald-50 hover:text-emerald-700 border border-slate-200/70 dark:border-slate-700"
                          }`}
                        >
                          {letter}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Cuadrícula de Términos Directamente Visible */}
                  {filteredTerms.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                      {filteredTerms.map((term, index) => {
                        const termKey = term.wordId || term.name;
                        return (
                          <StudentVocabCard
                            key={term.id || `${termKey}-${index}`}
                            term={term}
                            index={index}
                            isPlaying={playingTermId === termKey}
                            isListening={listeningTerm === termKey}
                            feedback={speechFeedback[termKey]}
                            isAudioUnavailable={Boolean(audioErrorMap[termKey])}
                            onPlayPronunciation={handlePlayPronunciation}
                            onVoicePractice={handleVoicePractice}
                            onOpenLightbox={(t) => setSelectedLightboxDoc(t)}
                          />
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-center py-16 bg-white rounded-2xl border border-border p-8 shadow-xs space-y-3 max-w-lg mx-auto my-8">
                      <BookOpen className="w-12 h-12 text-muted-foreground/40 mx-auto" strokeWidth={1.8} />
                      <h4 className="font-bold text-foreground text-base">No se encontraron términos</h4>
                      <p className="text-xs text-muted-foreground max-w-md mx-auto">
                        No hay términos que coincidan con la búsqueda o filtros seleccionados en este momento.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 3. MODAL DESACOPLADO AMPLIO DE VOCABULARIO (max-w-7xl max-h-[92vh]) */}
            <AnimatePresence>
              {showDictionaryModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    className="max-w-7xl w-full max-h-[92vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden"
                  >
                    {/* Barra Superior Fija del Modal */}
                    <div className="p-5 sm:p-6 border-b border-border bg-white flex flex-col gap-4 sticky top-0 z-10 shadow-xs">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shadow-2xs">
                            <BookOpen className="w-5 h-5" strokeWidth={1.8} />
                          </div>
                          <div>
                            <h3 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                              Vocabulario Técnico {selectedDictProgram || activeProgram || "SENA"} — {filteredTerms.length === studyTerms.length ? `${studyTerms.length} Términos` : `${filteredTerms.length} de ${studyTerms.length} Términos`}
                            </h3>
                            <p className="text-xs text-slate-500">
                              Explorador multimedia de pronunciación nativa, conceptos técnicos y recursos gráficos
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowDictionaryModal(false)}
                          className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                          title="Cerrar diccionario"
                        >
                          <X className="w-6 h-6" strokeWidth={1.8} />
                        </button>
                      </div>

                      {/* Filtros: Buscador en Vivo, Filtro por Asignatura y Nivel CEFR */}
                      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 pt-1">
                        {/* Buscador en Vivo */}
                        <div className="relative flex-1">
                          <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" strokeWidth={1.8} />
                          <input
                            type="text"
                            placeholder="Buscar por término técnico o definición (ej. Polymorphism, Database, API)..."
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            className="w-full h-12 pl-12 pr-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#39A900]/40 focus:border-[#39A900] transition-all"
                          />
                          {searchQuery && (
                            <button
                              type="button"
                              onClick={() => setSearchQuery("")}
                              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                            >
                              <X className="w-5 h-5" strokeWidth={1.8} />
                            </button>
                          )}
                        </div>

                        {/* Filtro por Competencia Lingüística con Contadores Dinámicos */}
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
                          <span className="text-xs text-slate-500 font-medium mr-1 whitespace-nowrap">Habilidad:</span>
                          {["all", "Speaking", "Writing", "Grammar", "Reading"].map(comp => (
                            <button
                              key={comp}
                              type="button"
                              onClick={() => setSelectedCompetence(comp)}
                              className={`h-10 px-3.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                                selectedCompetence === comp
                                  ? "bg-[#39A900] text-white shadow-xs font-semibold"
                                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700"
                              }`}
                            >
                              {comp === "all" ? `Todas (${dynamicCompCounts.all || filteredTerms.length})` : `${comp} (${dynamicCompCounts[comp] || 0})`}
                            </button>
                          ))}
                        </div>

                        {/* Filtro por Nivel CEFR con Contadores Dinámicos */}
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
                          <span className="text-xs text-slate-500 font-medium mr-1 whitespace-nowrap">Nivel:</span>
                          {["all", "A1", "A2", "B1", "B2"].map(lvl => (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => setSelectedLevel(lvl)}
                              className={`h-10 px-3.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                                selectedLevel === lvl
                                  ? "bg-[#39A900] text-white shadow-xs font-semibold"
                                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700"
                              }`}
                            >
                              {lvl === "all" ? `Todos (${dynamicLevelCounts.all || filteredTerms.length})` : `${lvl} (${dynamicLevelCounts[lvl] || 0})`}
                            </button>
                          ))}

                          {(selectedLevel !== "all" || selectedCompetence !== "all" || searchQuery) && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedLevel("all");
                                setSelectedCompetence("all");
                                setSearchQuery("");
                              }}
                              className="ml-2 text-xs text-rose-600 hover:underline flex items-center gap-1 font-medium whitespace-nowrap cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.8} />
                              Restablecer
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Cuerpo del Modal: Grid Responsivo con scroll vertical */}
                    <div className="overflow-y-auto p-6 flex-1 bg-slate-50/50 space-y-5">
                      {/* Contadores del diccionario en el modal */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-xs">
                          <span className="text-[11px] text-slate-500 font-medium block">Palabras</span>
                          <span className="text-xl font-bold text-slate-800 dark:text-white font-mono">
                            {dictionaryMetrics.words}
                          </span>
                          <span className="text-[10px] text-emerald-600 block font-medium">Términos disponibles</span>
                        </div>
                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-xs">
                          <span className="text-[11px] text-slate-500 font-medium block">Imágenes</span>
                          <span className="text-xl font-bold text-slate-800 dark:text-white font-mono">
                            {dictionaryMetrics.images}
                          </span>
                          <span className="text-[10px] text-emerald-600 block font-medium">Imágenes técnicas</span>
                        </div>
                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-xs">
                          <span className="text-[11px] text-slate-500 font-medium block">Audios</span>
                          <span className="text-xl font-bold text-slate-800 dark:text-white font-mono">
                            {dictionaryMetrics.audios}
                          </span>
                          <span className="text-[10px] text-emerald-600 block font-medium">Audios del diccionario</span>
                        </div>
                      </div>

                      {studyTerms.length === 0 ? (
                        <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-border p-8 shadow-xs space-y-3 max-w-lg mx-auto my-8">
                          <BookOpen className="w-12 h-12 text-slate-400 mx-auto mb-3" strokeWidth={1.8} />
                          <h4 className="font-bold text-foreground text-lg">Diccionario en construcción</h4>
                          <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">
                            No hay un diccionario asignado a tu ficha actualmente. El examen y el vocabulario estarán disponibles una vez tu instructor asigne el contenido a la ficha{" "}
                            <strong className="text-foreground">{selectedDictProgram}</strong>.
                          </p>
                        </div>
                      ) : filteredTerms.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                          {filteredTerms.map((term, index) => {
                            const termKey = term.wordId || term.name;
                            return (
                              <StudentVocabCard
                                key={term.id || `${termKey}-${index}`}
                                term={term}
                                index={index}
                                isPlaying={playingTermId === termKey}
                                isListening={listeningTerm === termKey}
                                feedback={speechFeedback[termKey]}
                                isAudioUnavailable={Boolean(audioErrorMap[termKey])}
                                onPlayPronunciation={handlePlayPronunciation}
                                onVoicePractice={handleVoicePractice}
                                onOpenLightbox={(t) => setSelectedLightboxDoc(t)}
                              />
                            );
                          })}
                        </div>
                      ) : (
                        <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-8 shadow-xs space-y-4 max-w-lg mx-auto my-8">
                          <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto text-slate-400">
                            <BookOpen className="w-7 h-7" strokeWidth={1.8} />
                          </div>
                          <div>
                            <h4 className="font-bold text-slate-900 dark:text-white text-lg">No se encontraron términos para estos filtros</h4>
                            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed mt-1">
                              No hay términos técnicos que coincidan con la combinación actual de búsqueda, habilidad o nivel CEFR.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedLevel("all");
                              setSelectedCompetence("all");
                              setSearchQuery("");
                            }}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold transition-all inline-flex items-center gap-2 cursor-pointer shadow-xs"
                          >
                            <RotateCcw className="w-4 h-4" strokeWidth={1.8} />
                            <span>Restablecer Filtros</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </motion.div>
                </div>
              )}
            </AnimatePresence>
          </div>
        )}
      </main>

      {/* Modal de Detalle de Prueba Histórica */}
      {/* Modal de Detalle de Prueba Histórica y Auditoría Pedagógica */}
      {selectedTest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs px-4 py-6">
          <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-border bg-white p-6 sm:p-7 shadow-2xl">
            <button
              type="button"
              onClick={() => setSelectedTest(null)}
              className="absolute right-4 top-4 rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
              aria-label="Cerrar detalle de prueba"
            >
              <X className="h-5 w-5" strokeWidth={1.8} />
            </button>

            <div className="mb-5 pr-10">
              <h3 className="text-xl font-bold leading-none text-foreground">Detalle y Auditoría de la Evaluación</h3>
              <p className="mt-2 text-xs text-muted-foreground">
                Información de desempeño, desglose pregunta a pregunta y retroalimentación del instructor.
              </p>
            </div>

            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-border p-3.5 bg-muted/20">
                  <p className="text-xs text-muted-foreground">Nivel</p>
                  <p className="text-2xl font-black text-sena-green">{selectedTest.level}</p>
                </div>
                <div className="rounded-xl border border-border p-3.5 bg-muted/20">
                  <p className="text-xs text-muted-foreground">Puntuación</p>
                  <p className="text-2xl font-black text-foreground">{selectedTest.score}%</p>
                </div>
                <div className="rounded-xl border border-border p-3.5 bg-muted/20">
                  <p className="text-xs text-muted-foreground">Aciertos</p>
                  <p className="font-bold text-foreground text-lg">
                    {selectedTest.correctAnswers}/{selectedTest.totalQuestions}
                  </p>
                </div>
                <div className="rounded-xl border border-border p-3.5 bg-muted/20">
                  <p className="text-xs text-muted-foreground">Tiempo</p>
                  <p className="font-bold text-foreground text-lg">{selectedTest.duration}</p>
                </div>
              </div>

              <div className="rounded-xl border border-border p-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-sena-blue" strokeWidth={1.8} />
                  <p className="text-xs font-medium text-foreground">Fecha de presentación</p>
                </div>
                <p className="text-xs font-semibold text-muted-foreground">{selectedTest.date}</p>
              </div>

              {selectedTest.competencyScores && (
                <div className="rounded-xl border border-border p-4 bg-muted/15">
                  <p className="text-xs font-bold text-foreground mb-2.5">
                    Desglose por Habilidades (Listening, Speaking, Writing, Reading y Grammar)
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {(["Listening", "Speaking", "Writing", "Reading", "Grammar"] as const).map((skill) => {
                      const val = selectedTest.competencyScores?.[skill] ?? 0;
                      const barColor =
                        val >= 70 ? "bg-sena-green" : val >= 50 ? "bg-amber-500" : "bg-rose-500";
                      return (
                        <div key={skill} className="rounded-lg bg-white border border-border p-2.5">
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="font-semibold text-slate-700">{skill}</span>
                            <span className="font-bold text-foreground">{val}%</span>
                          </div>
                          <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                            <div className={`h-full ${barColor}`} style={{ width: `${Math.min(Math.max(val, 0), 100)}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Desglose Pedagógico Pregunta a Pregunta */}
              <div className="rounded-2xl border border-border p-4 bg-slate-50/50 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-foreground">Auditoría Pedagógica de Preguntas</h4>
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {selectedTest.answers?.length || selectedTest.totalQuestions || 0} reactivos
                  </span>
                </div>

                {selectedTest.answers && selectedTest.answers.length > 0 ? (
                  <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                    {selectedTest.answers.map((ans, idx) => (
                      <QuestionAuditCard
                        key={(ans as any).question_id || ans.questionId || idx}
                        item={ans as any}
                        index={idx}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="p-4 bg-white rounded-xl text-center text-xs text-muted-foreground border border-dashed border-border">
                    Esta evaluación preliminar no registra desglose individual de preguntas.
                  </p>
                )}
              </div>

              {/* Retroalimentación del Instructor */}
              <div className="rounded-xl bg-muted/40 p-4 border border-border">
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-sena-blue" strokeWidth={1.8} />
                    <p className="text-xs font-bold text-foreground">Retroalimentación del Instructor</p>
                  </div>
                  {isInstructor && (
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-sena-green/10 text-sena-green">
                      Rol Instructor
                    </span>
                  )}
                </div>

                {isInstructor ? (
                  <div className="space-y-2.5 mt-2">
                    <textarea
                      value={editingFeedback}
                      onChange={(e) => setEditingFeedback(e.target.value)}
                      placeholder="Escribe tus observaciones y recomendaciones pedagógicas para el aprendiz..."
                      rows={3}
                      className="w-full text-xs p-3 bg-white rounded-lg border border-border focus:ring-2 focus:ring-sena-green/40 focus:outline-none resize-none transition-all placeholder:text-muted-foreground"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleSaveModalFeedback}
                        disabled={isSavingFeedback}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-sena-green hover:bg-emerald-700 text-white font-semibold text-xs rounded-lg shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle className="w-3.5 h-3.5" />
                        <span>{isSavingFeedback ? "Guardando..." : "Guardar Retroalimentación"}</span>
                      </button>
                    </div>
                  </div>
                ) : selectedTest.feedback ? (
                  <p className="whitespace-pre-line text-xs text-muted-foreground leading-relaxed mt-1">
                    {selectedTest.feedback}
                  </p>
                ) : (
                  <div className="flex items-center gap-2 text-muted-foreground text-xs py-2 mt-1">
                    <Clock className="w-4 h-4 text-slate-400 shrink-0" strokeWidth={1.8} />
                    <span>Pendiente de retroalimentación por parte del instructor asignado.</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══ Modal: Visor de Imágenes Lightbox HD en Pantalla Completa ══ */}
      <AnimatePresence>
        {selectedLightboxDoc && (
          <ImageLightboxModal
            item={selectedLightboxDoc}
            onClose={() => setSelectedLightboxDoc(null)}
          />
        )}
      </AnimatePresence>

      {/* ══ Modal: Selección / Confirmación de Ficha para Diccionario Técnico ══ */}
      <DictionaryProgramModal
        isOpen={isDictModalOpen}
        onClose={() => setIsDictModalOpen(false)}
        activeProgram={selectedDictProgram}
        enrolledPrograms={enrolledPrograms}
        onSelectProgram={(program) => {
          setSelectedDictProgram(program);
          handleProgramSwitch(program);
          setActiveMainTab("study");
        }}
      />
    </div>
  );
}

export default DashboardPage;
