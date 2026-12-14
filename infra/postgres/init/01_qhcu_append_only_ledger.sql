-- =============================================================================
-- QHCU / BLACK PHOENIX · POSTGRESQL APPEND-ONLY PERSISTENCE SCHEMA (v3.0.0)
-- =============================================================================
-- กฎหลัก:
-- 1. ห้าม UPDATE / DELETE ข้อมูลในตาราง Append-Only (บังคับด้วย Trigger + Role Privilege)
-- 2. ผูกห่วงโซ่แฮช SHA-256 (prev_hash -> entry_hash) แบบลำดับต่อเนื่อง
-- 3. รักษากฎอนุรักษ์มวลระบบปิด (ambient + nodes_total + in_flight + residue = 10,000.0)
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS qhcu_r2_ledger;
SET search_path TO qhcu_r2_ledger, public;

-- 1. ตารางหลักบันทึกเหตุการณ์เชิงสถาปัตยกรรมและ H0 Sovereign Ledger (Append-Only)
CREATE TABLE IF NOT EXISTS h0_evidence_ledger (
    ledger_seq          BIGSERIAL PRIMARY KEY,
    execution_id        VARCHAR(64) NOT NULL DEFAULT 'EX-2041-SOVEREIGN',
    reality_domain      VARCHAR(8)  NOT NULL CHECK (reality_domain IN ('R0', 'R1', 'R2')),
    sim_time_sec        DOUBLE PRECISION NOT NULL CHECK (sim_time_sec >= 0),
    observed_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    event_type          VARCHAR(48) NOT NULL CHECK (event_type IN (
                            'SYSTEM_BOOT',
                            'MEMBRANE_LOCKED',
                            'EDGE_EMBARGO',
                            'MEMBRANE_RELEASED',
                            'DEADLOCK_DETECTED',
                            'DEADLOCK_CLEARED',
                            'FRICTION_OVERHEAT',
                            'FORGIVENESS_EMITTED',
                            'AHOSIGAM_RECONCILED',
                            'VOLUNTARY_RETURN',
                            'FISSION_DISPERSED',
                            'FUSION_RESONANCE',
                            'FUSION_DISSOLVED',
                            'PATH_MONOPOLY_DECAY',
                            'RESONANCE_WAVE',
                            'R2_STRESS_SURGE',
                            'C_LIMIT_SELF_THROTTLE',
                            'C_LIMIT_FAIL_CLOSED',
                            'FORCE_AWAKEN',
                            'INJECT_LESSON',
                            'H0_PULSE',
                            'AUDIO_SYNTH_START',
                            'AUDIO_SYNTH_STOP'
                        )),
    target_id           VARCHAR(96) NOT NULL,
    layer_code          VARCHAR(4)  CHECK (layer_code IN ('L0','L1','L2','L3','L4','L5','L6')),
    unit_id             VARCHAR(8)  CHECK (unit_id ~ '^U(0[1-9]|1[0-4])$'),
    summary             TEXT NOT NULL,
    payload             JSONB NOT NULL DEFAULT '{}'::jsonb,
    prev_hash           VARCHAR(128) NOT NULL,
    entry_hash          VARCHAR(66)  NOT NULL UNIQUE CHECK (entry_hash ~ '^0x[0-9a-fA-F]{64}$'),

    -- ป้องกันการส่งซ้ำด้วย Idempotency Key เชิงตรรกะต่อ Execution & SimTime
    CONSTRAINT uq_ledger_idempotent_event UNIQUE (execution_id, event_type, target_id, sim_time_sec)
);

CREATE INDEX IF NOT EXISTS idx_ledger_event_type ON h0_evidence_ledger (event_type, ledger_seq DESC);
CREATE INDEX IF NOT EXISTS idx_ledger_target_time ON h0_evidence_ledger (target_id, sim_time_sec);
CREATE INDEX IF NOT EXISTS idx_ledger_payload_gin ON h0_evidence_ledger USING GIN (payload);

