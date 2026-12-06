'use strict';

/**
 * 1STUDIO Film Core V3.2 — SQLite Cost Ledger & Concurrent Budget Hard-Cap (`cost-ledger-core.cjs`)
 * CommonJS core shared synchronously by ESM (`cost-ledger.mjs`) AND CJS (`job-service.cjs`, `flow-bridge.js`)
 * across Node 20 and Node 24 with ZERO external npm packages.
 *
 * Implements U15 (COST-01..04, OPS-03) + F09 + V3.2 D04 (R346-04 & R346-05) Hardening:
 *   - Append-only `cost_events` ledger backed by SQLite WAL (`BEGIN IMMEDIATE`).
 *   - Atomic concurrent `reserveForJob` & composable `prepareReserveForJobOps`:
 *     uses ONE canonical settlement projection (shared 1-to-1 between SQLite `BEGIN IMMEDIATE` hard-cap
 *     assertions and `getEpisodeCostReport`) so hard cap and BO reports NEVER disagree (R346-04)!
 *   - Settlement finality (`ESTIMATED | PENDING | PARTIAL | VERIFIED | FINAL | RECONCILED | ZERO_CHARGE_CONFIRMED | UNKNOWN`)
 *     and `settlement_mode` (`INCREMENTAL | CUMULATIVE | FINAL`):
 *     * A money `RESERVATION` closes ONLY on `RELEASE`, verified FINAL monetary `ACTUAL`
 *       (`reconciliation_status IN ('VERIFIED', 'FINAL', 'RECONCILED')`), or `ZERO_CHARGE_CONFIRMED` —
 *       NEVER on credits-only `ACTUAL`, `PENDING`, `ESTIMATED`, `PARTIAL`, or `UNKNOWN`!
 *     * Unverified `PENDING`/`ESTIMATED`/`UNKNOWN` numeric actuals do NOT enter `actual_verified_by_currency`
 *       or `verified_attempts_count` and retain full reservation exposure `max(reserved, pending)`.
 *     * Verified `PARTIAL` actuals count verified amount while keeping remaining outstanding exposure
 *       `max(0, reserved - settled)` until final settlement.
 *     * `CUMULATIVE` final/partial settlements replace prior partials for the same reservation instead of double-counting!
 *   - R346-05: `prepareReserveForJobOps` & `reserveForJob` fail closed (`409 RESERVATION_ALREADY_CLOSED`)
 *     when an idempotent reservation key points to a `RELEASE`d or closed reservation, and `releaseReservation`
 *     verifies authoritative SQLite `generation_jobs.status` (never trusting caller-supplied status alone).
 */

const crypto = require('node:crypto');
const { ERROR_CODES, toIso } = require('../runtime/db.cjs');

const ALLOWED_SETTLEMENT_MODES = Object.freeze(new Set(['INCREMENTAL', 'CUMULATIVE', 'FINAL']));
const ALLOWED_RECONCILIATION_STATUSES = Object.freeze(
  new Set([
    'PENDING',
    'ESTIMATED',
    'PARTIAL',
    'VERIFIED',
    'RECONCILED',
    'FINAL',
    'ADJUSTED',
    'REFUNDED',
    'ZERO_CHARGE_CONFIRMED',
    'UNKNOWN',
    'UNKNOWN_USAGE',
    'DISPUTED',
    'VOID',
    'RESERVED',
    'RELEASED',
  ])
);
const ALLOWED_SETTLEMENT_FINALITIES = Object.freeze(
  new Set([
    'PENDING',
    'ESTIMATED',
    'PARTIAL',
    'INCREMENTAL',
    'UNKNOWN',
    'CUMULATIVE',
    'FINAL',
    'ZERO_CHARGE_CONFIRMED',
    'ADJUSTED',
  ])
);
const NON_FINAL_RECONCILIATION_STATUSES = Object.freeze(
  new Set(['PENDING', 'ESTIMATED', 'PARTIAL', 'UNKNOWN', 'UNKNOWN_USAGE', 'DISPUTED', 'VOID', 'RESERVED', 'RELEASED'])
);
const NON_FINAL_SETTLEMENT_FINALITIES = Object.freeze(
  new Set(['PENDING', 'ESTIMATED', 'PARTIAL', 'INCREMENTAL', 'UNKNOWN'])
);
const NON_RELEASABLE_JOB_STATES = Object.freeze(
  new Set(['SUBMITTING', 'SUBMITTED', 'GENERATING', 'UNKNOWN', 'REVIEW_REQUIRED'])
);

// Canonical SQL closure predicate for a money RESERVATION (aliased as `c2` referencing parent `cost_event_id`).
// Matches `classifyCostEventRow` 1-to-1: ONLY RELEASE, ZERO_CHARGE_CONFIRMED, or FINAL verified monetary ACTUAL closes a reservation!
// Uses a strict positive finality allowlist on tagged rows so PENDING/ESTIMATED/PARTIAL/INCREMENTAL/UNKNOWN/DISPUTED/VOID NEVER close!
const CLOSING_EVENT_SQL_CONDITION = `(
  c2.event_kind = 'RELEASE'
  OR (
    c2.event_kind = 'ACTUAL'
    AND (
      c2.reconciliation_status = 'ZERO_CHARGE_CONFIRMED'
      OR COALESCE(c2.source_type, '') LIKE 'settlement:%:ZERO_CHARGE_CONFIRMED|%'
      OR (
        c2.actual_amount IS NOT NULL
        AND c2.reconciliation_status IN ('RECONCILED', 'VERIFIED', 'FINAL')
        AND (
          COALESCE(c2.source_type, '') NOT LIKE 'settlement:%'
          OR COALESCE(c2.source_type, '') LIKE 'settlement:%:FINAL|%'
          OR COALESCE(c2.source_type, '') LIKE 'settlement:%:ZERO_CHARGE_CONFIRMED|%'
        )
      )
    )
  )
)`;

function roundMoney(n) {
  return Math.round(Number(n) * 1000000) / 1000000;
}

function encodeSettlementTag(mode, finality, rawSource = '') {
  const m = String(mode || 'FINAL').toUpperCase();
  const f = String(finality || 'FINAL').toUpperCase();
  const raw = String(rawSource || '').replace(/\|/g, '_');
  return `settlement:${m}:${f}|${raw}`;
}

function parseSettlementTag(sourceType) {
  const s = typeof sourceType === 'string' ? sourceType : '';
  const m = s.match(/^settlement:(INCREMENTAL|CUMULATIVE|FINAL):([A-Z0-9_]+)\|(.*)$/);
  if (!m) return null;
  return { mode: m[1], finality: m[2], rawSource: m[3] };
}

function classifyCostEventRow(row) {
  const kind = String((row && row.event_kind) || '').toUpperCase();
  const status = String((row && row.reconciliation_status) || '').toUpperCase();
  const tag = parseSettlementTag(row && row.source_type);
  const hasActual = row && row.actual_amount !== null && row.actual_amount !== undefined;

  const isRelease = kind === 'RELEASE';
  const isZeroCharge =
    kind === 'ACTUAL' &&
    (status === 'ZERO_CHARGE_CONFIRMED' || (tag && tag.finality === 'ZERO_CHARGE_CONFIRMED'));
  const isPartialVerified =
    kind === 'ACTUAL' &&
    hasActual &&
    Boolean(tag && tag.finality === 'PARTIAL');
  const isFinalVerifiedActual =
    kind === 'ACTUAL' &&
    (isZeroCharge ||
      (hasActual &&
        ['RECONCILED', 'VERIFIED', 'FINAL'].includes(status) &&
        (!tag || tag.finality === 'FINAL' || tag.finality === 'ZERO_CHARGE_CONFIRMED')));
  const isVerifiedAdjustment =
    (kind === 'ADJUSTMENT' || kind === 'REFUND') &&
    hasActual &&
    ['ADJUSTED', 'RECONCILED', 'VERIFIED', 'FINAL'].includes(status) &&
    (!tag || tag.finality === 'ADJUSTED' || tag.finality === 'FINAL');
  const isVerifiedMoney = isPartialVerified || isFinalVerifiedActual || isVerifiedAdjustment;
  const isPendingMoney =
    (kind === 'ACTUAL' || kind === 'ADJUSTMENT' || kind === 'REFUND') &&
    hasActual &&
    !isVerifiedMoney;
  const isCumulative =
    Boolean(tag && tag.mode === 'CUMULATIVE') ||
    (kind === 'ACTUAL' &&
      Boolean(tag && tag.mode === 'FINAL' && (tag.finality === 'FINAL' || tag.finality === 'ZERO_CHARGE_CONFIRMED')));

  const settlementMode = tag ? tag.mode : kind === 'ADJUSTMENT' || kind === 'REFUND' ? 'INCREMENTAL' : 'FINAL';
  const settlementFinality = tag
    ? tag.finality
    : isRelease
      ? 'RELEASED'
      : isZeroCharge
        ? 'ZERO_CHARGE_CONFIRMED'
        : isFinalVerifiedActual
          ? 'FINAL'
          : isVerifiedAdjustment
            ? 'ADJUSTED'
            : status || 'PENDING';

  return {
    kind,
    status,
    hasActual,
    isRelease,
    isZeroCharge,
    isPartialVerified,
    isFinalVerifiedActual,
    isVerifiedAdjustment,
    isVerifiedMoney,
    isPendingMoney,
    isCumulative,
    settlementMode,
    settlementFinality,
  };
}

