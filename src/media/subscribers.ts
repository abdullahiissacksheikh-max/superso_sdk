import { HttpClient } from '../client/index.js';
import { MediaConnectOptions } from './connection.js';
import { ParticipantTokenStore } from './participant-tokens.js';
import { WebSocketModule } from './websocket.js';

/**
 * SubscribersModule — a participant receiving every publisher's tracks over
 * a signaling connection with `role: "subscriber"`. The application's own
 * `RTCPeerConnection` answers the server's offers (`onOffer`) and trickles
 * ICE through the returned `WebSocketModule`.
 */
export class SubscribersModule {
  private readonly websocket: WebSocketModule;

  constructor(client: HttpClient, tokens: ParticipantTokenStore) {
    this.websocket = new WebSocketModule(client, tokens);
  }

  /** Opens `GET /v1/media/signal?role=subscriber` for `sessionId`; resolves with the connection surface. */
  async join(sessionId: string, options?: Omit<MediaConnectOptions, 'role'>): Promise<WebSocketModule> {
    await this.websocket.connect(sessionId, { ...(options ?? {}), role: 'subscriber' });
    return this.websocket;
  }

  leave(): void {
    this.websocket.disconnect();
  }
}
