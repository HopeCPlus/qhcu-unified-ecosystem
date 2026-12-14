-- =============================================================================
-- QHCU / BLACK PHOENIX x SUPER-META7 · APPEND-ONLY LIFECYCLE LEDGER (v5.0.0)
-- Migration: 02_super_meta7_v5.sql
-- =============================================================================
-- Invariants Enforced:
--   INV-01: Closed-System Mass Conservation (10,000.0)
--   INV-02: Strict Append-Only Immutability via fn_prevent_append_only_mutation()
--   INV-03: Anti-Monopoly & Merkle Root Lineage linked to h0_evidence_ledger
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS qhcu_r2_ledger;
SET search_path TO qhcu_r2_ledger, public;

-- 1. Append-Only 20-Step SUPER-META7 Civilization Lifecycle & Evidence Gatekeeper Ledger
CREATE TABLE IF NOT EXISTS super_meta7_lifecycle_ledger (
    lifecycle_seq           BIGSERIAL PRIMARY KEY,
    execution_id            VARCHAR(64) NOT NULL DEFAULT 'EX-2041-SOVEREIGN',
    lifecycle_step          INTEGER     NOT NULL CHECK (lifecycle_step BETWEEN 1 AND 20),
    lifecycle_phase         VARCHAR(24) NOT NULL CHECK (lifecycle_phase IN (
                                'GENESIS',
                                'CONSOLIDATION',
                                'EXPANSION',
                                'RESILIENCE',
                                'TRANSCENDENCE'
                            )),
    gate_status             VARCHAR(16) NOT NULL CHECK (gate_status IN (
                                'PASS',
                                'FAIL_CLOSED',
                                'HOLD'
                            )),
    inv_01_mass_ok          BOOLEAN     NOT NULL,
    inv_02_append_only_ok   BOOLEAN     NOT NULL,
    inv_03_anti_monopoly_ok BOOLEAN     NOT NULL,
    merkle_root             VARCHAR(66) NOT NULL CHECK (merkle_root ~ '^0x[0-9a-fA-F]{64}$'),
    ledger_entry_hash       VARCHAR(66) NOT NULL REFERENCES h0_evidence_ledger (entry_hash),
    recorded_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Fail-Closed Gate Rule: gate_status = 'PASS' requires all three Sovereign Invariants TRUE
    CONSTRAINT chk_super_meta7_pass_invariants CHECK (
        gate_status <> 'PASS'
        OR (inv_01_mass_ok AND inv_02_append_only_ok AND inv_03_anti_monopoly_ok)
    )
);

CREATE INDEX IF NOT EXISTS idx_lifecycle_exec_step
    ON super_meta7_lifecycle_ledger (execution_id, lifecycle_step, lifecycle_seq DESC);

CREATE INDEX IF NOT EXISTS idx_lifecycle_phase_status
    ON super_meta7_lifecycle_ledger (lifecycle_phase, gate_status, recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_lifecycle_entry_hash
    ON super_meta7_lifecycle_ledger (ledger_entry_hash);

-- 2. Append-Only Immutability Trigger (delegates to fn_prevent_append_only_mutation() from 01_qhcu_append_only_ledger.sql)
DROP TRIGGER IF EXISTS trg_no_update_delete_lifecycle ON super_meta7_lifecycle_ledger;
CREATE TRIGGER trg_no_update_delete_lifecycle
    BEFORE UPDATE OR DELETE ON super_meta7_lifecycle_ledger
    FOR EACH ROW EXECUTE FUNCTION fn_prevent_append_only_mutation();

-- 3. Read-Only Audit View joining Lifecycle Gatekeeper with H0 Evidence Ledger
CREATE OR REPLACE VIEW v_super_meta7_lifecycle_audit AS
SELECT
    l.lifecycle_seq,
    l.execution_id,
    l.lifecycle_step,
    l.lifecycle_phase,
    l.gate_status,
    l.inv_01_mass_ok,
    l.inv_02_append_only_ok,
    l.inv_03_anti_monopoly_ok,
    l.merkle_root,
    l.ledger_entry_hash,
    l.recorded_at,
    e.ledger_seq,
    e.reality_domain,
    e.event_type,
    e.sim_time_sec
FROM super_meta7_lifecycle_ledger l
JOIN h0_evidence_ledger e
    ON e.entry_hash = l.ledger_entry_hash
ORDER BY l.lifecycle_seq DESC;
