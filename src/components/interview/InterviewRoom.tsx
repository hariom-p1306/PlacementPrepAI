"use client";

import type { RefObject } from "react";
import { FeedbackPanel, type FeedbackItem } from "@/components/interview/FeedbackPanel";

export type GroundedInfo = {
  basis?: string;
  focus?: string;
  chunksUsed?: number;
  source?: string;
  targetRole?: string;
};

type RoomProps = {
  interviewType: string;
  topic: string;
  difficulty: string;
  currentIndex: number;
  total: number;
  timeLeft: number;
  question: string;
  questionLoading: boolean;
  questionError: string | null;
  onRetryQuestion: () => void;
  onExit: () => void;

  aiState: "speaking" | "listening" | "thinking" | "idle" | "feedback";
  autoSpeak: boolean;
  onToggleAutoSpeak: () => void;
  onSpeakQuestion: () => void;
  onStopSpeaking: () => void;

  isListening: boolean;
  interimTranscript: string;
  speechError: string | null;
  onStartListening: () => void;
  onStopListening: () => void;
  micOn: boolean;
  onToggleMic: () => void;

  videoRef: RefObject<HTMLVideoElement | null>;
  cameraOn: boolean;
  cameraError: string | null;
  onToggleCamera: () => void;

  input: string;
  onInputChange: (value: string) => void;
  evalError: string | null;
  loading: boolean;
  showFeedback: boolean;
  feedback?: FeedbackItem;
  groundedInfo: GroundedInfo | null;
  onSubmit: () => void;
  onSkip: () => void;
  onNext: () => void;
};

function formatTime(seconds: number) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function MicIcon({ muted = false }: { muted?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v4M8 23h8" />
      {muted && <path d="M2 2l20 20" />}
    </svg>
  );
}

function CameraIcon({ off = false }: { off?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
      {off && <path d="M2 2l20 20" />}
    </svg>
  );
}

function AiAvatar({ speaking }: { speaking: boolean }) {
  return (
    <div className="relative h-28 w-28">
      <style>{`
        @keyframes ananya-blink {
          0%, 92%, 100% { transform: scaleY(1); }
          96% { transform: scaleY(0.08); }
        }
        @keyframes ananya-talk {
          0%, 100% { ry: 1.5; }
          50% { ry: 5.5; }
        }
        .ananya-eye {
          transform-box: fill-box;
          transform-origin: center;
          animation: ananya-blink 3.6s infinite;
        }
        .ananya-mouth-talk {
          animation: ananya-talk 0.28s ease-in-out infinite;
        }
      `}</style>
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-lg" aria-hidden="true">
        <defs>
          <linearGradient id="ananyaBg" x1="0" y1="0" x2="120" y2="120" gradientUnits="userSpaceOnUse">
            <stop stopColor="#1e3a8a" />
            <stop offset="1" stopColor="#312e81" />
          </linearGradient>
        </defs>
        <circle cx="60" cy="60" r="56" fill="url(#ananyaBg)" stroke="#60a5fa" strokeWidth="2.5" />
        <path d="M28 56c0-22 14-34 32-34s32 12 32 34v32c-8 6-20 8-32 8s-24-2-32-8V56z" fill="#1e1b4b" />
        <path d="M26 106c4-18 16-26 34-26s30 8 34 26" fill="#0f172a" stroke="#475569" strokeWidth="1.5" />
        <path d="M49 80l11 16 11-16" fill="#1e293b" />
        <rect x="52" y="68" width="16" height="16" rx="6" fill="#f3c6a5" />
        <ellipse cx="60" cy="54" rx="22" ry="25" fill="#f5cba7" />
        <path d="M36 48c2-14 14-22 24-22 12 0 22 8 24 22-6-8-14-12-24-12-10 0-18 4-24 12z" fill="#1e1b4b" />
        <rect x="42" y="47" width="14" height="10" rx="3" fill="none" stroke="#94a3b8" strokeWidth="1.6" />
        <rect x="64" y="47" width="14" height="10" rx="3" fill="none" stroke="#94a3b8" strokeWidth="1.6" />
        <line x1="56" y1="52" x2="64" y2="52" stroke="#94a3b8" strokeWidth="1.6" />
        <ellipse cx="49" cy="52" rx="2.3" ry="2.6" fill="#1e293b" className="ananya-eye" />
        <ellipse cx="71" cy="52" rx="2.3" ry="2.6" fill="#1e293b" className="ananya-eye" />
        {speaking ? (
          <ellipse cx="60" cy="66" rx="5.5" ry="3" fill="#9f1239" className="ananya-mouth-talk" />
        ) : (
          <path d="M54 66c3.5 3 8.5 3 12 0" fill="none" stroke="#9f1239" strokeWidth="2" strokeLinecap="round" />
        )}
      </svg>
    </div>
  );
}

