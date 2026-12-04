// Behavioural tests for the media-state control lifecycle (src/media/controls.ts).
// The Dart twin has the same scenarios (superso_flutter_sdk/test/media_state_control_test.dart).
// Fake servers resolve requests by hand, so ordering is deterministic.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MediaStateControl, ScreenShareLifecycle, SerialTask, ServerConfirmation } from '../src/media';
import type { MediaParticipant, MediaServerState } from '../src/media';
import { cameraServerState, hostMuteServerState, microphoneServerState, screenShareServerState } from '../src/media';

const flush = () => new Promise((r) => setTimeout(r, 0));
const last = <T>(xs: readonly T[]): T => xs[xs.length - 1];

interface Req { value: boolean; resolve: (s: MediaServerState) => void; reject: (e: unknown) => void }

function harness(initial = true) {
  const requests: Req[] = [];
  const local: boolean[] = [];
  const errors: unknown[] = [];
  let inflight = 0;
  let maxInflight = 0;
  const control = new MediaStateControl({
    initial,
    applyLocal: (on) => local.push(on),
    send: (value) =>
      new Promise<MediaServerState>((resolve, reject) => {
        inflight++;
        maxInflight = Math.max(maxInflight, inflight);
        requests.push({
          value,
          resolve: (s) => { inflight--; resolve(s); },
          reject: (e) => { inflight--; reject(e); },
        });
      }),
    onError: (e) => errors.push(e),
  });
  return { control, requests, local, errors, get maxInflight() { return maxInflight; } };
}
const ok = (value: boolean, blocked = false): MediaServerState => ({ value, blocked });

// ── self microphone / camera ────────────────────────────────────────────────

test('switching OFF: local effect immediate, "pending" until the server confirms', async () => {
  const h = harness(true);
  const done = h.control.toggle();
  assert.equal(h.requests.length, 1);
  assert.equal(h.requests[0].value, false);
  assert.deepEqual(h.local, [false], 'stops transmitting at once (fail-safe direction)');
  assert.equal(h.control.snapshot().pending, true);
  assert.equal(h.control.snapshot().confirmed, true, 'not claimed before confirmation');
  h.requests[0].resolve(ok(false));
  await done;
  assert.deepEqual(h.control.snapshot(), { desired: false, preference: false, confirmed: false, blocked: false, pending: false });
});

test('switching ON: the local track is enabled only AFTER the server confirms', async () => {
  const h = harness(false);
  const done = h.control.toggle();
  assert.deepEqual(h.local, [], 'nothing transmitted before confirmation');
  assert.equal(h.control.snapshot().desired, true);
  assert.equal(h.control.snapshot().pending, true);
  h.requests[0].resolve(ok(true));
  await done;
  assert.deepEqual(h.local, [true]);
});

test('ON→OFF→ON→OFF clicked rapidly: one request in flight, final state = last click', async () => {
  const h = harness(true);
  void h.control.toggle(); // OFF
  void h.control.toggle(); // ON  (coalesced)
  void h.control.toggle(); // OFF (coalesced)
  assert.equal(h.requests.length, 1, 'later clicks wait for the in-flight request');
  h.requests[0].resolve(ok(false));
  await flush();
  assert.equal(h.requests.length, 1, 'desired already equals confirmed: no follow-up');
  assert.deepEqual(h.control.snapshot(), { desired: false, preference: false, confirmed: false, blocked: false, pending: false });
  assert.equal(h.maxInflight, 1);
});

test('ON→OFF→ON: the follow-up request carries the latest intent; responses cannot reorder', async () => {
  const h = harness(true);
  void h.control.toggle(); // OFF
  void h.control.toggle(); // ON
  h.requests[0].resolve(ok(false));
  await flush();
  assert.equal(h.requests.length, 2);
  assert.equal(h.requests[1].value, true);
  assert.equal(h.control.snapshot().pending, true);
  h.requests[1].resolve(ok(true));
  await flush();
  assert.deepEqual(h.control.snapshot(), { desired: true, preference: true, confirmed: true, blocked: false, pending: false });
  assert.equal(last(h.local), true);
  assert.equal(h.maxInflight, 1);
});

