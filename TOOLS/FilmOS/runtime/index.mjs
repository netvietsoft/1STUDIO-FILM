/**
 * 1STUDIO FilmOS SOP V3.0 — Unified Runtime Barrel
 * Re-exports all 9 Runtime Engines + Contracts + 9-Gate Engine + Post-Prod Fail-Closed Gate.
 * Zero external dependencies — Pure Node.js v20 ESM.
 */

export * as contracts from './contracts/index.mjs';
export * as assetRegistry from './asset_registry/index.mjs';
export * as worldState from './world_state/index.mjs';
export * as seriesMemory from './series_memory/index.mjs';
export * as gates from './gates/index.mjs';
export * as postprod from './postprod/index.mjs';
export * as adapters from './adapters/index.mjs';
export * as compiler from './compiler/index.mjs';
export * as moneyGate from './money_gate/index.mjs';
export * as jobRegistry from './job_registry/index.mjs';
export * as qc from './qc/index.mjs';
export * as learning from './learning/index.mjs';

export const FILMOS_RUNTIME_VERSION = '3.0.0';
export const FILMOS_ENGINES = Object.freeze([
  'contracts',
  'asset_registry',
  'world_state',
  'series_memory',
  'gates',
  'postprod',
  'adapters',
  'compiler',
  'money_gate',
  'job_registry',
  'qc',
  'learning',
]);
