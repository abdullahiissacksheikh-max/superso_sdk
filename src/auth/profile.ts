import { HttpClient } from '../client/index.js';
import { ApiResponse } from '../types/index.js';
import { IProfileModule } from './interfaces.js';
import { AuthProfile, UpdateProfileRequest } from './types.js';

/**
 * ProfileModule implements §5.6 Update Profile from docs/auth.md.
 * `PATCH /auth/profile` — only fields present in the request body are
 * updated; omitted fields remain unchanged.
 */
export class ProfileModule implements IProfileModule {
  constructor(private readonly client: HttpClient) {}

  update(body: UpdateProfileRequest): Promise<ApiResponse<AuthProfile>> {
    return this.client.patch<AuthProfile>('/auth/profile', body);
  }
}