/**
 * Canonical SQLite CTE matching `projectCostSettlements()` 1-to-1 for atomic `BEGIN IMMEDIATE` hard-cap checks.
 */
function buildHardCapAssertSql(scopeWhere) {
  return `
    WITH scoped AS (
      SELECT
        rowid AS rid,
        cost_event_id,
        event_kind,
        adjustment_of_event_id,
        estimate_amount,
        unknown_exposure_amount,
        actual_amount,
        reconciliation_status,
        COALESCE(source_type, '') AS source_type
      FROM cost_events
      WHERE ${scopeWhere}
    ),
    resolved AS (
      SELECT
        s.*,
        CASE
          WHEN s.event_kind = 'RESERVATION' THEN NULL
          WHEN p.event_kind = 'RESERVATION' THEN p.cost_event_id
          WHEN gp.event_kind = 'RESERVATION' THEN gp.cost_event_id
          ELSE NULL
        END AS root_resv_id,
        CASE WHEN s.event_kind = 'RELEASE' THEN 1 ELSE 0 END AS is_release,
        CASE
          WHEN s.event_kind = 'ACTUAL'
            AND (
              s.reconciliation_status = 'ZERO_CHARGE_CONFIRMED'
              OR s.source_type LIKE 'settlement:%:ZERO_CHARGE_CONFIRMED|%'
            )
          THEN 1 ELSE 0
        END AS is_zero_charge,
        CASE
          WHEN s.event_kind = 'ACTUAL'
            AND s.actual_amount IS NOT NULL
            AND s.source_type LIKE 'settlement:%:PARTIAL|%'
          THEN 1 ELSE 0
        END AS is_partial_verified,
        CASE
          WHEN s.event_kind = 'ACTUAL'
            AND (
              s.reconciliation_status = 'ZERO_CHARGE_CONFIRMED'
              OR s.source_type LIKE 'settlement:%:ZERO_CHARGE_CONFIRMED|%'
              OR (
                s.actual_amount IS NOT NULL
                AND s.reconciliation_status IN ('RECONCILED', 'VERIFIED', 'FINAL')
                AND (
                  s.source_type NOT LIKE 'settlement:%'
                  OR s.source_type LIKE 'settlement:%:FINAL|%'
                  OR s.source_type LIKE 'settlement:%:ZERO_CHARGE_CONFIRMED|%'
                )
              )
            )
          THEN 1 ELSE 0
        END AS is_final_verified_actual,
        CASE
          WHEN s.event_kind IN ('ADJUSTMENT', 'REFUND')
            AND s.actual_amount IS NOT NULL
            AND s.reconciliation_status IN ('ADJUSTED', 'RECONCILED', 'VERIFIED', 'FINAL')
            AND (
              s.source_type NOT LIKE 'settlement:%'
              OR s.source_type LIKE 'settlement:%:ADJUSTED|%'
              OR s.source_type LIKE 'settlement:%:FINAL|%'
            )
          THEN 1 ELSE 0
        END AS is_verified_adjustment,
        CASE
          WHEN s.source_type LIKE 'settlement:CUMULATIVE:%' THEN 1
          WHEN s.event_kind = 'ACTUAL'
            AND (
              s.source_type LIKE 'settlement:FINAL:FINAL|%'
              OR s.source_type LIKE 'settlement:FINAL:ZERO_CHARGE_CONFIRMED|%'
            )
          THEN 1
          ELSE 0
        END AS is_cumulative
      FROM scoped s
      LEFT JOIN scoped p ON s.adjustment_of_event_id = p.cost_event_id
      LEFT JOIN scoped gp ON p.adjustment_of_event_id = gp.cost_event_id
    ),
    classified AS (
      SELECT
        r.*,
        CASE
          WHEN (r.is_partial_verified = 1 OR r.is_final_verified_actual = 1 OR r.is_verified_adjustment = 1)
          THEN 1 ELSE 0
        END AS is_verified_money,
        CASE
          WHEN r.event_kind IN ('ACTUAL', 'ADJUSTMENT', 'REFUND')
            AND r.actual_amount IS NOT NULL
            AND r.is_partial_verified = 0
            AND r.is_final_verified_actual = 0
            AND r.is_verified_adjustment = 0
          THEN 1 ELSE 0
        END AS is_pending_money
      FROM resolved r
    ),
    resv_resets AS (
      SELECT
        root_resv_id,
        MAX(CASE WHEN is_release = 1 THEN 1 ELSE 0 END) AS is_released,
        MAX(CASE WHEN is_final_verified_actual = 1 THEN 1 ELSE 0 END) AS is_final_closed,
        COALESCE(MAX(CASE WHEN is_verified_money = 1 AND is_cumulative = 1 THEN rid ELSE 0 END), 0) AS last_verified_cum_rid,
        COALESCE(MAX(CASE WHEN is_pending_money = 1 AND is_cumulative = 1 THEN rid ELSE 0 END), 0) AS last_pending_cum_rid
      FROM classified
      WHERE root_resv_id IS NOT NULL
      GROUP BY root_resv_id
    ),
    resv_totals AS (
      SELECT
        resv.cost_event_id,
        resv.estimate_amount,
        resv.unknown_exposure_amount,
        COALESCE(rr.is_released, 0) AS is_released,
        COALESCE(rr.is_final_closed, 0) AS is_final_closed,
        CASE
          WHEN resv.estimate_amount IS NOT NULL THEN resv.estimate_amount
          ELSE COALESCE(resv.unknown_exposure_amount, 0.0)
        END AS reserved_base,
        COALESCE((
          SELECT SUM(COALESCE(c.actual_amount, 0.0))
          FROM classified c
          WHERE c.root_resv_id = resv.cost_event_id
            AND c.is_verified_money = 1
            AND c.rid >= COALESCE(rr.last_verified_cum_rid, 0)
        ), 0.0) AS verified_settled,
        COALESCE((
          SELECT SUM(COALESCE(c.actual_amount, 0.0))
          FROM classified c
          WHERE c.root_resv_id = resv.cost_event_id
            AND c.is_pending_money = 1
            AND c.rid >= COALESCE(rr.last_pending_cum_rid, 0)
        ), 0.0) AS pending_reported
      FROM classified resv
      LEFT JOIN resv_resets rr ON rr.root_resv_id = resv.cost_event_id
      WHERE resv.event_kind = 'RESERVATION'
    ),
    resv_exposure AS (
      SELECT
        COALESCE(SUM(CASE WHEN is_released = 0 THEN verified_settled ELSE 0.0 END), 0.0) AS resv_actual_verified,
        COALESCE(SUM(CASE
          WHEN is_released = 0 AND is_final_closed = 0 AND estimate_amount IS NOT NULL
          THEN MAX(0.0, MAX(reserved_base, pending_reported) - verified_settled)
          ELSE 0.0
        END), 0.0) AS active_reservations,
        COALESCE(SUM(CASE
          WHEN is_released = 0 AND is_final_closed = 0 AND estimate_amount IS NULL
          THEN MAX(0.0, MAX(reserved_base, pending_reported) - verified_settled)
          ELSE 0.0
        END), 0.0) AS active_unknown_exposure
      FROM resv_totals
    ),
    standalone AS (
      SELECT
        COALESCE(SUM(CASE WHEN root_resv_id IS NULL AND is_verified_money = 1 THEN COALESCE(actual_amount, 0.0) ELSE 0.0 END), 0.0) AS standalone_verified,
        COALESCE(SUM(CASE WHEN root_resv_id IS NULL AND is_pending_money = 1 THEN MAX(0.0, actual_amount) ELSE 0.0 END), 0.0) AS standalone_pending
      FROM classified
      WHERE event_kind IN ('ACTUAL', 'ADJUSTMENT', 'REFUND')
    )
    SELECT
      CASE
        WHEN (resv_actual_verified + standalone_verified + active_reservations + standalone_pending + active_unknown_exposure + ?) <= (? + 1e-9)
        THEN 1 ELSE 0
      END AS ok,
      (resv_actual_verified + standalone_verified) AS actual_verified,
      (active_reservations + standalone_pending) AS active_reservations,
      active_unknown_exposure,
      (resv_actual_verified + standalone_verified + active_reservations + standalone_pending + active_unknown_exposure) AS current_committed,
      (resv_actual_verified + standalone_verified + active_reservations + standalone_pending + active_unknown_exposure + ?) AS projected_total,
      ? AS hard_cap_amount
    FROM resv_exposure, standalone
  `;
}

