import { sha256HexPrefixed, SHA256_HEX_REGEX } from './crypto.js';

export type K3Verdict = -1 | 0 | 1;
export type GateStatus = 'PASS' | 'FAIL_CLOSED' | 'HOLD';
export type LifecyclePhase =
  | 'GENESIS'
  | 'CONSOLIDATION'
  | 'EXPANSION'
  | 'RESILIENCE'
  | 'TRANSCENDENCE';

export const CANONICAL_TOTAL_MASS = 10000.0;
export const MASS_CONSERVATION_TOLERANCE = 1e-4;
export const ANTI_MONOPOLY_MAX_NODE_FRACTION = 0.8671;
export const ANTI_MONOPOLY_MAX_CONDUCTANCE = 1.55;
export const ANTI_ENEL_CONFIDENCE_CEILING = 0.95;
export const GENESIS_ANCHOR = '0x486f706543706c75535f496e6865726974536f7665726569676e';

export interface ConservationInput {
  total_mass: number;
  ambient_mass: number;
  nodes_energy: number;
  in_flight_energy: number;
  residue_mass: number;
}

export interface LedgerChainEntry {
  ledger_seq: number;
  execution_id: string;
  reality_domain: 'R0' | 'R1' | 'R2';
  sim_time_sec: number;
  event_type: string;
  target_id: string;
  summary: string;
  payload?: Record<string, unknown>;
  prev_hash: string;
  entry_hash: string;
}

export interface GateEvaluationInput {
  execution_id: string;
  lifecycle_step: number;
  lifecycle_phase: LifecyclePhase;
  conservation_state: ConservationInput;
  max_edge_conductance?: number;
  confidence_score?: number;
  new_external_evidence_hash?: string | null;
  ledger_entries?: LedgerChainEntry[];
  genesis_anchor?: string;
}

export interface GateEvaluationResult {
  k3_verdict: K3Verdict;
  gate_status: GateStatus;
  checked_invariants: ['INV-01', 'INV-02', 'INV-03'];
  sovereign_invariants: {
    inv_01_mass_conservation: boolean;
    inv_02_append_only_strict: boolean;
    inv_03_anti_monopoly: boolean;
  };
  anti_enel_tripped: boolean;
  merkle_root: string;
  verified_at: string;
  reasons: string[];
}

/**
 * Conservative Kleene K3 ternary composition:
 *   any -1 (REJECTED) -> -1
 *   else any 0 (UNRESOLVED/HOLD) -> 0
 *   else +1 (VERIFIED)
 */
export function composeK3(...verdicts: K3Verdict[]): K3Verdict {
  if (verdicts.length === 0) return 0;
  let hasUnresolved = false;
  for (const v of verdicts) {
    if (v === -1) return -1;
    if (v === 0) hasUnresolved = true;
  }
  return hasUnresolved ? 0 : 1;
}

/**
 * Anti-Enel Circuit Breaker:
 * Any confidence > 0.95 without a valid 0x-prefixed 64-hex external evidence hash
 * trips the circuit breaker and rejects closure (-1).
 */
export function checkAntiEnel(
  confidenceScore?: number,
  newExternalEvidenceHash?: string | null
): { tripped: boolean; verdict: K3Verdict; reason?: string } {
  if (confidenceScore === undefined) {
    return { tripped: false, verdict: 1 };
  }
  if (!Number.isFinite(confidenceScore) || confidenceScore < 0 || confidenceScore > 1) {
    return { tripped: true, verdict: -1, reason: 'INVALID_CONFIDENCE_RANGE' };
  }
  if (confidenceScore > ANTI_ENEL_CONFIDENCE_CEILING) {
    if (
      typeof newExternalEvidenceHash !== 'string' ||
      !SHA256_HEX_REGEX.test(newExternalEvidenceHash)
    ) {
      return {
        tripped: true,
        verdict: -1,
        reason: 'ANTI_ENEL_BREAKER_TRIPPED: confidence > 0.95 without external SHA-256 evidence'
      };
    }
  }
  return { tripped: false, verdict: 1 };
}