test('20 alternating clicks converge on the last click with at most one request in flight', async () => {
  const h = harness(true);
  for (let i = 0; i < 20; i++) void h.control.toggle(); // even count → back to ON
  while (h.control.snapshot().pending) {
    const r = last(h.requests)!;
    r.resolve(ok(r.value));
    await flush();
  }
  assert.equal(h.control.snapshot().desired, true);
  assert.equal(h.control.snapshot().confirmed, true);
  assert.equal(h.maxInflight, 1);
  assert.ok(h.requests.length <= 2, `coalesced into ${h.requests.length} request(s)`);
});

test('failed request: reverts to the server value, reports, does not retry, pending clears', async () => {
  const h = harness(true);
  const done = h.control.toggle();
  h.requests[0].reject(Object.assign(new Error('fetch failed'), { code: 'NETWORK_ERROR' }));
  await done;
  assert.deepEqual(h.control.snapshot(), { desired: true, preference: true, confirmed: true, blocked: false, pending: false });
  assert.deepEqual(h.local, [false, true], 'local track restored to the server value');
  assert.equal(h.errors.length, 1);
  await flush();
  assert.equal(h.requests.length, 1, 'no automatic retry');
  void h.control.toggle();
  assert.equal(h.requests.length, 2, 'the next click works');
});

test('server accepts but holds a different value: the control adopts it', async () => {
  const h = harness(false);
  const done = h.control.set(true);
  h.requests[0].resolve(ok(false));
  await done;
  assert.equal(h.control.snapshot().desired, false);
  assert.equal(h.requests.length, 1, 'no fight with the server');
});

test('stale read (issued before a request settled) is ignored; a fresh read is adopted', async () => {
  const h = harness(true);
  const staleGen = h.control.currentGeneration;
  const done = h.control.toggle();
  h.requests[0].resolve(ok(false));
  await done;
  h.control.adopt(ok(true), staleGen);
  assert.equal(h.control.snapshot().desired, false, 'stale read did not undo the change');
  h.control.adopt(ok(true), h.control.currentGeneration);
  assert.equal(h.control.snapshot().desired, true, 'fresh read adopted (e.g. another tab)');
});

test('reads are ignored while a request is in flight', async () => {
  const h = harness(true);
  void h.control.toggle();
  h.control.adopt(ok(true, true), h.control.currentGeneration);
  assert.equal(h.control.snapshot().blocked, false);
  h.requests[0].resolve(ok(false));
  await flush();
});

test('dispose (leave / session end / disconnect): pending clears, nothing more is sent', async () => {
  const h = harness(true);
  const done = h.control.toggle();
  void h.control.toggle();
  h.control.dispose();
  h.requests[0].reject(new Error('session ended'));
  await done;
  assert.equal(h.control.snapshot().pending, false);
  assert.equal(h.errors.length, 0, 'teardown is not an error');
  void h.control.toggle();
  h.control.adopt(ok(false), h.control.currentGeneration);
  assert.equal(h.requests.length, 1);
});

test('set() to the held value: no request, never stuck pending', async () => {
  const h = harness(true);
  await h.control.set(true);
  assert.equal(h.requests.length, 0);
  assert.equal(h.control.snapshot().pending, false);
});

// ── host moderation as seen by the participant ──────────────────────────────

/** A muted participant row as the server reports it after POST …/mute. */
const hostMuted = ok(false, true);

test('host mute: local mic stops at once, nothing is sent, the preference is kept', () => {
  const h = harness(true);
  h.control.adopt(hostMuted, h.control.currentGeneration);
  assert.deepEqual(h.local, [false]);
  assert.equal(h.requests.length, 0, 'never fights the host');
  assert.deepEqual(h.control.snapshot(), { desired: false, preference: true, confirmed: false, blocked: true, pending: false });
});

