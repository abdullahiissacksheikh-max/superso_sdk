import { ValidationError } from '../errors/index.js';
import { CancelPermissionRequestRequest, CreateSessionRequest, CreateVoiceRoomRequest, TelemetryPayload } from './requests.js';

/**
 * Client-side validation of required fields, ahead of the network
 * round-trip. The backend remains the final authority and validates
 * independently (`MEDIA_VALIDATION_FAILED` / `MEDIA_INVALID_REQUEST`).
 */

function requireNonEmptyString(value: unknown, field: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ValidationError(`"${field}" is required and must be a non-empty string.`);
  }
}

export function validateCreateSessionRequest(request: CreateSessionRequest): void {
  requireNonEmptyString(request.title, 'title');
}

export function validateCreateVoiceRoomRequest(request: CreateVoiceRoomRequest): void {
  requireNonEmptyString(request.title, 'title');
}

export function validateTelemetryPayload(payload: TelemetryPayload): void {
  const hasAnyField = Object.values(payload).some((value) => value !== undefined);
  if (!hasAnyField) {
    throw new ValidationError(
      'Telemetry payload must include at least one field (bitrate_kbps, packet_loss_pct, rtt_ms, jitter_ms, network_type, ice_state, dtls_state).'
    );
  }
}

export function validateParticipantId(participantId: string): void {
  requireNonEmptyString(participantId, 'participant_id');
}

export function validateCancelPermissionRequestRequest(request: CancelPermissionRequestRequest): void {
  requireNonEmptyString(request.request_type, 'request_type');
  if (!['camera', 'microphone', 'screen', 'stage'].includes(request.request_type)) {
    throw new ValidationError('request_type must be camera, microphone, screen or stage.');
  }
}