-- 2. ตาราง Snapshot สภาวะอนุรักษ์มวล & ฟิสิกส์เชิงพฤติกรรม (Append-Only)
CREATE TABLE IF NOT EXISTS conservation_snapshots (
    snapshot_id             BIGSERIAL PRIMARY KEY,
    execution_id            VARCHAR(64) NOT NULL DEFAULT 'EX-2041-SOVEREIGN',
    reality_domain          VARCHAR(8)  NOT NULL DEFAULT 'R2' CHECK (reality_domain IN ('R0', 'R1', 'R2')),
    sim_time_sec            DOUBLE PRECISION NOT NULL CHECK (sim_time_sec >= 0),
    recorded_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    total_mass              DOUBLE PRECISION NOT NULL CHECK (total_mass = 10000.0),
    ambient_mass            DOUBLE PRECISION NOT NULL CHECK (ambient_mass >= 0),
    nodes_energy            DOUBLE PRECISION NOT NULL CHECK (nodes_energy >= 0),
    in_flight_energy        DOUBLE PRECISION NOT NULL CHECK (in_flight_energy >= 0),
    residue_mass            DOUBLE PRECISION NOT NULL CHECK (residue_mass >= 0 AND residue_mass <= 10000.0),
    cycle_phase             VARCHAR(24) NOT NULL CHECK (cycle_phase IN ('FLOW','STRAINED','RECOVERING','SERENITY','COLLECTIVE','DEADLOCK')),
    avg_awareness           DOUBLE PRECISION NOT NULL CHECK (avg_awareness BETWEEN 0 AND 1),
    avg_equanimity          DOUBLE PRECISION NOT NULL CHECK (avg_equanimity BETWEEN 0 AND 1),
    avg_friction            DOUBLE PRECISION NOT NULL CHECK (avg_friction >= 0),
    locked_nodes_count      INTEGER NOT NULL CHECK (locked_nodes_count >= 0),
    embargoed_edges_count   INTEGER NOT NULL CHECK (embargoed_edges_count >= 0),
    active_fusions_count    INTEGER NOT NULL CHECK (active_fusions_count >= 0),
    fissions_total          INTEGER NOT NULL CHECK (fissions_total >= 0),
    monopoly_decays_total   INTEGER NOT NULL CHECK (monopoly_decays_total >= 0),
    ledger_head_hash        VARCHAR(66) NOT NULL REFERENCES h0_evidence_ledger (entry_hash),

    -- ตรวจสมดุลอนุรักษ์มวลแบบ Fail-Closed (ยอมให้คลาดเคลื่อนลอยตัวได้ไม่เกิน 1e-4)
    CONSTRAINT chk_mass_conservation_exact CHECK (
        ABS((ambient_mass + nodes_energy + in_flight_energy + residue_mass) - total_mass) <= 0.0001
    )
);

CREATE INDEX IF NOT EXISTS idx_snapshots_exec_time ON conservation_snapshots (execution_id, sim_time_sec DESC);

