"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Bars of the waveform */
export const BARS = 36;
/** The AI service reads up to a minute of speech */
export const MAX_SECONDS = 60;
const MAX_BYTES = 10 * 1024 * 1024;
const TICK_MS = 100;
const QUIET = 0.06;

export type RecorderState = "idle" | "recording" | "paused" | "done";
export type RecorderProblem = "mic" | "type" | "size" | null;
export type VoiceAudio = { blob: Blob; name: string; url: string };

const flat = () => Array.from({ length: BARS }, () => QUIET);

/** The loudness history, squeezed into the bars (the loudest moment of each slice) */
function summary(history: number[]): number[] {
  if (history.length === 0) return flat();
  const slice = history.length / BARS;
  return Array.from({ length: BARS }, (_, i) => {
    const part = history.slice(Math.floor(i * slice), Math.max(Math.floor((i + 1) * slice), Math.floor(i * slice) + 1));
    return Math.max(QUIET, Math.min(1, Math.max(...part) * 3));
  });
}

/** The waveform and length of an uploaded file */
async function readFile(blob: Blob): Promise<{ levels: number[]; seconds: number }> {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    const data = decoded.getChannelData(0);
    const step = Math.max(1, Math.floor(data.length / (BARS * 8)));
    const history: number[] = [];
    for (let i = 0; i < data.length; i += step) {
      let sum = 0;
      const end = Math.min(data.length, i + step);
      for (let j = i; j < end; j += 1) sum += data[j] * data[j];
      history.push(Math.sqrt(sum / (end - i)));
    }
    return { levels: summary(history), seconds: Math.round(decoded.duration) };
  } finally {
    void context.close();
  }
}

/**
 * Records a voice note from the microphone (with live loudness bars, pause and a one-minute limit), or takes an
 * uploaded file, and plays it back. `onFinished` gets the audio when a recording stops or a file is chosen.
 */
export function useVoiceRecorder(onFinished: (audio: VoiceAudio) => void) {
  const [state, setState] = useState<RecorderState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [levels, setLevels] = useState<number[]>(flat);
  const [audio, setAudio] = useState<VoiceAudio | null>(null);
  const [problem, setProblem] = useState<RecorderProblem>(null);
  const [playing, setPlaying] = useState(false);

  const recorder = useRef<MediaRecorder | null>(null);
  const context = useRef<AudioContext | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const history = useRef<number[]>([]);
  const elapsed = useRef(0);
  const player = useRef<HTMLAudioElement | null>(null);
  const finished = useRef(onFinished);
  useEffect(() => {
    finished.current = onFinished;
  });

  const stopTicking = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };

  const keep = useCallback((blob: Blob, name: string) => {
    setAudio((previous) => {
      if (previous) URL.revokeObjectURL(previous.url);
      return { blob, name, url: URL.createObjectURL(blob) };
    });
  }, []);

  const stop = useCallback(() => {
    if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
  }, []);

  const start = useCallback(async () => {
    setProblem(null);
    let stream: MediaStream;
    try {
      // The browser's own clean-up before upload: less background noise and echo, a steady level, one channel
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    } catch {
      setProblem("mic");
      return;
    }
    const audioContext = new AudioContext();
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 1024;
    audioContext.createMediaStreamSource(stream).connect(analyser);
    context.current = audioContext;
    const samples = new Uint8Array(analyser.fftSize);

    const chunks: Blob[] = [];
    const next = new MediaRecorder(stream);
    next.ondataavailable = (event) => chunks.push(event.data);
    next.onstop = () => {
      stopTicking();
      stream.getTracks().forEach((track) => track.stop());
      void audioContext.close();
      const type = next.mimeType || "audio/webm";
      const blob = new Blob(chunks, { type });
      const extension = type.includes("ogg") ? "ogg" : type.includes("mp4") ? "m4a" : "webm";
      const name = `recording.${extension}`;
      keep(blob, name);
      setLevels(summary(history.current));
      setState("done");
      finished.current({ blob, name, url: "" });
    };
    history.current = [];
    elapsed.current = 0;
    setSeconds(0);
    next.start();
    recorder.current = next;
    setState("recording");
    timer.current = setInterval(() => {
      if (next.state !== "recording") return;
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) sum += ((sample - 128) / 128) ** 2;
      history.current.push(Math.sqrt(sum / samples.length));
      setLevels(summary(history.current.slice(-BARS * 2)));
      elapsed.current += TICK_MS;
      setSeconds(Math.floor(elapsed.current / 1000));
      if (elapsed.current >= MAX_SECONDS * 1000) next.stop();
    }, TICK_MS);
  }, [keep]);

  const pause = useCallback(() => {
    if (recorder.current?.state === "recording") {
      recorder.current.pause();
      setState("paused");
    }
  }, []);

  const resume = useCallback(() => {
    if (recorder.current?.state === "paused") {
      recorder.current.resume();
      setState("recording");
    }
  }, []);

  const pick = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      setProblem(null);
      if (!file.type.startsWith("audio/") && !/\.(wav|mp3|m4a|ogg|webm)$/i.test(file.name)) return setProblem("type");
      if (file.size > MAX_BYTES) return setProblem("size");
      keep(file, file.name);
      setState("done");
      const read = await readFile(file).catch(() => null);
      if (read) {
        setLevels(read.levels);
        setSeconds(read.seconds);
      }
      finished.current({ blob: file, name: file.name, url: "" });
    },
    [keep],
  );

  const togglePlay = useCallback(() => {
    if (!audio) return;
    if (player.current && !player.current.paused) {
      player.current.pause();
      setPlaying(false);
      return;
    }
    const element = player.current && player.current.src === audio.url ? player.current : new Audio(audio.url);
    element.onended = () => setPlaying(false);
    player.current = element;
    element.currentTime = 0;
    void element.play().then(() => setPlaying(true), () => setPlaying(false));
  }, [audio]);

  const reset = useCallback(() => {
    stopTicking();
    if (recorder.current && recorder.current.state !== "inactive") {
      recorder.current.onstop = null;
      recorder.current.stop();
      recorder.current.stream.getTracks().forEach((track) => track.stop());
    }
    recorder.current = null;
    player.current?.pause();
    player.current = null;
    setPlaying(false);
    setAudio((previous) => {
      if (previous) URL.revokeObjectURL(previous.url);
      return null;
    });
    history.current = [];
    elapsed.current = 0;
    setSeconds(0);
    setLevels(flat());
    setProblem(null);
    setState("idle");
  }, []);

  useEffect(
    () => () => {
      stopTicking();
      recorder.current?.stream.getTracks().forEach((track) => track.stop());
      player.current?.pause();
      void context.current?.close().catch(() => undefined);
    },
    [],
  );

  return { state, seconds, levels, audio, problem, playing, start, stop, pause, resume, pick, togglePlay, reset };
}
