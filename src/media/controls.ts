// Media-state control lifecycle — ONE pattern for every client control that
// changes authoritative media state: self microphone, self camera, the host's
// per-participant mute, screen share. Dart twin:
// superso_flutter_sdk/lib/src/media/media_state_control.dart (same policy,
// same tests). The SDK owns signalling, not tracks or UI: these classes take
// the platform pieces (apply a value to a track, capture a screen, call the
// SDK) as callbacks, so a Web app and a Flutter app behave identically.
//
// State
//  * desired   — what the user asked for (their own preference).
//  * confirmed — the last value the server reported for the field.
//  * blocked   — a server-imposed restriction (host mute, force mute, revoked
//                permission). It is reported by the server, never set locally.
//  * pending   — an operation is in flight (show "Saving…" / "Starting…" /
//                "Stopping…").
//
// Policy
//  * The local effect is `desired && confirmed && !blocked`. Switching OFF
//    takes effect immediately (the fail-safe direction); switching ON takes
//    effect only after the server confirms it. A client can never transmit
//    something the server has not accepted or has blocked.
//  * At most ONE operation is in flight per control. Clicks made meanwhile
//    only update `desired`; when the operation settles, one follow-up is sent
//    if `desired` still differs from `confirmed`. Rapid clicks coalesce, the
//    last click wins, requests never race or reorder.
//  * The server's response is the confirmed state. On failure the control
//    returns to the server's value, the error is reported, nothing is retried
//    automatically. While blocked, `desired` is kept as the user's preference.
//  * While blocked, nothing is sent automatically. Switching ON is then an
//    explicit request (for the microphone: self-unmute) the server allows or
//    refuses.
//  * When an authoritative read shows the restriction LIFTED, the control
//    re-asserts the user's own preference: a microphone that was on comes back
//    on (the server never enables a microphone remotely — POST …/unmute only
//    clears is_muted), one the user muted stays muted.
//  * adopt() takes authoritative reads and ignores reads issued before the last
//    operation settled, so a slow read can never undo a newer state.
//  * dispose() (leave / session end / disconnect) stops all further sends; an
//    in-flight operation settles silently.
//
// No sleeps, no timers: ordering comes from awaiting the single in-flight
// operation.

import type { MediaParticipant } from './types.js';

/** The server's view of one control, from a response or a fresh read. */
export interface MediaServerState {
  value: boolean;
  /** A server-imposed restriction is in force (host mute, force mute, revoked permission). */
  blocked?: boolean;
}

export interface MediaControlSnapshot {
  /** What the UI should present as the target state ("on"/"off"). */
  desired: boolean;
  /** The user's own preference (kept while blocked). */
  preference: boolean;
  /** Last value the server reported. */
  confirmed: boolean;
  /** A server-imposed restriction is in force. */
  blocked: boolean;
  /** An operation is in flight; the UI shows "Saving…" / "Starting…" / "Stopping…". */
  pending: boolean;
}

export interface MediaStateControlOptions {
  /** Initial value, already true on both sides (e.g. a fresh capture). */
  initial: boolean;
  /** Apply the effective local state (`desired && confirmed && !blocked`). Called on change only. Must not throw. */
  applyLocal?: (on: boolean) => void;
  /** Perform the operation; resolves with the server state once confirmed. */
  send: (value: boolean) => Promise<MediaServerState>;
  /** Called after every state change (render the button / labels). */
  onChange?: (s: MediaControlSnapshot) => void;
  /** Called when an operation fails; the control has already been reverted. */
  onError?: (err: unknown, attempted: boolean) => void;
}

export class MediaStateControl {
  private desired: boolean;
  private confirmed: boolean;
  private blocked = false;
  /** The user explicitly asked to switch ON while blocked (e.g. self-unmute). */
  private unblockRequested = false;
  private inflight: Promise<void> | null = null;
  /** pump() is running (false again once it settled — possibly synchronously). */
  private pumping = false;
  private disposed = false;
  private applied: boolean;
  /** Monotonic counter of settled operations; reads issued before the latest settle are stale. */
  private generation = 0;

  constructor(private readonly opts: MediaStateControlOptions) {
    this.desired = opts.initial;
    this.confirmed = opts.initial;
    this.applied = opts.initial;
  }