test('host unmute restores a microphone that was ON before the host mute (one PATCH, enabled after confirmation)', async () => {
  const h = harness(true);
  h.control.adopt(hostMuted, h.control.currentGeneration);
  // POST …/unmute leaves microphone_enabled=false (the server never turns a mic on).
  h.control.adopt(ok(false, false), h.control.currentGeneration);
  assert.equal(h.requests.length, 1, 'the participant re-asserts its own preference');
  assert.equal(h.requests[0].value, true);
  assert.deepEqual(h.local, [false], 'still silent until the server accepts');
  h.requests[0].resolve(ok(true));
  await flush();
  assert.deepEqual(h.local, [false, true]);
  assert.deepEqual(h.control.snapshot(), { desired: true, preference: true, confirmed: true, blocked: false, pending: false });
});

test('a self-muted participant stays muted after the host mute is lifted', async () => {
  const h = harness(true);
  const done = h.control.toggle(); // self-mute
  h.requests[0].resolve(ok(false));
  await done;
  h.control.adopt(hostMuted, h.control.currentGeneration);
  h.control.adopt(ok(false, false), h.control.currentGeneration);
  assert.equal(h.requests.length, 1, 'no request: nothing to restore');
  assert.deepEqual(h.local, [false]);
  assert.equal(h.control.snapshot().desired, false);
});

test('participant clicks Unmute while host-muted: an explicit request; local stays silent until accepted', async () => {
  const h = harness(true);
  h.control.adopt(hostMuted, h.control.currentGeneration);
  const done = h.control.toggle();
  assert.equal(h.requests.length, 1);
  assert.equal(h.requests[0].value, true);
  assert.deepEqual(h.local, [false], 'the UI click alone never enables the track');
  assert.equal(h.control.snapshot().pending, true);
  h.requests[0].resolve(ok(true, false)); // allow_self_unmute: the server cleared is_muted
  await done;
  assert.deepEqual(h.local, [false, true]);
  assert.equal(h.control.snapshot().blocked, false);
});

test('self-unmute refused while force-muted (403): still muted, error shown, preference kept, no retry', async () => {
  const h = harness(true);
  h.control.adopt(hostMuted, h.control.currentGeneration);
  const done = h.control.toggle();
  h.requests[0].reject(Object.assign(new Error('microphone is force-muted by a moderator'), { code: 'MEDIA_FORBIDDEN', status: 403 }));
  await done;
  assert.equal(h.errors.length, 1);
  assert.deepEqual(h.control.snapshot(), { desired: false, preference: true, confirmed: false, blocked: true, pending: false });
  assert.deepEqual(h.local, [false]);
  await flush();
  assert.equal(h.requests.length, 1, 'no retry');
  // When the host later clears the restriction, the preference comes back.
  h.control.adopt(ok(false, false), h.control.currentGeneration);
  assert.equal(h.requests.length, 2);
});

test('host mute/unmute repeated: the participant converges on each authoritative state', async () => {
  const h = harness(true);
  for (let i = 0; i < 3; i++) {
    h.control.adopt(hostMuted, h.control.currentGeneration);
    assert.equal(last(h.local), false, `cycle ${i}: muted`);
    h.control.adopt(ok(false, false), h.control.currentGeneration);
    last(h.requests)!.resolve(ok(true));
    await flush();
    assert.equal(last(h.local), true, `cycle ${i}: restored`);
  }
  assert.equal(h.requests.length, 3);
});

test('a read issued before the participant\'s own request settled cannot re-impose an old host mute', async () => {
  const h = harness(true);
  h.control.adopt(hostMuted, h.control.currentGeneration);
  const before = h.control.currentGeneration;
  const done = h.control.toggle(); // explicit self-unmute
  h.requests[0].resolve(ok(true, false));
  await done;
  h.control.adopt(hostMuted, before); // a slow read from before the unmute
  assert.equal(h.control.snapshot().blocked, false);
  assert.equal(last(h.local), true);
});

// ── host's moderation toggle (value = server is_muted) ──────────────────────

