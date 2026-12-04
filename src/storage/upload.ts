import { HttpClient } from '../client/index.js';
import { ApiResponse } from '../types/index.js';
import { UploadError, withStorageErrors } from './errors.js';
import { buildUploadFormData, UploadableFile } from './multipart.js';
import { UploadFileOptions } from './requests.js';
import { StorageFile } from './types.js';
import { validateUploadFileOptions } from './validators.js';

/**
 * UploadService implements `POST /v1/storage/files/upload`
 * (docs/storage.md "Upload file" / "Multipart Upload Requirements"). This is
 * the only place the actual multipart request is sent — file.ts's `upload()`
 * delegates here rather than duplicating the `FormData`-building and HTTP
 * call. Multipart complexity (runtime detection, field encoding, the
 * `multipart/form-data; boundary=...` Content-Type) is fully hidden: callers
 * only ever provide the file plus a plain options object.
 */
export class UploadService {
  constructor(private readonly client: HttpClient) {}

  upload(file: UploadableFile, options: UploadFileOptions): Promise<ApiResponse<StorageFile>> {
    validateUploadFileOptions(options);
    const formData = buildUploadFormData(file, options);
    return withStorageErrors(
      () => this.client.postFormData<StorageFile>('/storage/files/upload', formData),
      UploadError
    );
  }
}
