# Meetingus

English | [Русский](README.ru.md)

Meetingus is a desktop meeting assistant for meetings, lectures, and calls. It records microphone and system audio, shows a live transcript, helps answer questions about the current conversation, and saves the summary, transcript, and notes to local history.

## Features

- Live transcription from microphone and system audio.
- Speech-to-text providers: Deepgram, OpenAI, Groq, Azure, IBM Watson, Soniox, Qwen ASR, ElevenLabs, NVIDIA NIM, Google, Meetingus API, Local Whisper, and Apple Speech on macOS.
- AI providers: Google Gemini, OpenAI, Claude, Groq, DeepSeek, NVIDIA NIM, OpenRouter, OpenCode, MiniMax, Vercel AI Gateway, Google Antigravity (OAuth), OpenAI Codex (OAuth), 9Router, Ollama, and custom providers.
- Active model and Background model selection. Fast Response Mode is available when a background model is selected.
- Direct Assist overlay for typed questions, screenshots, and current page context. Quick actions include Clarify, Recap, Follow-up, Brainstorm, and What to answer.
- AI response language and interface language in English, Chinese, Russian, and Uzbek.
- Local SQLite history with meeting transcripts, summaries, and notes. History search uses local retrieval.
- Encrypted local credential storage. API keys and model choices persist across restarts.

## How it works

1. Press **Start meeting** in the launcher.
2. Meetingus captures microphone and system audio and streams it to the chosen speech-to-text provider.
3. Ask a question in the overlay or use a quick action during the meeting.
4. When the meeting ends, Meetingus saves it to local history and opens the saved page.
5. Use Settings to choose AI providers, speech providers, audio devices, appearance, and keyboard shortcuts.

## Providers and keys

Configure API keys in Settings. Use **AI Providers** for AI providers and **Audio** for speech-to-text providers. Keys are stored in the local credential store and persist across restarts.

Some providers can also read environment variables, such as `DEEPGRAM_API_KEY`, `MINIMAX_API_KEY`, and `VERCEL_AI_GATEWAY_KEY`. Copy `.env.example` to `.env` for local overrides. `.env` is ignored by git.

Local Whisper runs without an API key. Download a model in Settings, under **Audio**. Local models support the speech languages listed for the selected model.

## Requirements

- Node.js 22.13 or newer.
- macOS or Windows for full desktop verification.
- Linux can run the development build with Chromium and PipeWire audio fallback. Native macOS and Windows audio, permissions, shortcuts, and packaging still require physical verification on each platform.

## Development

```bash
npm install
npm run app:dev
```

For an isolated agent instance with a worktree profile and CDP port:

```bash
npm run dev:agent
```

Build and validate:

```bash
npm run typecheck:ts7
npm run typecheck:ts7:electron
npm run build
MEETINGUS_CORE_SMOKE=1 npm run build:electron:core-smoke
npm run test:core-smoke
```

Package the application:

```bash
npm run app:build
```

## Layout

- `src/app/`: window entry points for the launcher, live session, and auxiliary windows.
- `src/features/`: launcher, meeting overlay, history, settings, and chat.
- `src/components/`: shared UI, settings panels, notes, overlay, and diagram views.
- `meetingus/ui/`: HeroUI controls and Meetingus theme tokens.
- `electron/`: Electron main process, audio capture, speech-to-text, Direct Assist, AI routing, SQLite storage, retrieval, and services.
- `native-module/`: native Rust audio and system helpers.
- `docs/architecture.md`: core architecture overview.
