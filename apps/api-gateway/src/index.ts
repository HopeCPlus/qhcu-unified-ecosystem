import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  evaluateSuperMeta7Gate,
  hmacSha256HexPrefixed,
  MIN_SECRET_BYTES,
  verifySovereignJwt,
  type GateEvaluationInput
} from '@qhcu/governance-core';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const horizonWebDir = path.resolve(__dirname, '../../horizon-web');

const app = express();
const PORT = Number(process.env.PORT || process.env.API_PORT || 3000);

app.use(express.json({ limit: '512kb' }));

function resolveServerSecret(): string | null {
  const candidate = process.env.SOVEREIGN_AUTH_SECRET || process.env.JWT_SECRET || '';
  if (Buffer.byteLength(candidate, 'utf8') < MIN_SECRET_BYTES) {
    return null;
  }
  return candidate;
}

const healthPayload = () => ({
  status: 'ok',
  service: '@qhcu/api-gateway',
  invariants: {
    mass_total: 10000.0,
    append_only_strict: true,
    crypto_standard: 'FIPS-180-4+RFC-2104'
  },
  timestamp: new Date().toISOString()
});

app.get('/health', (_req, res) => {
  res.json(healthPayload());
});

app.get('/api/health', (_req, res) => {
  res.json(healthPayload());
});

app.post('/api/governance/evaluate', (req, res) => {
  const body = req.body as Partial<GateEvaluationInput> | null;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    res.status(400).json({ error: 'INVALID_PAYLOAD', k3_verdict: -1, gate_status: 'FAIL_CLOSED' });
    return;
  }

  const cs = body.conservation_state;
  if (
    typeof body.execution_id !== 'string' ||
    body.execution_id.trim().length === 0 ||
    typeof body.lifecycle_step !== 'number' ||
    typeof body.lifecycle_phase !== 'string' ||
    !cs ||
    typeof cs !== 'object'
  ) {
    res.status(400).json({
      error: 'MISSING_REQUIRED_FIELDS',
      k3_verdict: -1,
      gate_status: 'FAIL_CLOSED'
    });
    return;
  }

  const result = evaluateSuperMeta7Gate(body as GateEvaluationInput);
  const secret = resolveServerSecret();
  const receiptHmac = secret
    ? hmacSha256HexPrefixed(
        JSON.stringify({
          execution_id: body.execution_id,
          k3_verdict: result.k3_verdict,
          gate_status: result.gate_status,
          merkle_root: result.merkle_root,
          verified_at: result.verified_at
        }),
        secret
      )
    : null;

  const statusCode = result.k3_verdict === -1 ? 422 : 200;
  res.status(statusCode).json({
    ...result,
    receipt_hmac_sha256: receiptHmac,
    receipt_signed: receiptHmac !== null
  });
});

app.post('/api/governance/verify-token', (req, res) => {
  const secret = resolveServerSecret();
  if (!secret) {
    res.status(503).json({
      valid: false,
      k3_verdict: -1,
      reason: 'FAIL_CLOSED: Server signing secret is not configured'
    });
    return;
  }

  const authHeader = req.header('authorization');
  const bearerToken =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
  const bodyToken =
    req.body && typeof req.body === 'object' && typeof req.body.token === 'string'
      ? req.body.token.trim()
      : '';
  const token = bearerToken || bodyToken;

  if (!token) {
    res.status(400).json({ valid: false, k3_verdict: -1, reason: 'MISSING_TOKEN' });
    return;
  }

  const verified = verifySovereignJwt(token, secret, {
    expectedIssuer: process.env.JWT_ISSUER || undefined,
    expectedAudience: process.env.JWT_AUDIENCE || undefined
  });

  if (!verified.valid) {
    res.status(401).json({ valid: false, k3_verdict: -1, reason: verified.reason });
    return;
  }

  res.status(200).json({ valid: true, k3_verdict: 1, claims: verified.claims });
});

app.use(express.static(horizonWebDir));

app.get('*', (_req, res) => {
  res.sendFile(path.join(horizonWebDir, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[QHCU API Gateway] Listening on http://0.0.0.0:${PORT}`);
});