/**
 * Compute deterministic SHA-256 entry hash matching scripts/verify-hash-chain.mjs.
 */
export function computeCanonicalEntryHash(
  entry: Omit<LedgerChainEntry, 'entry_hash' | 'ledger_seq'>,
  prevHash: string
): string {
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
  return sha256HexPrefixed(canonical);
}

/**
 * Verify ordered append-only SHA-256 ledger chain from genesis anchor.
 */
export function verifyAppendOnlyChain(
  entries: LedgerChainEntry[],
  genesisAnchor = GENESIS_ANCHOR
): { valid: boolean; reason?: string; headHash: string } {
  let expectedPrev = genesisAnchor;
  for (let i = 0; i < entries.length; i++) {
    const row = entries[i];
    if (!SHA256_HEX_REGEX.test(row.entry_hash || '')) {
      return { valid: false, reason: `INVALID_HASH_FORMAT_AT_${i}`, headHash: expectedPrev };
    }
    if (row.prev_hash !== expectedPrev) {
      return { valid: false, reason: `PREV_HASH_MISMATCH_AT_${i}`, headHash: expectedPrev };
    }
    const recomputed = computeCanonicalEntryHash(row, expectedPrev);
    if (row.entry_hash.toLowerCase() !== recomputed.toLowerCase()) {
      return { valid: false, reason: `ENTRY_HASH_TAMPERED_AT_${i}`, headHash: expectedPrev };
    }
    expectedPrev = row.entry_hash;
  }
  return { valid: true, headHash: expectedPrev };
}

/**
 * Compute deterministic binary Merkle root over 0x-prefixed SHA-256 leaf hashes.
 */
export function computeMerkleRoot(leaves: string[]): string {
  if (leaves.length === 0) {
    return sha256HexPrefixed('QHCU_EMPTY_MERKLE_ROOT');
  }
  let level = leaves.map((leaf) =>
    SHA256_HEX_REGEX.test(leaf) ? leaf.toLowerCase() : sha256HexPrefixed(leaf)
  );
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1] ?? left;
      next.push(sha256HexPrefixed(`${left}|${right}`));
    }
    level = next;
  }
  return level[0];
}

const VALID_PHASES = new Set<LifecyclePhase>([
  'GENESIS',
  'CONSOLIDATION',
  'EXPANSION',
  'RESILIENCE',
  'TRANSCENDENCE'
]);

/**
 * SUPER-META7 Evidence Gatekeeper:
 * Evaluates lifecycle bounds, INV-01 (Closed-System Mass Conservation),
 * INV-02 (Append-Only Hash Chain), INV-03 (Anti-Monopoly Critical Floor & Conductance),
 * and the Anti-Enel Circuit Breaker, returning a fail-closed Kleene K3 verdict.
 */
