/**
 * Local bookkeeping of which channels this connection is currently
 * subscribed to (docs/realtime.md §5 SubscriptionManager — mirrored
 * client-side). Pure state; channels.ts owns the wire protocol interaction
 * (sending `subscribe`/`unsubscribe` frames), this registry just tracks
 * the result so `subscriptions()`/`isSubscribed()` never need a round trip
 * to the server.
 */
export class SubscriptionRegistry {
  private readonly channels = new Set<string>();

  add(channel: string): void {
    this.channels.add(channel);
  }

  remove(channel: string): void {
    this.channels.delete(channel);
  }

  has(channel: string): boolean {
    return this.channels.has(channel);
  }

  list(): string[] {
    return [...this.channels];
  }

  /** Clears all tracked subscriptions — called on disconnect, since the server drops them too. */
  clear(): void {
    this.channels.clear();
  }
}
