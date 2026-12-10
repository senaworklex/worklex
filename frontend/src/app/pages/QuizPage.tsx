import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { useNavigate, useBlocker } from "react-router-dom";
import {
  Check,
  Clock,
  Mic,
  MicOff,
  Square,
  Star,
  Trophy,
  Zap,
  X,
  Volume2,
  VolumeX,
  Loader2,
  Sparkles,
  RefreshCw,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  Lightbulb,
  PenTool,
  FileText,
  Headphones,
  Languages,
} from "lucide-react";
import * as api from "../services/api";
import { useAuth } from "../context/AuthContext";
import {
  ExamEngine,
  UnifiedQuestion,
  UserAnswerRecord,
} from "../services/examEngine";
import { QuizSkeleton } from "../components/QuizSkeleton";
import { BrandLogo } from "../components/BrandLogo";
import { toast } from "../components/Toast";
import {
  IconMicrophone,
  IconHeadphones,
  IconVolumeOff,
  IconWifi,
  IconClock,
  IconTrophy,
  IconArrowRight,
} from "@tabler/icons-react";

type AnswerState = "idle" | "correct" | "incorrect" | "submitted";

// Tiempo límite global flexible para toda la evaluación diagnóstica (25 minutos = 1500s)
const GLOBAL_EXAM_TIME_SECONDS = 25 * 60;