/**
 * Shared JS settlement projection helper (1-to-1 mirror of `buildHardCapAssertSql`).
 * Computes verified actuals, remaining open reservation exposure, unknown exposure, credits,
 * verified attempt counts, and total projected exposure across all currencies without mixing units.
 */
function projectCostSettlements(rows) {
  const byId = new Map();
  const reservations = [];
  const childrenByResvId = new Map();
  const standaloneRows = [];
  const shotTakesSeen = new Map();

  for (let idx = 0; idx < rows.length; idx += 1) {
    const r = rows[idx];
    const rid = r._rowid != null ? Number(r._rowid) : idx + 1;
    const entry = { row: r, rid, cls: classifyCostEventRow(r) };
    byId.set(r.cost_event_id, entry);
    if (r.event_kind === 'RESERVATION') {
      reservations.push(entry);
      childrenByResvId.set(r.cost_event_id, []);
    }
    if (r.shot_id && r.take_id && r.event_kind === 'RESERVATION') {
      if (!shotTakesSeen.has(r.shot_id)) shotTakesSeen.set(r.shot_id, new Set());
      shotTakesSeen.get(r.shot_id).add(r.take_id);
    }
  }

  const resolveRootReservationId = (row) => {
    if (!row || row.event_kind === 'RESERVATION' || !row.adjustment_of_event_id) return null;
    const p = byId.get(row.adjustment_of_event_id);
    if (!p) return null;
    if (p.row.event_kind === 'RESERVATION') return p.row.cost_event_id;
    if (p.row.adjustment_of_event_id) {
      const gp = byId.get(p.row.adjustment_of_event_id);
      if (gp && gp.row.event_kind === 'RESERVATION') return gp.row.cost_event_id;
    }
    return null;
  };

  for (const entry of byId.values()) {
    if (entry.row.event_kind === 'RESERVATION') continue;
    const rootResvId = resolveRootReservationId(entry.row);
    if (rootResvId && childrenByResvId.has(rootResvId)) {
      childrenByResvId.get(rootResvId).push(entry);
    } else if (
      entry.row.event_kind === 'ACTUAL' ||
      entry.row.event_kind === 'ADJUSTMENT' ||
      entry.row.event_kind === 'REFUND'
    ) {
      standaloneRows.push(entry);
    }
  }

  const actualVerifiedByCurrency = {};
  const pendingEstimatesByCurrency = {};
  const unknownExposureByCurrency = {};
  const providerCreditsEstimatedByUnit = {};
  const providerCreditsActualByUnit = {};
  const byCategoryAndCurrency = {};

  let unknownUsageEventsCount = 0;
  let verifiedAttemptCount = 0;
  let totalBillableAttemptCount = 0;

  const addMap = (map, key, val) => {
    if (!key) return;
    map[key] = roundMoney((map[key] || 0) + Number(val));
  };

  for (const resvEntry of reservations) {
    const r = resvEntry.row;
    const curr = r.currency;
    const unit = r.credit_unit;
    const cat = r.category || 'provider_generation';
    const children = (childrenByResvId.get(r.cost_event_id) || []).slice().sort((a, b) => a.rid - b.rid);

    let isReleased = false;
    let isFinalClosed = false;
    let isCreditClosed = false;
    let lastVerifiedCumRid = 0;
    let lastPendingCumRid = 0;

    for (const c of children) {
      if (c.cls.isRelease) {
        isReleased = true;
        isCreditClosed = true;
      }
      if (c.cls.isFinalVerifiedActual) {
        isFinalClosed = true;
      }
      if (c.cls.isVerifiedMoney && c.cls.isCumulative) {
        lastVerifiedCumRid = Math.max(lastVerifiedCumRid, c.rid);
      }
      if (c.cls.isPendingMoney && c.cls.isCumulative) {
        lastPendingCumRid = Math.max(lastPendingCumRid, c.rid);
      }
      if (c.row.provider_credits_actual !== null && c.row.provider_credits_actual !== undefined) {
        isCreditClosed = true;
        const cUnit = c.row.credit_unit || unit;
        if (cUnit) addMap(providerCreditsActualByUnit, cUnit, Number(c.row.provider_credits_actual));
      }
      if (
        !c.cls.hasActual &&
        !c.cls.isZeroCharge &&
        (c.cls.status === 'UNKNOWN' || c.cls.status === 'UNKNOWN_USAGE')
      ) {
        unknownUsageEventsCount += 1;
      }
    }

    if (isReleased) {
      continue;
    }

    totalBillableAttemptCount += 1;

    let verifiedSettled = 0;
    let hasVerifiedContribution = false;
    let pendingReported = 0;

    for (const c of children) {
      if (c.cls.isVerifiedMoney && c.rid >= lastVerifiedCumRid) {
        verifiedSettled = roundMoney(verifiedSettled + Number(c.row.actual_amount ?? 0));
        hasVerifiedContribution = true;
      } else if (c.cls.isPendingMoney && c.rid >= lastPendingCumRid) {
        pendingReported = roundMoney(pendingReported + Number(c.row.actual_amount ?? 0));
      }
    }

    if (hasVerifiedContribution || isFinalClosed) {
      if (verifiedSettled !== 0 || isFinalClosed) {
        addMap(actualVerifiedByCurrency, curr, verifiedSettled);
        if (!byCategoryAndCurrency[cat]) byCategoryAndCurrency[cat] = {};
        addMap(byCategoryAndCurrency[cat], curr, verifiedSettled);
      }
    }

    if (isFinalClosed) {
      verifiedAttemptCount += 1;
    } else {
      const hasKnownEstimate = r.estimate_amount !== null && r.estimate_amount !== undefined;
      const reservedBase = hasKnownEstimate ? Number(r.estimate_amount) : Number(r.unknown_exposure_amount || 0);
      const remainingExposure = roundMoney(Math.max(0, Math.max(reservedBase, pendingReported) - verifiedSettled));
      if (!hasKnownEstimate) {
        unknownUsageEventsCount += 1;
        if (remainingExposure > 0) {
          addMap(unknownExposureByCurrency, curr, remainingExposure);
        }
      } else if (remainingExposure > 0) {
        addMap(pendingEstimatesByCurrency, curr, remainingExposure);
      }
    }

    if (!isCreditClosed && unit && r.provider_credits_estimated != null) {
      addMap(providerCreditsEstimatedByUnit, unit, Number(r.provider_credits_estimated));
    }
  }

  for (const sEntry of standaloneRows) {
    const r = sEntry.row;
    const curr = r.currency;
    const unit = r.credit_unit;
    const cat = r.category || 'provider_generation';

    if (r.event_kind === 'ACTUAL' && !r.adjustment_of_event_id) {
      totalBillableAttemptCount += 1;
    }

    if (sEntry.cls.isVerifiedMoney) {
      const amt = Number(r.actual_amount ?? 0);
      addMap(actualVerifiedByCurrency, curr, amt);
      if (!byCategoryAndCurrency[cat]) byCategoryAndCurrency[cat] = {};
      addMap(byCategoryAndCurrency[cat], curr, amt);
      if (sEntry.cls.isFinalVerifiedActual) {
        verifiedAttemptCount += 1;
      }
    } else if (sEntry.cls.isPendingMoney) {
      const pendingAmt = Math.max(0, Number(r.actual_amount));
      if (pendingAmt > 0) {
        addMap(pendingEstimatesByCurrency, curr, pendingAmt);
      }
    } else if (sEntry.cls.status === 'UNKNOWN' || sEntry.cls.status === 'UNKNOWN_USAGE') {
      unknownUsageEventsCount += 1;
    }

    if (unit && r.provider_credits_actual != null) {
      addMap(providerCreditsActualByUnit, unit, Number(r.provider_credits_actual));
    }
  }

  const currencies = new Set([
    ...Object.keys(actualVerifiedByCurrency),
    ...Object.keys(pendingEstimatesByCurrency),
    ...Object.keys(unknownExposureByCurrency),
  ]);
  const totalProjectedByCurrency = {};
  for (const c of currencies) {
    totalProjectedByCurrency[c] = roundMoney(
      (actualVerifiedByCurrency[c] || 0) +
        (pendingEstimatesByCurrency[c] || 0) +
        (unknownExposureByCurrency[c] || 0)
    );
  }

  let retakeEventsCount = 0;
  for (const takes of shotTakesSeen.values()) {
    if (takes.size > 1) retakeEventsCount += takes.size - 1;
  }

  return {
    currencies: [...currencies].sort(),
    actual_verified_by_currency: actualVerifiedByCurrency,
    pending_estimates_by_currency: pendingEstimatesByCurrency,
    unknown_exposure_by_currency: unknownExposureByCurrency,
    total_projected_by_currency: totalProjectedByCurrency,
    provider_credits_estimated_by_unit: providerCreditsEstimatedByUnit,
    provider_credits_actual_by_unit: providerCreditsActualByUnit,
    by_category_and_currency: byCategoryAndCurrency,
    billable_attempts_count: totalBillableAttemptCount,
    verified_attempts_count: verifiedAttemptCount,
    unknown_usage_events_count: unknownUsageEventsCount,
    retake_events_count: retakeEventsCount,
  };
}

