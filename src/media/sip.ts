import type { ParticipantTokenStore } from './participant-tokens.js';
import { HttpClient } from '../client/index.js';
import { SipLegResponse } from './responses.js';

export interface DialOutBody {
  phone_number: string;
  display_name?: string;
  provider?: string;
}

/**
 * SipModule — F12 SIP/PSTN telephony call leg management.
 *
 * Manages outbound SIP call legs. The actual SIP trunk is infra-gated;
 * this module handles leg lifecycle: dial, list, hangup.
 *
 * Phone numbers must be in E.164 format (e.g. +12125551234).
 */
export class SipModule {
  constructor(private readonly client: HttpClient, private readonly tokens?: ParticipantTokenStore) {}

  /**
   * `POST /media/sessions/:sessionId/sip/dial` (W, host required)
   *
   * Creates an outbound SIP call leg. Leg starts in `dialing` state.
   */
  async dial(sessionId: string, body: DialOutBody): Promise<SipLegResponse> {
    const { data } = await this.client.post<SipLegResponse>(
      `/media/sessions/${sessionId}/sip/dial`,
      { phone_number: body.phone_number, display_name: body.display_name, provider: body.provider ?? 'internal' },
      { headers: this.tokens?.headers(this.tokens.validToken(sessionId)) },
    );
    return data;
  }

  /**
   * `GET /media/sessions/:sessionId/sip/legs` (R)
   *
   * Lists all SIP legs for a session.
   */
  async listLegs(sessionId: string): Promise<SipLegResponse[]> {
    const { data } = await this.client.get<SipLegResponse[]>(
      `/media/sessions/${sessionId}/sip/legs`,
      { headers: this.tokens?.headers(this.tokens.validToken(sessionId)) },
    );
    return data;
  }

  /**
   * `DELETE /media/sessions/:sessionId/sip/legs/:legId` (W, host required)
   *
   * Hangs up a SIP call leg. Returns 204 on success.
   */
  async hangup(sessionId: string, legId: string): Promise<void> {
    await this.client.delete(
      `/media/sessions/${sessionId}/sip/legs/${legId}`,
      undefined,
      { headers: this.tokens?.headers(this.tokens.validToken(sessionId)) },
    );
  }
}
