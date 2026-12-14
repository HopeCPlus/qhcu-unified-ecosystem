import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020Import from 'ajv/dist/2020.js';
import addFormatsImport from 'ajv-formats';

const Ajv2020 = (Ajv2020Import as unknown as { default?: typeof Ajv2020Import }).default ?? Ajv2020Import;
const addFormats = (addFormatsImport as unknown as { default?: typeof addFormatsImport }).default ?? addFormatsImport;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

const SCHEMA_V5_PATH = path.join(repoRoot, 'packages/qhcu-schema/qhcu-unified-v5-sovereign.schema.json');
const SQL_V5_PATH = path.join(repoRoot, 'infra/postgres/init/02_super_meta7_v5.sql');

const schemaV5 = JSON.parse(readFileSync(SCHEMA_V5_PATH, 'utf8'));
const sqlV5 = readFileSync(SQL_V5_PATH, 'utf8');

const ajv = new Ajv2020({ strict: true, allErrors: true });
addFormats(ajv);
const validateV5 = ajv.compile(schemaV5);

const VALID_SHA256 = '0x' + 'a1b2c3d4'.repeat(8);
const GENESIS_ANCHOR = '0x486f706543706c75535f496e6865726974536f7665726569676e';

const LAYER_KEYS = [
  'INTAKE_ORIGIN',
  'CONTINUITY_OBSERVER',
  'COGNITION_DELIBERATION',
  'GOVERNANCE_GATE',
  'EXECUTION_ADAPTATION',
  'LEARNING_PHOENIX',
  'STEWARDSHIP_ENVIRONMENT'
] as const;

function buildValidV5Document() {
  const layers = LAYER_KEYS.map((key, idx) => ({
    code: `L${idx}`,
    key,
    name: `Layer ${idx}`,
    y_axis: idx * 40,
    radius: 120 + idx * 10,
    description: `Architectural stratum L${idx}`
  }));

  const units = Array.from({ length: 14 }, (_, idx) => {
    const unitNum = String(idx + 1).padStart(2, '0');
    return {
      id: `U${unitNum}`,
      layer: `L${Math.floor(idx / 2)}`,
      name: `Unit ${unitNum}`,
      tier: 'CORE'
    };
  });

  const nodes = Array.from({ length: 168 }, (_, idx) => {
    const unitIdx = (idx % 14) + 1;
    const unitId = `U${String(unitIdx).padStart(2, '0')}`;
    const layerCode = `L${Math.floor((unitIdx - 1) / 2)}`;
    return {
      id: `node-${String(idx + 1).padStart(3, '0')}`,
      label: `Node ${idx + 1}`,
      role: 'COGNITION',
      layer_code: layerCode,
      unit_id: unitId,
      is_core: idx < 14,
      position_3d: { x: idx, y: 0, z: -idx },
      energy: 40,
      capacity: 100,
      efficiency: 0.9,
      coherence: 0.85,
      awareness_level: 0.8,
      intent: 'OBSERVE',
      visual_state: 'STABLE',
      membrane_state: {
        is_locked: false,
        locked_at_sec: null,
        is_self_throttled: false
      },
      forgiveness_and_friction_state: {
        spiritual_disposition: 0.75,
        equanimity: 0.85,
        thermal_friction: 0.12,
        is_overheated: false,
        is_forgiving_mode: false,
        voluntary_returned: false
      },
      avg_reward: 0.42,
      experience_count: 10
    };
  });

  return {
    schema_version: 'QHCU-BP-v5.0.0-UNIFIED-SOVEREIGN',
    execution_id: 'EX-2041-SOVEREIGN',
    reality_domain: 'R2',
    genesis_anchor: GENESIS_ANCHOR,
    ledger_head_hash: VALID_SHA256,
    exported_at: '2026-12-03T12:00:00.000Z',
    topology_spec: {
      layers_count: 7,
      units_count: 14,
      nodes_count: 168,
      layers,
      units
    },
    conservation_state: {
      sim_time_sec: 12.5,
      total_mass: 10000.0,
      ambient_mass: 3000.0,
      nodes_energy: 6720.0,
      in_flight_energy: 180.0,
      residue_mass: 100.0,
      conservation_delta: 0.0,
      cycle_phase: 'FLOW',
      c_limit_status: {
        ceiling: 10000.0,
        status_text: 'BOUNDED',
        active_throttled_count: 0,
        throttle_events_total: 0,
        global_violations: 0
      }
    },
    physics_telemetry: {
      avg_awareness: 0.8,
      avg_reward: 0.42,
      dominant_intent: 'OBSERVE',
      membrane_lock: {
        lock_energy_threshold: 0.35,
        release_energy_threshold: 0.6,
        release_residue_threshold: 0.18,
        deadlock_locked_ratio_threshold: 0.35,
        deadlock_duration_sec_threshold: 5.0,
        deadlock_active: false,
        deadlock_timer_sec: 0,
        locked_nodes_count: 0,
        embargoed_edges_count: 0,
        flow_per_sec: 45.2,
        dissipated_in_flight_total: 0
      },
      forgiveness_and_friction: {
        friction_overheat_threshold: 0.8,
        friction_cooled_threshold: 0.36,
        avg_equanimity: 0.85,
        avg_thermal_friction: 0.12,
        forgiving_nodes_count: 0,
        overheated_nodes_count: 0,
        ahosigam_reconciled_total: 0,
        voluntary_return_total: 0
      },
      fission_fusion_and_edges: {
        fission_energy_threshold: 0.86,
        fission_hot_energy_threshold: 0.72,
        edge_conductance_min: 0.35,
        edge_conductance_max: 2.4,
        edge_monopoly_threshold: 1.55,
        fissions_total: 0,
        active_fusions_count: 0,
        fusions_formed_total: 0,
        fusions_dissolved_total: 0,
        monopoly_decays_total: 0,
        avg_edge_conductance: 1.0
      }
    },
    spatial_3d_state: {
      camera_pitch_deg: 23.44,
      precession_tilt_deg: 28.5,
      precession_angle_rad: 1.0,
      precession_rate: 0.05,
      torque_intensity: 0.1,
      phase_plane_y: -206,
      phase_plane_radius: 336
    },
    nodes,
    value_edges: [
      {
        from: 'node-001',
        to: 'node-002',
        flow_rate: 12.5,
        conductance: 1.0,
        in_flight: 180.0,
        embargoed: false,
        is_core_edge: true
      }
    ],
    fusion_edges: [],
    h0_evidence_ledger: [
      {
        ledger_id: 1,
        event_type: 'SYSTEM_BOOT',
        target_id: 'SYSTEM_ROOT',
        sim_time_sec: 0,
        iso_time: '2026-12-03T12:00:00.000Z',
        summary: 'Genesis boot verification',
        payload: { mass_total: 10000.0 },
        prev_hash: GENESIS_ANCHOR,
        entry_hash: VALID_SHA256
      }
    ],
    cognitive_memory: {
      total_experiences: 10,
      lessons: [],
      collective_wisdom: []
    },
    super_meta7_governance: {
      lifecycle_step: 7,
      lifecycle_phase: 'CONSOLIDATION',
      evidence_gatekeeper: {
        gate_status: 'PASS',
        checked_invariants: ['INV-01', 'INV-02', 'INV-03'],
        merkle_root: VALID_SHA256,
        verified_at: '2026-12-03T12:00:00.000Z'
      },
      sovereign_invariants: {
        inv_01_mass_conservation: true,
        inv_02_append_only_strict: true,
        inv_03_anti_monopoly: true
      },
      h0_orchestration: {
        hub_id: 'META-HUB-H0-PRIMARY',
        active_agents: ['NORTH_STAR', 'ALLOCATOR', 'NAVIGATOR', 'ROBIN'],
        authority_level: 'H0'
      }
    }
  };
}

