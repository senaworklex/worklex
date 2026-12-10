// frontend/src/pages/AdminDashboard.tsx
import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Users, Upload, FileText, Trash2, Plus, Search,
  BarChart3, BookOpen, Settings, X, Clock,
  Check, Filter, Eye, EyeOff, KeyRound, Copy, ToggleLeft, ToggleRight,
  FolderOpen, ZoomIn, Play, Pause, Music, Video,
  Volume2, Film, TrendingUp, PieChart, Activity, Calendar,
  Award, Target, Zap, ChevronUp, ChevronDown, RefreshCw,
  Shield, LogOut,
  Edit,
  Mic, PenTool, Languages, BookMarked, Image as ImageIcon, Layers, RotateCcw,
  Code, MoreVertical, GraduationCap, SlidersHorizontal,
  Bell, Inbox, CheckCircle2, AlertTriangle, ArrowRight, Sparkles, Headphones, ExternalLink, UserCheck, UserX, Pencil, ChevronLeft, ChevronRight,
  LifeBuoy,
} from "lucide-react";
import {
  User, UserPermissions, getDefaultPermissions,
  Document, Subject, senaPrograms,
} from "../data/users";
import { questions } from "../data";
import * as api from "../services/api";
import { useAuth } from "../context/AuthContext";
import { UserAccountMenu } from "../components/UserAccountMenu";
import { toast } from "../components/Toast";
import {
  AreaChart, Area, BarChart, Bar, PieChart as RechartsPie, Pie, Cell,
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
} from "recharts";
import { resolveMediaUrl } from "../services/api";
import { ImageLightboxModal, LightboxDocItem } from "../components/ImageLightboxModal";
import { BrandLogo } from "../components/BrandLogo";
import { IconSettings, IconCode, IconMovie, IconVolume, IconPlayerPause } from "@tabler/icons-react";

// ─── Tipos de archivo ─────────────────────────────────────────────────────────
type FileCategory = "document" | "audio" | "video" | "image";

function getFileCategory(filename: string): FileCategory {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  if (["jpg", "jpeg", "png", "gif", "webp", "svg"].includes(ext)) return "image";
  if (["mp3", "wav", "ogg", "flac", "aac", "m4a", "webm"].includes(ext)) return "audio";
  if (["mp4", "mov", "avi", "mkv", "ogv", "3gp"].includes(ext)) return "video";
  return "document";
}

const ACCEPT_ALL = ".pdf,.doc,.docx,.txt,.xlsx,.mp3,.wav,.ogg,.flac,.aac,.m4a,.mp4,.mov,.avi,.mkv,.webm,.jpg,.jpeg,.png,.webp";

function categoryMeta(cat: FileCategory) {
  switch (cat) {
    case "audio": return { icon: Music, bg: "bg-purple-100", text: "text-purple-600", label: "Audio" };
    case "video": return { icon: Film, bg: "bg-sena-blue/10", text: "text-sena-blue", label: "Video" };
    case "image": return { icon: ImageIcon, bg: "bg-emerald-100", text: "text-emerald-700", label: "Imagen" };
    default:      return { icon: FileText, bg: "bg-slate-100", text: "text-slate-700", label: "Doc" };
  }
}

// ─── Funciones Auxiliares de Formato de Programa SENA ──────────────────────
export function getProgramTitle(termProg?: string, selected?: string) {
  const p = (termProg || selected || '').toLowerCase();
  if (p.includes('mecanic') || p.includes('mecánica')) return 'Mecánica Industrial';
  if (p.includes('multi') || p.includes('multimedia')) return 'Producción Multimedia';
  return 'ADSO';
};

export function formatProgramName(programName?: string, selected?: string) {
  const p = (programName || selected || '').toLowerCase();
  if (p.includes('mecanic') || p.includes('mecánica')) return 'Mecánica Industrial';
  if (p.includes('multi') || p.includes('multimedia')) return 'Producción Multimedia';
  if (p.includes('adso') || p.includes('software')) return 'ADSO';
  return programName || selected || 'Formación Técnica';
};

export function getProgramDisplayName(programName?: string) {
  return getProgramTitle(programName);
};


export const SENA_OFFICIAL_PROGRAMS = [
  "Análisis y Desarrollo de Software (ADSO)",
  "Programación para Analítica de Datos",
  "Mecánica Industrial",
  "Redes y Telecomunicaciones",
  "Producción Multimedia",
  "Seguridad Informática",
  "Automatización Industrial",
  "Gestión Empresarial",
  "Diseño Gráfico",
];

const TICKET_PAGE_SIZE = 8;

// ─── Tipos ───────────────────────────────────────────────────────────────────
type TabType = "overview" | "tickets" | "users" | "documents" | "subjects" | "analytics";
type ExtendedDocument = Document & {
  objectUrl?: string;
  category?: FileCategory;
  definition?: string;
  synonyms?: string;
  level?: string;
  competence?: string;
  audioUrl?: string;
  videoUrl?: string;
  imageUrl?: string;
};

// ─── Etiquetas de rol para mostrar ───────────────────────────────────────────
const ROLE_LABELS: Record<string, string> = {
  superadmin: "SuperAdministrador",
  admin: "Administrador",
  teacher: "Instructor",
  student: "Aprendiz",
};

const ROLE_COLORS: Record<string, string> = {
  superadmin: "bg-purple-100 text-purple-700",
  admin: "bg-destructive/10 text-destructive",
  teacher: "bg-sena-blue/10 text-sena-blue",
  student: "bg-sena-green/10 text-sena-green",
};

const ROLE_TO_BACKEND: Record<string, "ADMIN" | "APRENDIZ" | "INSTRUCTOR"> = {
  admin: "ADMIN",
  teacher: "INSTRUCTOR",
  student: "APRENDIZ",
};

const PASS_THRESHOLD: Record<string, number> = {
  A1: 60,
  A2: 60,
  B1: 65,
  B2: 70,
};

const MONTH_LABELS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

function isPassingResult(result: api.ApiTestResult) {
  return result.score >= (PASS_THRESHOLD[result.level] ?? 60);
}

function toValidDate(value?: string) {
  const date = value ? new Date(value) : new Date();
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

// ─── Las 4 Competencias Lingüísticas Oficiales del Marco CEFR ────────────────
export interface CEFRSkillDefinition {
  id: "Reading" | "Listening" | "Writing" | "Speaking";
  name: string;
  nameEn: string;
  code: string;
  icon: any;
  color: string;
  badgeBg: string;
  badgeText: string;
  borderClass: string;
  weightPercentage: number;
  status: "Activa" | "Configurable";
  description: string;
  evaluationMode: string;
  levels: string[];
  learningOutcomes: string[];
  matches: (doc: any) => boolean;
}

export const SYSTEM_COMPETENCIAS: CEFRSkillDefinition[] = [
  {
    id: "Reading",
    name: "Comprensión Lectora",
    nameEn: "Reading Comprehension",
    code: "CEFR-RDG",
    icon: BookOpen,
    color: "#0284c7",
    badgeBg: "bg-sky-50 text-sky-700 border-sky-200",
    badgeText: "text-sky-700",
    borderClass: "border-sky-500",
    weightPercentage: 25,
    status: "Activa",
    description: "Comprensión e interpretación de especificaciones técnicas, requerimientos de software, arquitecturas, lectura crítica y léxico profesional en contexto.",
    evaluationMode: "Preguntas de lectura contextualizada, análisis de requerimientos funcionales y selección múltiple objetiva.",
    levels: ["A1", "A2", "B1", "B2"],
    learningOutcomes: [
      "Interpretar documentación y especificaciones técnicas en inglés según requerimientos.",
      "Identificar terminología técnica y extraer ideas principales en manuales de arquitectura.",
    ],
    matches: (doc: any) => {
      const comp = (doc.competence || "").toLowerCase();
      return comp === "reading" || comp === "lectura" || comp === "grammar";
    },
  },
  {
    id: "Listening",
    name: "Comprensión Auditiva",
    nameEn: "Listening Comprehension",
    code: "CEFR-LSN",
    icon: Headphones,
    color: "#7c3aed",
    badgeBg: "bg-purple-50 text-purple-700 border-purple-200",
    badgeText: "text-purple-700",
    borderClass: "border-purple-500",
    weightPercentage: 25,
    status: "Activa",
    description: "Discriminación auditiva y comprensión de instrucciones operativas, audios de pronunciación nativa, daily meetings y diálogos laborales en entornos globales.",
    evaluationMode: "Pistas de audio nativo con alta fidelidad en streaming, transcripción guiada y reactivos de escucha.",
    levels: ["A1", "A2", "B1", "B2"],
    learningOutcomes: [
      "Comprender la idea general y detalles operacionales en conversaciones técnicas en inglés.",
      "Identificar indicaciones habladas de clientes e instructores en ceremonias ágiles.",
    ],
    matches: (doc: any) => {
      const comp = (doc.competence || "").toLowerCase();
      return comp === "listening" || comp === "auditiva" || Boolean(doc.audio || doc.audioUrl);
    },
  },
  {
    id: "Writing",
    name: "Expresión Escrita",
    nameEn: "Written Production",
    code: "CEFR-WRT",
    icon: PenTool,
    color: "#059669",
    badgeBg: "bg-emerald-50 text-emerald-700 border-emerald-200",
    badgeText: "text-emerald-700",
    borderClass: "border-emerald-500",
    weightPercentage: 25,
    status: "Activa",
    description: "Redacción de reportes técnicos, correos institucionales, tickets de soporte, sintaxis gramatical formal y coherencia textual en inglés profesional.",
    evaluationMode: "Producción de texto corto, respuestas abiertas técnicas, validación gramatical y criterios de coherencia.",
    levels: ["A1", "A2", "B1", "B2"],
    learningOutcomes: [
      "Redactar mensajes, correos institucionales y reportes de incidentes en inglés técnico.",
      "Estructurar oraciones con corrección sintáctica y vocabulario especializado en TI.",
    ],
    matches: (doc: any) => {
      const comp = (doc.competence || "").toLowerCase();
      return comp === "writing" || comp === "escritura" || comp === "redaccion";
    },
  },
  {
    id: "Speaking",
    name: "Expresión Oral",
    nameEn: "Spoken Production",
    code: "CEFR-SPK",
    icon: Mic,
    color: "#d97706",
    badgeBg: "bg-amber-50 text-amber-700 border-amber-200",
    badgeText: "text-amber-700",
    borderClass: "border-amber-500",
    weightPercentage: 25,
    status: "Activa",
    description: "Producción fonética en tiempo real, pronunciación de léxico técnico, fluidez oral y reconocimiento de voz nativo en contexto laboral.",
    evaluationMode: "Grabación en vivo con Web Speech API, evaluación de precisión fonética al 100% y comparación acústica.",
    levels: ["A1", "A2", "B1", "B2"],
    learningOutcomes: [
      "Pronunciar términos técnicos y vocabulario de software con precisión fonética adecuada.",
      "Participar oralmente en conversaciones profesionales y presentaciones breves de proyectos.",
    ],
    matches: (doc: any) => {
      const comp = (doc.competence || "").toLowerCase();
      return comp === "speaking" || comp === "oral" || comp === "pronunciacion";
    },
  },
];

export const SYSTEM_ASIGNATURAS = SYSTEM_COMPETENCIAS;

// Helper para matching exacto / flexible de programas SENA
export function matchesSelectedProgram(docProgram?: string, targetProgram?: string): boolean {
  if (!targetProgram || targetProgram === "ALL") return true;
  const dp = (docProgram || "").trim().toLowerCase();
  const tp = targetProgram.trim().toLowerCase();

  // Si el objetivo es ADSO (Análisis y Desarrollo de Software)
  const isAdsoT = tp.includes("adso") || tp.includes("software");
  const isAdsoD = dp.includes("adso") || dp.includes("software");
  if (isAdsoT && isAdsoD) return true;

  // Si el objetivo es Mecánica Industrial
  const isMecT = tp.includes("mecanic") || tp.includes("mecánica");
  const isMecD = dp.includes("mecanic") || dp.includes("mecánica");
  if (isMecT && isMecD) return true;

  // Si el objetivo es Producción Multimedia
  const isMultiT = tp.includes("multi") || tp.includes("multimedia");
  const isMultiD = dp.includes("multi") || dp.includes("multimedia");
  if (isMultiT && isMultiD) return true;

  const fichaTarget = tp.match(/\d{6,8}/);
  const fichaDoc = dp.match(/\d{6,8}/);
  if (fichaTarget && fichaDoc && fichaTarget[0] === fichaDoc[0]) {
    return true;
  }

  // Fallback si no tiene programa explícito y el target es ADSO
  if (!dp && isAdsoT) return true;

  return dp === tp || dp.includes(tp) || tp.includes(dp);
}


// ─── Reproductores inline ─────────────────────────────────────────────────────
function AudioPlayer({ src, name }: { src: string; name: string }) {
  const [playing, setPlaying] = useState(false);
  const ref = useRef<HTMLAudioElement>(null);
  const toggle = () => {
    if (!ref.current) return;
    playing ? ref.current.pause() : ref.current.play();
    setPlaying(!playing);
  };
  return (
    <div className="mt-3 flex items-center gap-3 bg-purple-50 rounded-xl px-4 py-3">
      <audio ref={ref} src={resolveMediaUrl(src)} onEnded={() => setPlaying(false)} />
      <button onClick={toggle} className="w-9 h-9 bg-purple-600 text-white rounded-full flex items-center justify-center hover:bg-purple-700 transition-colors flex-shrink-0">
        {playing ? <Pause className="w-4 h-4" strokeWidth={1.8} /> : <Play className="w-4 h-4 ml-0.5" strokeWidth={1.8} />}
      </button>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium text-purple-700 truncate">{name}</p>
        <div className="flex items-center gap-1 mt-1">
          <Volume2 className="w-3 h-3 text-purple-400" strokeWidth={1.8} />
          <p className="text-xs text-purple-400">{playing ? "Reproduciendo..." : "Pausado"}</p>
        </div>
      </div>
    </div>
  );
}

function VideoPlayer({ src, name }: { src: string; name: string }) {
  const [playing, setPlaying] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  const toggle = () => {
    if (!ref.current) return;
    playing ? ref.current.pause() : ref.current.play();
    setPlaying(!playing);
  };
  return (
    <div className="mt-3 rounded-xl overflow-hidden border border-sena-blue/20">
      <div className="relative bg-gray-900 aspect-video">
        <video ref={ref} src={resolveMediaUrl(src)} className="w-full h-full object-contain" onEnded={() => setPlaying(false)} />
        {!playing && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/30">
            <button onClick={toggle} className="w-12 h-12 bg-white/90 text-sena-blue rounded-full flex items-center justify-center hover:bg-white transition-colors shadow-lg">
              <Play className="w-6 h-6 ml-0.5" strokeWidth={1.8} />
            </button>
          </div>
        )}
        {playing && (
          <button onClick={toggle} className="absolute bottom-2 right-2 w-8 h-8 bg-black/60 text-white rounded-full flex items-center justify-center hover:bg-black/80 transition-colors">
            <Pause className="w-4 h-4" strokeWidth={1.8} />
          </button>
        )}
      </div>
      <div className="px-3 py-2 bg-sena-blue/5 flex items-center gap-2">
        <Video className="w-3.5 h-3.5 text-sena-blue" strokeWidth={1.8} />
        <p className="text-xs font-medium text-sena-blue truncate">{name}</p>
      </div>
    </div>
  );
}

