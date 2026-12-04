/**
 * Shared OTP concerns reused by both email.ts and phone.ts, so purpose
 * namespacing is defined once instead of duplicated per channel.
 *
 * The API accepts any string for `purpose` — it exists purely to namespace
 * OTPs so a code issued for one flow can't be replayed against another
 * (docs/auth.md §6.9, §9.1). `OtpPurpose` lists only the values the docs
 * name explicitly; any other string remains valid.
 */
export const OtpPurpose = {
  PhoneLogin: 'phone_login',
  VerifyPhone: 'verify_phone',
  VerifyEmail: 'verify_email',
} as const;

export type KnownOtpPurpose = (typeof OtpPurpose)[keyof typeof OtpPurpose];

/** Every OTP send/verify endpoint documented in docs/auth.md returns `data: null`. */
export type OtpResult = null;
