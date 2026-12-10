import { useEffect, useMemo, useState, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  FileText,
  FolderOpen,
  Image,
  Search,
  Video,
  Volume2,
  VolumeX,
  Plus,
  Edit3,
  Trash2,
  X,
  CheckCircle,
  CheckCircle2,
  Upload,
  Loader2,
  GraduationCap,
  Languages,
  Mic,
  PenTool,
  ImageIcon,
  Code2,
  Cpu,
  ExternalLink,
  AlertCircle,
  Play,
  Pause,
  Layers,
  Sparkles,
  GitBranch,
  RotateCcw,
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
import { UserAccountMenu } from "../components/UserAccountMenu";
import { useAuth } from "../context/AuthContext";
import * as api from "../services/api";
import { BrandLogo } from "../components/BrandLogo";
import { RoleSwitcher } from "../components/RoleSwitcher";
import { resolveMediaUrl } from "../services/api";
import { Document } from "../data/users";
import { toast } from "../components/Toast";

export type DictionaryDocument = Document & {
  audioUrl?: string;
  videoUrl?: string;
  imageUrl?: string;
  level?: string;
  competence?: string;
  skill?: string;
  category?: string;
};

function isGlobalProgram(program?: string | null) {
  const normalized = (program || "").trim().toLowerCase();
  return !normalized || normalized === "todos los programas";
}

function matchesTeacherProgram(docProgram: string | undefined, teacherProgram: string) {
  if (!teacherProgram) return true;
  const tNorm = teacherProgram.trim().toLowerCase();
  const dNorm = (docProgram || "").trim().toLowerCase();
  return dNorm.includes(tNorm) || tNorm.includes(dNorm) || isGlobalProgram(docProgram);
}

export function getTermSemanticIcon(termName?: string) {
  const name = (termName || "").toLowerCase().trim();
  if (
    name.includes("branch") ||
    name.includes("git") ||
    name.includes("repo") ||
    name.includes("merge") ||
    name.includes("commit") ||
    name.includes("pull") ||
    name.includes("checkout")
  ) {
    return GitBranch;
  }
  if (
    name.includes("terminal") ||
    name.includes("debug") ||
    name.includes("test") ||
    name.includes("cli") ||
    name.includes("console") ||
    name.includes("shell") ||
    name.includes("script") ||
    name.includes("command")
  ) {
    return Code2;
  }
  if (
    name.includes("layer") ||
    name.includes("middle") ||
    name.includes("microservice") ||
    name.includes("service") ||
    name.includes("cloud") ||
    name.includes("server") ||
    name.includes("api") ||
    name.includes("backend") ||
    name.includes("docker") ||
    name.includes("deploy")
  ) {
    return Layers;
  }
  return Code2;
}

export const getTablerFallbackIcon = (doc: { name?: string; wordId?: string; competence?: string; skill?: string; category?: string; program?: string; subjectName?: string }) => {
  const prog = ((doc as any).program || (doc as any).subjectName || "").toLowerCase();
  const word = (doc.wordId || doc.name || "").toLowerCase();
  const comp = (doc.competence || doc.skill || doc.category || "").toLowerCase();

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

  // 3. Especialidad: ADSO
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

export function TeacherDictionariesPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [documents, setDocuments] = useState<DictionaryDocument[]>([]);
  const [programVideos, setProgramVideos] = useState<api.ProgramVideo[]>([]);
  const [subjects, setSubjects] = useState<api.ApiSubject[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("all");
  const [selectedLevel, setSelectedLevel] = useState("all");
  const [selectedCompetence, setSelectedCompetence] = useState("all");
  const [isLoading, setIsLoading] = useState(false);

  // Control resiliente de audio y reproductor tolerante a 404
  const [activeAudioUrl, setActiveAudioUrl] = useState<string | null>(null);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [audioErrorMap, setAudioErrorMap] = useState<Record<string, boolean>>({});
  const [audioLoadingMap, setAudioLoadingMap] = useState<Record<string, boolean>>({});
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  // Control tolerante a fallos de imágenes
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});

  // Estados de creación y edición de términos
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "edit">("create");
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Formulario de término
  const [formData, setFormData] = useState({
    name: "",
    level: "A1",
    competence: "Grammar",
    subjectId: "",
    program: "",
    definition: "",
    synonyms: "",
    videoUrl: "",
    audioUrl: "",
    imageUrl: "",
  });

  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);

  const teacherName = user?.name || sessionStorage.getItem("userName") || "Instructor";
  const teacherProgram = user?.program || sessionStorage.getItem("userProgram") || "ADSO";

  const [selectedProgram, setSelectedProgram] = useState<string>(() => {
    const raw = user?.program || sessionStorage.getItem("userProgram") || "ADSO";
    if (raw.toLowerCase().includes("mecanic") || raw.toLowerCase().includes("mecánica")) return "Mecánica Industrial";
    if (raw.toLowerCase().includes("multi") || raw.toLowerCase().includes("multimedia")) return "Producción Multimedia";
    return "ADSO";
  });

  const getCleanProgramParam = (prog?: string) => {
    if (!prog || prog === "all" || prog.toLowerCase() === "todos") return undefined;
    const p = prog.toLowerCase();
    if (p.includes("mecanic") || p.includes("mecánica")) return "Mecanica";
    if (p.includes("multi") || p.includes("multimedia")) return "Multimedia";
    if (p.includes("adso") || p.includes("software")) return "ADSO";
    return prog.split("(")[0].trim() || undefined;
  };

  // Cargar asignaturas disponibles
  useEffect(() => {
    api.getSubjects()
      .then((data) => {
        setSubjects(data);
        if (data.length > 0) {
          setFormData((prev) => ({ ...prev, subjectId: prev.subjectId || data[0].id }));
        }
      })
      .catch((err) => console.error("Error al cargar asignaturas:", err));
  }, []);

  // Cargar documentos desde backend
  const loadDocuments = async () => {
    setIsLoading(true);
    try {
      const cleanProg = getCleanProgramParam(selectedProgram);
      const apiDocs = await api.getDocuments({
        subject: selectedSubject !== "all" ? selectedSubject : undefined,
        level: selectedLevel !== "all" ? selectedLevel : undefined,
        competence: selectedCompetence !== "all" ? selectedCompetence : undefined,
        search: searchTerm || undefined,
        program: cleanProg,
      });

      const convertedDocs: DictionaryDocument[] = apiDocs.map((doc: any) => ({
        id: doc.id,
        name: doc.name || doc.wordId || "",
        subjectId: doc.subjectId,
        subjectName: doc.subjectName,
        program: doc.program,
        uploadedAt: doc.uploadedAt || "",
        fileType: doc.fileType,
        size: doc.size,
        uploadedBy: doc.uploadedBy,
        wordId: doc.wordId || doc.name || "",
        definition: doc.definition || "",
        synonyms: doc.synonyms || "",
        audioUrl: doc.audioUrl,
        videoUrl: doc.videoUrl,
        imageUrl: doc.imageUrl,
        level: doc.level || "A1",
        competence: doc.competence || doc.skill || doc.category || "Grammar",
        skill: doc.skill || doc.competence || "Grammar",
        category: doc.category || doc.competence || "Grammar",
      }));

      setDocuments(convertedDocs);
      const vids = await api.getProgramVideos(cleanProg || selectedProgram || "ADSO").catch(() => []);
      setProgramVideos(convertedDocs.length > 0 && Array.isArray(vids) ? vids : []);
    } catch (error) {
      console.warn("Fallo al conectar con backend:", error);
      setDocuments([]);
      setProgramVideos([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const debounceTimer = setTimeout(() => {
      loadDocuments();
    }, 250);

    return () => clearTimeout(debounceTimer);
  }, [selectedProgram, selectedSubject, selectedLevel, selectedCompetence, searchTerm]);

  // Documentos base según el programa seleccionado
  const baseTeacherDocuments = useMemo(() => {
    if (!selectedProgram || selectedProgram === "all") return documents;
    return documents.filter((doc) => {
      const dp = (doc.program || "").toLowerCase();
      const sp = selectedProgram.toLowerCase();
      if (sp.includes("adso") || sp.includes("software")) {
        return dp.includes("adso") || dp.includes("software") || !dp || dp.includes("análisis");
      }
      if (sp.includes("mecanic") || sp.includes("mecánica")) {
        return dp.includes("mecanic") || dp.includes("mecánica");
      }
      if (sp.includes("multi") || sp.includes("multimedia")) {
        return dp.includes("multi") || dp.includes("multimedia");
      }
      return dp.includes(sp) || sp.includes(dp);
    });
  }, [documents, selectedProgram]);

  // Filtrado estricto acumulativo (AND) para las tarjetas
  const filteredTerms = useMemo(() => {
    return baseTeacherDocuments.filter((term) => {
      // 1. Filtro por búsqueda de texto
      const termName = (term.name || term.wordId || "").toLowerCase();
      const termDef = (term.definition || "").toLowerCase();
      const termSyn = (term.synonyms || "").toLowerCase();
      const query = searchTerm.trim().toLowerCase();
      const matchesSearch = !query || 
        termName.includes(query) ||
        termDef.includes(query) ||
        termSyn.includes(query);

      // 2. Filtro por Habilidad (Category / Skill / Competence)
      const termSkill = (term.skill || term.category || term.competence || "").toLowerCase();
      const targetSkill = selectedCompetence.toLowerCase();
      const matchesSkill = selectedCompetence === "all" || 
        selectedCompetence === "Todas" || 
        selectedCompetence === "Todos" ||
        termSkill === targetSkill ||
        (targetSkill === "listening" && (termSkill.includes("listen") || termSkill.includes("read")));

      // 3. Filtro por Nivel CEFR (A1, A2, B1, B2)
      const termLevel = (term.level || "A1").toUpperCase();
      const targetLevel = selectedLevel.toUpperCase();
      const matchesLevel = selectedLevel === "all" || 
        selectedLevel === "Todos" || 
        selectedLevel === "Todas" ||
        termLevel === targetLevel;

      // 4. Filtro por Asignatura / Área
      const matchesSubject = selectedSubject === "all" || term.subjectId === selectedSubject;

      return matchesSearch && matchesSkill && matchesLevel && matchesSubject;
    });
  }, [baseTeacherDocuments, searchTerm, selectedCompetence, selectedLevel, selectedSubject]);

  // Contadores reactivos en vivo con useMemo según filteredTerms
  const { totalWordsCount, totalAudiosCount, totalImagesCount } = useMemo(() => {
    return {
      totalWordsCount: filteredTerms.length,
      totalAudiosCount: filteredTerms.filter((d) => Boolean(d.audioUrl || (d as any).audio || (d as any).audio_url)).length,
      totalImagesCount: filteredTerms.filter((d) => Boolean(d.imageUrl || (d as any).image || (d as any).image_url)).length,
    };
  }, [filteredTerms]);
  const totalVideosCount = useMemo(() => (filteredTerms.length > 0 ? programVideos.length : 0), [filteredTerms, programVideos]);

  // Contadores dinámicos sincronizados por Habilidad (Category / Skill) y Nivel CEFR
  const skillCounts = useMemo(() => {
    const counts: Record<string, number> = { Speaking: 0, Grammar: 0, Writing: 0, Reading: 0, Listening: 0 };
    filteredTerms.forEach((doc) => {
      const s = doc.skill || doc.category || doc.competence || "Grammar";
      if (counts[s] !== undefined) counts[s]++;
      else if (s.toLowerCase().includes("listen")) counts.Listening++;
    });
    return counts;
  }, [filteredTerms]);

  const levelCounts = useMemo(() => {
    const counts: Record<string, number> = { A1: 0, A2: 0, B1: 0, B2: 0 };
    filteredTerms.forEach((doc) => {
      const lvl = (doc.level || "A1").toUpperCase();
      if (counts[lvl] !== undefined) counts[lvl]++;
    });
    return counts;
  }, [filteredTerms]);

  const handleResetFilters = () => {
    setSearchTerm("");
    setSelectedLevel("all");
    setSelectedCompetence("all");
    setSelectedSubject("all");
  };

  const programLabel = selectedProgram && selectedProgram !== "all" ? selectedProgram : (teacherProgram || "tu programa de formación");

  // Reproducción exclusiva de audios reales de MinIO (sin voz robótica)
  const handlePlayAudio = async (docId: string, rawAudioUrl?: string, wordText?: string) => {
    const label = wordText || docId;

    // 1. Si vuelve a presionar el mismo término, pausar inmediatamente
    if (playingAudioId === docId) {
      if (audioPlayerRef.current && !audioPlayerRef.current.paused) {
        audioPlayerRef.current.pause();
      }
      setPlayingAudioId(null);
      return;
    }

    // 2. Detener cualquier reproducción previa
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }

    // 3. Verificar existencia real en MinIO
    const candidate = rawAudioUrl || `${label.toLowerCase().replace(/\s+/g, "_")}.mp3`;
    const resolved = resolveMediaUrl(candidate, "dictionary-audios");
    setAudioLoadingMap((prev) => ({ ...prev, [docId]: true }));

    if (!resolved || !(await api.hasRealMinioAudio(resolved))) {
      setAudioLoadingMap((prev) => ({ ...prev, [docId]: false }));
      setPlayingAudioId(null);
      toast.info(`"${label}" aún no tiene audio cargado en el diccionario.`);
      return;
    }

    setActiveAudioUrl(resolved);
    setPlayingAudioId(docId);

    const audio = new Audio(resolved);
    audio.loop = false;
    audioPlayerRef.current = audio;

    audio.oncanplay = () => {
      setAudioLoadingMap((prev) => ({ ...prev, [docId]: false }));
      audio.play().catch(() => {
        setPlayingAudioId(null);
        toast.info(`No se pudo reproducir el audio de "${label}".`);
      });
    };

    audio.onerror = () => {
      setPlayingAudioId(null);
      setAudioLoadingMap((prev) => ({ ...prev, [docId]: false }));
      toast.info(`No se pudo cargar el audio de "${label}".`);
    };

    audio.onended = () => {
      setPlayingAudioId(null);
      setAudioLoadingMap((prev) => ({ ...prev, [docId]: false }));
    };
  };

  // Abrir modal de creación
  const handleOpenCreate = () => {
    setModalMode("create");
    setEditingDocId(null);
    setAudioFile(null);
    setImageFile(null);
    setFormData({
      name: "",
      level: "A1",
      competence: "Grammar",
      subjectId: subjects[0]?.id || "ADSO",
      program: teacherProgram || "ADSO",
      definition: "",
      synonyms: "",
      videoUrl: "",
      audioUrl: "",
      imageUrl: "",
    });
    setIsModalOpen(true);
  };

  // Abrir modal de edición
  const handleOpenEdit = (doc: DictionaryDocument) => {
    setModalMode("edit");
    setEditingDocId(doc.id);
    setAudioFile(null);
    setImageFile(null);
    setFormData({
      name: doc.name || doc.wordId || "",
      level: doc.level || "A1",
      competence: doc.competence || "Grammar",
      subjectId: doc.subjectId || subjects[0]?.id || "ADSO",
      program: doc.program || teacherProgram || "ADSO",
      definition: doc.definition || "",
      synonyms: doc.synonyms || "",
      videoUrl: doc.videoUrl || "",
      audioUrl: doc.audioUrl || "",
      imageUrl: doc.imageUrl || "",
    });
    setIsModalOpen(true);
  };

  // Guardar término (Crear o Editar con MinIO multimedia)
  const handleSaveTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    setIsSaving(true);
    setStatusMessage(null);

    try {
      let finalAudioUrl = formData.audioUrl;
      let finalImageUrl = formData.imageUrl;

      // 1. Subir audio a MinIO si se seleccionó archivo
      if (audioFile) {
        const audioUpload = await api.uploadMediaFile(audioFile, "dictionary-audios");
        finalAudioUrl = audioUpload.proxy_url;
      }

      // 2. Subir ilustración a MinIO si se seleccionó archivo
      if (imageFile) {
        const imageUpload = await api.uploadMediaFile(imageFile, "dictionary-images");
        finalImageUrl = imageUpload.proxy_url;
      }

      const payload: Partial<api.ApiDocument> = {
        name: formData.name.trim(),
        wordId: formData.name.trim(),
        level: formData.level,
        competence: formData.competence,
        subjectId: formData.subjectId || "ADSO",
        program: formData.program || teacherProgram || "ADSO",
        definition: formData.definition.trim(),
        synonyms: formData.synonyms.trim(),
        videoUrl: formData.videoUrl.trim() || undefined,
        audioUrl: finalAudioUrl || undefined,
        imageUrl: finalImageUrl || undefined,
      };

      if (modalMode === "create") {
        await api.createDocument(payload);
        setStatusMessage(`Término "${formData.name}" creado con éxito en MinIO y base de datos.`);
      } else if (editingDocId) {
        await api.updateDocument(editingDocId, payload);
        setStatusMessage(`Término "${formData.name}" actualizado correctamente.`);
      }

      setIsModalOpen(false);
      await loadDocuments();
    } catch (err: any) {
      console.error("Error al guardar término:", err);
      setStatusMessage(err?.message || "Ocurrió un error al guardar el término.");
    } finally {
      setIsSaving(false);
    }
  };

  // Eliminar término
  const handleDeleteTerm = async (docId: string, docName: string) => {
    if (!window.confirm(`¿Estás seguro de eliminar el término "${docName}" del diccionario unificado?`)) {
      return;
    }
    try {
      await api.deleteDocument(docId);
      setStatusMessage(`Término "${docName}" eliminado.`);
      await loadDocuments();
    } catch (err: any) {
      console.error("Error al eliminar término:", err);
      setStatusMessage(err?.message || "No se pudo eliminar el término.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/50 dark:bg-slate-950 font-sans text-slate-900 dark:text-slate-100 antialiased selection:bg-[#39A900]/20 selection:text-[#39A900]">
      {/* ─── Top Header Institucional con Protagonismo de Marca Worklex ─── */}
      <header className="sticky top-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 z-40 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 sm:gap-4">
            <button
              onClick={() => navigate("/instructor/dashboard")}
              className="flex items-center gap-3 sm:gap-4 p-1.5 rounded-2xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer group text-left"
              title="Regresar al panel del docente"
            >
              <BrandLogo
                size="md"
                showSena={true}
              />
            </button>
          </div>

          <div className="flex items-center gap-3">
            <RoleSwitcher />
            <UserAccountMenu accent="blue" />
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {/* Banner de Estado Operativo */}
        {statusMessage && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/80 rounded-2xl flex items-center justify-between gap-3 text-emerald-800 dark:text-emerald-300 text-sm font-medium shadow-xs"
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" strokeWidth={1.75} />
              <span>{statusMessage}</span>
            </div>
            <button
              onClick={() => setStatusMessage(null)}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 underline cursor-pointer"
            >
              Cerrar
            </button>
          </motion.div>
        )}

        {/* ─── Encabezado de Página y Botón de Acción Principal ─── */}
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <button
            onClick={() => navigate("/instructor/dashboard")}
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white mb-4 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
            <span>Regresar al panel principal</span>
          </button>

          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60 mb-2">
                <Sparkles className="w-3.5 h-3.5 text-[#39A900]" strokeWidth={1.75} />
                <span>Gestión de Vocabulario y Almacenamiento en MinIO</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
                Diccionario Técnico y Recursos Multimedia
              </h1>
              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-400 font-normal leading-relaxed mt-1">
                {teacherName.split(" ")[0]}, administra los términos técnicos, audios de pronunciación nativa e ilustraciones para {programLabel}.
              </p>

              {/* Selector de Programa de Formación Activo */}
              <div className="flex flex-wrap items-center gap-2 pt-3">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">Programa:</span>
                {[
                  { id: "ADSO", name: "ADSO" },
                  { id: "Mecánica Industrial", name: "Mecánica Industrial" },
                  { id: "Producción Multimedia", name: "Producción Multimedia" },
                  { id: "all", name: "Todos los Programas" },
                ].map((prog) => {
                  const isSelected = selectedProgram.toLowerCase().includes(prog.id.toLowerCase()) || (prog.id === "all" && selectedProgram === "all");
                  return (
                    <button
                      key={prog.id}
                      type="button"
                      onClick={() => setSelectedProgram(prog.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                        isSelected
                          ? "bg-[#39A900] text-white shadow-xs"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                      }`}
                    >
                      {prog.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-3 self-start lg:self-end">
              <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-5 py-3 shadow-xs min-w-44">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {filteredTerms.length === baseTeacherDocuments.length
                    ? "Términos Disponibles"
                    : `Mostrando ${filteredTerms.length} de ${baseTeacherDocuments.length}`}
                </p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">{filteredTerms.length}</p>
              </div>

              <button
                type="button"
                onClick={handleOpenCreate}
                className="inline-flex items-center justify-center gap-2 h-12 px-6 bg-[#39A900] hover:bg-[#2e8600] active:scale-[0.99] text-white rounded-xl text-base font-semibold shadow-sm hover:shadow transition-all cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-5 h-5" strokeWidth={1.75} />
                <span>Nuevo Término</span>
              </button>
            </div>
          </div>
        </motion.div>

        {/* Cuadrícula de Contadores de Recursos (Palabras, Imágenes y Audios) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Palabras</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{totalWordsCount}</p>
              <p className="text-[10px] text-slate-400">Términos disponibles</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <BookOpen className="w-5 h-5" strokeWidth={1.8} />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Imágenes</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{totalImagesCount}</p>
              <p className="text-[10px] text-slate-400">Imágenes técnicas</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/50 flex items-center justify-center text-teal-600 dark:text-teal-400">
              <ImageIcon className="w-5 h-5" strokeWidth={1.8} />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Audios</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{totalAudiosCount}</p>
              <p className="text-[10px] text-slate-400">Audios del diccionario</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/50 flex items-center justify-center text-sky-600 dark:text-sky-400">
              <Volume2 className="w-5 h-5" strokeWidth={1.8} />
            </div>
          </div>
        </div>

        {/* ─── Barra de Búsqueda y Filtros con Estilo SaaS Moderno ─── */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm mb-8 space-y-4"
        >
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" strokeWidth={1.75} />
            <input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Buscar por término en inglés, definición técnica o sinónimos..."
              className="w-full h-12 pl-12 pr-4 bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#39A900]/20 focus:border-[#39A900] text-base text-slate-900 dark:text-white placeholder:text-slate-400 transition-all shadow-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            {/* Filtro Asignatura */}
            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Asignatura / Área
              </label>
              <select
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                className="w-full h-12 px-3.5 bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#39A900]/20 focus:border-[#39A900] cursor-pointer transition-all shadow-xs"
              >
                <option value="all">Todas las asignaturas</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Filtro Nivel CEFR */}
            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Nivel Marco CEFR
              </label>
              <select
                value={selectedLevel}
                onChange={(e) => setSelectedLevel(e.target.value)}
                className="w-full h-12 px-3.5 bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#39A900]/20 focus:border-[#39A900] cursor-pointer transition-all shadow-xs"
              >
                <option value="all">Todos los niveles ({baseTeacherDocuments.length})</option>
                <option value="A1">Nivel A1 ({levelCounts.A1 || 0})</option>
                <option value="A2">Nivel A2 ({levelCounts.A2 || 0})</option>
                <option value="B1">Nivel B1 ({levelCounts.B1 || 0})</option>
                <option value="B2">Nivel B2 ({levelCounts.B2 || 0})</option>
              </select>
            </div>

            {/* Filtro Habilidad / Competencia */}
            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Habilidad / Competencia
              </label>
              <select
                value={selectedCompetence}
                onChange={(e) => setSelectedCompetence(e.target.value)}
                className="w-full h-12 px-3.5 bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#39A900]/20 focus:border-[#39A900] cursor-pointer transition-all shadow-xs"
              >
                <option value="all">Todas las habilidades ({baseTeacherDocuments.length})</option>
                <option value="Speaking">Speaking ({skillCounts.Speaking || 0})</option>
                <option value="Grammar">Grammar ({skillCounts.Grammar || 0})</option>
                <option value="Writing">Writing ({skillCounts.Writing || 0})</option>
                <option value="Reading">Reading ({skillCounts.Reading || 0})</option>
                <option value="Listening">Listening ({skillCounts.Listening || 0})</option>
              </select>
            </div>
          </div>
        </motion.div>

        {/* ─── Reproductor de Audio Flotante Resiliente ─── */}
        {activeAudioUrl && (
          <div className="fixed bottom-6 right-6 z-50 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-xl max-w-sm w-full">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#00324D] dark:text-sky-400 flex items-center gap-1.5">
                <Volume2 className="w-4 h-4" strokeWidth={1.75} /> Reproduciendo Audio
              </span>
              <button
                onClick={() => {
                  if (audioPlayerRef.current) audioPlayerRef.current.pause();
                  setActiveAudioUrl(null);
                  setPlayingAudioId(null);
                }}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              >
                Cerrar
              </button>
            </div>
            <audio
              controls
              autoPlay
              className="w-full h-8"
              src={activeAudioUrl}
              onError={() => {
                setActiveAudioUrl(null);
                setPlayingAudioId(null);
              }}
            />
          </div>
        )}

        {/* ─── Grid de Tarjetas de Términos Multimedia ─── */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((item) => (
              <div key={item} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-sm animate-pulse space-y-4">
                <div className="w-full aspect-video rounded-xl bg-slate-100 dark:bg-slate-800" />
                <div className="h-5 bg-slate-200 dark:bg-slate-800 rounded w-2/3" />
                <div className="h-4 bg-slate-100 dark:bg-slate-800 rounded w-full" />
                <div className="h-4 bg-slate-100 dark:bg-slate-800 rounded w-1/2" />
              </div>
            ))}
          </div>
        ) : filteredTerms.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {filteredTerms.map((doc, index) => (
              <motion.article
                key={doc.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.02 }}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-sm hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between group"
              >
                <div>
                  {/* Vista Previa de Ilustración con Fallback Semántico Tolerante a 404 (Estilo MatDash) */}
                  <div className="relative w-full h-36 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100/80 dark:border-slate-700/80 mb-4 overflow-hidden flex items-center justify-center">
                    {doc.imageUrl && !imageErrors[doc.id] ? (
                      <img
                        src={api.resolveOptimizedImageUrl(doc.imageUrl, 480)}
                        alt={doc.name || doc.wordId || "Ilustración técnica"}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = "none";
                          setImageErrors((prev) => ({ ...prev, [doc.id]: true }));
                        }}
                        className="w-full h-full object-contain p-2 transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      (() => {
                        const { Icon: FallbackIcon, color: iconColor } = getTablerFallbackIcon(doc);
                        return (
                          <div className="w-full h-36 rounded-2xl bg-slate-50 border border-slate-100/80 dark:bg-slate-800/50 dark:border-slate-800 flex flex-col items-center justify-center gap-2 group-hover:bg-slate-100/60 dark:group-hover:bg-slate-800/80 transition-colors">
                            <FallbackIcon size={36} className={iconColor} stroke={1.75} />
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-300 shadow-xs">
                                {doc.level || "A1"}
                              </span>
                              <span className="text-[10px] font-medium text-slate-400">
                                {doc.name || doc.wordId}
                              </span>
                            </div>
                          </div>
                        );
                      })()
                    )}
                  </div>

                  {/* Cabecera de la Tarjeta con Badges y Acciones */}
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <div className="w-10 h-10 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/60 dark:border-emerald-800/60 rounded-xl flex items-center justify-center flex-shrink-0 text-[#39A900]">
                        <BookOpen className="w-5 h-5" strokeWidth={1.75} />
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/80">
                          {doc.level || "A1"}
                        </span>
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1">
                          {doc.competence === "Speaking" && <Mic className="w-3 h-3 shrink-0" strokeWidth={1.75} />}
                          {doc.competence === "Writing" && <PenTool className="w-3 h-3 shrink-0" strokeWidth={1.75} />}
                          {(!doc.competence || doc.competence === "Grammar") && <Languages className="w-3 h-3 shrink-0" strokeWidth={1.75} />}
                          {doc.competence === "Reading" && <BookOpen className="w-3 h-3 shrink-0" strokeWidth={1.75} />}
                          <span>{doc.competence || "Grammar"}</span>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(doc)}
                        title="Editar término técnico"
                        className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-lg transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTerm(doc.id, doc.name || doc.wordId || "")}
                        title="Eliminar término del diccionario"
                        className="p-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>

                  <h3 className="font-bold text-xl text-slate-900 dark:text-white mb-2 tracking-tight">
                    {doc.name || doc.wordId}
                  </h3>

                  <div className="space-y-1 mb-3 text-xs text-slate-500 dark:text-slate-400">
                    <div className="flex items-center gap-2">
                      <FolderOpen className="w-3.5 h-3.5 flex-shrink-0 text-slate-400" strokeWidth={1.75} />
                      <span className="truncate">{doc.program || selectedProgram || "Formación Técnica"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5 flex-shrink-0 text-slate-400" strokeWidth={1.75} />
                      <span className="truncate">{doc.subjectName || "Sin asignatura"}</span>
                    </div>
                  </div>

                  {doc.definition && (
                    <div className="mb-3 bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3.5">
                      <p className="text-[11px] font-bold text-[#00324D] dark:text-sky-400 uppercase tracking-wider mb-0.5">
                        Definición Técnica
                      </p>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-normal">
                        {doc.definition}
                      </p>
                    </div>
                  )}

                  {doc.synonyms && (
                    <div className="mb-3">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Sinónimos</p>
                      <div className="flex flex-wrap gap-1.5">
                        {doc.synonyms.split(",").map((synonym) => (
                          <span
                            key={synonym.trim()}
                            className="text-xs font-medium bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-800/80 px-2.5 py-0.5 rounded-md"
                          >
                            {synonym.trim()}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* ─── Acciones Multimedia (Audio, Imagen, Video) ─── */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 mt-2 flex flex-wrap items-center gap-2">
                  {/* Botón de Audio con Tolerancia Total y Fallback Nativo Web Speech */}
                  <button
                    type="button"
                    onClick={() => handlePlayAudio(doc.id, doc.audioUrl, doc.name || doc.wordId)}
                    title="Escuchar pronunciación nativa o sintetizada"
                    className={`inline-flex items-center gap-2 h-9 px-3.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      playingAudioId === doc.id
                        ? "bg-[#39A900] text-white border border-[#39A900] shadow-xs"
                        : "bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/40 dark:hover:bg-purple-900/50 text-purple-700 dark:text-purple-300 border border-purple-200/80 dark:border-purple-800/80"
                    }`}
                  >
                    {audioLoadingMap[doc.id] ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    )}
                    <span>
                      {playingAudioId === doc.id ? "Pausar Audio" : "Escuchar Audio"}
                    </span>
                  </button>

                  {/* Enlace Ilustración si existe y no dio error */}
                  {doc.imageUrl && !imageErrors[doc.id] && (
                    <a
                      href={resolveMediaUrl(doc.imageUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 border border-emerald-200/80 dark:border-emerald-800/80 transition-colors"
                    >
                      <Image className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>Ver Ilustración</span>
                    </a>
                  )}

                    {/* Video Educativo */}
                    {doc.videoUrl && (
                      <div className="w-full mt-2">
                        {api.getEmbedVideoUrl(doc.videoUrl) ? (
                          <div className="relative aspect-video w-full rounded-xl overflow-hidden border border-slate-200/80 dark:border-slate-800 bg-black shadow-xs">
                            <iframe
                              src={api.getEmbedVideoUrl(doc.videoUrl)!}
                              title={`Video explicativo de ${doc.wordId}`}
                              className="w-full h-full border-0"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                            />
                          </div>
                        ) : (
                          <a
                            href={resolveMediaUrl(doc.videoUrl)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-semibold text-[#00324D] dark:text-sky-300 bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/40 dark:hover:bg-sky-900/50 border border-sky-200/80 dark:border-sky-800/80 transition-colors"
                          >
                            <Video className="w-3.5 h-3.5" strokeWidth={1.75} />
                            <span>Ver Video</span>
                          </a>
                        )}
                      </div>
                    )}
                  </div>
              </motion.article>
            ))}
          </div>
        ) : (
          <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-8 shadow-xs max-w-lg mx-auto my-8 space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto text-slate-400">
              <BookOpen className="w-7 h-7" strokeWidth={1.8} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1.5">
                No se encontraron términos para estos filtros
              </h3>
              <p className="text-slate-500 dark:text-slate-400 text-sm max-w-md mx-auto leading-relaxed">
                No hay términos en el diccionario de {programLabel} que coincidan con la combinación actual de búsqueda, habilidad o nivel.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetFilters}
              className="px-4 py-2 bg-[#39A900] hover:bg-[#2e8600] active:scale-[0.98] text-white rounded-xl text-sm font-semibold transition-all inline-flex items-center gap-2 cursor-pointer shadow-xs"
            >
              <RotateCcw className="w-4 h-4" strokeWidth={1.8} />
              <span>Restablecer Filtros</span>
            </button>
          </div>
        )}
      </main>

      {/* ─── Modal de Creación / Edición de Término Técnico ─── */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 sm:p-6 overflow-y-auto">
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 15 }}
              transition={{ duration: 0.2 }}
              className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-6 sm:p-8 md:p-10 shadow-2xl border border-slate-200/80 dark:border-slate-800 relative my-8 max-h-[90vh] overflow-y-auto"
            >
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="absolute right-6 top-6 p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="Cerrar modal"
              >
                <X className="w-5 h-5" strokeWidth={1.75} />
              </button>

              <div className="flex items-center gap-3.5 mb-6 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/80 text-[#39A900] flex items-center justify-center flex-shrink-0">
                  <BookOpen className="w-6 h-6" strokeWidth={1.75} />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                    {modalMode === "create" ? "Registrar Nuevo Término Técnico" : "Editar Término Técnico"}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    Repositorio centralizado con almacenamiento multimedia en MinIO
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveTerm} className="space-y-5">
                {/* Nombre / Palabra Clave */}
                <div>
                  <label className="block text-sm sm:text-base font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Término en Inglés <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Polymorphism, Recursion, Microservices..."
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full h-12 px-4 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#39A900]/20 focus:border-[#39A900] text-base text-slate-900 dark:text-white placeholder:text-slate-400 font-medium transition-all shadow-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Nivel */}
                  <div>
                    <label className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Nivel CEFR
                    </label>
                    <select
                      value={formData.level}
                      onChange={(e) => setFormData({ ...formData, level: e.target.value })}
                      className="w-full h-12 px-3.5 bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#39A900]/20 focus:border-[#39A900] cursor-pointer transition-all shadow-xs"
                    >
                      <option value="A1">A1 (Acceso)</option>
                      <option value="A2">A2 (Plataforma)</option>
                      <option value="B1">B1 (Umbral)</option>
                      <option value="B2">B2 (Avanzado)</option>
                    </select>
                  </div>

                  {/* Competencia */}
                  <div>
                    <label className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Competencia
                    </label>
                    <select
                      value={formData.competence}
                      onChange={(e) => setFormData({ ...formData, competence: e.target.value })}
                      className="w-full h-12 px-3.5 bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#39A900]/20 focus:border-[#39A900] cursor-pointer transition-all shadow-xs"
                    >
                      <option value="Speaking">Speaking</option>
                      <option value="Grammar">Grammar</option>
                      <option value="Writing">Writing</option>
                      <option value="Reading">Reading</option>
                    </select>
                  </div>

                  {/* Asignatura */}
                  <div>
                    <label className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Asignatura
                    </label>
                    <select
                      value={formData.subjectId}
                      onChange={(e) => setFormData({ ...formData, subjectId: e.target.value })}
                      className="w-full h-12 px-3.5 bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#39A900]/20 focus:border-[#39A900] cursor-pointer transition-all shadow-xs"
                    >
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Definición */}
                <div>
                  <label className="block text-sm sm:text-base font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Definición Técnica en Inglés <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    required
                    rows={3}
                    placeholder="Provide a clear, technical definition in English..."
                    value={formData.definition}
                    onChange={(e) => setFormData({ ...formData, definition: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#39A900]/20 focus:border-[#39A900] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 leading-relaxed font-normal transition-all shadow-xs"
                  />
                </div>

                {/* Sinónimos */}
                <div>
                  <label className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Sinónimos o Términos Relacionados (Separados por coma)
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. subprogram, method, procedure"
                    value={formData.synonyms}
                    onChange={(e) => setFormData({ ...formData, synonyms: e.target.value })}
                    className="w-full h-12 px-4 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#39A900]/20 focus:border-[#39A900] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 font-medium transition-all shadow-xs"
                  />
                </div>

                {/* URL de Video Educativo */}
                <div>
                  <label className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                    <Video className="w-4 h-4 text-[#00324D] dark:text-sky-400" strokeWidth={1.75} />
                    <span>URL de Video Educativo (YouTube o Vimeo)</span>
                  </label>
                  <input
                    type="url"
                    placeholder="Ej. https://www.youtube.com/watch?v=... o https://vimeo.com/..."
                    value={formData.videoUrl || ""}
                    onChange={(e) => setFormData({ ...formData, videoUrl: e.target.value })}
                    className="w-full h-12 px-4 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#39A900]/20 focus:border-[#39A900] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 font-medium transition-all shadow-xs"
                  />
                  {formData.videoUrl && api.getEmbedVideoUrl(formData.videoUrl) && (
                    <div className="mt-3 rounded-xl overflow-hidden border border-slate-200/80 aspect-video max-h-48 bg-black">
                      <iframe
                        src={api.getEmbedVideoUrl(formData.videoUrl)!}
                        title="Vista previa del video"
                        className="w-full h-full border-0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      />
                    </div>
                  )}
                </div>

                {/* Multimedia: Subida a MinIO */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                  {/* Audio */}
                  <div className="p-4 bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 rounded-xl">
                    <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5 flex items-center gap-1.5">
                      <Volume2 className="w-4 h-4 text-purple-600 dark:text-purple-400" strokeWidth={1.75} />
                      <span>Audio de Pronunciación</span>
                    </label>
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
                      className="w-full text-xs text-slate-600 dark:text-slate-300 file:mr-2 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-purple-100 file:text-purple-700 hover:file:bg-purple-200 cursor-pointer"
                    />
                    {formData.audioUrl && !audioFile && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 truncate">
                        Audio actual: {formData.audioUrl}
                      </p>
                    )}
                  </div>

                  {/* Imagen */}
                  <div className="p-4 bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 rounded-xl">
                    <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5 flex items-center gap-1.5">
                      <Image className="w-4 h-4 text-[#39A900]" strokeWidth={1.75} />
                      <span>Ilustración / Diagrama</span>
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                      className="w-full text-xs text-slate-600 dark:text-slate-300 file:mr-2 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-emerald-100 file:text-emerald-700 hover:file:bg-emerald-200 cursor-pointer"
                    />
                    {formData.imageUrl && !imageFile && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 truncate">
                        Imagen actual: {formData.imageUrl}
                      </p>
                    )}
                  </div>
                </div>

                {/* Botones de acción del Modal */}
                <div className="flex items-center justify-end gap-3 pt-5 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="h-12 px-6 rounded-xl border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold text-sm transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="h-12 px-6 rounded-xl bg-[#39A900] hover:bg-[#2e8600] active:scale-[0.99] text-white font-semibold text-sm shadow-sm transition flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    {isSaving ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                        <span>Guardando en MinIO...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4" strokeWidth={1.75} />
                        <span>Guardar Término</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default TeacherDictionariesPage;
