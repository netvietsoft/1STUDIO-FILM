/**
 * FilmOS SOP V3.0 — Secret, Credential, PII & Local Device Pairing Guard
 * Blocks public metadata/release leakage and produces deterministic redacted output (SOP V3 T20).
 * Pure Node.js v20 ESM — Zero external dependencies.
 */

const SECRET_RULES = [
  {
    category: 'PRIVATE_KEY',
    severity: 'critical',
    regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
  },
  {
    category: 'API_KEY_OPENAI_ANTHROPIC',
    severity: 'critical',
    regex: /\bsk-(?:proj-|ant-|live-|test-)?[A-Za-z0-9_-]{16,}\b/g,
  },
  {
    category: 'API_KEY_GOOGLE',
    severity: 'critical',
    regex: /\bAIza[0-9A-Za-z_-]{20,}\b/g,
  },
  {
    category: 'TOKEN_GITHUB',
    severity: 'critical',
    regex: /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g,
  },
  {
    category: 'TOKEN_SLACK',
    severity: 'critical',
    regex: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g,
  },
  {
    category: 'AWS_ACCESS_KEY',
    severity: 'critical',
    regex: /\bAKIA[0-9A-Z]{16}\b/g,
  },
  {
    category: 'BEARER_TOKEN',
    severity: 'critical',
    regex: /\bBearer\s+[A-Za-z0-9._~+/-]{16,}=*/gi,
  },
  {
    category: 'AUTH_COOKIE',
    severity: 'critical',
    regex: /\b(?:__Secure-[A-Za-z0-9_-]+|__Host-[A-Za-z0-9_-]+|SAPISID|APISID|HSID|SSID|PSID|SID)\s*=\s*[^\s;"',]{4,}/g,
  },
  {
    category: 'ADB_DEVICE_ENDPOINT',
    severity: 'high',
    regex: /\b(?:192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}):\d{2,5}\b/g,
  },
  {
    category: 'DEVICE_PAIRING_CODE',
    severity: 'high',
    regex: /\b(?:pairing(?:\s+code)?[\s:=#_-]*\d{4,8}|(?:adb\s+pair(?:\s+[^\s]+)?|pair\s+code|code)[\s:=#_-]+\d{6})\b/gi,
  },
  {
    category: 'PII_EMAIL',
    severity: 'medium',
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  },
  {
    category: 'PII_PHONE',
    severity: 'medium',
    regex: /(?<!\w)(?:\+84[\s.-]?\d{2,3}[\s.-]?\d{3}[\s.-]?\d{3,4}|0(?:3|5|7|8|9)\d{8}|\+\d{1,3}[\s.-]\(?\d{2,4}\)?[\s.-]\d{3,4}[\s.-]\d{3,4})\b/g,
  },
];

const SENSITIVE_KEY_RE = /^(?:api[_-]?key|secret|access[_-]?token|refresh[_-]?token|auth[_-]?token|authorization|cookie|set-cookie|private[_-]?key|password|passwd|pairing[_-]?code|adb[_-]?endpoint)$/i;

function maskPreview(raw) {
  const s = String(raw || '');
  if (s.length <= 6) return '***';
  return `${s.slice(0, 3)}***${s.slice(-2)}`;
}

function scanString(str, jsonPath, findings) {
  let redacted = str;
  for (const rule of SECRET_RULES) {
    rule.regex.lastIndex = 0;
    let match;
    const matches = [];
    while ((match = rule.regex.exec(redacted)) !== null) {
      matches.push(match[0]);
      if (match[0].length === 0) break;
    }
    if (matches.length > 0) {
      for (const m of matches) {
        findings.push({
          category: rule.category,
          severity: rule.severity,
          path: jsonPath,
          preview_masked: maskPreview(m),
        });
      }
      rule.regex.lastIndex = 0;
      redacted = redacted.replace(rule.regex, `[REDACTED:${rule.category}]`);
    }
  }
  return redacted;
}

function traverse(node, jsonPath, findings, seen) {
  if (node === null || node === undefined) return node;
  if (typeof node === 'string') {
    return scanString(node, jsonPath, findings);
  }
  if (typeof node !== 'object') {
    return node;
  }
  if (seen.has(node)) {
    return '[CIRCULAR]';
  }
  seen.add(node);

  if (Array.isArray(node)) {
    return node.map((item, idx) => traverse(item, `${jsonPath}[${idx}]`, findings, seen));
  }

  const out = {};
  for (const [k, v] of Object.entries(node)) {
    const childPath = `${jsonPath}.${k}`;
    if (SENSITIVE_KEY_RE.test(k) && typeof v === 'string' && v.trim() && !v.startsWith('[REDACTED:')) {
      findings.push({
        category: 'SENSITIVE_FIELD_VALUE',
        severity: 'critical',
        path: childPath,
        preview_masked: maskPreview(v),
      });
      out[k] = '[REDACTED:SENSITIVE_FIELD_VALUE]';
      continue;
    }
    out[k] = traverse(v, childPath, findings, seen);
  }
  return out;
}

/**
 * Scans any string, array, or nested JSON payload for secrets, auth tokens, cookies,
 * private keys, PII (emails/phones), and local ADB/device pairing strings.
 * Returns fail-closed verdict plus fully redacted clone.
 */
export function scanAndRedactSecrets(payload) {
  const findings = [];
  const redacted = traverse(payload, '$', findings, new WeakSet());
  const ok = findings.length === 0;
  return {
    ok,
    verdict: ok ? 'PASS' : 'BLOCKED',
    finding_count: findings.length,
    findings,
    redacted,
  };
}
