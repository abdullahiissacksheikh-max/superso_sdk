import { HttpClient } from '../client/index.js';
import { encodeSegment } from '../utils/url.js';
import { StorageFile, StorageRealtimeEvent } from './types.js';

/** A parsed frame received on the `"storage"` realtime channel (docs/storage.md "Real-time Events"). */
export interface StorageRealtimeMessage {
  event: StorageRealtimeEvent;
  data: StorageFile;
}

export type StorageFileEventHandler = (file: StorageFile) => void;
export type StorageEventHandler = (message: StorageRealtimeMessage) => void;
/** Call the returned function to stop receiving further events for that specific registration. */
export type Unsubscribe = () => void;

/**
 * StorageRealtimeClient implements the `"storage"` channel subscription
 * pattern documented in docs/storage.md ("Real-time Events"): connect to
 * the realtime WebSocket endpoint, send `{"type":"subscribe","channel":
 * "storage"}`, and dispatch incoming `file.uploaded`/`file.deleted` frames.
 *
 * This is a small, self-contained WebSocket client scoped entirely to the
 * Storage module — it does NOT import or depend on the sibling Realtime
 * module (`../realtime`), per this mission's "never modify/depend on other
 * SDK modules" boundary. It reuses only the shared `HttpClient` for URL
 * resolution and the configured API key, exactly like every other Storage
 * submodule. The connection is opened lazily on first subscription and
 * shared by every subsequent `onUploaded()`/`onDeleted()`/`subscribe()`
 * call — callers never construct a `WebSocket` or hand-write the
 * `{"type":"subscribe",...}` frame themselves.
 */
export class StorageRealtimeClient {
  private socket?: WebSocket;
  private connectPromise?: Promise<void>;
  private readonly listeners = new Set<StorageEventHandler>();

  constructor(private readonly client: HttpClient) {}

  /** Fires `handler` for every `file.uploaded` event on the `"storage"` channel. Returns an unsubscribe function. */
  onUploaded(handler: StorageFileEventHandler): Unsubscribe {
    return this.subscribe((message) => {
      if (message.event === 'file.uploaded') {
        handler(message.data);
      }
    });
  }

  /** Fires `handler` for every `file.deleted` event on the `"storage"` channel. Returns an unsubscribe function. */
  onDeleted(handler: StorageFileEventHandler): Unsubscribe {
    return this.subscribe((message) => {
      if (message.event === 'file.deleted') {
        handler(message.data);
      }
    });
  }

  /** Fires `handler` for every event on the `"storage"` channel, regardless of type. Returns an unsubscribe function. */
  subscribe(handler: StorageEventHandler): Unsubscribe {
    this.listeners.add(handler);
    void this.ensureConnected();
    return () => {
      this.listeners.delete(handler);
    };
  }

  /** Closes the underlying WebSocket connection, if one is open, and clears every registered handler. */
  disconnect(): void {
    this.socket?.close();
    this.socket = undefined;
    this.connectPromise = undefined;
    this.listeners.clear();
  }

  private ensureConnected(): Promise<void> {
    if (this.connectPromise) {
      return this.connectPromise;
    }

    this.connectPromise = new Promise<void>((resolve, reject) => {
      const socket = new WebSocket(this.buildRealtimeUrl());
      this.socket = socket;

      socket.onopen = () => {
        socket.send(JSON.stringify({ type: 'subscribe', channel: 'storage' }));
        resolve();
      };

      socket.onmessage = (event: MessageEvent) => {
        const message = parseStorageRealtimeMessage(event.data);
        if (!message) return;
        for (const listener of this.listeners) {
          listener(message);
        }
      };

      socket.onerror = () => {
        reject(new Error('Storage realtime connection failed.'));
      };

      socket.onclose = () => {
        this.connectPromise = undefined;
        this.socket = undefined;
      };
    });

    return this.connectPromise;
  }

  /** Builds `wss://.../v1/realtime?api_key=...` from the shared client's configured base URL and API key (docs/storage.md "Real-time Events"). */
  private buildRealtimeUrl(): string {
    const httpUrl = this.client.resolveUrl('/realtime');
    const wsUrl = httpUrl.replace(/^http/, 'ws');
    const apiKey = this.client.getApiKey();
    return apiKey ? `${wsUrl}?api_key=${encodeSegment(apiKey)}` : wsUrl;
  }
}

function parseStorageRealtimeMessage(raw: unknown): StorageRealtimeMessage | null {
  if (typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StorageRealtimeMessage>;
    if (parsed && (parsed.event === 'file.uploaded' || parsed.event === 'file.deleted') && parsed.data) {
      return parsed as StorageRealtimeMessage;
    }
    return null;
  } catch {
    return null;
  }
}
