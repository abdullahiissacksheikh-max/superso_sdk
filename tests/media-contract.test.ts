import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { platformSource } from './platform-source';
import { resolve } from 'node:path';
import { test } from 'node:test';
import {
  HostAuthorizationError,
  MEDIA_PARTICIPANT_TOKEN_HEADER,
  MediaError,
  MediaModule,
  ModerationError,
  ParticipantError,
  SessionAccessError,
  VoiceRoomError,
  mediaErrorCode,
} from '../src/media';
import { PermissionError } from '../src/errors';
import { API_KEY, BASE_URL, USER_JWT, mockFetch, newMedia } from './helpers';

const S = 'sess-1';
const P = 'part-1';
const R = 'room-1';
const B = 'brk-1';
const E = 'entry-1';
const PTOK = 'ptok-stored';
const FAR = '2999-01-01T00:00:00Z';

/**
 * One public Media method ↔ one backend route (`api/routes.go`, SDK router
 * `/v1/media`). `auth`: R/W/D API-key scope, U end-user JWT, H privileged
 * participant, P participant proof (X-Media-Participant-Token).
 */
export interface ContractCase {
  id: string;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  auth: string;
  query?: Record<string, string>;
  /** Expected JSON body; `undefined` → no body is sent. */
  body?: unknown;
  /** The stored participant token must be sent as `X-Media-Participant-Token`. */
  proof?: boolean;
  data?: unknown;
  call: (m: MediaModule) => Promise<unknown>;
}

const sp = (suffix = '') => `/media/sessions/${S}${suffix}`;
const spp = (suffix = '') => `/media/sessions/${S}/participants/${P}${suffix}`;
const vr = (suffix = '') => `/media/voice-rooms/${R}${suffix}`;

const joinData = (sid: string) => ({
  participant: { id: P, session_id: sid },
  participant_token: 'ptok-new',
  participant_token_expires_at: FAR,
  admission: 'admitted',
  ice_servers: null,
  media_constraints: {},
  signal_path: '/v1/media/signal',
});

const MODERATION: Record<string, string> = {
  approveCamera: 'approve-camera',
  rejectCamera: 'reject-camera',
  revokeCamera: 'revoke-camera',
  approveMicrophone: 'approve-microphone',
  rejectMicrophone: 'reject-microphone',
  revokeMicrophone: 'revoke-microphone',
  approveScreen: 'approve-screen',
  rejectScreen: 'reject-screen',
  revokeScreen: 'revoke-screen',
  mute: 'mute',
  unmute: 'unmute',
  forceMute: 'force-mute',
  clearForceMute: 'clear-force-mute',
  hideVideo: 'hide-video',
  showVideo: 'show-video',
  pin: 'pin',
  unpin: 'unpin',
  spotlight: 'spotlight',
  unspotlight: 'unspotlight',
  approveStageRequest: 'approve-stage',
  rejectStageRequest: 'reject-stage',
  inviteToStage: 'invite-to-stage',
  removeFromStage: 'remove-from-stage',
  promote: 'promote',
  demote: 'demote',
  kick: 'kick',
  ban: 'ban',
};

const SELF_WITH_REASON: Record<string, string> = {
  requestStage: 'request-stage',
  requestCamera: 'request-camera',
  requestMicrophone: 'request-microphone',
  requestScreen: 'request-screen',
};
const SELF_NO_BODY: Record<string, string> = {
  cancelStageRequest: 'cancel-stage-request',
  acceptStageInvite: 'accept-stage-invite',
  declineStageInvite: 'decline-stage-invite',
  stopScreenShare: 'stop-screen-share',
  // F05 opt-in succession
  acceptSuccession: 'accept-succession',
  declineSuccession: 'decline-succession',
  acceptCall: 'accept-call',
  declineCall: 'decline-call',
};
const VOICE_HOST: Record<string, string> = {
  promote: 'promote',
  demote: 'demote',
  mute: 'mute',
  unmute: 'unmute',
  acceptHand: 'accept-hand',
  rejectHand: 'reject-hand',
  addModerator: 'add-moderator',
  removeModerator: 'remove-moderator',
};

type Callable = Record<string, (...args: unknown[]) => Promise<unknown>>;
const fn = (m: MediaModule, mod: keyof MediaModule, name: string) => (m[mod] as unknown as Callable)[name].bind(m[mod]);

