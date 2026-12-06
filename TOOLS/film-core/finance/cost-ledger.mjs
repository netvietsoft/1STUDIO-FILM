/**
 * 1STUDIO Film Core V3.1.1 — ESM Facade for SQLite Cost Ledger (`cost-ledger.mjs`)
 * Re-exports the canonical synchronous CommonJS implementation (`cost-ledger-core.cjs`)
 * so both ESM callers and CJS runtime services (`job-service.cjs`, `flow-bridge.js`) share
 * one authoritative implementation cleanly on Node 20 and Node 24.
 */

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { CostLedgerService, roundMoney } = require('./cost-ledger-core.cjs');

export { CostLedgerService, roundMoney };
export default CostLedgerService;