// ─── VocabCard (Flashcard Encapsulada para Diccionario Técnico Multi-Programa) ────────
function VocabCard({
  doc,
  selectedProgram,
  onDelete,
  onEdit,
  onOpenLightbox,
  userRole = "admin",
}: {
  doc: Document & {
    objectUrl?: string;
    category?: FileCategory;
    definition?: string;
    synonyms?: string;
    level?: string;
    competence?: string;
    image?: string;
    audio?: string;
    imageUrl?: string;
    audioUrl?: string;
    subjectId?: string;
    subjectName?: string;
    program?: string;
    uploadedAt?: string | null;
  };
  selectedProgram?: string;
  subjects?: Subject[];
  onDelete?: (id: string) => void;
  onEdit?: (doc: any) => void;
  onAssign?: (id: string, subjectId: string) => void;
  onOpenLightbox?: (doc: any) => void;
  userRole?: string;
}) {
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [imgError, setImgError] = useState(false);
  const vocabAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (vocabAudioRef.current) {
        vocabAudioRef.current.pause();
        vocabAudioRef.current = null;
      }
    };
  }, []);

  const wordName = doc.name;
  const level = (doc.level || "A1").toUpperCase();
  const competence = doc.competence || doc.subjectId || "Speaking";

  // Identificación del programa e icono de especialidad Tabler
  const progLower = (doc.program || selectedProgram || '').toLowerCase();
  const isMecanica = progLower.includes('mecanic') || progLower.includes('mecánica');
  const isMultimedia = progLower.includes('multi') || progLower.includes('multimedia');

  const SpecialtyIcon = isMecanica ? IconSettings : isMultimedia ? IconMovie : IconCode;
  const initialLetter = (wordName || 'T').charAt(0).toUpperCase();

  // Badges por Nivel CEFR (Tonos sobrios)
  const levelColors: Record<string, string> = {
    A1: "bg-emerald-50 text-emerald-700 border-emerald-200",
    A2: "bg-teal-50 text-teal-700 border-teal-200",
    B1: "bg-blue-50 text-blue-700 border-blue-200",
    B2: "bg-indigo-50 text-indigo-700 border-indigo-200",
  };
  const levelBadge = levelColors[level] || "bg-emerald-50 text-emerald-700 border-emerald-200";

  // Badges por Competencia Lingüística
  const compColors: Record<string, string> = {
    Speaking: "bg-cyan-50 text-cyan-700 border-cyan-200",
    Writing: "bg-rose-50 text-rose-700 border-rose-200",
    Grammar: "bg-purple-50 text-purple-700 border-purple-200",
    Listening: "bg-sky-50 text-sky-700 border-sky-200",
    Reading: "bg-amber-50 text-amber-700 border-amber-200",
  };
  const compBadge = compColors[competence] || "bg-purple-50 text-purple-700 border-purple-200";

  // Resolución de ruta de imagen (proxy de Django a MinIO)
  const rawImage = doc.image || (doc.imageUrl ? doc.imageUrl.replace(/^\/api\/media\/dictionary-images\//, '') : `${wordName.toLowerCase().replace(/\s+/g, '_')}.png`);
  const cleanImageKey = rawImage.replace(/^\/api\/media\/dictionary-images\//, '');
  const imageSrc = `/api/media/dictionary-images/${cleanImageKey}`;

  // Reproducción de audio interactiva en un clic con soporte para pausar
  const handlePlayAudio = () => {
    if (isPlayingAudio) {
      if (vocabAudioRef.current) {
        vocabAudioRef.current.pause();
        vocabAudioRef.current.currentTime = 0;
        vocabAudioRef.current = null;
      }
      setIsPlayingAudio(false);
      return;
    }

    const rawAudio = doc.audio || (doc.audioUrl ? doc.audioUrl.replace(/^\/api\/media\/dictionary-audios\//, '') : `${wordName.toLowerCase().replace(/\s+/g, '_')}.mp3`);
    const cleanAudioKey = rawAudio.replace(/^\/api\/media\/dictionary-audios\//, '');
    const audioUrl = `/api/media/dictionary-audios/${cleanAudioKey}`;

    api.hasRealMinioAudio(audioUrl).then((exists) => {
      if (!exists) {
        setIsPlayingAudio(false);
        return;
      }
      setIsPlayingAudio(true);
      const audio = new Audio(audioUrl);
      audio.loop = false;
      vocabAudioRef.current = audio;
      audio.onended = () => {
        vocabAudioRef.current = null;
        setIsPlayingAudio(false);
      };
      audio.onerror = () => {
        vocabAudioRef.current = null;
        setIsPlayingAudio(false);
      };
      audio.play().catch(() => {
        vocabAudioRef.current = null;
        setIsPlayingAudio(false);
      });
    });
  };

  const isAdmin = userRole === "admin" || userRole === "superadmin";

  return (
    <div className="bg-white rounded-2xl border border-border shadow-xs hover:shadow-md hover:border-emerald-500/40 transition-all flex flex-col justify-between overflow-hidden relative group">
      <div>
        {/* Elemento 1: Imagen con Fallback Resiliente ante 404 de MinIO */}
        <div className="w-full h-44 bg-slate-50 rounded-t-xl overflow-hidden relative border-b border-slate-100 flex items-center justify-center">
          {!imgError && imageSrc ? (
            <img
              src={api.resolveOptimizedImageUrl(imageSrc, 480)}
              alt={wordName}
              loading="lazy"
              decoding="async"
              onError={() => setImgError(true)}
              onClick={() => onOpenLightbox && onOpenLightbox(doc)}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105 cursor-pointer"
            />
          ) : (
            <div className={`w-full h-full flex flex-col items-center justify-center gap-2 p-4 text-center select-none ${
              isMecanica ? "bg-amber-50 text-amber-700" : isMultimedia ? "bg-indigo-50 text-indigo-700" : "bg-emerald-50 text-emerald-700"
            }`}>
              <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex items-center justify-center">
                <SpecialtyIcon size={24} stroke={1.8} className={isMecanica ? "text-amber-600" : isMultimedia ? "text-purple-600" : "text-emerald-600"} />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-md bg-slate-200/80 text-slate-700 font-bold text-[11px] flex items-center justify-center font-mono">
                  {initialLetter}
                </span>
                <span className="text-xs font-semibold text-slate-600 truncate max-w-[140px]">
                  {wordName}
                </span>
              </div>
            </div>
          )}

          {/* Hover Zoom para Lightbox si la imagen cargó correctamente */}
          {!imgError && imageSrc && onOpenLightbox && (
            <div
              onClick={() => onOpenLightbox(doc)}
              className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer pointer-events-none"
              title="Clic para ampliar imagen"
            >
              <div className="w-9 h-9 rounded-full bg-white/95 text-slate-800 flex items-center justify-center shadow-lg backdrop-blur-xs transform scale-90 group-hover:scale-100 transition-transform">
                <ZoomIn className="w-4 h-4 text-emerald-700" strokeWidth={1.8} />
              </div>
            </div>
          )}

          {/* Badges Flotantes: Nivel CEFR y Competencia Lingüística */}
          <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 z-10 pointer-events-none">
            <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border shadow-xs ${levelBadge}`}>
              {level}
            </span>
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border shadow-xs inline-flex items-center gap-1 ${compBadge}`}>
              {competence === "Speaking" && <Mic className="w-3 h-3 shrink-0" />}
              {competence === "Writing" && <PenTool className="w-3 h-3 shrink-0" />}
              {competence === "Grammar" && <Languages className="w-3 h-3 shrink-0" />}
              {competence === "Reading" && <BookOpen className="w-3 h-3 shrink-0" />}
              <span>{competence}</span>
            </span>
          </div>

          {/* Menú de Tres Puntos (...) Exclusivo para Administradores (RBAC) */}
          {isAdmin && (
            <div className="absolute top-2.5 right-2.5 z-20" onClick={(e) => e.stopPropagation()}>
              <div className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowMenu(!showMenu);
                  }}
                  className="w-7 h-7 rounded-lg bg-black/40 hover:bg-black/60 text-white flex items-center justify-center backdrop-blur-sm transition-colors shadow-xs cursor-pointer"
                  title="Opciones de administración"
                >
                  <MoreVertical className="w-3.5 h-3.5" strokeWidth={1.8} />
                </button>

                {showMenu && (
                  <div className="absolute right-0 mt-1 w-36 bg-white rounded-xl shadow-lg border border-border py-1 z-30 text-xs font-medium">
                    {onEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowMenu(false);
                          onEdit(doc);
                        }}
                        className="w-full text-left px-3 py-1.5 hover:bg-muted text-slate-700 flex items-center gap-2"
                      >
                        <Edit className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.8} />
                        Editar Término
                      </button>
                    )}
                    {onDelete && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowMenu(false);
                          onDelete(doc.id);
                        }}
                        className="w-full text-left px-3 py-1.5 hover:bg-rose-50 text-rose-600 flex items-center gap-2"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.8} />
                        Eliminar
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Elemento 2 & 3: Palabra en Inglés y Audio de Pronunciación */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-lg font-bold text-slate-800 tracking-tight">{wordName}</h4>

            {/* Elemento 3: Audio de Pronunciación Directo e Instantáneo con Onda Sonora */}
            <button
              type="button"
              onClick={handlePlayAudio}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-all shadow-sm flex-shrink-0 ${
                isPlayingAudio
                  ? "bg-emerald-600 text-white shadow-emerald-600/30 ring-4 ring-emerald-100"
                  : "bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
              }`}
              title={`Escuchar pronunciación oficial de ${wordName}`}
            >
              {isPlayingAudio ? (
                <div className="flex items-center gap-0.5 h-4">
                  <span className="w-1 bg-white rounded-full animate-[pulse_0.6s_ease-in-out_infinite] h-2"></span>
                  <span className="w-1 bg-white rounded-full animate-[pulse_0.4s_ease-in-out_infinite] h-4"></span>
                  <span className="w-1 bg-white rounded-full animate-[pulse_0.8s_ease-in-out_infinite] h-3"></span>
                  <span className="w-1 bg-white rounded-full animate-[pulse_0.5s_ease-in-out_infinite] h-2"></span>
                </div>
              ) : (
                <Volume2 className="w-5 h-5" strokeWidth={1.8} />
              )}
            </button>
          </div>

          {/* Elemento 4: Breve Descripción Técnica y Contextualizada */}
          <p className="text-sm text-slate-600 leading-relaxed line-clamp-3">
            {doc.definition || `Concepto técnico clave para ${formatProgramName(doc.program, selectedProgram)}.`}
          </p>

          {/* Micro-tags de sinónimos o sintaxis técnica relacionada */}
          {doc.synonyms && (
            <div className="flex items-center gap-1.5 flex-wrap pt-1">
              {doc.synonyms.split(",").slice(0, 3).map((syn, idx) => (
                <span key={idx} className="text-xs bg-slate-100 text-slate-600 rounded px-2 py-0.5">
                  {syn.trim()}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Metadatos de Pie */}
      <div className="px-4 pb-3 pt-2 flex items-center justify-between text-[11px] text-muted-foreground border-t border-slate-100">
        <span className="font-semibold text-slate-600">
          Programa: <strong className="text-slate-700">{doc.program || selectedProgram || 'Formación Técnica'}</strong>
        </span>
        <span className="text-[10px] text-slate-500 font-mono">
          {doc.uploadedAt ? `Reg: ${doc.uploadedAt}` : "v1.0 (2026)"}
        </span>
      </div>
    </div>
  );
}

// ─── CompetenciaCard / AsignaturaCard (Entidad Principal Encapsulada con Conteo de Recursos y Acciones) ───
export interface AsignaturaCardProps {
  id: string;
  name: string;
  code: string;
  icon: any;
  description: string;
  stats: {
    words: number;
    images: number;
    audios: number;
    videos: number;
  };
  isOpen: boolean;
  onOpen: () => void;
  onExport?: () => void;
  onAddTerm: () => void;
  onEdit: () => void;
  onDelete?: () => void;
  userRole?: string;
}

export function AsignaturaCard({
  id,
  name,
  code,
  icon: IconComponent,
  description,
  stats,
  isOpen,
  onOpen,
  onAddTerm,
  onEdit,
  onDelete,
  userRole = "admin",
}: AsignaturaCardProps) {
  const isAdmin = userRole === "admin" || userRole === "superadmin";

  return (
    <div className={`bg-white rounded-2xl p-6 border transition-all space-y-5 shadow-xs hover:shadow-md ${
      isOpen ? "border-emerald-500/60 ring-2 ring-emerald-500/10" : "border-border"
    }`}>
      {/* 1. Cabecera de la Competencia Lingüística */}
      <div className="flex items-start justify-between gap-3 pb-4 border-b border-border">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-700 flex-shrink-0 shadow-xs">
            <IconComponent className="w-6 h-6" strokeWidth={1.8} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-xl font-bold text-foreground tracking-tight">
                {name}
              </h3>
              <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200">
                {code}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {description}
            </p>
          </div>
        </div>
      </div>

      {/* 2. Cuadrícula Interna con el Conteo Real de Recursos: Palabras, Imágenes, Audios y Videos */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-slate-50/80 rounded-xl p-3.5 border border-slate-100 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Palabras</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">{stats.words}</p>
            <p className="text-[10px] text-muted-foreground">Términos en BD</p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-emerald-100/80 flex items-center justify-center text-emerald-700">
            <FileText className="w-4 h-4" strokeWidth={1.8} />
          </div>
        </div>

        <div className="bg-slate-50/80 rounded-xl p-3.5 border border-slate-100 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Imágenes</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">{stats.images}</p>
            <p className="text-[10px] text-muted-foreground">Recursos 16:9</p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-teal-100/80 flex items-center justify-center text-teal-700">
            <ImageIcon className="w-4 h-4" strokeWidth={1.8} />
          </div>
        </div>

        <div className="bg-slate-50/80 rounded-xl p-3.5 border border-slate-100 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Audios</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">{stats.audios}</p>
            <p className="text-[10px] text-muted-foreground">Pronunciación</p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-blue-100/80 flex items-center justify-center text-blue-700">
            <Volume2 className="w-4 h-4" strokeWidth={1.8} />
          </div>
        </div>

        <div className="bg-slate-50/80 rounded-xl p-3.5 border border-slate-100 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Videos</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">{stats.videos}</p>
            <p className="text-[10px] text-muted-foreground">Clips técnicos</p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-purple-100/80 flex items-center justify-center text-purple-700">
            <Video className="w-4 h-4" strokeWidth={1.8} />
          </div>
        </div>
      </div>

      {/* 3. Batería de Botones con la Paleta Sobria de WorkLex */}
      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        {/* Abrir: Verde esmeralda */}
        <button
          type="button"
          onClick={onOpen}
          className={`font-semibold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 transition shadow-xs ${
            isOpen
              ? "bg-emerald-700 text-white ring-2 ring-emerald-500/20"
              : "bg-emerald-600 hover:bg-emerald-700 text-white"
          }`}
        >
          <BookOpen className="w-4 h-4" strokeWidth={1.8} />
          <span>{isOpen ? "Abierto (Explorando)" : "Abrir"}</span>
          {isOpen ? <ChevronUp className="w-3.5 h-3.5" strokeWidth={1.8} /> : <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.8} />}
        </button>

        {/* Controles de Administración (RBAC: Solo ADMIN / SUPERADMIN) */}
        {isAdmin && (
          <>
            {/* + Agregar: Contorno esmeralda */}
            <button
              type="button"
              onClick={onAddTerm}
              className="border border-emerald-600 text-emerald-700 hover:bg-emerald-50 font-semibold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 transition shadow-xs"
            >
              <Plus className="w-4 h-4" strokeWidth={1.8} />
              <span>+ Agregar</span>
            </button>

            {/* Editar: Slate oscuro */}
            <button
              type="button"
              onClick={onEdit}
              className="bg-slate-700 hover:bg-slate-800 text-white font-semibold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 transition shadow-xs"
            >
              <Edit className="w-4 h-4" strokeWidth={1.8} />
              <span>Editar</span>
            </button>

            {/* Eliminar: Contorno neutro con texto de advertencia */}
            {onDelete && (
              <button
                type="button"
                onClick={onDelete}
                className="text-rose-600 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 font-semibold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 transition ml-auto shadow-xs"
              >
                <Trash2 className="w-4 h-4" strokeWidth={1.8} />
                <span>Eliminar</span>
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// Alias para compatibilidad de código existente
const DocumentCard = VocabCard;

// ════════════════════════════════════════════════════════════════════════════
// ─── PermissionsEditor ───────────────────────────────────────────────────────
function PermissionsEditor({ permissions, onSave, onCancel }: { permissions: UserPermissions; onSave: (p: UserPermissions) => void; onCancel: () => void }) {
  const [edited, setEdited] = useState(permissions);
  const items: { key: keyof UserPermissions; label: string; description: string }[] = [
    { key: "canManageUsers",     label: "Gestionar Usuarios",    description: "Crear, editar y eliminar usuarios"     },
    { key: "canManageDocuments", label: "Gestionar Diccionarios", description: "Subir y administrar términos técnicos" },
    { key: "canViewStatistics",  label: "Ver Estadísticas",      description: "Acceder a reportes y métricas"         },
    { key: "canGiveFeedback",    label: "Dar Retroalimentación", description: "Comentar en resultados"                },
    { key: "canTakeQuiz",        label: "Realizar Pruebas",      description: "Acceso a evaluaciones de inglés"       },
    { key: "canViewResults",     label: "Ver Resultados",        description: "Ver resultados de pruebas"             },
    { key: "canManageSubjects",  label: "Gestionar Competencias", description: "Crear y editar competencias evaluadas" },
    { key: "canConfigureLevels", label: "Configurar Niveles",   description: "Ajustar rangos de evaluación"          },
  ];
  return (
    <div className="space-y-4">
      <div className="space-y-2 max-h-80 overflow-y-auto pr-2">
        {items.map(perm => (
          <button key={perm.key} type="button" onClick={() => setEdited(prev => ({ ...prev, [perm.key]: !prev[perm.key] }))}
            className={`w-full flex items-center justify-between p-4 rounded-xl border transition-all ${edited[perm.key] ? "border-sena-green bg-sena-green/5" : "border-border bg-white hover:border-muted-foreground/30"}`}>
            <div className="text-left">
              <p className="font-medium text-foreground">{perm.label}</p>
              <p className="text-sm text-muted-foreground">{perm.description}</p>
            </div>
            <div className={`w-6 h-6 rounded-lg flex items-center justify-center transition-all ${edited[perm.key] ? "bg-sena-green text-white" : "bg-muted"}`}>
              {edited[perm.key] && <Check className="w-4 h-4" strokeWidth={1.8} />}
            </div>
          </button>
        ))}
      </div>
      <div className="flex gap-3 pt-4 border-t border-border">
        <button onClick={() => onSave(edited)} className="flex-1 bg-sena-green text-white py-2.5 rounded-xl hover:bg-sena-green-dark transition-all font-medium">Guardar Cambios</button>
        <button onClick={onCancel} className="flex-1 bg-muted text-muted-foreground py-2.5 rounded-xl font-medium">Cancelar</button>
      </div>
    </div>
  );
}

interface AdminDashboardProps {
  initialTab?: TabType;
}

export default function AdminDashboard({ initialTab }: AdminDashboardProps = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user: authUser, logout } = useAuth();
  const isSuperAdmin = authUser?.role === "superadmin";

  function getInitialTab(): TabType {
    if (initialTab && initialTab !== "requests") return initialTab;
    const params = new URLSearchParams(location.search);
    const tabParam = params.get("tab") as TabType;
    if (tabParam && ["overview", "tickets", "users", "documents", "subjects", "analytics"].includes(tabParam)) {
      return tabParam;
    }
    return "overview";
  }

  // ─── 1. TODOS LOS ESTADOS (useState y useRef) AL INICIO ESTRICTO (TDZ FIX) ───
  const [activeTab, setActiveTab] = useState<TabType>(getInitialTab);
  const [showNotificationPopover, setShowNotificationPopover] = useState(false);
  const notificationRef = useRef<HTMLDivElement>(null);
  const mobileNotificationRef = useRef<HTMLDivElement>(null);

  const [users, setUsers] = useState<User[]>([]);
  const [documents, setDocuments] = useState<ExtendedDocument[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [testResults, setTestResults] = useState<api.ApiTestResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Estados para Mesa de Ayuda (Tickets de Soporte / PQRS)
  const [supportTickets, setSupportTickets] = useState<api.ApiSupportTicket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<api.ApiSupportTicket | null>(null);
  const [ticketStatusFilter, setTicketStatusFilter] = useState<string>("ALL");
  const [ticketSearchTerm, setTicketSearchTerm] = useState<string>("");
  const [ticketCategoryFilter, setTicketCategoryFilter] = useState<string>("ALL");
  const [ticketAdminNotes, setTicketAdminNotes] = useState<string>("");
  const [ticketNewStatus, setTicketNewStatus] = useState<string>("ABIERTO");
  const [isUpdatingTicket, setIsUpdatingTicket] = useState<boolean>(false);
  const [ticketCurrentPage, setTicketCurrentPage] = useState<number>(1);
  const ticketPageSize = TICKET_PAGE_SIZE;

  // Estados para filtros avanzados y paginación de usuarios
  const [filterUserStatus, setFilterUserStatus] = useState<string>("all");
  const [userCurrentPage, setUserCurrentPage] = useState<number>(1);
  const [userPageSize, setUserPageSize] = useState<number | "all">(50);
  const [serverMetrics, setServerMetrics] = useState<api.AdminMetrics | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  // Modales y formularios de edición de usuario
  const [showEditDataModal, setShowEditDataModal] = useState(false);
  const [editUserData, setEditUserData] = useState({ id: "", name: "", email: "", phone_num: "", role: "", program: "" });
  const [userToDelete, setUserToDelete] = useState<User | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);
  const [updatingUserRoleId, setUpdatingUserRoleId] = useState<string | null>(null);
  const [showUserModal, setShowUserModal] = useState(false);
  const [showEditUserModal, setShowEditUserModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterRole, setFilterRole] = useState<string>("all");
  const [filterCategory, setFilterCategory] = useState<"all" | FileCategory>("all");

  const [newUser, setNewUser] = useState({
    name: "",
    email: "",
    password: "",
    doc_type: "CC",
    doc_num: "",
    phone_num: "",
    role: "student",
    program: "Análisis y Desarrollo de Software (ADSO)",
    ficha: "",
  });
  const [showPasswordInModal, setShowPasswordInModal] = useState(false);
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const [userModalError, setUserModalError] = useState("");

  // Modales de Diccionarios y Asignaturas
  const [showSubjectModal, setShowSubjectModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showDictionaryExplorerModal, setShowDictionaryExplorerModal] = useState(false);
  const [dictModalTab, setDictModalTab] = useState<"vocab" | "videos">("vocab");
  const [programVideos, setProgramVideos] = useState<api.ProgramVideo[]>([]);
  const [selectedLightboxDoc, setSelectedLightboxDoc] = useState<LightboxDocItem | null>(null);
  const [selectedAdminProgram, setSelectedAdminProgram] = useState<string>("ADSO");
  const [openedSubjectId, setOpenedSubjectId] = useState<string | null>("ADSO");
  const [newSubject, setNewSubject] = useState({ name: "", description: "", color: "#39A900" });

  const [uploadForm, setUploadForm] = useState({
    file: null as File | null,
    imageFile: null as File | null,
    audioFile: null as File | null,
    word: "",
    image: null as File | null,
    audio: null as File | null,
    video: null as File | null,
    subjectId: "Speaking",
    program: "ADSO",
    previewUrl: "",
    imagePreviewUrl: "",
    audioPreviewUrl: "",
    definition: "",
    synonyms: "",
    level: "A1",
    isUploading: false,
  });

  // Estados de Filtros de Documentos (MOVIDOS AL INICIO DESDE LÍNEA 1559)
  const [filterDocSubject, setFilterDocSubject] = useState("all");
  const [filterDocLevel, setFilterDocLevel] = useState("all");
  const [filterDocCompetence, setFilterDocCompetence] = useState("all");
  const [searchDocTerm, setSearchDocTerm] = useState("");

  // ─── 2. FUNCIONES DE CARGA ESTÁNDAR (async function) DECLARADAS ANTES DE EFECTOS ───
  async function loadDataFromApi() {
    setIsLoading(true);
    setApiError(null);
    try {
      const [apiUsers, apiSubjects, apiDocs, apiResults, apiTickets, apiMetrics] = await Promise.all([
        api.getUsers(),
        api.getSubjects(),
        api.getDocuments(),
        api.getTestResults(),
        api.getSupportTickets().catch(() => []),
        api.getAdminMetrics().catch(() => null),
      ]);

      if (apiMetrics) {
        setServerMetrics(apiMetrics);
      }

      if (Array.isArray(apiTickets)) {
        setSupportTickets(apiTickets);
      }

      const convertedUsers: User[] = (apiUsers || [])
        .filter((u) => {
          const email = (u.email || "").toLowerCase();
          const name = (u.name || "").toLowerCase();
          return !email.includes("santiagolegarda") && !name.includes("legarda");
        })
        .map(u => ({
          id: u.id, name: u.name, email: u.email, password: '',
          role: u.role as any, roles: u.roles, permissions: u.permissions, status: u.status,
          createdAt: new Date().toISOString().split('T')[0],
          docType: u.docType, docNum: u.docNum,
          phoneNum: u.phoneNum?.toString(),
          firstName: u.firstName, lastName: u.lastName,
          program: u.program || '',
          programs: u.programs,
        }));

      const convertedSubjects: Subject[] = apiSubjects.map(s => ({
        id: s.id, name: s.name, description: s.description, color: s.color,
        createdAt: s.createdAt || new Date().toISOString().split('T')[0],
      }));

      const convertedDocs: ExtendedDocument[] = apiDocs.map(d => ({
        id: d.id, name: d.name, subjectId: d.subjectId, subjectName: d.subjectName,
        program: d.program, uploadedAt: d.uploadedAt || new Date().toISOString().split('T')[0],
        fileType: d.fileType, size: d.size, uploadedBy: d.uploadedBy,
        definition: d.definition, synonyms: d.synonyms,
        level: d.level || "A1",
        competence: d.competence || "Grammar",
        audioUrl: d.audioUrl,
        videoUrl: d.videoUrl,
        imageUrl: d.imageUrl,
        objectUrl: d.audioUrl || d.videoUrl || d.imageUrl,
      }));

      const convertedResults: api.ApiTestResult[] = apiResults.map((r: any) => ({
        id: String(r.id),
        userId: String(r.userId ?? r.user_id ?? r.user ?? ""),
        userName: r.userName ?? r.user_name ?? "Aprendiz",
        studentProgram: r.studentProgram ?? r.student_program ?? "",
        score: Number(r.score ?? 0),
        level: r.level ?? "A1",
        correctAnswers: Number(r.correctAnswers ?? r.correct_answers ?? 0),
        totalQuestions: Number(r.totalQuestions ?? r.total_questions ?? 0),
        feedback: r.feedback,
        duration: r.duration,
        completedAt: r.completedAt ?? r.created_at ?? new Date().toISOString(),
        process: r.process,
        answers: r.answers ?? [],
      }));

      const dedupedUsersMap = new Map<string, User>();
      for (const usr of convertedUsers) {
        const key = (usr.docNum && usr.docNum.trim()) ? `doc:${usr.docNum.trim()}` : `email:${(usr.email || usr.id).toLowerCase()}`;
        const existing = dedupedUsersMap.get(key);
        if (!existing) {
          dedupedUsersMap.set(key, usr);
        } else {
          const mergedProgs = [...(existing.programs || []), ...(usr.programs || [])];
          const uniqueProgs = mergedProgs.filter((p, idx, arr) => arr.findIndex(x => x.name === p.name && x.ficha_code === p.ficha_code) === idx);
          existing.programs = uniqueProgs;
        }
      }
      setUsers(Array.from(dedupedUsersMap.values()));
      setSubjects(convertedSubjects);
      setDocuments(convertedDocs);
      setTestResults(convertedResults);
    } catch (error) {
      setUsers([]);
      setSubjects([]);
      setDocuments([]);
      setTestResults([]);
    }
    setIsLoading(false);
  }

  async function fetchStats() {
    return loadDataFromApi();
  }

  async function fetchUsers() {
    return loadDataFromApi();
  }

  // ─── 3. EFECTOS (useEffect) POSTERIORES A LAS DECLARACIONES ──────────────────
  useEffect(() => {
    loadDataFromApi();
  }, []);

  useEffect(() => {
    if (location.pathname.includes("solicitudes")) {
      navigate("/admin", { replace: true });
    } else if (initialTab && initialTab !== "requests") {
      setActiveTab(initialTab);
    }
  }, [location.pathname, initialTab, navigate]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        notificationRef.current && !notificationRef.current.contains(target) &&
        mobileNotificationRef.current && !mobileNotificationRef.current.contains(target)
      ) {
        setShowNotificationPopover(false);
      }
    }
    if (showNotificationPopover) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showNotificationPopover]);

  useEffect(() => {
    if (showDictionaryExplorerModal) {
      api.getProgramVideos(selectedAdminProgram).then((vids) => {
        if (vids && vids.length > 0) {
          setProgramVideos(vids);
        }
      });
    }
  }, [showDictionaryExplorerModal, selectedAdminProgram]);

  // ─── 4. HANDLERS Y CONTROLADORES DE EVENTOS ──────────────────────────────────
  function handleTabChange(tabId: TabType) {
    setActiveTab(tabId);
    if (location.pathname.includes("solicitudes")) {
      navigate("/admin", { replace: true });
    }
  }

  function handleLogout() {
    logout();
    navigate("/");
  }

  async function handleUpdateTicketStatus(ticketId: number) {
    setIsUpdatingTicket(true);
    try {
      await api.updateSupportTicket(ticketId, {
        status: ticketNewStatus,
        admin_notes: ticketAdminNotes,
      });
      toast.success("Estado del ticket actualizado correctamente");
      setSelectedTicket(null);
      await loadDataFromApi();
    } catch (err: any) {
      toast.error(err?.message || "Error al actualizar el ticket");
    } finally {
      setIsUpdatingTicket(false);
    }
  }

  function resetUploadForm() {
    setUploadForm({
      file: null,
      imageFile: null,
      audioFile: null,
      word: "",
      image: null,
      audio: null,
      video: null,
      subjectId: "Speaking",
      program: selectedAdminProgram || "ADSO",
      previewUrl: "",
      imagePreviewUrl: "",
      audioPreviewUrl: "",
      definition: "",
      synonyms: "",
      level: "A1",
      isUploading: false,
    });
  }

  async function handleConfirmDeleteUser() {
    if (!userToDelete) return;
    setIsDeletingUser(true);
    try {
      await api.deleteUser(userToDelete.id);
      setUsers(prev => prev.filter(u => u.id !== userToDelete.id));
      toast.success("Usuario eliminado correctamente de la base de datos.", "Usuario Eliminado");
      setUserToDelete(null);
    } catch (err: any) {
      console.error("Error al eliminar usuario:", err);
      const msg = err?.message || "Error al eliminar usuario en la base de datos.";
      toast.error(msg, "Error de Eliminación");
    } finally {
      setIsDeletingUser(false);
    }
  }

  function handleDeleteUser(userId: string) {
    const target = users.find(u => u.id === userId);
    if (target) {
      setUserToDelete(target);
    }
  }

  async function handleToggleUserStatus(userId: string) {
    const target = users.find(u => u.id === userId);
    if (!target) return;
    if (target.role === "superadmin" || userId === authUser?.id) {
      toast.error("No es posible desactivar tu propia cuenta o un Super Administrador");
      return;
    }
    const previousStatus = target.status;
    const nextStatus = previousStatus === "active" ? "inactive" : "active";
    const nextIsActive = nextStatus === "active";

    // Actualización optimista inmediata
    setUsers(prev =>
      prev.map(u => (u.id === userId ? { ...u, status: nextStatus, is_active: nextIsActive } : u))
    );

    try {
      await api.updateUser(userId, { is_active: nextIsActive } as any);
      toast.success("Estado actualizado", "Éxito");
    } catch (err: any) {
      setUsers(prev =>
        prev.map(u => (u.id === userId ? { ...u, status: previousStatus, is_active: previousStatus === "active" } : u))
      );
      toast.error(err?.message || "No se pudo actualizar el estado del usuario");
    }
  }

  async function handleChangeUserRole(userId: string, newRole: string) {
    const target = users.find(u => u.id === userId);
    if (!target) return;
    const currentRole = (target.role || "APRENDIZ").toUpperCase();
    if (currentRole === "SUPERADMIN" || target.role === "superadmin") {
      toast.error("No es posible modificar el rol del Super Administrador");
      return;
    }
    if (userId === authUser?.id) {
      toast.error("No puedes modificar tu propio rol institucional");
      return;
    }

    const previousRole = target.role;
    const previousRoles = target.roles;

    const normFrontend = 
      newRole === "APRENDIZ" || newRole.toLowerCase() === "student" ? "student" :
      newRole === "INSTRUCTOR" || newRole.toLowerCase() === "teacher" ? "teacher" : "admin";

    // 1. Actualización optimista inmediata
    setUsers(prev =>
      prev.map(u => (u.id === userId ? { ...u, role: normFrontend as any, roles: [newRole] } : u))
    );
    setUpdatingUserRoleId(userId);

    try {
      // 2. Dispara PATCH /api/admin/users/{id}/ con { role: newRole }
      await api.updateUser(userId, { role: newRole } as any);
      toast.success(`Rol institucional actualizado a ${newRole} en PostgreSQL`, "Rol Actualizado");
    } catch (err: any) {
      // 3. Reversión si falló la API
      setUsers(prev =>
        prev.map(u => (u.id === userId ? { ...u, role: previousRole, roles: previousRoles } : u))
      );
      toast.error(err?.message || "Error al actualizar rol del usuario");
    } finally {
      setUpdatingUserRoleId(null);
    }
  }

  function canAdminManageUser(targetUser: User): boolean {
    return isSuperAdmin || targetUser.role === "teacher" || targetUser.role === "student";
  }

  function canModifyUserActions(targetUser: User): boolean {
    return canAdminManageUser(targetUser) && targetUser.id !== authUser?.id;
  }

  function canEditUserPermissions(targetUser: User): boolean {
    return canAdminManageUser(targetUser);
  }

  function handleEditUserPermissions(user: User) {
    if (!canEditUserPermissions(user)) return;
    setSelectedUser(user);
    setShowEditUserModal(true);
  }

  function handleEditUserData(user: User) {
    setEditUserData({
      id: user.id,
      name: user.name,
      email: user.email,
      phone_num: user.phoneNum || "",
      role: user.role,
      program: user.program || "",
    });
    setShowEditDataModal(true);
  }

  async function handleSaveUserData(e: React.FormEvent) {
    e.preventDefault();
    const targetId = editUserData.id;
    const previousUsers = users;

    setUsers(prev =>
      prev.map(u =>
        u.id === targetId
          ? {
              ...u,
              name: editUserData.name,
              email: editUserData.email,
              phoneNum: editUserData.phone_num,
              role: editUserData.role as any,
              program: editUserData.role === 'teacher' || editUserData.role === 'student' ? editUserData.program : '',
            }
          : u
      )
    );
    setShowEditDataModal(false);

    try {
      await api.updateUser(targetId, {
        name: editUserData.name,
        email: editUserData.email,
        phone_num: editUserData.phone_num,
        role: editUserData.role,
        program: editUserData.role === 'teacher' || editUserData.role === 'student' ? editUserData.program : '',
      } as any);
      toast.success("Usuario actualizado correctamente", "Perfil Actualizado");
    } catch (err: any) {
      setUsers(previousUsers);
      toast.error(err?.message || "Error al actualizar usuario");
    }
  }

  function handleSaveUserPermissions(permissions: UserPermissions) {
    if (selectedUser) {
      setUsers(users.map(u => u.id === selectedUser.id ? { ...u, permissions } : u));
      setShowEditUserModal(false);
      setSelectedUser(null);
    }
  }

  function handleGeneratePassword() {
    const charsUpper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    const charsLower = "abcdefghijkmnpqrstuvwxyz";
    const charsNum = "23456789";
    const charsSpecial = "!@#$%*";

    let gen = "Sena" + new Date().getFullYear() + "!";
    gen += charsUpper.charAt(Math.floor(Math.random() * charsUpper.length));
    gen += charsLower.charAt(Math.floor(Math.random() * charsLower.length));
    gen += charsNum.charAt(Math.floor(Math.random() * charsNum.length));
    gen += charsSpecial.charAt(Math.floor(Math.random() * charsSpecial.length));

    setNewUser((prev) => ({ ...prev, password: gen }));
    setShowPasswordInModal(true);
    toast.success("Contraseña temporal generada exitosamente", "Seguridad");
  }

  async function handleAddUser(e: React.FormEvent) {
    e.preventDefault();
    setUserModalError("");

    if (!newUser.name.trim()) {
      setUserModalError("El nombre completo es obligatorio.");
      return;
    }
    if (!newUser.email.trim()) {
      setUserModalError("El correo institucional es obligatorio.");
      return;
    }
    if (!newUser.doc_num.trim()) {
      setUserModalError("El número de documento es obligatorio.");
      return;
    }
    if (!newUser.password || newUser.password.length < 6) {
      setUserModalError("La contraseña temporal debe contener al menos 6 caracteres.");
      return;
    }
    if (newUser.role === "student" && !newUser.ficha.trim()) {
      setUserModalError("El número de ficha es obligatorio para aprendices.");
      return;
    }

    setIsCreatingUser(true);
    try {
      const nameParts = newUser.name.trim().split(/\s+/);
      const first_name = nameParts[0] || "Usuario";
      const last_name = nameParts.slice(1).join(" ") || "SENA";

      let fullProgram = newUser.program;
      if (newUser.ficha.trim() && (newUser.role === "student" || newUser.role === "teacher")) {
        fullProgram = `${newUser.program} - Ficha ${newUser.ficha.trim()}`;
      }

      const roleBackend = ROLE_TO_BACKEND[newUser.role] || "APRENDIZ";

      try {
        await api.createUser({
          email: newUser.email.trim().toLowerCase(),
          password: newUser.password,
          first_name,
          last_name,
          doc_type: newUser.doc_type,
          doc_num: newUser.doc_num.trim(),
          phone_num: newUser.phone_num ? parseInt(newUser.phone_num.replace(/\D/g, "")) : undefined,
          program: (newUser.role === "teacher" || newUser.role === "student") ? fullProgram : "",
          role_id: roleBackend,
          role: newUser.role,
          ficha: newUser.ficha.trim(),
        } as any);
      } catch (createErr: any) {
        const regRes = await api.register({
          email: newUser.email.trim().toLowerCase(),
          password: newUser.password,
          first_name,
          last_name,
          doc_type: newUser.doc_type,
          doc_num: newUser.doc_num.trim(),
          phone_num: newUser.phone_num ? parseInt(newUser.phone_num.replace(/\D/g, "")) : undefined,
          program: (newUser.role === "teacher" || newUser.role === "student") ? fullProgram : "",
          role_id: roleBackend,
        });
        if (newUser.role !== "student" && regRes?.user?.id) {
          await api.changeUserRole(regRes.user.id, newUser.role);
        }
      }

      toast.success("Usuario creado exitosamente en el sistema.", "Registro Exitoso");
      await loadDataFromApi();
      setShowUserModal(false);
      setNewUser({
        name: "",
        email: "",
        password: "",
        doc_type: "CC",
        doc_num: "",
        phone_num: "",
        role: "student",
        program: "Análisis y Desarrollo de Software (ADSO)",
        ficha: "",
      });
    } catch (err: any) {
      console.error("Error al registrar usuario:", err);
      setUserModalError(err?.message || "No se pudo registrar el usuario. Verifica los datos.");
    } finally {
      setIsCreatingUser(false);
    }
  }

  function handleAddSubject(e: React.FormEvent) {
    e.preventDefault();
    const subject: Subject = { id: Date.now().toString(), ...newSubject, createdAt: new Date().toISOString().split("T")[0] };
    setSubjects([...subjects, subject]);
    setShowSubjectModal(false);
    setNewSubject({ name: "", description: "", color: "#39A900" });
  }

  function handleDeleteSubject(subjectId: string) {
    if (confirm("¿Eliminar esta competencia evaluada?")) setSubjects(subjects.filter(s => s.id !== subjectId));
  }

  function handleFileSelect(file: File) {
    setUploadForm({ ...uploadForm, file, previewUrl: URL.createObjectURL(file) });
  }

  async function handleFileUpload(e: React.FormEvent) {
    e.preventDefault();
    const wordText = uploadForm.word.trim();
    if (!wordText) {
      alert("Por favor ingresa la palabra o término en inglés.");
      return;
    }
    try {
      setUploadForm(prev => ({ ...prev, isUploading: true }));
      let uploadedImageUrl: string | undefined = uploadForm.imagePreviewUrl && !uploadForm.imagePreviewUrl.startsWith("blob:") ? uploadForm.imagePreviewUrl : undefined;
      let uploadedAudioUrl: string | undefined = uploadForm.audioPreviewUrl && !uploadForm.audioPreviewUrl.startsWith("blob:") ? uploadForm.audioPreviewUrl : undefined;

      if (uploadForm.imageFile) {
        const uploadRes = await api.uploadMediaFile(uploadForm.imageFile, 'dictionary-images');
        uploadedImageUrl = uploadRes.url;
      }

      if (uploadForm.audioFile) {
        const uploadRes = await api.uploadMediaFile(uploadForm.audioFile, 'dictionary-audios');
        uploadedAudioUrl = uploadRes.url;
      }

      if (uploadForm.file) {
        const cat = getFileCategory(uploadForm.file.name);
        let bucket: 'dictionary-images' | 'dictionary-audios' | 'dictionary-videos' = 'dictionary-images';
        if (cat === 'audio') bucket = 'dictionary-audios';
        else if (cat === 'video') bucket = 'dictionary-videos';

        const uploadRes = await api.uploadMediaFile(uploadForm.file, bucket);
        if (cat === 'audio') uploadedAudioUrl = uploadRes.url;
        else if (cat === 'image' || cat === 'document') uploadedImageUrl = uploadRes.url;
      }

      await api.createDocument({
        name: wordText,
        wordId: wordText,
        subjectId: uploadForm.subjectId || "Speaking",
        program: uploadForm.program || selectedAdminProgram || "ADSO",
        definition: uploadForm.definition || "",
        synonyms: uploadForm.synonyms || "",
        level: uploadForm.level || "A1",
        competence: uploadForm.subjectId || "Speaking",
        audioUrl: uploadedAudioUrl,
        imageUrl: uploadedImageUrl,
      });

      await loadDataFromApi();
      setShowUploadModal(false);
      resetUploadForm();
    } catch (err: any) {
      alert("Error al subir archivo: " + (err.message || err.detail || err));
      setUploadForm(prev => ({ ...prev, isUploading: false }));
    }
  }

  async function handleDeleteDocument(docId: string) {
    if (!confirm("¿Eliminar este documento del diccionario?")) return;
    try {
      await api.deleteDocument(docId);
      setDocuments(documents.filter(d => d.id !== docId));
    } catch (err: any) {
      alert("Error al eliminar documento: " + (err.message || err.detail || err));
    }
  }

  function handleEditDocument(doc: any) {
    setUploadForm({
      file: null,
      imageFile: null,
      audioFile: null,
      word: doc.name || doc.word_id || "",
      image: null,
      audio: null,
      video: null,
      subjectId: doc.subjectId || "Speaking",
      program: doc.program || selectedAdminProgram || "ADSO",
      previewUrl: "",
      imagePreviewUrl: doc.imageUrl || (doc.image ? `/api/media/dictionary-images/${doc.image}` : ""),
      audioPreviewUrl: doc.audioUrl || (doc.audio ? `/api/media/dictionary-audios/${doc.audio}` : ""),
      definition: doc.definition || "",
      synonyms: doc.synonyms || "",
      level: doc.level || "A1",
      isUploading: false,
    });
    setShowUploadModal(true);
  }

  function handleAssignSubject(docId: string, subjectId: string) {
    const subject = subjects.find(s => s.id === subjectId);
    setDocuments(documents.map(d => d.id === docId ? { ...d, subjectId: subjectId || null, subjectName: subject?.name || "Sin asignar" } : d));
  }

  function handleOpenAsignatura(asigId: string) {
    setFilterDocCompetence(asigId);
    setTimeout(() => {
      const element = document.getElementById("multimedia-explorer");
      if (element) {
        element.scrollIntoView({ behavior: "smooth" });
      }
    }, 50);
  }

  function handleAddTermToAsignatura(asigId: string) {
    setUploadForm(prev => ({
      ...prev,
      subjectId: asigId,
      program: selectedAdminProgram || "ADSO",
    }));
    setShowUploadModal(true);
  }

  function handleEditAsignatura(asigName: string) {
    alert(`Edición de la competencia '${asigName}'. En este modo puedes actualizar los descriptores pedagógicos asociados.`);
  }

  async function handleDeleteAsignatura(asigId: string) {
    const asigConfig = SYSTEM_ASIGNATURAS.find(a => a.id === asigId);
    const asigDocs = asigConfig ? documents.filter(asigConfig.matches) : [];
    if (asigDocs.length === 0) {
      alert(`No hay palabras registradas en la competencia ${asigId}.`);
      return;
    }
    if (confirm(`¿Estás seguro de eliminar todos los ${asigDocs.length} términos de la competencia ${asigId}? Esta acción no se puede deshacer.`)) {
      try {
        await Promise.all(asigDocs.map(d => api.deleteDocument(d.id)));
        setDocuments(prev => prev.filter(d => !asigDocs.some(ad => ad.id === d.id)));
      } catch (err: any) {
        alert("Error al eliminar términos de la competencia: " + (err.message || err.detail || err));
      }
    }
  }

  // Alias para retrocompatibilidad
  const handleOpenCompetence = handleOpenAsignatura;
  const handleAddTermToCompetence = handleAddTermToAsignatura;
  const handleManageCompetence = handleEditAsignatura;
  const handleDeleteCompetenceWords = handleDeleteAsignatura;

  // ─── 5. VALORES CALCULADOS Y DERIVADOS ───────────────────────────────────────
  const filteredUsers = users.filter((u) => {
    const term = searchTerm.toLowerCase().trim();
    const matchSearch =
      !term ||
      u.name.toLowerCase().includes(term) ||
      u.email.toLowerCase().includes(term) ||
      Boolean(u.docNum && u.docNum.toLowerCase().includes(term)) ||
      Boolean(u.program && u.program.toLowerCase().includes(term));
    const matchRole =
      filterRole === "all" ||
      (filterRole === "admin" ? (u.role === "admin" || u.role === "superadmin") : u.role === filterRole);
    const matchStatus = filterUserStatus === "all" || u.status === filterUserStatus;
    return matchSearch && matchRole && matchStatus;
  });

  const effectiveUserPageSize = userPageSize === "all" ? Math.max(1, filteredUsers.length) : userPageSize;
  const totalUserPages = userPageSize === "all" ? 1 : Math.max(1, Math.ceil(filteredUsers.length / effectiveUserPageSize));
  const safeUserCurrentPage = Math.min(userCurrentPage, totalUserPages);
  const paginatedUsers = userPageSize === "all"
    ? filteredUsers
    : filteredUsers.slice(
        (safeUserCurrentPage - 1) * effectiveUserPageSize,
        safeUserCurrentPage * effectiveUserPageSize
      );

  const pendingTicketsCount = supportTickets.filter((t) => t.status === "ABIERTO").length;

  const filteredDocs = documents.filter(d => {
    const matchProg = matchesSelectedProgram(d.program, selectedAdminProgram);
    if (!matchProg) return false;

    const isAudio = Boolean(d.audioUrl) || (d.category ?? getFileCategory(d.name)) === "audio";
    const isVideo = Boolean(d.videoUrl) || (d.category ?? getFileCategory(d.name)) === "video";
    const isImage = Boolean(d.imageUrl) || (d.category ?? getFileCategory(d.name)) === "image";

    let matchCat = true;
    if (filterCategory === "audio") matchCat = isAudio;
    else if (filterCategory === "video") matchCat = isVideo;
    else if (filterCategory === "image") matchCat = isImage;
    else if (filterCategory === "document") matchCat = !isAudio && !isVideo && !isImage;

    const matchSub = filterDocSubject === "all" || d.subjectId === filterDocSubject;
    const matchLvl = filterDocLevel === "all" || (d.level || "A1").toUpperCase() === filterDocLevel.toUpperCase();
    const matchComp = filterDocCompetence === "all" || (
      filterDocCompetence.toLowerCase() === "listening"
        ? (d.competence || "").toLowerCase() === "listening" || (d.competence || "").toLowerCase() === "reading"
        : (d.competence || "Grammar").toLowerCase() === filterDocCompetence.toLowerCase()
    );
    const matchSearch = !searchDocTerm.trim() ||
      d.name.toLowerCase().includes(searchDocTerm.toLowerCase()) ||
      (d.definition && d.definition.toLowerCase().includes(searchDocTerm.toLowerCase())) ||
      (d.synonyms && d.synonyms.toLowerCase().includes(searchDocTerm.toLowerCase()));

    return matchCat && matchSub && matchLvl && matchComp && matchSearch;
  });

  const uniqueDictionariesCount = (() => {
    const progs = new Set(documents.map(d => (d.program || d.subjectId || "ADSO").trim()).filter(Boolean));
    return progs.size > 0 ? progs.size : (subjects.length > 0 ? subjects.length : 1);
  })();

  const stats = {
    totalUsers: serverMetrics?.total_users ?? users.length,
    activeUsers: serverMetrics?.active_users ?? users.filter(u => u.status === "active").length,
    totalDocuments: serverMetrics?.dictionaries ?? serverMetrics?.total_dictionaries ?? uniqueDictionariesCount,
    totalTerms: serverMetrics?.terms ?? serverMetrics?.total_terms ?? documents.length,
    totalSubjects: serverMetrics?.competencies ?? serverMetrics?.competencies_count ?? SYSTEM_COMPETENCIAS.length,
    students: serverMetrics?.distribution?.students ?? users.filter(u => u.role === "student").length,
    teachers: serverMetrics?.distribution?.instructors ?? users.filter(u => u.role === "teacher").length,
    admins: serverMetrics?.distribution?.admins ?? users.filter(u => u.role === "admin" || u.role === "superadmin").length,
    audios: serverMetrics?.media?.audios ?? documents.filter(d => Boolean(d.audioUrl || (d as any).audio)).length,
    videos: serverMetrics?.media?.videos ?? documents.filter(d => Boolean(d.videoUrl || (d as any).video)).length,
  };

  const passedTests = testResults.filter(isPassingResult).length;
  const testedStudentIds = new Set(testResults.map(result => result.userId).filter(Boolean));
  const activeStudents = users.filter(u => u.role === "student" && u.status === "active").length;
  const averageScore = testResults.length
    ? Math.round(testResults.reduce((sum, result) => sum + result.score, 0) / testResults.length)
    : 0;
  const approvalRate = testResults.length ? Math.round((passedTests / testResults.length) * 100) : 0;

  const levelDistributionData = [
    { name: "Basico (A1-A2)", value: testResults.filter(r => r.level?.startsWith("A")).length, color: "#E21B3C" },
    { name: "Intermedio / Avanzado (B1-B2)", value: testResults.filter(r => r.level?.startsWith("B")).length, color: "#39A900" },
  ];

  const scoreTrendData = Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setMonth(date.getMonth() - (5 - index));
    const month = date.getMonth();
    const year = date.getFullYear();
    const monthResults = testResults.filter(result => {
      const resultDate = toValidDate(result.completedAt);
      return resultDate.getMonth() === month && resultDate.getFullYear() === year;
    });

    return {
      mes: MONTH_LABELS[month],
      promedio: monthResults.length
        ? Math.round(monthResults.reduce((sum, result) => sum + result.score, 0) / monthResults.length)
        : 0,
      pruebas: monthResults.length,
    };
  });

  const analyticsKpis = [
    { label: "Promedio General", value: `${averageScore}%`, icon: Target, color: "sena-green", trend: `${testResults.length} prueba${testResults.length !== 1 ? "s" : ""}`, up: averageScore >= 60 },
    { label: "Pruebas Completadas", value: testResults.length, icon: Award, color: "sena-blue", trend: `${testedStudentIds.size} aprendiz${testedStudentIds.size !== 1 ? "es" : ""}`, up: true },
    { label: "Aprendices Activos", value: activeStudents, icon: Users, color: "warning", trend: `${stats.students} total`, up: true },
    { label: "Tasa de Aprobacion", value: `${approvalRate}%`, icon: Zap, color: "destructive", trend: `${passedTests}/${testResults.length}`, up: approvalRate >= 60 },
  ];

  const tabs = [
    { id: "overview",   label: "Resumen",                 icon: BarChart3 },
    { id: "tickets",    label: "Mesa de Ayuda",           icon: LifeBuoy,   badge: pendingTicketsCount },
    { id: "analytics",  label: "Estadísticas",            icon: PieChart  },
    { id: "users",      label: "Gestión de Usuarios",     icon: Users     },
    { id: "documents",  label: "Diccionarios Técnicos",   icon: BookOpen  },
    { id: "subjects",   label: "Competencias",            icon: Layers    },
  ];

  const uploadCat = uploadForm.file ? getFileCategory(uploadForm.file.name) : null;

  return (
    <div className="min-h-screen bg-background">
      {/* ── Sidebar ── */}
      <aside className="fixed left-0 top-0 bottom-0 w-64 bg-white border-r border-slate-200 z-40 hidden lg:block">
        <div className="p-6">
          <div className="mb-6">
            <BrandLogo size="sm" showSena={true} />
            <p className="text-[11px] text-slate-500 font-medium mt-1.5 pl-0.5">Gestión y Administración</p>
          </div>
          <nav className="space-y-1.5">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => handleTabChange(tab.id as TabType)}
                  className={`w-full h-11 flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all cursor-pointer ${
                    isActive
                      ? "bg-[#39A900] text-white shadow-xs font-semibold"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium"
                  }`}
                >
                  <tab.icon className="w-5 h-5 flex-shrink-0" strokeWidth={1.8} />
                  <span className="text-sm truncate whitespace-nowrap">{tab.label}</span>
                  {Boolean(tab.badge && tab.badge > 0) && (
                    <span
                      className={`ml-auto inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-xs font-bold leading-none rounded-full transition-all whitespace-nowrap ${
                        isActive
                          ? "bg-white text-emerald-700 shadow-xs"
                          : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
        <div className="absolute bottom-0 left-0 right-0 p-6 border-t border-slate-200">
          <button onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-rose-50 text-rose-600 border border-rose-200/60 rounded-lg hover:bg-rose-100 transition-all font-medium text-sm cursor-pointer">
            <LogOut className="w-4 h-4" strokeWidth={1.8} /> Cerrar Sesión
          </button>
        </div>
      </aside>

      {/* ── Mobile Header ── */}
      <header className="lg:hidden fixed top-0 left-0 right-0 bg-white border-b border-slate-200 z-40 px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BrandLogo size="sm" showSena={true} />
          </div>
          <div className="flex items-center gap-2">
            {/* Campana de Notificaciones en Móvil */}
            <div className="relative" ref={mobileNotificationRef}>
              <button
                type="button"
                onClick={() => setShowNotificationPopover(prev => !prev)}
                className="relative p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                title="Notificaciones de Mesa de Ayuda"
                aria-label="Notificaciones"
              >
                <Bell className="w-5 h-5" strokeWidth={1.8} />
                {pendingTicketsCount > 0 && (
                  <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[9px] font-black text-white ring-2 ring-white animate-pulse">
                    {pendingTicketsCount}
                  </span>
                )}
              </button>
            </div>

            <button onClick={handleLogout} className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer">
              <LogOut className="w-5 h-5" strokeWidth={1.8} />
            </button>
          </div>
        </div>
        <div className="flex gap-2 mt-3 overflow-x-auto pb-2">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => handleTabChange(tab.id as TabType)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg whitespace-nowrap text-xs font-semibold transition-all cursor-pointer ${
                  isActive ? "bg-[#39A900] text-white font-bold" : "bg-slate-100 text-slate-600"
                }`}
              >
                <tab.icon className="w-4 h-4 flex-shrink-0" strokeWidth={1.8} />
                <span>{tab.label}</span>
                {Boolean(tab.badge && tab.badge > 0) && (
                  <span
                    className={`ml-1 inline-flex items-center justify-center min-w-[18px] h-4.5 px-1.5 text-[10px] font-bold leading-none rounded-full transition-all whitespace-nowrap ${
                      isActive
                        ? "bg-white text-emerald-700 shadow-xs"
                        : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* ── Main ── */}
      <main className="lg:ml-64 pt-32 lg:pt-0">
        {/* ── Desktop Top Header con Campana de Notificaciones ── */}
        <header className="hidden lg:flex items-center justify-between px-8 h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-40">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
              {tabs.find(t => t.id === activeTab)?.label || "Panel Institucional"}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              WorkLex SENA • Plataforma de Evaluación Lingüística CEFR y Diccionarios
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Campana de Notificaciones en Desktop */}
            <div className="relative" ref={notificationRef}>
              <button
                type="button"
                onClick={() => setShowNotificationPopover(prev => !prev)}
                className={`relative p-2 rounded-lg border transition-all cursor-pointer ${
                  showNotificationPopover
                    ? "bg-[#39A900]/10 text-[#39A900] border-[#39A900]/30"
                    : "bg-white border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50"
                }`}
                title="Notificaciones de tickets de soporte"
                aria-label="Notificaciones"
              >
                <Bell className="w-5 h-5" strokeWidth={1.8} />
                {pendingTicketsCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-[10px] font-black text-white ring-2 ring-white shadow-xs animate-pulse">
                    {pendingTicketsCount}
                  </span>
                )}
              </button>

              {/* Popover de Notificaciones */}
              <AnimatePresence>
                {showNotificationPopover && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl border border-border shadow-2xl z-50 overflow-hidden"
                  >
                    <div className="p-4 border-b border-border bg-muted/20 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <LifeBuoy className="w-4 h-4 text-sena-blue" />
                        <h4 className="font-bold text-sm text-foreground">Mesa de Ayuda - Soporte</h4>
                      </div>
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                        {pendingTicketsCount} {pendingTicketsCount === 1 ? "abierto" : "abiertos"}
                      </span>
                    </div>

                    <div className="max-h-80 overflow-y-auto divide-y divide-border">
                      {pendingTicketsCount === 0 ? (
                        <div className="p-6 text-center text-muted-foreground space-y-2">
                          <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                          <p className="text-xs font-semibold text-foreground">No hay tickets de soporte abiertos.</p>
                          <p className="text-[11px] text-muted-foreground">Todos los casos han sido atendidos.</p>
                        </div>
                      ) : (
                        supportTickets
                          .filter(t => t.status === "ABIERTO")
                          .slice(0, 5)
                          .map((t) => (
                            <div
                              key={t.ticket_id}
                              className="p-3.5 hover:bg-muted/40 transition-colors cursor-pointer group"
                              onClick={() => {
                                setShowNotificationPopover(false);
                                handleTabChange("tickets");
                              }}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="font-bold text-xs text-foreground group-hover:text-sena-green transition-colors">
                                    {t.subject}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">
                                    {t.user_name} • {t.category}
                                  </p>
                                  <span className="text-[10px] text-slate-400 mt-1 block">
                                    {new Date(t.created_at).toLocaleDateString("es-CO")}
                                  </span>
                                </div>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 flex-shrink-0">
                                  {t.priority}
                                </span>
                              </div>
                            </div>
                          ))
                      )}
                    </div>

                    <div className="p-3 bg-slate-50 border-t border-border flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setShowNotificationPopover(false);
                          handleTabChange("tickets");
                        }}
                        className="w-full text-center py-2 px-3 rounded-xl bg-sena-green hover:bg-emerald-700 text-white font-bold transition-all flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <LifeBuoy className="w-4 h-4" />
                        <span>Ver Mesa de Ayuda ({supportTickets.length})</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Perfil de Usuario */}
            <div className="pl-3 border-l border-slate-200 dark:border-slate-800">
              <UserAccountMenu compact={true} accent="purple" />
            </div>
          </div>
        </header>

        <div className="p-6 lg:p-8">

          {/* Error banner */}
          {apiError && (
            <div className="mb-4 px-3.5 py-2.5 text-sm rounded-xl border border-rose-200 bg-rose-50/90 text-rose-700 dark:bg-rose-950/40 dark:border-rose-800/60 dark:text-rose-300 flex items-center justify-between gap-3 shadow-2xs">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 text-rose-500" />
                <span className="font-medium truncate">{apiError}</span>
              </div>
              <button
                type="button"
                onClick={() => setApiError(null)}
                className="text-rose-500 hover:text-rose-700 dark:hover:text-rose-200 p-1 rounded-md hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors shrink-0"
                aria-label="Cerrar alerta"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* ══ Overview ══ */}
          {activeTab === "overview" && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold text-foreground mb-2">Worklex SENA — Resumen</h2>
                <p className="text-muted-foreground">Centro de control institucional y seguimiento formativo</p>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    label: "Total Usuarios",
                    value: stats.totalUsers,
                    icon: Users,
                    color: "sena-green",
                    badge: `${stats.activeUsers} activos`,
                  },
                  {
                    label: "Usuarios Activos",
                    value: stats.activeUsers,
                    icon: Check,
                    color: "sena-blue",
                    badge: `${stats.students} aprendices`,
                  },
                  {
                    label: "Diccionario Institucional",
                    value: `${stats.totalDocuments} ${stats.totalDocuments === 1 ? "Diccionario" : "Diccionarios"}`,
                    subtitle: `(${stats.totalTerms} Términos Disponibles)`,
                    icon: BookOpen,
                    color: "warning",
                    badge: `${stats.totalTerms} términos`,
                  },
                  {
                    label: "Competencias Evaluadas",
                    value: `${stats.totalSubjects} Competencias`,
                    subtitle: "Speaking, Writing, Grammar, Reading",
                    icon: Layers,
                    color: "destructive",
                    badge: "4 CEFR activas",
                  },
                ].map((stat, i) => (
                  <motion.div key={i} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.1 }}
                    className="bg-white rounded-2xl p-5 border border-border shadow-sm hover:-translate-y-1 hover:shadow-lg transition-all duration-300 cursor-pointer">
                    <div className={`w-12 h-12 bg-${stat.color}/10 rounded-xl flex items-center justify-center mb-3`}>
                      <stat.icon className={`w-6 h-6 text-${stat.color}`} strokeWidth={1.8} />
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-2xl lg:text-3xl font-bold text-foreground">{stat.value}</p>
                      {stat.badge && (
                        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-full shrink-0">
                          {stat.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-foreground/80 mt-1">{stat.label}</p>
                    {stat.subtitle && (
                      <p className="text-xs text-muted-foreground mt-0.5 font-medium truncate" title={stat.subtitle}>{stat.subtitle}</p>
                    )}
                  </motion.div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-white rounded-2xl p-5 border border-border shadow-sm flex items-center gap-4">
                  <div className="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center shrink-0">
                    <Music className="w-6 h-6 text-purple-600" strokeWidth={1.8} />
                  </div>
                  <div>
                    <div className="flex items-baseline gap-2">
                      <p className="text-2xl font-bold text-foreground">{stats.audios}</p>
                      <span className="text-[11px] font-semibold text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-full">
                        Audios nativos
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground">Recursos de audio procesados</p>
                  </div>
                </div>
                <div className="bg-white rounded-2xl p-5 border border-border shadow-sm flex items-center gap-4">
                  <div className="w-12 h-12 bg-sena-blue/10 rounded-xl flex items-center justify-center shrink-0">
                    <Film className="w-6 h-6 text-sena-blue" strokeWidth={1.8} />
                  </div>
                  <div>
                    <div className="flex items-baseline gap-2">
                      <p className="text-2xl font-bold text-foreground">{stats.videos}</p>
                      <span className="text-[11px] font-semibold text-sena-blue bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                        Videos 16:9
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground">Recursos de video procesados</p>
                  </div>
                </div>
              </div>
              <div className="grid lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl p-6 border border-border shadow-sm">
                  <h3 className="font-semibold text-foreground mb-4">Distribución de Usuarios</h3>
                  <div className="space-y-4">
                    <div>
                      <div className="flex justify-between text-sm mb-1"><span className="text-muted-foreground">Aprendices</span><span className="font-medium">{stats.students}</span></div>
                      <div className="h-2 bg-muted rounded-full overflow-hidden"><div className="h-full bg-sena-green rounded-full" style={{ width: `${stats.totalUsers ? (stats.students / stats.totalUsers) * 100 : 0}%` }} /></div>
                    </div>
                    <div>
                      <div className="flex justify-between text-sm mb-1"><span className="text-muted-foreground">Instructores</span><span className="font-medium">{stats.teachers}</span></div>
                      <div className="h-2 bg-muted rounded-full overflow-hidden"><div className="h-full bg-sena-blue rounded-full" style={{ width: `${stats.totalUsers ? (stats.teachers / stats.totalUsers) * 100 : 0}%` }} /></div>
                    </div>
                    <div>
                      <div className="flex justify-between text-sm mb-1"><span className="text-muted-foreground">Administradores</span><span className="font-medium">{stats.admins}</span></div>
                      <div className="h-2 bg-muted rounded-full overflow-hidden"><div className="h-full bg-purple-600 rounded-full" style={{ width: `${stats.totalUsers ? (stats.admins / stats.totalUsers) * 100 : 0}%` }} /></div>
                    </div>
                  </div>
                </div>
                <div className="bg-white rounded-2xl p-6 border border-border shadow-sm">
                  <h3 className="font-semibold text-foreground mb-4">Acciones Rápidas</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <button onClick={() => setActiveTab("users")} className="flex items-center gap-2 p-3 bg-sena-green/10 text-sena-green rounded-xl hover:bg-sena-green/20 transition-all font-medium text-sm cursor-pointer"><Users className="w-4 h-4" strokeWidth={1.8} /> Ver Usuarios</button>
                    <button onClick={() => { setUploadForm(prev => ({ ...prev, subjectId: "Speaking", program: selectedAdminProgram || "ADSO" })); setShowUploadModal(true); }} className="flex items-center gap-2 p-3 bg-sena-blue/10 text-sena-blue rounded-xl hover:bg-sena-blue/20 transition-all font-medium text-sm cursor-pointer"><Upload className="w-4 h-4" strokeWidth={1.8} /> Subir Término</button>
                    <button onClick={() => setShowSubjectModal(true)} className="flex items-center gap-2 p-3 bg-warning/10 text-warning rounded-xl hover:bg-warning/20 transition-all font-medium text-sm cursor-pointer"><Layers className="w-4 h-4" strokeWidth={1.8} /> Nueva Competencia</button>
                    <button onClick={() => setActiveTab("documents")} className="flex items-center gap-2 p-3 bg-muted text-muted-foreground rounded-xl hover:bg-muted/80 transition-all font-medium text-sm cursor-pointer"><BookOpen className="w-4 h-4" strokeWidth={1.8} /> Ver Diccionarios</button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* ══ Analytics ══ */}
          {activeTab === "analytics" && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold text-foreground mb-2">Estadísticas y Métricas Formativas</h2>
                <p className="text-muted-foreground">Análisis institucional del rendimiento formativo y evaluaciones CEFR</p>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {analyticsKpis.map((kpi, i) => (
                  <motion.div key={i} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.1 }}
                    className="bg-white rounded-2xl p-5 border border-border shadow-sm hover:-translate-y-1 hover:shadow-lg transition-all duration-300 cursor-pointer">
                    <div className="flex items-center justify-between mb-3">
                      <div className={`w-11 h-11 bg-${kpi.color}/10 rounded-xl flex items-center justify-center`}>
                        <kpi.icon className={`w-5 h-5 text-${kpi.color}`} strokeWidth={1.8} />
                      </div>
                      <div className={`flex items-center gap-1 text-xs font-medium ${kpi.up ? 'text-sena-green' : 'text-destructive'}`}>
                        {kpi.up ? <ChevronUp className="w-3 h-3" strokeWidth={1.8} /> : <ChevronDown className="w-3 h-3" strokeWidth={1.8} />}{kpi.trend}
                      </div>
                    </div>
                    <p className="text-2xl font-bold text-foreground">{kpi.value}</p>
                    <p className="text-sm text-muted-foreground">{kpi.label}</p>
                  </motion.div>
                ))}
              </div>
              <div className="grid lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl p-6 border border-border shadow-sm">
                  <h3 className="font-semibold text-foreground mb-6">Distribucion por Nivel</h3>
                  <div className="h-64">
                    {testResults.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <RechartsPie>
                          <Pie
                            data={levelDistributionData}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={90}
                            paddingAngle={5}
                            dataKey="value"
                            label={({ percent }) => `${(percent * 100).toFixed(0)}%`}
                          >
                            {levelDistributionData.map((level, index) => <Cell key={index} fill={level.color} />)}
                          </Pie>
                          <Tooltip />
                        </RechartsPie>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                        Sin pruebas registradas
                      </div>
                    )}
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    {levelDistributionData.map(level => (
                      <div key={level.name} className="text-center">
                        <div className="w-3 h-3 rounded-full mx-auto mb-1" style={{ backgroundColor: level.color }} />
                        <p className="text-xs font-medium text-foreground">{level.value}</p>
                        <p className="text-[11px] text-muted-foreground truncate">{level.name}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="bg-white rounded-2xl p-6 border border-border shadow-sm">
                  <h3 className="font-semibold text-foreground mb-6">Tendencia de Puntuaciones</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={scoreTrendData}>
                        <defs>
                          <linearGradient id="colorPromedio" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#39A900" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#39A900" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis dataKey="mes" stroke="#9ca3af" fontSize={12} />
                        <YAxis stroke="#9ca3af" fontSize={12} />
                        <Tooltip contentStyle={{ backgroundColor: 'white', borderRadius: '12px', border: '1px solid #e5e7eb' }} />
                        <Area type="monotone" dataKey="promedio" stroke="#39A900" strokeWidth={2} fillOpacity={1} fill="url(#colorPromedio)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
                    <div className="rounded-xl bg-muted/50 p-3">
                      <p className="text-muted-foreground">Total pruebas</p>
                      <p className="text-lg font-bold text-foreground">{testResults.length}</p>
                    </div>
                    <div className="rounded-xl bg-muted/50 p-3">
                      <p className="text-muted-foreground">Aprobadas</p>
                      <p className="text-lg font-bold text-sena-green">{passedTests}</p>
                    </div>
                    <div className="rounded-xl bg-muted/50 p-3">
                      <p className="text-muted-foreground">Aprendices evaluados</p>
                      <p className="text-lg font-bold text-sena-blue">{testedStudentIds.size}</p>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* ══ Users ══ */}
          {activeTab === "users" && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900">Gestión de Usuarios</h2>
                  <p className="text-slate-500 text-sm">
                    {isSuperAdmin ? "Control total — puedes cambiar roles, activar/desactivar y eliminar usuarios" : "Administra usuarios, roles y estados de cuenta"}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button onClick={loadDataFromApi} className="flex items-center gap-2 px-4 py-2 border border-slate-200 bg-white rounded-lg text-slate-600 hover:bg-slate-50 transition-all text-sm cursor-pointer">
                    <RefreshCw className="w-4 h-4" strokeWidth={1.8} /> Actualizar
                  </button>
                  <button onClick={() => setShowUserModal(true)}
                    className="bg-[#39A900] hover:bg-[#2d8500] text-white px-4 py-2 rounded-lg font-medium shadow-xs flex items-center gap-2 cursor-pointer text-sm transition-colors">
                    <Plus className="w-4 h-4" strokeWidth={1.8} /> + Nuevo Usuario
                  </button>
                </div>
              </div>

              <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 flex-wrap bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                <div className="relative flex-1 min-w-[260px]">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" strokeWidth={1.8} />
                  <input
                    type="text"
                    placeholder="Buscar por nombre, correo, documento o ficha..."
                    value={searchTerm}
                    onChange={e => {
                      setSearchTerm(e.target.value);
                      setUserCurrentPage(1);
                    }}
                    className="w-full h-10 pl-10 pr-4 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#39A900] focus:border-transparent text-sm shadow-xs"
                  />
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs font-semibold gap-1">
                    {[
                      { id: "all", label: "Todos" },
                      { id: "student", label: "Aprendices" },
                      { id: "teacher", label: "Instructores" },
                      { id: "admin", label: "Administradores" },
                    ].map((pill) => (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => {
                          setFilterRole(pill.id);
                          setUserCurrentPage(1);
                        }}
                        className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                          filterRole === pill.id
                            ? "bg-white text-slate-900 font-bold shadow-xs border border-slate-200"
                            : "text-slate-500 hover:text-slate-900 hover:bg-white/60"
                        }`}
                      >
                        {pill.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative">
                    <select
                      value={filterUserStatus}
                      onChange={e => {
                        setFilterUserStatus(e.target.value);
                        setUserCurrentPage(1);
                      }}
                      className="h-9 pl-3 pr-8 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#39A900] focus:border-transparent appearance-none cursor-pointer text-xs font-medium text-slate-700 shadow-xs"
                    >
                      <option value="all">Todos los estados</option>
                      <option value="active">Activo</option>
                      <option value="inactive">Inactivo</option>
                    </select>
                  </div>
                </div>
              </div>

              {isLoading ? (
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-12 text-center">
                  <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#39A900] border-t-transparent mb-3" />
                  <p className="text-sm font-medium text-slate-900">Cargando usuarios desde el servidor...</p>
                  <p className="text-xs text-slate-500 mt-1">Conectando con el servicio de autenticación institucional</p>
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-600 font-semibold">
                          <th className="text-left py-3.5 px-5 font-semibold">Usuario (Nombre y Correo)</th>
                          <th className="text-left py-3.5 px-5 font-semibold">Documento</th>
                          <th className="text-left py-3.5 px-5 font-semibold">Rol Institucional</th>
                          <th className="text-left py-3.5 px-5 font-semibold">Programa / Ficha</th>
                          <th className="text-left py-3.5 px-5 font-semibold">Estado</th>
                          <th className="text-left py-3.5 px-5 font-semibold">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {paginatedUsers.map(user => {
                          const isSelf = user.id === authUser?.id;
                          const isTargetSuperAdmin = user.role === "superadmin";
                          const canModify = canModifyUserActions(user);
                          const canOpenPermissions = canEditUserPermissions(user);

                          return (
                            <tr key={user.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                              <td className="py-3.5 px-5">
                                <div className="flex items-center gap-3.5">
                                  <div
                                    className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 border ${
                                      user.role === 'superadmin' || user.role === 'admin'
                                        ? 'bg-purple-50 text-purple-700 border-purple-200'
                                        : user.role === 'teacher'
                                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    }`}
                                  >
                                    {user.name.charAt(0).toUpperCase()}
                                  </div>
                                  <div className="min-w-0 max-w-[220px]">
                                    <div className="flex items-center gap-2">
                                      <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[220px] inline-block" title={user.name}>
                                        {user.name}
                                      </span>
                                      {isSelf && (
                                        <span className="text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-1.5 py-0.5 rounded-full font-medium shrink-0">
                                          Tú
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs text-slate-500 font-normal truncate max-w-[220px]" title={user.email}>{user.email}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 px-5 whitespace-nowrap">
                                <span className="text-xs font-mono font-medium text-slate-700 dark:text-slate-300">
                                  {user.docType ? `${user.docType} ` : ""}{user.docNum || "—"}
                                </span>
                              </td>
                              <td className="py-3.5 px-5 whitespace-nowrap">
                                {(() => {
                                  const currentRole = (user.role || 'APRENDIZ').toUpperCase();
                                  const isProtectedSuperAdmin = currentRole === 'SUPERADMIN' || user.role === 'superadmin';
                                  const isRowUpdating = updatingUserRoleId === user.id;
                                  const selectValue = 
                                    user.role === 'student' || currentRole === 'APRENDIZ' ? 'APRENDIZ' :
                                    user.role === 'teacher' || currentRole === 'INSTRUCTOR' ? 'INSTRUCTOR' :
                                    user.role === 'admin' || currentRole === 'ADMIN' || currentRole === 'ADMINISTRADOR' ? 'ADMINISTRADOR' :
                                    currentRole;

                                  return isSelf || isProtectedSuperAdmin ? (
                                    <span
                                      className={`rounded-full px-3 py-1 text-xs font-semibold inline-flex items-center gap-1.5 opacity-90 cursor-not-allowed ${ROLE_COLORS[user.role] || 'bg-slate-100 text-slate-600'}`}
                                      title={isSelf ? "Tu cuenta activa (No modificable)" : "Super Administrador (Protegido)"}
                                    >
                                      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
                                      {ROLE_LABELS[user.role] || user.role}
                                    </span>
                                  ) : (
                                    <div className="relative inline-flex items-center text-left">
                                      <select
                                        value={selectValue}
                                        disabled={currentRole === 'SUPERADMIN' || isProtectedSuperAdmin || isRowUpdating}
                                        onChange={(e) => handleChangeUserRole(user.id, e.target.value)}
                                        className="rounded-lg pl-3 pr-8 py-1.5 text-xs font-semibold cursor-pointer transition-all border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:border-slate-400 shadow-xs focus:outline-none focus:ring-2 focus:ring-[#39A900] disabled:opacity-50 disabled:cursor-not-allowed appearance-none"
                                        title="Cambiar rol institucional"
                                      >
                                        <option value="APRENDIZ">APRENDIZ</option>
                                        <option value="INSTRUCTOR">INSTRUCTOR</option>
                                        <option value="ADMINISTRADOR">ADMINISTRADOR</option>
                                      </select>
                                      <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                                        {isRowUpdating ? (
                                          <div className="w-3.5 h-3.5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
                                        ) : (
                                          <ChevronDown className="w-3.5 h-3.5 opacity-60 text-slate-500" />
                                        )}
                                      </div>
                                    </div>
                                  );
                                })()}
                              </td>
                              <td className="py-3.5 px-5 whitespace-nowrap">
                                {user.programs && user.programs.length > 0 ? (
                                  <div className="flex items-center gap-1.5 max-w-[280px]">
                                    <span className="text-xs text-slate-700 dark:text-slate-200 font-medium truncate max-w-[180px]" title={user.programs[0].name}>
                                      {user.programs[0].name}
                                    </span>
                                    {user.programs[0].ficha_code && (
                                      <span className="font-mono text-[10px] bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 px-1.5 py-0.5 rounded font-semibold border border-emerald-200 dark:border-emerald-800 shrink-0">
                                        {user.programs[0].ficha_code}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  (() => {
                                    const progRaw = user.program || "—";
                                    const match = progRaw.match(/(.*?)(?:\s*[-–]?\s*Ficha\s*[:#-]?\s*(\d+)|$)/i);
                                    const name = match && match[1] && match[1].trim() ? match[1].trim() : progRaw;
                                    const ficha = match && match[2] ? match[2] : null;
                                    return (
                                      <div className="flex items-center gap-1.5 max-w-[280px]">
                                        <span className="text-xs text-slate-700 dark:text-slate-200 font-medium truncate max-w-[180px]" title={progRaw}>
                                          {name}
                                        </span>
                                        {ficha && (
                                          <span className="font-mono text-[10px] bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 px-1.5 py-0.5 rounded font-semibold border border-emerald-200 dark:border-emerald-800 shrink-0">
                                            {ficha}
                                          </span>
                                        )}
                                      </div>
                                    );
                                  })()
                                )}
                              </td>
                              <td className="py-3.5 px-5 whitespace-nowrap">
                                <button
                                  onClick={() => canModify && handleToggleUserStatus(user.id)}
                                  disabled={!canModify}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                                    user.status === "active"
                                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100/80"
                                      : "bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200/70"
                                  }`}
                                >
                                  {user.status === "active" ? (
                                    <><UserCheck className="w-3.5 h-3.5 text-emerald-600" strokeWidth={1.8} /> Activo</>
                                  ) : (
                                    <><UserX className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.8} /> Inactivo</>
                                  )}
                                </button>
                              </td>
                              <td className="py-3.5 px-5 whitespace-nowrap">
                                <div className="flex items-center gap-1">
                                  {canModify && (
                                    <button
                                      type="button"
                                      onClick={() => handleEditUserData(user)}
                                      className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                      title="Editar información"
                                      aria-label="Editar información del usuario"
                                    >
                                      <Pencil className="w-4 h-4" strokeWidth={1.8} />
                                    </button>
                                  )}
                                  {canOpenPermissions && (
                                    <button
                                      type="button"
                                      onClick={() => handleEditUserPermissions(user)}
                                      className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                                      title="Configurar permisos"
                                      aria-label="Configurar permisos"
                                    >
                                      <Settings className="w-4 h-4" strokeWidth={1.8} />
                                    </button>
                                  )}
                                  {canModify && !isTargetSuperAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => setUserToDelete(user)}
                                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                      title="Eliminar usuario permanentemente"
                                      aria-label="Eliminar usuario"
                                    >
                                      <Trash2 className="w-4 h-4" strokeWidth={1.8} />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                        {filteredUsers.length === 0 && (
                          <tr>
                            <td colSpan={6} className="py-16 text-center">
                              <div className="flex flex-col items-center justify-center p-6 text-slate-500">
                                <div className="w-16 h-16 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center mb-3">
                                  <Users className="w-8 h-8 text-slate-400" strokeWidth={1.5} />
                                </div>
                                <p className="text-base font-semibold text-slate-900">No se encontraron usuarios</p>
                                <p className="text-sm text-slate-500 mt-1 max-w-sm">
                                  {searchTerm || filterRole !== 'all' || filterUserStatus !== 'all'
                                    ? "No hay resultados que coincidan con los filtros de búsqueda aplicados."
                                    : "No hay usuarios registrados en el sistema institucional."}
                                </p>
                              </div>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Paginación de Usuarios */}
                  {filteredUsers.length > 0 && (
                    <div className="flex flex-col sm:flex-row items-center justify-between px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 gap-3">
                      <div className="flex items-center gap-3 flex-wrap">
                        <p className="text-xs text-slate-500">
                          Mostrando <span className="font-semibold text-slate-900">{(safeUserCurrentPage - 1) * effectiveUserPageSize + 1}</span> a{" "}
                          <span className="font-semibold text-slate-900">{Math.min(safeUserCurrentPage * effectiveUserPageSize, filteredUsers.length)}</span> de{" "}
                          <span className="font-semibold text-slate-900">{filteredUsers.length}</span> usuarios
                        </p>

                        <div className="flex items-center gap-1.5 border-l border-slate-200 pl-3">
                          <span className="text-xs text-slate-500 font-medium">Filas:</span>
                          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold shadow-2xs">
                            {([10, 25, 50, "all"] as const).map((size) => (
                              <button
                                key={size}
                                type="button"
                                onClick={() => {
                                  setUserPageSize(size);
                                  setUserCurrentPage(1);
                                }}
                                className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                                  userPageSize === size
                                    ? "bg-[#39A900] text-white font-bold shadow-2xs"
                                    : "text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                                }`}
                              >
                                {size === "all" ? "Todos" : size}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {totalUserPages > 1 ? (
                          <>
                            <button
                              type="button"
                              disabled={safeUserCurrentPage <= 1}
                              onClick={() => setUserCurrentPage(p => Math.max(1, p - 1))}
                              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                              title="Página anterior"
                              aria-label="Página anterior"
                            >
                              <ChevronLeft className="w-4 h-4" />
                            </button>
                            <span className="text-xs font-semibold px-2 text-slate-900">
                              Página {safeUserCurrentPage} de {totalUserPages}
                            </span>
                            <button
                              type="button"
                              disabled={safeUserCurrentPage >= totalUserPages}
                              onClick={() => setUserCurrentPage(p => Math.min(totalUserPages, p + 1))}
                              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                              title="Página siguiente"
                              aria-label="Página siguiente"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </>
                        ) : (
                          <span className="text-xs font-medium text-slate-500 px-2">
                            Página 1 de 1
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          )}

          {/* ══ Mesa de Ayuda: Soporte y PQRS (Tickets) ══ */}
          {activeTab === "tickets" && (() => {
            const filteredTickets = supportTickets.filter((ticket) => {
              const matchesStatus = ticketStatusFilter === "ALL" || ticket.status === ticketStatusFilter;
              const matchesCategory = ticketCategoryFilter === "ALL" || ticket.category === ticketCategoryFilter;
              const term = ticketSearchTerm.toLowerCase().trim();
              if (!term) return matchesStatus && matchesCategory;
              const matchesSearch =
                (ticket.subject || "").toLowerCase().includes(term) ||
                (ticket.description || "").toLowerCase().includes(term) ||
                (ticket.user_name || "").toLowerCase().includes(term) ||
                (ticket.user_email || "").toLowerCase().includes(term);
              return matchesStatus && matchesCategory && matchesSearch;
            });

            const totalTicketPages = Math.max(1, Math.ceil(filteredTickets.length / ticketPageSize));
            const safeTicketCurrentPage = Math.min(Math.max(1, ticketCurrentPage), totalTicketPages);
            const paginatedTickets = filteredTickets.slice(
              (safeTicketCurrentPage - 1) * ticketPageSize,
              safeTicketCurrentPage * ticketPageSize
            );

            const openCount = supportTickets.filter(t => t.status === "ABIERTO").length;
            const inProgressCount = supportTickets.filter(t => t.status === "EN_PROCESO").length;
            const resolvedCount = supportTickets.filter(t => t.status === "RESUELTO" || t.status === "CERRADO").length;

            return (
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                {/* Encabezado Principal */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-border shadow-xs">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-sena-green flex items-center justify-center">
                      <LifeBuoy className="w-6 h-6" strokeWidth={1.8} />
                    </div>
                    <div>
                      <h2 className="text-2xl font-bold text-foreground tracking-tight">
                        Mesa de Ayuda y PQRS
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Gestión, seguimiento y resolución de solicitudes de soporte técnico e inquietudes académicas
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={loadDataFromApi}
                    className="flex items-center gap-2 px-4 py-2.5 border border-border rounded-xl text-muted-foreground hover:bg-muted transition-all text-sm self-start sm:self-auto cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" strokeWidth={1.8} /> Actualizar
                  </button>
                </div>

                {/* Métricas KPI de Tickets */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white p-5 rounded-2xl border border-border shadow-xs">
                    <p className="text-xs text-muted-foreground font-medium">Total Tickets</p>
                    <p className="text-2xl font-bold text-foreground mt-1">{supportTickets.length}</p>
                    <span className="text-[11px] text-muted-foreground mt-0.5 block">Histórico de radicados</span>
                  </div>
                  <div className="bg-white p-5 rounded-2xl border border-border shadow-xs">
                    <p className="text-xs text-amber-700 font-medium flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" /> Abiertos / Pendientes
                    </p>
                    <p className="text-2xl font-bold text-amber-700 mt-1">{openCount}</p>
                    <span className="text-[11px] text-amber-600 mt-0.5 block">Requieren atención</span>
                  </div>
                  <div className="bg-white p-5 rounded-2xl border border-border shadow-xs">
                    <p className="text-xs text-blue-700 font-medium flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5" /> En Proceso
                    </p>
                    <p className="text-2xl font-bold text-blue-700 mt-1">{inProgressCount}</p>
                    <span className="text-[11px] text-blue-600 mt-0.5 block">En revisión por equipo</span>
                  </div>
                  <div className="bg-white p-5 rounded-2xl border border-border shadow-xs">
                    <p className="text-xs text-emerald-700 font-medium flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Resueltos / Cerrados
                    </p>
                    <p className="text-2xl font-bold text-emerald-700 mt-1">{resolvedCount}</p>
                    <span className="text-[11px] text-emerald-600 mt-0.5 block">Casos atendidos</span>
                  </div>
                </div>

                {/* Filtros y Búsqueda */}
                <div className="bg-white p-4 rounded-2xl border border-border shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
                  <div className="relative w-full md:w-80">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <input
                      type="text"
                      placeholder="Buscar por usuario, asunto o detalle..."
                      value={ticketSearchTerm}
                      onChange={(e) => {
                        setTicketSearchTerm(e.target.value);
                        setTicketCurrentPage(1);
                      }}
                      className="w-full pl-10 pr-8 py-2.5 bg-muted/30 border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sena-green/50"
                    />
                    {ticketSearchTerm && (
                      <button
                        type="button"
                        onClick={() => {
                          setTicketSearchTerm("");
                          setTicketCurrentPage(1);
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-xs"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                    {/* Filtro por Categoría */}
                    <div className="relative">
                      <select
                        value={ticketCategoryFilter}
                        onChange={(e) => {
                          setTicketCategoryFilter(e.target.value);
                          setTicketCurrentPage(1);
                        }}
                        className="py-2 px-3 bg-muted/40 border border-border rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-sena-green/50 appearance-none cursor-pointer pr-7"
                      >
                        <option value="ALL">Todas las categorías</option>
                        <option value="TECNICA">Incidencia Técnica</option>
                        <option value="EXAMEN">Examen / Evaluación</option>
                        <option value="CALIFICACION">Calificación / Puntaje</option>
                        <option value="SUGERENCIA">Sugerencia</option>
                        <option value="OTRO">Otro</option>
                      </select>
                      <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                    </div>

                    {/* Filtro por Estado */}
                    <div className="flex items-center gap-1 overflow-x-auto">
                      {(["ALL", "ABIERTO", "EN_PROCESO", "RESUELTO", "CERRADO"] as const).map((st) => {
                        const count = st === "ALL" ? supportTickets.length : supportTickets.filter(t => t.status === st).length;
                        const labels: Record<string, string> = {
                          ALL: "Todos",
                          ABIERTO: "Abiertos",
                          EN_PROCESO: "En Proceso",
                          RESUELTO: "Resueltos",
                          CERRADO: "Cerrados",
                        };
                        const isActive = ticketStatusFilter === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => {
                              setTicketStatusFilter(st);
                              setTicketCurrentPage(1);
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                              isActive
                                ? "bg-sena-green text-white shadow-xs"
                                : "bg-muted text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            <span>{labels[st]}</span>
                            <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${isActive ? "bg-white/20 text-white" : "bg-slate-200 text-slate-700"}`}>
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Tabla de Tickets */}
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                  {filteredTickets.length === 0 ? (
                    <div className="py-16 text-center text-slate-500 space-y-2">
                      <LifeBuoy className="w-10 h-10 mx-auto text-slate-300" strokeWidth={1.5} />
                      <p className="text-sm font-semibold text-slate-900">No se encontraron tickets con los filtros aplicados</p>
                      <p className="text-xs text-slate-500">Prueba modificando los términos de búsqueda o el estado seleccionado.</p>
                    </div>
                  ) : (
                    <>
                      <div className="overflow-x-auto">
                        <table className="w-full">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                              <th className="py-3.5 px-4 font-semibold">Radicado</th>
                              <th className="py-3.5 px-4 font-semibold">Usuario</th>
                              <th className="py-3.5 px-4 font-semibold">Categoría</th>
                              <th className="py-3.5 px-4 font-semibold">Asunto y Descripción</th>
                              <th className="py-3.5 px-4 font-semibold">Fecha</th>
                              <th className="py-3.5 px-4 font-semibold">Estado</th>
                              <th className="py-3.5 px-4 text-right font-semibold">Acción</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 text-xs">
                            {paginatedTickets.map((ticket) => {
                              const statusStyles: Record<string, string> = {
                                ABIERTO: "bg-amber-50 text-amber-700 border-amber-200",
                                EN_PROCESO: "bg-blue-50 text-blue-700 border-blue-200",
                                RESUELTO: "bg-emerald-50 text-emerald-700 border-emerald-200",
                                CERRADO: "bg-slate-100 text-slate-600 border-slate-200",
                              };
                              const statusLabels: Record<string, string> = {
                                ABIERTO: "Abierto",
                                EN_PROCESO: "En Proceso",
                                RESUELTO: "Resuelto",
                                CERRADO: "Cerrado",
                              };
                              return (
                                <tr key={ticket.ticket_id} className="hover:bg-slate-50/80 transition-colors">
                                  <td className="py-3.5 px-4 font-mono font-bold text-sena-blue">
                                    #TK-{ticket.ticket_id}
                                  </td>
                                  <td className="py-3.5 px-4">
                                    <div className="min-w-0 max-w-[200px]">
                                      <p className="font-semibold text-slate-900 truncate" title={ticket.user_name || "Usuario"}>
                                        {ticket.user_name || "Usuario SENA"}
                                      </p>
                                      <p className="text-[11px] text-slate-500 truncate" title={ticket.user_email}>
                                        {ticket.user_email || "Sin correo"}
                                      </p>
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-4">
                                    <span className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                                      {ticket.category}
                                    </span>
                                  </td>
                                  <td className="py-3.5 px-4">
                                    <div className="min-w-0 max-w-[280px]">
                                      <p className="font-semibold text-slate-900 truncate" title={ticket.subject}>
                                        {ticket.subject}
                                      </p>
                                      <p className="text-[11px] text-slate-500 truncate mt-0.5" title={ticket.description}>
                                        {ticket.description}
                                      </p>
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                                    {new Date(ticket.created_at).toLocaleDateString("es-CO")}
                                  </td>
                                  <td className="py-3.5 px-4 whitespace-nowrap">
                                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusStyles[ticket.status] || "bg-slate-100 text-slate-700 border-slate-200"}`}>
                                      {statusLabels[ticket.status] || ticket.status}
                                    </span>
                                  </td>
                                  <td className="py-3.5 px-4 text-right">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedTicket(ticket);
                                        setTicketNewStatus(ticket.status);
                                        setTicketAdminNotes(ticket.admin_notes || "");
                                      }}
                                      className="px-3 py-1.5 rounded-lg bg-[#39A900]/10 text-[#39A900] hover:bg-[#39A900] hover:text-white transition-all font-semibold text-xs cursor-pointer"
                                    >
                                      Gestionar
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Paginación de Tickets */}
                      {totalTicketPages > 1 && (
                        <div className="flex flex-col sm:flex-row items-center justify-between px-4 py-3 border-t border-slate-200 bg-slate-50/70 gap-3">
                          <p className="text-xs text-slate-500">
                            Mostrando <span className="font-semibold text-slate-900">{(safeTicketCurrentPage - 1) * ticketPageSize + 1}</span> a{" "}
                            <span className="font-semibold text-slate-900">{Math.min(safeTicketCurrentPage * ticketPageSize, filteredTickets.length)}</span> de{" "}
                            <span className="font-semibold text-slate-900">{filteredTickets.length}</span> tickets
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={safeTicketCurrentPage <= 1}
                              onClick={() => setTicketCurrentPage((p) => Math.max(1, p - 1))}
                              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                              title="Página anterior"
                            >
                              <ChevronLeft className="w-4 h-4" />
                            </button>
                            <span className="text-xs font-semibold px-2 text-slate-900">
                              Página {safeTicketCurrentPage} de {totalTicketPages}
                            </span>
                            <button
                              type="button"
                              disabled={safeTicketCurrentPage >= totalTicketPages}
                              onClick={() => setTicketCurrentPage((p) => Math.min(totalTicketPages, p + 1))}
                              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                              title="Página siguiente"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </motion.div>
            );
          })()}

          {/* ══ Diccionarios: Gestión Multi-Programa por Ficha (Explorador Desacoplado en Modal) ══ */}
          {activeTab === "documents" && (() => {
            const currentProgramDocs = documents.filter(d => matchesSelectedProgram(d.program, selectedAdminProgram));
            const progAudios = currentProgramDocs.filter(d => Boolean(d.audio || d.audioUrl)).length;
            const progImages = currentProgramDocs.filter(d => Boolean(d.image || d.imageUrl)).length;
            const progVideos = currentProgramDocs.filter(d => Boolean(d.video || d.videoUrl)).length;

            return (
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                {/* 1. Cabecera Principal Institucional */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#39A900]">
                        <BookMarked className="w-5 h-5" strokeWidth={1.8} />
                      </div>
                      <div>
                        <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                          Gestión de Diccionarios Técnicos por Ficha/Programa
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Administración institucional de vocabulario técnico, pronunciación nativa y recursos pedagógicos multimedia por programa de formación.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
                    {(authUser?.role === "admin" || authUser?.role === "superadmin") && (
                      <button
                        type="button"
                        onClick={() => {
                          setUploadForm(prev => ({ ...prev, subjectId: "Speaking", program: selectedAdminProgram }));
                          setShowUploadModal(true);
                        }}
                        className="px-4 py-2 bg-[#39A900] hover:bg-[#2d8500] text-white text-xs font-medium rounded-lg transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <Plus className="w-4 h-4" strokeWidth={1.8} />
                        <span>+ Agregar Término</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* 2. Barra de Selección de Programa / Ficha Activa */}
                <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-700">
                      <GraduationCap className="w-5 h-5 text-[#39A900]" strokeWidth={1.8} />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Programa de Formación Activo</h3>
                      <p className="text-[11px] text-slate-500">Selecciona el programa para visualizar o cargar su vocabulario técnico</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Botones de acceso rápido */}
                    {["ADSO", "Mecánica Industrial", "Producción Multimedia"].map((prog) => {
                      const isSelected = matchesSelectedProgram(selectedAdminProgram, prog);
                      const count = documents.filter(d => matchesSelectedProgram(d.program, prog)).length;
                      return (
                        <button
                          key={prog}
                          type="button"
                          onClick={() => setSelectedAdminProgram(prog)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                            isSelected
                              ? "bg-[#39A900] text-white shadow-xs"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                          }`}
                        >
                          <span>{prog}</span>
                          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                            isSelected ? "bg-white/20 text-white" : "bg-white text-slate-500 border border-slate-200"
                          }`}>
                            {count}
                          </span>
                        </button>
                      );
                    })}

                    {/* Selector desplegable con todos los programas */}
                    <div className="relative">
                      <select
                        value={selectedAdminProgram}
                        onChange={(e) => setSelectedAdminProgram(e.target.value)}
                        className="h-9 px-3 bg-white border border-slate-300 rounded-md text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#39A900] focus:border-transparent cursor-pointer max-w-[200px] truncate shadow-xs"
                        title="Seleccionar programa de formación SENA"
                      >
                        <option value="ADSO">ADSO (Análisis y Desarrollo de Software)</option>
                        <option value="Mecánica Industrial">Mecánica Industrial</option>
                        <option value="Producción Multimedia">Producción Multimedia</option>
                        {senaPrograms.filter(p => !p.includes("ADSO") && !p.includes("Mecánica Industrial") && !p.includes("Producción Multimedia")).map(p => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* 3. TARJETA CENTRAL ENCAPSULADA DEL PROGRAMA ACTIVO */}
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-6">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-bold tracking-wider uppercase px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          PROGRAMA DE FORMACIÓN SENA
                        </span>
                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                          CEFR A1 — B2
                        </span>
                      </div>
                      <h3 className="text-2xl font-bold text-slate-900 tracking-tight">
                        Vocabulario Técnico {getProgramDisplayName(selectedAdminProgram)} — {currentProgramDocs.length} Términos Disponibles
                      </h3>
                      <p className="text-sm text-slate-500 max-w-3xl leading-relaxed">
                        Repositorio central de vocabulario técnico, pronunciación nativa y recursos pedagógicos multimedia asociados a la ficha de formación.
                      </p>
                    </div>
                  </div>

                  {/* Métricas del Programa: Palabras, Imágenes y Audios */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                      <span className="text-xs text-slate-500 font-medium block mb-1">Palabras</span>
                      <span className="text-2xl font-bold text-slate-900 font-mono">
                        {currentProgramDocs.length}
                      </span>
                      <span className="text-[10px] text-[#39A900] block mt-0.5 font-medium">Términos Disponibles</span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                      <span className="text-xs text-slate-500 font-medium block mb-1">Imágenes</span>
                      <span className="text-2xl font-bold text-slate-900 font-mono">
                        {progImages}
                      </span>
                      <span className="text-[10px] text-[#39A900] block mt-0.5 font-medium">Imágenes técnicas</span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                      <span className="text-xs text-slate-500 font-medium block mb-1">Audios</span>
                      <span className="text-2xl font-bold text-slate-900 font-mono">
                        {progAudios}
                      </span>
                      <span className="text-[10px] text-[#39A900] block mt-0.5 font-medium">Audios del diccionario</span>
                    </div>
                  </div>

                  {/* Botonera de Acción en la Tarjeta o Estado Vacío Formal */}
                  {currentProgramDocs.length === 0 ? (
                    <div className="bg-slate-50 rounded-xl border border-dashed border-slate-200 p-8 sm:p-10 text-center space-y-3">
                      <BookOpen className="w-12 h-12 text-slate-400 mx-auto mb-3" strokeWidth={1.8} />
                      <h4 className="text-lg font-bold text-slate-900">Diccionario en construcción</h4>
                      <p className="text-xs sm:text-sm text-slate-500 max-w-lg mx-auto leading-relaxed">
                        Actualmente no hay términos técnicos registrados para el programa{" "}
                        <strong className="text-slate-900">{selectedAdminProgram}</strong>. Tu instructor cargará el vocabulario técnico próximamente.
                      </p>
                      {(authUser?.role === "admin" || authUser?.role === "superadmin") && (
                        <div className="pt-3 flex items-center justify-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setUploadForm(prev => ({ ...prev, subjectId: "Speaking", program: selectedAdminProgram }));
                              setShowUploadModal(true);
                            }}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#39A900] hover:bg-[#2d8500] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                            <span>+ Agregar Primer Término para {selectedAdminProgram}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 pt-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setShowDictionaryExplorerModal(true)}
                        className="bg-[#39A900] hover:bg-[#2d8500] text-white font-medium px-5 py-2.5 rounded-lg shadow-xs transition-all flex items-center gap-2 text-sm cursor-pointer"
                      >
                        <BookOpen className="w-4 h-4" strokeWidth={1.8} />
                        <span>Abrir Diccionario</span>
                      </button>

                      {(authUser?.role === "admin" || authUser?.role === "superadmin") && (
                        <button
                          type="button"
                          onClick={() => {
                            setUploadForm(prev => ({ ...prev, subjectId: "Speaking", program: selectedAdminProgram }));
                            setShowUploadModal(true);
                          }}
                          className="border border-slate-300 text-slate-700 hover:bg-slate-50 font-medium px-4 py-2.5 rounded-lg transition-all flex items-center gap-1.5 text-sm shadow-2xs cursor-pointer"
                        >
                          <Plus className="w-4 h-4" strokeWidth={1.8} />
                          <span>+ Agregar Término</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* 4. Directorio Institucional de Diccionarios por Programa */}
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-6 border-b border-slate-200">
                    <div>
                      <h4 className="text-base font-bold text-slate-900">Directorio Institucional de Diccionarios por Ficha</h4>
                      <p className="text-xs text-slate-500">Monitoreo y administración independiente por cada programa de formación</p>
                    </div>
                    <span className="text-xs text-slate-500 font-medium">
                      Total: {documents.length} términos registrados
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider bg-slate-50">
                          <th className="py-3.5 px-5 font-semibold">Programa / Ficha</th>
                          <th className="py-3.5 px-5 font-semibold">Términos</th>
                          <th className="py-3.5 px-5 font-semibold">Multimedia</th>
                          <th className="py-3.5 px-5 font-semibold">Estado</th>
                          <th className="py-3.5 px-5 text-right font-semibold">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-xs">
                        {[
                          { name: "ADSO", title: "ADSO (Análisis y Desarrollo de Software)" },
                          { name: "Mecánica Industrial", title: "Mecánica Industrial" },
                          { name: "Producción Multimedia", title: "Producción Multimedia" },
                          ...senaPrograms.filter(p => !p.includes("ADSO") && !p.includes("Mecánica Industrial") && !p.includes("Producción Multimedia")).map(p => ({ name: p, title: p }))
                        ].map(progItem => {
                          const pDocs = documents.filter(d => matchesSelectedProgram(d.program, progItem.name));
                          const isCurrent = matchesSelectedProgram(progItem.name, selectedAdminProgram);
                          const hasTerms = pDocs.length > 0;
                          const aCount = pDocs.filter(d => Boolean(d.audio || d.audioUrl)).length;
                          const iCount = pDocs.filter(d => Boolean(d.image || d.imageUrl)).length;

                          return (
                            <tr key={progItem.name} className={`hover:bg-slate-50/80 transition-colors ${isCurrent ? "bg-emerald-50/30" : ""}`}>
                              <td className="py-3.5 px-5 font-semibold text-slate-900">
                                <div className="flex items-center gap-2">
                                  <GraduationCap className="w-4 h-4 text-slate-400" />
                                  <span>{progItem.title}</span>
                                  {isCurrent && (
                                    <span className="text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold px-2 py-0.5 rounded-full">
                                      Seleccionado
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3.5 px-5 font-mono font-medium text-slate-900">
                                {pDocs.length}
                              </td>
                              <td className="py-3.5 px-5 text-slate-500">
                                {hasTerms ? `${aCount} audios • ${iCount} imágenes` : "Sin recursos"}
                              </td>
                              <td className="py-3.5 px-5">
                                {hasTerms ? (
                                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    Activo ({pDocs.length})
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                    En construcción
                                  </span>
                                )}
                              </td>
                              <td className="py-3.5 px-5 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedAdminProgram(progItem.name);
                                      if (hasTerms) {
                                        setShowDictionaryExplorerModal(true);
                                      }
                                    }}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                                      isCurrent
                                        ? "bg-[#39A900] text-white"
                                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                                    }`}
                                  >
                                    {hasTerms ? "Ver Términos" : "Seleccionar"}
                                  </button>
                                  {(authUser?.role === "admin" || authUser?.role === "superadmin") && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedAdminProgram(progItem.name);
                                        setUploadForm(prev => ({ ...prev, subjectId: "Speaking", program: progItem.name }));
                                        setShowUploadModal(true);
                                      }}
                                      className="px-2.5 py-1.5 text-slate-700 hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium transition cursor-pointer"
                                      title={`Agregar término para ${progItem.name}`}
                                    >
                                      + Término
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </motion.div>
            );
          })()}

          {/* ══ Competencias Evaluadas Oficiales del Marco CEFR ══ */}
          {activeTab === "subjects" && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              {/* Cabecera Principal */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-border shadow-xs">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sena-green/10 text-sena-green border border-sena-green/20">
                      Marco Oficial CEFR / MCER
                    </span>
                    <span className="text-xs font-semibold text-muted-foreground">
                      4 Macrohabilidades • Cobertura 100%
                    </span>
                  </div>
                  <h2 className="text-2xl font-bold text-foreground tracking-tight">
                    Competencias Lingüísticas Evaluadas
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Estructura curricular de las 4 habilidades formativas del marco CEFR: Reading, Listening, Speaking y Writing
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setActiveTab("documents")}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-border bg-white hover:bg-muted/60 text-xs font-bold text-foreground transition-all cursor-pointer shadow-2xs"
                  >
                    <BookOpen className="w-4 h-4 text-sena-green" />
                    <span>Ver Diccionarios Técnicos</span>
                  </button>
                </div>
              </div>

              {/* Barra de KPIs Globales del Marco Evaluativo */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Competencias Oficiales</span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-2xl font-black text-foreground">4</span>
                    <span className="text-xs text-emerald-600 font-bold">100% Activas</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Reading, Listening, Writing, Speaking</p>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Ponderación por Habilidad</span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-2xl font-black text-sena-blue">25%</span>
                    <span className="text-xs text-muted-foreground">Equitativa</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Total marco evaluativo: 100%</p>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Niveles Acreditados</span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-2xl font-black text-amber-600">A1 - B2</span>
                    <span className="text-xs text-muted-foreground">CEFR</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Diagnóstico progresivo del aprendiz</p>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Motor de Evaluación</span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-2xl font-black text-purple-600">Híbrido</span>
                    <span className="text-xs text-emerald-600 font-bold">IA Speech</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Audio nativo, lectura, texto y voz</p>
                </div>
              </div>

              {/* Grid de las 4 Competencias Lingüísticas Oficiales CEFR */}
              <div className="grid md:grid-cols-2 gap-5">
                {SYSTEM_COMPETENCIAS.map((comp) => {
                  const linkedDocs = documents.filter(comp.matches);
                  const IconComp = comp.icon;

                  let bankMetricLabel = "Reactivos en Examen";
                  let bankMetricValue = "";
                  if (comp.id === "Reading") {
                    const count = questions.filter(q => q.type === "multiple" || !q.type || (q.category && q.category.toLowerCase().includes("reading")) || (q as any).skill === "reading").length;
                    bankMetricLabel = "Banco de Preguntas";
                    bankMetricValue = `${count} preguntas contextuales`;
                  } else if (comp.id === "Listening") {
                    const audioDocsCount = documents.filter(d => Boolean(d.audio || d.audioUrl)).length;
                    bankMetricLabel = "Audios Nativo / Listening";
                    bankMetricValue = `${audioDocsCount} pistas streaming`;
                  } else if (comp.id === "Writing") {
                    const count = questions.filter(q => q.type === "writing" || (q.category && q.category.toLowerCase().includes("writing"))).length;
                    bankMetricLabel = "Rúbrica de Redacción";
                    bankMetricValue = `${count > 0 ? count : 4} casos prácticos`;
                  } else if (comp.id === "Speaking") {
                    const count = questions.filter(q => q.type === "speaking" || (q.category && q.category.toLowerCase().includes("speaking"))).length;
                    bankMetricLabel = "Evaluación Fonética";
                    bankMetricValue = `${count > 0 ? count : 4} ejercicios de voz`;
                  }

                  return (
                    <motion.div
                      key={comp.id}
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="bg-white rounded-2xl p-6 border border-border shadow-sm hover:shadow-md transition-all relative overflow-hidden flex flex-col justify-between"
                    >
                      {/* Borde superior identificador */}
                      <div className="absolute top-0 left-0 right-0 h-1.5" style={{ backgroundColor: comp.color }} />

                      <div>
                        {/* Cabecera de la Tarjeta */}
                        <div className="flex items-start justify-between gap-3 mb-4 pt-1">
                          <div className="flex items-center gap-3">
                            <div
                              className="w-12 h-12 rounded-xl flex items-center justify-center shadow-2xs"
                              style={{ backgroundColor: `${comp.color}15`, color: comp.color }}
                            >
                              <IconComp className="w-6 h-6" strokeWidth={2} />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <h3 className="font-extrabold text-lg text-foreground tracking-tight">
                                  {comp.name}
                                </h3>
                                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-muted text-muted-foreground">
                                  {comp.code}
                                </span>
                              </div>
                              <p className="text-xs text-muted-foreground font-medium">{comp.nameEn}</p>
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-1.5">
                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${comp.badgeBg}`}>
                              Ponderación {comp.weightPercentage}%
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              {comp.status} en Examen
                            </span>
                          </div>
                        </div>

                        {/* Descripción Curricular */}
                        <p className="text-xs text-muted-foreground leading-relaxed mb-4">
                          {comp.description}
                        </p>

                        {/* Modalidad de Evaluación */}
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 mb-4 space-y-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                            Modalidad en el Examen
                          </span>
                          <p className="text-xs font-medium text-slate-700 leading-snug">
                            {comp.evaluationMode}
                          </p>
                        </div>

                        {/* Niveles Evaluados */}
                        <div className="flex items-center gap-2 mb-4">
                          <span className="text-xs font-bold text-muted-foreground">Niveles CEFR:</span>
                          <div className="flex gap-1.5">
                            {comp.levels.map((lvl) => (
                              <span
                                key={lvl}
                                className="px-2 py-0.5 rounded-md text-[11px] font-mono font-extrabold bg-muted text-foreground border border-border"
                              >
                                {lvl}
                              </span>
                            ))}
                          </div>
                        </div>

                        {/* Resultados de Aprendizaje */}
                        <div className="space-y-1.5 mb-4">
                          <span className="text-[11px] font-bold text-foreground block">
                            Resultados de Aprendizaje SENA (RAP):
                          </span>
                          <ul className="space-y-1 text-xs text-muted-foreground">
                            {comp.learningOutcomes.map((ra, idx) => (
                              <li key={idx} className="flex items-start gap-2">
                                <Check className="w-3.5 h-3.5 text-sena-green flex-shrink-0 mt-0.5" />
                                <span>{ra}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        {/* Métricas Operacionales de Banco y Vocabulario */}
                        <div className="grid grid-cols-2 gap-2.5 mb-5 p-3 rounded-xl bg-slate-50 border border-slate-100">
                          <div>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                              {bankMetricLabel}
                            </span>
                            <span className="text-xs font-extrabold text-foreground">
                              {bankMetricValue}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                              Léxico Técnico Vinculado
                            </span>
                            <span className="text-xs font-extrabold text-sena-green">
                              {linkedDocs.length} términos en diccionario
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Pie de Tarjeta con Métricas Reales */}
                      <div className="pt-4 border-t border-border flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 text-muted-foreground font-semibold">
                          <BookMarked className="w-4 h-4 text-sena-green" />
                          <span>Ponderación oficial: {comp.weightPercentage}% del marco CEFR</span>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab("documents");
                            setFilterCategory("all");
                          }}
                          className="font-bold text-sena-blue hover:text-emerald-700 hover:underline flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <span>Ver Vocabulario</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </div>
      </main>
      {/* ══ Modal Institucional: Crear Usuario ══ */}
      <AnimatePresence>
        {showUserModal && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-lg w-full max-h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden border border-border relative"
            >
              {/* Botón de cierre rápido 'X' */}
              <button 
                type="button"
                onClick={() => {
                  setShowUserModal(false);
                  setUserModalError("");
                }} 
                className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors z-10 cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5"/>
              </button>

              {/* Cabecera Fija */}
              <div className="p-5 sm:p-6 border-b border-border bg-white dark:bg-slate-900 shrink-0 pr-12">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-sena-green/10 text-sena-green flex items-center justify-center font-bold shadow-xs">
                    <Users className="w-5 h-5" strokeWidth={2} />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-foreground">Crear Nuevo Usuario</h3>
                    <p className="text-xs text-muted-foreground">Registro institucional en la plataforma WorkLex SENA</p>
                  </div>
                </div>
              </div>

              {/* Cuerpo con scroll interno suave */}
              <div className="overflow-y-auto px-6 py-4 flex-1 space-y-4">
                {/* Banner de Alerta Compacta tipo Cápsula */}
                {userModalError && (
                  <div className="px-3.5 py-2.5 text-sm rounded-xl border border-rose-200 bg-rose-50/90 text-rose-700 dark:bg-rose-950/40 dark:border-rose-800/60 dark:text-rose-300 flex items-center justify-between gap-3 shadow-2xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertTriangle className="w-4 h-4 flex-shrink-0 text-rose-500" />
                      <span className="font-medium truncate">{userModalError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUserModalError("")}
                      className="text-rose-500 hover:text-rose-700 dark:hover:text-rose-200 p-1 rounded-md hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors shrink-0 cursor-pointer"
                      aria-label="Cerrar alerta"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <form id="create-user-form" onSubmit={handleAddUser} className="space-y-4">
                {/* Nombre Completo */}
                <div>
                  <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1.5">
                    Nombre Completo <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newUser.name}
                    onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                    placeholder="Ej. Juan Carlos Rodríguez"
                    className="w-full px-3.5 py-2.5 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-sena-green/50 bg-white"
                  />
                </div>

                {/* Correo Electrónico Institucional */}
                <div>
                  <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1.5">
                    Correo Electrónico Institucional <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={newUser.email}
                    onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                    placeholder="Ej. jcrodriguez@soy.sena.edu.co o @sena.edu.co"
                    className="w-full px-3.5 py-2.5 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-sena-green/50 bg-white"
                  />
                </div>

                {/* Tipo de Documento y Número */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1.5">
                      Tipo de Documento <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={newUser.doc_type}
                      onChange={(e) => setNewUser({ ...newUser, doc_type: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-sena-green/50 bg-white"
                    >
                      <option value="CC">Cédula de Ciudadanía (CC)</option>
                      <option value="TI">Tarjeta de Identidad (TI)</option>
                      <option value="CE">Cédula de Extranjería (CE)</option>
                      <option value="PS">Pasaporte (PS)</option>
                      <option value="OT">Otro Documento (OT)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1.5">
                      Número de Documento <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={newUser.doc_num}
                      onChange={(e) => setNewUser({ ...newUser, doc_num: e.target.value.replace(/\D/g, "") })}
                      placeholder="Ej. 1098765432"
                      className="w-full px-3.5 py-2.5 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-sena-green/50 bg-white"
                    />
                  </div>
                </div>

                {/* Teléfono y Rol */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1.5">
                      Teléfono Móvil
                    </label>
                    <input
                      type="tel"
                      value={newUser.phone_num}
                      onChange={(e) => setNewUser({ ...newUser, phone_num: e.target.value })}
                      placeholder="Ej. 3001234567"
                      className="w-full px-3.5 py-2.5 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-sena-green/50 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1.5">
                      Rol Asignado <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={newUser.role}
                      onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-sena-green/50 bg-white font-semibold"
                    >
                      <option value="student">Aprendiz</option>
                      <option value="teacher">Instructor</option>
                      <option value="admin">Administrador</option>
                    </select>
                  </div>
                </div>

                {/* Programa SENA y Ficha (si aprendiz o instructor) */}
                {(newUser.role === "student" || newUser.role === "teacher") && (
                  <div className="bg-muted/30 p-3.5 rounded-xl border border-border space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1.5">
                        Programa de Formación <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={newUser.program}
                        onChange={(e) => setNewUser({ ...newUser, program: e.target.value })}
                        required
                        className="w-full px-3.5 py-2 text-xs border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-sena-green/50 bg-white"
                      >
                        {SENA_OFFICIAL_PROGRAMS.map((prog) => (
                          <option key={prog} value={prog}>
                            {prog}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1.5">
                        Número de Ficha {newUser.role === "student" && <span className="text-rose-500">*</span>}
                      </label>
                      <input
                        type="text"
                        required={newUser.role === "student"}
                        value={newUser.ficha}
                        onChange={(e) => setNewUser({ ...newUser, ficha: e.target.value.replace(/\D/g, "") })}
                        placeholder="Ej. 2711894"
                        className="w-full px-3.5 py-2 text-xs border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-sena-green/50 bg-white"
                      />
                      <p className="text-[11px] text-muted-foreground mt-1">
                        Código numérico único del grupo o ficha de formación SENA.
                      </p>
                    </div>
                  </div>
                )}

                {/* Contraseña Temporal y Generador */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-foreground uppercase tracking-wider">
                      Contraseña Temporal <span className="text-rose-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleGeneratePassword}
                      className="text-xs font-bold text-sena-green hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Generar Contraseña Segura</span>
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPasswordInModal ? "text" : "password"}
                      required
                      minLength={6}
                      value={newUser.password}
                      onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-sena-green/50 bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasswordInModal((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1 cursor-pointer"
                      title={showPasswordInModal ? "Ocultar contraseña" : "Ver contraseña"}
                    >
                      {showPasswordInModal ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    El usuario podrá actualizar su contraseña tras iniciar sesión en la plataforma.
                  </p>
                </div>

                </form>
              </div>

              {/* Pie de formulario fijo con Cancelar y Crear Usuario */}
              <div className="p-4 sm:p-5 border-t border-border bg-slate-50 dark:bg-slate-900/80 flex gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowUserModal(false);
                    setUserModalError("");
                  }}
                  disabled={isCreatingUser}
                  className="flex-1 py-2.5 text-sm font-semibold rounded-xl border border-border hover:bg-muted text-muted-foreground transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  form="create-user-form"
                  disabled={isCreatingUser}
                  className="flex-1 bg-sena-green hover:bg-emerald-700 text-white py-2.5 rounded-xl font-bold transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isCreatingUser ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Creando Usuario...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>Crear Usuario</span>
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ══ Modal de Confirmación: Eliminar Usuario Real (Hard Delete) ══ */}
      <AnimatePresence>
        {userToDelete && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden border border-border relative p-6 flex flex-col gap-4"
            >
              <button
                type="button"
                onClick={() => setUserToDelete(null)}
                className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Cerrar"
                disabled={isDeletingUser}
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/60 flex items-center justify-center shrink-0">
                  <Trash2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-foreground">Eliminar Usuario</h3>
                  <p className="text-xs text-muted-foreground">¿Deseas eliminar a <strong className="text-foreground">{userToDelete.name}</strong>? Esta acción liberará su correo institucional y borrará sus registros de la base de datos.</p>
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-border text-sm space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[200px]">{userToDelete.name}</span>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-300 capitalize">{userToDelete.role}</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{userToDelete.email}</p>
                {userToDelete.program && (
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">{userToDelete.program}</p>
                )}
              </div>

              <div className="px-3 py-2 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-xl text-xs text-amber-700 dark:text-amber-400 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>El usuario y su documento asociado quedarán libres para volver a ser registrados.</span>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setUserToDelete(null)}
                  disabled={isDeletingUser}
                  className="flex-1 py-2.5 rounded-xl border border-border hover:bg-muted text-muted-foreground font-semibold text-sm transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteUser}
                  disabled={isDeletingUser}
                  className="flex-1 bg-red-600 hover:bg-red-700 text-white py-2.5 rounded-xl font-bold text-sm transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isDeletingUser ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Eliminando...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      <span>Eliminar</span>
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ══ Modal: Editar Permisos ══ */}
      <AnimatePresence>
        {showEditUserModal && selectedUser && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-lg max-h-[88vh] flex flex-col shadow-2xl relative border border-border overflow-hidden"
            >
              <button
                type="button"
                onClick={() => { setShowEditUserModal(false); setSelectedUser(null); }}
                className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors z-10 cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="p-6 pb-4 border-b border-border pr-12 shrink-0">
                <h3 className="text-xl font-bold text-foreground">Editar Permisos</h3>
                <p className="text-sm text-muted-foreground">{selectedUser.name}</p>
              </div>
              <div className="overflow-y-auto px-6 py-4 flex-1">
                <PermissionsEditor
                  permissions={selectedUser.permissions}
                  onSave={handleSaveUserPermissions}
                  onCancel={() => { setShowEditUserModal(false); setSelectedUser(null); }}
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ══ Modal: Editar Datos Usuario ══ */}
      <AnimatePresence>
        {showEditDataModal && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-md max-h-[88vh] flex flex-col shadow-2xl relative border border-border overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setShowEditDataModal(false)}
                className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors z-10 cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="p-6 pb-4 border-b border-border pr-12 shrink-0">
                <h3 className="text-xl font-bold text-foreground">Editar Usuario</h3>
                <p className="text-sm text-muted-foreground">Modifica los datos básicos</p>
              </div>
              <div className="overflow-y-auto px-6 py-4 flex-1">
                <form id="edit-user-data-form" onSubmit={handleSaveUserData} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1.5">
                      Nombre completo
                    </label>
                    <input
                      type="text"
                      maxLength={45}
                      value={editUserData.name}
                      onChange={(e) =>
                        setEditUserData({ ...editUserData, name: e.target.value })
                      }
                      required
                      className="w-full px-4 py-2.5 border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-sena-green/50 bg-white dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1.5">
                      Email
                    </label>
                    <input
                      type="email"
                      value={editUserData.email}
                      onChange={(e) =>
                        setEditUserData({ ...editUserData, email: e.target.value })
                      }
                      required
                      className="w-full px-4 py-2.5 border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-sena-green/50 bg-white dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1.5">
                      Teléfono
                    </label>
                    <input
                      type="text"
                      value={editUserData.phone_num}
                      onChange={(e) =>
                        setEditUserData({ ...editUserData, phone_num: e.target.value })
                      }
                      className="w-full px-4 py-2.5 border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-sena-green/50 bg-white dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1.5">
                      Rol Institucional
                    </label>
                    <select
                      value={editUserData.role}
                      disabled={editUserData.role === 'superadmin' || editUserData.id === authUser?.id}
                      onChange={(e) =>
                        setEditUserData({ ...editUserData, role: e.target.value as any })
                      }
                      className="w-full px-4 py-2.5 border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-sena-green/50 bg-white dark:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <option value="student">Aprendiz</option>
                      <option value="teacher">Instructor</option>
                      <option value="admin">Administrador</option>
                      {editUserData.role === 'superadmin' && <option value="superadmin">Super Administrador</option>}
                    </select>
                  </div>
                  {(editUserData.role === "teacher" || editUserData.role === "student") && (
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-1.5">
                        Programa SENA
                      </label>
                      <select
                        value={editUserData.program}
                        onChange={(e) =>
                          setEditUserData({ ...editUserData, program: e.target.value })
                        }
                        required
                        className="w-full px-4 py-2.5 border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-sena-green/50 bg-white dark:bg-slate-800"
                      >
                        <option value="">Seleccionar programa</option>
                        {senaPrograms.map(p => <option key={p} value={p}>{p}</option>)}
                      </select>
                    </div>
                  )}
                </form>
              </div>
              <div className="p-4 sm:p-5 border-t border-border bg-slate-50 dark:bg-slate-900/80 flex gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowEditDataModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-border hover:bg-muted text-muted-foreground font-medium transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  form="edit-user-data-form"
                  className="flex-1 bg-sena-green text-white py-2.5 rounded-xl hover:bg-emerald-700 transition-all font-medium cursor-pointer"
                >
                  Guardar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ══ Modal: Nueva Competencia Lingüística ══ */}
      <AnimatePresence>
        {showSubjectModal && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-bold text-foreground">Nueva Competencia Lingüística</h3>
                <button onClick={() => setShowSubjectModal(false)} className="p-2 hover:bg-muted rounded-lg transition-colors cursor-pointer"><X className="w-5 h-5" strokeWidth={1.8} /></button>
              </div>
              <form onSubmit={handleAddSubject} className="space-y-4">
                <div><label className="block text-sm font-medium text-foreground mb-1.5">Nombre</label>
                  <input type="text" value={newSubject.name} onChange={e => setNewSubject({ ...newSubject, name: e.target.value })} required placeholder="Ej: Fonética Técnica / Speaking" className="w-full px-4 py-2.5 border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-sena-green/50" /></div>
                <div><label className="block text-sm font-medium text-foreground mb-1.5">Descripción</label>
                  <textarea value={newSubject.description} onChange={e => setNewSubject({ ...newSubject, description: e.target.value })} required rows={3} className="w-full px-4 py-2.5 border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-sena-green/50 resize-none" /></div>
                <div><label className="block text-sm font-medium text-foreground mb-1.5">Color</label>
                  <div className="flex gap-2">
                    {["#39A900", "#1F4E78", "#D89E00", "#E21B3C", "#9333EA", "#06B6D4"].map(color => (
                      <button key={color} type="button" onClick={() => setNewSubject({ ...newSubject, color })}
                        className={`w-10 h-10 rounded-xl transition-all ${newSubject.color === color ? "ring-2 ring-offset-2 ring-foreground scale-110" : ""}`}
                        style={{ backgroundColor: color }} />
                    ))}
                  </div></div>
                <div className="flex gap-3 pt-4">
                  <button type="submit" className="flex-1 bg-sena-green text-white py-2.5 rounded-xl hover:bg-sena-green-dark transition-all font-medium">Crear</button>
                  <button type="button" onClick={() => setShowSubjectModal(false)} className="flex-1 bg-muted text-muted-foreground py-2.5 rounded-xl font-medium">Cancelar</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ══ Modal: Explorador de Vocabulario Técnico por Ficha (Ventana Emergente Desacoplada) ══ */}
      <AnimatePresence>
        {showDictionaryExplorerModal && (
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
                      <h3 className="text-xl font-bold text-foreground tracking-tight">
                        Vocabulario Técnico {getProgramTitle(undefined, selectedAdminProgram)} — {filteredDocs.length} Términos Disponibles
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        Explorador multimedia de pronunciación nativa y recursos técnicos — <span className="font-semibold text-emerald-600 dark:text-emerald-400">{filteredDocs.length} Términos Disponibles</span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDictionaryExplorerModal(false)}
                    className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                    title="Cerrar explorador"
                  >
                    <X className="w-6 h-6" strokeWidth={1.8} />
                  </button>
                </div>

                {/* Switcher de Pestañas: Vocabulario Técnico vs Videos del Programa (3) */}
                <div className="flex items-center gap-3 border-b border-slate-100 pt-1 -mb-1">
                  <button
                    type="button"
                    onClick={() => setDictModalTab("vocab")}
                    className={`pb-2.5 px-3 text-xs sm:text-sm font-semibold border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
                      dictModalTab === "vocab"
                        ? "border-emerald-600 text-emerald-700"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Vocabulario Técnico</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono font-medium">
                      {filteredDocs.length}
                    </span>
                  </button>
                </div>

                {/* Filtros: Buscador en Vivo, Filtro por Competencia y Nivel CEFR (sólo en pestaña Vocabulario) */}
                {dictModalTab === "vocab" && (
                  <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 pt-1">
                    {/* Buscador en Vivo */}
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" strokeWidth={1.8} />
                      <input
                        type="text"
                        placeholder="Buscar por término técnico o definición (ej. Polymorphism, Database, API)..."
                        value={searchDocTerm}
                        onChange={e => setSearchDocTerm(e.target.value)}
                        className="w-full pl-10 pr-9 py-2 rounded-xl border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      />
                      {searchDocTerm && (
                        <button
                          type="button"
                          onClick={() => setSearchDocTerm("")}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                          <X className="w-4 h-4" strokeWidth={1.8} />
                        </button>
                      )}
                    </div>

                    {/* Filtro por Competencia Lingüística Evaluada */}
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
                      <span className="text-xs text-muted-foreground font-medium mr-1">Competencia:</span>
                      {["all", "Speaking", "Writing", "Grammar", "Listening"].map(comp => (
                        <button
                          key={comp}
                          type="button"
                          onClick={() => setFilterDocCompetence(comp)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                            filterDocCompetence === comp
                              ? "bg-emerald-600 text-white shadow-xs font-semibold"
                              : "bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted"
                          }`}
                        >
                          {comp === "all" ? "Todas" : comp}
                        </button>
                      ))}
                    </div>

                    {/* Filtro por Nivel CEFR */}
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
                      <span className="text-xs text-muted-foreground font-medium mr-1">Nivel:</span>
                      {["all", "A1", "A2", "B1", "B2"].map(lvl => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setFilterDocLevel(lvl)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                            filterDocLevel === lvl
                              ? "bg-emerald-600 text-white shadow-xs font-semibold"
                              : "bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted"
                          }`}
                        >
                          {lvl === "all" ? "Todos" : lvl}
                        </button>
                      ))}

                      {(filterDocLevel !== "all" || filterDocCompetence !== "all" || searchDocTerm) && (
                        <button
                          type="button"
                          onClick={() => {
                            setFilterDocLevel("all");
                            setFilterDocCompetence("all");
                            setSearchDocTerm("");
                          }}
                          className="ml-2 text-xs text-rose-600 hover:underline flex items-center gap-1 font-medium whitespace-nowrap"
                        >
                          <RotateCcw className="w-3 h-3" strokeWidth={1.8} />
                          Restablecer
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Cuerpo del Modal (Grid Responsivo o Galería de Videos con preload="metadata") */}
              <div className="overflow-y-auto p-6 flex-1 bg-slate-50/50">
                {dictModalTab === "vocab" ? (
                  filteredDocs.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                      {filteredDocs.map(doc => (
                        <VocabCard
                          key={doc.id}
                          doc={doc as any}
                          selectedProgram={selectedAdminProgram}
                          onDelete={handleDeleteDocument}
                          onEdit={handleEditDocument}
                          onOpenLightbox={(d) => setSelectedLightboxDoc(d)}
                          userRole={authUser?.role || "admin"}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-16 bg-white rounded-2xl border border-border p-8 shadow-xs space-y-3 max-w-lg mx-auto my-8">
                      <FolderOpen className="w-12 h-12 text-muted-foreground/40 mx-auto" strokeWidth={1.8} />
                      <h3 className="font-bold text-foreground text-base">No se encontraron términos</h3>
                      <p className="text-xs text-muted-foreground max-w-md mx-auto">
                        No hay términos que coincidan con la búsqueda o filtros seleccionados en este momento.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setFilterDocLevel("all");
                          setFilterDocCompetence("all");
                          setSearchDocTerm("");
                        }}
                        className="px-4 py-2 bg-muted text-foreground rounded-xl text-xs font-semibold hover:bg-muted/80 transition-all inline-flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.8} />
                        Limpiar Filtros
                      </button>
                    </div>
                  )
                ) : null}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ══ Modal: Visor de Imágenes Lightbox HD en Pantalla Completa ══ */}
      <AnimatePresence>
        {selectedLightboxDoc && (
          <ImageLightboxModal
            item={selectedLightboxDoc}
            onClose={() => setSelectedLightboxDoc(null)}
          />
        )}
      </AnimatePresence>

      {/* ══ Modal: Añadir Término / Recurso al Diccionario ══ */}
      <AnimatePresence>
        {showUploadModal && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="bg-white rounded-2xl p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-xl font-bold text-foreground">Añadir Término / Recurso al Diccionario</h3>
                  <p className="text-xs text-muted-foreground">Almacenamiento seguro interno vía MinIO y PostgreSQL</p>
                </div>
                <button
                  onClick={() => {
                    setShowUploadModal(false);
                    resetUploadForm();
                  }}
                  className="p-2 hover:bg-muted rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" strokeWidth={1.8} />
                </button>
              </div>

              <form onSubmit={handleFileUpload} className="space-y-4">
                {/* Palabra / Término */}
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Palabra o Término en Inglés *</label>
                  <input
                    type="text"
                    required
                    value={uploadForm.word}
                    onChange={e => setUploadForm({ ...uploadForm, word: e.target.value })}
                    placeholder="Ej. Polymorphism, Refactoring, Container..."
                    className="w-full px-3.5 py-2.5 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sena-green/50"
                  />
                </div>

                {/* Carga de Medios: Imagen y Audio */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Imagen del Término */}
                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1">
                      Imagen del Término (.png, .jpg, .webp)
                    </label>
                    <div className={`border-2 border-dashed rounded-xl p-3 text-center transition-colors cursor-pointer ${uploadForm.imageFile ? "border-emerald-500 bg-emerald-50/20" : "border-border hover:border-emerald-500/40"}`}>
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp"
                        onChange={e => {
                          if (e.target.files?.[0]) {
                            const file = e.target.files[0];
                            setUploadForm(prev => ({
                              ...prev,
                              imageFile: file,
                              imagePreviewUrl: URL.createObjectURL(file),
                            }));
                          }
                        }}
                        className="hidden"
                        id="image-file-upload"
                      />
                      <label htmlFor="image-file-upload" className="cursor-pointer block">
                        {uploadForm.imageFile ? (
                          <div className="flex flex-col items-center gap-1">
                            <ImageIcon className="w-6 h-6 text-emerald-600" strokeWidth={1.8} />
                            <p className="text-xs font-semibold text-foreground truncate max-w-[150px]">{uploadForm.imageFile.name}</p>
                            <span className="text-[10px] text-emerald-600 font-medium">Cambiar imagen</span>
                          </div>
                        ) : uploadForm.imagePreviewUrl ? (
                          <div className="flex flex-col items-center gap-1">
                            <img src={uploadForm.imagePreviewUrl} alt="Preview" className="w-12 h-12 object-contain rounded" />
                            <span className="text-[10px] text-emerald-600 font-medium">Imagen actual</span>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center gap-1 py-1">
                            <ImageIcon className="w-6 h-6 text-muted-foreground" strokeWidth={1.8} />
                            <p className="text-xs font-medium text-foreground">Seleccionar imagen</p>
                            <p className="text-[10px] text-muted-foreground">PNG, JPG, WEBP</p>
                          </div>
                        )}
                      </label>
                    </div>
                  </div>

                  {/* Audio de Pronunciación */}
                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1">
                      Audio de Pronunciación (.mp3, .wav)
                    </label>
                    <div className={`border-2 border-dashed rounded-xl p-3 text-center transition-colors cursor-pointer ${uploadForm.audioFile ? "border-purple-500 bg-purple-50/20" : "border-border hover:border-purple-500/40"}`}>
                      <input
                        type="file"
                        accept=".mp3,.wav,.ogg,.m4a"
                        onChange={e => {
                          if (e.target.files?.[0]) {
                            const file = e.target.files[0];
                            setUploadForm(prev => ({
                              ...prev,
                              audioFile: file,
                              audioPreviewUrl: URL.createObjectURL(file),
                            }));
                          }
                        }}
                        className="hidden"
                        id="audio-file-upload"
                      />
                      <label htmlFor="audio-file-upload" className="cursor-pointer block">
                        {uploadForm.audioFile ? (
                          <div className="flex flex-col items-center gap-1">
                            <Music className="w-6 h-6 text-purple-600" strokeWidth={1.8} />
                            <p className="text-xs font-semibold text-foreground truncate max-w-[150px]">{uploadForm.audioFile.name}</p>
                            <span className="text-[10px] text-purple-600 font-medium">Cambiar audio</span>
                          </div>
                        ) : uploadForm.audioPreviewUrl ? (
                          <div className="flex flex-col items-center gap-1">
                            <Music className="w-6 h-6 text-purple-600" strokeWidth={1.8} />
                            <audio controls src={uploadForm.audioPreviewUrl} className="w-full h-6 mt-1" />
                          </div>
                        ) : (
                          <div className="flex flex-col items-center gap-1 py-1">
                            <Music className="w-6 h-6 text-muted-foreground" strokeWidth={1.8} />
                            <p className="text-xs font-medium text-foreground">Seleccionar audio</p>
                            <p className="text-[10px] text-muted-foreground">MP3, WAV, OGG</p>
                          </div>
                        )}
                      </label>
                    </div>
                  </div>
                </div>

                {/* Competencia Lingüística Evaluada y Programa SENA */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1">Competencia Lingüística Evaluada *</label>
                    <select
                      required
                      value={uploadForm.subjectId}
                      onChange={e => setUploadForm({ ...uploadForm, subjectId: e.target.value })}
                      className="w-full px-3 py-2 border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sena-green/50 bg-background text-foreground"
                    >
                      <option value="Speaking">Speaking (Producción Oral y Fonética)</option>
                      <option value="Writing">Writing (Expresión Escrita y Redacción)</option>
                      <option value="Grammar">Grammar (Gramática y Sintaxis)</option>
                      <option value="Listening">Listening (Comprensión Auditiva)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1">Programa / Ficha SENA *</label>
                    <select
                      value={uploadForm.program}
                      onChange={e => setUploadForm({ ...uploadForm, program: e.target.value })}
                      className="w-full px-3 py-2 border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sena-green/50 bg-background text-foreground cursor-pointer"
                    >
                      <option value="ADSO">ADSO — Análisis y Desarrollo de Software</option>
                      <option value="Mecánica Industrial">Mecánica Industrial</option>
                      <option value="Producción Multimedia">Producción Multimedia</option>
                      {senaPrograms.filter(p => !p.includes("ADSO") && !p.includes("Mecánica Industrial") && !p.includes("Producción Multimedia")).map(prog => (
                        <option key={prog} value={prog}>{prog}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Nivel Marco CEFR */}
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Nivel Marco CEFR *</label>
                  <select
                    value={uploadForm.level}
                    onChange={e => setUploadForm({ ...uploadForm, level: e.target.value })}
                    className="w-full px-3 py-2 border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sena-green/50 bg-background text-foreground"
                  >
                    <option value="A1">A1 (Acceso)</option>
                    <option value="A2">A2 (Plataforma)</option>
                    <option value="B1">B1 (Umbral)</option>
                    <option value="B2">B2 (Avanzado)</option>
                  </select>
                </div>

                {/* Definición y Sinónimos */}
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">
                    Definición en Inglés / Contexto Técnico *
                  </label>
                  <textarea
                    required
                    value={uploadForm.definition}
                    onChange={e => setUploadForm({ ...uploadForm, definition: e.target.value })}
                    rows={2}
                    placeholder="Definición clara y contextualizada en el área de desarrollo de software..."
                    className="w-full px-3 py-2 border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sena-green/50 resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Sinónimos o Términos Relacionados</label>
                  <input
                    type="text"
                    value={uploadForm.synonyms}
                    onChange={e => setUploadForm({ ...uploadForm, synonyms: e.target.value })}
                    placeholder="Separados por comas: clean code, modularity, abstraction"
                    className="w-full px-3 py-2 border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sena-green/50"
                  />
                </div>

                <div className="flex gap-3 pt-3">
                  <button
                    type="submit"
                    disabled={!uploadForm.word.trim() || uploadForm.isUploading}
                    className="flex-1 bg-sena-green text-white py-2.5 rounded-xl hover:bg-sena-green-dark transition-all font-medium text-sm disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-sena-green/20"
                  >
                    {uploadForm.isUploading ? "Subiendo a MinIO..." : "Guardar en Diccionario"}
                  </button>
                  <button
                    type="button"
                    disabled={uploadForm.isUploading}
                    onClick={() => {
                      setShowUploadModal(false);
                      resetUploadForm();
                    }}
                    className="flex-1 bg-muted text-muted-foreground py-2.5 rounded-xl font-medium text-sm hover:bg-muted/80"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {/* ── Modal de Gestión y Resolución de Ticket ── */}
        {selectedTicket && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-border max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between pb-4 border-b border-border">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-sena-green flex items-center justify-center">
                    <LifeBuoy className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-foreground text-base">
                      Gestión de Ticket #{selectedTicket.ticket_id}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {selectedTicket.user_name || "Usuario"} • {selectedTicket.category}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTicket(null)}
                  className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="py-4 space-y-4">
                <div>
                  <label className="text-xs font-semibold text-muted-foreground block mb-1">Asunto</label>
                  <p className="text-sm font-bold text-foreground bg-muted/30 p-3 rounded-xl border border-border">
                    {selectedTicket.subject}
                  </p>
                </div>

                <div>
                  <label className="text-xs font-semibold text-muted-foreground block mb-1">Descripción del Usuario</label>
                  <div className="text-xs text-foreground bg-slate-50 p-3.5 rounded-xl border border-border whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">
                    {selectedTicket.description}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs bg-muted/20 p-3 rounded-xl border border-border">
                  <div>
                    <span className="text-muted-foreground block">Fecha de radicado:</span>
                    <span className="font-semibold text-foreground">
                      {new Date(selectedTicket.created_at).toLocaleString("es-CO")}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Correo remitente:</span>
                    <span className="font-semibold text-foreground truncate block" title={selectedTicket.user_email}>
                      {selectedTicket.user_email || "N/A"}
                    </span>
                  </div>
                </div>

                {/* Selección de nuevo estado */}
                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1.5">
                    Actualizar Estado *
                  </label>
                  <select
                    value={ticketNewStatus}
                    onChange={(e) => setTicketNewStatus(e.target.value)}
                    className="w-full py-2.5 px-3 bg-white border border-border rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-sena-green/50 cursor-pointer"
                  >
                    <option value="ABIERTO">Abierto / Pendiente</option>
                    <option value="EN_PROCESO">En Proceso</option>
                    <option value="RESUELTO">Resuelto</option>
                    <option value="CERRADO">Cerrado</option>
                  </select>
                </div>

                {/* Notas de resolución del Administrador */}
                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1.5">
                    Notas Administrativas / Respuesta al Usuario
                  </label>
                  <textarea
                    rows={3}
                    value={ticketAdminNotes}
                    onChange={(e) => setTicketAdminNotes(e.target.value)}
                    placeholder="Registra la solución brindada, observaciones técnicas o respuesta formal..."
                    className="w-full p-3 bg-white border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sena-green/50 resize-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3 pt-3 border-t border-border">
                <button
                  type="button"
                  disabled={isUpdatingTicket}
                  onClick={() => handleUpdateTicketStatus(selectedTicket.ticket_id)}
                  className="flex-1 py-2.5 px-4 bg-sena-green hover:bg-sena-green-dark text-white rounded-xl font-bold text-xs transition-all shadow-md shadow-sena-green/20 disabled:opacity-50 cursor-pointer"
                >
                  {isUpdatingTicket ? "Actualizando..." : "Guardar Cambios"}
                </button>
                <button
                  type="button"
                  disabled={isUpdatingTicket}
                  onClick={() => setSelectedTicket(null)}
                  className="py-2.5 px-4 bg-muted hover:bg-muted/80 text-muted-foreground rounded-xl font-semibold text-xs transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export { AdminDashboard };
