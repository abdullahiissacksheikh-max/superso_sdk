import { HttpClient } from '../client/index.js';
import { encodeSegment } from '../utils/url.js';
import { ApiResponse } from '../types/index.js';
import { BucketError, withStorageErrors } from './errors.js';
import { IBucketModule } from './interfaces.js';
import { CreateBucketRequest, UpdateBucketRequest } from './requests.js';
import { StorageActionResult } from './responses.js';
import { StorageBucket } from './types.js';
import { validateCreateBucketRequest } from './validators.js';

/**
 * BucketModule implements every `storage.bucket` endpoint documented in
 * docs/storage.md ("Buckets" / "SDK API" — Bucket management). Exposed at
 * `superso.storage.bucket`.
 */
export class BucketModule implements IBucketModule {
  constructor(private readonly client: HttpClient) {}

  /** `POST /v1/storage/buckets` (write scope) — docs/storage.md "Buckets" — Create bucket. */
  create(request: CreateBucketRequest): Promise<ApiResponse<StorageBucket>> {
    validateCreateBucketRequest(request);
    return withStorageErrors(
      () => this.client.post<StorageBucket>('/storage/buckets', request),
      BucketError
    );
  }

  /** `GET /v1/storage/buckets` (read scope) — docs/storage.md "Bucket management" — list active buckets. */
  list(): Promise<ApiResponse<StorageBucket[]>> {
    return withStorageErrors(
      () => this.client.get<StorageBucket[]>('/storage/buckets'),
      BucketError
    );
  }

  /** `GET /v1/storage/buckets/:bucketId` (read scope) — docs/storage.md "Bucket management". */
  get(bucketId: string): Promise<ApiResponse<StorageBucket>> {
    return withStorageErrors(
      () => this.client.get<StorageBucket>(`/storage/buckets/${encodeSegment(bucketId)}`),
      BucketError
    );
  }

  /**
   * `PATCH /v1/storage/buckets/:bucketId` (write scope) — docs/storage.md
   * "Buckets" — Update bucket. All fields optional; omitting `quota_bytes`
   * leaves the current limit unchanged, `null`/`0`/negative makes it Unlimited.
   */
  update(bucketId: string, request: UpdateBucketRequest): Promise<ApiResponse<StorageBucket>> {
    return withStorageErrors(
      () => this.client.patch<StorageBucket>(`/storage/buckets/${encodeSegment(bucketId)}`, request),
      BucketError
    );
  }

  /** `DELETE /v1/storage/buckets/:bucketId` (delete scope) — docs/storage.md "Bucket management". */
  delete(bucketId: string): Promise<ApiResponse<StorageActionResult>> {
    return withStorageErrors(
      () => this.client.delete<StorageActionResult>(`/storage/buckets/${encodeSegment(bucketId)}`),
      BucketError
    );
  }
}
