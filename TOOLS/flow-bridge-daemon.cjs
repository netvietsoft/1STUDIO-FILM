'use strict';
// 1STUDIO Portable Daemon Wrapper for TOOLS\ExtentionVideo\bridge\flow-bridge.js
// Resolves all paths relative to __dirname so E:\1studio\TOOLS can be packaged & deployed anywhere cleanly.

const fs = require('fs');
const path = require('path');

const TOOLS_DIR = __dirname;
process.env.FLOW_BRIDGE_PORT = process.env.FLOW_BRIDGE_PORT || '8765';
process.env.FLOW_CORPUS_PATH = process.env.FLOW_CORPUS_PATH || path.join(
  TOOLS_DIR, 'FilmOS', 'Docs', 'superpowers', 'research', 'corpus', 'corpus.jsonl'
);

const logDir = path.join(TOOLS_DIR, 'logs');
const logFile = path.join(logDir, 'flow-bridge.log');
fs.mkdirSync(logDir, { recursive: true });

const origError = console.error.bind(console);
console.error = (...args) => {
  const line = `[${new Date().toISOString()}] ${args.map(a => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')}\n`;
  try { fs.appendFileSync(logFile, line, 'utf8'); } catch {}
  origError(...args);
};

require(path.join(TOOLS_DIR, 'ExtentionVideo', 'bridge', 'flow-bridge.js'));
