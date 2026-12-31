// Linux system-audio capture for the SystemAudioCapture wrapper.
//
// macOS (CoreAudio/SCK) and Windows (WASAPI loopback) have native backends in
// the Rust module. Those backends are intentionally unsupported on Linux, so
// the wrapper uses PipeWire's monitor of the default output sink (or
// PulseAudio's monitor source as a fallback) through pw-record / parec.
//
// The process writes raw 16 kHz mono s16 PCM to stdout; this class reframes it
// into 60 ms chunks, the same size the Chromium fallback emits, so STT and the
// gap/recovery paths see the same shape as on the supported platforms.

import { execFile, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const RATE = 16000;
const CHUNK_BYTES = 1920; // 60 ms of mono 16-bit PCM at 16 kHz
const EXEC_TIMEOUT_MS = 1500;

type DataCallback = (err: Error | null, chunk?: Buffer) => void;

export interface LinuxCaptureCommand {
  command: string;
  args: string[];
}

function commandExists(bin: string): boolean {
  const dirs = (process.env.PATH || '').split(path.delimiter);
  for (const dir of dirs) {
    if (!dir) continue;
    try {
      fs.accessSync(path.join(dir, bin), fs.constants.X_OK);
      return true;
    } catch { /* keep looking */ }
  }
  return false;
}

function run(cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: EXEC_TIMEOUT_MS, maxBuffer: 256 * 1024 }, (err, stdout) => {
      if (err) reject(err);
      else resolve(String(stdout));
    });
  });
}

/** Parse the default output sink from `pw-metadata -n default`. */
export function parsePipeWireDefaultSink(output: string): string | null {
  let sink: string | null = null;
  for (const line of String(output || '').split('\n')) {
    if (!line.includes("key:'default.audio.sink'")) continue;
    const match = line.match(/value:'(\{.*?\})'/);
    if (!match) continue;
    try {
      const parsed = JSON.parse(match[1]);
      if (parsed && typeof parsed.name === 'string' && parsed.name) sink = parsed.name;
    } catch { /* ignore malformed line */ }
  }
  return sink;
}

/** Build the recorder invocation for the current Linux audio server. */
export async function resolveLinuxSystemAudioCommand(): Promise<LinuxCaptureCommand> {
  if (commandExists('pw-record') && commandExists('pw-metadata')) {
    try {
      const sink = parsePipeWireDefaultSink(await run('pw-metadata', ['-n', 'default']));
      if (sink) {
        return {
          command: 'pw-record',
          args: [
            '--target', `${sink}.monitor`,
            '--rate', String(RATE),
            '--channels', '1',
            '--format', 's16',
            '--raw',
            '--latency', '20ms',
            '-',
          ],
        };
      }
    } catch { /* fall through to PulseAudio */ }
  }

  if (commandExists('parec') && commandExists('pactl')) {
    try {
      const sink = (await run('pactl', ['get-default-sink'])).trim().split('\n')[0]?.trim();
      if (sink) {
        return {
          command: 'parec',
          args: [
            '--device', `${sink}.monitor`,
            '--rate', String(RATE),
            '--channels', '1',
            '--format', 's16le',
            '--raw',
          ],
        };
      }
    } catch { /* fall through to the error below */ }
  }

  throw new Error('System audio capture on Linux requires PipeWire (pw-record + pw-metadata) or PulseAudio (parec + pactl).');
}

export class LinuxPipeWireSystemAudioCapture {
  private child: ChildProcess | null = null;
  private stopped = false;
  private pending: Buffer = Buffer.alloc(0);

  constructor(private readonly deviceId?: string | null) {}

  getSampleRate(): number {
    return RATE;
  }

  getNativeSampleRate(): number {
    return RATE;
  }

  getActiveBackend(): string {
    return 'pipewire';
  }

  getRequestedDeviceId(): string | null {
    return this.deviceId || null;
  }

  start(onData: DataCallback): void {
    if (this.child) throw new Error('Capture already running');
    this.stopped = false;
    this.pending = Buffer.alloc(0);

    resolveLinuxSystemAudioCommand().then(({ command, args }) => {
      if (this.stopped) return;
      const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
      this.child = child;
      let stderr = '';

      child.stdout?.on('data', (data: Buffer) => {
        if (this.stopped || this.child !== child) return;
        this.pending = this.pending.length ? Buffer.concat([this.pending, data]) : data;
        while (this.pending.length >= CHUNK_BYTES) {
          const chunk = Buffer.from(this.pending.subarray(0, CHUNK_BYTES));
          this.pending = this.pending.subarray(CHUNK_BYTES);
          onData(null, chunk);
        }
      });

      child.stderr?.on('data', (data: Buffer) => {
        stderr = (stderr + data.toString()).slice(-2000);
      });

      child.on('error', (err) => {
        if (this.child === child) this.child = null;
        if (!this.stopped) {
          onData(new Error(`Linux system audio capture failed to start ${command}: ${err.message}`));
        }
      });

      child.on('exit', (code, signal) => {
        if (this.child === child) this.child = null;
        if (!this.stopped) {
          const detail = stderr.trim();
          onData(new Error(
            `Linux system audio capture stopped (${command} exited ${code ?? signal})${detail ? `: ${detail}` : ''}`,
          ));
        }
      });
    }).catch((err: Error) => {
      if (!this.stopped) onData(new Error(err?.message || String(err)));
    });
  }

  stop(): void {
    if (this.stopped && !this.child) return;
    this.stopped = true;
    this.pending = Buffer.alloc(0);
    const child = this.child;
    this.child = null;
    if (!child) return;
    try { child.kill('SIGTERM'); } catch { /* already gone */ }
    const hardKill = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch { /* already gone */ }
    }, 500);
    hardKill.unref?.();
  }
}