test('(a) JSON Schema v5.0 conforms to Draft 2020-12, preserves v4 invariants, and defines super_meta7_governance', () => {
  assert.equal(schemaV5.$schema, 'https://json-schema.org/draft/2020-12/schema');
  assert.equal(schemaV5.properties.schema_version.const, 'QHCU-BP-v5.0.0-UNIFIED-SOVEREIGN');
  assert.equal(schemaV5.properties.topology_spec.properties.layers_count.const, 7);
  assert.equal(schemaV5.properties.topology_spec.properties.units_count.const, 14);
  assert.equal(schemaV5.properties.topology_spec.properties.nodes_count.const, 168);
  assert.equal(schemaV5.properties.conservation_state.properties.total_mass.const, 10000.0);
  assert.equal(schemaV5.properties.genesis_anchor.default, GENESIS_ANCHOR);

  assert.ok(schemaV5.required.includes('super_meta7_governance'));
  const govDef = schemaV5.$defs.SuperMeta7Governance;
  assert.deepEqual(govDef.required, [
    'lifecycle_step',
    'lifecycle_phase',
    'evidence_gatekeeper',
    'sovereign_invariants',
    'h0_orchestration'
  ]);
  assert.equal(govDef.properties.lifecycle_step.minimum, 1);
  assert.equal(govDef.properties.lifecycle_step.maximum, 20);
  assert.deepEqual(schemaV5.$defs.LifecyclePhase.enum, [
    'GENESIS',
    'CONSOLIDATION',
    'EXPANSION',
    'RESILIENCE',
    'TRANSCENDENCE'
  ]);
  assert.deepEqual(schemaV5.$defs.GateStatus.enum, ['PASS', 'FAIL_CLOSED', 'HOLD']);
  assert.deepEqual(schemaV5.$defs.AuthorityLevel.enum, ['H0', 'OPERATOR', 'MEMBER', 'PUBLIC']);

  const validDoc = buildValidV5Document();
  const isValid = validateV5(validDoc);
  assert.equal(isValid, true, `Expected valid v5 payload to pass, got: ${JSON.stringify(validateV5.errors)}`);
});

