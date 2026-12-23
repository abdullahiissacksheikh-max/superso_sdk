import { HttpClient } from '../client/index.js';
import { encodeSegment } from '../utils/url.js';
import { ApiResponse } from '../types/index.js';
import { toStorageQuery } from './client.js';
import { UploadError, withStorageErrors } from './errors.js';
import { IFileModule } from './interfaces.js';
import { UploadableFile } from './multipart.js';
import { CreateTokenOptions, ListFilesParams, UploadFileOptions } from './requests.js';
import { StorageSignedToken } from './types.js';
import { ListFilesResult, StorageActionResult } from './responses.js';
import { StorageFile } from './types.js';
import { UploadService } from './upload.js';

/**
 * FileModule implements every `storage.file` endpoint documented in
 * docs/storage.md ("Files" / "SDK API" — File operations). Exposed at
 * `superso.storage.file`.
 *
 * There is intentionally no `update()` method: `PATCH /files/:fileId` is
 * documented only under the Admin Dashboard API
 * (`/api/v1/projects/:projectId/storage/files/:fileId`, `Authorization:
 * Bearer <admin_jwt>`) — the `X-API-Key`-authenticated SDK route table
 * (`backend/internal/modules/storage/sdk/routes/sdk_storage_routes.go`) has
 * no `PATCH /v1/storage/files/:fileId` route at all, so no method is
 * exposed for it here rather than shipping a call that would 404.
 */
export class FileModule implements IFileModule {
  private readonly uploadService: UploadService;

  constructor(private readonly client: HttpClient) {
    this.uploadService = new UploadService(client);
  }

  /**
   * `POST /v1/storage/files/upload` (multipart/form-data, write scope) —
   * docs/storage.md "Upload file" / "Multipart Upload Requirements". Hides
   * every multipart detail — `FormData` construction, runtime detection,
   * the `Content-Type: multipart/form-data; boundary=...` header — behind a
   * single call: `storage.file.upload(file, { bucketId, path, metadata,
   * tags, visibility })`.
   */
  upload(file: UploadableFile, options: UploadFileOptions): Promise<ApiResponse<StorageFile>> {
    return this.uploadService.upload(file, options);
  }

  /** `GET /v1/storage/buckets/:bucketId/files` (read scope) — docs/storage.md "List files". */
  list(bucketId: string, params?: ListFilesParams): Promise<ApiResponse<ListFilesResult>> {
    return withStorageErrors(
      () =>
        this.client.get<ListFilesResult>(`/storage/buckets/${encodeSegment(bucketId)}/files`, {
          query: toStorageQuery(params),
        }),
      UploadError
    );
  }

  /** `GET /v1/storage/files/:fileId` (read scope) — docs/storage.md "File operations". */
  get(fileId: string): Promise<ApiResponse<StorageFile>> {
    return withStorageErrors(
      () => this.client.get<StorageFile>(`/storage/files/${encodeSegment(fileId)}`),
      UploadError
    );
  }

  /** `DELETE /v1/storage/files/:fileId` (write scope) — docs/storage.md "Delete file". Removes from both provider and database; broadcasts `file.deleted`. */
  delete(fileId: string): Promise<ApiResponse<StorageActionResult>> {
    return withStorageErrors(
      () => this.client.delete<StorageActionResult>(`/storage/files/${encodeSegment(fileId)}`),
      UploadError
    );
  }

  /**
   * `POST /v1/storage/files/:fileId/tokens` (write scope) —
   * Creates a time-limited signed-URL access token for a private file.
   * Needs the `storage.manage` policy, which trusted server keys pass by default.
   * Returns a `StorageSignedToken` including the signed URL.
   */
  createToken(fileId: string, options?: CreateTokenOptions): Promise<ApiResponse<StorageSignedToken>> {
    const body: Record<string, unknown> = { expires_in: options?.expiresIn ?? 3600 };
    if (options?.maxDownloads !== undefined) body['max_downloads'] = options.maxDownloads;
    if (options?.ipWhitelist?.length) body['ip_whitelist'] = options.ipWhitelist;
    return withStorageErrors(
      () => this.client.post<StorageSignedToken>(`/storage/files/${encodeSegment(fileId)}/tokens`, body),
      UploadError
    );
  }
}