class CostLedgerService {
  constructor(db) {
    if (!db) throw new Error('CostLedgerService requires FilmCoreDb instance');
    this.db = db;
  }

  setBudgetPolicy({
    policy_id = null,
    project_id,
    episode_id = null,
    currency = 'USD',
    hard_cap_amount,
    unknown_exposure_estimate = 1.0,
    allocation_method = 'direct_v1',
    policy_version = 'v3.1',
    actor = 'system',
    now = null,
  }) {
    if (!project_id || !String(project_id).trim()) {
      return { ok: false, status: 400, code: 'INVALID_PROJECT_ID', message: 'project_id is required' };
    }
    if (!currency || !String(currency).trim()) {
      return { ok: false, status: 400, code: 'INVALID_CURRENCY', message: 'currency is required' };
    }
    const cap = Number(hard_cap_amount);
    if (!Number.isFinite(cap) || cap < 0) {
      return { ok: false, status: 400, code: 'INVALID_HARD_CAP', message: 'hard_cap_amount must be a finite non-negative number' };
    }
    const unkExp = Number(unknown_exposure_estimate);
    if (!Number.isFinite(unkExp) || unkExp < 0) {
      return { ok: false, status: 400, code: 'INVALID_UNKNOWN_EXPOSURE', message: 'unknown_exposure_estimate must be >= 0' };
    }

    const projId = String(project_id).trim();
    const epId = episode_id != null && String(episode_id).trim() ? String(episode_id).trim() : null;
    const curr = String(currency).trim().toUpperCase();
    const pid = policy_id ? String(policy_id).trim() : `bpol_${projId}_${epId || 'PROJECT'}_${curr}`;
    const nowIso = toIso(now);

    const ev = this.db.buildLogEventOp({
      event_type: 'BUDGET_POLICY_SET',
      entity_type: 'budget_policy',
      entity_id: pid,
      to_state: 'ACTIVE',
      actor,
      reason: 'set_budget_policy',
      payload: {
        project_id: projId,
        episode_id: epId,
        currency: curr,
        hard_cap_amount: cap,
        unknown_exposure_estimate: unkExp,
        policy_version,
      },
      now: nowIso,
    });

    const txRes = this.db.tx([
      {
        mode: 'run',
        sql: `
          INSERT INTO budget_policies (
            policy_id, project_id, episode_id, currency, hard_cap_amount,
            unknown_exposure_estimate, allocation_method, policy_version, active, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
          ON CONFLICT(policy_id) DO UPDATE SET
            project_id = excluded.project_id,
            episode_id = excluded.episode_id,
            currency = excluded.currency,
            hard_cap_amount = excluded.hard_cap_amount,
            unknown_exposure_estimate = excluded.unknown_exposure_estimate,
            allocation_method = excluded.allocation_method,
            policy_version = excluded.policy_version,
            active = 1,
            updated_at = excluded.updated_at
        `,
        params: [
          pid,
          projId,
          epId,
          curr,
          cap,
          unkExp,
          String(allocation_method || 'direct_v1'),
          String(policy_version || 'v3.1'),
          nowIso,
          nowIso,
        ],
      },
      ev.op,
      {
        mode: 'one',
        sql: 'SELECT * FROM budget_policies WHERE policy_id = ?',
        params: [pid],
      },
    ]);

    if (!txRes.ok) return txRes;
    return { ok: true, policy: txRes.results[2], event_id: ev.event_id };
  }

  getBudgetPolicy({ project_id, episode_id = null, currency = 'USD' }) {
    const projId = String(project_id || '').trim();
    const epId = episode_id != null && String(episode_id).trim() ? String(episode_id).trim() : null;
    const curr = String(currency || 'USD').trim().toUpperCase();

    if (epId) {
      const epPolicy = this.db.queryOne(
        `SELECT * FROM budget_policies
         WHERE project_id = ? AND episode_id = ? AND currency = ? AND active = 1
         ORDER BY updated_at DESC LIMIT 1`,
        [projId, epId, curr]
      );
      if (epPolicy) return epPolicy;
    }
    return this.db.queryOne(
      `SELECT * FROM budget_policies
       WHERE project_id = ? AND episode_id IS NULL AND currency = ? AND active = 1
       ORDER BY updated_at DESC LIMIT 1`,
      [projId, curr]
    );
  }

  getActivePolicies({ project_id, episode_id = null, currency = null } = {}) {
    const projId = String(project_id || '').trim();
    if (!projId) return [];
    const epId = episode_id != null && String(episode_id).trim() ? String(episode_id).trim() : null;
    if (currency && String(currency).trim()) {
      const p = this.getBudgetPolicy({ project_id: projId, episode_id: epId, currency });
      return p ? [p] : [];
    }
    if (epId) {
      const epRows = this.db.queryAll(
        `SELECT * FROM budget_policies
         WHERE project_id = ? AND episode_id = ? AND active = 1
         ORDER BY updated_at DESC`,
        [projId, epId]
      );
      if (epRows.length > 0) return epRows;
    }
    return this.db.queryAll(
      `SELECT * FROM budget_policies
       WHERE project_id = ? AND episode_id IS NULL AND active = 1
       ORDER BY updated_at DESC`,
      [projId]
    );
  }

  getCostEvent(cost_event_id) {
    if (!cost_event_id) return null;
    return this.db.queryOne('SELECT * FROM cost_events WHERE cost_event_id = ?', [String(cost_event_id)]);
  }

  getReservationClosingEvent(reservation_event_id) {
    if (!reservation_event_id) return null;
    return this.db.queryOne(
      `SELECT cost_event_id, event_kind, actual_amount, reconciliation_status, source_type
       FROM cost_events c2
       WHERE c2.adjustment_of_event_id = ?
         AND ${CLOSING_EVENT_SQL_CONDITION}
       LIMIT 1`,
      [String(reservation_event_id)]
    );
  }

  isReservationClosed(reservation_event_id) {
    return Boolean(this.getReservationClosingEvent(reservation_event_id));
  }

  buildAssertReservationOpenOp(reservation_event_id, failMessage = null) {
    const resvId = String(reservation_event_id);
    return {
      mode: 'assert_sql',
      sql: `
        SELECT CASE WHEN COUNT(*) = 0 THEN 1 ELSE 0 END AS ok, COUNT(*) AS closing_count
        FROM cost_events c2
        WHERE c2.adjustment_of_event_id = ?
          AND ${CLOSING_EVENT_SQL_CONDITION}
      `,
      params: [resvId],
      fail_code: 'RESERVATION_ALREADY_CLOSED',
      fail_status: 409,
      fail_retryable: false,
      fail_message: failMessage || `Budget reservation "${resvId}" is already closed`,
    };
  }

