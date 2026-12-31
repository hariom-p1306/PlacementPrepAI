"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useInterviewStore } from "@/features/interview/interview.store";
import { useTimer } from "@/hooks/useTimer";
import { questions } from "@/data/questions";
import { InterviewRoom, type GroundedInfo } from "@/components/interview/InterviewRoom";
import { FeedbackPanel, type FeedbackItem } from "@/components/interview/FeedbackPanel";
import { useSpeech } from "@/hooks/useSpeech";
import { useWebcam } from "@/hooks/useWebcam";

type InterviewConfig = {
  interviewType: string;
  topic: string;
  difficulty: string;
  questionCount?: number;
  useResume?: boolean;
};

type LiveQuestion = { question: string; focus?: string; basis?: string };

const defaultConfig: InterviewConfig = {
  interviewType: "DSA",
  topic: "Array",
  difficulty: "Easy",
  questionCount: 3,
  useResume: true,
};

const answerGuides: Record<string, string[]> = {
  HR: [
    "Start with the situation or context.",
    "Explain your action or contribution clearly.",
    "Mention the result or learning.",
    "Keep your answer short, honest, and confident.",
  ],
  DBMS: [
    "Start with a clear definition.",
    "Explain the key difference or concept.",
    "Give a simple real-world or SQL example.",
    "Mention where or why it is used.",
  ],
  OOPS: [
    "Define the concept in simple words.",
    "Explain with a real-world example.",
    "Mention how it helps in software development.",
    "Keep the answer practical and interview-friendly.",
  ],
  GENERAL: [
    "Answer directly and clearly.",
    "Use simple examples where possible.",
    "Avoid unnecessary long explanation.",
    "End with a clear conclusion.",
  ],
};

