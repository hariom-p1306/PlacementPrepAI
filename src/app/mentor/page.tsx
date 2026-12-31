"use client";

import { useEffect, useRef, useState } from "react";
import { useSpeech } from "@/hooks/useSpeech";

type Message = {
  id: string;
  role: "user" | "ai";
  content: string;
};

type ChatThread = {
  id: string;
  title: string;
  messages: Message[];
  updatedAt: number;
};

const quickPrompts = [
  { title: "Create study plan", prompt: "Create a 7-day study plan for DSA, full stack development, and communication practice." },
  { title: "Improve resume", prompt: "Tell me how to improve my resume for a full stack developer fresher role." },
  { title: "DSA guidance", prompt: "How should I improve my DSA problem-solving for campus placements?" },
  { title: "HR interview help", prompt: "Help me prepare a strong self-introduction for a fresher interview." },
  { title: "Project ideas", prompt: "Suggest 3 strong full stack project ideas that can impress recruiters." },
  { title: "Placement strategy", prompt: "Give me a practical placement preparation strategy for the next 60 days." },
];

const STORAGE_KEY = "mentorChatThreads_v1";

function createNewThread(): ChatThread {
  return {
    id: crypto.randomUUID(),
    title: "New chat",
    messages: [],
    updatedAt: Date.now(),
  };
}

