# 05 — Live Meet-Style AI Interview Room & Self-Hosted Avatar

## 1. Why & How We Built This
We wanted **HR, OOPS, and DBMS** interviews to feel like a real **Google Meet** call with a female interviewer (**Ananya Sharma · Senior Engineer**) while keeping **DSA** coding/execution (`run-code`) 100% untouched and avoiding paid video-avatar APIs (HeyGen / D-ID).

### Architecture
- **Frontend (`src/components/interview/InterviewRoom.tsx`, `src/app/interview/session/page.tsx`):**
  - `isLiveRoom` routes `HR | OOPS | DBMS` to `InterviewRoom` and keeps `DSA` on the code editor.
  - Displays `public/interviewer-ananya.png` (with SVG fallback), glowing speaking ring, live captions, webcam PiP (`useWebcam.ts`), and voice input/output (`useSpeech.ts`).
- **Next.js Backend (`src/app/api/interview/`):**
  - `evaluate/route.ts` — Evaluates answers via Groq and returns an optional `follow_up_question` for natural cross-questioning.
  - `avatar/route.ts` & `stt/route.ts` — Clerk-authenticated, Redis rate-limited proxies (5 MB audio cap, 1,000-char text cap) to the optional `avatar-service/`.
- **Self-Hosted Python Service (`avatar-service/`):**
  - `piper_tts.py` — Local female voice synthesis (Piper ONNX, CPU-friendly).
  - `whisper_stt.py` — Local `faster-whisper` with automatic `cuda` → `cpu` (`int8`) fallback and immediate temp-file deletion.
  - `animator.py` — Separates MuseTalk (GPU lip-sync) from LivePortrait/CPU fallback (blinking & subtle head motion).

---

## 2. Problems Faced & How We Solved Them
1. **Old UI still rendering for HR/DBMS:** `InterviewRoom`, `useSpeech`, and `useWebcam` existed but were not wired into `session/page.tsx`. Fixed by adding `isLiveRoom` and rendering `<InterviewRoom />`.
2. **Runtime `ReferenceError: handleNext is not defined`:** `session/page.tsx` used `handleSkipQuestion` instead of `handleNext`. Fixed the prop binding.
3. **Male voice playing instead of female voice:** On Windows/Chrome, `window.speechSynthesis.getVoices()` returns `[]` on initial load until `onvoiceschanged` fires. Fixed in `useSpeech.ts` by caching voices on `onvoiceschanged` and matching female voices (`Neerja`, `Zira`, `Heera`, `Aria`, `Jenny`, etc.) with a `pitch = 1.25` fallback.
4. **Static image lip-sync & GPU dependency:** A static PNG cannot blink or lip-sync via CSS alone. Solved by isolating MuseTalk/LivePortrait into an optional FastAPI service (`avatar-service/`) so the Next.js app never depends on a GPU and gracefully falls back to `public/interviewer-ananya.png` + audio.
5. **FastAPI `404 Not Found` on `/`:** Added a `GET /` root status endpoint alongside `/health`, `/tts`, and `/stt`.

---

## 3. Production Scaling (1,000+ Users)
- **Zero-Cost Default:** Browser TTS/STT + static portrait + Groq API handles 1,000+ users with zero extra media APIs.
- **Optional GPU Scaling:** `avatar-service/` is decoupled and can be deployed independently on a GPU node by setting `AVATAR_SERVICE_URL` in `.env.local`.

---

## 4. Next Steps (Optional)
1. Download a Piper female ONNX model (e.g. `en_US-amy-medium.onnx`) into `avatar-service/models/` to enable local `/tts`.
2. Set `AVATAR_SERVICE_URL=http://127.0.0.1:8001` in `.env.local` when running `avatar-service/` locally.
