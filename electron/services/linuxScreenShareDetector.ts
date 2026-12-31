// Detects an active GNOME/Wayland screen share (or screen recording) by looking
// for Mutter's PipeWire ScreenCast stream node via `pw-dump`.
//
// Linux has no Electron `setContentProtection` and Wayland offers no per-window
// capture exclusion, so Undetectable mode cannot stay visible to the user while
// being omitted from a shared screen. The existing presentation-mirror guard
// hides the windows for the same reason during display mirroring; this detector
// feeds it the screen-share state.

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export type ScreenShareChange = (active: boolean) => void;

export interface LinuxScreenShareDetectorOptions {
  onChange: ScreenShareChange;
  pollMs?: number;
  log?: (message: string) => void;
}

export interface LinuxScreenShareDetector {
  readonly active: boolean;
  sync(undetectable: boolean): void;
  start(): void;
  stop(): void;
}

const DEFAULT_POLL_MS = 600;

/**
 * Pure predicate over a `pw-dump` array: the Mutter ScreenCast produces a
 * PipeWire node with media.class Stream/Output/Video and node.name
 * "gnome-shell". Camera/video-player nodes do not match these properties.
 */
export function hasActiveScreenShare(pwDump: unknown): boolean {
  if (!Array.isArray(pwDump)) return false;
  for (const item of pwDump) {
    if (!item || typeof item !== 'object') continue;
    const props = (item as any)?.info?.props;
    if (!props || typeof props !== 'object') continue;
    const mediaClass = String(props['media.class'] ?? '');
    if (mediaClass !== 'Stream/Output/Video' && mediaClass !== 'Video/Source') continue;
    const name = `${props['node.name'] ?? ''} ${props['application.name'] ?? ''}`.toLowerCase();
    const role = String(props['media.role'] ?? '').toLowerCase();
    if (
      name.includes('gnome-shell')
      || name.includes('xdg-desktop-portal')
      || role === 'screen'
      || role === 'presentation'
    ) {
      return true;
    }
  }
  return false;
}

export function createLinuxScreenShareDetector(
  opts: LinuxScreenShareDetectorOptions,
): LinuxScreenShareDetector {
  const pollMs = opts.pollMs ?? DEFAULT_POLL_MS;
  let active = false;
  let timer: NodeJS.Timeout | null = null;
  let stopped = true;
  let inFlight = false;
  let errorLogged = false;

  const poll = async (): Promise<void> => {
    if (stopped || inFlight) return;
    inFlight = true;
    try {
      const { stdout } = await execFileAsync('pw-dump', [], {
        timeout: 1500,
        maxBuffer: 8 * 1024 * 1024,
      });
      const next = hasActiveScreenShare(JSON.parse(String(stdout || '[]')));
      if (next !== active) {
        active = next;
        opts.log?.(`[ScreenShare] screen capture stream ${active ? 'detected' : 'ended'}`);
        opts.onChange(active);
      }
    } catch (err: any) {
      if (!errorLogged) {
        errorLogged = true;
        opts.log?.(`[ScreenShare] detection unavailable: ${err?.message || err}`);
      }
    } finally {
      inFlight = false;
    }
  };

  const start = (): void => {
    if (!stopped) return;
    stopped = false;
    errorLogged = false;
    void poll();
    timer = setInterval(() => { void poll(); }, pollMs);
    timer.unref?.();
  };

  const stop = (): void => {
    stopped = true;
    active = false;
    if (timer) clearInterval(timer);
    timer = null;
  };

  return {
    get active() { return active; },
    start,
    stop,
    sync(undetectable: boolean): void {
      if (undetectable) start();
      else stop();
    },
  };
}
