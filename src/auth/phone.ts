import { HttpClient } from '../client/index.js';
import { withSessionCapture } from './capture.js';
import { ApiResponse } from '../types/index.js';
import { IPhoneModule } from './interfaces.js';
import {
  ChangePhoneRequest,
  ConfirmPhoneChangeRequest,
  LoginResponse,
  PhoneLoginRequest,
  SendPhoneOtpRequest,
  VerifyPhoneOtpRequest,
} from './types.js';

/**
 * PhoneModule implements §9 Phone Authentication from docs/auth.md — a
 * fully passwordless flow: send an OTP by SMS, then submit it to verify or
 * log in. Exposed at `superso.auth.phone`.
 */
export class PhoneModule implements IPhoneModule {
  constructor(private readonly client: HttpClient) {}

  /** `POST /auth/phone/send-otp` — sends a 6-digit OTP via SMS. */
  sendOTP(body: SendPhoneOtpRequest): Promise<ApiResponse<null>> {
    return this.client.post<null>('/auth/phone/send-otp', body);
  }

  /**
   * `POST /auth/phone/verify-otp` — validates an OTP for a phone number
   * and purpose without logging the user in (phone verification flows).
   */
  verifyOTP(body: VerifyPhoneOtpRequest): Promise<ApiResponse<null>> {
    return this.client.post<null>('/auth/phone/verify-otp', body);
  }

  /**
   * `POST /auth/phone/login` — authenticates with phone + OTP. If no
   * account exists for the phone number, one is created automatically
   * (passwordless auto-registration).
   */
  login(body: PhoneLoginRequest): Promise<ApiResponse<LoginResponse>> {
    return withSessionCapture(this.client, this.client.post<LoginResponse>('/auth/phone/login', body));
  }

  /**
   * `POST /auth/phone/change` — initiates a phone number change. Sends an
   * OTP to the new number. Requires an active access token.
   */
  change(body: ChangePhoneRequest): Promise<ApiResponse<null>> {
    return this.client.post<null>('/auth/phone/change', body);
  }

  /**
   * `POST /auth/phone/confirm-change` — completes the phone number change
   * by validating the OTP sent to the new number.
   */
  confirmChange(body: ConfirmPhoneChangeRequest): Promise<ApiResponse<null>> {
    return this.client.post<null>('/auth/phone/confirm-change', body);
  }
}
