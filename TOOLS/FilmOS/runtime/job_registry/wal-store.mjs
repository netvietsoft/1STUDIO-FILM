/**
 * FilmOS SOP V3.0 — Crash-Safe Write-Ahead Log (WAL) Store (Task A06 / T21)
 * Zero external dependencies — Pure Node.js v20 ESM.
 *
 * Guarantees:
 * - Append-only journal.jsonl where every entry carries { seq, ts, tx_id, op, payload, sha256 }
 *   and is fsynced to disk immediately.
 * - Atomic checkpoint snapshot.json written via tmp -> fsync -> rename.
 * - recover() loads valid snapshot.json, replays checksum-verified journal entries after last_seq,
 *   and quarantines/truncates corrupted partial tail lines from simulated mid-transaction power loss (T21)
 *   while preserving 100% of committed transactions.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
  const keys = Object.keys(value).sort();
  return '{' + keys.map(k => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') + '}';
}

function sha256Hex(str) {
  return crypto.createHash('sha256').update(String(str)).digest('hex');
}

export function computeEntryChecksum(entry) {
  const core = {
    seq: entry.seq,
    ts: entry.ts,
    tx_id: entry.tx_id,
    op: entry.op,
    payload: entry.payload
  };
  return sha256Hex(stableStringify(core));
}

function atomicWriteSync(targetPath, contentStr) {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${targetPath}.tmp.${process.pid}.${crypto.randomBytes(4).toString('hex')}`;
  const fd = fs.openSync(tmpPath, 'w');
  try {
    fs.writeSync(fd, contentStr, 0, 'utf8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmpPath, targetPath);
}

export class CrashSafeWalStore {
  constructor(dirPath, options = {}) {
    if (!dirPath) {
      throw new Error('CrashSafeWalStore requires a directory path');
    }
    this.dirPath = path.resolve(dirPath);
    this.journalPath = path.join(this.dirPath, options.journalFilename || 'journal.jsonl');
    this.snapshotPath = path.join(this.dirPath, options.snapshotFilename || 'snapshot.json');
    this.quarantinePath = path.join(this.dirPath, options.quarantineFilename || 'corrupted-tail.quarantine.jsonl');
    this.lastSeq = 0;

    fs.mkdirSync(this.dirPath, { recursive: true });
  }

  /**
   * Append a single transaction entry to journal.jsonl with fsync durability.
   */
  append(op, payload, txId = null) {
    if (!op || typeof op !== 'string') {
      throw new Error('WAL entry requires string op');
    }
    this.lastSeq += 1;
    const entry = {
      seq: this.lastSeq,
      ts: new Date().toISOString(),
      tx_id: txId || `TX_${this.lastSeq}_${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      op,
      payload: payload ?? null
    };
    entry.sha256 = computeEntryChecksum(entry);
    const line = JSON.stringify(entry) + '\n';

    const fd = fs.openSync(this.journalPath, 'a');
    try {
      fs.writeSync(fd, line, null, 'utf8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }

    return entry;
  }

  /**
   * Write an atomic checksummed checkpoint to snapshot.json via tmp -> fsync -> rename.
   */
  checkpoint(state) {
    const body = {
      snapshot_version: 1,
      last_seq: this.lastSeq,
      ts: new Date().toISOString(),
      state
    };
    const sha256 = sha256Hex(stableStringify(body));
    const envelope = { ...body, sha256 };
    atomicWriteSync(this.snapshotPath, JSON.stringify(envelope, null, 2) + '\n');
    return {
      ok: true,
      snapshot_path: this.snapshotPath,
      last_seq: this.lastSeq,
      sha256,
      ts: envelope.ts
    };
  }

  /**
   * Recover consistent state from snapshot.json + journal.jsonl.
   * Quarantines & cleanly truncates any corrupted partial tail lines (simulated power loss T21).
   */
  recover(applyEntryFn = null, initialStateFactory = () => ({})) {
    let state = initialStateFactory();
    let snapshotLoaded = false;
    let snapshotCorrupted = false;
    let baseSeq = 0;

    // 1. Load snapshot if present and checksum-valid
    if (fs.existsSync(this.snapshotPath)) {
      try {
        const raw = fs.readFileSync(this.snapshotPath, 'utf8');
        const parsed = JSON.parse(raw);
        const expected = sha256Hex(
          stableStringify({
            snapshot_version: parsed.snapshot_version,
            last_seq: parsed.last_seq,
            ts: parsed.ts,
            state: parsed.state
          })
        );
        if (parsed && parsed.sha256 === expected && Number.isInteger(parsed.last_seq)) {
          state = parsed.state;
          baseSeq = parsed.last_seq;
          snapshotLoaded = true;
        } else {
          snapshotCorrupted = true;
        }
      } catch {
        snapshotCorrupted = true;
      }
    }

    let highestSeq = baseSeq;
    let replayedCount = 0;
    const validRawLines = [];
    const quarantinedEntries = [];

    // 2. Replay checksum-verified lines from journal.jsonl
    if (fs.existsSync(this.journalPath)) {
      const content = fs.readFileSync(this.journalPath, 'utf8');
      const lines = content.split('\n');
      // Remove trailing empty string caused by final '\n'
      if (lines.length > 0 && lines[lines.length - 1] === '') {
        lines.pop();
      }

      let seenTailCorruption = false;
      for (let i = 0; i < lines.length; i++) {
        const rawLine = lines[i];
        const trimmed = rawLine.replace(/\r$/, '');
        if (!trimmed) continue;

        if (seenTailCorruption) {
          quarantinedEntries.push({
            line_number: i + 1,
            reason: 'FOLLOWING_CORRUPTED_TAIL_LINE',
            raw: trimmed,
            quarantined_at: new Date().toISOString()
          });
          continue;
        }

        let entry;
        try {
          entry = JSON.parse(trimmed);
        } catch (err) {
          seenTailCorruption = true;
          quarantinedEntries.push({
            line_number: i + 1,
            reason: `CORRUPTED_JSON_PARTIAL_WRITE: ${err.message}`,
            raw: trimmed,
            quarantined_at: new Date().toISOString()
          });
          continue;
        }

        const expectedSha =
          entry && typeof entry === 'object' && Number.isInteger(entry.seq) && typeof entry.op === 'string'
            ? computeEntryChecksum(entry)
            : null;

        if (!expectedSha || entry.sha256 !== expectedSha) {
          seenTailCorruption = true;
          quarantinedEntries.push({
            line_number: i + 1,
            reason: 'CHECKSUM_MISMATCH',
            raw: trimmed,
            quarantined_at: new Date().toISOString()
          });
          continue;
        }

        validRawLines.push(trimmed);
        if (entry.seq > highestSeq) {
          if (typeof applyEntryFn === 'function') {
            state = applyEntryFn(state, entry) ?? state;
          }
          highestSeq = entry.seq;
          replayedCount += 1;
        }
      }

      // 3. Quarantine & atomically truncate corrupted partial tail lines so WAL stays clean
      if (quarantinedEntries.length > 0) {
        const qLines = quarantinedEntries.map(q => JSON.stringify(q)).join('\n') + '\n';
        const qFd = fs.openSync(this.quarantinePath, 'a');
        try {
          fs.writeSync(qFd, qLines, null, 'utf8');
          fs.fsyncSync(qFd);
        } finally {
          fs.closeSync(qFd);
        }
        const cleanJournal = validRawLines.length ? validRawLines.join('\n') + '\n' : '';
        atomicWriteSync(this.journalPath, cleanJournal);
      }
    }

    this.lastSeq = highestSeq;

    return {
      ok: true,
      state,
      last_seq: highestSeq,
      snapshot_loaded: snapshotLoaded,
      snapshot_corrupted: snapshotCorrupted,
      replayed_count: replayedCount,
      quarantined_count: quarantinedEntries.length,
      quarantined_entries: quarantinedEntries
    };
  }
}

export default CrashSafeWalStore;