  /**
   * Build the atomic SQLite ops (hard-cap `assert_sql`, `INSERT INTO cost_events`, `COST_RESERVED` event)
   * for a job budget reservation so callers such as `JobService.requestSubmitGrant` can compose budget
   * admission directly inside the same `BEGIN IMMEDIATE` grant transaction (F09 + R346-04 + R346-05).
   */
  prepareReserveForJobOps({
    project_id,
    episode_id = null,
    shot_id = null,
    take_id = null,
    job_id = null,
    idempotency_key,
    estimate_amount = null,
    currency = 'USD',
    provider_credits_estimated = null,
    credit_unit = null,
    price_source = null,
    allocation_method = 'direct_v1',
    cost_category = 'provider_generation',
    actor = 'system',
    now = null,
  }) {
    if (!project_id || !String(project_id).trim()) {
      return { ok: false, status: 400, code: 'INVALID_PROJECT_ID', message: 'project_id is required' };
    }
    if (!idempotency_key || !String(idempotency_key).trim()) {
      return { ok: false, status: 400, code: 'IDEMPOTENCY_KEY_REQUIRED', message: 'idempotency_key is required' };
    }
    const projId = String(project_id).trim();
    const epId = episode_id != null && String(episode_id).trim() ? String(episode_id).trim() : null;
    const curr = String(currency || 'USD').trim().toUpperCase();
    const idemKey = String(idempotency_key).trim();
    const nowIso = toIso(now);

    // 1. Idempotency check (COST-02 + R346-05):
    // NEVER silently return a RELEASEd or final-closed reservation as an active idempotent reservation!
    const existing = this.db.queryOne('SELECT * FROM cost_events WHERE idempotency_key = ?', [idemKey]);
    if (existing) {
      if (existing.event_kind === 'RESERVATION') {
        const closingRow = this.getReservationClosingEvent(existing.cost_event_id);
        if (closingRow) {
          return {
            ok: false,
            status: 409,
            code: 'RESERVATION_ALREADY_CLOSED',
            retryable: false,
            cost_event_id: existing.cost_event_id,
            closing_event_id: closingRow.cost_event_id,
            closing_event_kind: closingRow.event_kind,
            message: `Budget reservation "${existing.cost_event_id}" (idempotency_key="${idemKey}") was already closed by ${closingRow.event_kind} (${closingRow.cost_event_id})`,
          };
        }
      }
      return {
        ok: true,
        idempotent: true,
        created: false,
        cost_event: existing,
        cost_event_id: existing.cost_event_id,
        ops:
          existing.event_kind === 'RESERVATION'
            ? [
                this.buildAssertReservationOpenOp(
                  existing.cost_event_id,
                  `Budget reservation "${existing.cost_event_id}" became closed before commit`
                ),
              ]
            : [],
      };
    }

    const policy = this.getBudgetPolicy({ project_id: projId, episode_id: epId, currency: curr });
    const isUnknownPrice = estimate_amount === null || estimate_amount === undefined;
    const cleanEstimate = isUnknownPrice ? null : Number(estimate_amount);
    if (!isUnknownPrice && (!Number.isFinite(cleanEstimate) || cleanEstimate < 0)) {
      return { ok: false, status: 400, code: 'INVALID_ESTIMATE', message: 'estimate_amount must be null or a finite non-negative number' };
    }

    const unknownExposure = isUnknownPrice
      ? Number(policy ? policy.unknown_exposure_estimate : 1.0)
      : 0;
    const nextExposure = isUnknownPrice ? unknownExposure : cleanEstimate;
    const reconStatus = isUnknownPrice ? 'PENDING' : 'RESERVED';
    const costEventId = `ce_${crypto.randomUUID()}`;

    const ev = this.db.buildLogEventOp({
      event_type: 'COST_RESERVED',
      entity_type: 'cost_event',
      entity_id: costEventId,
      to_state: reconStatus,
      actor,
      reason: isUnknownPrice ? 'conservative_unknown_exposure_reserved' : 'budget_reserved',
      payload: {
        project_id: projId,
        episode_id: epId,
        shot_id,
        take_id,
        job_id,
        currency: curr,
        estimate_amount: cleanEstimate,
        unknown_exposure_amount: unknownExposure,
        provider_credits_estimated: provider_credits_estimated != null ? Number(provider_credits_estimated) : null,
        credit_unit,
      },
      now: nowIso,
    });

    const ops = [];

    // 2. Atomic hard-cap check inside ONE SQLite BEGIN IMMEDIATE transaction (OPS-03, F09, R346-04)!
    // Uses the canonical CTE mirroring `projectCostSettlements()` so hard-cap enforcement and
    // BO cost reports NEVER disagree on PENDING/PARTIAL/CUMULATIVE/FINAL settlements.
    if (policy) {
      const scopeByEpisode = policy.episode_id != null;
      const scopeWhere = scopeByEpisode
        ? 'project_id = ? AND episode_id = ? AND currency = ?'
        : 'project_id = ? AND currency = ?';
      const scopeParams = scopeByEpisode ? [projId, policy.episode_id, curr] : [projId, curr];

      ops.push({
        mode: 'assert_sql',
        sql: buildHardCapAssertSql(scopeWhere),
        params: [
          ...scopeParams,
          nextExposure,
          Number(policy.hard_cap_amount),
          nextExposure,
          Number(policy.hard_cap_amount),
        ],
        fail_code: ERROR_CODES.BUDGET_EXCEEDED,
        fail_status: 402,
        fail_retryable: false,
        fail_message: `Budget hard cap exceeded for ${projId}${epId ? '/' + epId : ''} (${curr} cap=${policy.hard_cap_amount})`,
      });
    }

    ops.push({
      mode: 'run',
      sql: `
        INSERT INTO cost_events (
          cost_event_id, idempotency_key, project_id, episode_id, shot_id, take_id, job_id,
          category, source_type, event_kind, currency, credit_unit,
          estimate_amount, unknown_exposure_amount, actual_amount,
          provider_credits_estimated, provider_credits_actual,
          price_source, usage_source, reconciliation_status, allocation_method,
          effective_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'job_reservation', 'RESERVATION', ?, ?, ?, ?, NULL, ?, NULL, ?, NULL, ?, ?, ?, ?, ?)
      `,
      params: [
        costEventId,
        idemKey,
        projId,
        epId,
        shot_id ? String(shot_id) : null,
        take_id ? String(take_id) : null,
        job_id ? String(job_id) : null,
        String(cost_category || 'provider_generation'),
        curr,
        credit_unit ? String(credit_unit).trim() : null,
        cleanEstimate, // STRICTLY NULL when unknown (NEVER 0! COST-01)
        unknownExposure,
        provider_credits_estimated != null ? Number(provider_credits_estimated) : null,
        price_source ? String(price_source) : isUnknownPrice ? 'UNKNOWN_CONSERVATIVE_POLICY' : 'PROVIDER_ESTIMATE',
        reconStatus,
        String(allocation_method || 'direct_v1'),
        nowIso,
        nowIso,
        nowIso,
      ],
    });
    ops.push(ev.op);

    return {
      ok: true,
      idempotent: false,
      created: true,
      cost_event_id: costEventId,
      idempotency_key: idemKey,
      applied_policy_id: policy ? policy.policy_id : null,
      currency: curr,
      event_id: ev.event_id,
      ops,
    };
  }

  reserveForJob(spec) {
    const prep = this.prepareReserveForJobOps(spec);
    if (!prep.ok || prep.idempotent) return prep;

    const ops = [
      ...prep.ops,
      {
        mode: 'one',
        sql: 'SELECT * FROM cost_events WHERE cost_event_id = ?',
        params: [prep.cost_event_id],
      },
    ];

    const txRes = this.db.tx(ops);
    if (!txRes.ok) {
      if (txRes.code === 'UNIQUE_CONSTRAINT_VIOLATION') {
        const raced = this.db.queryOne('SELECT * FROM cost_events WHERE idempotency_key = ?', [prep.idempotency_key]);
        if (raced) {
          if (raced.event_kind === 'RESERVATION') {
            const closingRow = this.getReservationClosingEvent(raced.cost_event_id);
            if (closingRow) {
              return {
                ok: false,
                status: 409,
                code: 'RESERVATION_ALREADY_CLOSED',
                retryable: false,
                cost_event_id: raced.cost_event_id,
                closing_event_id: closingRow.cost_event_id,
                closing_event_kind: closingRow.event_kind,
                message: `Budget reservation "${raced.cost_event_id}" was already closed by ${closingRow.event_kind} (${closingRow.cost_event_id})`,
              };
            }
          }
          return { ok: true, idempotent: true, created: false, cost_event: raced };
        }
      }
      return txRes;
    }

    return {
      ok: true,
      idempotent: false,
      created: true,
      cost_event: txRes.results[txRes.results.length - 1],
      applied_policy_id: prep.applied_policy_id,
      event_id: prep.event_id,
    };
  }