export default function SessionPage() {
  const router = useRouter();
  const { timeLeft, resetTimer } = useTimer(300);

  const {
    interviewType,
    currentIndex,
    nextQuestion,
    addFeedback,
    feedbacks,
    _hasHydrated,
  } = useInterviewStore();

  const currentFeedback = feedbacks[currentIndex] as FeedbackItem | undefined;

  const [config, setConfig] = useState<InterviewConfig>(defaultConfig);
  const [isConfigReady, setIsConfigReady] = useState(false);
  const [question, setQuestion] = useState("");
  const [input, setInput] = useState("");

  const [questionLoading, setQuestionLoading] = useState(true);
  const [questionError, setQuestionError] = useState<string | null>(null);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sessionId, setSessionId] = useState("");

  const isFetchingQuestionRef = useRef(false);
  const lastFetchKeyRef = useRef("");

  const [showFeedback, setShowFeedback] = useState(false);

  const [runLoading, setRunLoading] = useState(false);
  const [runOutput, setRunOutput] = useState("");

  const [leftWidth, setLeftWidth] = useState(50);
  const [editorHeight, setEditorHeight] = useState(320);
  const [isDragging, setIsDragging] = useState(false);

  // Live room (HR/DBMS/OOPS)
  const [liveQueue, setLiveQueue] = useState<LiveQuestion[]>([]);
  const [groundedInfo, setGroundedInfo] = useState<GroundedInfo | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const autoListenRef = useRef<() => void>(() => {});

  const activeInterviewType =
    config.interviewType || interviewType || defaultConfig.interviewType;
  const activeTopic = config.topic || defaultConfig.topic;
  const activeDifficulty = config.difficulty || defaultConfig.difficulty;
  const isDSA = activeInterviewType === "DSA";
  const isLiveRoom = ["HR", "OOPS", "DBMS"].includes(activeInterviewType.toUpperCase());
  const effectiveDifficulty = isLiveRoom
    ? currentIndex === 0
      ? "Easy"
      : currentIndex === 1
        ? "Medium"
        : "Hard"
    : activeDifficulty;

  const desiredCount =
    config.questionCount && [3, 5, 8].includes(config.questionCount)
      ? config.questionCount
      : 3;
  const total = isLiveRoom ? Math.max(liveQueue.length || desiredCount, 1) : questions.length;

  const {
    isSpeaking: aiSpeaking,
    isListening: speechListening,
    interimTranscript,
    speechError,
    speak,
    stopSpeaking,
    startListening: startSpeechListening,
    stopListening: stopSpeechListening,
  } = useSpeech({
    onFinalTranscript: (text) => {
      setInput((prev) => (prev ? `${prev} ${text}` : text));
    },
    onSpeakEnd: () => {
      autoListenRef.current();
    },
  });

  useEffect(() => {
    autoListenRef.current = () => {
      if (isLiveRoom && micOn && !showFeedback && !loading) {
        startSpeechListening();
      }
    };
  }, [isLiveRoom, micOn, showFeedback, loading, startSpeechListening]);

  const { videoRef, cameraOn, cameraError, toggleCamera } = useWebcam();

  useEffect(() => {
    if (isLiveRoom && autoSpeak && question && !questionLoading && !showFeedback) {
      const intro =
        currentIndex === 0
          ? `Hi! I'm Ananya, and I'll be taking your ${activeInterviewType} interview today. `
          : "";
      speak(`${intro}${question}`);
    }
  }, [isLiveRoom, autoSpeak, question, questionLoading, showFeedback, currentIndex, activeInterviewType, speak]);

  const runnerParts = question.split("Runner Code:");
  const questionWithoutRunner = runnerParts[0]?.trim() || "";
  const runnerCode = runnerParts[1]?.trim() || "";

  const questionParts = questionWithoutRunner.split("Function Signature:");
  const questionText = questionParts[0]?.trim() || "";
  const functionSignature = questionParts[1]?.trim() || "";

  const starterCode = functionSignature
    ? functionSignature.replace(/^Java:\s*/i, "").trim()
    : "";

  const getAnswerGuide = () => answerGuides[activeInterviewType] || answerGuides.GENERAL;

  const getAnswerPlaceholder = () => {
    if (activeInterviewType === "HR") {
      return `Write your answer here...\n\nExample structure:\nIn my previous project, I worked on...\nMy responsibility was...\nI contributed by...\nThe result was...`;
    }
    if (activeInterviewType === "DBMS") {
      return `Write your DBMS answer here...\n\nExample structure:\nDefinition:\nKey difference:\nExample:\nUse case:`;
    }
    if (activeInterviewType === "OOPS") {
      return `Write your OOPS answer here...\n\nExample structure:\nConcept:\nReal-world example:\nHow it is used in programming:`;
    }
    return "Write your answer here...";
  };

  const fetchGeneratedQuestion = async (forceNew = false, sessionOverride?: string) => {
    const fetchKey = `${activeInterviewType}-${activeTopic}-${activeDifficulty}-${currentIndex}`;
    if (!forceNew && lastFetchKeyRef.current === fetchKey) return;
    if (isFetchingQuestionRef.current) return;

    try {
      isFetchingQuestionRef.current = true;
      lastFetchKeyRef.current = fetchKey;
      setQuestionLoading(true);
      setQuestionError(null);
      setEvalError(null);
      setQuestion("");
      setRunOutput("");
      setShowFeedback(false);
      resetTimer();

      const res = await fetch("/api/interview/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interviewType: activeInterviewType,
          topic: activeTopic,
          difficulty: effectiveDifficulty,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setQuestionError(data.error || "Failed to generate question. Please try again.");
        return;
      }

      const sid = sessionOverride || data.sessionId || "";
      setSessionId(sid);
      const generatedQuestion = data.question || "";
      setQuestion(generatedQuestion);

      if (activeInterviewType === "DSA") {
        const generatedRunnerParts = generatedQuestion.split("Runner Code:");
        const generatedQuestionWithoutRunner = generatedRunnerParts[0] || "";
        const generatedQuestionParts = generatedQuestionWithoutRunner.split("Function Signature:");
        const generatedSignature = generatedQuestionParts[1]?.trim() || "";
        const generatedStarter = generatedSignature
          ? generatedSignature.replace(/^Java:\s*/i, "").trim()
          : "";
        setInput(generatedStarter);
      } else {
        setInput("");
      }
    } catch (error) {
      console.error("Error fetching question:", error);
      setQuestionError("Something went wrong while generating the question.");
    } finally {
      setQuestionLoading(false);
      isFetchingQuestionRef.current = false;
    }
  };

  const bootstrapLiveRoom = async (forceNew = false) => {
    const fetchKey = `live-${activeInterviewType}-${activeTopic}-${activeDifficulty}-${desiredCount}-${config.useResume !== false}`;
    if (!forceNew && lastFetchKeyRef.current === fetchKey) return;
    if (isFetchingQuestionRef.current) return;
    try {
      isFetchingQuestionRef.current = true;
      lastFetchKeyRef.current = fetchKey;
      setQuestionLoading(true);
      setQuestionError(null);
      setEvalError(null);
      setShowFeedback(false);
      resetTimer();

      const res = await fetch("/api/interview/live-room", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interviewType: activeInterviewType,
          topic: activeTopic,
          difficulty: activeDifficulty,
          count: desiredCount,
          useResume: config.useResume !== false,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setQuestionError(data.error || "Failed to start the live interview room.");
        return;
      }

      setSessionId(data.sessionId || "");
      const qs: LiveQuestion[] = Array.isArray(data.questions) ? data.questions : [];
      setLiveQueue(qs);
      const gi = data.groundedIn;
      setGroundedInfo(
        gi && typeof gi === "object"
          ? {
              chunksUsed: Number(gi.chunksUsed || 0),
              source: typeof data.source === "string" ? data.source : undefined,
              targetRole: typeof gi.targetRole === "string" ? gi.targetRole : undefined,
              basis: qs[0]?.basis,
              focus: qs[0]?.focus,
            }
          : null
      );

      if (qs.length > 0) {
        setQuestion(qs[0].question);
        setInput("");
      } else {
        // No resume-grounded questions: fall back to normal generation in the same session.
        isFetchingQuestionRef.current = false;
        await fetchGeneratedQuestion(true, data.sessionId || "");
        return;
      }
    } catch (error) {
      console.error("LIVE ROOM LOAD ERROR:", error);
      setQuestionError("Something went wrong while starting the live interview room.");
    } finally {
      setQuestionLoading(false);
      isFetchingQuestionRef.current = false;
    }
  };

  const fetchQuestion = async (forceNew = false) => {
    if (isLiveRoom && currentIndex === 0 && (forceNew || liveQueue.length === 0)) {
      await bootstrapLiveRoom(forceNew);
      return;
    }
    if (isLiveRoom && liveQueue.length > 0) {
      const item = liveQueue[currentIndex];
      if (item) {
        setQuestion(item.question);
        setGroundedInfo((prev) =>
          prev ? { ...prev, basis: item.basis, focus: item.focus } : prev
        );
        setInput("");
        setQuestionError(null);
        setQuestionLoading(false);
        resetTimer();
        return;
      }
      // queue exhausted but session continues -> generate next
      await fetchGeneratedQuestion(true, sessionId);
      return;
    }
    await fetchGeneratedQuestion(forceNew);
  };

  const evaluateAnswer = async () => {
    setEvalError(null);
    try {
      const res = await fetch("/api/interview/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          question: questionWithoutRunner || question,
          answer: input,
          interviewType: activeInterviewType,
          topic: activeTopic,
          difficulty: effectiveDifficulty,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setEvalError(data.error || "AI could not evaluate your answer. Please try again.");
        return;
      }

      addFeedback(data);
      setShowFeedback(true);
    } catch (error) {
      console.error("Evaluation error:", error);
      setEvalError("Network error while evaluating your answer. Please try again.");
    }
  };

  const handleSubmit = async () => {
    if (!input.trim() || loading) return;
    if (!sessionId) {
      setEvalError("Session is not ready. Please refresh and try again.");
      return;
    }
    stopSpeechListening();
    stopSpeaking();
    setLoading(true);
    await evaluateAnswer();
    setLoading(false);
  };

  const goToNext = () => {
    stopSpeechListening();
    stopSpeaking();
    const result = nextQuestion(input);
    setInput("");
    setQuestion("");
    setRunOutput("");
    setShowFeedback(false);
    setEvalError(null);

    if (result === "COMPLETED") {
      router.push("/interview/result");
    } else {
      const nextIndex = currentIndex + 1;
      if (isLiveRoom && liveQueue[nextIndex]) {
        setQuestion(liveQueue[nextIndex].question);
        setGroundedInfo((prev) =>
          prev
            ? { ...prev, basis: liveQueue[nextIndex].basis, focus: liveQueue[nextIndex].focus }
            : prev
        );
        resetTimer();
      } else {
        void fetchQuestion(true);
      }
    }
  };

  const handleSkipQuestion = () => {
    stopSpeechListening();
    stopSpeaking();
    const result = nextQuestion("");
    setInput("");
    setQuestion("");
    setRunOutput("");
    setShowFeedback(false);
    setEvalError(null);

    if (result === "COMPLETED") {
      router.push("/interview/result");
    } else {
      const nextIndex = currentIndex + 1;
      if (isLiveRoom && liveQueue[nextIndex]) {
        setQuestion(liveQueue[nextIndex].question);
        setGroundedInfo((prev) =>
          prev
            ? { ...prev, basis: liveQueue[nextIndex].basis, focus: liveQueue[nextIndex].focus }
            : prev
        );
        resetTimer();
      } else {
        void fetchQuestion(true);
      }
    }
  };

  const handleRunCode = async () => {
    if (!input.trim()) {
      setRunOutput("Please write your Java code first.");
      return;
    }
    if (!runnerCode) {
      setRunOutput("Runner code is missing for this question. Please generate a new DSA question.");
      return;
    }
    try {
      setRunLoading(true);
      setRunOutput("Running your code...");
      const res = await fetch("/api/interview/run-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: input, runnerCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRunOutput(data?.error || "Something went wrong while running code.");
        return;
      }
      setRunOutput(data?.output || "Code executed, but no output was produced.");
    } catch (error) {
      console.error("Run code error:", error);
      setRunOutput("Something went wrong while running the code.");
    } finally {
      setRunLoading(false);
    }
  };

  const handleExit = () => {
    const confirmed = window.confirm(
      "Leave this interview? Unfinished questions will not be saved."
    );
    if (confirmed) {
      stopSpeechListening();
      stopSpeaking();
      router.push("/interview/start");
    }
  };

  useEffect(() => {
    if (!_hasHydrated) return;
    const savedConfig = localStorage.getItem("interviewConfig");
    if (savedConfig) {
      try {
        const parsed = JSON.parse(savedConfig);
        setConfig({
          interviewType: parsed.interviewType || defaultConfig.interviewType,
          topic: parsed.topic || defaultConfig.topic,
          difficulty: parsed.difficulty || defaultConfig.difficulty,
          questionCount: parsed.questionCount,
          useResume: parsed.useResume,
        });
      } catch {
        setConfig(defaultConfig);
      }
    } else {
      setConfig(defaultConfig);
    }
    lastFetchKeyRef.current = "";
    setIsConfigReady(true);
  }, [_hasHydrated]);

  useEffect(() => {
    if (_hasHydrated && isConfigReady && config.interviewType) {
      void fetchQuestion();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [_hasHydrated, isConfigReady, config.interviewType, config.topic, config.difficulty, config.questionCount, config.useResume]);

  useEffect(() => {
    if (timeLeft === 0 && !showFeedback && input.trim()) {
      void handleSubmit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft]);

  const handleResizeMouseDown = () => setIsDragging(true);
  const handleResizeMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const container = e.currentTarget.getBoundingClientRect();
    const nextWidth = ((e.clientX - container.left) / container.width) * 100;
    if (nextWidth >= 35 && nextWidth <= 65) setLeftWidth(nextWidth);
  };
  const handleResizeMouseUp = () => setIsDragging(false);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  const timerTone =
    timeLeft <= 30
      ? "border-red-500/40 bg-red-500/10 text-red-300"
      : timeLeft <= 60
        ? "border-yellow-500/40 bg-yellow-500/10 text-yellow-300"
        : "border-gray-700 bg-gray-900 text-gray-200";

  if (!_hasHydrated || !isConfigReady) {
    return (
      <main className="min-h-screen bg-gray-950 px-4 py-8">
        <div className="mx-auto max-w-7xl space-y-4">
          <div className="h-14 animate-pulse rounded-2xl bg-gray-900" />
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <div className="h-96 animate-pulse rounded-2xl bg-gray-900" />
            <div className="h-96 animate-pulse rounded-2xl bg-gray-900" />
          </div>
        </div>
      </main>
    );
  }

  if (isLiveRoom) {
    const aiState = loading
      ? "thinking"
      : aiSpeaking
        ? "speaking"
        : speechListening
          ? "listening"
          : showFeedback
            ? "feedback"
            : "idle";

    return (
      <InterviewRoom
        interviewType={activeInterviewType}
        topic={activeTopic}
        difficulty={effectiveDifficulty}
        currentIndex={currentIndex}
        total={total}
        timeLeft={timeLeft}
        question={question}
        questionLoading={questionLoading}
        questionError={questionError}
        onRetryQuestion={() => {
          lastFetchKeyRef.current = "";
          void fetchQuestion(true);
        }}
        onExit={handleExit}
        aiState={aiState}
        autoSpeak={autoSpeak}
        onToggleAutoSpeak={() => setAutoSpeak((prev) => !prev)}
        onSpeakQuestion={() => speak(question)}
        onStopSpeaking={stopSpeaking}
        isListening={speechListening}
        interimTranscript={interimTranscript}
        speechError={speechError}
        onStartListening={startSpeechListening}
        onStopListening={stopSpeechListening}
        micOn={micOn}
        onToggleMic={() => {
          if (micOn) stopSpeechListening();
          setMicOn((prev) => !prev);
        }}
        videoRef={videoRef}
        cameraOn={cameraOn}
        cameraError={cameraError}
        onToggleCamera={toggleCamera}
        input={input}
        onInputChange={setInput}
        evalError={evalError}
        loading={loading}
        showFeedback={showFeedback}
        feedback={currentFeedback}
        groundedInfo={groundedInfo}
        onSubmit={handleSubmit}
        onSkip={handleSkipQuestion}
        onNext={goToNext}
      />
    );
  }

  return (
    <main className="min-h-screen bg-gray-950 text-gray-100">
      <header className="sticky top-[61px] z-30 border-b border-gray-800/80 bg-gray-950/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 md:px-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-blue-400">Mock interview</p>
              <h1 className="text-base font-semibold text-white sm:text-lg">AI Interview Session</h1>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-blue-300">{activeInterviewType}</span>
              <span className="rounded-full border border-purple-500/30 bg-purple-500/10 px-2.5 py-1 text-purple-300">{activeTopic}</span>
              <span className="rounded-full border border-green-500/30 bg-green-500/10 px-2.5 py-1 text-green-300">{activeDifficulty}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2" aria-label={`Question ${currentIndex + 1} of ${total}`}>
              {Array.from({ length: total }).map((_, index) => (
                <span
                  key={index}
                  className={`h-2 rounded-full transition-all ${
                    index < currentIndex
                      ? "w-6 bg-green-500/80"
                      : index === currentIndex
                        ? "w-8 bg-blue-500"
                        : "w-6 bg-gray-800"
                  }`}
                />
              ))}
              <span className="ml-1 text-xs font-medium text-gray-400">
                Q{Math.min(currentIndex + 1, total)}/{total}
              </span>
            </div>

            <span className={`rounded-full border px-3 py-1.5 text-sm font-semibold tabular-nums ${timerTone}`}>
              {formatTime(timeLeft)}
            </span>

            <button
              type="button"
              onClick={handleExit}
              className="rounded-xl border border-gray-700 bg-gray-900 px-3 py-1.5 text-xs font-medium text-gray-300 transition hover:border-red-500/50 hover:text-red-300 cursor-pointer"
            >
              Exit
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 md:px-8 md:py-6">
        <div
          className="flex flex-col gap-5 xl:flex-row"
          onMouseMove={handleResizeMouseMove}
          onMouseUp={handleResizeMouseUp}
          onMouseLeave={handleResizeMouseUp}
        >
          <section
            style={{ "--question-width": `${100 - leftWidth}%` } as React.CSSProperties}
            className="w-full xl:[width:var(--question-width)] xl:flex-none"
          >
            <div className="flex h-full flex-col rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/20 sm:p-6 xl:h-[calc(100vh-190px)] xl:overflow-y-auto">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-blue-400">
                    Question {currentIndex + 1} of {total}
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-white sm:text-2xl">Interview Question</h2>
                </div>
                <span className="rounded-full border border-gray-700 bg-gray-950/70 px-2.5 py-1 text-[11px] text-gray-400">
                  {isDSA ? "Coding" : "Verbal"}
                </span>
              </div>

              {questionLoading ? (
                <div className="animate-pulse space-y-3 rounded-xl border border-gray-800 bg-gray-950/50 p-5">
                  <p className="text-xs font-medium text-blue-300">Generating your question...</p>
                  <div className="h-4 w-11/12 rounded bg-gray-800" />
                  <div className="h-4 w-9/12 rounded bg-gray-800" />
                  <div className="h-4 w-10/12 rounded bg-gray-800" />
                  <div className="h-4 w-7/12 rounded bg-gray-800" />
                </div>
              ) : questionError ? (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-5">
                  <h3 className="text-sm font-semibold text-red-300">Could not load question</h3>
                  <p className="mt-2 text-sm leading-6 text-red-200/80">{questionError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      lastFetchKeyRef.current = "";
                      void fetchQuestion(true);
                    }}
                    className="mt-4 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500 cursor-pointer"
                  >
                    Try again
                  </button>
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-gray-800 bg-gray-950/60 p-5">
                    <pre className="whitespace-pre-wrap font-sans text-sm leading-7 text-gray-100 sm:text-base sm:leading-8">
                      {isDSA ? questionText || "No question text available." : question || "No question text available."}
                    </pre>
                  </div>

                  {isDSA && starterCode && (
                    <details className="mt-4 rounded-xl border border-gray-800 bg-gray-950/40 p-4">
                      <summary className="text-sm font-medium text-blue-300 cursor-pointer">
                        Starter code / function signature
                      </summary>
                      <pre className="mt-3 overflow-x-auto rounded-lg border border-gray-800 bg-gray-950 p-3 font-mono text-xs leading-6 text-gray-300">
                        {starterCode}
                      </pre>
                    </details>
                  )}

                  {!isDSA && (
                    <div className="mt-4 rounded-xl border border-blue-500/20 bg-blue-500/5 p-4">
                      <h3 className="text-sm font-semibold text-blue-300">Quick Tip</h3>
                      <p className="mt-1.5 text-sm leading-6 text-gray-300">
                        {activeInterviewType === "HR"
                          ? "Use Situation -> Action -> Result. Keep your answer clear and confident."
                          : "Start with a simple definition, explain the key point, and give one example."}
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>

          <div
            onMouseDown={handleResizeMouseDown}
            className={`hidden xl:block w-2 shrink-0 cursor-col-resize rounded-full transition select-none ${isDragging ? "bg-blue-500" : "bg-gray-800 hover:bg-blue-500"}`}
            title="Drag to resize panels"
          />

          <section
            style={{ "--answer-width": `${leftWidth}%` } as React.CSSProperties}
            className="w-full xl:[width:var(--answer-width)] xl:flex-none"
          >
            <div className="flex h-full flex-col rounded-2xl border border-gray-800 bg-gray-900/80 p-5 shadow-xl shadow-black/20 sm:p-6 xl:h-[calc(100vh-190px)] xl:overflow-y-auto">
              {showFeedback && currentFeedback ? (
                <FeedbackPanel
                  feedback={currentFeedback}
                  submittedAnswer={input}
                  isLast={currentIndex + 1 >= total}
                  onNext={goToNext}
                />
              ) : (
                <>
                  <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-purple-400">
                        {isDSA ? "Code editor" : "Your response"}
                      </p>
                      <h2 className="mt-1 text-xl font-bold text-white sm:text-2xl">
                        {isDSA ? "Write your solution" : "Write your answer"}
                      </h2>
                    </div>
                    <span className="w-fit rounded-full border border-gray-700 bg-gray-950/70 px-2.5 py-1 text-[11px] text-gray-400">
                      {isDSA ? "Java" : "Recommended: 45-60 seconds"}
                    </span>
                  </div>

                  {evalError && (
                    <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                      {evalError}
                    </div>
                  )}

                  {loading ? (
                    <div className="flex min-h-[340px] flex-col items-center justify-center rounded-xl border border-gray-800 bg-gray-950/60 p-8 text-center">
                      <span className="h-8 w-8 animate-spin rounded-full border-2 border-blue-400/30 border-t-blue-400" />
                      <p className="mt-4 text-sm font-medium text-gray-200">AI is reviewing your answer...</p>
                      <p className="mt-1 text-xs text-gray-500">Scoring strengths, gaps and an ideal answer.</p>
                    </div>
                  ) : (
                    <>
                      {isDSA && starterCode && (
                        <p className="mb-3 rounded-lg border border-blue-500/20 bg-blue-500/5 px-3 py-2 text-xs text-blue-300">
                          Starter code was pre-filled from the question. You can edit it freely.
                        </p>
                      )}

                      {isDSA && (
                        <div className="mb-3 flex items-center gap-3">
                          <span className="text-xs text-gray-500">Editor height</span>
                          <input
                            type="range"
                            min="260"
                            max="650"
                            value={editorHeight}
                            onChange={(e) => setEditorHeight(Number(e.target.value))}
                            className="h-1 flex-1 accent-blue-500"
                          />
                          <span className="w-12 text-right text-xs text-gray-500">{editorHeight}px</span>
                        </div>
                      )}

                      <textarea
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        disabled={questionLoading || Boolean(questionError)}
                        placeholder={isDSA ? "Write your Java code here..." : getAnswerPlaceholder()}
                        spellCheck={false}
                        wrap={isDSA ? "off" : "soft"}
                        style={isDSA ? { height: `${editorHeight}px` } : undefined}
                        className={`w-full rounded-xl border border-gray-700 bg-gray-950/70 p-4 text-gray-100 placeholder:text-gray-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-50 ${
                          isDSA
                            ? "min-h-[280px] font-mono text-xs leading-6 sm:text-sm resize-y overflow-auto"
                            : "min-h-[260px] text-sm leading-7 sm:min-h-[320px] sm:text-base resize-y"
                        }`}
                      />

                      <div className="mt-2 flex items-center justify-between text-xs text-gray-500">
                        <span>{isDSA ? "Run your code before submitting for AI review." : "Tip: structure your answer clearly before submitting."}</span>
                        <span>{input.length} chars</span>
                      </div>

                      {isDSA && (
                        <>
                          <button
                            type="button"
                            onClick={handleRunCode}
                            disabled={runLoading || !input.trim() || questionLoading || Boolean(questionError)}
                            className="mt-4 inline-flex items-center justify-center rounded-xl border border-blue-500/40 bg-blue-500/10 px-5 py-2.5 text-sm font-semibold text-blue-200 transition hover:bg-blue-500/20 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                          >
                            {runLoading ? "Running code..." : "Run code"}
                          </button>

                          {runOutput && (
                            <div className="mt-4 overflow-hidden rounded-xl border border-gray-800 bg-gray-950/80">
                              <div className="border-b border-gray-800 px-4 py-2 text-xs font-medium text-blue-300">Run output</div>
                              <pre className="max-h-60 overflow-auto whitespace-pre-wrap p-4 font-mono text-xs leading-6 text-gray-300">
                                {runOutput}
                              </pre>
                            </div>
                          )}
                        </>
                      )}

                      {!isDSA && (
                        <div className="mt-5 rounded-xl border border-gray-800 bg-gray-950/50 p-4">
                          <h3 className="text-sm font-semibold text-blue-300">Suggested answer structure</h3>
                          <ul className="mt-2 space-y-1.5 text-sm text-gray-300">
                            {getAnswerGuide().map((guide) => (
                              <li key={guide} className="flex gap-2"><span className="text-blue-400">-</span><span>{guide}</span></li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={handleSkipQuestion}
                          disabled={questionLoading || Boolean(questionError)}
                          className="rounded-xl border border-gray-700 bg-gray-900 px-5 py-3 text-sm font-semibold text-gray-300 transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                        >
                          Skip question
                        </button>
                        <button
                          type="button"
                          onClick={handleSubmit}
                          disabled={loading || !input.trim() || questionLoading || Boolean(questionError)}
                          className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                        >
                          {isDSA ? "Submit for AI review" : "Submit answer"}
                        </button>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
