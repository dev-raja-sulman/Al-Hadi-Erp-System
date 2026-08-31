import crypto from 'crypto';

const TOKEN_SECRET = process.env.RECORDING_TOKEN_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'recording_token_fallback_secret');
if (process.env.NODE_ENV === 'production' && !TOKEN_SECRET) {
  throw new Error('FATAL: RECORDING_TOKEN_SECRET environment variable is missing in production.');
}

const TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes

export interface SignedTokenPayload {
  recordingId: string;
  userId: string;
  expiresAt: number; // Unix timestamp (seconds)
}

/**
 * Generates a time-limited HMAC-SHA256 signed token encoding the userId
 * and recordingId. The token is URL-safe base64.
 *
 * Payload format (joined by ':'):
 *   recordingId : userId : expiresAt
 *
 * Signature: HMAC-SHA256(payload, TOKEN_SECRET)
 *
 * Final token: base64url(payload) + '.' + base64url(signature)
 */
export const signAccessToken = (recordingId: string, userId: string): string => {
  const expiresAt = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;
  const payload = `${recordingId}:${userId}:${expiresAt}`;
  const payloadB64 = Buffer.from(payload).toString('base64url');

  const sig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(payload)
    .digest('base64url');

  return `${payloadB64}.${sig}`;
};

/**
 * Verifies a signed access token.
 * Returns the decoded payload on success, or null if the token is
 * expired, tampered with, or malformed.
 */
export const verifyAccessToken = (token: string): SignedTokenPayload | null => {
  try {
    const [payloadB64, sig] = token.split('.');
    if (!payloadB64 || !sig) return null;

    const payload = Buffer.from(payloadB64, 'base64url').toString('utf8');
    const parts = payload.split(':');
    if (parts.length !== 3) return null;

    const [recordingId, userId, expiresAtStr] = parts;
    const expiresAt = parseInt(expiresAtStr, 10);

    // Timing-safe signature comparison to prevent timing attacks
    const expectedSig = crypto
      .createHmac('sha256', TOKEN_SECRET)
      .update(payload)
      .digest('base64url');

    const sigBuffer = Buffer.from(sig);
    const expectedBuffer = Buffer.from(expectedSig);

    if (
      sigBuffer.length !== expectedBuffer.length ||
      !crypto.timingSafeEqual(sigBuffer, expectedBuffer)
    ) {
      return null;
    }

    // Check expiry
    if (Math.floor(Date.now() / 1000) > expiresAt) return null;

    return { recordingId, userId, expiresAt };
  } catch {
    return null;
  }
};
