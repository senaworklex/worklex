/**
 * Reproductor exclusivo de audios reales almacenados en MinIO para WorkLex SENA.
 * No utiliza síntesis de voz robótica (Web Speech TTS) ni servicios externos de TTS.
 */

import { hasRealMinioAudio, resolveMediaUrl } from "../services/api";

export interface PlayMinioAudioOptions {
  onStart?: () => void;
  onEnd?: () => void;
  onUnavailable?: (reason: string) => void;
  onError?: (err: unknown) => void;
}

export async function playMinioAudioOnly(
  rawAudioKeyOrUrl: string | undefined,
  options?: PlayMinioAudioOptions
): Promise<HTMLAudioElement | null> {
  const resolved = rawAudioKeyOrUrl
    ? resolveMediaUrl(rawAudioKeyOrUrl, "dictionary-audios")
    : "";

  if (!resolved) {
    options?.onUnavailable?.("Este término aún no tiene audio cargado en el diccionario.");
    return null;
  }

  const available = await hasRealMinioAudio(resolved);
  if (!available) {
    options?.onUnavailable?.("Este término aún no tiene audio cargado en el diccionario.");
    return null;
  }

  try {
    const audio = new Audio(resolved);
    audio.loop = false;
    audio.onended = () => options?.onEnd?.();
    audio.onerror = (err) => {
      options?.onError?.(err);
      options?.onUnavailable?.("No se pudo reproducir el audio desde el servidor.");
    };
    options?.onStart?.();
    await audio.play();
    return audio;
  } catch (err) {
    options?.onError?.(err);
    options?.onUnavailable?.("No se pudo reproducir el audio desde el servidor.");
    return null;
  }
}
