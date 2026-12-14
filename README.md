# QHCU Unified Ecosystem Monorepo

Unified production monorepo integrating **Black Phoenix / QHCU v4.2-HORIZON** (168-Node Closed-System Physics), **SUPER-META7** (20-Step Lifecycle & Evidence Gatekeeper), **META Orchestration Hub**, and **HOPECPLUS Unified Identity**.

## Quick Start (Push to GitHub & Boot Local PostgreSQL)

```bash
git init -b main
git remote add origin https://github.com/HopeCPlus/qhcu-unified-ecosystem.git
git add .
git commit -m "chore: Phase 2 Monorepo scaffolding with v4.2-HORIZON core & Append-Only SQL"
git push -u origin main

# Boot PostgreSQL 16 with auto-initialized qhcu_r2_ledger schema
cp .env.example .env
npm run db:up
npm run verify:chain
```

## Core Invariants
- **INV-01 (Closed-System Mass Conservation):** `ambient_mass + nodes_energy + in_flight_energy + residue_mass = 10,000.0` (tolerance `<= 1e-4`).
- **INV-02 (Append-Only Strict):** `UPDATE` and `DELETE` on `h0_evidence_ledger`, `conservation_snapshots`, and `cognitive_memory_log` are blocked by PostgreSQL triggers (`ERRCODE 55000`).
- **INV-03 (SHA-256 Causal Chain):** Continuous `0x`-prefixed 64-hex hash lineage anchored at `0x486f706543706c75535f496e6865726974536f7665726569676e`.
