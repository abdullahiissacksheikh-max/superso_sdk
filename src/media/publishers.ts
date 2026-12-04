import { HttpClient } from '../client/index.js';
import { MediaConnectOptions } from './connection.js';
import { ParticipantTokenStore } from './participant-tokens.js';
import { PermissionsModule } from './permissions.js';
import { ParticipantCallOptions, SelfServiceRequest } from './requests.js';
import { SelfServiceResult } from './responses.js';
import { WebSocketModule } from './websocket.js';

/**
 * PublishersModule — a participant publishing media over a signaling
 * connection with `role: "publisher"`. The SDK owns the signaling transport;
 * the application supplies its own `RTCPeerConnection`/`getUserMedia`, applies
 * the `ready` frame's `media_constraints` (single encoding — the SFU does not
 * support simulcast) and labels each local track with `sendTrackInfo()`.
 *
 * Publish policy (server-side): voice rooms need `voice_role` host/moderator/
 * speaker; webinars need a privileged participant or `publish_permission`.
 * When a publisher loses the right to publish the server closes the socket
 * with MEDIA_PUBLISH_REVOKED and the SDK does NOT reconnect it.
 */
export class PublishersModule {
  private readonly websocket: WebSocketModule;

  constructor(
    client: HttpClient,
    tokens: ParticipantTokenStore,
    private readonly permissions: PermissionsModule
  ) {
    this.websocket = new WebSocketModule(client, tokens);
  }

  /** Opens `GET /v1/media/signal?role=publisher` for `sessionId`; resolves with the connection surface. */
  async join(sessionId: string, options?: Omit<MediaConnectOptions, 'role'>): Promise<WebSocketModule> {
    await this.websocket.connect(sessionId, { ...(options ?? {}), role: 'publisher' });
    return this.websocket;
  }

  leave(): void {
    this.websocket.disconnect();
  }

  /** `POST …/participants/:participantId/request-screen` (W, P) — ask the host for screen permission. */
  requestScreen(sessionId: string, participantId: string, request?: SelfServiceRequest, options?: ParticipantCallOptions): Promise<SelfServiceResult> {
    return this.permissions.requestScreen(sessionId, participantId, request, options);
  }

  /** `POST …/participants/:participantId/stop-screen-share` (W, P). */
  stopScreenShare(sessionId: string, participantId: string, options?: ParticipantCallOptions): Promise<SelfServiceResult> {
    return this.permissions.stopScreenShare(sessionId, participantId, options);
  }

  /** `POST …/participants/:participantId/request-camera` (W, P). */
  requestCamera(sessionId: string, participantId: string, request?: SelfServiceRequest, options?: ParticipantCallOptions): Promise<SelfServiceResult> {
    return this.permissions.requestCamera(sessionId, participantId, request, options);
  }

  /** `POST …/participants/:participantId/request-microphone` (W, P). */
  requestMicrophone(sessionId: string, participantId: string, request?: SelfServiceRequest, options?: ParticipantCallOptions): Promise<SelfServiceResult> {
    return this.permissions.requestMicrophone(sessionId, participantId, request, options);
  }
}
