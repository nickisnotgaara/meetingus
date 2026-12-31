# Meetingus

[Русский](#русский) · [English](#english)

<a id="русский"></a>

## Русский

Meetingus — desktop-ассистент для студентов на встречах, лекциях и созвонах. Он записывает разговор, показывает live-транскрипт, помогает быстро получить ответ на вопрос по текущей речи и сохраняет итоги встречи в локальную историю.

### Для чего нужен

- Записывает встречу с микрофона и системного звука.
- Превращает речь в живой транскрипт через Deepgram.
- Помогает сформулировать ответ или задать уточняющий вопрос через MiniMax.
- Сохраняет саммари, транскрипт и ключевые моменты встречи.
- Позволяет вернуться к сохранённой встрече и найти нужный фрагмент в истории.

### Как работает

1. Нажмите **Start meeting** в лаунчере.
2. Meetingus запускает запись и транскрипцию Deepgram.
3. Во время встречи задайте вопрос в оверлее или используйте быстрые действия.
4. После завершения встреча сохраняется в локальную базу и открывается в истории.
5. В настройках остаются только внешний вид, аудио и горячие клавиши.

### Провайдеры

- Транскрипция: **Deepgram** (`DEEPGRAM_API_KEY`)
- Ответы: **MiniMax-M4** через `https://api.minimax.io/v1` (`MINIMAX_API_KEY`)

Ключи читаются из переменных окружения или локального `.env`. Файл `.env` не коммитится; в `.env.example` лежат только пустые заглушки.

### Запуск

Требования: Node.js 22.13+, macOS или Windows для полной desktop-проверки.

```bash
npm install
npm run dev:agent
```

Проверка:

```bash
npm run typecheck:ts7
npm run typecheck:ts7:electron
npm run build
npm run build:electron:core-smoke
npm run test:core-smoke
```

### Структура

- `src/app/` — оболочки окон приложения
- `src/features/` — лаунчер, встреча, история, настройки и чат
- `meetingus/ui/` — HeroUI-компоненты и тема Meetingus
- `electron/` — main-процесс, аудио, Deepgram, MiniMax, SQLite и история
- `native-module/` — нативный аудиомодуль
- `docs/architecture.md` — краткая схема core-архитектуры

---

<a id="english"></a>

## English

Meetingus is a desktop assistant for students in meetings, lectures, and calls. It records the conversation, shows a live transcript, helps answer questions about what is being said, and keeps the meeting summary and transcript in a local history.

### What it is for

- Records a meeting from the microphone and system audio.
- Turns speech into a live transcript with Deepgram.
- Helps draft an answer or follow-up question with MiniMax.
- Saves the meeting summary, transcript, and key points.
- Lets you reopen a saved meeting and search its history.

### How it works

1. Press **Start meeting** in the launcher.
2. Meetingus starts recording and Deepgram transcription.
3. Ask a question in the overlay or use the quick actions during the meeting.
4. When the meeting ends, it is saved to the local database and opened in history.
5. Settings keep only appearance, audio, and keyboard shortcuts.

### Providers

- Speech-to-text: **Deepgram** (`DEEPGRAM_API_KEY`)
- Answers: **MiniMax-M4** through `https://api.minimax.io/v1` (`MINIMAX_API_KEY`)

Keys are read from environment variables or a local `.env` file. `.env` is ignored by git, and `.env.example` contains placeholders only.

### Development

Requirements: Node.js 22.13+ and macOS or Windows for full desktop verification.

```bash
npm install
npm run dev:agent
```

Checks:

```bash
npm run typecheck:ts7
npm run typecheck:ts7:electron
npm run build
npm run build:electron:core-smoke
npm run test:core-smoke
```

### Layout

- `src/app/` — application window entry points
- `src/features/` — launcher, meeting, history, settings, and chat
- `meetingus/ui/` — HeroUI controls and the Meetingus theme
- `electron/` — main process, audio, Deepgram, MiniMax, SQLite, and history
- `native-module/` — native audio module
- `docs/architecture.md` — core architecture overview