  snapshot(): MediaControlSnapshot {
    return {
      desired: this.unblockRequested || (this.desired && !this.blocked),
      preference: this.desired,
      confirmed: this.confirmed,
      blocked: this.blocked,
      pending: this.inflight !== null,
    };
  }

  get isDisposed(): boolean {
    return this.disposed;
  }

  /** A click: switch to the opposite of what the UI presents. */
  toggle(): Promise<void> {
    return this.set(!this.snapshot().desired);
  }

  /** Request a value. Resolves when the server has caught up or an operation failed. */
  set(value: boolean): Promise<void> {
    if (this.disposed) return Promise.resolve();
    if (this.blocked && value) {
      this.unblockRequested = true; // explicit; the server decides
    } else {
      this.unblockRequested = false;
      this.desired = value;
    }
    this.apply();
    return this.start();
  }

  /** Current generation; pass it to adopt() with a server read issued now. */
  get currentGeneration(): number {
    return this.generation;
  }

  /**
   * Adopt an authoritative server read without sending anything, except when
   * a restriction was just lifted and the user's preference differs (see the
   * policy above). `readGeneration` is `currentGeneration` taken when the
   * read was issued.
   */
  adopt(server: MediaServerState, readGeneration: number = this.generation): void {
    if (this.disposed || this.inflight || readGeneration !== this.generation) return;
    const wasBlocked = this.blocked;
    this.confirmed = server.value;
    this.blocked = server.blocked ?? false;
    if (!this.blocked) {
      this.unblockRequested = false;
      if (wasBlocked && this.desired !== this.confirmed) {
        // Restriction lifted: re-assert the user's own preference.
        this.apply();
        void this.start();
        return;
      }
      this.desired = this.confirmed; // the server wins (another tab, revoked device, …)
    }
    this.apply();
    this.emit();
  }

  /** Stop: no further sends; an in-flight operation settles silently. */
  dispose(): void {
    this.disposed = true;
  }

  private needsSend(): boolean {
    return this.unblockRequested || (!this.blocked && this.desired !== this.confirmed);
  }

  private start(): Promise<void> {
    if (!this.inflight) {
      if (!this.needsSend()) {
        // Nothing to send. Checked here because an async pump() with nothing to
        // await finishes synchronously and would leave a stale "pending" behind.
        this.emit();
        return Promise.resolve();
      }
      const run = this.pump();
      // pump() settles synchronously when send() throws before returning a
      // promise; its finally has then already run, so it must not be marked
      // in flight (that would leave the control stuck "pending").
      this.inflight = this.pumping ? run : null;
      if (!this.inflight) {
        this.emit();
        return run;
      }
    }
    this.emit();
    return this.inflight;
  }

  private async pump(): Promise<void> {
    this.pumping = true;
    try {
      while (!this.disposed && this.needsSend()) {
        const unblock = this.unblockRequested;
        const target = unblock ? true : this.desired;
        let res: MediaServerState;
        try {
          res = await this.opts.send(target);
        } catch (err) {
          if (this.disposed) return;
          // Truthful failure: back to what the server holds, report, no retry.
          this.unblockRequested = false;
          if (!this.blocked) this.desired = this.confirmed;
          this.apply();
          this.opts.onError?.(err, target);
          return;
        }
        if (this.disposed) return;
        this.confirmed = res.value;
        this.blocked = res.blocked ?? false;
        if (unblock && this.unblockRequested) {
          this.unblockRequested = false;
          if (!this.blocked && this.confirmed) this.desired = true;
        } else if (!this.blocked && this.confirmed !== target && this.desired === target) {
          // Accepted, but the server holds a different value (policy): adopt it.
          this.desired = this.confirmed;
        }
        this.apply();
      }
    } finally {
      this.pumping = false;
      this.generation++;
      this.inflight = null;
      this.emit();
    }
  }

  private apply(): void {
    const on = this.desired && this.confirmed && !this.blocked;
    if (on === this.applied) return;
    this.applied = on;
    this.opts.applyLocal?.(on);
  }

  private emit(): void {
    this.opts.onChange?.(this.snapshot());
  }
}

