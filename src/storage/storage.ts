import { HttpClient } from '../client/index.js';
import { SdkModule } from '../interfaces/index.js';
import { BucketModule } from './bucket.js';
import { ChunkedUploadModule } from './chunked.js';
import { FileModule } from './file.js';
import {
  StorageEventHandler,
  StorageFileEventHandler,
  StorageRealtimeClient,
  Unsubscribe,
} from './realtime.js';

/**
 * StorageModule is the composition root for every `X-API-Key`-authenticated
 * endpoint documented in docs/storage.md's "SDK API" section. Every
 * submodule receives only the shared `HttpClient` — no submodule builds its
 * own headers, base URL, or Authorization logic — and developers never
 * write a raw `/v1/storage/...` URL themselves:
 *
 *   await storage.bucket.create({ name, provider, ... })
 *   await storage.bucket.list()
 *   await storage.bucket.get(bucketId)
 *   await storage.bucket.update(bucketId, { ... })
 *   await storage.bucket.delete(bucketId)
 *
 *   await storage.file.upload(file, { bucketId, path, metadata, tags, visibility })
 *   await storage.file.list(bucketId)
 *   await storage.file.get(fileId)
 *   await storage.file.delete(fileId)
 *
 *   await storage.uploads.create({ bucket_id, file_name, mime_type, total_size, chunk_size })
 *   await storage.uploads.status(uploadId)
 *
 *   storage.onUploaded((file) => { ... })
 *   storage.onDeleted((file) => { ... })
 *   storage.subscribe((event) => { ... })
 *
 * Scope note: `file.update()`, `tokens`, `providers`, `usage`, `logs`, and
 * `webhooks` are NOT exposed here. docs/storage.md documents those only
 * under the Admin Dashboard API (`Authorization: Bearer <admin_jwt>`,
 * `/api/v1/projects/:projectId/storage/*`) — a different authentication
 * model than this SDK's `X-API-Key`-only design. The backend's SDK route
 * table (`backend/internal/modules/storage/sdk/routes/sdk_storage_routes.go`)
 * confirms there is no `X-API-Key` equivalent for any of them. See
 * types.ts for the documented data shapes of those Admin-only resources
 * (`StorageSignedToken`, `StorageProviderConfig`, `StorageUsage`,
 * `StorageActivityLog`, `StorageWebhook`), kept for typing purposes only.
 *
 * Authentication is always automatic — every call is routed through the
 * shared `HttpClient`, which attaches `x-api-key` from `SupersoConfig`.
 * Application code never touches headers, `Authorization`, or `Bearer`.
 */
export class StorageModule implements SdkModule {
  private readonly realtimeClient: StorageRealtimeClient;

  readonly bucket: BucketModule;
  readonly file: FileModule;
  readonly uploads: ChunkedUploadModule;

  constructor(readonly client: HttpClient) {
    this.bucket = new BucketModule(client);
    this.file = new FileModule(client);
    this.uploads = new ChunkedUploadModule(client);
    this.realtimeClient = new StorageRealtimeClient(client);
  }

  /** Subscribes to `file.uploaded` events on the `"storage"` realtime channel (docs/storage.md "Real-time Events"). */
  onUploaded(handler: StorageFileEventHandler): Unsubscribe {
    return this.realtimeClient.onUploaded(handler);
  }

  /** Subscribes to `file.deleted` events on the `"storage"` realtime channel (docs/storage.md "Real-time Events"). */
  onDeleted(handler: StorageFileEventHandler): Unsubscribe {
    return this.realtimeClient.onDeleted(handler);
  }

  /** Subscribes to every event on the `"storage"` realtime channel, regardless of type. */
  subscribe(handler: StorageEventHandler): Unsubscribe {
    return this.realtimeClient.subscribe(handler);
  }

  /** Closes the realtime connection opened by `onUploaded()`/`onDeleted()`/`subscribe()`, if any. */
  disconnectRealtime(): void {
    this.realtimeClient.disconnect();
  }
}
