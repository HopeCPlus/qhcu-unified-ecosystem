import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  sha256HexPrefixed,
  hmacSha256HexPrefixed,
  verifyHmacSha256ConstantTime,
  signSovereignJwt,
  verifySovereignJwt
} from './crypto';
import {
  GENESIS_ANCHOR,
  composeK3,
  checkAntiEnel,
  computeCanonicalEntryHash,
  evaluateSuperMeta7Gate,
  type LedgerChainEntry
} from './gatekeeper';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../../..');

const TEST_SECRET = 'qhcu-r1-unit-test-secret-key-256bit-boundary-0001';

function buildValidLedger(): LedgerChainEntry[] {
  const base = {
    ledger_seq: 1,
    execution_id: 'EX-2041-SOVEREIGN',
    reality_domain: 'R2' as const,
    sim_time_sec: 0,
    event_type: 'SYSTEM_BOOT',
    target_id: 'SYSTEM_ROOT',
    summary: 'Genesis boot verification',
    payload: { mass_total: 10000.0 },
    prev_hash: GENESIS_ANCHOR
  };
  const entry_hash = computeCanonicalEntryHash(base, GENESIS_ANCHOR);
  return [{ ...base, entry_hash }];
}

test('FIPS 180-4 SHA-256 matches canonical HopeCpluS_QHCU_10000 parity vector', () => {
  const digest = sha256HexPrefixed('HopeCpluS_QHCU_10000');
  assert.equal(
    digest,
    '0x482960f26ce8666a2a1b29ec10f2f82289542dc41947af3c626c62ed9a8f1f79'
  );
});

test('RFC 2104 HMAC-SHA256 constant-time verification accepts valid and rejects tampered/weak keys', () => {
  const payload = 'EX-2041-SOVEREIGN:PASS:STEP-7';
  const sig = hmacSha256HexPrefixed(payload, TEST_SECRET);

  assert.equal(verifyHmacSha256ConstantTime(payload, sig, TEST_SECRET), true);
  assert.equal(verifyHmacSha256ConstantTime(payload + '!', sig, TEST_SECRET), false);
  assert.equal(
    verifyHmacSha256ConstantTime(payload, sig, 'wrong-secret-key-with-more-than-32-bytes-length'),
    false
  );
  assert.equal(verifyHmacSha256ConstantTime(payload, sig, 'too-short'), false);
  assert.throws(() => hmacSha256HexPrefixed(payload, 'short-secret'), /FAIL_CLOSED/);
});

