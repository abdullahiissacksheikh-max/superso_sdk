import { encodeSegment } from '../utils/url.js';
/**
 * Small helpers shared by every Media submodule.
 */

/** Header carrying a participant token on REST calls (`api/middleware.go` `ParticipantTokenHeader`). */
export const MEDIA_PARTICIPANT_TOKEN_HEADER = 'X-Media-Participant-Token';

/** Converts a params object to the shared `RequestOptions.query` shape. */
export function toMediaQuery<T extends object>(params?: T): Record<string, string | number | boolean | undefined> | undefined {
  if (!params) return undefined;
  return params as unknown as Record<string, string | number | boolean | undefined>;
}

/** URL-encodes one path segment (empty, "." and ".." rejected — shared rule). */
export function seg(value: string): string {
  return encodeSegment(value);
}

/** `/media/sessions/:sessionId` + optional suffix. */
export function sessionPath(sessionId: string, suffix = ''): string {
  return `/media/sessions/${seg(sessionId)}${suffix}`;
}

/** `/media/sessions/:sessionId/participants/:participantId` + optional suffix. */
export function sessionParticipantPath(sessionId: string, participantId: string, suffix = ''): string {
  return `/media/sessions/${seg(sessionId)}/participants/${seg(participantId)}${suffix}`;
}

/** `/media/voice-rooms/:roomId` + optional suffix. */
export function voiceRoomPath(roomId: string, suffix = ''): string {
  return `/media/voice-rooms/${seg(roomId)}${suffix}`;
}
