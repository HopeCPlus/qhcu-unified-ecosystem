import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const MIN_SECRET_BYTES = 32;
export const SHA256_HEX_REGEX = /^0x[0-9a-fA-F]{64}$/;

export type AuthorityLevel = 'H0' | 'OPERATOR' | 'MEMBER' | 'PUBLIC';

export interface SovereignJwtClaims {
  sub: string;
  iss: string;
  aud: string;
  authority_level: AuthorityLevel;
  iat: number;
  exp: number;
}

export interface JwtVerificationResult {
  valid: boolean;
  reason?: string;
  claims?: SovereignJwtClaims;
}

/**
 * FIPS 180-4 SHA-256 digest returned as lowercase 64-hex string (no 0x prefix).
 */
export function sha256Hex(input: string | Uint8Array): string {
  return createHash('sha256').update(input).digest('hex');
}

/**
 * FIPS 180-4 SHA-256 digest returned as 0x-prefixed 64-hex string.
 */
export function sha256HexPrefixed(input: string | Uint8Array): string {
  return '0x' + sha256Hex(input);
}

/**
 * Validate server-side signing secret meets minimum 256-bit (32-byte) entropy boundary.
 */
export function assertValidSecret(secret: string): void {
  if (typeof secret !== 'string' || Buffer.byteLength(secret, 'utf8') < MIN_SECRET_BYTES) {
    throw new Error(`FAIL_CLOSED: Signing secret must be at least ${MIN_SECRET_BYTES} bytes.`);
  }
}

/**
 * RFC 2104 HMAC-SHA256 returned as 0x-prefixed 64-hex digest.
 */
export function hmacSha256HexPrefixed(payload: string | Uint8Array, secret: string): string {
  assertValidSecret(secret);
  return '0x' + createHmac('sha256', secret).update(payload).digest('hex');
}

/**
 * Constant-time RFC 2104 HMAC-SHA256 verification using crypto.timingSafeEqual.
 */
export function verifyHmacSha256ConstantTime(
  payload: string | Uint8Array,
  signatureHexPrefixed: string,
  secret: string
): boolean {
  if (typeof secret !== 'string' || Buffer.byteLength(secret, 'utf8') < MIN_SECRET_BYTES) {
    return false;
  }
  if (typeof signatureHexPrefixed !== 'string' || !SHA256_HEX_REGEX.test(signatureHexPrefixed)) {
    return false;
  }

  const expectedHex = createHmac('sha256', secret).update(payload).digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const actualBuf = Buffer.from(signatureHexPrefixed.slice(2).toLowerCase(), 'hex');

  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, actualBuf);
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

const VALID_AUTHORITY_LEVELS = new Set<AuthorityLevel>(['H0', 'OPERATOR', 'MEMBER', 'PUBLIC']);

/**
 * Sign a HOPECPLUS HS256 JWT using RFC 2104 HMAC-SHA256.
 */
export function signSovereignJwt(claims: SovereignJwtClaims, secret: string): string {
  assertValidSecret(secret);
  const headerB64 = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadB64 = base64UrlEncode(JSON.stringify(claims));
  const signingInput = `${headerB64}.${payloadB64}`;
  const sigBuf = createHmac('sha256', secret).update(signingInput).digest();
  return `${signingInput}.${base64UrlEncode(sigBuf)}`;
}

/**
 * Fail-closed HS256 JWT verification with strict algorithm lock, constant-time HMAC check,
 * issuer/audience binding, and expiration verification.
 */
export function verifySovereignJwt(
  token: string,
  secret: string,
  options?: { expectedIssuer?: string; expectedAudience?: string; nowEpochSec?: number }
): JwtVerificationResult {
  if (typeof secret !== 'string' || Buffer.byteLength(secret, 'utf8') < MIN_SECRET_BYTES) {
    return { valid: false, reason: 'SIGNING_SECRET_UNAVAILABLE_OR_WEAK' };
  }
  if (typeof token !== 'string' || token.length === 0 || token.length > 4096) {
    return { valid: false, reason: 'MALFORMED_TOKEN' };
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return { valid: false, reason: 'INVALID_JWT_SEGMENT_COUNT' };
  }

  const [headerB64, payloadB64, sigB64] = parts;
  let header: { alg?: unknown; typ?: unknown };
  let payload: Partial<SovereignJwtClaims>;

  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString('utf8'));
    payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8'));
  } catch {
    return { valid: false, reason: 'INVALID_BASE64_OR_JSON' };
  }

  if (header.alg !== 'HS256' || header.typ !== 'JWT') {
    return { valid: false, reason: 'UNSUPPORTED_JWT_ALGORITHM' };
  }

  const signingInput = `${headerB64}.${payloadB64}`;
  const expectedSig = createHmac('sha256', secret).update(signingInput).digest();
  const actualSig = base64UrlDecode(sigB64);

  if (expectedSig.length !== actualSig.length || !timingSafeEqual(expectedSig, actualSig)) {
    return { valid: false, reason: 'INVALID_SIGNATURE' };
  }

  if (
    typeof payload.sub !== 'string' ||
    payload.sub.length === 0 ||
    typeof payload.iss !== 'string' ||
    typeof payload.aud !== 'string' ||
    typeof payload.iat !== 'number' ||
    typeof payload.exp !== 'number' ||
    !VALID_AUTHORITY_LEVELS.has(payload.authority_level as AuthorityLevel)
  ) {
    return { valid: false, reason: 'INVALID_CLAIMS_SCHEMA' };
  }

  const nowSec = options?.nowEpochSec ?? Math.floor(Date.now() / 1000);
  if (payload.exp <= nowSec) {
    return { valid: false, reason: 'TOKEN_EXPIRED' };
  }
  if (options?.expectedIssuer && payload.iss !== options.expectedIssuer) {
    return { valid: false, reason: 'ISSUER_MISMATCH' };
  }
  if (options?.expectedAudience && payload.aud !== options.expectedAudience) {
    return { valid: false, reason: 'AUDIENCE_MISMATCH' };
  }

  return {
    valid: true,
    claims: payload as SovereignJwtClaims
  };
}
