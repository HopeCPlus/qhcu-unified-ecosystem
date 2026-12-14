import { createHash } from 'node:crypto';

export const GENESIS_ANCHOR = '0x486f706543706c75535f496e6865726974536f7665726569676e';
const HEX64_REGEX = /^0x[0-9a-fA-F]{64}$/;

/**
 * Compute deterministic 0x-prefixed SHA-256 entry hash matching
 * qhcu_r2_ledger.h0_evidence_ledger constraints.
 */
export function computeEntryHash(entry, prevHash) {
  const canonical = JSON.stringify({
    execution_id: entry.execution_id,
    reality_domain: entry.reality_domain,
    sim_time_sec: entry.sim_time_sec,
    event_type: entry.event_type,
    target_id: entry.target_id,
    summary: entry.summary,
    payload: entry.payload ?? {},
    prev_hash: prevHash
  });
  return '0x' + createHash('sha256').update(canonical).digest('hex');
}

/**
 * Verify an ordered array of h0_evidence_ledger rows from ledger_seq = 1..N.
 */
export function verifyHashChain(entries, genesisAnchor = GENESIS_ANCHOR) {
  let expectedPrev = genesisAnchor;

  for (let i = 0; i < entries.length; i++) {
    const row = entries[i];
    if (!HEX64_REGEX.test(row.entry_hash || '')) {
      return { valid: false, index: i, ledger_seq: row.ledger_seq, reason: 'INVALID_HASH_FORMAT' };
    }
    if (row.prev_hash !== expectedPrev) {
      return {
        valid: false,
        index: i,
        ledger_seq: row.ledger_seq,
        reason: 'PREV_HASH_MISMATCH',
        expectedPrev,
        actualPrev: row.prev_hash
      };
    }
    const recomputed = computeEntryHash(row, expectedPrev);
    if (row.entry_hash.toLowerCase() !== recomputed.toLowerCase()) {
      return {
        valid: false,
        index: i,
        ledger_seq: row.ledger_seq,
        reason: 'ENTRY_HASH_TAMPERED',
        expectedHash: recomputed,
        actualHash: row.entry_hash
      };
    }
    expectedPrev = row.entry_hash;
  }

  return { valid: true, totalEntries: entries.length, headHash: expectedPrev };
}

// Quick self-test when executed directly
if (process.argv[1]?.endsWith('verify-hash-chain.mjs')) {
  const boot = {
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
  boot.entry_hash = computeEntryHash(boot, GENESIS_ANCHOR);
  const result = verifyHashChain([boot]);
  console.log('QHCU Hash Chain Self-Test:', JSON.stringify(result));
  if (!result.valid) process.exit(1);
}
