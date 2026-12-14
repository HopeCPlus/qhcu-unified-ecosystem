-- =============================================================================
-- QHCU / BLACK PHOENIX x SUPER-META7 · 4-ROLE LEAST-PRIVILEGE & ADVISORY LOCKS
-- Migration: 03_least_privilege_roles.sql
-- =============================================================================
-- Enforces Separation of Duties across 4 PostgreSQL Roles:
--   1. qhcu_migrator             : Schema DDL migrations only
--   2. qhcu_runtime_writer       : INSERT + SELECT on append-only tables (NO UPDATE/DELETE/TRUNCATE)
--   3. qhcu_sovereign_human_admin: H0 governance oversight role (explicit NOLOGIN group role)
--   4. qhcu_auditor_readonly     : Read-only SELECT on ledgers & audit views
-- Also installs pg_advisory_xact_lock helper for serialized SHA-256 hash-chain appends.
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS qhcu_r2_ledger;
SET search_path TO qhcu_r2_ledger, public;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'qhcu_migrator') THEN
        CREATE ROLE qhcu_migrator NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'qhcu_runtime_writer') THEN
        CREATE ROLE qhcu_runtime_writer NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'qhcu_sovereign_human_admin') THEN
        CREATE ROLE qhcu_sovereign_human_admin NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'qhcu_auditor_readonly') THEN
        CREATE ROLE qhcu_auditor_readonly NOLOGIN;
    END IF;
END
$$;

-- Revoke default PUBLIC privileges on the ledger schema
REVOKE ALL ON SCHEMA qhcu_r2_ledger FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA qhcu_r2_ledger FROM PUBLIC;

-- 1. qhcu_migrator: Schema maintenance privileges
GRANT USAGE, CREATE ON SCHEMA qhcu_r2_ledger TO qhcu_migrator;
GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA qhcu_r2_ledger TO qhcu_migrator;

-- 2. qhcu_runtime_writer: Strict Append-Only (SELECT + INSERT + SEQUENCE USAGE only)
GRANT USAGE ON SCHEMA qhcu_r2_ledger TO qhcu_runtime_writer;
GRANT SELECT, INSERT ON
    qhcu_r2_ledger.h0_evidence_ledger,
    qhcu_r2_ledger.conservation_snapshots,
    qhcu_r2_ledger.cognitive_memory_log,
    qhcu_r2_ledger.super_meta7_lifecycle_ledger
TO qhcu_runtime_writer;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA qhcu_r2_ledger TO qhcu_runtime_writer;
REVOKE UPDATE, DELETE, TRUNCATE ON
    qhcu_r2_ledger.h0_evidence_ledger,
    qhcu_r2_ledger.conservation_snapshots,
    qhcu_r2_ledger.cognitive_memory_log,
    qhcu_r2_ledger.super_meta7_lifecycle_ledger
FROM qhcu_runtime_writer;

-- 3. qhcu_sovereign_human_admin: Read + Append governance oversight (never mutates historical rows)
GRANT USAGE ON SCHEMA qhcu_r2_ledger TO qhcu_sovereign_human_admin;
GRANT SELECT, INSERT ON
    qhcu_r2_ledger.h0_evidence_ledger,
    qhcu_r2_ledger.super_meta7_lifecycle_ledger
TO qhcu_sovereign_human_admin;
GRANT SELECT ON
    qhcu_r2_ledger.conservation_snapshots,
    qhcu_r2_ledger.cognitive_memory_log,
    qhcu_r2_ledger.v_causal_lineage_audit,
    qhcu_r2_ledger.v_super_meta7_lifecycle_audit
TO qhcu_sovereign_human_admin;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA qhcu_r2_ledger TO qhcu_sovereign_human_admin;
REVOKE UPDATE, DELETE, TRUNCATE ON ALL TABLES IN SCHEMA qhcu_r2_ledger FROM qhcu_sovereign_human_admin;

-- 4. qhcu_auditor_readonly: Strict read-only inspection
GRANT USAGE ON SCHEMA qhcu_r2_ledger TO qhcu_auditor_readonly;
GRANT SELECT ON
    qhcu_r2_ledger.h0_evidence_ledger,
    qhcu_r2_ledger.conservation_snapshots,
    qhcu_r2_ledger.cognitive_memory_log,
    qhcu_r2_ledger.super_meta7_lifecycle_ledger,
    qhcu_r2_ledger.v_causal_lineage_audit,
    qhcu_r2_ledger.v_super_meta7_lifecycle_audit
TO qhcu_auditor_readonly;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON ALL TABLES IN SCHEMA qhcu_r2_ledger FROM qhcu_auditor_readonly;

-- Serialized hash-chain append guard using transaction-scoped advisory lock
CREATE OR REPLACE FUNCTION fn_acquire_ledger_chain_lock(p_execution_id VARCHAR)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(hashtext('qhcu_r2_ledger:' || COALESCE(p_execution_id, 'EX-2041-SOVEREIGN')));
END;
$$;

GRANT EXECUTE ON FUNCTION fn_acquire_ledger_chain_lock(VARCHAR) TO qhcu_runtime_writer, qhcu_sovereign_human_admin;
