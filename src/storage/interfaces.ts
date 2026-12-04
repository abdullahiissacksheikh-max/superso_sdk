/**
 * Per-submodule contracts for the Storage module. Each submodule class
 * implements the corresponding interface below, matching the pattern used
 * by the Realtime and Notification modules.
 */

import { ApiResponse } from '../types/index.js';
import { CreateBucketRequest, InitiateUploadRequest, ListFilesParams, UpdateBucketRequest, UploadFileOptions } from './requests.js';
import { ListFilesResult, StorageActionResult } from './responses.js';
import { StorageBucket, StorageFile, UploadSession } from './types.js';
import { UploadableFile } from './multipart.js';

export interface IBucketModule {
  create(request: CreateBucketRequest): Promise<ApiResponse<StorageBucket>>;
  list(): Promise<ApiResponse<StorageBucket[]>>;
  get(bucketId: string): Promise<ApiResponse<StorageBucket>>;
  update(bucketId: string, request: UpdateBucketRequest): Promise<ApiResponse<StorageBucket>>;
  delete(bucketId: string): Promise<ApiResponse<StorageActionResult>>;
}

export interface IFileModule {
  upload(file: UploadableFile, options: UploadFileOptions): Promise<ApiResponse<StorageFile>>;
  list(bucketId: string, params?: ListFilesParams): Promise<ApiResponse<ListFilesResult>>;
  get(fileId: string): Promise<ApiResponse<StorageFile>>;
  delete(fileId: string): Promise<ApiResponse<StorageActionResult>>;
}

export interface IChunkedUploadModule {
  create(request: InitiateUploadRequest): Promise<ApiResponse<UploadSession>>;
  status(uploadId: string): Promise<ApiResponse<UploadSession>>;
}