  releaseReservation({
    reservation_event_id,
    idempotency_key,
    job_status = 'CANCELLED',
    reason = 'cancelled_before_submit',
    actor = 'system',
    now = null,
  }) {
    if (!reservation_event_id || !idempotency_key) {
      return { ok: false, status: 400, code: 'INVALID_RELEASE_REQUEST', message: 'reservation_event_id and idempotency_key are required' };
    }
    const normStatus = String(job_status || '').toUpperCase();
    // OPS-03: NEVER release reservation for SUBMITTING, SUBMITTED, GENERATING, UNKNOWN, or REVIEW_REQUIRED jobs!
    if (NON_RELEASABLE_JOB_STATES.has(normStatus)) {
      return {
        ok: false,
        status: 409,
        code: ERROR_CODES.RECONCILE_REQUIRED_BEFORE_RELEASE,
        retryable: false,
        message: `Cannot release budget reservation while job status is ${normStatus}; reconciliation required`,
      };
    }

    const idemKey = String(idempotency_key).trim();
    const existing = this.db.queryOne('SELECT * FROM cost_events WHERE idempotency_key = ?', [idemKey]);
    if (existing) return { ok: true, idempotent: true, cost_event: existing };

    const parent = this.db.queryOne('SELECT * FROM cost_events WHERE cost_event_id = ?', [String(reservation_event_id)]);
    if (!parent || parent.event_kind !== 'RESERVATION') {
      return { ok: false, status: 404, code: 'RESERVATION_NOT_FOUND', message: `Reservation not found: ${reservation_event_id}` };
    }

    // R346-05: Always check authoritative SQLite `generation_jobs.status` when parent is bound to a job_id
    // instead of trusting caller-supplied `job_status` alone!
    let effectiveJobStatus = normStatus;
    if (parent.job_id) {
      const dbJob = this.db.queryOne('SELECT status FROM generation_jobs WHERE job_id = ?', [String(parent.job_id)]);
      if (dbJob && dbJob.status) {
        const dbStatus = String(dbJob.status).toUpperCase();
        effectiveJobStatus = dbStatus;
        if (NON_RELEASABLE_JOB_STATES.has(dbStatus)) {
          return {
            ok: false,
            status: 409,
            code: ERROR_CODES.RECONCILE_REQUIRED_BEFORE_RELEASE,
            retryable: false,
            job_id: parent.job_id,
            job_status: dbStatus,
            message: `Cannot release budget reservation for job "${parent.job_id}" whose authoritative lifecycle state is ${dbStatus}; reconciliation required`,
          };
        }
      }
    }

    const releaseId = `ce_${crypto.randomUUID()}`;
    const nowIso = toIso(now);
    const ev = this.db.buildLogEventOp({
      event_type: 'COST_RESERVATION_RELEASED',
      entity_type: 'cost_event',
      entity_id: releaseId,
      from_state: parent.reconciliation_status,
      to_state: 'RELEASED',
      actor,
      reason,
      payload: { reservation_event_id: parent.cost_event_id, job_status: effectiveJobStatus },
      now: nowIso,
    });

    const txOps = [];
    if (parent.job_id) {
      txOps.push({
        mode: 'assert_sql',
        sql: `
          SELECT CASE
            WHEN NOT EXISTS (
              SELECT 1 FROM generation_jobs
              WHERE job_id = ?
                AND status IN ('SUBMITTING', 'SUBMITTED', 'GENERATING', 'UNKNOWN', 'REVIEW_REQUIRED')
            ) THEN 1 ELSE 0 END AS ok
        `,
        params: [String(parent.job_id)],
        fail_code: ERROR_CODES.RECONCILE_REQUIRED_BEFORE_RELEASE,
        fail_status: 409,
        fail_retryable: false,
        fail_message: `Job "${parent.job_id}" entered a non-releasable lifecycle state before release commit`,
      });
    }
    txOps.push(
      {
        mode: 'run',
        sql: `
          INSERT INTO cost_events (
            cost_event_id, idempotency_key, project_id, episode_id, shot_id, take_id, job_id,
            category, source_type, event_kind, adjustment_of_event_id, currency, credit_unit,
            estimate_amount, unknown_exposure_amount, actual_amount,
            price_source, usage_source, reconciliation_status, allocation_method,
            effective_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'reservation_release', 'RELEASE', ?, ?, ?, NULL, 0, NULL, ?, ?, 'RELEASED', ?, ?, ?, ?)
        `,
        params: [
          releaseId,
          idemKey,
          parent.project_id,
          parent.episode_id,
          parent.shot_id,
          parent.take_id,
          parent.job_id,
          parent.category || 'provider_generation',
          parent.cost_event_id,
          parent.currency,
          parent.credit_unit,
          parent.price_source,
          `release:${effectiveJobStatus}`,
          parent.allocation_method,
          nowIso,
          nowIso,
          nowIso,
        ],
      },
      ev.op,
      {
        mode: 'one',
        sql: 'SELECT * FROM cost_events WHERE cost_event_id = ?',
        params: [releaseId],
      }
    );

    const txRes = this.db.tx(txOps);
    if (!txRes.ok) return txRes;
    return { ok: true, released: true, cost_event: txRes.results[txRes.results.length - 1], event_id: ev.event_id };
  }