/**
 * Waits for the server to report a value, using only reads issued AFTER the
 * wait began. Used where confirmation arrives through server state rather
 * than a response: screen-share start and stop, confirmed by the SFU-derived
 * `screen_share_active`. No timers. A wait ends when it is confirmed or
 * aborted (track ended, publisher closed, leave / session end).
 */
export class ServerConfirmation {
  private issued = 0;
  private waiter: { want: boolean; since: number; resolve: () => void; reject: (e: Error) => void } | null = null;

  /** Call immediately before issuing a read; pass the result to observe(). */
  nextRead(): number {
    return ++this.issued;
  }

  /** Feed a server value from the read numbered `readSeq`. */
  observe(value: boolean, readSeq: number): void {
    const w = this.waiter;
    if (!w || readSeq <= w.since || value !== w.want) return;
    this.waiter = null;
    w.resolve();
  }

  /** Resolve once a fresh read reports `want`. One wait at a time (one operation per control). */
  wait(want: boolean): Promise<void> {
    this.abort(new Error('superseded by a newer operation'));
    return new Promise<void>((resolve, reject) => {
      this.waiter = { want, since: this.issued, resolve, reject };
    });
  }

  get waiting(): boolean {
    return this.waiter !== null;
  }

  /** End the current wait with an error. */
  abort(reason: Error): void {
    const w = this.waiter;
    this.waiter = null;
    w?.reject(reason);
  }
}

/**
 * Runs an async task with at most ONE run at a time. A request made while a
 * run is in flight schedules exactly one more run after it. Requests made
 * meanwhile collapse into that one. Each run therefore starts after the
 * previous one finished. Used for authoritative reads, so they can never be
 * applied out of order.
 */
export class SerialTask {
  private running: Promise<void> | null = null;
  private again = false;

  constructor(private readonly task: () => Promise<void>) {}

  run(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      try {
        do {
          this.again = false;
          await this.task();
        } while (this.again);
      } finally {
        this.running = null;
      }
    })();
    return this.running;
  }
}

/** Platform glue for ScreenShareLifecycle (browser: getDisplayMedia + RTCPeerConnection). */
export interface ScreenShareLifecycleDeps<T> {
  /** Ask the user for a capture; rejects when permission is denied or the picker is cancelled. */
  capture(): Promise<T>;
  /** Register the platform's own "Stop sharing" (track `ended`). */
  onEnded(capture: T, cb: () => void): void;
  /** Add the capture to the publisher and renegotiate. */
  publish(capture: T): Promise<void>;
  /** Remove it from the publisher and renegotiate (only if it was published). */
  unpublish(capture: T): Promise<void>;
  /** Stop the capture's tracks (releases the screen). Must not throw. */
  release(capture: T): void;
  /** Identity of the current publisher. A start whose publisher changed is abandoned. */
  context(): unknown;
  /** Issue a fresh authoritative read (it calls observe()). */
  requestRead(): void;
  onChange?: (s: MediaControlSnapshot) => void;
  onError?: (err: unknown, attempted: boolean) => void;
  onLog?: (message: string) => void;
}

/**
 * Screen-share lifecycle on top of MediaStateControl. A start or stop is confirmed
 * by the server-reported `screen_share_active`, observed through fresh reads,
 * never by the click.
 *  * At most one start/stop runs at a time. Rapid clicks coalesce, and the
 *    last click wins.
 *  * At most one capture is held at a time: a start releases any previous
 *    capture first.
 *  * The platform's "Stop sharing" takes the same path as the Stop button.
 *    Pressed during a start, it aborts that start.
 *  * A denied or cancelled permission, a failed renegotiation, a changed
 *    publisher, dispose() (leave / session end) and abort() (publisher closed)
 *    all end the operation, release the capture and clear "pending".
 */
export class ScreenShareLifecycle<T> {
  readonly confirm = new ServerConfirmation();
  readonly control: MediaStateControl;
  private current: T | null = null;
  private published = false;
  private busy = false;
  private disposed = false;

