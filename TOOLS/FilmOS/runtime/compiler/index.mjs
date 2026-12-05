/**
 * FilmOS SOP V3.0 — Compiler Barrel Export (Reference Resolver + Prompt Compiler)
 */

export {
  resolveShotReferences,
  verifyReferenceReceipt
} from './reference-resolver.mjs';

export {
  lintPrompt,
  compileRenderRequest
} from './prompt-compiler.mjs';