test('(b) Schema v5.0 rejects total_mass != 10000.0 and lifecycle_step outside 1..20', () => {
  const badMassLow = buildValidV5Document();
  badMassLow.conservation_state.total_mass = 9999.5;
  assert.equal(validateV5(badMassLow), false);

  const badMassHigh = buildValidV5Document();
  badMassHigh.conservation_state.total_mass = 10001.0;
  assert.equal(validateV5(badMassHigh), false);

  const stepZero = buildValidV5Document();
  stepZero.super_meta7_governance.lifecycle_step = 0;
  assert.equal(validateV5(stepZero), false);

  const stepTwentyOne = buildValidV5Document();
  stepTwentyOne.super_meta7_governance.lifecycle_step = 21;
  assert.equal(validateV5(stepTwentyOne), false);

  const stepFloat = buildValidV5Document();
  stepFloat.super_meta7_governance.lifecycle_step = 5.5;
  assert.equal(validateV5(stepFloat), false);

  const missingGov = buildValidV5Document() as Record<string, unknown>;
  delete missingGov.super_meta7_governance;
  assert.equal(validateV5(missingGov), false);

  const badMerkle = buildValidV5Document();
  badMerkle.super_meta7_governance.evidence_gatekeeper.merkle_root = '0x1234';
  assert.equal(validateV5(badMerkle), false);

  const incompleteInvariants = buildValidV5Document();
  incompleteInvariants.super_meta7_governance.evidence_gatekeeper.checked_invariants = ['INV-01', 'INV-02'];
  assert.equal(validateV5(incompleteInvariants), false);
});

test('(c) 02_super_meta7_v5.sql enforces Append-Only Trigger and contains no data-mutating UPDATE/DELETE DML', () => {
  assert.match(sqlV5, /CREATE\s+SCHEMA\s+IF\s+NOT\s+EXISTS\s+qhcu_r2_ledger\s*;/i);
  assert.match(sqlV5, /SET\s+search_path\s+TO\s+qhcu_r2_ledger/i);
  assert.match(sqlV5, /CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+super_meta7_lifecycle_ledger\s*\(/i);

  const requiredColumns = [
    'lifecycle_seq',
    'execution_id',
    'lifecycle_step',
    'lifecycle_phase',
    'gate_status',
    'inv_01_mass_ok',
    'inv_02_append_only_ok',
    'inv_03_anti_monopoly_ok',
    'merkle_root',
    'ledger_entry_hash',
    'recorded_at'
  ];
  for (const col of requiredColumns) {
    assert.match(sqlV5, new RegExp(`\\b${col}\\b`, 'i'), `Missing required column: ${col}`);
  }

  assert.match(sqlV5, /lifecycle_step\s+INTEGER\s+NOT\s+NULL\s+CHECK\s*\(\s*lifecycle_step\s+BETWEEN\s+1\s+AND\s+20\s*\)/i);
  assert.match(sqlV5, /merkle_root\s+VARCHAR\(66\)\s+NOT\s+NULL\s+CHECK\s*\(\s*merkle_root\s*~\s*'\^0x\[0-9a-fA-F\]\{64\}\$'\s*\)/i);
  assert.match(sqlV5, /ledger_entry_hash\s+VARCHAR\(66\)\s+NOT\s+NULL\s+REFERENCES\s+h0_evidence_ledger\s*\(\s*entry_hash\s*\)/i);

  assert.match(
    sqlV5,
    /CREATE\s+TRIGGER\s+trg_no_update_delete_lifecycle\s+BEFORE\s+UPDATE\s+OR\s+DELETE\s+ON\s+super_meta7_lifecycle_ledger\s+FOR\s+EACH\s+ROW\s+EXECUTE\s+FUNCTION\s+fn_prevent_append_only_mutation\(\)\s*;/i
  );

  // Strip SQL comments and the allowed BEFORE UPDATE OR DELETE trigger clause, then assert zero mutation DML
  const strippedSql = sqlV5
    .replace(/--[^\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/BEFORE\s+UPDATE\s+OR\s+DELETE/gi, 'BEFORE_MUTATION_GUARD');

  assert.doesNotMatch(strippedSql, /\bUPDATE\b/i, 'SQL migration must not contain UPDATE DML statements');
  assert.doesNotMatch(strippedSql, /\bDELETE\b/i, 'SQL migration must not contain DELETE DML statements');
  assert.doesNotMatch(strippedSql, /\bTRUNCATE\b/i, 'SQL migration must not contain TRUNCATE statements');
  assert.doesNotMatch(strippedSql, /\bDROP\s+TABLE\b/i, 'SQL migration must not drop tables');
});