test('host toggle: "muting…" until confirmed; rapid mute/unmute coalesce; final state wins', async () => {
  const h = harness(false); // not muted
  void h.control.toggle(); // mute
  void h.control.toggle(); // unmute
  void h.control.toggle(); // mute
  assert.equal(h.requests.length, 1);
  assert.equal(h.control.snapshot().pending, true);
  assert.equal(h.control.snapshot().desired, true);
  h.requests[0].resolve(ok(true));
  await flush();
  assert.equal(h.requests.length, 1, 'already at the final intent');
  assert.equal(h.control.snapshot().confirmed, true);
  assert.equal(h.control.snapshot().pending, false);
});

test('host unmute refused (409 force-muted): reverts to "muted" and reports the error', async () => {
  const h = harness(true); // muted
  const done = h.control.toggle();
  h.requests[0].reject(Object.assign(new Error('participant is force-muted; clear the force mute first'), { code: 'MEDIA_INVALID_STATE', status: 409 }));
  await done;
  assert.equal(h.control.snapshot().desired, true);
  assert.equal(h.control.snapshot().pending, false);
  assert.equal(h.errors.length, 1);
});

// ── SerialTask: authoritative reads never overlap ───────────────────────────

test('SerialTask: one read at a time; requests during a read collapse into exactly one more', async () => {
  let running = 0;
  let maxRunning = 0;
  let runs = 0;
  const gates: (() => void)[] = [];
  const t = new SerialTask(async () => {
    running++;
    runs++;
    maxRunning = Math.max(maxRunning, running);
    await new Promise<void>((r) => gates.push(r));
    running--;
  });
  const first = t.run();
  void t.run();
  void t.run();
  void t.run();
  assert.equal(runs, 1);
  gates.shift()!();
  await flush();
  assert.equal(runs, 2, 'exactly one follow-up');
  gates.shift()!();
  await first;
  assert.equal(runs, 2);
  assert.equal(maxRunning, 1);
});

// ── ServerConfirmation ──────────────────────────────────────────────────────

test('ServerConfirmation: only reads issued after the wait began can confirm', async () => {
  const c = new ServerConfirmation();
  const stale = c.nextRead();
  let done = false;
  const p = c.wait(true).then(() => (done = true));
  c.observe(true, stale);
  await flush();
  assert.equal(done, false, 'a read issued before the wait is stale');
  const fresh = c.nextRead();
  c.observe(false, fresh);
  await flush();
  assert.equal(done, false, 'wrong value');
  c.observe(true, c.nextRead());
  await p;
  assert.equal(done, true);
});

test('ServerConfirmation: abort rejects the wait', async () => {
  const c = new ServerConfirmation();
  const p = c.wait(false);
  c.abort(new Error('publisher closed'));
  await assert.rejects(p, /publisher closed/);
  assert.equal(c.waiting, false);
});

// ── screen share lifecycle ──────────────────────────────────────────────────

interface FakeCapture { id: number; ended?: () => void; released: boolean; published: boolean }

