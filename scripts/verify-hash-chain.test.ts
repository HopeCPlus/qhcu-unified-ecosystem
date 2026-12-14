import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GENESIS_ANCHOR,
  computeEntryHash,
  verifyHashChain
} from './verify-hash-chain.mjs';

test('verifyHashChain accepts valid multi-entry SHA-256 chain from genesis anchor', () => {
  const e1: Record<string, unknown> = {
    ledger_seq: 1,
    execution_id: 'EX-2041-SOVEREIGN',
    reality_domain: 'R2',
    sim_time_sec: 0,
    event_type: 'SYSTEM_BOOT',
    target_id: 'SYSTEM_ROOT',
    summary: 'Genesis boot verification',
    payload: { mass_total: 10000.0 },
    prev_hash: GENESIS_ANCHOR
  };
  e1.entry_hash = computeEntryHash(e1, GENESIS_ANCHOR);

  const e2: Record<string, unknown> = {
    ledger_seq: 2,
    execution_id: 'EX-2041-SOVEREIGN',
    reality_domain: 'R2',
    sim_time_sec: 10,
    event_type: 'CONSERVATION_SNAPSHOT',
    target_id: 'SYSTEM_ROOT',
    summary: 'Mass conservation verified',
    payload: { mass_total: 10000.0 },
    prev_hash: e1.entry_hash
  };
  e2.entry_hash = computeEntryHash(e2, e1.entry_hash as string);

  const result = verifyHashChain([e1, e2]);
  assert.equal(result.valid, true);
  assert.equal(result.totalEntries, 2);
  assert.equal(result.headHash, e2.entry_hash);
});

test('verifyHashChain detects tampered payload hash', () => {
  const e1: Record<string, unknown> = {
    ledger_seq: 1,
    execution_id: 'EX-2041-SOVEREIGN',
    reality_domain: 'R2',
    sim_time_sec: 0,
    event_type: 'SYSTEM_BOOT',
    target_id: 'SYSTEM_ROOT',
    summary: 'Genesis boot verification',
    payload: { mass_total: 10000.0 },
    prev_hash: GENESIS_ANCHOR
  };
  e1.entry_hash = computeEntryHash(e1, GENESIS_ANCHOR);
  e1.payload = { mass_total: 9999.0 };

  const result = verifyHashChain([e1]);
  assert.equal(result.valid, false);
  assert.equal(result.reason, 'ENTRY_HASH_TAMPERED');
});

test('verifyHashChain detects broken prev_hash linkage', () => {
  const e1: Record<string, unknown> = {
    ledger_seq: 1,
    execution_id: 'EX-2041-SOVEREIGN',
    reality_domain: 'R2',
    sim_time_sec: 0,
    event_type: 'SYSTEM_BOOT',
    target_id: 'SYSTEM_ROOT',
    summary: 'Genesis boot',
    payload: {},
    prev_hash: '0x' + '0'.repeat(64)
  };
  e1.entry_hash = computeEntryHash(e1, e1.prev_hash as string);

  const result = verifyHashChain([e1]);
  assert.equal(result.valid, false);
  assert.equal(result.reason, 'PREV_HASH_MISMATCH');
});

test('verifyHashChain rejects malformed hash format', () => {
  const result = verifyHashChain([
    {
      ledger_seq: 1,
      prev_hash: GENESIS_ANCHOR,
      entry_hash: 'not-a-valid-hex-hash'
    }
  ]);
  assert.equal(result.valid, false);
  assert.equal(result.reason, 'INVALID_HASH_FORMAT');
});
