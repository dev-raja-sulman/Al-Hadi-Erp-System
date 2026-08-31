"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.verifyAccessToken = exports.signAccessToken = void 0;
const crypto_1 = __importDefault(require("crypto"));
const TOKEN_SECRET = process.env.RECORDING_TOKEN_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'recording_token_fallback_secret');
if (process.env.NODE_ENV === 'production' && !TOKEN_SECRET) {
    throw new Error('FATAL: RECORDING_TOKEN_SECRET environment variable is missing in production.');
}
const TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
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
const signAccessToken = (recordingId, userId) => {
    const expiresAt = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;
    const payload = `${recordingId}:${userId}:${expiresAt}`;
    const payloadB64 = Buffer.from(payload).toString('base64url');
    const sig = crypto_1.default
        .createHmac('sha256', TOKEN_SECRET)
        .update(payload)
        .digest('base64url');
    return `${payloadB64}.${sig}`;
};
exports.signAccessToken = signAccessToken;
/**
 * Verifies a signed access token.
 * Returns the decoded payload on success, or null if the token is
 * expired, tampered with, or malformed.
 */
const verifyAccessToken = (token) => {
    try {
        const [payloadB64, sig] = token.split('.');
        if (!payloadB64 || !sig)
            return null;
        const payload = Buffer.from(payloadB64, 'base64url').toString('utf8');
        const parts = payload.split(':');
        if (parts.length !== 3)
            return null;
        const [recordingId, userId, expiresAtStr] = parts;
        const expiresAt = parseInt(expiresAtStr, 10);
        // Timing-safe signature comparison to prevent timing attacks
        const expectedSig = crypto_1.default
            .createHmac('sha256', TOKEN_SECRET)
            .update(payload)
            .digest('base64url');
        const sigBuffer = Buffer.from(sig);
        const expectedBuffer = Buffer.from(expectedSig);
        if (sigBuffer.length !== expectedBuffer.length ||
            !crypto_1.default.timingSafeEqual(sigBuffer, expectedBuffer)) {
            return null;
        }
        // Check expiry
        if (Math.floor(Date.now() / 1000) > expiresAt)
            return null;
        return { recordingId, userId, expiresAt };
    }
    catch {
        return null;
    }
};
exports.verifyAccessToken = verifyAccessToken;