export default function MentorPage() {
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [liveVoiceMode, setLiveVoiceMode] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const sendMessageRef = useRef<(text?: string) => void>(() => {});
  const liveModeRef = useRef(false);
  const loadingRef = useRef(false);
  const speakingRef = useRef(false);

  const {
    isSpeaking,
    isListening,
    interimTranscript,
    speechError,
    speechSupported,
    speak,
    stopSpeaking,
    startListening,
    stopListening,
  } = useSpeech({
    onFinalTranscript: (text) => {
      if (liveModeRef.current) {
        sendMessageRef.current(text);
      } else {
        setInput((prev) => (prev ? `${prev} ${text}` : text));
      }
    },
    onSpeakEnd: () => {
      // After AI finishes speaking in live mode, listen again.
      if (liveModeRef.current && !loadingRef.current) {
        setTimeout(() => {
          if (liveModeRef.current && !loadingRef.current && !speakingRef.current) {
            startListening();
          }
        }, 250);
      }
    },
    onListenEnd: () => {
      // Hands-free loop: if recognition ended with no speech, restart in live mode.
      if (liveModeRef.current && !loadingRef.current && !speakingRef.current) {
        setTimeout(() => {
          if (liveModeRef.current && !loadingRef.current && !speakingRef.current) {
            startListening();
          }
        }, 350);
      }
    },
  });

  useEffect(() => {
    liveModeRef.current = liveVoiceMode;
  }, [liveVoiceMode]);
  useEffect(() => {
    loadingRef.current = loading;
  }, [loading]);
  useEffect(() => {
    speakingRef.current = isSpeaking;
  }, [isSpeaking]);

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as ChatThread[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setThreads(parsed);
          setActiveId(parsed[0].id);
          return;
        }
      } catch {
        // Ignore corrupted storage
      }
    }
    const initial = createNewThread();
    setThreads([initial]);
    setActiveId(initial.id);
  }, []);

  useEffect(() => {
    if (threads.length > 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(threads));
    }
  }, [threads]);

  const activeThread = threads.find((t) => t.id === activeId) || threads[0];
  const messages = activeThread?.messages || [];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, loading]);

  const handleNewChat = () => {
    stopSpeaking();
    stopListening();
    setLiveVoiceMode(false);
    const fresh = createNewThread();
    setThreads((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
  };

  const handleDeleteThread = (id: string) => {
    setThreads((prev) => {
      const remaining = prev.filter((t) => t.id !== id);
      if (remaining.length === 0) {
        const fresh = createNewThread();
        setActiveId(fresh.id);
        return [fresh];
      }
      if (id === activeId) {
        setActiveId(remaining[0].id);
      }
      return remaining;
    });
  };

  const sendMessage = async (promptText?: string) => {
    const finalPrompt = (promptText ?? input).trim();
    if (!finalPrompt || loading || !activeThread) return;

    stopSpeaking();
    if (isListening) stopListening();

    const userMsg: Message = { id: crypto.randomUUID(), role: "user", content: finalPrompt };
    const updatedMessages = [...messages, userMsg];
    const nextTitle =
      activeThread.messages.length === 0
        ? finalPrompt.slice(0, 36) + (finalPrompt.length > 36 ? "..." : "")
        : activeThread.title;

    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? { ...t, title: nextTitle, messages: updatedMessages, updatedAt: Date.now() }
          : t
      )
    );
    if (!promptText) setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/mentor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: finalPrompt,
          history: updatedMessages.slice(-10).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();
      const replyText = data.reply || "I could not generate a response. Please try again.";
      const aiMsg: Message = { id: crypto.randomUUID(), role: "ai", content: replyText };

      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id
            ? { ...t, messages: [...updatedMessages, aiMsg], updatedAt: Date.now() }
            : t
        )
      );
      if (autoSpeak || liveModeRef.current) speak(replyText);
      // If not speaking (autoSpeak off outside live mode), live loop restart handled by onSpeakEnd/onListenEnd
      if (!(autoSpeak || liveModeRef.current) && liveModeRef.current) {
        setTimeout(() => startListening(), 250);
      }
    } catch {
      const errMsg: Message = {
        id: crypto.randomUUID(),
        role: "ai",
        content: "Network error while contacting AI Mentor. Please try again.",
      };
      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id
            ? { ...t, messages: [...updatedMessages, errMsg], updatedAt: Date.now() }
            : t
        )
      );
      if (liveModeRef.current) {
        setTimeout(() => startListening(), 400);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    sendMessageRef.current = sendMessage;
  });

  const handleSendClick = () => {
    if (isListening) stopListening();
    void sendMessage();
  };

  const startLiveMode = () => {
    stopSpeaking();
    stopListening();
    setAutoSpeak(true);
    setLiveVoiceMode(true);
    liveModeRef.current = true;
    setTimeout(() => {
      if (!loadingRef.current) startListening();
    }, 250);
  };

  const endLiveMode = () => {
    stopSpeaking();
    stopListening();
    setLiveVoiceMode(false);
    liveModeRef.current = false;
  };

  return (
    <div className="flex h-[calc(100vh-61px)] bg-gray-950 text-gray-100">
      {/* Left Sidebar (ChatGPT style) */}
      {sidebarOpen && (
        <aside className="hidden w-64 shrink-0 flex-col border-r border-gray-800/80 bg-gray-900/70 p-3 md:flex">
          <button
            type="button"
            onClick={handleNewChat}
            className="flex w-full items-center justify-between rounded-xl border border-gray-700 bg-gray-800/80 px-3.5 py-2.5 text-sm font-medium text-white transition hover:bg-gray-800 cursor-pointer"
          >
            <span>+ New chat</span>
          </button>

          <div className="mt-4 flex-1 space-y-1 overflow-y-auto pr-1">
            <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
              Recent chats
            </p>
            {threads.map((thread) => (
              <div
                key={thread.id}
                className={`group flex items-center justify-between rounded-xl px-3 py-2 text-xs transition ${
                  thread.id === activeThread?.id
                    ? "bg-gray-800 text-white"
                    : "text-gray-400 hover:bg-gray-800/50 hover:text-gray-200"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveId(thread.id)}
                  className="flex-1 truncate text-left cursor-pointer"
                >
                  {thread.title}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteThread(thread.id)}
                  className="ml-2 hidden text-gray-500 hover:text-red-400 group-hover:inline cursor-pointer"
                  title="Delete chat"
                >
                  X
                </button>
              </div>
            ))}
          </div>
        </aside>
      )}

      {/* Main Chat Area */}
      <main className="flex flex-1 flex-col overflow-hidden">
        {/* Top bar */}
        <header className="flex items-center justify-between border-b border-gray-800/70 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSidebarOpen((p) => !p)}
              className="hidden rounded-lg border border-gray-800 bg-gray-900 px-2.5 py-1 text-xs text-gray-300 hover:bg-gray-800 md:inline-block cursor-pointer"
            >
              {sidebarOpen ? "Hide sidebar" : "Show sidebar"}
            </button>
            <button
              type="button"
              onClick={handleNewChat}
              className="rounded-lg border border-gray-800 bg-gray-900 px-2.5 py-1 text-xs text-gray-300 hover:bg-gray-800 md:hidden cursor-pointer"
            >
              + New
            </button>
            <span className="text-sm font-semibold text-white">PlacementPrep AI Mentor</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (autoSpeak) stopSpeaking();
                setAutoSpeak((p) => !p);
              }}
              className={`rounded-lg border px-2.5 py-1 text-xs transition cursor-pointer ${
                autoSpeak
                  ? "border-blue-500/40 bg-blue-500/15 text-blue-200"
                  : "border-gray-800 bg-gray-900 text-gray-400"
              }`}
            >
              Voice: {autoSpeak ? "On" : "Off"}
            </button>
            {isSpeaking && (
              <button
                type="button"
                onClick={stopSpeaking}
                className="rounded-lg border border-red-500/40 bg-red-500/15 px-2.5 py-1 text-xs text-red-200 cursor-pointer"
              >
                Stop audio
              </button>
            )}
          </div>
        </header>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-6">
          <div className="mx-auto max-w-3xl space-y-6">
            {messages.length === 0 ? (
              <div className="pt-8 text-center">
                <h1 className="text-2xl font-semibold text-white">How can I help with your placement prep?</h1>
                <p className="mt-2 text-sm text-gray-400">
                  Personalized to your resume & target role. Ask anything about DSA, projects, or interviews.
                </p>
                <div className="mt-6 grid grid-cols-1 gap-3 text-left sm:grid-cols-2">
                  {quickPrompts.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => void sendMessage(item.prompt)}
                      className="rounded-xl border border-gray-800 bg-gray-900/70 p-3.5 transition hover:border-blue-500/40 hover:bg-gray-900 cursor-pointer"
                    >
                      <p className="text-sm font-medium text-white">{item.title}</p>
                      <p className="mt-1 line-clamp-2 text-xs text-gray-400">{item.prompt}</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  {msg.role === "ai" && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600/20 text-xs font-bold text-blue-300 border border-blue-500/30">
                      AI
                    </div>
                  )}
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-6 ${
                      msg.role === "user"
                        ? "bg-blue-600 text-white"
                        : "border border-gray-800 bg-gray-900/80 text-gray-100"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                    {msg.role === "ai" && (
                      <div className="mt-2 flex items-center gap-3 text-[11px] text-gray-500">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(msg.content);
                            setCopiedId(msg.id);
                            setTimeout(() => setCopiedId(null), 1500);
                          }}
                          className="hover:text-gray-300 cursor-pointer"
                        >
                          {copiedId === msg.id ? "Copied" : "Copy"}
                        </button>
                        <button
                          type="button"
                          onClick={() => speak(msg.content)}
                          className="hover:text-gray-300 cursor-pointer"
                        >
                          Read aloud
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {loading && (
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600/20 text-xs font-bold text-blue-300 border border-blue-500/30">
                  AI
                </div>
                <div className="rounded-2xl border border-gray-800 bg-gray-900/80 px-4 py-3 text-sm text-gray-400">
                  Thinking...
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        </div>

        {/* Floating Composer */}
        <div className="border-t border-gray-800/70 bg-gray-950 px-4 py-3">
          <div className="mx-auto max-w-3xl">
            {interimTranscript && (
              <p className="mb-1.5 text-xs italic text-green-300">Listening: {interimTranscript}</p>
            )}
            <div className="flex items-end gap-2 rounded-2xl border border-gray-700 bg-gray-900 p-2 shadow-lg">
              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSendClick();
                  }
                }}
                placeholder="Message PlacementPrep AI Mentor..."
                className="max-h-36 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-white placeholder-gray-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (isListening) stopListening();
                  else {
                    stopSpeaking();
                    startListening();
                  }
                }}
                className={`rounded-xl px-3 py-2 text-xs font-medium transition cursor-pointer ${
                  isListening
                    ? "bg-green-500/20 text-green-300 border border-green-500/40"
                    : "text-gray-400 hover:bg-gray-800 hover:text-white"
                }`}
                title="Voice input"
              >
                {isListening ? "Stop mic" : "Mic"}
              </button>
              <button
                type="button"
                onClick={startLiveMode}
                className="rounded-xl border border-blue-500/40 bg-blue-600/20 px-3 py-2 text-xs font-semibold text-blue-200 transition hover:bg-blue-600/30 cursor-pointer"
                title="Start live voice conversation"
              >
                Live Voice
              </button>
              <button
                type="button"
                onClick={handleSendClick}
                disabled={!input.trim() || loading}
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:opacity-40 cursor-pointer"
              >
                Send
              </button>
            </div>
            {(speechError || !speechSupported) && (
              <p className="mt-2 text-xs text-amber-300">
                {speechError || "Voice is not supported in this browser. Use Chrome/Edge for live voice."}
              </p>
            )}
            <p className="mt-1 text-[11px] text-gray-500">Tip: For best live voice, use Chrome/Edge on HTTPS/localhost and allow microphone.</p>
          </div>
        </div>
      </main>

      {/* ChatGPT-style Live Voice Mode Overlay */}
      {liveVoiceMode && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-gray-950/95 px-6 py-12 backdrop-blur-xl">
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-400">
              Live Voice Mode
            </p>
            <h2 className="mt-1 text-lg font-semibold text-white">
              {loading
                ? "Thinking..."
                : isSpeaking
                  ? "Mentor is speaking..."
                  : isListening
                    ? "Listening... speak now"
                    : "Tap Speak to talk"}
            </h2>
            <p className="mt-2 text-xs text-gray-400">Hands-free: after mentor replies, mic will listen again.</p>
          </div>

          {/* Glowing Blue Orb */}
          <div className="relative flex items-center justify-center">
            {(isSpeaking || isListening || loading) && (
              <span
                className={`absolute h-48 w-48 rounded-full blur-2xl transition-all duration-500 ${
                  isSpeaking
                    ? "animate-pulse bg-blue-500/40 scale-110"
                    : loading
                      ? "animate-pulse bg-purple-500/30 scale-100"
                      : "animate-pulse bg-cyan-400/30 scale-100"
                }`}
              />
            )}
            <div
              className={`relative h-36 w-36 rounded-full bg-[radial-gradient(circle_at_35%_30%,#93c5fd,#2563eb_55%,#1e3a8a)] shadow-[0_0_60px_rgba(59,130,246,0.6)] transition-transform duration-300 ${
                isSpeaking ? "scale-110" : isListening ? "scale-105" : "scale-100"
              }`}
            />
          </div>

          <div className="flex flex-col items-center gap-4">
            {interimTranscript && (
              <p className="max-w-md text-center text-sm italic text-blue-200">
                &ldquo;{interimTranscript}&rdquo;
              </p>
            )}
            {speechError && (
              <p className="max-w-md text-center text-xs text-amber-300">{speechError}</p>
            )}
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => {
                  if (isSpeaking) {
                    stopSpeaking();
                    setTimeout(() => startListening(), 150);
                  } else if (isListening) {
                    stopListening();
                  } else {
                    stopSpeaking();
                    startListening();
                  }
                }}
                className={`rounded-full px-6 py-3 text-sm font-semibold transition cursor-pointer ${
                  isListening
                    ? "bg-green-500/20 text-green-300 border border-green-500/40"
                    : "bg-gray-800 text-white border border-gray-700 hover:bg-gray-700"
                }`}
              >
                {isSpeaking ? "Interrupt & Speak" : isListening ? "Listening..." : "Tap to Speak"}
              </button>
              <button
                type="button"
                onClick={endLiveMode}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-red-600 text-sm font-bold text-white shadow-lg transition hover:bg-red-500 cursor-pointer"
                title="Exit Live Voice Mode"
              >
                X
              </button>
            </div>
            <p className="text-[11px] text-gray-500">Use Chrome/Edge. Allow microphone. Speak clearly after “Listening…”.</p>
          </div>
        </div>
      )}
    </div>
  );
}
