# Meetingus

[English](README.md) | Русский

Meetingus — это desktop-ассистент для встреч, лекций и созвонов. Он записывает звук с микрофона и системный звук, показывает live-транскрипт, помогает отвечать на вопросы по текущей беседе и сохраняет саммари, транскрипт и заметки в локальную историю.

## Возможности

- Live-транскрипция с микрофона и системного звука.
- Провайдеры транскрипции: Deepgram, OpenAI, Groq, Azure, IBM Watson, Soniox, Qwen ASR, ElevenLabs, NVIDIA NIM, Google, Meetingus API, Local Whisper и Apple Speech на macOS.
- AI-провайдеры: Google Gemini, OpenAI, Claude, Groq, DeepSeek, NVIDIA NIM, OpenRouter, OpenCode, MiniMax, Vercel AI Gateway, Google Antigravity (OAuth), OpenAI Codex (OAuth), 9Router, Ollama и кастомные провайдеры.
- Выбор Active Model и Background Model. Fast Response Mode доступен после выбора background-модели.
- Оверлей Direct Assist для вопросов текстом, скриншотов и контекста текущей страницы. Быстрые действия: Clarify, Recap, Follow-up, Brainstorm и What to answer.
- Язык ответов AI и язык интерфейса: English, 中文, Русский и Oʻzbekcha.
- Локальная история в SQLite с транскриптами, саммари и заметками. Поиск по истории использует локальный retrieval.
- Локальное зашифрованное хранилище ключей. API-ключи и выбранные модели сохраняются между запусками.

## Как работает

1. Нажмите **Start meeting** в лаунчере.
2. Meetingus захватывает звук с микрофона и системный звук и передаёт его выбранному провайдеру транскрипции.
3. Задайте вопрос в оверлее или используйте быстрое действие во время встречи.
4. После завершения Meetingus сохраняет встречу в локальную историю и открывает её страницу.
5. В настройках выбираются AI-провайдеры, провайдеры речи, аудиоустройства, внешний вид и горячие клавиши.

## Провайдеры и ключи

API-ключи настраиваются в Settings. Для AI-провайдеров откройте **AI Providers**, для провайдеров транскрипции — **Audio**. Ключи хранятся в локальном хранилище credentials и переживают перезапуск.

Некоторые провайдеры также читают переменные окружения, например `DEEPGRAM_API_KEY`, `MINIMAX_API_KEY` и `VERCEL_AI_GATEWAY_KEY`. Для локальных переопределений скопируйте `.env.example` в `.env`. Файл `.env` игнорируется git.

Local Whisper работает без API-ключа. Модель можно скачать в Settings, раздел **Audio**. Языки транскрипции зависят от выбранной модели.

## Требования

- Node.js 22.13 или новее.
- macOS или Windows для полной desktop-проверки.
- На Linux можно запускать dev-сборку с Chromium- и PipeWire-fallback для аудио. Нативный захват звука, разрешения, горячие клавиши и сборка на macOS и Windows требуют физической проверки на каждой платформе.

## Разработка

```bash
npm install
npm run app:dev
```

Для изолированного agent-экземпляра с профилем worktree и CDP-портом:

```bash
npm run dev:agent
```

Сборка и проверки:

```bash
npm run typecheck:ts7
npm run typecheck:ts7:electron
npm run build
MEETINGUS_CORE_SMOKE=1 npm run build:electron:core-smoke
npm run test:core-smoke
```

Сборка приложения:

```bash
npm run app:build
```

## Структура

- `src/app/`: точки входа окон лаунчера, live-сессии и вспомогательных окон.
- `src/features/`: лаунчер, оверлей встречи, история, настройки и чат.
- `src/components/`: общие UI-компоненты, панели настроек, заметки, оверлей и диаграммы.
- `meetingus/ui/`: HeroUI-компоненты и тема Meetingus.
- `electron/`: main-процесс Electron, захват аудио, speech-to-text, Direct Assist, маршрутизация AI, SQLite, retrieval и сервисы.
- `native-module/`: нативные Rust-хелперы для аудио и системы.
- `docs/architecture.md`: краткая схема core-архитектуры.
