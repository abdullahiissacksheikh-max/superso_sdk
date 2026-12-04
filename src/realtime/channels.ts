import { IChannelsModule, IRealtimeConnection, IRealtimeEventEmitter } from './interfaces.js';
import { EventFrame, SubscribedFrame, UnsubscribedFrame } from './protocol.js';
import { SubscriptionRegistry } from './subscriptions.js';
import { DatabaseCollectionEventPayload, DatabaseEventPayload, inferChannelType, RealtimeChannelType } from './types.js';

/**
 * ChannelsModule implements docs/realtime.md §8 (Channel System):
 * subscribe, unsubscribe, and channel-type inference. Every request is
 * sent through the shared `RealtimeConnection` (`connection.sendAndAwait`)
 * and correlated to the server's `subscribed`/`unsubscribed` acknowledgement
 * — no raw frame construction happens outside protocol.ts. Exposed at
 * `superso.realtime.channels` (and its methods are also promoted onto the
 * root `realtime` object — see realtime.ts).
 */
export class ChannelsModule implements IChannelsModule {
  private readonly registry = new SubscriptionRegistry();

  constructor(private readonly connection: IRealtimeConnection) {}

  /** Sends `{"type":"subscribe","channel":...}` and waits for `subscribed` (docs/realtime.md §8, §12). */
  async subscribe(channel: string): Promise<void> {
    await this.connection.sendAndAwait<SubscribedFrame>({ type: 'subscribe', channel });
    this.registry.add(channel);
  }

  /** Sends `{"type":"unsubscribe","channel":...}` and waits for `unsubscribed`. */
  async unsubscribe(channel: string): Promise<void> {
    await this.connection.sendAndAwait<UnsubscribedFrame>({ type: 'unsubscribe', channel });
    this.registry.remove(channel);
  }

  /** Every channel this connection is currently subscribed to. */
  subscriptions(): string[] {
    return this.registry.list();
  }

  isSubscribed(channel: string): boolean {
    return this.registry.has(channel);
  }

  /** Infers the channel type from its name per the documented prefix rules (docs/realtime.md §8). */
  channelType(channel: string): RealtimeChannelType {
    return inferChannelType(channel);
  }

  /** Clears local subscription bookkeeping — called by realtime.ts on disconnect. */
  reset(): void {
    this.registry.clear();
  }
}

/**
 * A channel handle scoped to a single database collection or document
 * (docs/realtime.md §11). `collection.created()`/`collection.deleted()`
 * only fire on a handle returned by `DatabaseChannels.collection()` — the
 * backend publishes those two events on the collection-level channel only
 * (there's no single document to scope a collection lifecycle event to),
 * but they're exposed here regardless of which handle you're on since a
 * document-scoped handle simply never receives them (the event name never
 * matches).
 */
export interface DatabaseChannelHandle {
  readonly channel: string;
  subscribe(): Promise<void>;
  unsubscribe(): Promise<void>;
  document: {
    created(handler: (payload: DatabaseEventPayload) => void): void;
    updated(handler: (payload: DatabaseEventPayload) => void): void;
    patched(handler: (payload: DatabaseEventPayload) => void): void;
    deleted(handler: (payload: DatabaseEventPayload) => void): void;
    restored(handler: (payload: DatabaseEventPayload) => void): void;
  };
  collection: {
    created(handler: (payload: DatabaseCollectionEventPayload) => void): void;
    deleted(handler: (payload: DatabaseCollectionEventPayload) => void): void;
  };
}

function createDatabaseChannelHandle(
  channels: ChannelsModule,
  emitter: IRealtimeEventEmitter,
  channel: string
): DatabaseChannelHandle {
  const onEvent = <T>(eventName: string, handler: (payload: T) => void) => {
    emitter.on<EventFrame>('event', (frame) => {
      if (frame.channel === channel && frame.event === eventName) {
        handler(frame.data as T);
      }
    });
  };

  return {
    channel,
    subscribe: () => channels.subscribe(channel),
    unsubscribe: () => channels.unsubscribe(channel),
    document: {
      created: (handler) => onEvent('database.document.created', handler),
      updated: (handler) => onEvent('database.document.updated', handler),
      patched: (handler) => onEvent('database.document.patched', handler),
      deleted: (handler) => onEvent('database.document.deleted', handler),
      restored: (handler) => onEvent('database.document.restored', handler),
    },
    collection: {
      created: (handler) => onEvent<DatabaseCollectionEventPayload>('database.collection.created', handler),
      deleted: (handler) => onEvent<DatabaseCollectionEventPayload>('database.collection.deleted', handler),
    },
  };
}

/** The `realtime.database` convenience namespace (docs/realtime.md §11 Database Integration). */
export interface DatabaseChannels {
  /** Scopes to `database:<collection>` — receives every document event in the collection, plus that collection's own lifecycle events (created/deleted). */
  collection(name: string): DatabaseChannelHandle;
  /** Scopes to `database:<collection>/<docId>` — receives events for one document only. */
  document(collection: string, docId: string): DatabaseChannelHandle;
}

/** Builds the `realtime.database` namespace so callers never construct `database:<collection>` names by hand. */
export function createDatabaseChannels(channels: ChannelsModule, emitter: IRealtimeEventEmitter): DatabaseChannels {
  return {
    collection: (name) => createDatabaseChannelHandle(channels, emitter, `database:${name}`),
    document: (collection, docId) => createDatabaseChannelHandle(channels, emitter, `database:${collection}/${docId}`),
  };
}