export function evaluateSuperMeta7Gate(input: GateEvaluationInput): GateEvaluationResult {
  const reasons: string[] = [];
  const verdicts: K3Verdict[] = [];

  // Lifecycle bounds check (1..20 integer + valid phase)
  if (!Number.isInteger(input.lifecycle_step) || input.lifecycle_step < 1 || input.lifecycle_step > 20) {
    reasons.push('LIFECYCLE_STEP_OUT_OF_RANGE');
    verdicts.push(-1);
  }
  if (!VALID_PHASES.has(input.lifecycle_phase)) {
    reasons.push('INVALID_LIFECYCLE_PHASE');
    verdicts.push(-1);
  }

  // INV-01: Closed-System Mass Conservation (10,000.0 +/- 1e-4)
  const cs = input.conservation_state;
  const numsFinite =
    Number.isFinite(cs.total_mass) &&
    Number.isFinite(cs.ambient_mass) &&
    Number.isFinite(cs.nodes_energy) &&
    Number.isFinite(cs.in_flight_energy) &&
    Number.isFinite(cs.residue_mass);
  const nonNegative =
    cs.ambient_mass >= 0 &&
    cs.nodes_energy >= 0 &&
    cs.in_flight_energy >= 0 &&
    cs.residue_mass >= 0;
  const sum = cs.ambient_mass + cs.nodes_energy + cs.in_flight_energy + cs.residue_mass;
  const inv01Ok =
    numsFinite &&
    nonNegative &&
    Math.abs(cs.total_mass - CANONICAL_TOTAL_MASS) <= MASS_CONSERVATION_TOLERANCE &&
    Math.abs(sum - CANONICAL_TOTAL_MASS) <= MASS_CONSERVATION_TOLERANCE;

  if (!inv01Ok) {
    reasons.push(`INV-01_MASS_CONSERVATION_VIOLATION (sum=${sum.toFixed(6)})`);
    verdicts.push(-1);
  } else {
    verdicts.push(1);
  }

  // INV-02: Append-Only SHA-256 Chain
  let inv02Ok = true;
  let leaves: string[] = [];
  if (input.ledger_entries && input.ledger_entries.length > 0) {
    const chainCheck = verifyAppendOnlyChain(input.ledger_entries, input.genesis_anchor);
    inv02Ok = chainCheck.valid;
    if (!inv02Ok) {
      reasons.push(`INV-02_APPEND_ONLY_VIOLATION (${chainCheck.reason})`);
      verdicts.push(-1);
    } else {
      verdicts.push(1);
      leaves = input.ledger_entries.map((e) => e.entry_hash);
    }
  } else {
    // No ledger entries supplied -> K3 = 0 (UNRESOLVED / HOLD) unless hard-rejected elsewhere
    inv02Ok = false;
    reasons.push('INV-02_LEDGER_EVIDENCE_MISSING');
    verdicts.push(0);
  }

  // INV-03: Anti-Monopoly Critical Floor (nodes_energy / 10000 <= 0.8671) & Conductance <= 1.55
  const nodeFraction = numsFinite ? cs.nodes_energy / CANONICAL_TOTAL_MASS : 1;
  const conductance = input.max_edge_conductance ?? 1.0;
  const inv03Ok =
    numsFinite &&
    Number.isFinite(conductance) &&
    nodeFraction <= ANTI_MONOPOLY_MAX_NODE_FRACTION &&
    conductance <= ANTI_MONOPOLY_MAX_CONDUCTANCE;

  if (!inv03Ok) {
    reasons.push(
      `INV-03_ANTI_MONOPOLY_VIOLATION (nodeFraction=${nodeFraction.toFixed(4)}, conductance=${conductance})`
    );
    verdicts.push(-1);
  } else {
    verdicts.push(1);
  }

  // Anti-Enel Circuit Breaker
  const antiEnel = checkAntiEnel(input.confidence_score, input.new_external_evidence_hash);
  if (antiEnel.tripped) {
    reasons.push(antiEnel.reason ?? 'ANTI_ENEL_BREAKER_TRIPPED');
    verdicts.push(-1);
  } else {
    verdicts.push(1);
  }

  const k3Verdict = composeK3(...verdicts);
  const gateStatus: GateStatus =
    k3Verdict === 1 ? 'PASS' : k3Verdict === 0 ? 'HOLD' : 'FAIL_CLOSED';

  const merkleLeaves =
    leaves.length > 0
      ? leaves
      : [
          sha256HexPrefixed(
            JSON.stringify({
              execution_id: input.execution_id,
              lifecycle_step: input.lifecycle_step,
              lifecycle_phase: input.lifecycle_phase,
              conservation_state: cs
            })
          )
        ];

  return {
    k3_verdict: k3Verdict,
    gate_status: gateStatus,
    checked_invariants: ['INV-01', 'INV-02', 'INV-03'],
    sovereign_invariants: {
      inv_01_mass_conservation: inv01Ok,
      inv_02_append_only_strict: inv02Ok,
      inv_03_anti_monopoly: inv03Ok
    },
    anti_enel_tripped: antiEnel.tripped,
    merkle_root: computeMerkleRoot(merkleLeaves),
    verified_at: new Date().toISOString(),
    reasons
  };
}
