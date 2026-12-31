# Meetingus core architecture

Meetingus keeps one desktop flow: record a meeting, stream Deepgram speech into
the transcript, ask or receive a MiniMax answer, end the meeting, and reopen it
from local history.

## Files

- `src/main.tsx` mounts the renderer and selects the window shell.
- `src/app/LauncherRoot.tsx` owns the meeting library, settings panel, and
  start/stop errors.
- `src/app/SessionRoot.tsx` owns the live overlay window.
- `src/app/AuxiliaryRoot.tsx` serves the small utility windows.
- `src/features/launcher/` contains the library and search shell.
- `src/features/meeting/` contains the live meeting overlay.
- `src/features/history/` contains the saved meeting page.
- `src/features/settings/` contains appearance, audio, and shortcuts settings.
- `src/features/chat/` contains the on-demand answer overlay.
- `meetingus/ui/` holds shared HeroUI controls and theme tokens.
- `electron/main.ts` is the Electron entry point and lifecycle owner.
- `electron/audio/` contains platform capture and Deepgram streaming.
- `electron/db/` contains SQLite storage and migrations.
- `electron/llm/` contains prompts, model routing, and answer helpers.
- `electron/services/meeting/` contains the meeting lifecycle, journal, and
  persistence workflow.
- `native-module/` holds the native audio helper used by the desktop app.
- `scripts/` contains only the build and packaging entry points still wired to
  `package.json`.

## Providers

Speech-to-text is Deepgram and answers use MiniMax. The renderer has no provider
selection screen. `electron/services/CredentialsManager.ts` reads
`DEEPGRAM_API_KEY` and `MINIMAX_API_KEY` from the environment.

## Verification

Run `npm run typecheck:ts7`, `npm run typecheck:ts7:electron`,
`npm run build`, and `npm run test:core-smoke`. Renderer checks do not replace
physical macOS and Windows verification of audio capture, global shortcuts,
permissions, and packaging.
