"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type SpeechResult = {
  isFinal: boolean;
  0: { transcript: string };
};

type SpeechResultEvent = Event & {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechResult;
  };
};

type SpeechRecognitionInstance = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

type WindowWithSpeech = Window &
  typeof globalThis & {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };

type UseSpeechOptions = {
  onFinalTranscript: (text: string) => void;
  onSpeakEnd?: () => void;
  onListenEnd?: () => void;
};

function getSpeechRecognition() {
  if (typeof window === "undefined") return null;
  const speechWindow = window as WindowWithSpeech;
  return speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition || null;
}

/**
 * Browser-only speech output (TTS) + speech-to-text (Web Speech API).
 * No audio is uploaded or stored; works on HTTPS/localhost, Chrome/Edge recommended.
 */
export function useSpeech({ onFinalTranscript, onSpeakEnd, onListenEnd }: UseSpeechOptions) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [speechSupported, setSpeechSupported] = useState(true);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const onFinalRef = useRef(onFinalTranscript);
  const onSpeakEndRef = useRef(onSpeakEnd);
  const onListenEndRef = useRef(onListenEnd);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) {
        voicesRef.current = list;
      }
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  useEffect(() => {
    onSpeakEndRef.current = onSpeakEnd;
  }, [onSpeakEnd]);

  useEffect(() => {
    onListenEndRef.current = onListenEnd;
  }, [onListenEnd]);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stopSpeaking = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  }, []);

  const speakWithBrowser = useCallback((cleanText: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = "en-US";
    utterance.rate = 0.98;
    utterance.pitch = 1.08;

    const voices =
      voicesRef.current.length > 0
        ? voicesRef.current
        : window.speechSynthesis.getVoices();
    const femaleVoice = voices.find((v) =>
      /neerja|zira|heera|kalpana|swara|samantha|victoria|karen|veena|tessa|aria|jenny|female|woman|google uk english female|google à¤¹à¤¿à¤¨à¥à¤¦à¥€/i.test(
        v.name
      )
    );
    if (femaleVoice) {
      utterance.voice = femaleVoice;
    } else {
      utterance.pitch = 1.25;
    }
    utterance.onstart = () => {
      setIsSpeaking(true);
      setSpeechError(null);
    };
    utterance.onend = () => {
      setIsSpeaking(false);
      onSpeakEndRef.current?.();
    };
    utterance.onerror = () => {
      setIsSpeaking(false);
      onSpeakEndRef.current?.();
    };
    window.speechSynthesis.speak(utterance);
  }, []);

  const speak = useCallback(
    (text: string) => {
      if (typeof window === "undefined") return;
      const cleanText = text.replace(/\s+/g, " ").trim();
      if (!cleanText) return;
      stopSpeaking();
      setSpeechError(null);
      speakWithBrowser(cleanText);
    },
    [speakWithBrowser, stopSpeaking]
  );

  const stopListening = useCallback(() => {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    setIsListening(false);
    setInterimTranscript("");
    try {
      recognition?.stop();
    } catch {
      // Recognition may already be stopped.
    }
  }, []);

  const startListening = useCallback(() => {
    const Recognition = getSpeechRecognition();
    if (!Recognition) {
      setSpeechSupported(false);
      setSpeechError("Voice input is not supported in this browser. You can type your answer.");
      return;
    }

    // Never allow a second recognition instance to run at the same time.
    if (recognitionRef.current) return;

    const recognition = new Recognition();
    recognition.lang = "en-IN";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognitionRef.current = recognition;

    setSpeechError(null);
    setInterimTranscript("");

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
      }
      setIsListening(false);
      setInterimTranscript("");
      onListenEndRef.current?.();
    };

    recognition.onresult = (event) => {
      let finalText = "";
      let liveText = "";

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const transcript = event.results[i]?.[0]?.transcript || "";
        if (event.results[i]?.isFinal) {
          finalText += `${transcript} `;
        } else {
          liveText += `${transcript} `;
        }
      }

      setInterimTranscript(liveText.trim());
      const cleanFinal = finalText.replace(/\s+/g, " ").trim();
      if (cleanFinal) {
        onFinalRef.current(cleanFinal);
      }
    };

    recognition.onerror = (event) => {
      const code = event.error || "";
      if (code === "not-allowed" || code === "service-not-allowed") {
        setSpeechError("Microphone permission was blocked. Allow mic access, then tap Speak.");
      } else if (code !== "no-speech" && code !== "aborted") {
        setSpeechError("Could not hear clearly. Tap Speak to try again.");
      }
      // no-speech/aborted: no scary error; onend/finish will allow live loop to restart
      finish();
    };

    recognition.onend = () => {
      finish();
    };

    setIsListening(true);
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setIsListening(false);
      setSpeechError("Could not start microphone. Please try again.");
    }
  }, []);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop?.();
      recognitionRef.current = null;
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  return {
    isSpeaking,
    isListening,
    interimTranscript,
    speechError,
    speechSupported,
    speak,
    stopSpeaking,
    startListening,
    stopListening,
  };
}

