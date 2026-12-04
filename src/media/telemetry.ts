import { HttpClient } from '../client/index.js';
import { seg } from './client.js';
import { withMediaErrors } from './errors.js';
import { ITelemetryModule } from './interfaces.js';
import { ParticipantTokenStore } from './participant-tokens.js';
import { ParticipantCallOptions, TelemetryPayload } from './requests.js';
import { ConnectionQuality, MediaParticipant } from './types.js';
import { validateTelemetryPayload } from './validators.js';

/**
 * TelemetryModule — `PATCH /media/participants/:participantId/telemetry`
 * (W, P). Telemetry can only be reported by the participant itself
 * (participant token or the participant's own end-user token); the SDK sends
 * the token it stored for that participant automatically.
 *
 * Resolves with the updated participant, or `null` when the project has
 * `analytics_enabled = false` (the server answers 202 and stores nothing).
 */
export class TelemetryModule implements ITelemetryModule {
  constructor(
    private readonly client: HttpClient,
    private readonly tokens: ParticipantTokenStore
  ) {}

  /** `PATCH /media/participants/:participantId/telemetry` (W, P). */
  async push(participantId: string, payload: TelemetryPayload, options?: ParticipantCallOptions): Promise<MediaParticipant | null> {
    validateTelemetryPayload(payload);
    const headers = this.tokens.headers(options?.participantToken ?? this.tokens.tokenForParticipant(participantId));
    return withMediaErrors(async () => {
      const { data } = await this.client.patch<MediaParticipant | null>(`/media/participants/${seg(participantId)}/telemetry`, payload, {
        headers,
      });
      return data ?? null;
    }, 'telemetry');
  }

  /** Reads the server-computed `{connection_score, network_quality}` of a participant (no network call). */
  connectionQuality(participant: MediaParticipant): ConnectionQuality {
    return {
      connection_score: participant.connection_score ?? null,
      network_quality: participant.network_quality || null,
    };
  }
}