function formatQuizTimer(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function QuizPage() {
  const navigate = useNavigate();

  // Instancia única del motor adaptativo desacoplado
  const engineRef = useRef<ExamEngine>(new ExamEngine());
  const [engineState, setEngineState] = useState(() =>
    engineRef.current.getSessionState()
  );

  const currentQuestion: UnifiedQuestion = engineState.currentQuestion;
  const currentLevel = engineState.currentLevel;

  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GLOBAL_EXAM_TIME_SECONDS);
  const [hasStartedExam, setHasStartedExam] = useState(false);
  const [hasInitialized, setHasInitialized] = useState(false);
  const [isLoadingBank, setIsLoadingBank] = useState(true);
  const isInitializingRef = useRef(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [answerState, setAnswerState] = useState<AnswerState>("idle");
  const [lastWritingFeedback, setLastWritingFeedback] = useState<string | null>(null);
  const [orderedTokenIndices, setOrderedTokenIndices] = useState<number[]>([]);
  const [imgLoadFailed, setImgLoadFailed] = useState<boolean>(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [levelUpMessage, setLevelUpMessage] = useState<string | null>(null);

  // ── Protección contra abandono accidental de la prueba (beforeunload) ────
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasStartedExam && !isFinishing) {
        e.preventDefault();
        e.returnValue = "Tienes una evaluación de nivel en progreso. Si sales o recargas la página, tu avance actual se perderá. ¿Estás seguro de que deseas salir?";
        return e.returnValue;
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [hasStartedExam, isFinishing]);

  // ── Protección de navegación interna en React Router (botón Atrás) ──────
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasStartedExam && !isFinishing && nextLocation.pathname !== "/results"
  );

  useEffect(() => {
    if (blocker?.state === "blocked") {
      setShowExitConfirm(true);
    }
  }, [blocker?.state]);

  const handleCancelExit = () => {
    setShowExitConfirm(false);
    if (blocker?.state === "blocked") {
      blocker.reset();
    }
  };

  const handleConfirmExit = async () => {
    setIsFinishing(true);
    setShowExitConfirm(false);
    await finalizeExam(true);
    if (blocker?.state === "blocked") {
      blocker.proceed();
    }
  };

  // ── Omitir pregunta de speaking sin micrófono ──────────────────────────────
  const handleSkipSpeakingWithoutMic = () => {
    if (answerState !== "idle" || currentQuestion?.type !== "speaking") return;
    cleanupRecording();
    setAnswerState("submitted");
    setMediaError(null);
    engineRef.current.submitSpeakingAnswer("", undefined, {
      score: 0,
      isCorrect: false,
      feedback: "Ejercicio omitido por el usuario sin micrófono disponible (0%).",
      transcription: "INCORRECTO / SIN RESPONDER",
    });
    refreshEngine();
    toast.info("Pregunta de speaking omitida (0%). Avanzando al siguiente ejercicio...");
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    advanceTimerRef.current = setTimeout(() => {
      advanceStep();
    }, 600);
  };

  // Multimedia states
  const [isRecording, setIsRecording] = useState(false);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [recordedAudioBlob, setRecordedAudioBlob] = useState<Blob | null>(null);
  const [isUploadingAudio, setIsUploadingAudio] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [writingAnswer, setWritingAnswer] = useState<string>("");
  const [mediaError, setMediaError] = useState<string | null>(null);

  // Estados dedicados de evaluación de pronunciación (Speaking)
  const [speakingEvaluation, setSpeakingEvaluation] = useState<api.SpeakingEvaluationResponse | null>(null);
  const [speakingAttempts, setSpeakingAttempts] = useState<number>(0);
  const [isEvaluatingSpeaking, setIsEvaluatingSpeaking] = useState<boolean>(false);
  const [speechTranscript, setSpeechTranscript] = useState<string>("");
  const [speechCaptureError, setSpeechCaptureError] = useState<string | null>(null);
  const [recordedAudioPlaybackError, setRecordedAudioPlaybackError] = useState<boolean>(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const speechRecognitionRef = useRef<any>(null);
  const speechTranscriptRef = useRef<string>("");
  const speechCaptureErrorRef = useRef<string | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const quizStartedAtRef = useRef(Date.now());
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const advanceTimerRef = useRef<any>(null);

  const { user } = useAuth();
  const userId = user?.id || sessionStorage.getItem("userId") || "";
  const activeProgram =
    user?.program ||
    sessionStorage.getItem("userProgram") ||
    sessionStorage.getItem("selectedProgram") ||
    "ADSO";
  const activeFicha =
    user?.ficha?.codigo ||
    user?.active_context?.ficha_code ||
    sessionStorage.getItem("userFicha") ||
    sessionStorage.getItem("userFichaCode") ||
    "";
  const userProgram = activeProgram;

  // Sincronizar estado del motor
  const refreshEngine = () => {
    setEngineState(engineRef.current.getSessionState());
  };

  const handleStartExam = () => {
    quizStartedAtRef.current = Date.now();
    setHasStartedExam(true);
    setTimeLeft(GLOBAL_EXAM_TIME_SECONDS);
    if (currentQuestion?.type === "listening") {
      setTimeout(() => {
        handlePlayAudioPrompt();
      }, 400);
    }
  };

  // Limpieza de grabaciones locales
  const cleanupRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
      } catch (e) {}
    }
    mediaRecorderRef.current = null;
    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.stop();
      } catch (e) {}
      speechRecognitionRef.current = null;
    }
    audioChunksRef.current = [];
    if (recordedAudioUrl) {
      URL.revokeObjectURL(recordedAudioUrl);
      setRecordedAudioUrl(null);
    }
    setRecordedAudioBlob(null);
    setWritingAnswer("");
    setMediaError(null);
    setSpeakingEvaluation(null);
    setSpeechTranscript("");
    setSpeechCaptureError(null);
    speechTranscriptRef.current = "";
    speechCaptureErrorRef.current = null;
    setIsEvaluatingSpeaking(false);
    setRecordedAudioPlaybackError(false);
  };

  useEffect(() => {
    return () => {
      cleanupRecording();
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
        audioPlayerRef.current = null;
      }
    };
  }, []);

  const [isDictionaryEmpty, setIsDictionaryEmpty] = useState(false);

  // Cargar preguntas dinámicas adaptativas fijando el orden de manera inmutable antes de renderizar
  useEffect(() => {
    let isMounted = true;

    const initializeExamBank = async () => {
      if (isInitializingRef.current) return;
      isInitializingRef.current = true;

      try {
        setIsLoadingBank(true);
        const startData: any = await api.startAdaptiveExam(userId || undefined, activeProgram).catch((err) => {
          console.warn("[QuizPage] No se pudo iniciar evaluación desde API:", err);
          return { dictionary_empty: true, questions: [] };
        });

        if (!isMounted) return;

        if (startData?.dictionary_empty || !Array.isArray(startData?.questions) || startData.questions.length === 0) {
          setIsDictionaryEmpty(true);
          return;
        }

        setIsDictionaryEmpty(false);
        engineRef.current.initialize(startData.questions);
        const lockedState = engineRef.current.getSessionState();
        setEngineState(lockedState);
      } catch (err) {
        console.warn("[QuizPage] Error inicializando motor adaptativo:", err);
        if (isMounted) {
          setIsDictionaryEmpty(true);
        }
      } finally {
        if (isMounted) {
          setIsLoadingBank(false);
          setHasInitialized(true);
        }
      }
    };

    initializeExamBank();

    return () => {
      isMounted = false;
    };
  }, [userId, activeProgram]);

  useEffect(() => {
    cleanupRecording();
    // No reiniciar el reloj por pregunta: el tiempo límite es global y flexible para toda la evaluación
    setSelectedAnswer(null);
    setAnswerState("idle");
    setLastWritingFeedback(null);
    setOrderedTokenIndices([]);
    setImgLoadFailed(false);
    setSpeakingAttempts(0);

    if (currentQuestion && hasStartedExam) {
      // Precarga ligera de imagen optimizada para la pregunta actual
      if (currentQuestion.image) {
        const preImg = new Image();
        preImg.src = api.resolveOptimizedImageUrl(currentQuestion.image, 720);
      }

      // Autoplay automático para Listening usando audio real de MinIO
      if (currentQuestion.type === "listening") {
        const autoPlayTimer = setTimeout(() => {
          handlePlayAudioPrompt();
        }, 400);
        return () => clearTimeout(autoPlayTimer);
      }
    }
  }, [currentQuestion?.uniqueKey, hasStartedExam]);

  // Temporizador GLOBAL flexible de toda la evaluación (se pausa durante grabación/audio/evaluación oral)
  useEffect(() => {
    if (!hasStartedExam || isFinishing) return;
    const isPaused = isRecording || isUploadingAudio || isEvaluatingSpeaking || isPlayingAudio || speakingEvaluation !== null;
    if (timeLeft > 0 && !isPaused) {
      const timer = setTimeout(() => setTimeLeft((t) => Math.max(0, t - 1)), 1000);
      return () => clearTimeout(timer);
    } else if (timeLeft <= 0 && !isFinishing) {
      finalizeExam(false);
    }
  }, [hasStartedExam, isFinishing, timeLeft, isRecording, isUploadingAudio, isEvaluatingSpeaking, isPlayingAudio, speakingEvaluation]);

  const handleTimeout = () => {
    if (!currentQuestion) return;
    if (currentQuestion.type === "multiple" || currentQuestion.type === "listening") {
      handleAnswerClick(-1);
    } else if (currentQuestion.type === "writing") {
      handleWritingComplete();
    } else if (currentQuestion.type === "speaking") {
      if (recordedAudioBlob && !speakingEvaluation) {
        handleEvaluateSpeaking();
      } else if (!recordedAudioBlob) {
        // Al expirar el tiempo sin audio, pasar automáticamente registrando puntaje 0 sin bloquear el temporizador
        setAnswerState("submitted");
        setMediaError("Tiempo agotado. Calificando reactivo con 0% y avanzando...");
        engineRef.current.submitSpeakingAnswer("", undefined, {
          score: 0,
          isCorrect: false,
          feedback: "Tiempo agotado sin respuesta oral registrada (0%).",
          transcription: "INCORRECTO / SIN RESPONDER",
        });
        refreshEngine();
        if (advanceTimerRef.current) {
          clearTimeout(advanceTimerRef.current);
          advanceTimerRef.current = null;
        }
        advanceTimerRef.current = setTimeout(() => {
          advanceStep();
        }, 1200);
      }
    }
  };

  const getSpeechCaptureMessage = (errCode: string | null): string => {
    switch (errCode) {
      case "no-speech":
        return "No se detectó voz en el micrófono (no-speech). Habla más cerca del micrófono y pronuncia el término en inglés con claridad.";
      case "audio-capture":
        return "No se pudo capturar audio desde tu micrófono (audio-capture). Verifica que esté conectado, activo y sin silencio.";
      case "network":
        return "Error de red en el reconocimiento de voz del navegador (network). Verifica tu conexión, vuelve a intentar o usa 'Omitir pregunta' para no bloquear tu examen.";
      case "not-allowed":
      case "service-not-allowed":
        return "Permiso de micrófono o reconocimiento bloqueado por el navegador. Habilítalo en la barra de dirección o pulsa 'Omitir pregunta'.";
      case "unsupported":
        return "Tu navegador no incluye reconocimiento de voz en vivo (en-US). Recomendamos usar Chrome o Edge, o puedes omitir esta pregunta.";
      default:
        return "Se grabó tu audio, pero el navegador no logró transcribir palabras en inglés (en-US). Intenta hablar más claro o vuelve a grabar.";
    }
  };

  // ── Grabación de Audio (Speaking) con manejo claro de estados de captura ──
  const handleStartRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setSpeechCaptureError("audio-capture");
      speechCaptureErrorRef.current = "audio-capture";
      setMediaError("Tu navegador no soporta grabación de audio desde el micrófono.");
      return;
    }

    // Limpiar captura anterior antes de iniciar una nueva grabación
    speechTranscriptRef.current = "";
    speechCaptureErrorRef.current = null;
    setSpeechTranscript("");
    setSpeechCaptureError(null);
    setMediaError(null);
    if (recordedAudioUrl) {
      URL.revokeObjectURL(recordedAudioUrl);
      setRecordedAudioUrl(null);
    }
    setRecordedAudioBlob(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        const localUrl = URL.createObjectURL(blob);
        setRecordedAudioBlob(blob);
        setRecordedAudioUrl(localUrl);
        stream.getTracks().forEach((track) => track.stop());
        setIsRecording(false);
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start();
      setIsRecording(true);

      // Web Speech Recognition en inglés (en-US) con múltiples alternativas y manejo explícito de errores
      if (typeof window !== "undefined") {
        const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (!SpeechRec) {
          speechCaptureErrorRef.current = "unsupported";
          setSpeechCaptureError("unsupported");
        } else {
          try {
            const recog = new SpeechRec();
            recog.lang = "en-US";
            recog.continuous = true;
            recog.interimResults = true;
            recog.maxAlternatives = 3;

            const targetNorm = (currentQuestion?.wordId || "")
              .toLowerCase()
              .replace(/[^a-z0-9\s]+/g, " ")
              .trim();

            recog.onresult = (ev: any) => {
              let bestFull = "";
              for (let i = 0; i < ev.results.length; i++) {
                const altList = ev.results[i];
                let picked = altList[0]?.transcript || "";
                if (targetNorm && altList.length > 1) {
                  for (let a = 0; a < altList.length; a++) {
                    const cand = String(altList[a]?.transcript || "").trim();
                    const candNorm = cand.toLowerCase().replace(/[^a-z0-9\s]+/g, " ").trim();
                    if (candNorm === targetNorm || candNorm.includes(targetNorm)) {
                      picked = cand;
                      break;
                    }
                  }
                }
                bestFull += picked + " ";
              }
              const cleaned = bestFull.trim();
              if (cleaned) {
                speechTranscriptRef.current = cleaned;
                speechCaptureErrorRef.current = null;
                setSpeechTranscript(cleaned);
                setSpeechCaptureError(null);
              }
            };

            recog.onerror = (ev: any) => {
              const code = String(ev?.error || "").toLowerCase();
              if (!code || code === "aborted") return;
              if (!speechTranscriptRef.current) {
                speechCaptureErrorRef.current = code;
                setSpeechCaptureError(code);
              }
            };

            recog.start();
            speechRecognitionRef.current = recog;
          } catch (e) {
            console.warn("SpeechRecognition no disponible:", e);
            speechCaptureErrorRef.current = "unsupported";
            setSpeechCaptureError("unsupported");
          }
        }
      }
    } catch (error: any) {
      console.error("Error accediendo al micrófono:", error);
      setIsRecording(false);
      let errorMsg = "No se ha podido acceder al micrófono. Concede los permisos para grabar.";
      if (error?.name === "NotFoundError" || error?.name === "DevicesNotFoundError") {
        speechCaptureErrorRef.current = "audio-capture";
        setSpeechCaptureError("audio-capture");
        errorMsg = "No se detectó ningún micrófono conectado en tu equipo. Puedes pulsar 'Omitir pregunta (sin micrófono)' para continuar.";
      } else if (error?.name === "NotAllowedError" || error?.name === "PermissionDeniedError") {
        speechCaptureErrorRef.current = "not-allowed";
        setSpeechCaptureError("not-allowed");
        errorMsg = "Permiso de micrófono denegado. Habilítalo en tu navegador o selecciona 'Omitir pregunta (sin micrófono)'.";
      } else if (error?.name === "NotReadableError" || error?.name === "TrackStartError") {
        speechCaptureErrorRef.current = "audio-capture";
        setSpeechCaptureError("audio-capture");
        errorMsg = "El micrófono está ocupado por otra aplicación o no responde. Puedes reintentar o continuar omitiendo esta pregunta.";
      } else if (error?.name === "OverconstrainedError") {
        speechCaptureErrorRef.current = "audio-capture";
        setSpeechCaptureError("audio-capture");
        errorMsg = "La configuración del micrófono no es compatible con este dispositivo. Puedes omitir la pregunta.";
      }
      setMediaError(errorMsg);
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
    }
    const activeRecog = speechRecognitionRef.current;
    if (activeRecog) {
      // Dar breve margen para recibir el resultado final antes de cerrar el reconocimiento
      setTimeout(() => {
        try {
          activeRecog.stop();
        } catch (e) {}
        if (speechRecognitionRef.current === activeRecog) {
          speechRecognitionRef.current = null;
        }
      }, 280);
    }
    setIsRecording(false);
  };

  // ── Reproducción exclusiva de Audio real desde MinIO (puerto 80, sin TTS ni voz robótica) ──
  const tryPlayMinioAudio = async (rawKey: string): Promise<boolean> => {
    const fullUrl = api.resolveMediaUrl(rawKey, "dictionary-audios");
    if (!fullUrl) return false;
    try {
      const existsInMinio = await api.hasRealMinioAudio(fullUrl);
      if (!existsInMinio) {
        return false;
      }
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
        audioPlayerRef.current.currentTime = 0;
      }
      const audio = new Audio(fullUrl);
      audioPlayerRef.current = audio;
      audio.onended = () => setIsPlayingAudio(false);
      audio.onerror = () => {
        setIsPlayingAudio(false);
        setMediaError("No se pudo cargar el archivo de audio desde el servidor.");
      };
      await audio.play();
      return true;
    } catch {
      return false;
    }
  };

  const handlePlayAudioPrompt = async () => {
    if (isPlayingAudio) return;
    setIsPlayingAudio(true);
    setMediaError(null);

    try {
      // 1. Reproducir audio real de MinIO asociado a la pregunta
      if (currentQuestion.audio) {
        const played = await tryPlayMinioAudio(currentQuestion.audio);
        if (played) return;
      }

      // 2. Intentar resolver por clave de término en bucket dictionary-audios de MinIO
      if (currentQuestion.wordId) {
        const audioKey = `${currentQuestion.wordId.toLowerCase().replace(/\s+/g, "_")}.mp3`;
        const played = await tryPlayMinioAudio(audioKey);
        if (played) return;
      }

      // 3. Sin voz robótica: informar con claridad si el término no tiene audio en MinIO
      setIsPlayingAudio(false);
      setMediaError("Este término aún no tiene audio cargado en el diccionario.");
    } catch (err) {
      console.warn("No se pudo reproducir el audio de MinIO:", err);
      setIsPlayingAudio(false);
      setMediaError("No se pudo reproducir el audio del servidor. Intenta nuevamente.");
    }
  };

  // ── Evaluación de Pronunciación (porcentaje obtenido vs umbral mínimo 70%) ──
  const handleEvaluateSpeaking = async () => {
    if (!recordedAudioBlob) {
      setMediaError("Graba tu respuesta oral antes de evaluar.");
      return;
    }

    const capturedTranscript = (speechTranscriptRef.current || speechTranscript || "").trim();
    const activeCaptureErr = speechCaptureErrorRef.current || speechCaptureError;

    // Si no hubo transcripción por un error de captura (no-speech, audio-capture, network, unsupported),
    // informar la causa real y permitir reintentar SIN descontar intentos ni mostrar un 0% confuso
    if (!capturedTranscript) {
      const diagCode = activeCaptureErr || (recordedAudioBlob.size < 800 ? "audio-capture" : "no-speech");
      setSpeechCaptureError(diagCode);
      setMediaError(getSpeechCaptureMessage(diagCode));
      return;
    }

    setIsEvaluatingSpeaking(true);
    setMediaError(null);
    setRecordedAudioPlaybackError(false);

    const rawTarget = currentQuestion.wordId || currentQuestion.prompt || currentQuestion.question || "Encryption";
    const cleanedTarget = rawTarget
      .replace(/^.*?(?:pronuncia|diga|say|pronounce|el término|la palabra)\s*["':]?\s*([a-zA-Z\s_-]+)["']?.*$/i, "$1")
      .trim();

    const normTarget = (cleanedTarget || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]+/g, " ")
      .trim()
      .replace(/\s+/g, " ");

    try {
      const evalResult = await api.evaluateSpeakingAudio(
        recordedAudioBlob,
        cleanedTarget || "Encryption",
        currentQuestion.id,
        currentLevel,
        capturedTranscript,
        activeCaptureErr
      );

      const passThreshold = evalResult.pass_threshold ?? currentQuestion.passThreshold ?? 70;
      evalResult.pass_threshold = passThreshold;

      // Normalizar para verificar coincidencia exacta si hay texto detectado
      const spokenText = (capturedTranscript || evalResult.transcription || "").trim();
      const normTranscript = spokenText
        .toLowerCase()
        .replace(/[^a-z0-9\s]+/g, " ")
        .trim()
        .replace(/\s+/g, " ");

      // Respaldo de similitud local solo si el servidor no devolvió puntaje pero sí hubo transcripción
      if (!evalResult.success && normTranscript && normTarget) {
        const lev = (a: string, b: string) => {
          const m = a.length;
          const n = b.length;
          const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
          for (let i = 0; i <= m; i++) dp[i][0] = i;
          for (let j = 0; j <= n; j++) dp[0][j] = j;
          for (let i = 1; i <= m; i++) {
            for (let j = 1; j <= n; j++) {
              dp[i][j] = Math.min(
                dp[i - 1][j] + 1,
                dp[i][j - 1] + 1,
                dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
              );
            }
          }
          return dp[m][n];
        };
        const maxLen = Math.max(normTranscript.length, normTarget.length, 1);
        const sim = Math.max(0, Math.round((1 - lev(normTranscript, normTarget) / maxLen) * 100));
        evalResult.score = normTranscript.includes(normTarget) ? Math.max(sim, 92) : sim;
        evalResult.is_correct = evalResult.score >= passThreshold;
        evalResult.passed = evalResult.is_correct;
        evalResult.success = true;
        evalResult.transcription = spokenText;
        evalResult.feedback = evalResult.is_correct
          ? `Pronunciación aprobada: obtuviste ${evalResult.score}% (mínimo requerido: ${passThreshold}%).`
          : `No aprobaste este intento: obtuviste ${evalResult.score}% (mínimo requerido: ${passThreshold}%).`;
      }

      if (normTranscript && normTarget && normTranscript === normTarget) {
        evalResult.score = 100;
        evalResult.is_correct = true;
        evalResult.passed = true;
        evalResult.feedback = `Pronunciación aprobada: obtuviste 100% (mínimo requerido: ${passThreshold}%) en "${cleanedTarget}".`;
      }

      const nextAttempts = speakingAttempts + 1;
      setSpeakingAttempts(nextAttempts);
      setSpeakingEvaluation(evalResult);

      // Si aprueba (>= umbral requerido) o alcanza 3 intentos, registramos formalmente en el motor
      const isApproved = Boolean(evalResult.score >= passThreshold);
      evalResult.is_correct = isApproved;
      evalResult.passed = isApproved;
      if (isApproved || nextAttempts >= 3) {
        engineRef.current.submitSpeakingAnswer(
          evalResult.audio_url || recordedAudioUrl || "",
          recordedAudioBlob,
          {
            score: evalResult.score,
            isCorrect: isApproved,
            feedback: evalResult.feedback,
            transcription: evalResult.transcription || spokenText,
          }
        );
        refreshEngine();
        if (isApproved) {
          setScore((prev) => prev + 1);
        }
      }
    } catch (err: any) {
      console.error("Error al evaluar pronunciación:", err);
      const nextAttempts = speakingAttempts + 1;
      setSpeakingAttempts(nextAttempts);

      const fallbackEval: api.SpeakingEvaluationResponse = {
        success: false,
        score: 0,
        transcription: speechTranscript || "Audio no reconocido",
        spoken_text: speechTranscript || "",
        target: cleanedTarget || "Término",
        expected_text: cleanedTarget || "Término",
        ipa: `/${(cleanedTarget || "term").toLowerCase()}/`,
        is_correct: false,
        feedback: "No se pudo conectar con el servicio de evaluación de pronunciación. Verifica tu conexión e intenta de nuevo.",
        phonetic_tips: "Verifica que el micrófono funcione correctamente y articula claramente cada término técnico.",
        audio_url: recordedAudioUrl || "",
      };

      setSpeakingEvaluation(fallbackEval);
      setMediaError("No se pudo completar la evaluación de pronunciación. Intenta de nuevo.");

      if (nextAttempts >= 3) {
        engineRef.current.submitSpeakingAnswer(
          recordedAudioUrl || "",
          recordedAudioBlob,
          {
            score: 0,
            isCorrect: false,
            feedback: fallbackEval.feedback,
            transcription: fallbackEval.transcription,
          }
        );
        refreshEngine();
      }
    } finally {
      setIsEvaluatingSpeaking(false);
    }
  };

  const handleRetrySpeaking = () => {
    if (recordedAudioUrl) {
      URL.revokeObjectURL(recordedAudioUrl);
      setRecordedAudioUrl(null);
    }
    setRecordedAudioBlob(null);
    setSpeakingEvaluation(null);
    setSpeechTranscript("");
    setSpeechCaptureError(null);
    speechTranscriptRef.current = "";
    speechCaptureErrorRef.current = null;
    setMediaError(null);
    setRecordedAudioPlaybackError(false);
  };

  const handleSpeakingNext = () => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    setAnswerState("submitted");
    setTimeout(() => {
      advanceStep();
    }, 400);
  };

  // ── Manejo de Respuestas de Opción Múltiple y Listening ───────────────────
  const handleAnswerClick = (optionIndex: number) => {
    if (answerState !== "idle" || (currentQuestion.type !== "multiple" && currentQuestion.type !== "listening")) return;

    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }

    setSelectedAnswer(optionIndex);
    const record = engineRef.current.submitMultipleChoiceAnswer(optionIndex);
    refreshEngine();

    if (record.isCorrect) {
      setAnswerState("correct");
      setScore((prev) => prev + 1);
    } else {
      setAnswerState("incorrect");
    }

    advanceTimerRef.current = setTimeout(() => {
      advanceStep();
    }, 3000);
  };

  // ── Manejo de Dinámica tipo Duolingo: Ordenar / Formar la Frase Correcta ──
  const handleAddSentenceToken = (tokenIndex: number) => {
    if (answerState !== "idle") return;
    if (orderedTokenIndices.includes(tokenIndex)) return;
    setOrderedTokenIndices((prev) => [...prev, tokenIndex]);
    setMediaError(null);
  };

  const handleRemoveSentenceToken = (position: number) => {
    if (answerState !== "idle") return;
    setOrderedTokenIndices((prev) => prev.filter((_, idx) => idx !== position));
  };

  const handleResetSentenceOrder = () => {
    if (answerState !== "idle") return;
    setOrderedTokenIndices([]);
  };

  const handleSentenceOrderSubmit = () => {
    if (answerState !== "idle" || currentQuestion.type !== "sentence_order") return;
    const tokens = currentQuestion.tokens || [];
    if (orderedTokenIndices.length === 0) {
      setMediaError("Selecciona las palabras en orden para formar la frase.");
      return;
    }

    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }

    const selectedWords = orderedTokenIndices.map((idx) => tokens[idx]).filter(Boolean);
    const record = engineRef.current.submitSentenceOrderAnswer(selectedWords);
    refreshEngine();
    setLastWritingFeedback(record.rubricFeedback || null);

    if (record.isCorrect) {
      setAnswerState("correct");
      setScore((prev) => prev + 1);
    } else {
      setAnswerState("incorrect");
    }

    advanceTimerRef.current = setTimeout(() => {
      advanceStep();
    }, 3500);
  };

  // ── Manejo de Respuestas de Writing ───────────────────────────────────────
  const handleWritingComplete = () => {
    if (answerState !== "idle") return;
    if (!writingAnswer.trim()) {
      setMediaError("Por favor escribe tu respuesta antes de continuar.");
      return;
    }

    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }

    const record = engineRef.current.submitWritingAnswer(writingAnswer);
    refreshEngine();
    setLastWritingFeedback(record.rubricFeedback || null);
    setAnswerState("submitted");
    if (record.isCorrect) {
      setScore((prev) => prev + 1);
    }

    advanceTimerRef.current = setTimeout(() => {
      advanceStep();
    }, 4500);
  };

  // ── Manejo de Respuestas de Speaking (Fallback / Timeout) ───────────────
  const handleSpeakingComplete = async () => {
    if (answerState !== "idle") return;
    if (!recordedAudioBlob && !recordedAudioUrl) {
      setMediaError("Graba tu respuesta oral antes de continuar.");
      return;
    }

    setIsUploadingAudio(true);
    setMediaError(null);

    let savedProxyUrl = recordedAudioUrl || "";

    // Subir audio al backend de Django -> MinIO
    if (recordedAudioBlob) {
      try {
        const uploadRes = await api.uploadSpeakingAudio(
          recordedAudioBlob,
          currentQuestion.id,
          currentLevel,
          userId
        );
        if (uploadRes?.audio_url) {
          savedProxyUrl = uploadRes.audio_url;
        }
      } catch (uploadErr) {
        console.warn("No se pudo subir audio a MinIO, conservando referencia local:", uploadErr);
      }
    }

    setIsUploadingAudio(false);
    engineRef.current.submitSpeakingAnswer(savedProxyUrl, recordedAudioBlob || undefined);
    refreshEngine();
    setAnswerState("submitted");
    setScore((prev) => prev + 1);

    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    advanceTimerRef.current = setTimeout(() => {
      advanceStep();
    }, 2000);
  };

  // ── Progresión de Pasos y Finalización ────────────────────────────────────
  const advanceStep = async () => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    const outcome = engineRef.current.nextStep();
    refreshEngine();

    if (outcome === "level_up") {
      const nextLvl = engineRef.current.getSessionState().currentLevel;
      setLevelUpMessage(`¡Excelente trabajo! Has desbloqueado el nivel ${nextLvl}.`);
      setTimeout(() => setLevelUpMessage(null), 3000);
      return;
    }

    if (outcome === "exam_completed") {
      await finalizeExam();
    }
  };

  const finalizeExam = async (isAbandoned = false) => {
    setIsFinishing(true);
    const elapsedSeconds = Math.max(
      Math.round((Date.now() - quizStartedAtRef.current) / 1000),
      1
    );
    const summary = engineRef.current.generateFinalSummary(elapsedSeconds, isAbandoned);

    const serializableAnswers = summary.answers.map(({ audioBlob, ...item }) => item);

    const payload: Record<string, unknown> = {
      program: activeProgram,
      ficha: activeFicha,
      score: summary.finalScore,
      level: summary.finalLevel,
      character: summary.character,
      correct_answers: summary.correctAnswers,
      total_questions: summary.totalQuestions,
      speaking_score: summary.speakingScore,
      writing_score: summary.writingScore,
      level_scores: summary.levelScores,
      // No enviar mensaje automático a nombre del instructor al finalizar o abandonar el quiz
      feedback: null,
      duration: summary.duration,
      is_abandoned: isAbandoned,
      is_incomplete: isAbandoned,
      process: {
        program: activeProgram,
        ficha: activeFicha,
        userAnswers: serializableAnswers,
        masteredTerms: summary.masteredTerms,
        reinforceTerms: summary.reinforceTerms,
        competencyScores: summary.competencyScores,
        isAbandoned,
      },
      answers: serializableAnswers.map((a) => ({
        questionId: a.questionId,
        difficulty: a.difficultyTier,
        is_correct: a.isCorrect,
      })),
    };

    const numUserId = Number(userId);
    if (Number.isFinite(numUserId) && numUserId > 0) {
      payload.user_id = numUserId;
    }

    try {
      const savedResult = await api.createTestResult(payload);
      sessionStorage.setItem("lastTestResult", JSON.stringify(savedResult));
      sessionStorage.setItem("evaluatedProgram", activeProgram);
      sessionStorage.setItem("evaluatedFicha", activeFicha);
      await api.recordStreakActivity("EVALUACION_QUIZ_CEFR").catch(() => null);

      sessionStorage.setItem("lastTestSummary", JSON.stringify(summary));
      sessionStorage.setItem("quizAnswers", JSON.stringify(serializableAnswers));

      navigate("/results", {
        state: {
          program: activeProgram,
          ficha: activeFicha,
          score: summary.finalScore,
          correctAnswers: summary.correctAnswers,
          totalQuestions: summary.totalQuestions,
          levelReached: summary.finalLevel,
          levelScores: summary.levelScores,
          competencyScores: summary.competencyScores,
          answers: serializableAnswers,
          masteredTerms: summary.masteredTerms,
          reinforceTerms: summary.reinforceTerms,
          duration: summary.duration,
          passed: savedResult?.passed ?? summary.passed,
          threshold: savedResult?.threshold ?? 60,
          breakdown: savedResult?.breakdown,
          auto_feedback: savedResult?.auto_feedback || summary.autoFeedback,
        },
      });
    } catch (saveError) {
      console.error("Error guardando el resultado en base de datos:", saveError);
      sessionStorage.removeItem("lastTestResult");
      sessionStorage.setItem("lastTestSummary", JSON.stringify(summary));
      sessionStorage.setItem("quizAnswers", JSON.stringify(serializableAnswers));
      sessionStorage.setItem("evaluatedProgram", activeProgram);
      sessionStorage.setItem("evaluatedFicha", activeFicha);

      navigate("/results", {
        state: {
          program: activeProgram,
          ficha: activeFicha,
          score: summary.finalScore,
          correctAnswers: summary.correctAnswers,
          totalQuestions: summary.totalQuestions,
          levelReached: summary.finalLevel,
          levelScores: summary.levelScores,
          competencyScores: summary.competencyScores,
          answers: serializableAnswers,
          masteredTerms: summary.masteredTerms,
          reinforceTerms: summary.reinforceTerms,
          duration: summary.duration,
          passed: summary.passed,
          threshold: 60,
          auto_feedback: summary.autoFeedback,
        },
      });
    }
  };

  // ── Estilos Corporativos SENA para Opciones ───────────────────────────────
  const getButtonStyle = (index: number) => {
    if (answerState === "idle") {
      return "bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 text-slate-800 font-medium shadow-xs";
    }
    if (index === currentQuestion.correctAnswer) {
      return "bg-emerald-50 border-2 border-emerald-500 text-emerald-900 font-semibold shadow-sm";
    }
    if (index === selectedAnswer && answerState === "incorrect") {
      return "bg-rose-50 border-2 border-rose-500 text-rose-950 font-semibold shadow-sm";
    }
    return "bg-slate-50/80 border border-slate-200 text-slate-400 opacity-60";
  };

  const getBadgeStyle = (index: number) => {
    if (answerState === "idle") {
      return "bg-slate-100 text-slate-700 border border-slate-200/80";
    }
    if (index === currentQuestion.correctAnswer) {
      return "bg-emerald-600 text-white shadow-xs";
    }
    if (index === selectedAnswer && answerState === "incorrect") {
      return "bg-rose-600 text-white shadow-xs";
    }
    return "bg-slate-200 text-slate-400";
  };

  const getDifficultyStars = () => {
    const diff = currentQuestion.difficulty || 2;
    let stars = 1;
    if (diff >= 5) stars = 2;
    if (diff >= 8) stars = 3;
    return Array(stars).fill(0);
  };

  if (isDictionaryEmpty) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 sm:p-10 max-w-lg w-full shadow-xl border-2 border-dashed border-amber-300 dark:border-amber-800 text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center border border-amber-200 dark:border-amber-800">
            <AlertCircle className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              Diccionario en construcción
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              La ficha o programa activo <strong>{activeProgram || "actual"}</strong> aún no cuenta con vocabulario técnico homologado en la base de datos. El examen adaptativo permanece deshabilitado hasta que exista contenido homologado.
            </p>
          </div>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              disabled
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 text-xs font-bold cursor-not-allowed"
            >
              Examen Deshabilitado
            </button>
            <button
              type="button"
              onClick={() => navigate("/dashboard")}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#39A900] hover:bg-[#2e8600] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              Volver a mi Panel
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!currentQuestion) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-sena-blue via-sena-blue-light to-sena-green flex items-center justify-center p-4">
        <div className="bg-white/95 backdrop-blur-md rounded-3xl p-8 max-w-md w-full shadow-2xl text-center">
          <Loader2 className="w-12 h-12 text-sena-green animate-spin mx-auto mb-4" />
          <h2 className="text-xl font-bold text-slate-800 mb-2">Preparando Examen Adaptativo</h2>
          <p className="text-sm text-slate-600">Cargando preguntas y recursos del Diccionario Técnico SENA...</p>
        </div>
      </div>
    );
  }

  // ── Pantalla Previa Informativa (Instrucciones antes de iniciar el quiz) ──
  if (!hasStartedExam) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-sena-blue via-sena-blue-light to-sena-green flex items-center justify-center p-4 py-8">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white/95 backdrop-blur-md rounded-3xl p-6 sm:p-8 lg:p-10 max-w-4xl lg:max-w-5xl w-full shadow-2xl border border-white/20"
        >
          {/* Header Institucional */}
          <div className="flex items-center gap-3.5 mb-6 pb-5 border-b border-slate-100">
            <BrandLogo size="md" showSena={true} />
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-sena-green">Plataforma SENA</span>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 leading-tight">
                Evaluación Diagnóstica y Formativa de Inglés
              </h1>
            </div>
          </div>

          {/* Panel Técnico Detallado con Cuadrícula de 6 Especificaciones */}
          <div className="space-y-4">
            <p className="text-sm text-slate-600 leading-relaxed">
              Bienvenido a la prueba de nivel adaptativa de WorkLex. Antes de comenzar, por favor revisa cuidadosamente las siguientes especificaciones técnicas, requerimientos de hardware y condiciones de conectividad para garantizar una experiencia óptima:
            </p>

            {/* Cuadrícula responsiva de 6 especificaciones (MatDash Style) */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 my-6">
              {/* 1. Dispositivo y Micrófono Dedicado (Speaking) */}
              <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4 flex flex-col justify-start hover:shadow-xs transition-all">
                <div className="flex items-center gap-3 mb-2.5">
                  <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 flex-shrink-0">
                    <IconMicrophone size={22} stroke={1.8} />
                  </div>
                  <h3 className="font-bold text-slate-800 text-sm">Micrófono y Dispositivo</h3>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Se requiere micrófono funcional (preferiblemente diadema o auriculares con micrófono integrado). Evita micrófonos lejanos con eco y autoriza los permisos de audio en el navegador antes de iniciar.
                </p>
              </div>

              {/* 2. Salida de Audio y Escucha (Listening) */}
              <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4 flex flex-col justify-start hover:shadow-xs transition-all">
                <div className="flex items-center gap-3 mb-2.5">
                  <div className="p-2.5 rounded-xl bg-purple-50 text-purple-600 flex-shrink-0">
                    <IconHeadphones size={22} stroke={1.8} />
                  </div>
                  <h3 className="font-bold text-slate-800 text-sm">Salida de Audio Verificada</h3>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Asegura un nivel de volumen adecuado en tus altavoces o auriculares. Las locuciones y pronunciaciones técnicas de los reactivos se reproducen sin bucles infinitos.
                </p>
              </div>

              {/* 3. Entorno Silencioso y Sin Interferencia */}
              <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4 flex flex-col justify-start hover:shadow-xs transition-all">
                <div className="flex items-center gap-3 mb-2.5">
                  <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 flex-shrink-0">
                    <IconVolumeOff size={22} stroke={1.8} />
                  </div>
                  <h3 className="font-bold text-slate-800 text-sm">Entorno Silencioso</h3>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Ubícate en un espacio cerrado y silencioso. Ruidos ambientales, conversaciones externas o música de fondo pueden distorsionar la evaluación fonética del reconocimiento de voz.
                </p>
              </div>

              {/* 4. Navegador y Conexión de Red */}
              <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4 flex flex-col justify-start hover:shadow-xs transition-all">
                <div className="flex items-center gap-3 mb-2.5">
                  <div className="p-2.5 rounded-xl bg-teal-50 text-teal-600 flex-shrink-0">
                    <IconWifi size={22} stroke={1.8} />
                  </div>
                  <h3 className="font-bold text-slate-800 text-sm">Conectividad y Navegador</h3>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Utiliza navegadores actualizados basados en Chromium (Google Chrome o Microsoft Edge) con una conexión a Internet estable (cableada o Wi-Fi cercana) para evitar cortes de sesión.
                </p>
              </div>

              {/* 5. Tiempo Límite Global Flexible */}
              <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4 flex flex-col justify-start hover:shadow-xs transition-all">
                <div className="flex items-center gap-3 mb-2.5">
                  <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600 flex-shrink-0">
                    <IconClock size={22} stroke={1.8} />
                  </div>
                  <h3 className="font-bold text-slate-800 text-sm">Tiempo Global Flexible</h3>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Cuentas con un límite global de 25 minutos para toda la evaluación, sin cortes estrictos por pregunta, para que puedas distribuir tu ritmo con tranquilidad.
                </p>
              </div>

              {/* 6. Medición del Dominio Técnico */}
              <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4 flex flex-col justify-start hover:shadow-xs transition-all">
                <div className="flex items-center gap-3 mb-2.5">
                  <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 flex-shrink-0">
                    <IconTrophy size={22} stroke={1.8} />
                  </div>
                  <h3 className="font-bold text-slate-800 text-sm">Dominio de Vocabulario</h3>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Evaluación formativa sobre el catálogo técnico oficial homologado para tu programa de formación (ADSO, Mecánica Industrial o Producción Multimedia).
                </p>
              </div>
            </div>

            {/* Banner de Advertencia Técnica de Micrófono y Ambiente Silencioso */}
            <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-4 flex items-start gap-3 text-xs sm:text-sm leading-relaxed mb-4 shadow-xs">
              <span className="text-xl flex-shrink-0 mt-0.5">⚠️</span>
              <div>
                <strong className="font-bold block text-amber-950 mb-0.5">
                  Nota Importante de Audio y Micrófono:
                </strong>
                Para los ejercicios de pronunciación (Speaking), asegúrese de utilizar un dispositivo de audio y micrófono de alta calidad (preferiblemente diadema con supresión de ruido) y ubicarse en un entorno silencioso. La distancia al micrófono o el ruido ambiente del salón afectarán directamente el porcentaje de similitud fonética.
              </div>
            </div>

            {/* Caja de Advertencia Institucional Reforzada */}
            <div className="bg-amber-50/80 border border-amber-200/80 rounded-2xl p-4 flex items-start gap-3 text-amber-900 text-xs sm:text-sm leading-relaxed mb-6">
              <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" strokeWidth={1.8} />
              <span>
                <strong>Advertencia de Abandono:</strong> Al presionar &apos;Comenzar Examen de Nivel&apos;, la sesión se considerará oficialmente iniciada. Si decides cerrar la pestaña, recargar la página o abandonar la prueba sin responder, el intento se registrará formalmente como &apos;Sin Nivel / No Presentado&apos; para proteger la integridad de tus estadísticas y métricas académicas.
              </span>
            </div>
          </div>

          {/* Acciones y Botones de Pie */}
          <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate("/dashboard")}
              className="w-full sm:w-auto bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold px-6 py-3 rounded-xl transition-all cursor-pointer text-center"
            >
              Volver al Dashboard
            </button>
            <button
              type="button"
              onClick={handleStartExam}
              disabled={isLoadingBank}
              className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-8 py-3.5 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {isLoadingBank ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Preparando Banco de Preguntas...</span>
                </>
              ) : (
                <>
                  <span>Comenzar Examen de Nivel</span>
                  <IconArrowRight size={20} stroke={2} />
                </>
              )}
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  // ── Bloqueo estricto de renderizado con Esqueleto institucional hasta que el banco esté 100% listo ──
  if (hasStartedExam && (!hasInitialized || isLoadingBank || !currentQuestion?.uniqueKey)) {
    return <QuizSkeleton />;
  }

  const progress = Math.min(
    Math.round(((engineState.currentQuestionIndexInLevel + 1) / 6) * 100),
    100
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-sena-blue via-sena-blue-light to-sena-green relative overflow-hidden">
      {/* Background Pattern */}
      <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmZmZmYiIGZpbGwtb3BhY2l0eT0iMC4wNSI+PHBhdGggZD0iTTM2IDM0YzAtMi4yMDkgMS43OTEtNCA0LTRzNCAxLjc5MSA0IDQtMS43OTEgNC00IDQtNC0xLjc5MS00LTR6Ii8+PC9nPjwvZz48L3N2Zz4=')] opacity-50" />

      <div className="container mx-auto max-w-3xl px-4 py-6 relative">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-between mb-6"
        >
          <div className="flex items-center gap-3">
            <BrandLogo size="md" showSena={true} />
            <div>
              <span className="text-white font-bold text-lg block leading-tight">WorkLex English Test</span>
              <span className="text-white/80 text-xs font-medium">Evaluación Progresiva CEFR A1 → B2</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowExitConfirm(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-white/15 hover:bg-white/25 border border-white/25 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
            title="Salir del examen y consolidar progreso actual"
            aria-label="Salir del examen"
          >
            <X className="w-4 h-4 text-rose-300" />
            <span className="hidden sm:inline">Salir del Examen</span>
          </button>
        </motion.div>

        {/* Level Up Banner Alert */}
        <AnimatePresence>
          {levelUpMessage && (
            <motion.div
              initial={{ opacity: 0, y: -20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.95 }}
              className="mb-6 rounded-2xl bg-white/95 backdrop-blur-md border border-sena-green p-4 text-center shadow-xl flex items-center justify-center gap-3"
            >
              <Sparkles className="w-6 h-6 text-sena-green animate-bounce" strokeWidth={1.8} />
              <span className="font-bold text-sena-blue text-base">{levelUpMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Progress Bar & Clean Header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-white/15 shadow-sm"
        >
          <div className="flex items-center justify-between text-white text-sm mb-2.5 font-medium">
            <div className="inline-flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-emerald-500 text-white font-bold text-xs uppercase tracking-wider shadow-xs">
                Nivel Actual: {currentLevel}
              </span>
              <span className="text-white/80 text-xs font-medium">
                Pregunta {engineState.currentQuestionIndexInLevel + 1} de 6
              </span>
            </div>
            <div
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border backdrop-blur-md transition-all ${
                timeLeft <= 180
                  ? "bg-rose-500/25 border-rose-400/60 text-rose-200 animate-pulse shadow-md shadow-rose-950/20"
                  : "bg-black/35 border-white/20 text-white"
              }`}
              title="Tiempo global restante para completar toda la evaluación (25 min)"
            >
              <Clock
                className={`w-4 h-4 sm:w-5 sm:h-5 ${timeLeft <= 180 ? "text-rose-400" : "text-emerald-300"}`}
                strokeWidth={2}
              />
              <span className="text-[11px] uppercase tracking-wide text-white/75 hidden sm:inline">Tiempo global</span>
              <span className="font-mono text-base sm:text-lg font-black tracking-wider">
                {formatQuizTimer(timeLeft)}
              </span>
            </div>
          </div>
          <div className="h-2 bg-black/20 rounded-full overflow-hidden">
            <motion.div
              className="h-full bg-[#39A900] rounded-full"
              initial={{ width: 0 }}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.4 }}
            />
          </div>
        </motion.div>

        {/* Main Question Card */}
        <AnimatePresence mode="wait">
          <motion.div
            key={currentQuestion.uniqueKey}
            initial={{ opacity: 0, x: 40, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -40, scale: 0.98 }}
            transition={{ duration: 0.25 }}
            className="bg-white rounded-3xl shadow-2xl overflow-hidden"
          >
            {/* Header de Pregunta */}
            <div className="px-6 lg:px-8 pt-6 lg:pt-8">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  {currentQuestion.type === "listening" ? (
                    <span className="px-3 py-1 bg-purple-100 text-purple-800 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5" strokeWidth={1.8} /> Comprensión Auditiva (Listening)
                    </span>
                  ) : currentQuestion.type === "speaking" ? (
                    <span className="px-3 py-1 bg-emerald-100 text-emerald-800 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                      <Mic className="w-3.5 h-3.5" strokeWidth={1.8} /> Producción Oral (Speaking)
                    </span>
                  ) : currentQuestion.type === "writing" ? (
                    <span className="px-3 py-1 bg-amber-100 text-amber-800 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                      <PenTool className="w-3.5 h-3.5" strokeWidth={1.8} /> Expresión Escrita (Writing)
                    </span>
                  ) : currentQuestion.type === "sentence_order" ? (
                    <span className="px-3 py-1 bg-indigo-100 text-indigo-800 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" strokeWidth={1.8} /> Formar la frase (Grammar)
                    </span>
                  ) : currentQuestion.competency === "Grammar" ? (
                    <span className="px-3 py-1 bg-indigo-100 text-indigo-800 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" strokeWidth={1.8} /> Gramática y Estructura (Grammar)
                    </span>
                  ) : (
                    <span className="px-3 py-1 bg-blue-100 text-blue-800 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" strokeWidth={1.8} /> Lectura Técnica (Reading)
                    </span>
                  )}
                  <span className="text-xs text-muted-foreground font-medium">
                    {currentQuestion.category}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  {getDifficultyStars().map((_, i) => (
                    <Star key={i} className="w-4 h-4 fill-warning text-warning" strokeWidth={1.8} />
                  ))}
                  <span className="text-xs text-muted-foreground ml-1 font-medium">
                    {currentQuestion.difficultyTier}
                  </span>
                </div>
              </div>

              <h2 className="text-xl lg:text-2xl font-bold text-foreground leading-relaxed mb-4">
                {currentQuestion.question}
              </h2>

              {/* Imagen optimizada de MinIO (vía proxy /api/media/) */}
              {currentQuestion.image && !imgLoadFailed && currentQuestion.type !== "listening" && (
                <div className="mb-5 rounded-2xl overflow-hidden border border-slate-200/90 bg-slate-50 flex items-center justify-center max-h-56 shadow-xs">
                  <img
                    src={api.resolveOptimizedImageUrl(currentQuestion.image, 720)}
                    alt={currentQuestion.wordId || "Imagen técnica"}
                    loading="eager"
                    decoding="async"
                    onError={() => setImgLoadFailed(true)}
                    className="max-h-56 w-auto object-contain p-2"
                  />
                </div>
              )}

              {/* Presentación limpia de la pregunta */}
              {currentQuestion.type === "speaking" ? (
                <div className="mb-6 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 p-5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                      Palabra a pronunciar
                    </span>
                    <span className="text-xs font-semibold text-slate-700 bg-white px-2.5 py-0.5 rounded-full border border-slate-200">
                      Mínimo para aprobar: {currentQuestion.passThreshold ?? 70}%
                    </span>
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mb-2">
                    {currentQuestion.wordId || (currentQuestion.prompt?.split('—')[0]?.replace(/["']/g, '').trim()) || "Technical Term"}
                  </h3>
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed font-normal">
                    {currentQuestion.definition || (currentQuestion.prompt?.split('—')[1]?.trim()) || currentQuestion.prompt}
                  </p>
                </div>
              ) : (
                currentQuestion.type !== "listening" && currentQuestion.prompt && (
                  <p className="text-sm text-slate-600 bg-slate-50 border border-slate-200/80 p-3.5 rounded-2xl mb-5">
                    {currentQuestion.prompt}
                  </p>
                )
              )}
            </div>

            {/* Modalidades Separadas de Pregunta (Una Habilidad por Turno) */}
            {currentQuestion.type === "listening" ? (
              <div className="px-6 lg:px-8 pb-6 lg:pb-8">
                {/* 1. Reproductor Central Limpio (Botón Circular Verde Esmeralda Institucional) */}
                <div className="py-6 sm:py-8 flex flex-col items-center justify-center text-center">
                  <motion.button
                    type="button"
                    onClick={handlePlayAudioPrompt}
                    disabled={isPlayingAudio}
                    className={`w-20 h-20 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shadow-lg hover:shadow-xl transition-all cursor-pointer ${
                      isPlayingAudio ? "ring-4 ring-emerald-300 animate-pulse" : ""
                    }`}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    title="Reproducir o volver a escuchar la pronunciación"
                  >
                    {isPlayingAudio ? (
                      <div className="flex items-center gap-1 h-6">
                        <span className="w-1.5 bg-white rounded-full animate-[pulse_0.6s_ease-in-out_infinite] h-3"></span>
                        <span className="w-1.5 bg-white rounded-full animate-[pulse_0.4s_ease-in-out_infinite] h-6"></span>
                        <span className="w-1.5 bg-white rounded-full animate-[pulse_0.8s_ease-in-out_infinite] h-4"></span>
                        <span className="w-1.5 bg-white rounded-full animate-[pulse_0.5s_ease-in-out_infinite] h-3"></span>
                      </div>
                    ) : (
                      <Volume2 className="w-9 h-9" strokeWidth={1.8} />
                    )}
                  </motion.button>
                  <p className="text-xs text-slate-500 font-medium mt-3">
                    {isPlayingAudio ? "Reproduciendo audio del diccionario..." : "Toca el botón para escuchar el audio"}
                  </p>
                  {mediaError && (
                    <div className="mt-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 px-3.5 py-2 text-xs font-medium inline-flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" strokeWidth={2} />
                      <span>{mediaError}</span>
                    </div>
                  )}
                </div>

                {/* 2. Opciones de Selección Múltiple Sobrias con Borde Neutro */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {currentQuestion.options?.map((option, index) => (
                    <motion.button
                      key={index}
                      onClick={() => handleAnswerClick(index)}
                      disabled={answerState !== "idle"}
                      className={`${getButtonStyle(index)} p-4 sm:p-5 rounded-xl text-left transition-all disabled:cursor-not-allowed`}
                      whileHover={answerState === "idle" ? { scale: 1.01, y: -1 } : {}}
                      whileTap={answerState === "idle" ? { scale: 0.99 } : {}}
                      animate={
                        selectedAnswer === index && answerState === "incorrect"
                          ? { x: [0, -6, 6, -6, 6, 0], transition: { duration: 0.35 } }
                          : selectedAnswer === index && answerState === "correct"
                          ? { scale: [1, 1.03, 1], transition: { duration: 0.3 } }
                          : {}
                      }
                    >
                      <div className="flex items-center gap-3">
                        <span className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm flex-shrink-0 ${getBadgeStyle(index)}`}>
                          {String.fromCharCode(65 + index)}
                        </span>
                        <span className="font-semibold text-base sm:text-lg leading-snug">{option}</span>
                      </div>
                    </motion.button>
                  ))}
                </div>
              </div>
            ) : currentQuestion.type === "speaking" ? (
              <div className="px-6 lg:px-8 pb-6 lg:pb-8">
                {mediaError && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mb-4 rounded-2xl bg-rose-50 border border-rose-200/90 text-rose-800 p-3.5 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <AlertCircle className="w-5 h-5 flex-shrink-0 text-rose-600" strokeWidth={2} />
                      <span className="font-medium text-xs sm:text-sm">{mediaError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleSkipSpeakingWithoutMic}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-rose-700 border border-rose-300 hover:bg-rose-100 text-xs font-bold transition shadow-2xs cursor-pointer whitespace-nowrap self-start sm:self-auto"
                    >
                      <MicOff className="w-3.5 h-3.5" />
                      <span>Omitir pregunta (sin micrófono)</span>
                    </button>
                  </motion.div>
                )}

                {/* 1. Audio de referencia del diccionario en MinIO */}
                <div className="mb-6 rounded-2xl border border-sena-blue/20 bg-slate-50 p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xs">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-sena-blue text-white flex items-center justify-center shadow-sm flex-shrink-0">
                      <Volume2 className={`w-6 h-6 ${isPlayingAudio ? "animate-bounce" : ""}`} strokeWidth={1.8} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-sena-blue bg-sena-blue/10 px-2 py-0.5 rounded-full">
                          Audio del diccionario
                        </span>
                      </div>
                      <p className="font-bold text-slate-800 text-sm mt-0.5">
                        {currentQuestion.wordId ? `Término: "${currentQuestion.wordId}"` : "Escucha el audio de referencia"}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handlePlayAudioPrompt}
                    disabled={isPlayingAudio}
                    className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 bg-sena-blue hover:bg-sena-blue/90 text-white rounded-xl text-sm font-semibold shadow-sm transition disabled:opacity-50 flex-shrink-0 cursor-pointer"
                  >
                    <Volume2 className={`w-4 h-4 ${isPlayingAudio ? "animate-pulse" : ""}`} strokeWidth={1.8} />
                    <span>{isPlayingAudio ? "Reproduciendo audio..." : "Escuchar audio"}</span>
                  </button>
                </div>

                {/* 2. Área de Grabación / Grabadora del Aprendiz */}
                {!speakingEvaluation && (
                  <>
                    <div className="flex flex-col items-center gap-4 rounded-3xl border border-slate-200 bg-slate-50/70 px-5 py-8 mb-5 text-center">
                      {/* Píldora sutil de recomendación de diadema */}
                      <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium max-w-lg mx-auto shadow-2xs">
                        <span>🎧</span>
                        <span>
                          Recomendación: Usa diadema cerca a tu boca en un espacio sin ruido de fondo. Puedes escuchar tu grabación antes de validarla y repetirla si hubo interferencia.
                        </span>
                      </div>

                      <motion.button
                        type="button"
                        onClick={isRecording ? handleStopRecording : handleStartRecording}
                        disabled={isEvaluatingSpeaking}
                        className={`relative h-20 w-20 rounded-full flex items-center justify-center text-white shadow-xl transition disabled:cursor-not-allowed disabled:bg-muted cursor-pointer ${
                          isRecording ? "bg-destructive" : "bg-sena-blue hover:bg-sena-blue/90"
                        }`}
                        animate={isRecording ? { scale: [1, 1.08, 1] } : { scale: 1 }}
                        transition={isRecording ? { duration: 0.9, repeat: Infinity } : undefined}
                        aria-label={isRecording ? "Detener grabación" : "Grabar audio"}
                      >
                        {isRecording && (
                          <motion.span
                            className="absolute inset-0 rounded-full border-4 border-destructive/40"
                            animate={{ scale: [1, 1.45], opacity: [0.6, 0] }}
                            transition={{ duration: 1, repeat: Infinity }}
                          />
                        )}
                        {isRecording ? <Square className="w-7 h-7 fill-current" strokeWidth={1.8} /> : <Mic className="w-8 h-8" strokeWidth={1.8} />}
                      </motion.button>

                      <div>
                        <p className="font-bold text-foreground text-base">
                          {isRecording
                            ? "Grabando tu pronunciación en inglés (en-US)..."
                            : recordedAudioUrl
                            ? "Audio listo para evaluar"
                            : "Presiona el micrófono y pronuncia la palabra en inglés"}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
                          {isRecording
                            ? "Habla con claridad hacia el micrófono. Al terminar, pulsa de nuevo para detener."
                            : `Necesitas al menos ${currentQuestion.passThreshold ?? 70}% de coincidencia para aprobar este punto.`}
                        </p>
                        {isRecording && speechTranscript && (
                          <p className="mt-2 inline-block rounded-lg bg-white border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-800">
                            Detectado: "{speechTranscript}"
                          </p>
                        )}
                      </div>

                      {/* Botón secundario accesible para omitir sin micrófono */}
                      {!isRecording && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={handleSkipSpeakingWithoutMic}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-card hover:bg-slate-100 dark:hover:bg-muted text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all cursor-pointer shadow-xs hover:border-slate-400"
                            title="Calificar este ejercicio oral con 0% y avanzar inmediatamente sin usar micrófono"
                          >
                            <MicOff className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.8} />
                            <span>Omitir pregunta (sin micrófono)</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Vista previa de la grabación y estado de captura de voz (en-US) */}
                    {recordedAudioUrl && !isRecording && (
                      <div className="mb-5 rounded-2xl border-2 border-emerald-500/30 bg-emerald-50/50 p-4 shadow-sm text-left space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-bold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
                            <Headphones className="w-4 h-4 text-emerald-600" strokeWidth={1.8} />
                            <span>Escucha tu grabación antes de evaluar</span>
                          </p>
                          <span className="text-[11px] font-semibold text-emerald-700 bg-white px-2.5 py-0.5 rounded-full border border-emerald-200">
                            Audio listo ({Math.max(1, Math.round((recordedAudioBlob?.size || 0) / 1024))} KB)
                          </span>
                        </div>
                        <audio
                          controls
                          src={recordedAudioUrl}
                          className="w-full h-10 rounded-lg"
                          onError={() => setRecordedAudioPlaybackError(true)}
                        />
                        {speechTranscript ? (
                          <div className="rounded-xl bg-white border border-emerald-200 px-3 py-2 text-xs text-slate-700 flex items-center justify-between gap-2">
                            <span>
                              Voz captada (<span className="font-mono text-[11px]">en-US</span>):{" "}
                              <strong className="text-slate-900">"{speechTranscript}"</strong>
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                              Listo para evaluar
                            </span>
                          </div>
                        ) : (
                          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" strokeWidth={2} />
                            <span>
                              {getSpeechCaptureMessage(speechCaptureError)}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Botones de Acción (Evaluar / Regrabar) */}
                    {recordedAudioUrl && !isRecording && (
                      <div className="flex flex-col sm:flex-row items-center gap-3">
                        <button
                          type="button"
                          onClick={handleRetrySpeaking}
                          disabled={isEvaluatingSpeaking}
                          className="w-full sm:w-auto px-5 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold transition flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <RefreshCw className="w-4 h-4" strokeWidth={1.8} />
                          <span>Volver a grabar</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleEvaluateSpeaking}
                          disabled={isEvaluatingSpeaking}
                          className="w-full flex-1 bg-sena-blue hover:bg-sena-blue/90 text-white p-4 rounded-xl text-base font-semibold transition disabled:cursor-not-allowed disabled:bg-muted flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                        >
                          {isEvaluatingSpeaking ? (
                            <>
                              <Loader2 className="w-5 h-5 animate-spin" strokeWidth={1.8} />
                              <span>Analizando fonética y pronunciación...</span>
                            </>
                          ) : (
                            <>
                              <Check className="w-5 h-5" strokeWidth={1.8} />
                              <span>Evaluar Pronunciación</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </>
                )}

                {/* 3. Tarjeta Encapsulada de Feedback Inmediato */}
                {speakingEvaluation && (
                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`rounded-3xl border bg-white p-6 sm:p-7 shadow-xl space-y-5 transition-all ${
                      speakingEvaluation.is_correct && speakingEvaluation.score >= 70
                        ? "border-emerald-300 shadow-emerald-500/10 ring-1 ring-emerald-500/20"
                        : speakingEvaluation.score >= 40
                        ? "border-amber-300 shadow-amber-500/10 ring-1 ring-amber-500/20"
                        : "border-rose-300 shadow-rose-500/10 ring-1 ring-rose-500/20"
                    }`}
                  >
                    {/* Cabecera del Feedback con Porcentaje Obtenido vs Umbral Requerido */}
                    {(() => {
                      const reqThreshold = speakingEvaluation.pass_threshold ?? currentQuestion.passThreshold ?? 70;
                      const isApproved = Boolean(speakingEvaluation.score >= reqThreshold);
                      return (
                        <div className="space-y-4 pb-5 border-b border-slate-100">
                          <div className="flex flex-col sm:flex-row items-center gap-5">
                            <div
                              className={`w-24 h-24 rounded-2xl flex flex-col items-center justify-center border-2 shadow-sm flex-shrink-0 ${
                                isApproved
                                  ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                                  : speakingEvaluation.score >= 45
                                  ? "border-amber-500 bg-amber-50 text-amber-800"
                                  : "border-rose-500 bg-rose-50 text-rose-800"
                              }`}
                            >
                              <span className="text-3xl font-black leading-none">{speakingEvaluation.score}%</span>
                              <span className="text-[10px] font-bold uppercase tracking-wide mt-1 text-slate-600">
                                Obtenido
                              </span>
                            </div>

                            <div className="text-center sm:text-left flex-1 space-y-2">
                              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                                {isApproved ? (
                                  <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                                    Aprobado
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full bg-rose-100 border border-rose-300 text-rose-800">
                                    <AlertCircle className="w-3.5 h-3.5 text-rose-700" />
                                    No aprobado
                                  </span>
                                )}
                                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                                  Mínimo para aprobar: {reqThreshold}%
                                </span>
                                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                                  Intento {speakingAttempts} de 3
                                </span>
                              </div>

                              <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                                {speakingEvaluation.feedback}
                              </h3>
                            </div>
                          </div>

                          {/* Barra de progreso comparativa: porcentaje obtenido vs umbral mínimo requerido */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs font-semibold">
                              <span className="text-slate-700">
                                Tu puntuación: <strong>{speakingEvaluation.score}%</strong>
                              </span>
                              <span className="text-slate-600">
                                Requisito mínimo: <strong>{reqThreshold}%</strong>
                              </span>
                            </div>
                            <div className="relative h-3 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                  isApproved ? "bg-[#39A900]" : speakingEvaluation.score >= 45 ? "bg-amber-500" : "bg-rose-500"
                                }`}
                                style={{ width: `${Math.min(Math.max(speakingEvaluation.score, 0), 100)}%` }}
                              />
                              <div
                                className="absolute top-0 bottom-0 w-0.5 bg-slate-900/70"
                                style={{ left: `${reqThreshold}%` }}
                                title={`Umbral mínimo para aprobar: ${reqThreshold}%`}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Comparación Fonética: Detectado vs Esperado */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div
                        className={`rounded-2xl p-4 border shadow-2xs transition-colors ${
                          speakingEvaluation.is_correct && speakingEvaluation.score >= 70
                            ? "bg-emerald-50/50 border-emerald-200"
                            : speakingEvaluation.score >= 40
                            ? "bg-amber-50/60 border-amber-300/80"
                            : "bg-rose-50/60 border-rose-300/80"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                            <Mic className="w-3.5 h-3.5 text-slate-400" strokeWidth={2} />
                            Transcripción Detectada
                          </span>
                          {speakingEvaluation.is_correct && speakingEvaluation.score === 100 ? (
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                              Exacta
                            </span>
                          ) : speakingEvaluation.is_correct && speakingEvaluation.score >= 70 ? (
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                              Válida
                            </span>
                          ) : speakingEvaluation.score >= 40 ? (
                            <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                              Imprecisa
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full">
                              No coincide
                            </span>
                          )}
                        </div>
                        <p
                          className={`text-base font-semibold italic ${
                            speakingEvaluation.is_correct && speakingEvaluation.score >= 70
                              ? "text-slate-900"
                              : "text-rose-900"
                          }`}
                        >
                          "{speakingEvaluation.transcription || speakingEvaluation.spoken_text || "Audio no reconocido / silencio"}"
                        </p>
                      </div>

                      <div className="bg-emerald-500/10 rounded-2xl p-4 border border-emerald-500/25 shadow-2xs">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" strokeWidth={2} />
                            Término Técnico Objetivo
                          </span>
                          <span className="text-[10px] font-bold text-emerald-700 bg-white/80 px-2 py-0.5 rounded-full border border-emerald-200">
                            Oficial
                          </span>
                        </div>
                        <p className="text-base font-bold text-emerald-950 flex flex-wrap items-center gap-2">
                          <span>"{speakingEvaluation.target}"</span>
                          {speakingEvaluation.ipa && (
                            <span className="text-xs font-mono font-medium text-emerald-700 bg-white/90 px-2 py-0.5 rounded-md border border-emerald-300/60 shadow-2xs">
                              [{speakingEvaluation.ipa}]
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Consejos Fonéticos Destacados con Excelente Contraste */}
                    {speakingEvaluation.phonetic_tips && (
                      <div className="rounded-2xl bg-gradient-to-br from-amber-500/10 via-amber-500/5 to-white border border-amber-500/25 p-4 sm:p-5 shadow-xs flex items-start gap-3.5 text-amber-900">
                        <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 flex items-center justify-center flex-shrink-0 shadow-2xs mt-0.5">
                          <Lightbulb className="w-5 h-5" strokeWidth={2} />
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 border border-amber-500/20">
                              Guía Fonética y Acentuación
                            </span>
                          </div>
                          <p className="text-sm font-medium text-slate-800 leading-relaxed">
                            {speakingEvaluation.phonetic_tips}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Reproductor del audio grabado con Manejo Elegante de Estados y Errores */}
                    {recordedAudioUrl && (
                      <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200 shadow-2xs space-y-3">
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 w-full sm:w-auto">
                            <div className="w-8 h-8 rounded-xl bg-sena-blue/10 text-sena-blue flex items-center justify-center flex-shrink-0">
                              <Headphones className="w-4 h-4" strokeWidth={2} />
                            </div>
                            <div>
                              <span className="text-xs font-bold text-slate-800 block">Tu respuesta grabada:</span>
                              <span className="text-[11px] text-muted-foreground">Audio registrado en el ejercicio</span>
                            </div>
                          </div>
                          <div className="w-full sm:w-auto flex items-center gap-2">
                            <audio
                              controls
                              src={recordedAudioUrl}
                              className="h-9 w-full sm:w-64 rounded-lg"
                              onError={() => setRecordedAudioPlaybackError(true)}
                            />
                          </div>
                        </div>

                        {recordedAudioPlaybackError && (
                          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" strokeWidth={2} />
                              <span>No se pudo reproducir el archivo de audio grabado.</span>
                            </div>
                            <button
                              type="button"
                              onClick={handleRetrySpeaking}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold text-xs hover:bg-rose-700 transition cursor-pointer"
                            >
                              Grabar de nuevo
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Progresión según umbral mínimo de pronunciación */}
                    {speakingEvaluation.score < (speakingEvaluation.pass_threshold ?? currentQuestion.passThreshold ?? 70) && speakingAttempts < 3 ? (
                      <div className="space-y-3.5 pt-1">
                        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-900 flex items-start gap-3 shadow-xs">
                          <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" strokeWidth={2} />
                          <div className="text-xs leading-relaxed space-y-1">
                            <p className="font-bold text-amber-900 text-sm">
                              Puntaje insuficiente ({speakingEvaluation.score}% obtenido / {speakingEvaluation.pass_threshold ?? currentQuestion.passThreshold ?? 70}% requerido para aprobar)
                            </p>
                            <p className="text-amber-800/90">
                              Para aprobar este ítem necesitas al menos <strong>{speakingEvaluation.pass_threshold ?? currentQuestion.passThreshold ?? 70}%</strong>.
                              Escucha el audio del diccionario y vuelve a pronunciar la palabra con calma.
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-3">
                          <button
                            type="button"
                            onClick={handlePlayAudioPrompt}
                            disabled={isPlayingAudio}
                            className="w-full sm:w-auto px-5 py-3.5 bg-sena-blue/10 hover:bg-sena-blue/20 text-sena-blue rounded-xl text-sm font-semibold transition flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
                          >
                            <Volume2 className="w-4 h-4" strokeWidth={1.8} />
                            <span>Escuchar audio nuevamente</span>
                          </button>

                          <button
                            type="button"
                            onClick={handleRetrySpeaking}
                            className="w-full flex-1 bg-sena-blue hover:bg-sena-blue/90 text-white p-3.5 rounded-xl text-sm font-semibold transition flex items-center justify-center gap-2 shadow-md cursor-pointer"
                          >
                            <RefreshCw className="w-4 h-4" strokeWidth={1.8} />
                            <span>Reintentar grabación (Intento {speakingAttempts + 1} de 3)</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3 pt-1">
                        {speakingEvaluation.score < 70 && speakingAttempts >= 3 && (
                          <div className="p-3.5 rounded-2xl bg-slate-100 border border-slate-200 text-slate-700 text-xs font-medium flex items-center gap-2.5">
                            <AlertCircle className="w-4 h-4 text-slate-500 flex-shrink-0" strokeWidth={1.8} />
                            <span>
                              Has alcanzado el límite de 3 intentos para este término. Tu evaluación se consolida para continuar al siguiente paso.
                            </span>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={handleSpeakingNext}
                          className="w-full bg-sena-green hover:bg-sena-green-dark text-white p-4 rounded-xl text-base font-bold transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/15 cursor-pointer"
                        >
                          <span>Continuar a la siguiente pregunta</span>
                          <ArrowRight className="w-5 h-5" strokeWidth={2} />
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}
              </div>
            ) : currentQuestion.type === "sentence_order" ? (
              /* Dinámica estilo Duolingo: Formar la frase correcta tocando bloques de palabras */
              <div className="px-6 lg:px-8 pb-6 lg:pb-8 space-y-5">
                {mediaError && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-2xl bg-rose-50 border border-rose-200/90 text-rose-800 px-4 py-3 text-sm flex items-center gap-2.5 shadow-2xs"
                  >
                    <AlertCircle className="w-5 h-5 flex-shrink-0 text-rose-600" strokeWidth={2} />
                    <span className="font-medium">{mediaError}</span>
                  </motion.div>
                )}

                {/* Bandeja de frase construida */}
                <div
                  className={`min-h-[84px] p-4 rounded-2xl border-2 border-dashed flex flex-wrap gap-2 items-center transition-colors ${
                    answerState === "correct"
                      ? "border-emerald-400 bg-emerald-50/70"
                      : answerState === "incorrect"
                      ? "border-rose-400 bg-rose-50/70"
                      : "border-slate-300 bg-slate-50/80"
                  }`}
                >
                  {orderedTokenIndices.length === 0 ? (
                    <span className="text-sm text-slate-400 font-medium">
                      Toca las palabras de abajo en orden para armar la frase aquí...
                    </span>
                  ) : (
                    orderedTokenIndices.map((tokenIdx, pos) => (
                      <motion.button
                        key={`placed-${tokenIdx}-${pos}`}
                        type="button"
                        layout
                        disabled={answerState !== "idle"}
                        onClick={() => handleRemoveSentenceToken(pos)}
                        className={`px-3.5 py-2 rounded-xl text-sm sm:text-base font-bold shadow-xs transition-colors ${
                          answerState === "correct"
                            ? "bg-emerald-600 text-white"
                            : answerState === "incorrect"
                            ? "bg-rose-600 text-white"
                            : "bg-[#00324D] hover:bg-[#00466b] text-white cursor-pointer"
                        }`}
                        title={answerState === "idle" ? "Toca para devolver esta palabra" : undefined}
                      >
                        {(currentQuestion.tokens || [])[tokenIdx]}
                      </motion.button>
                    ))
                  )}
                </div>

                {/* Banco de palabras disponibles */}
                <div className="flex flex-wrap gap-2.5 justify-center py-2">
                  {(currentQuestion.tokens || []).map((token, idx) => {
                    const isUsed = orderedTokenIndices.includes(idx);
                    return (
                      <motion.button
                        key={`bank-${token}-${idx}`}
                        type="button"
                        disabled={isUsed || answerState !== "idle"}
                        onClick={() => handleAddSentenceToken(idx)}
                        whileHover={!isUsed && answerState === "idle" ? { y: -2 } : {}}
                        whileTap={!isUsed && answerState === "idle" ? { scale: 0.96 } : {}}
                        className={`px-4 py-2.5 rounded-xl text-sm sm:text-base font-semibold border-2 transition-all ${
                          isUsed
                            ? "opacity-25 bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed"
                            : "bg-white border-slate-200 border-b-4 text-slate-800 hover:border-[#39A900] hover:bg-emerald-50/60 cursor-pointer shadow-2xs"
                        }`}
                      >
                        {token}
                      </motion.button>
                    );
                  })}
                </div>

                {/* Controles: Limpiar y Comprobar */}
                {answerState === "idle" && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={handleResetSentenceOrder}
                      disabled={orderedTokenIndices.length === 0}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700 text-sm font-semibold inline-flex items-center gap-2 transition cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" strokeWidth={1.8} />
                      <span>Limpiar</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSentenceOrderSubmit}
                      disabled={orderedTokenIndices.length !== (currentQuestion.tokens || []).length}
                      className="px-6 py-3 rounded-xl bg-[#39A900] hover:bg-[#2e8600] disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm sm:text-base font-bold inline-flex items-center gap-2 shadow-md transition cursor-pointer"
                    >
                      <Check className="w-4 h-4" strokeWidth={2} />
                      <span>Comprobar frase</span>
                    </button>
                  </div>
                )}
              </div>
            ) : currentQuestion.type === "writing" ? (
              <div className="px-6 lg:px-8 pb-6 lg:pb-8">
                {mediaError && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mb-4 rounded-2xl bg-rose-50 border border-rose-200/90 text-rose-800 px-4 py-3 text-sm flex items-center gap-2.5 shadow-2xs"
                  >
                    <AlertCircle className="w-5 h-5 flex-shrink-0 text-rose-600" strokeWidth={2} />
                    <span className="font-medium">{mediaError}</span>
                  </motion.div>
                )}

                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 shadow-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 bg-emerald-100 px-2.5 py-1 rounded-md inline-flex items-center gap-1.5">
                      <PenTool className="w-3.5 h-3.5 text-emerald-700" strokeWidth={1.8} />
                      Producción Escrita Guiada ({currentQuestion.level})
                    </span>
                    <span className="text-xs font-semibold text-slate-600">
                      Palabras:{" "}
                      <strong
                        className={
                          writingAnswer.trim().split(/\s+/).filter(Boolean).length >= (currentQuestion.rubric?.minWords || 8)
                            ? "text-emerald-700"
                            : "text-amber-700"
                        }
                      >
                        {writingAnswer.trim() ? writingAnswer.trim().split(/\s+/).filter(Boolean).length : 0}
                      </strong>{" "}
                      / mín. {currentQuestion.rubric?.minWords || 8}
                    </span>
                  </div>

                  {currentQuestion.rubric?.keywords && currentQuestion.rubric.keywords.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-500">Vocabulario sugerido:</span>
                      {currentQuestion.rubric.keywords.slice(0, 6).map((kw) => (
                        <span
                          key={kw}
                          className="text-[11px] px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 font-medium"
                        >
                          {kw}
                        </span>
                      ))}
                    </div>
                  )}

                  <textarea
                    rows={3}
                    value={writingAnswer}
                    onChange={(event) => {
                      setWritingAnswer(event.target.value);
                      setMediaError(null);
                    }}
                    disabled={answerState !== "idle"}
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 text-sm sm:text-base font-medium shadow-inner resize-y"
                    placeholder="Redacta tu respuesta técnica en inglés siguiendo las indicaciones del enunciado..."
                    autoFocus
                  />

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleWritingComplete}
                      disabled={answerState !== "idle" || !writingAnswer.trim()}
                      className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-bold shadow-md transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Check className="w-4 h-4" strokeWidth={1.8} />
                      <span>Evaluar y Guardar Respuesta</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* Modalidad 2: Multiple Choice (Grammar / Reading) */
              <div className="px-6 lg:px-8 pb-6 lg:pb-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {currentQuestion.options?.map((option, index) => (
                  <motion.button
                    key={index}
                    onClick={() => handleAnswerClick(index)}
                    disabled={answerState !== "idle"}
                    className={`${getButtonStyle(index)} p-4 sm:p-5 rounded-xl text-left transition-all disabled:cursor-not-allowed`}
                    whileHover={answerState === "idle" ? { scale: 1.01, y: -1 } : {}}
                    whileTap={answerState === "idle" ? { scale: 0.99 } : {}}
                    animate={
                      selectedAnswer === index && answerState === "incorrect"
                        ? { x: [0, -6, 6, -6, 6, 0], transition: { duration: 0.35 } }
                        : selectedAnswer === index && answerState === "correct"
                        ? { scale: [1, 1.03, 1], transition: { duration: 0.3 } }
                        : {}
                    }
                  >
                    <div className="flex items-center gap-3">
                      <span className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm flex-shrink-0 ${getBadgeStyle(index)}`}>
                        {String.fromCharCode(65 + index)}
                      </span>
                      <span className="font-semibold text-base sm:text-lg leading-snug">{option}</span>
                    </div>
                  </motion.button>
                ))}
              </div>
            )}

            {/* Feedback Banner */}
            <AnimatePresence>
              {answerState !== "idle" && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className={`p-5 sm:p-6 text-white flex flex-col sm:flex-row items-center justify-between gap-4 border-t ${
                    answerState === "correct" || answerState === "submitted"
                      ? "bg-gradient-to-r from-emerald-600 via-emerald-700 to-sena-green border-emerald-500/40"
                      : "bg-gradient-to-r from-rose-600 via-rose-700 to-rose-800 border-rose-500/40"
                  }`}
                >
                  {answerState === "correct" ? (
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center flex-shrink-0 shadow-xs">
                        <CheckCircle2 className="w-6 h-6 text-white" strokeWidth={2} />
                      </div>
                      <div>
                        <span className="text-base sm:text-lg font-bold block">¡Respuesta Correcta! (+1 punto)</span>
                        <span className="text-xs text-white/85">Excelente comprensión y precisión técnica.</span>
                      </div>
                    </div>
                  ) : answerState === "submitted" ? (
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center flex-shrink-0 shadow-xs">
                        <Check className="w-6 h-6 text-white" strokeWidth={2} />
                      </div>
                      <div>
                        <span className="text-base sm:text-lg font-bold block">Respuesta evaluada y guardada</span>
                        <span className="text-xs text-white/90">
                          {lastWritingFeedback || "Procesada correctamente en el sistema de evaluación."}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-3 text-left">
                      <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center flex-shrink-0 shadow-xs mt-0.5">
                        <AlertCircle className="w-6 h-6 text-white" strokeWidth={2} />
                      </div>
                      <div>
                        <p className="font-bold text-base mb-0.5">Respuesta incorrecta</p>
                        <p className="text-white/90 text-xs sm:text-sm">
                          {currentQuestion.type === "sentence_order" ? (
                            <>
                              Frase correcta:{" "}
                              <strong className="underline underline-offset-2 bg-white/20 px-2 py-0.5 rounded-md ml-1 font-semibold">
                                {currentQuestion.correctAnswerText || "Frase correcta"}
                              </strong>
                              {currentQuestion.explanation && (
                                <span className="block mt-1 text-white/85">{currentQuestion.explanation}</span>
                              )}
                            </>
                          ) : (
                            <>
                              La opción correcta era:{" "}
                              <strong className="underline underline-offset-2 bg-white/20 px-2 py-0.5 rounded-md ml-1 font-semibold">
                                {currentQuestion.options && typeof currentQuestion.correctAnswer === "number"
                                  ? currentQuestion.options[currentQuestion.correctAnswer]
                                  : (currentQuestion.correctAnswerText || "Opción válida")}
                              </strong>
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => advanceStep()}
                    className="w-full sm:w-auto px-6 py-3 bg-white text-slate-900 rounded-xl font-bold hover:bg-slate-100 transition shadow-md flex items-center justify-center gap-2 flex-shrink-0 text-sm cursor-pointer"
                  >
                    <span>Siguiente Pregunta</span>
                    <ArrowRight className="w-4 h-4" strokeWidth={2} />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Exit Confirmation Modal */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-md px-4">
          <motion.div
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.92, opacity: 0 }}
            className="bg-white rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl text-center border border-slate-200/80"
          >
            <div className="w-14 h-14 bg-rose-500/10 text-rose-600 border border-rose-200/60 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-2xs">
              <AlertCircle className="w-7 h-7" strokeWidth={2} />
            </div>
            <h3 className="text-xl font-bold text-foreground mb-2">¿Deseas salir del examen?</h3>
            <p className="text-sm text-muted-foreground mb-6 leading-relaxed">
              {engineState.totalQuestionsAnswered === 0
                ? "Aún no has respondido preguntas. Si sales en este momento, la prueba se registrará como 'Sin Nivel / No Presentado'."
                : `Has contestado ${engineState.totalQuestionsAnswered} preguntas. Si abandonas el examen ahora, se computará tu calificación calculando las preguntas no contestadas como 0% y el intento se marcará como 'Incompleto'.`}
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleCancelExit}
                className="flex-1 py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold transition cursor-pointer"
              >
                Continuar examen
              </button>
              <button
                type="button"
                onClick={handleConfirmExit}
                className="flex-1 py-3 px-4 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-semibold transition shadow-md shadow-rose-950/20 cursor-pointer"
              >
                Finalizar y salir
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}

export default QuizPage;