  constructor(private readonly deps: ScreenShareLifecycleDeps<T>) {
    this.control = new MediaStateControl({
      initial: false,
      applyLocal: (on) => {
        // A user stop, or the server reporting that the share ended (e.g. screen
        // permission revoked), while no operation is running.
        if (!on && !this.busy && this.current !== null) {
          this.releaseCurrent().catch((err) => this.deps.onError?.(err, false));
        }
      },
      send: (v) => (v ? this.start() : this.stop()),
      onChange: deps.onChange,
      onError: deps.onError,
    });
  }

  /** The capture currently held (re-added when the publisher is rebuilt). */
  get active(): T | null {
    return this.current;
  }

  snapshot(): MediaControlSnapshot {
    return this.control.snapshot();
  }

  toggle(): Promise<void> {
    return this.control.toggle();
  }

  set(v: boolean): Promise<void> {
    return this.control.set(v);
  }

  /** Read bookkeeping: call before a read, then observe() with its result. */
  beforeRead(): { seq: number; gen: number } {
    return { seq: this.confirm.nextRead(), gen: this.control.currentGeneration };
  }

  observe(serverActive: boolean, read: { seq: number; gen: number }): void {
    this.confirm.observe(serverActive, read.seq);
    this.control.adopt({ value: serverActive }, read.gen);
  }

  /** End a waiting operation (e.g. the publisher connection closed). */
  abort(reason: string): void {
    this.confirm.abort(new Error(reason));
  }

  /** Leave / session end: no further operations; the capture is released. */
  dispose(): void {
    this.disposed = true;
    this.control.dispose();
    this.confirm.abort(new Error('left the session'));
    const c = this.current;
    this.current = null;
    this.published = false;
    if (c !== null) this.deps.release(c);
  }

  private async releaseCurrent(): Promise<void> {
    const c = this.current;
    const wasPublished = this.published;
    this.current = null;
    this.published = false;
    if (c === null) return;
    this.deps.release(c);
    if (wasPublished) await this.deps.unpublish(c);
  }

  private async start(): Promise<MediaServerState> {
    this.busy = true;
    try {
      const ctx = this.deps.context();
      const c = await this.deps.capture();
      if (this.disposed || ctx !== this.deps.context()) {
        this.deps.release(c);
        throw new Error('the session or publisher changed while the screen picker was open — capture released');
      }
      await this.releaseCurrent(); // never two captures
      this.current = c;
      this.deps.onEnded(c, () => {
        if (this.current !== c) return;
        this.deps.onLog?.('platform "Stop sharing" pressed');
        this.confirm.abort(new Error('screen share was stopped from the browser before the server confirmed it'));
        void this.control.set(false);
      });
      try {
        await this.deps.publish(c);
        this.published = true;
        const confirmed = this.confirm.wait(true);
        this.deps.requestRead();
        await confirmed;
      } catch (err) {
        if (this.current === c) await this.releaseCurrent().catch((e) => this.deps.onError?.(e, false));
        throw err;
      }
      return { value: true };
    } finally {
      this.busy = false;
    }
  }

  private async stop(): Promise<MediaServerState> {
    this.busy = true;
    try {
      await this.releaseCurrent();
      const confirmed = this.confirm.wait(false);
      this.deps.requestRead();
      await confirmed;
      return { value: false };
    } finally {
      this.busy = false;
    }
  }
}

// ── Server state of a participant row, per control ─────────────────────────────

/**
 * Microphone: `microphone_enabled`, blocked by a host mute (`is_muted`), a
 * force mute or a revoked microphone permission.
 */
export function microphoneServerState(p: MediaParticipant): MediaServerState {
  return { value: p.microphone_enabled, blocked: p.is_muted || p.force_muted || !p.microphone_permission };
}

/** Camera: `camera_enabled`, blocked by a revoked camera permission. */
export function cameraServerState(p: MediaParticipant): MediaServerState {
  return { value: p.camera_enabled, blocked: !p.camera_permission };
}

/** Screen share: the SFU-derived `screen_share_active` (confirmation for ScreenShareLifecycle). */
export function screenShareServerState(p: MediaParticipant): MediaServerState {
  return { value: p.screen_share_active };
}

/** Host moderation toggle: the participant's `is_muted` (POST …/mute | …/unmute). */
export function hostMuteServerState(p: MediaParticipant): MediaServerState {
  return { value: p.is_muted };
}