function Equalizer() {
  return (
    <div className="flex h-5 items-end gap-1" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((bar) => (
        <span key={bar} className={`eq-bar w-1 rounded-full bg-blue-400 ${bar % 2 === 0 ? "h-5" : "h-3.5"}`} />
      ))}
    </div>
  );
}

const stateLabels: Record<RoomProps["aiState"], string> = {
  speaking: "Ananya is asking...",
  listening: "Your turn to speak",
  thinking: "Ananya is reviewing...",
  idle: "Ready",
  feedback: "Feedback ready",
};

export function InterviewRoom(props: RoomProps) {
  const {
    interviewType, topic, difficulty, currentIndex, total, timeLeft,
    question, questionLoading, questionError, onRetryQuestion, onExit,
    aiState, autoSpeak, onToggleAutoSpeak, onSpeakQuestion, onStopSpeaking,
    isListening, interimTranscript, speechError, onStartListening, onStopListening,
    micOn, onToggleMic, videoRef, cameraOn, cameraError, onToggleCamera,
    input, onInputChange, evalError, loading, showFeedback, feedback,
    groundedInfo, onSubmit, onSkip, onNext,
  } = props;

  const timerTone =
    timeLeft <= 30
      ? "border-red-500/40 bg-red-500/10 text-red-300"
      : timeLeft <= 60
        ? "border-yellow-500/40 bg-yellow-500/10 text-yellow-300"
        : "border-gray-700 bg-gray-900 text-gray-200";

  const statusTone =
    aiState === "speaking"
      ? "border-blue-500/40 bg-blue-500/15 text-blue-200"
      : aiState === "listening"
        ? "border-green-500/40 bg-green-500/15 text-green-200"
        : aiState === "thinking"
          ? "border-purple-500/40 bg-purple-500/15 text-purple-200"
          : "border-gray-700 bg-gray-950/70 text-gray-300";

  const groundedCount = groundedInfo?.chunksUsed ?? 0;

  return (
    <main className="min-h-screen bg-gray-950 text-gray-100">
      <header className="sticky top-[61px] z-30 border-b border-gray-800/80 bg-gray-950/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 md:px-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-green-400 shadow-[0_0_10px_rgba(74,222,128,0.8)]" />
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-blue-400">Live interview room</p>
                <h1 className="text-base font-semibold text-white sm:text-lg">
                  {interviewType} Interview
                </h1>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-blue-300">{topic}</span>
              <span className="rounded-full border border-green-500/30 bg-green-500/10 px-2.5 py-1 text-green-300">{difficulty}</span>
              {groundedCount > 0 && (
                <span className="rounded-full border border-purple-500/30 bg-purple-500/10 px-2.5 py-1 text-purple-300">
                  Resume grounded · {groundedCount} chunks
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2" aria-label={`Question ${currentIndex + 1} of ${total}`}>
              {Array.from({ length: total }).map((_, index) => (
                <span
                  key={index}
                  className={`h-2 rounded-full transition-all ${
                    index < currentIndex ? "w-6 bg-green-500/80" : index === currentIndex ? "w-8 bg-blue-500" : "w-6 bg-gray-800"
                  }`}
                />
              ))}
              <span className="ml-1 text-xs font-medium text-gray-400">Q{Math.min(currentIndex + 1, total)}/{total}</span>
            </div>

            <span className={`rounded-full border px-3 py-1.5 text-sm font-semibold tabular-nums ${timerTone}`}>
              {formatTime(timeLeft)}
            </span>

            <button
              type="button"
              onClick={onToggleAutoSpeak}
              className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                autoSpeak
                  ? "border-blue-500/40 bg-blue-500/15 text-blue-200"
                  : "border-gray-700 bg-gray-900 text-gray-400"
              }`}
              title="Automatically read each question aloud"
            >
              Auto-speak: {autoSpeak ? "On" : "Off"}
            </button>

            <button
              type="button"
              onClick={onExit}
              className="rounded-xl border border-gray-700 bg-gray-900 px-3 py-1.5 text-xs font-medium text-gray-300 transition hover:border-red-500/50 hover:text-red-300 cursor-pointer"
            >
              Leave
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 md:px-8 md:py-6">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
          <section className="relative flex min-h-[340px] flex-col overflow-hidden rounded-2xl border border-blue-500/25 bg-[radial-gradient(ellipse_at_top,rgba(59,130,246,0.16),transparent_55%),linear-gradient(160deg,#0f172a,#111827)] p-5 shadow-xl shadow-black/30 lg:col-span-3 lg:min-h-[420px]">
            <div className="hero-grid pointer-events-none absolute inset-0 opacity-50" />
            <div className="relative flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-gray-700 bg-gray-950/80 px-3 py-1.5 text-xs font-medium text-gray-200">
                <span className={`h-2 w-2 rounded-full ${aiState === "speaking" ? "bg-blue-400 animate-pulse" : "bg-gray-500"}`} />
                Ananya Sharma · Interviewer
              </span>
              <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${statusTone}`}>
                {aiState === "speaking" && <Equalizer />}
                {stateLabels[aiState]}
              </span>
            </div>

            <div className="relative flex flex-1 flex-col items-center justify-center py-6">
              <div
                className={`relative transition-transform duration-500 ${
                  aiState === "speaking" ? "scale-105" : "scale-100"
                }`}
              >
                {aiState === "speaking" && (
                  <>
                    <span className="absolute -inset-4 animate-ping rounded-full border border-blue-400/30" />
                    <span className="absolute -inset-8 rounded-full border border-purple-400/20" />
                  </>
                )}
                <AiAvatar speaking={aiState === "speaking"} />
              </div>
              <p className="mt-4 text-sm font-medium text-gray-200">Ananya Sharma · Senior Engineer</p>
              <p className="mt-1 text-xs text-gray-400">
                {currentIndex === 0
                  ? `Hi! I'm Ananya, and I'll be taking your ${interviewType} interview today.`
                  : groundedInfo?.basis
                    ? `Focus: ${groundedInfo.basis}`
                    : "Asking role-relevant questions"}
              </p>
            </div>

            <div className="relative rounded-xl border border-gray-700/80 bg-gray-950/85 p-4 backdrop-blur-sm">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-300">
                  Question {currentIndex + 1} of {total}
                </p>
                {question && !questionLoading && (
                  <button
                    type="button"
                    onClick={aiState === "speaking" ? onStopSpeaking : onSpeakQuestion}
                    className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-[11px] font-medium text-blue-200 transition hover:bg-blue-500/20 cursor-pointer"
                  >
                    {aiState === "speaking" ? "Stop audio" : "Replay question"}
                  </button>
                )}
              </div>

              {questionLoading ? (
                <div className="animate-pulse space-y-2">
                  <div className="h-4 w-11/12 rounded bg-gray-800" />
                  <div className="h-4 w-8/12 rounded bg-gray-800" />
                </div>
              ) : questionError ? (
                <div>
                  <p className="text-sm text-red-300">{questionError}</p>
                  <button
                    type="button"
                    onClick={onRetryQuestion}
                    className="mt-3 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-500 cursor-pointer"
                  >
                    Try again
                  </button>
                </div>
              ) : (
                <p className="whitespace-pre-wrap text-sm leading-6 text-gray-100 sm:text-base">
                  {question || "No question available."}
                </p>
              )}
            </div>
          </section>

          <section className="relative flex min-h-[280px] flex-col overflow-hidden rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/20 lg:col-span-2 lg:min-h-[420px]">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-gray-700 bg-gray-950/80 px-3 py-1.5 text-xs font-medium text-gray-200">
                <span className={`h-2 w-2 rounded-full ${isListening ? "bg-green-400 animate-pulse" : "bg-gray-500"}`} />
                You
              </span>
              <span className="text-[11px] text-gray-500">{micOn ? "Mic on" : "Mic off"}</span>
            </div>

            <div className="relative mt-4 flex flex-1 items-center justify-center overflow-hidden rounded-xl border border-gray-800 bg-gray-950/70">
              {cameraOn ? (
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="h-full w-full scale-x-[-1] object-cover"
                />
              ) : (
                <div className="flex flex-col items-center text-center">
                  <div className={`flex h-24 w-24 items-center justify-center rounded-full border-2 text-2xl font-bold transition ${
                    isListening
                      ? "border-green-400/70 bg-green-500/15 text-green-200 shadow-[0_0_30px_rgba(74,222,128,0.25)]"
                      : "border-gray-700 bg-gray-900 text-gray-400"
                  }`}>
                    YOU
                  </div>
                  <p className="mt-4 text-xs text-gray-500">
                    {cameraError || "Camera is off — turn it on for a Meet-style view"}
                  </p>
                </div>
              )}

              {isListening && (
                <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-green-500/40 bg-gray-950/85 px-3 py-1 text-xs font-medium text-green-300">
                  <Equalizer />
                  Listening...
                </span>
              )}
            </div>

            {interimTranscript && (
              <div className="mt-3 rounded-xl border border-blue-500/25 bg-blue-500/5 px-3.5 py-2.5 text-xs leading-5 text-blue-200">
                <span className="font-medium text-blue-400">You are saying: </span>
                {interimTranscript}
              </div>
            )}
          </section>
        </div>

        <section className="mt-4 rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/20 sm:p-6">
          {loading ? (
            <div className="flex min-h-[220px] flex-col items-center justify-center text-center">
              <span className="h-8 w-8 animate-spin rounded-full border-2 border-blue-400/30 border-t-blue-400" />
              <p className="mt-4 text-sm font-medium text-gray-200">AI is reviewing your answer...</p>
              <p className="mt-1 text-xs text-gray-500">Scoring strengths, gaps and an ideal answer.</p>
            </div>
          ) : showFeedback && feedback ? (
            <FeedbackPanel
              feedback={feedback}
              submittedAnswer={input}
              isLast={currentIndex + 1 >= total}
              onNext={onNext}
            />
          ) : (
            <>
              <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-purple-400">Your answer</p>
                  <h2 className="mt-1 text-lg font-semibold text-white">Speak naturally, or type</h2>
                </div>
                <span className="w-fit rounded-full border border-gray-700 bg-gray-950/70 px-2.5 py-1 text-[11px] text-gray-400">
                  {speechError ? "Voice unavailable - type below" : "Voice recommended"}
                </span>
              </div>

              {(speechError || evalError) && (
                <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                  {evalError || speechError}
                </div>
              )}

              <textarea
                value={input}
                onChange={(e) => onInputChange(e.target.value)}
                disabled={questionLoading || Boolean(questionError)}
                placeholder="Your spoken answer will appear here, or type your answer..."
                className="min-h-[120px] w-full rounded-xl border border-gray-700 bg-gray-950/70 p-4 text-sm leading-7 text-gray-100 placeholder:text-gray-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-50 sm:text-base"
              />
              <div className="mt-2 flex justify-between text-xs text-gray-500">
                <span>Edit your transcript before submitting if needed.</span>
                <span>{input.length} chars</span>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-gray-800 pt-5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onToggleMic}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition cursor-pointer ${
                      micOn
                        ? "border-gray-700 bg-gray-950 text-gray-200 hover:bg-gray-800"
                        : "border-red-500/40 bg-red-500/10 text-red-300"
                    }`}
                  >
                    <MicIcon muted={!micOn} />
                    {micOn ? "Mic on" : "Mic muted"}
                  </button>

                  <button
                    type="button"
                    onClick={onToggleCamera}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition cursor-pointer ${
                      cameraOn
                        ? "border-gray-700 bg-gray-950 text-gray-200 hover:bg-gray-800"
                        : "border-gray-700 bg-gray-900 text-gray-300 hover:bg-gray-800"
                    }`}
                  >
                    <CameraIcon off={!cameraOn} />
                    {cameraOn ? "Camera on" : "Camera off"}
                  </button>

                  <button
                    type="button"
                    onClick={isListening ? onStopListening : onStartListening}
                    disabled={!micOn || questionLoading || Boolean(questionError)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${
                      isListening
                        ? "border-red-500/40 bg-red-500/15 text-red-200"
                        : "border-green-500/40 bg-green-500/15 text-green-200 hover:bg-green-500/25"
                    }`}
                  >
                    <MicIcon />
                    {isListening ? "Stop listening" : "Speak answer"}
                  </button>

                  <button
                    type="button"
                    onClick={() => onInputChange("")}
                    disabled={!input.trim()}
                    className="rounded-xl border border-gray-700 bg-gray-900 px-3.5 py-2.5 text-xs font-medium text-gray-300 transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onSkip}
                    disabled={questionLoading || Boolean(questionError)}
                    className="rounded-xl border border-gray-700 bg-gray-900 px-4 py-2.5 text-xs font-semibold text-gray-300 transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    Skip question
                  </button>
                  <button
                    type="button"
                    onClick={onSubmit}
                    disabled={!input.trim() || questionLoading || Boolean(questionError)}
                    className="rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-blue-950/40 transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    Submit answer
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