-- 3. ตารางบันทึกความทรงจำเชิงประสบการณ์ (Episodic Memory) และภูมิปัญญารวม (Collective Wisdom)
CREATE TABLE IF NOT EXISTS cognitive_memory_log (
    memory_id           BIGSERIAL PRIMARY KEY,
    execution_id        VARCHAR(64) NOT NULL DEFAULT 'EX-2041-SOVEREIGN',
    node_id             VARCHAR(96) NOT NULL,
    layer_code          VARCHAR(4)  NOT NULL CHECK (layer_code IN ('L0','L1','L2','L3','L4','L5','L6')),
    unit_id             VARCHAR(8)  NOT NULL CHECK (unit_id ~ '^U(0[1-9]|1[0-4])$'),
    sim_time_sec        DOUBLE PRECISION NOT NULL CHECK (sim_time_sec >= 0),
    recorded_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    state_key           VARCHAR(64) NOT NULL,
    intent              VARCHAR(24) NOT NULL CHECK (intent IN ('OBSERVE','MAINTAIN','SEEK','SHARE','RECOVER','CLEAN','PROTECT','EXPLORE','FORGIVE')),
    reward              DOUBLE PRECISION NOT NULL CHECK (reward BETWEEN -1.5 AND 1.5),
    equanimity_snap     DOUBLE PRECISION NOT NULL CHECK (equanimity_snap BETWEEN 0 AND 1),
    friction_snap       DOUBLE PRECISION NOT NULL CHECK (friction_snap >= 0),
    promoted_to_wisdom  BOOLEAN NOT NULL DEFAULT FALSE,
    wisdom_summary      TEXT,
    entry_hash          VARCHAR(66) NOT NULL CHECK (entry_hash ~ '^0x[0-9a-fA-F]{64}$')
);

CREATE INDEX IF NOT EXISTS idx_memory_node_time ON cognitive_memory_log (node_id, sim_time_sec DESC);
CREATE INDEX IF NOT EXISTS idx_memory_wisdom_only ON cognitive_memory_log (recorded_at DESC) WHERE promoted_to_wisdom = TRUE;

-- =============================================================================
-- 4. TRIGGER บังคับ APPEND-ONLY (ห้าม UPDATE และ DELETE ทุกกรณี)
-- =============================================================================
CREATE OR REPLACE FUNCTION fn_prevent_append_only_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'APPEND_ONLY_VIOLATION: Table "%" is immutable. % operations are forbidden (Causal Chain / H0 Lineage must not be rewritten).',
        TG_TABLE_NAME, TG_OP
        USING ERRCODE = '55000';
END;
$$;

DROP TRIGGER IF EXISTS trg_no_update_delete_ledger ON h0_evidence_ledger;
CREATE TRIGGER trg_no_update_delete_ledger
    BEFORE UPDATE OR DELETE ON h0_evidence_ledger
    FOR EACH ROW EXECUTE FUNCTION fn_prevent_append_only_mutation();

DROP TRIGGER IF EXISTS trg_no_update_delete_snapshots ON conservation_snapshots;
CREATE TRIGGER trg_no_update_delete_snapshots
    BEFORE UPDATE OR DELETE ON conservation_snapshots
    FOR EACH ROW EXECUTE FUNCTION fn_prevent_append_only_mutation();

DROP TRIGGER IF EXISTS trg_no_update_delete_memory ON cognitive_memory_log;
CREATE TRIGGER trg_no_update_delete_memory
    BEFORE UPDATE OR DELETE ON cognitive_memory_log
    FOR EACH ROW EXECUTE FUNCTION fn_prevent_append_only_mutation();

-- =============================================================================
-- 5. VIEW สำหรับตรวจสายโซ่เหตุ-ผลย้อนหลัง & ตรวจจุดแตกหัก (Failure / Deadlock)
-- =============================================================================
CREATE OR REPLACE VIEW v_causal_lineage_audit AS
SELECT
    curr.ledger_seq,
    curr.execution_id,
    curr.reality_domain,
    curr.sim_time_sec,
    curr.observed_at,
    curr.event_type,
    curr.target_id,
    curr.layer_code,
    curr.unit_id,
    curr.summary,
    curr.prev_hash,
    curr.entry_hash,
    prev.entry_hash AS expected_prev_hash,
    CASE
        WHEN curr.ledger_seq = 1 THEN TRUE
        WHEN curr.prev_hash = prev.entry_hash THEN TRUE
        ELSE FALSE
    END AS hash_chain_valid
FROM h0_evidence_ledger curr
LEFT JOIN h0_evidence_ledger prev
    ON prev.ledger_seq = curr.ledger_seq - 1
ORDER BY curr.ledger_seq DESC;