function screenHarness() {
  let next = 0;
  let serverActive = false;
  let context: object = {};
  const captures: FakeCapture[] = [];
  const pickers: { resolve: (c: FakeCapture) => void; reject: (e: unknown) => void }[] = [];
  const errors: unknown[] = [];
  const labels: string[] = [];
  let publishFails: Error | null = null;
  let readRequests = 0;
  const share = new ScreenShareLifecycle<FakeCapture>({
    capture: () =>
      new Promise<FakeCapture>((resolve, reject) => {
        pickers.push({
          resolve: (c) => resolve(c),
          reject,
        });
      }),
    onEnded: (c, cb) => (c.ended = cb),
    publish: async (c) => {
      if (publishFails) throw publishFails;
      c.published = true;
    },
    unpublish: async (c) => {
      c.published = false;
    },
    release: (c) => (c.released = true),
    context: () => context,
    requestRead: () => readRequests++,
    onChange: (s) => labels.push(s.pending ? (s.desired ? 'Starting…' : 'Stopping…') : s.desired ? 'Stop' : 'Start'),
    onError: (e) => errors.push(e),
  });
  const live = () => captures.filter((c) => !c.released).length;
  return {
    share,
    errors,
    labels,
    pickers,
    captures,
    live,
    get readRequests() { return readRequests; },
    set publishFails(e: Error | null) { publishFails = e; },
    changeContext: () => (context = {}),
    /** The user picks a window in the browser picker. */
    pick: () => {
      const c: FakeCapture = { id: ++next, released: false, published: false };
      captures.push(c);
      pickers.shift()!.resolve(c);
      return c;
    },
    deny: () => pickers.shift()!.reject(Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' })),
    /** The SFU starts/ends the screen track: the server flag changes; a fresh read observes it. */
    server: (active: boolean) => {
      serverActive = active;
      share.observe(serverActive, share.beforeRead());
    },
  };
}

test('screen share Start → Stop → Start → Stop: pending until the server confirms, one capture at most', async () => {
  const h = screenHarness();
  for (let i = 0; i < 2; i++) {
    void h.share.toggle();
    assert.equal(last(h.labels), 'Starting…');
    const cap = h.pick();
    await flush();
    assert.equal(cap.published, true);
    assert.equal(h.share.snapshot().pending, true, `cycle ${i}: not claimed before the server confirms`);
    h.server(true);
    await flush();
    assert.equal(last(h.labels), 'Stop');
    assert.equal(h.share.snapshot().confirmed, true);
    assert.equal(h.live(), 1);
    void h.share.toggle();
    assert.equal(last(h.labels), 'Stopping…');
    await flush();
    assert.equal(cap.released, true, 'released immediately on Stop');
    assert.equal(cap.published, false);
    h.server(false);
    await flush();
    assert.equal(last(h.labels), 'Start');
    assert.equal(h.live(), 0);
  }
  assert.equal(h.errors.length, 0);
});

test('browser-native "Stop sharing" after the share is confirmed: same path as the Stop button', async () => {
  const h = screenHarness();
  void h.share.toggle();
  const cap = h.pick();
  await flush();
  h.server(true);
  await flush();
  cap.ended!();
  assert.equal(last(h.labels), 'Stopping…');
  await flush();
  assert.equal(cap.released, true);
  h.server(false);
  await flush();
  assert.equal(h.share.snapshot().pending, false);
  assert.equal(h.share.snapshot().confirmed, false);
  assert.equal(h.errors.length, 0);
});

test('browser-native "Stop sharing" during startup: start aborted, capture released, pending clears', async () => {
  const h = screenHarness();
  const done = h.share.toggle();
  const cap = h.pick();
  await flush();
  cap.ended!();
  await done;
  await flush();
  assert.equal(cap.released, true);
  assert.equal(h.share.snapshot().pending, false);
  assert.equal(h.share.snapshot().desired, false);
  assert.equal(h.errors.length, 1, 'reported: the start did not complete');
});

test('permission denied / picker cancelled: no share, error reported, pending clears', async () => {
  const h = screenHarness();
  const done = h.share.toggle();
  h.deny();
  await done;
  assert.equal(h.share.snapshot().pending, false);
  assert.equal(h.share.snapshot().desired, false);
  assert.equal(h.errors.length, 1);
  assert.equal(h.captures.length, 0);
});

test('leaving while the picker is open: the late capture is released, no error, pending clears', async () => {
  const h = screenHarness();
  const done = h.share.toggle();
  h.share.dispose();
  const cap = h.pick();
  await done;
  assert.equal(cap.released, true);
  assert.equal(cap.published, false, 'never published after leave');
  assert.equal(h.share.snapshot().pending, false);
  assert.equal(h.errors.length, 0);
});

test('leaving while waiting for the server: capture released, pending clears', async () => {
  const h = screenHarness();
  const done = h.share.toggle();
  const cap = h.pick();
  await flush();
  h.share.dispose();
  await done;
  assert.equal(cap.released, true);
  assert.equal(h.share.snapshot().pending, false);
});

test('publisher replaced while the picker is open: capture released and the start fails', async () => {
  const h = screenHarness();
  const done = h.share.toggle();
  h.changeContext();
  const cap = h.pick();
  await done;
  assert.equal(cap.released, true);
  assert.equal(cap.published, false);
  assert.equal(h.errors.length, 1);
});

test('renegotiation failure: capture released, error reported, pending clears', async () => {
  const h = screenHarness();
  h.publishFails = new Error('publisher connection closed');
  const done = h.share.toggle();
  const cap = h.pick();
  await done;
  assert.equal(cap.released, true);
  assert.equal(h.share.snapshot().pending, false);
  assert.equal(h.errors.length, 1);
});

test('publisher closed while waiting for confirmation (abort): capture released, pending clears', async () => {
  const h = screenHarness();
  const done = h.share.toggle();
  const cap = h.pick();
  await flush();
  h.share.abort('publisher PeerConnection failed');
  await done;
  assert.equal(cap.released, true);
  assert.equal(h.share.snapshot().pending, false);
});

test('rapid Start/Stop/Start/Stop while the picker is open: one operation at a time, final = stopped, no duplicate capture', async () => {
  const h = screenHarness();
  void h.share.toggle(); // start
  void h.share.toggle(); // stop
  void h.share.toggle(); // start
  void h.share.toggle(); // stop
  assert.equal(h.pickers.length, 1, 'one picker, not four');
  const cap = h.pick();
  await flush();
  h.server(true);
  await flush();
  // The start is confirmed, then the coalesced Stop runs.
  assert.equal(last(h.labels), 'Stopping…');
  assert.equal(cap.released, true);
  h.server(false);
  await flush();
  assert.equal(h.share.snapshot().pending, false);
  assert.equal(h.share.snapshot().confirmed, false);
  assert.equal(h.captures.length, 1);
  assert.equal(h.live(), 0);
});

test('a stale read showing the old share cannot confirm a new start', async () => {
  const h = screenHarness();
  void h.share.toggle();
  const stale = h.share.beforeRead(); // issued before the track exists
  h.pick();
  await flush();
  h.share.observe(true, stale);
  await flush();
  assert.equal(h.share.snapshot().pending, true, 'still waiting');
  h.server(true);
  await flush();
  assert.equal(h.share.snapshot().pending, false);
});

test('server reports the share ended (e.g. permission revoked) while idle: the local capture is released', async () => {
  const h = screenHarness();
  void h.share.toggle();
  const cap = h.pick();
  await flush();
  h.server(true);
  await flush();
  h.server(false);
  await flush();
  assert.equal(cap.released, true);
  assert.equal(h.share.snapshot().desired, false);
});

// ── participant row → server state mappers ─────────────────────────────────

test('state mappers: host mute / force mute / revoked permission block the microphone; is_muted drives the host toggle', () => {
  const row = (o: Partial<MediaParticipant>) => ({
    microphone_enabled: true, camera_enabled: true, screen_share_active: false,
    is_muted: false, force_muted: false, microphone_permission: true, camera_permission: true, ...o,
  }) as MediaParticipant;
  assert.deepEqual(microphoneServerState(row({})), { value: true, blocked: false });
  assert.deepEqual(microphoneServerState(row({ is_muted: true, microphone_enabled: false })), { value: false, blocked: true });
  assert.deepEqual(microphoneServerState(row({ force_muted: true })), { value: true, blocked: true });
  assert.deepEqual(microphoneServerState(row({ microphone_permission: false })), { value: true, blocked: true });
  assert.deepEqual(cameraServerState(row({ camera_permission: false })), { value: true, blocked: true });
  assert.deepEqual(screenShareServerState(row({ screen_share_active: true })), { value: true });
  assert.deepEqual(hostMuteServerState(row({ is_muted: true })), { value: true });
});

test('send() that throws synchronously (e.g. "Sign in first"): error reported, never stuck pending', async () => {
  const errors: unknown[] = [];
  const states: boolean[] = [];
  const c = new MediaStateControl({
    initial: true,
    send: () => { throw new Error('Sign in first.'); },
    onError: (e) => errors.push(e),
    onChange: (s) => states.push(s.pending),
  });
  await c.toggle();
  assert.equal(errors.length, 1);
  assert.equal(c.snapshot().pending, false, 'pending cleared');
  assert.equal(c.snapshot().desired, true, 'reverted to the server value');
  assert.equal(states[states.length - 1], false, 'last rendered state is not pending');
});
