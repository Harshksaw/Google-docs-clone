import { ApiError } from './api';

export type SaveState =
  | { kind: 'saved' }
  | { kind: 'saving' }
  /** The last attempt failed in a way that may pass, so it will be retried. */
  | { kind: 'retrying'; message: string }
  /** Retrying cannot help: someone else saved first, or access was removed. */
  | { kind: 'blocked'; reason: 'conflict' | 'no-access'; message: string };

interface Options {
  version: number;
  save: (content: string, baseVersion: number) => Promise<{ version: number }>;
  onChange: (state: SaveState) => void;
  delayMs?: number;
  retryMs?: number;
}

/**
 * Saves the latest content shortly after typing stops. Only one save runs at a
 * time, so our own saves never conflict with each other, and anything typed
 * during a save is sent straight after it.
 */
export class Autosaver {
  private version: number;
  private pending: string | null = null;
  private inFlight: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private state: SaveState = { kind: 'saved' };

  constructor(private readonly options: Options) {
    this.version = options.version;
  }

  /** True while there is content the server has not confirmed. */
  get dirty(): boolean {
    return this.pending !== null || this.inFlight !== null;
  }

  get currentVersion(): number {
    return this.version;
  }

  change(content: string): void {
    this.pending = content;
    if (this.state.kind === 'blocked') return;
    if (this.state.kind === 'saved') this.setState({ kind: 'saving' });
    this.schedule(this.options.delayMs ?? 800);
  }

  /** Saves now instead of waiting for the delay. */
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    if (this.inFlight) await this.inFlight;
    if (this.pending === null || this.state.kind === 'blocked') return;
    this.inFlight ??= this.saveOnce().finally(() => {
      this.inFlight = null;
    });
    await this.inFlight;
  }

  /** Start again from a version just loaded from the server, dropping local changes. */
  reset(version: number): void {
    clearTimeout(this.timer);
    this.version = version;
    this.pending = null;
    this.setState({ kind: 'saved' });
  }

  private async saveOnce(): Promise<void> {
    const content = this.pending;
    if (content === null) return;
    this.pending = null;
    try {
      this.version = (await this.options.save(content, this.version)).version;
      if (this.pending === null) this.setState({ kind: 'saved' });
      else this.schedule(0);
    } catch (error) {
      this.pending ??= content; // Keep the newest unsaved text.
      this.handleFailure(error);
    }
  }

  private handleFailure(error: unknown): void {
    const status = error instanceof ApiError ? error.status : 0;
    const message = error instanceof Error ? error.message : 'Could not save.';
    if (status === 409) this.setState({ kind: 'blocked', reason: 'conflict', message });
    else if (status === 403 || status === 404) this.setState({ kind: 'blocked', reason: 'no-access', message });
    else {
      this.setState({ kind: 'retrying', message });
      this.schedule(this.options.retryMs ?? 4000);
    }
  }

  private schedule(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  private setState(state: SaveState): void {
    this.state = state;
    this.options.onChange(state);
  }
}
