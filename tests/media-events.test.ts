import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { EventsModule, MEDIA_CANONICAL_EVENTS, MEDIA_EVENT_NAMES, MediaEventPayloadMap, MediaRealtimeClient } from '../src/media';

/**
 * Verbatim copy of `AllEvents` in
 * backend/internal/modules/media/service/events.go (same order).
 */
const BACKEND_ALL_EVENTS = [
  'session_started', 'session_updated', 'session_ended', 'session_archived', 'room_empty', 'host_left', 'host_returned',
  'participant_joined', 'participant_left', 'participant_reconnected', 'participant_kicked', 'participant_banned',
  'participant_media_state_changed', 'participant_speaking_changed', 'participant_state_changed', 'participant_role_changed',
  'participant_requested_stage', 'participant_cancelled_request', 'participant_stage_approved', 'participant_stage_rejected',
  'participant_invited_to_stage', 'participant_invite_accepted', 'participant_invite_declined', 'participant_removed_stage',
  'participant_promoted', 'participant_demoted', 'camera_requested', 'microphone_requested', 'screen_requested',
  'camera_permission_granted', 'camera_permission_revoked', 'camera_permission_rejected',
  'microphone_permission_granted', 'microphone_permission_revoked', 'microphone_permission_rejected',
  'screen_permission_granted', 'screen_permission_revoked', 'screen_permission_rejected',
  'screen_share_started', 'screen_share_stopped', 'participant_muted', 'participant_unmuted', 'participant_force_muted',
  'participant_force_mute_cleared', 'participant_video_hidden', 'participant_video_visible', 'participant_pinned',
  'participant_unpinned', 'participant_spotlighted', 'participant_unspotlighted',
  'voice_room.started', 'voice_room.updated', 'voice.participant_joined', 'voice.hand_raised', 'voice.hand_lowered',
  'voice.speaker_promoted', 'voice.speaker_removed', 'voice.muted', 'voice.unmuted', 'voice.host_changed',
  'voice.moderator_added', 'voice.moderator_removed',
  'breakout.created', 'breakout.updated', 'breakout.closed', 'breakout.deleted', 'breakout.participant_joined',
  'breakout.participant_left',
  'waiting.participant_joined', 'waiting.admitted', 'waiting.rejected', 'waiting.banned',
  'attendance.joined', 'attendance.left', 'speaker_queue.updated', 'speaker_queue.promoted', 'speaker_queue.done',
  // F05 opt-in succession
  'succession.offered', 'succession.accepted', 'succession.declined',
  // F06 calling lifecycle
  'call.invited', 'call.accepted', 'call.declined', 'call.missed', 'call.cancelled',
  // F09 recording consent and processing jobs
  'recording.consent_requested', 'recording.consent_updated', 'recording.started', 'recording.stopped',
  'job.created', 'job.state_changed', 'job.done', 'job.failed',
  // F10 viewer leases
  'viewer.lease_expiring',
  // F12 E2EE key announcement
  'e2ee.key_announced', 'e2ee.epoch_changed',
  // F12 RTMP ingest
  'rtmp.source_live', 'rtmp.source_ended',
  // F12 AI pipeline
  'ai.job_requested', 'ai.job_cancelled', 'ai.job_completed', 'ai.job_failed',
  // F12 SIP telephony
  'sip.leg_dialing', 'sip.leg_connected', 'sip.leg_ended',
] as const;

// Compile-time: the payload map has exactly the backend's event names —
// a missing key or an extra key fails `tsc`.
type BackendEvent = (typeof BACKEND_ALL_EVENTS)[number];
type Exact<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const payloadMapIsExact: Exact<keyof MediaEventPayloadMap, BackendEvent> = true;

test('MEDIA_EVENT_NAMES equals backend AllEvents (same names, same order)', () => {
  assert.ok(payloadMapIsExact);
  assert.deepEqual([...MEDIA_EVENT_NAMES], [...BACKEND_ALL_EVENTS]);
  assert.deepEqual([...MEDIA_CANONICAL_EVENTS], [...BACKEND_ALL_EVENTS]);
});

// (compiled to .test-build/tests/) When the SDK is checked out inside the platform monorepo, compare against
// the live Go source as well, so the copy above can never silently go stale.
const GO_EVENTS = resolve(__dirname, '../../../backend/internal/modules/media/service/events.go');
test('backend events.go AllEvents matches (monorepo checkout)', { skip: !existsSync(GO_EVENTS) }, () => {
  const src = readFileSync(GO_EVENTS, 'utf8');
  const consts = new Map<string, string>();
  for (const m of src.matchAll(/^\s*(Ev\w+)\s*=\s*"([^"]+)"/gm)) consts.set(m[1], m[2]);
  const block = src.slice(src.indexOf('var AllEvents = []string{'));
  const body = block.slice(block.indexOf('{') + 1, block.indexOf('}'));
  const names = body.split(/[\s,]+/).filter(Boolean).map((id) => {
    const v = consts.get(id);
    assert.ok(v, `unknown constant ${id}`);
    return v;
  });
  assert.deepEqual(names, [...BACKEND_ALL_EVENTS]);
});

test('convenience subscriptions cover exactly the backend AllEvents', () => {
  const subscribed = new Set<string>();
  const fakeRealtime = {
    on: (_sessionId: string, event: string) => {
      subscribed.add(event);
      return () => undefined;
    },
    subscribe: () => () => undefined,
    disconnect: () => undefined,
  } as unknown as MediaRealtimeClient;
  const events = new EventsModule(fakeRealtime);
  const helpers = Object.getOwnPropertyNames(EventsModule.prototype).filter((n) => /^on[A-Z]/.test(n) && n !== 'onAny');
  for (const name of helpers) {
    (events as unknown as Record<string, (s: string, h: () => void) => () => void>)[name]('sess-1', () => undefined);
  }
  assert.deepEqual([...subscribed].sort(), [...BACKEND_ALL_EVENTS].sort());
});

test('typed on() only delivers the requested event from the media.<sessionId> channel', () => {
  const realtime = new MediaRealtimeClient({} as never);
  // Avoid opening a socket: pretend we are already connected.
  (realtime as unknown as { ensureSubscribed: () => Promise<void> }).ensureSubscribed = () => Promise.resolve();
  const got: unknown[] = [];
  realtime.on('sess-1', 'participant_joined', (p) => got.push(p.participant_id));
  realtime.dispatch('media.sess-1', { event: 'participant_left', data: { participant_id: 'x' } });
  realtime.dispatch('media.sess-2', { event: 'participant_joined', data: { participant_id: 'y' } });
  realtime.dispatch('media.sess-1', { event: 'participant_joined', data: { participant_id: 'z' } });
  assert.deepEqual(got, ['z']);
});