test('HOPECPLUS HS256 JWT guard enforces constant-time signature, issuer/audience, and expiration', () => {
  const now = 1_800_000_000;
  const token = signSovereignJwt(
    {
      sub: 'user-h0-root',
      iss: 'https://account.hopecplus.com',
      aud: 'qhcu.hopecplus.com',
      authority_level: 'H0',
      iat: now,
      exp: now + 3600
    },
    TEST_SECRET
  );

  const ok = verifySovereignJwt(token, TEST_SECRET, {
    expectedIssuer: 'https://account.hopecplus.com',
    expectedAudience: 'qhcu.hopecplus.com',
    nowEpochSec: now + 60
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.claims?.authority_level, 'H0');

  const expired = verifySovereignJwt(token, TEST_SECRET, { nowEpochSec: now + 7200 });
  assert.equal(expired.valid, false);
  assert.equal(expired.reason, 'TOKEN_EXPIRED');

  const badAud = verifySovereignJwt(token, TEST_SECRET, {
    expectedAudience: 'other.example.com',
    nowEpochSec: now + 60
  });
  assert.equal(badAud.valid, false);
  assert.equal(badAud.reason, 'AUDIENCE_MISMATCH');

  const tamperedParts = token.split('.');
  tamperedParts[1] = Buffer.from(
    JSON.stringify({
      sub: 'attacker',
      iss: 'https://account.hopecplus.com',
      aud: 'qhcu.hopecplus.com',
      authority_level: 'H0',
      iat: now,
      exp: now + 99999
    })
  ).toString('base64url');
  const tampered = verifySovereignJwt(tamperedParts.join('.'), TEST_SECRET, { nowEpochSec: now });
  assert.equal(tampered.valid, false);
  assert.equal(tampered.reason, 'INVALID_SIGNATURE');
});

test('Kleene K3 composition and Anti-Enel Circuit Breaker enforce fail-closed governance', () => {
  assert.equal(composeK3(1, 1, 1), 1);
  assert.equal(composeK3(1, 0, 1), 0);
  assert.equal(composeK3(1, 0, -1), -1);
  assert.equal(composeK3(), 0);

  const tripped = checkAntiEnel(0.98, null);
  assert.equal(tripped.tripped, true);
  assert.equal(tripped.verdict, -1);

  const validHash = sha256HexPrefixed('external-r1-run-artifact');
  const cleared = checkAntiEnel(0.98, validHash);
  assert.equal(cleared.tripped, false);
  assert.equal(cleared.verdict, 1);
});

test('SUPER-META7 Gatekeeper enforces INV-01, INV-02, INV-03, and HOLD on missing ledger', () => {
  const validLedger = buildValidLedger();

  const passRes = evaluateSuperMeta7Gate({
    execution_id: 'EX-2041-SOVEREIGN',
    lifecycle_step: 7,
    lifecycle_phase: 'CONSOLIDATION',
    conservation_state: {
      total_mass: 10000.0,
      ambient_mass: 2000.0,
      nodes_energy: 7500.0,
      in_flight_energy: 300.0,
      residue_mass: 200.0
    },
    max_edge_conductance: 1.2,
    confidence_score: 0.9,
    ledger_entries: validLedger
  });
  assert.equal(passRes.k3_verdict, 1);
  assert.equal(passRes.gate_status, 'PASS');
  assert.deepEqual(passRes.sovereign_invariants, {
    inv_01_mass_conservation: true,
    inv_02_append_only_strict: true,
    inv_03_anti_monopoly: true
  });

  // Missing ledger -> HOLD (K3 = 0)
  const holdRes = evaluateSuperMeta7Gate({
    execution_id: 'EX-2041-SOVEREIGN',
    lifecycle_step: 7,
    lifecycle_phase: 'CONSOLIDATION',
    conservation_state: {
      total_mass: 10000.0,
      ambient_mass: 2000.0,
      nodes_energy: 7500.0,
      in_flight_energy: 300.0,
      residue_mass: 200.0
    }
  });
  assert.equal(holdRes.k3_verdict, 0);
  assert.equal(holdRes.gate_status, 'HOLD');

  // INV-01 violation -> FAIL_CLOSED (-1)
  const massFail = evaluateSuperMeta7Gate({
    execution_id: 'EX-2041-SOVEREIGN',
    lifecycle_step: 7,
    lifecycle_phase: 'CONSOLIDATION',
    conservation_state: {
      total_mass: 10000.0,
      ambient_mass: 2000.0,
      nodes_energy: 7500.5,
      in_flight_energy: 300.0,
      residue_mass: 200.0
    },
    ledger_entries: validLedger
  });
  assert.equal(massFail.k3_verdict, -1);
  assert.equal(massFail.gate_status, 'FAIL_CLOSED');
  assert.equal(massFail.sovereign_invariants.inv_01_mass_conservation, false);

  // INV-03 anti-monopoly violation (node fraction > 86.71%) -> FAIL_CLOSED (-1)
  const monopolyFail = evaluateSuperMeta7Gate({
    execution_id: 'EX-2041-SOVEREIGN',
    lifecycle_step: 7,
    lifecycle_phase: 'CONSOLIDATION',
    conservation_state: {
      total_mass: 10000.0,
      ambient_mass: 500.0,
      nodes_energy: 9200.0,
      in_flight_energy: 200.0,
      residue_mass: 100.0
    },
    ledger_entries: validLedger
  });
  assert.equal(monopolyFail.k3_verdict, -1);
  assert.equal(monopolyFail.sovereign_invariants.inv_03_anti_monopoly, false);

  // Anti-Enel violation -> FAIL_CLOSED (-1)
  const enelFail = evaluateSuperMeta7Gate({
    execution_id: 'EX-2041-SOVEREIGN',
    lifecycle_step: 7,
    lifecycle_phase: 'CONSOLIDATION',
    conservation_state: {
      total_mass: 10000.0,
      ambient_mass: 2000.0,
      nodes_energy: 7500.0,
      in_flight_energy: 300.0,
      residue_mass: 200.0
    },
    confidence_score: 0.99,
    ledger_entries: validLedger
  });
  assert.equal(enelFail.k3_verdict, -1);
  assert.equal(enelFail.anti_enel_tripped, true);
});

test('03_least_privilege_roles.sql configures 4 roles, revokes mutations, and installs pg_advisory_xact_lock', () => {
  const sql = readFileSync(
    path.join(repoRoot, 'infra/postgres/init/03_least_privilege_roles.sql'),
    'utf8'
  );
  for (const role of [
    'qhcu_migrator',
    'qhcu_runtime_writer',
    'qhcu_sovereign_human_admin',
    'qhcu_auditor_readonly'
  ]) {
    assert.match(sql, new RegExp(`\\b${role}\\b`), `Missing role: ${role}`);
  }
  assert.match(sql, /REVOKE\s+UPDATE,\s*DELETE,\s*TRUNCATE/i);
  assert.match(sql, /pg_advisory_xact_lock\s*\(/i);

  // Ensure zero data-mutating UPDATE/DELETE DML outside REVOKE clauses and comments
  const stripped = sql
    .replace(/--[^\n]*/g, '')
    .replace(/REVOKE[^;]*;/gi, 'REVOKE_STATEMENT;');
  assert.doesNotMatch(stripped, /\bUPDATE\b/i);
  assert.doesNotMatch(stripped, /\bDELETE\b/i);
});