  recordActualOrAdjustment({
    cost_event_id = null,
    idempotency_key,
    adjustment_of_event_id = null,
    project_id = null,
    episode_id = null,
    shot_id = null,
    take_id = null,
    job_id = null,
    provider_operation_id = null,
    event_kind = null,
    actual_amount = null,
    provider_credits_actual = null,
    currency = null,
    credit_unit = null,
    reconciliation_status = undefined,
    settlement_mode = null,
    settlementMode = null,
    settlement_finality = null,
    settlementFinality: settlementFinalityArg = null,
    is_final = null,
    usage_source = null,
    evidence_id = null,
    cost_category = null,
    allocation_method = null,
    actor = 'system',
    now = null,
  }) {
    if (!idempotency_key || !String(idempotency_key).trim()) {
      return { ok: false, status: 400, code: 'IDEMPOTENCY_KEY_REQUIRED', message: 'idempotency_key is required' };
    }
    const idemKey = String(idempotency_key).trim();

    const rawSettlementMode = settlement_mode !== null && settlement_mode !== undefined ? settlement_mode : settlementMode;
    const reqSettlementMode =
      rawSettlementMode !== null && rawSettlementMode !== undefined && String(rawSettlementMode).trim()
        ? String(rawSettlementMode).trim().toUpperCase()
        : null;
    if (
      rawSettlementMode !== null &&
      rawSettlementMode !== undefined &&
      (!reqSettlementMode || !ALLOWED_SETTLEMENT_MODES.has(reqSettlementMode))
    ) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_SETTLEMENT_MODE',
        message: `Unsupported settlement_mode "${rawSettlementMode}"; must be INCREMENTAL, CUMULATIVE, or FINAL`,
      };
    }

    const rawSettlementFinality =
      settlement_finality !== null && settlement_finality !== undefined ? settlement_finality : settlementFinalityArg;
    const reqSettlementFinality =
      rawSettlementFinality !== null && rawSettlementFinality !== undefined && String(rawSettlementFinality).trim()
        ? String(rawSettlementFinality).trim().toUpperCase()
        : null;
    if (
      rawSettlementFinality !== null &&
      rawSettlementFinality !== undefined &&
      (!reqSettlementFinality || !ALLOWED_SETTLEMENT_FINALITIES.has(reqSettlementFinality))
    ) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_SETTLEMENT_FINALITY',
        message: `Unsupported settlement_finality "${rawSettlementFinality}"; allowed: ${[...ALLOWED_SETTLEMENT_FINALITIES].join(', ')}`,
      };
    }

    const reconciliationStatusProvided = reconciliation_status !== undefined && reconciliation_status !== null;
    const reqStatus = reconciliationStatusProvided
      ? String(reconciliation_status).trim().toUpperCase()
      : 'VERIFIED';
    if (!reqStatus || !ALLOWED_RECONCILIATION_STATUSES.has(reqStatus)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_RECONCILIATION_STATUS',
        message: `Unsupported reconciliation_status "${reconciliation_status}"; allowed: ${[...ALLOWED_RECONCILIATION_STATUSES].join(', ')}`,
      };
    }

    // Dedupe retries (COST-02)
    const existing = this.db.queryOne('SELECT * FROM cost_events WHERE idempotency_key = ?', [idemKey]);
    if (existing) {
      const existingCls = classifyCostEventRow(existing);
      return {
        ok: true,
        idempotent: true,
        created: false,
        cost_event: existing,
        settlement_mode: existingCls.settlementMode,
        settlement_finality: existingCls.settlementFinality,
        is_final_settlement: existingCls.isFinalVerifiedActual,
      };
    }

    let parent = null;
    if (adjustment_of_event_id) {
      parent = this.db.queryOne('SELECT * FROM cost_events WHERE cost_event_id = ?', [String(adjustment_of_event_id)]);
      if (!parent) {
        return {
          ok: false,
          status: 404,
          code: 'PARENT_COST_EVENT_NOT_FOUND',
          message: `Parent cost_event not found: ${adjustment_of_event_id}`,
        };
      }
      // COST-03: NEVER mix currencies or credit units across parent & adjustment!
      if (currency && String(currency).trim().toUpperCase() !== parent.currency) {
        return {
          ok: false,
          status: 409,
          code: 'CURRENCY_MISMATCH',
          message: `Adjustment currency "${currency}" does not match parent currency "${parent.currency}"`,
        };
      }
      if (credit_unit && parent.credit_unit && String(credit_unit).trim() !== parent.credit_unit) {
        return {
          ok: false,
          status: 409,
          code: 'CREDIT_UNIT_MISMATCH',
          message: `Adjustment credit_unit "${credit_unit}" does not match parent credit_unit "${parent.credit_unit}"`,
        };
      }
    }

    const resolvedProject = project_id || (parent ? parent.project_id : null);
    const resolvedCurrency = (currency ? String(currency).trim().toUpperCase() : null) || (parent ? parent.currency : null);
    if (!resolvedProject || !resolvedCurrency) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_COST_EVENT',
        message: 'project_id and currency are required (or inherited from adjustment_of_event_id)',
      };
    }

    const resolvedEpisode = episode_id !== null ? episode_id : parent ? parent.episode_id : null;
    const resolvedShot = shot_id || (parent ? parent.shot_id : null);
    const resolvedTake = take_id || (parent ? parent.take_id : null);
    const resolvedJob = job_id || (parent ? parent.job_id : null);
    const resolvedCreditUnit = credit_unit || (parent ? parent.credit_unit : null);
    const resolvedCategory = cost_category || (parent ? parent.category : 'provider_generation');
    const resolvedAlloc = allocation_method || (parent ? parent.allocation_method : 'direct_v1');

    const hasNonFinalReqStatus = NON_FINAL_RECONCILIATION_STATUSES.has(reqStatus);
    const hasNonFinalReqFinality = Boolean(reqSettlementFinality && NON_FINAL_SETTLEMENT_FINALITIES.has(reqSettlementFinality));
    const isZeroChargeConfirmed =
      (reqStatus === 'ZERO_CHARGE_CONFIRMED' || reqSettlementFinality === 'ZERO_CHARGE_CONFIRMED') &&
      is_final !== false &&
      !hasNonFinalReqStatus &&
      !hasNonFinalReqFinality;

    let hasActualAmount = actual_amount !== null && actual_amount !== undefined;
    const hasActualCredits = provider_credits_actual !== null && provider_credits_actual !== undefined;
    let cleanActual = hasActualAmount ? Number(actual_amount) : null;
    const cleanCredits = hasActualCredits ? Number(provider_credits_actual) : null;

    if (hasActualAmount && !Number.isFinite(cleanActual)) {
      return { ok: false, status: 400, code: 'INVALID_ACTUAL_AMOUNT', message: 'actual_amount must be finite or null' };
    }
    if (hasActualCredits && !Number.isFinite(cleanCredits)) {
      return { ok: false, status: 400, code: 'INVALID_ACTUAL_CREDITS', message: 'provider_credits_actual must be finite or null' };
    }

    // Explicit ZERO_CHARGE_CONFIRMED confirms verified monetary actual_amount = 0 while respecting
    // 001_runtime.sql's reconciliation_status CHECK constraint.
    if (isZeroChargeConfirmed && !hasActualAmount) {
      cleanActual = 0;
      hasActualAmount = true;
    }

    let resolvedKind = event_kind ? String(event_kind).toUpperCase() : null;
    if (!resolvedKind) {
      if (reqStatus === 'REFUNDED' || (hasActualAmount && cleanActual < 0)) {
        resolvedKind = 'REFUND';
      } else if (parent && parent.event_kind !== 'RESERVATION') {
        resolvedKind = 'ADJUSTMENT';
      } else if (parent && parent.event_kind === 'RESERVATION') {
        // R346-04: Only a prior FINAL verified monetary ACTUAL closes the initial ACTUAL slot;
        // subsequent ACTUALs following PENDING/PARTIAL/credits-only ACTUALs still record as ACTUAL!
        const priorFinalActual = this.db.queryOne(
          `SELECT cost_event_id FROM cost_events c2
           WHERE c2.adjustment_of_event_id = ?
             AND c2.event_kind = 'ACTUAL'
             AND ${CLOSING_EVENT_SQL_CONDITION}
           LIMIT 1`,
          [parent.cost_event_id]
        );
        resolvedKind = priorFinalActual ? 'ADJUSTMENT' : 'ACTUAL';
      } else {
        resolvedKind = 'ACTUAL';
      }
    }

    // Normalize reconciliation_status to 001_runtime.sql CHECK constraint:
    // ('PENDING', 'RESERVED', 'RECONCILED', 'ADJUSTED', 'RELEASED', 'UNKNOWN')
    // while preserving exact settlement finality & settlement_mode cleanly in `source_type` (R346-04 / RT-CRIT-04).
    // FAIL-CLOSED: Any non-final signal in `settlement_finality`, `reconciliation_status`, `is_final === false`,
    // or `settlement_mode === 'INCREMENTAL'` without explicit `is_final === true` / `settlement_finality === 'FINAL'`
    // MUST keep the reservation OPEN (NEVER close reservation or increment `verified_attempts_count`)!
    let resolvedStatus;
    let settlementFinality;
    if (!hasActualAmount && !hasActualCredits) {
      resolvedStatus = 'UNKNOWN';
      settlementFinality = 'UNKNOWN';
    } else if (!hasActualAmount && hasActualCredits) {
      resolvedStatus =
        reqStatus === 'UNKNOWN' || reqStatus === 'UNKNOWN_USAGE' || reqSettlementFinality === 'UNKNOWN'
          ? 'UNKNOWN'
          : 'PENDING';
      settlementFinality = resolvedStatus;
    } else if (isZeroChargeConfirmed) {
      resolvedStatus = 'RECONCILED';
      settlementFinality = 'ZERO_CHARGE_CONFIRMED';
    } else if (
      reqStatus === 'UNKNOWN' ||
      reqStatus === 'UNKNOWN_USAGE' ||
      reqStatus === 'DISPUTED' ||
      reqStatus === 'VOID' ||
      reqSettlementFinality === 'UNKNOWN'
    ) {
      resolvedStatus = 'UNKNOWN';
      settlementFinality = reqStatus === 'DISPUTED' || reqStatus === 'VOID' ? reqStatus : 'UNKNOWN';
    } else if (
      reqStatus === 'PENDING' ||
      reqStatus === 'ESTIMATED' ||
      reqSettlementFinality === 'PENDING' ||
      reqSettlementFinality === 'ESTIMATED'
    ) {
      resolvedStatus = 'PENDING';
      settlementFinality =
        reqSettlementFinality === 'ESTIMATED' || reqStatus === 'ESTIMATED' ? 'ESTIMATED' : 'PENDING';
    } else if (reqSettlementFinality === 'INCREMENTAL') {
      resolvedStatus = 'PENDING';
      settlementFinality = 'INCREMENTAL';
    } else if (reqStatus === 'PARTIAL' || reqSettlementFinality === 'PARTIAL') {
      resolvedStatus = 'PENDING';
      settlementFinality = 'PARTIAL';
    } else if (['RESERVED', 'RELEASED'].includes(reqStatus)) {
      resolvedStatus = reqStatus;
      settlementFinality = 'PENDING';
    } else if (is_final === false) {
      resolvedStatus = 'PENDING';
      settlementFinality = reqSettlementMode === 'INCREMENTAL' ? 'INCREMENTAL' : 'PENDING';
    } else if (
      resolvedKind === 'REFUND' ||
      resolvedKind === 'ADJUSTMENT' ||
      reqStatus === 'ADJUSTED' ||
      reqStatus === 'REFUNDED' ||
      reqSettlementFinality === 'ADJUSTED'
    ) {
      resolvedStatus = 'ADJUSTED';
      settlementFinality = 'ADJUSTED';
    } else if (
      reqSettlementMode === 'INCREMENTAL' &&
      is_final !== true &&
      reqSettlementFinality !== 'FINAL'
    ) {
      resolvedStatus = 'PENDING';
      settlementFinality = 'PARTIAL';
    } else if (reqSettlementFinality === 'CUMULATIVE') {
      if (is_final === true) {
        resolvedStatus = 'RECONCILED';
        settlementFinality = 'FINAL';
      } else {
        resolvedStatus = 'PENDING';
        settlementFinality = 'PARTIAL';
      }
    } else if (
      ['VERIFIED', 'FINAL', 'RECONCILED'].includes(reqStatus) &&
      (reqSettlementFinality === null || reqSettlementFinality === 'FINAL')
    ) {
      resolvedStatus = 'RECONCILED';
      settlementFinality = 'FINAL';
    } else {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_RECONCILIATION_STATUS',
        message: `Refusing non-allowlisted reconciliation_status "${reqStatus}" with settlement_finality "${reqSettlementFinality || ''}"`,
      };
    }

    const resolvedSettlementMode =
      reqSettlementMode ||
      (reqSettlementFinality === 'CUMULATIVE'
        ? 'CUMULATIVE'
        : settlementFinality === 'ADJUSTED' ||
            settlementFinality === 'PARTIAL' ||
            settlementFinality === 'PENDING' ||
            settlementFinality === 'ESTIMATED' ||
            settlementFinality === 'INCREMENTAL' ||
            settlementFinality === 'UNKNOWN' ||
            settlementFinality === 'DISPUTED' ||
            settlementFinality === 'VOID'
          ? 'INCREMENTAL'
          : 'FINAL');

    const resolvedUsageSource = usage_source
      ? String(usage_source)
      : isZeroChargeConfirmed
        ? 'zero_charge_confirmed'
        : !hasActualAmount && hasActualCredits
          ? 'provider_credits_only'
          : 'provider_billing';

    const encodedSourceType = encodeSettlementTag(
      resolvedSettlementMode,
      settlementFinality,
      resolvedUsageSource || resolvedKind.toLowerCase()
    );
    const isFinalSettlement =
      resolvedKind === 'ACTUAL' &&
      (settlementFinality === 'FINAL' || settlementFinality === 'ZERO_CHARGE_CONFIRMED');

    const id = cost_event_id ? String(cost_event_id) : `ce_${crypto.randomUUID()}`;
    const nowIso = toIso(now);

    const ev = this.db.buildLogEventOp({
      event_type: `COST_${resolvedKind}_RECORDED`,
      entity_type: 'cost_event',
      entity_id: id,
      from_state: parent ? parent.reconciliation_status : null,
      to_state: resolvedStatus,
      actor,
      reason: resolvedUsageSource || resolvedKind.toLowerCase(),
      evidence_ref: evidence_id || null,
      payload: {
        adjustment_of_event_id: parent ? parent.cost_event_id : null,
        currency: resolvedCurrency,
        actual_amount: cleanActual,
        provider_credits_actual: cleanCredits,
        credit_unit: resolvedCreditUnit,
        zero_charge_confirmed: isZeroChargeConfirmed,
        settlement_mode: resolvedSettlementMode,
        settlement_finality: settlementFinality,
        is_final_settlement: isFinalSettlement,
        money_reconciled: isFinalSettlement,
      },
      now: nowIso,
    });

    // Strictly append-only: NEVER mutates parent estimate row (COST-04)!
    const txRes = this.db.tx([
      {
        mode: 'run',
        sql: `
          INSERT INTO cost_events (
            cost_event_id, idempotency_key, project_id, episode_id, shot_id, take_id, job_id,
            provider_operation_id, category, source_type, event_kind, adjustment_of_event_id,
            currency, credit_unit, estimate_amount, unknown_exposure_amount,
            actual_amount, provider_credits_estimated, provider_credits_actual,
            price_source, usage_source, reconciliation_status, allocation_method,
            evidence_id, effective_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        params: [
          id,
          idemKey,
          resolvedProject,
          resolvedEpisode,
          resolvedShot,
          resolvedTake,
          resolvedJob,
          provider_operation_id ? String(provider_operation_id) : null,
          resolvedCategory,
          encodedSourceType,
          resolvedKind,
          parent ? parent.cost_event_id : null,
          resolvedCurrency,
          resolvedCreditUnit,
          cleanActual,
          cleanCredits,
          parent ? parent.price_source : null,
          resolvedUsageSource,
          resolvedStatus,
          resolvedAlloc,
          evidence_id ? String(evidence_id) : null,
          nowIso,
          nowIso,
          nowIso,
        ],
      },
      ev.op,
      {
        mode: 'one',
        sql: 'SELECT * FROM cost_events WHERE cost_event_id = ?',
        params: [id],
      },
    ]);

    if (!txRes.ok) {
      if (txRes.code === 'UNIQUE_CONSTRAINT_VIOLATION') {
        const raced = this.db.queryOne('SELECT * FROM cost_events WHERE idempotency_key = ?', [idemKey]);
        if (raced) {
          const racedCls = classifyCostEventRow(raced);
          return {
            ok: true,
            idempotent: true,
            created: false,
            cost_event: raced,
            settlement_mode: racedCls.settlementMode,
            settlement_finality: racedCls.settlementFinality,
            is_final_settlement: racedCls.isFinalVerifiedActual,
          };
        }
      }
      return txRes;
    }

    return {
      ok: true,
      idempotent: false,
      created: true,
      cost_event: txRes.results[2],
      settlement_mode: resolvedSettlementMode,
      settlement_finality: settlementFinality,
      is_final_settlement: isFinalSettlement,
      event_id: ev.event_id,
    };
  }

  getEpisodeCostReport({
    project_id,
    episode_id = null,
    approved_master_seconds = 0,
  }) {
    const projId = String(project_id || '').trim();
    const epId = episode_id != null && String(episode_id).trim() ? String(episode_id).trim() : null;
    const rows = epId
      ? this.db.queryAll(
          'SELECT rowid AS _rowid, * FROM cost_events WHERE project_id = ? AND episode_id = ? ORDER BY created_at ASC, rowid ASC',
          [projId, epId]
        )
      : this.db.queryAll(
          'SELECT rowid AS _rowid, * FROM cost_events WHERE project_id = ? ORDER BY created_at ASC, rowid ASC',
          [projId]
        );

    const proj = projectCostSettlements(rows);

    const approvedSec = Number(approved_master_seconds || 0);
    const approvedMin = approvedSec > 0 ? approvedSec / 60 : 0;

    let costPerApprovedMinute = null;
    let costPerApprovedMinuteStatus = 'NOT_AVAILABLE';
    if (approvedSec > 0) {
      costPerApprovedMinuteStatus = 'AVAILABLE';
      costPerApprovedMinute = { by_currency: {} };
      for (const c of proj.currencies) {
        costPerApprovedMinute.by_currency[c] = {
          actual_verified_per_minute: roundMoney((proj.actual_verified_by_currency[c] || 0) / approvedMin),
          projected_total_per_minute: roundMoney((proj.total_projected_by_currency[c] || 0) / approvedMin),
        };
      }
    }

    const costCoveragePct =
      proj.billable_attempts_count > 0
        ? Math.round((proj.verified_attempts_count / proj.billable_attempts_count) * 10000) / 100
        : null;

    return {
      ok: true,
      project_id: projId,
      episode_id: epId,
      currencies: proj.currencies,
      credit_units: [
        ...new Set([
          ...Object.keys(proj.provider_credits_estimated_by_unit),
          ...Object.keys(proj.provider_credits_actual_by_unit),
        ]),
      ].sort(),
      actual_verified_by_currency: proj.actual_verified_by_currency,
      pending_estimates_by_currency: proj.pending_estimates_by_currency,
      unknown_exposure_by_currency: proj.unknown_exposure_by_currency,
      total_projected_by_currency: proj.total_projected_by_currency,
      provider_credits_estimated_by_unit: proj.provider_credits_estimated_by_unit,
      provider_credits_actual_by_unit: proj.provider_credits_actual_by_unit,
      by_category_and_currency: proj.by_category_and_currency,
      total_events_count: rows.length,
      billable_attempts_count: proj.billable_attempts_count,
      verified_attempts_count: proj.verified_attempts_count,
      unknown_usage_events_count: proj.unknown_usage_events_count,
      retake_events_count: proj.retake_events_count,
      cost_coverage_pct: costCoveragePct,
      approved_master_seconds: approvedSec,
      approved_master_minutes: roundMoney(approvedMin),
      cost_per_approved_minute: costPerApprovedMinute,
      cost_per_approved_minute_status: costPerApprovedMinuteStatus,
    };
  }
}

module.exports = {
  CostLedgerService,
  roundMoney,
  classifyCostEventRow,
  projectCostSettlements,
  buildHardCapAssertSql,
  CLOSING_EVENT_SQL_CONDITION,
  ALLOWED_SETTLEMENT_MODES,
  NON_RELEASABLE_JOB_STATES,
};