export const CASES: ContractCase[] = [
  // ── Project level
  { id: 'analytics.overview', method: 'GET', path: '/media/overview', auth: 'R', call: (m) => m.analytics.overview() },
  { id: 'usage.get', method: 'GET', path: '/media/usage', auth: 'R', query: { days: '7' }, call: (m) => m.usage.get(7) },
  { id: 'settings.get', method: 'GET', path: '/media/settings', auth: 'R', call: (m) => m.settings.get() },
  {
    id: 'settings.update',
    method: 'PUT',
    path: '/media/settings',
    auth: 'D (delete-scope server key)',
    body: { moderation_enabled: false, max_sessions: 3 },
    call: (m) => m.settings.update({ moderation_enabled: false, max_sessions: 3 }),
  },
  // F04 — capability discovery
  { id: 'settings.getCapabilities', method: 'GET', path: '/media/capabilities', auth: 'R', call: (m) => m.settings.getCapabilities() },
  // F11 — regional scaling
  { id: 'settings.listRegions', method: 'GET', path: '/media/regions', auth: 'R', call: (m) => m.settings.listRegions() },
  {
    id: 'participants.list',
    method: 'GET',
    path: '/media/participants',
    auth: 'R',
    query: { status: 'joined', publishers_only: 'true', is_publisher: 'false', voice_role: 'speaker', limit: '10', offset: '5' },
    call: (m) => m.participants.list({ status: 'joined', publishers_only: true, is_publisher: false, voice_role: 'speaker', limit: 10, offset: 5 }),
  },
  { id: 'participants.get', method: 'GET', path: `/media/participants/${P}`, auth: 'R', call: (m) => m.participants.get(P) },
  {
    id: 'telemetry.push',
    method: 'PATCH',
    path: `/media/participants/${P}/telemetry`,
    auth: 'W, P',
    proof: true,
    body: { rtt_ms: 40, packet_loss_pct: 0.5 },
    call: (m) => m.telemetry.push(P, { rtt_ms: 40, packet_loss_pct: 0.5 }),
  },

  // ── Sessions
  {
    id: 'sessions.list',
    method: 'GET',
    path: '/media/sessions',
    auth: 'R',
    query: { status: 'live', voice_room: 'false', limit: '20' },
    call: (m) => m.sessions.list({ status: 'live', voice_room: false, limit: 20 }),
  },
  {
    id: 'sessions.create',
    method: 'POST',
    path: '/media/sessions',
    auth: 'W, U?',
    body: { title: 'Standup', waiting_room: true, host_user_id: 'u-1' },
    call: (m) => m.sessions.create({ title: 'Standup', waiting_room: true, host_user_id: 'u-1' }),
  },
  {
    id: 'sessions.resolveJoinToken',
    method: 'GET',
    path: '/media/sessions/by-join-token',
    auth: 'R',
    query: { join_token: 'jt' },
    call: (m) => m.sessions.resolveJoinToken('jt'),
  },
  { id: 'sessions.get', method: 'GET', path: sp(), auth: 'R', call: (m) => m.sessions.get(S) },
  {
    id: 'sessions.update',
    method: 'PATCH',
    path: sp(),
    auth: 'W, U, H',
    body: { room_locked: true, title: 'New' },
    call: (m) => m.sessions.update(S, { room_locked: true, title: 'New' }),
  },
  { id: 'sessions.start', method: 'POST', path: sp('/start'), auth: 'W (+owner/host U when owned)', call: (m) => m.sessions.start(S) },
  { id: 'sessions.end', method: 'POST', path: sp('/end'), auth: 'W, U, H', call: (m) => m.sessions.end(S) },
  { id: 'sessions.delete', method: 'DELETE', path: sp(), auth: 'W, U, H', call: (m) => m.sessions.delete(S) },
  {
    id: 'sessions.join',
    method: 'POST',
    path: sp('/join'),
    auth: 'W, U?',
    body: { display_name: 'Ada', participant_token: PTOK },
    data: joinData(S),
    call: (m) => m.sessions.join(S, { display_name: 'Ada' }),
  },
  {
    id: 'sessions.participants',
    method: 'GET',
    path: sp('/participants'),
    auth: 'R',
    query: { publishers_only: 'true', limit: '50' },
    call: (m) => m.sessions.participants(S, { publishers_only: true, limit: 50 }),
  },
  { id: 'sessions.getParticipant', method: 'GET', path: spp(), auth: 'R', call: (m) => m.sessions.getParticipant(S, P) },
  { id: 'sessions.timeline', method: 'GET', path: sp('/timeline'), auth: 'R', query: { limit: '5' }, call: (m) => m.sessions.timeline(S, { limit: 5 }) },
  { id: 'sessions.tracks', method: 'GET', path: sp('/tracks'), auth: 'R', query: { offset: '2' }, call: (m) => m.sessions.tracks(S, { offset: 2 }) },

  // ── F08 Placement
  { id: 'sessions.getPlacement', method: 'GET', path: sp('/placement'), auth: 'R', call: (m) => m.sessions.getPlacement(S) },

  // ── F09 Consent + Jobs
  {
    id: 'sessions.setConsent', method: 'PUT', path: sp('/consent'), proof: true, auth: 'W',
    body: { consent_state: 'granted', scope: ['audio', 'video'] },
    call: (m) => m.sessions.setConsent(S, { consent_state: 'granted', scope: ['audio', 'video'] }),
  },
  { id: 'sessions.getConsent', method: 'GET', path: sp('/consent'), proof: true, auth: 'R', call: (m) => m.sessions.getConsent(S) },
  {
    id: 'sessions.createJob', method: 'POST', path: sp('/jobs'), auth: 'W',
    body: { job_type: 'record_composite' },
    call: (m) => m.sessions.createJob(S, { job_type: 'record_composite' }),
  },
  { id: 'sessions.listJobs', method: 'GET', path: sp('/jobs'), auth: 'R', call: (m) => m.sessions.listJobs(S) },
  { id: 'sessions.getJob', method: 'GET', path: sp('/jobs/job-1'), auth: 'R', call: (m) => m.sessions.getJob(S, 'job-1') },
  { id: 'sessions.cancelJob', method: 'POST', path: sp('/jobs/job-1/cancel'), auth: 'W', body: {}, call: (m) => m.sessions.cancelJob(S, 'job-1') },
  { id: 'sessions.deleteJob', method: 'DELETE', path: sp('/jobs/job-1'), auth: 'D', call: (m) => m.sessions.deleteJob(S, 'job-1') },

  { id: 'sessions.startRecording', method: 'POST', path: sp('/recording/start'), auth: 'W', body: {}, proof: true, call: (m) => m.sessions.startRecording(S) },
  { id: 'sessions.pauseRecording', method: 'POST', path: sp('/recording/pause'), auth: 'W', body: {}, proof: true, call: (m) => m.sessions.pauseRecording(S) },
  { id: 'sessions.resumeRecording', method: 'POST', path: sp('/recording/resume'), auth: 'W', body: {}, proof: true, call: (m) => m.sessions.resumeRecording(S) },
  { id: 'sessions.stopRecording', method: 'POST', path: sp('/recording/stop'), auth: 'W', body: {}, proof: true, call: (m) => m.sessions.stopRecording(S) },
  { id: 'sessions.recordingStatus', method: 'GET', path: sp('/recording'), auth: 'R', proof: true, call: (m) => m.sessions.recordingStatus(S) },

  // ── F10 Viewer leases
  {
    id: 'sessions.issueViewerLease', method: 'POST', path: sp('/leases'), proof: true, auth: 'W',
    body: { delivery_type: 'hls' },
    call: (m) => m.sessions.issueViewerLease(S, { delivery_type: 'hls' }),
  },
  { id: 'sessions.renewViewerLease', method: 'POST', path: '/media/leases/tok-1/renew', auth: 'W', body: {}, call: (m) => m.sessions.renewViewerLease('tok-1') },
  { id: 'sessions.revokeViewerLease', method: 'POST', path: '/media/leases/tok-1/revoke', auth: 'W', body: {}, call: (m) => m.sessions.revokeViewerLease('tok-1') },
  { id: 'sessions.streamDelivery', method: 'GET', path: '/media/leases/tok-1/stream', auth: 'R', call: (m) => m.sessions.streamDelivery('tok-1') },

  // ── F12 E2EE key announcement
  {
    id: 'e2ee.announceKey',
    method: 'POST',
    path: `${sp('/e2ee/keys')}`,
    auth: 'W',
    body: { epoch: 0, public_key: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', algorithm: 'x25519' },
    call: (m) => m.e2ee.announceKey(S, { epoch: 0, public_key: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', algorithm: 'x25519' }),
  },
  { id: 'e2ee.listKeys', method: 'GET', path: `${sp('/e2ee/keys')}`, auth: 'R', call: (m) => m.e2ee.listKeys(S) },

  // ── F12 RTMP ingest sources
  {
    id: 'rtmp.create', proof: true,
    method: 'POST',
    path: `${sp('/rtmp-sources')}`,
    auth: 'W',
    body: { name: 'obs-stream' },
    call: (m) => m.rtmp.create(S, { name: 'obs-stream' }),
  },
  { id: 'rtmp.list', proof: true, method: 'GET', path: `${sp('/rtmp-sources')}`, auth: 'R', call: (m) => m.rtmp.list(S) },
  {
    id: 'rtmp.regenerateKey', proof: true,
    method: 'POST',
    path: `${sp('/rtmp-sources')}/${P}/regenerate-key`,
    auth: 'W',
    body: {},
    call: (m) => m.rtmp.regenerateKey(S, P),
  },
  {
    id: 'rtmp.delete', proof: true,
    method: 'DELETE',
    path: `${sp('/rtmp-sources')}/${P}`,
    auth: 'W',
    call: (m) => m.rtmp.delete(S, P),
  },

  // ── F12 AI pipeline
  {
    id: 'ai.request', proof: true,
    method: 'POST',
    path: `${sp('/ai-jobs')}`,
    auth: 'W',
    body: { purpose: 'summary', provider: 'internal' },
    call: (m) => m.ai.request(S, { purpose: 'summary' }),
  },
  { id: 'ai.list', proof: true, method: 'GET', path: `${sp('/ai-jobs')}`, auth: 'R', call: (m) => m.ai.list(S) },
  { id: 'ai.get', proof: true, method: 'GET', path: `${sp('/ai-jobs')}/${P}`, auth: 'R', call: (m) => m.ai.get(S, P) },
  {
    id: 'ai.process', proof: true, method: 'POST', path: sp(`/ai-jobs/${P}/process`), auth: 'W',
    body: { transcript: 'text' },
    call: (m) => m.ai.process(S, P, 'text'),
  },
  {
    id: 'ai.cancel', proof: true,
    method: 'DELETE',
    path: `${sp('/ai-jobs')}/${P}`,
    auth: 'W',
    call: (m) => m.ai.cancel(S, P),
  },

  // ── F12 SIP telephony
  {
    id: 'sip.dial', proof: true,
    method: 'POST',
    path: `${sp('/sip/dial')}`,
    auth: 'W',
    body: { phone_number: '+12125551234', provider: 'internal' },
    call: (m) => m.sip.dial(S, { phone_number: '+12125551234', provider: 'internal' }),
  },
  { id: 'sip.listLegs', proof: true, method: 'GET', path: `${sp('/sip/legs')}`, auth: 'R', call: (m) => m.sip.listLegs(S) },
  {
    id: 'sip.hangup', proof: true,
    method: 'DELETE',
    path: `${sp('/sip/legs')}/${P}`,
    auth: 'W',
    call: (m) => m.sip.hangup(S, P),
  },

  // ── Participant self
  { id: 'participants.leave', method: 'POST', path: spp('/leave'), auth: 'W, P', proof: true, call: (m) => m.participants.leave(S, P) },
  {
    id: 'participants.updateMediaState',
    method: 'PATCH',
    path: spp('/media-state'),
    auth: 'W, P',
    proof: true,
    body: { microphone_enabled: true, camera_enabled: false },
    call: (m) => m.participants.updateMediaState(S, P, { microphone_enabled: true, camera_enabled: false }),
  },

  // ── Permission engine (self-service)
  ...Object.entries(SELF_WITH_REASON).map(
    ([name, action]): ContractCase => ({
      id: `permissions.${name}`,
      method: 'POST',
      path: spp(`/${action}`),
      auth: 'W, P',
      proof: true,
      body: { reason: 'please' },
      call: (m) => fn(m, 'permissions', name)(S, P, { reason: 'please' }),
    })
  ),
  ...Object.entries(SELF_NO_BODY).map(
    ([name, action]): ContractCase => ({
      id: `permissions.${name}`,
      method: 'POST',
      path: spp(`/${action}`),
      auth: 'W, P',
      proof: true,
      call: (m) => fn(m, 'permissions', name)(S, P),
    })
  ),
  {
    id: 'permissions.cancelRequest',
    method: 'POST',
    path: spp('/cancel-request'),
    auth: 'W, P',
    proof: true,
    body: { request_type: 'camera' },
    call: (m) => m.permissions.cancelRequest(S, P, { request_type: 'camera' }),
  },
  { id: 'permissions.listRequests', method: 'GET', path: sp('/permission-requests'), auth: 'R, U, H', call: (m) => m.permissions.listRequests(S) },
  {
    id: 'permissions.audit',
    method: 'GET',
    path: sp('/permission-audit'),
    auth: 'R, U, H',
    query: { limit: '10' },
    call: (m) => m.permissions.audit(S, { limit: 10 }),
  },

  // ── Host moderation
  ...Object.entries(MODERATION).map(
    ([name, action]): ContractCase => ({
      id: `moderation.${name}`,
      method: 'POST',
      path: spp(`/${action}`),
      auth: 'W, U, H',
      body: { reason: 'r' },
      call: (m) => fn(m, 'moderation', name)(S, P, { reason: 'r' }),
    })
  ),
  {
    id: 'moderation.assignRole',
    method: 'POST',
    path: spp('/assign-role'),
    auth: 'W, U, H',
    body: { role: 'moderator' },
    call: (m) => m.moderation.assignRole(S, P, { role: 'moderator' }),
  },

  // ── Waiting room
  { id: 'waitingRoom.queue', method: 'GET', path: sp('/waiting-room/queue'), auth: 'R, U, H', call: (m) => m.waitingRoom.queue(S) },
  {
    id: 'waitingRoom.status',
    method: 'GET',
    path: sp(`/waiting-room/${E}`),
    auth: 'R (entry participant P, or U+H)',
    proof: true,
    call: (m) => m.waitingRoom.status(S, E),
  },
  { id: 'waitingRoom.admitAll', method: 'POST', path: sp('/waiting-room/admit-all'), auth: 'W, U, H', call: (m) => m.waitingRoom.admitAll(S) },
  { id: 'waitingRoom.admit', method: 'POST', path: sp(`/waiting-room/${E}/admit`), auth: 'W, U, H', call: (m) => m.waitingRoom.admit(S, E) },
  {
    id: 'waitingRoom.reject',
    method: 'POST',
    path: sp(`/waiting-room/${E}/reject`),
    auth: 'W, U, H',
    body: { reason: 'no' },
    call: (m) => m.waitingRoom.reject(S, E, { reason: 'no' }),
  },
  {
    id: 'waitingRoom.ban',
    method: 'POST',
    path: sp(`/waiting-room/${E}/ban`),
    auth: 'W, U, H',
    body: { reason: 'spam' },
    call: (m) => m.waitingRoom.ban(S, E, { reason: 'spam' }),
  },

  // ── Breakout rooms
  { id: 'breakoutRooms.list', method: 'GET', path: sp('/breakout-rooms'), auth: 'R', call: (m) => m.breakoutRooms.list(S) },
  { id: 'breakoutRooms.get', method: 'GET', path: sp(`/breakout-rooms/${B}`), auth: 'R', call: (m) => m.breakoutRooms.get(S, B) },
  {
    id: 'breakoutRooms.create',
    method: 'POST',
    path: sp('/breakout-rooms'),
    auth: 'W, U, H',
    body: { title: 'Group A' },
    call: (m) => m.breakoutRooms.create(S, { title: 'Group A' }),
  },
  {
    id: 'breakoutRooms.update',
    method: 'PATCH',
    path: sp(`/breakout-rooms/${B}`),
    auth: 'W, U, H',
    body: { title: 'Group B' },
    call: (m) => m.breakoutRooms.update(S, B, { title: 'Group B' }),
  },
  { id: 'breakoutRooms.close', method: 'POST', path: sp(`/breakout-rooms/${B}/close`), auth: 'W, U, H', call: (m) => m.breakoutRooms.close(S, B) },
  { id: 'breakoutRooms.closeAll', method: 'POST', path: sp('/breakout-rooms/close-all'), auth: 'W, U, H', call: (m) => m.breakoutRooms.closeAll(S) },
  { id: 'breakoutRooms.remove', method: 'DELETE', path: sp(`/breakout-rooms/${B}`), auth: 'W, U, H', call: (m) => m.breakoutRooms.remove(S, B) },
  {
    id: 'breakoutRooms.move',
    method: 'POST',
    path: sp(`/breakout-rooms/${B}/participants/${P}/move`),
    auth: 'W, U, H',
    call: (m) => m.breakoutRooms.move(S, B, P),
  },
  {
    id: 'breakoutRooms.returnToMain',
    method: 'POST',
    path: sp(`/breakout-rooms/participants/${P}/return`),
    auth: 'W, U, H',
    call: (m) => m.breakoutRooms.returnToMain(S, P),
  },

  // ── Attendance & speaker queue
  { id: 'attendance.summary', method: 'GET', path: sp('/attendance'), auth: 'R, U, H', call: (m) => m.attendance.summary(S) },
  {
    id: 'attendance.events',
    method: 'GET',
    path: sp('/attendance/events'),
    auth: 'R, U, H',
    query: { limit: '100' },
    call: (m) => m.attendance.events(S, { limit: 100 }),
  },
  { id: 'speakers.list', method: 'GET', path: sp('/speakers'), auth: 'R', call: (m) => m.speakers.list(S) },
  { id: 'speakerQueue.list', method: 'GET', path: sp('/speaker-queue'), auth: 'R', call: (m) => m.speakerQueue.list(S) },
  {
    id: 'speakerQueue.join',
    method: 'POST',
    path: sp('/speaker-queue'),
    auth: 'W, P (body participant_id = self)',
    proof: true,
    body: { participant_id: P, reason: 'question' },
    call: (m) => m.speakerQueue.join(S, P, { reason: 'question' }),
  },
  {
    id: 'speakerQueue.leave',
    method: 'DELETE',
    path: sp(`/speaker-queue/${P}`),
    auth: 'W, (P or U+H)',
    proof: true,
    call: (m) => m.speakerQueue.leave(S, P),
  },
  {
    id: 'speakerQueue.promote',
    method: 'POST',
    path: sp('/speaker-queue/promote'),
    auth: 'W, U, H',
    body: { entry_id: E },
    call: (m) => m.speakerQueue.promote(S, { entry_id: E }),
  },
  { id: 'speakerQueue.endTurn', method: 'POST', path: sp(`/speaker-queue/entries/${E}/end`), auth: 'W, U, H', call: (m) => m.speakerQueue.endTurn(S, E) },
  { id: 'speakerQueue.remove', method: 'DELETE', path: sp(`/speaker-queue/entries/${E}`), auth: 'W, U, H', call: (m) => m.speakerQueue.remove(S, E) },
  {
    id: 'speakerQueue.setPriority',
    method: 'PATCH',
    path: sp(`/speaker-queue/entries/${E}/priority`),
    auth: 'W, U, H',
    body: { priority: 5 },
    call: (m) => m.speakerQueue.setPriority(S, E, 5),
  },

  // ── Voice rooms
  {
    id: 'voiceRooms.list',
    method: 'GET',
    path: '/media/voice-rooms',
    auth: 'R',
    query: { status: 'live' },
    call: (m) => m.voiceRooms.list({ status: 'live' }),
  },
  {
    id: 'voiceRooms.create',
    method: 'POST',
    path: '/media/voice-rooms',
    auth: 'W, U?',
    body: { title: 'Lounge', room_type: 'stage' },
    call: (m) => m.voiceRooms.create({ title: 'Lounge', room_type: 'stage' }),
  },
  { id: 'voiceRooms.get', method: 'GET', path: vr(), auth: 'R', call: (m) => m.voiceRooms.get(R) },
  {
    id: 'voiceRooms.update',
    method: 'PATCH',
    path: vr(),
    auth: 'W, U, H',
    body: { require_hand_raise: true },
    call: (m) => m.voiceRooms.update(R, { require_hand_raise: true }),
  },
  { id: 'voiceRooms.start', method: 'POST', path: vr('/start'), auth: 'W (+owner/host U when owned)', call: (m) => m.voiceRooms.start(R) },
  { id: 'voiceRooms.end', method: 'POST', path: vr('/end'), auth: 'W, U, H', call: (m) => m.voiceRooms.end(R) },
  {
    id: 'voiceRooms.transferHost',
    method: 'POST',
    path: vr('/transfer-host'),
    auth: 'W, U, H (owner)',
    body: { participant_id: P },
    call: (m) => m.voiceRooms.transferHost(R, P),
  },
  {
    id: 'voiceRooms.join',
    method: 'POST',
    path: vr('/join'),
    auth: 'W, U?',
    body: { participant_token: PTOK },
    data: joinData(R),
    call: (m) => m.voiceRooms.join(R),
  },
  {
    id: 'voiceRooms.participants',
    method: 'GET',
    path: vr('/participants'),
    auth: 'R',
    query: { voice_role: 'listener' },
    call: (m) => m.voiceRooms.participants(R, { voice_role: 'listener' }),
  },
  { id: 'voiceRooms.raiseHand', method: 'POST', path: vr(`/participants/${P}/raise-hand`), auth: 'W, P', proof: true, call: (m) => m.voiceRooms.raiseHand(R, P) },
  { id: 'voiceRooms.lowerHand', method: 'POST', path: vr(`/participants/${P}/lower-hand`), auth: 'W, P', proof: true, call: (m) => m.voiceRooms.lowerHand(R, P) },
  ...Object.entries(VOICE_HOST).map(
    ([name, action]): ContractCase => ({
      id: `voiceRooms.${name}`,
      method: 'POST',
      path: vr(`/participants/${P}/${action}`),
      auth: 'W, U, H',
      call: (m) => fn(m, 'voiceRooms', name)(R, P),
    })
  ),
];

/** Submodules whose every public method must be a REST route with a contract case. */
const REST_MODULES = [
  'sessions',
  'participants',
  'voiceRooms',
  'telemetry',
  'usage',
  'analytics',
  'settings',
  'moderation',
  'permissions',
  'breakoutRooms',
  'waitingRoom',
  'speakerQueue',
  'attendance',
  'speakers',
  'e2ee',
  'rtmp',
  'ai',
  'sip',
] as const;

/** Runtime-visible TS `private` helpers and local (no network) methods. */
const NON_ROUTE = new Set([
  'moderation.act',
  'permissions.self',
  'voiceRooms.action',
  'voiceRooms.selfHeaders',
  'waitingRoom.decide',
  'telemetry.connectionQuality',
  // Builds the URL a player opens; sends nothing itself.
  'sessions.playbackUrl',
  'sessions.livePlaybackUrl',
  'sessions.thumbnailUrl',
  // Client-side crypto helper: wraps announceKey with a generated keypair.
  'e2ee.generateAndAnnounce',
]);

function seedTokens(m: MediaModule): void {
  m.participantTokens.set({ sessionId: S, participantId: P, token: PTOK, expiresAt: FAR });
  m.participantTokens.set({ sessionId: R, participantId: P, token: PTOK, expiresAt: FAR });
}

test('every public REST media method has exactly one contract case', () => {
  const media = newMedia();
  const methods: string[] = [];
  for (const mod of REST_MODULES) {
    const proto = Object.getPrototypeOf(media[mod]) as object;
    for (const name of Object.getOwnPropertyNames(proto)) {
      if (name === 'constructor') continue;
      const id = `${mod}.${name}`;
      if (!NON_ROUTE.has(id)) methods.push(id);
    }
  }
  const ids = CASES.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate contract case ids');
  assert.deepEqual([...methods].sort(), [...ids].sort());
});

// Backend route inventory, generated and enforced by the Go suite
// (backend/internal/modules/media/tests/routes_dump_test.go). Compiled tests
// run from .test-build/tests/, so the monorepo root is three levels up.
const ROUTES_FILE = platformSource('docs/internal/media-routes.txt');
/** SDK routes intentionally not called through the REST client. */
const NON_REST_ROUTES = new Set([
  'GET /v1/media/signal',  // WebSocket — MediaConnection (media-signaling tests)
  'GET /v1/media/leases/:leaseToken/segments/:fileId', // fetched by the player from the playlist
  // F09 worker endpoints — server-to-server (D key), not exposed via SDK client
  'POST /v1/media/worker/claim',
  'POST /v1/media/worker/jobs/:jobId/start',
  'POST /v1/media/worker/jobs/:jobId/finish',
  'POST /v1/media/worker/jobs/:jobId/fail',
]);

test('SDK ↔ backend route parity (monorepo checkout)', { skip: ROUTES_FILE.skip }, () => {
  const sdkRoutes = readFileSync(ROUTES_FILE.path, 'utf8')
    .split('\n')
    .filter((l) => / \/v1\/media(\/|$)/.test(l));
  assert.ok(sdkRoutes.length > 50, 'route inventory looks empty');
  const toRegex = (pattern: string) =>
    new RegExp('^' + pattern.split('/').map((seg) => (seg.startsWith(':') ? '[^/]+' : seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('/') + '$');
  const compiled = sdkRoutes.map((line) => {
    const [method, path] = line.split(' ');
    return { line, method, re: toRegex(path) };
  });
  const covered = new Set<string>();
  for (const c of CASES) {
    const full = '/v1' + c.path;
    const hits = compiled.filter((r) => r.method === c.method && r.re.test(full));
    assert.ok(hits.length > 0, `${c.id}: ${c.method} ${full} is not a registered backend route`);
    // Prefer a literal match over a parameter match (e.g. /sessions/by-join-token vs /sessions/:sessionId).
    const best = hits.find((h) => !h.line.includes(':')) ?? hits.sort((a, b) => a.line.split(':').length - b.line.split(':').length)[0];
    covered.add(best.line);
  }
  const uncovered = sdkRoutes.filter((l) => !covered.has(l) && !NON_REST_ROUTES.has(l));
  assert.deepEqual(uncovered, [], 'backend SDK routes with no SDK method');
});

for (const c of CASES) {
  test(`contract ${c.id} → ${c.method} ${c.path}`, async () => {
    const mock = mockFetch(() => ({ body: { success: true, message: 'ok', data: c.data ?? {} } }));
    try {
      const media = newMedia();
      seedTokens(media);
      await c.call(media);
      assert.equal(mock.calls.length, 1, 'exactly one request');
      const req = mock.calls[0];
      assert.equal(req.method, c.method);
      assert.equal(req.url.origin + req.url.pathname, `${BASE_URL}${c.path}`);
      const query: Record<string, string> = {};
      req.url.searchParams.forEach((v, k) => (query[k] = v));
      assert.deepEqual(query, c.query ?? {});
      assert.deepEqual(req.body, c.body);
      assert.equal(req.headers['x-api-key'], API_KEY);
      assert.equal(req.headers['authorization'], `Bearer ${USER_JWT}`);
      assert.equal(req.headers[MEDIA_PARTICIPANT_TOKEN_HEADER.toLowerCase()], c.proof ? PTOK : undefined);
    } finally {
      mock.restore();
    }
  });
}

test('participant token: explicit option overrides the stored token', async () => {
  const mock = mockFetch();
  try {
    const media = newMedia();
    seedTokens(media);
    await media.permissions.requestStage(S, P, undefined, { participantToken: 'explicit' });
    assert.equal(mock.calls[0].headers['x-media-participant-token'], 'explicit');
  } finally {
    mock.restore();
  }
});

test('participant token: not sent for a different participant', async () => {
  const mock = mockFetch();
  try {
    const media = newMedia();
    seedTokens(media);
    await media.participants.leave(S, 'someone-else');
    assert.equal(mock.calls[0].headers['x-media-participant-token'], undefined);
  } finally {
    mock.restore();
  }
});

test('join stores the issued participant token (and resume can be disabled)', async () => {
  const mock = mockFetch(() => ({ body: { success: true, message: 'joined', data: { ...joinData(S), breakout_room_id: B } } }));
  try {
    const media = newMedia(null);
    const res = await media.sessions.join(S, { display_name: 'Guest' }, { resume: false });
    assert.equal(res.participant_token, 'ptok-new');
    assert.deepEqual(mock.calls[0].body, { display_name: 'Guest' });
    assert.equal(mock.calls[0].headers['authorization'], undefined);
    const stored = media.participantTokens.get(S);
    assert.deepEqual(stored, { sessionId: S, participantId: P, token: 'ptok-new', expiresAt: FAR, breakoutRoomId: B });
    await media.participants.updateMediaState(S, P, { camera_enabled: true });
    assert.equal(mock.calls[1].headers['x-media-participant-token'], 'ptok-new');
  } finally {
    mock.restore();
  }
});

test('expired stored tokens are neither resumed nor sent', async () => {
  const mock = mockFetch(() => ({ body: { success: true, message: 'joined', data: joinData(S) } }));
  try {
    const media = newMedia();
    media.participantTokens.set({ sessionId: S, participantId: P, token: 'old', expiresAt: '2000-01-01T00:00:00Z' });
    await media.permissions.cancelStageRequest(S, P);
    assert.equal(mock.calls[0].headers['x-media-participant-token'], undefined);
    await media.sessions.join(S);
    assert.deepEqual(mock.calls[1].body, {});
  } finally {
    mock.restore();
  }
});

function errorBody(code: string) {
  return { success: false, message: code, error: { code, message: `${code} message` } };
}

test('errors: MEDIA_NOT_HOST and MEDIA_INSUFFICIENT_RANK map to HostAuthorizationError with the code', async () => {
  for (const [code, status] of [
    ['MEDIA_NOT_HOST', 403],
    ['MEDIA_INSUFFICIENT_RANK', 403],
  ] as const) {
    const mock = mockFetch(() => ({ status, body: errorBody(code) }));
    try {
      const media = newMedia();
      await assert.rejects(media.moderation.kick(S, P), (err: unknown) => {
        assert.ok(err instanceof HostAuthorizationError);
        assert.ok(err instanceof ModerationError);
        assert.ok(err instanceof MediaError);
        assert.equal(err.code, code);
        assert.equal(err.status, status);
        assert.ok(err.original instanceof PermissionError);
        assert.equal(mediaErrorCode(err), code);
        return true;
      });
    } finally {
      mock.restore();
    }
  }
});

test('errors: other MEDIA_* codes keep the class hierarchy and expose the code', async () => {
  const table: Array<[string, number, (m: MediaModule) => Promise<unknown>, new (...a: never[]) => MediaError]> = [
    ['MEDIA_BANNED', 403, (m) => m.sessions.join(S), SessionAccessError],
    ['MEDIA_PARTICIPANT_MISMATCH', 403, (m) => m.participants.leave(S, P), ParticipantError],
    ['MEDIA_SESSION_NOT_FOUND', 404, (m) => m.voiceRooms.get(R), VoiceRoomError],
    ['MEDIA_FORBIDDEN', 403, (m) => m.participants.updateMediaState(S, P, { microphone_enabled: true }), MediaError],
  ];
  for (const [code, status, call, cls] of table) {
    const mock = mockFetch(() => ({ status, body: errorBody(code) }));
    try {
      await assert.rejects(call(newMedia()), (err: unknown) => {
        assert.ok(err instanceof cls, `${code} → ${cls.name}`);
        assert.equal((err as MediaError).code, code);
        return true;
      });
    } finally {
      mock.restore();
    }
  }
});

test('errors: non-Media errors pass through unchanged', async () => {
  const mock = mockFetch(() => ({ status: 403, body: { success: false, message: 'invalid api key' } }));
  try {
    await assert.rejects(newMedia().sessions.list(), (err: unknown) => {
      assert.ok(err instanceof PermissionError);
      assert.ok(!(err instanceof MediaError));
      return true;
    });
  } finally {
    mock.restore();
  }
});

test('breakout selection and completed AI response fields', async () => {
  const mock = mockFetch(() => ({ body: { success: true, message: 'ok',
    data: { result_ref: { summary: 'ok' }, started_at: 'then', metadata: { language: 'en' } } } }));
  try {
    const media = newMedia();
    assert.equal(media.sessions.thumbnailUrl('t'), media.sessions.playbackUrl('t') + '?thumbnail=1');
    assert.equal(media.sessions.livePlaybackUrl('t'), media.sessions.playbackUrl('t') + '?live=master');
    await media.sessions.pauseRecording(S, B);
    assert.equal(mock.calls[0].url.searchParams.get('breakout_room_id'), B);
    const job = await media.ai.get(S, 'job-1');
    assert.equal(job.result_ref?.summary, 'ok');
    assert.equal(job.started_at, 'then');
    assert.deepEqual(job.metadata, {language: 'en'});
  } finally {
    mock.restore();
  }
});

test('worker event dedupe, typed AI and breakout IDs match wire fields', () => {
  type Events = import('../src/media').MediaEventPayloadMap;
  const invite: Events['call.invited'] = {session_id:S,invite_id:P,invitee_id:P,deadline:FAR};
  const cancelled: Events['call.cancelled'] = {session_id:S};
  assert.equal(invite.session_id,cancelled.session_id);
  const worker: Events['job.done'] = {
    session_id: S, event_id: 'worker:3', job_id: 'job-1', job_type: 'transcode', result_ref: null,
  };
  const ai: Events['ai.job_completed'] = { session_id: S, ai_job_id: 'ai-1', purpose: 'summary' };
  const start: Events['recording.started'] = { session_id: S, breakout_room_id: B };
  assert.deepEqual([worker.event_id, ai.ai_job_id, start.breakout_room_id], ['worker:3', 'ai-1', B]);
});

test('speech input is refused before HTTP admission', async () => {
  const media = newMedia();
  await assert.rejects(media.ai.request(S, { purpose: 'transcription' }), RangeError);
});

test('decodes completed and failed Gateway HTTP responses', async () => {
  const rows = JSON.parse(readFileSync(resolve('tests/fixtures/media-ai.json'), 'utf8'));
  for (const row of rows) {
    const mock = mockFetch(() => ({ body: { success: true, message: 'ok', data: row } }));
    try {
      const job = await newMedia().ai.get(row.session_id, row.id);
      assert.equal(job.project_id, row.project_id);
      assert.equal(job.state, row.state);
      assert.ok(job.started_at && job.finished_at);
      assert.deepEqual(job.metadata, row.metadata);
      assert.equal(job.error_message, row.error_message);
      assert.deepEqual(job.result_ref, row.result_ref);
    } finally { mock.restore(); }
  }
});
