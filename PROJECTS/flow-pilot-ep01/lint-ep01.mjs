import fs from 'node:fs';

const arr = JSON.parse(fs.readFileSync('E:/1studio/PROJECTS/flow-pilot-ep01/scenes_ep01.json', 'utf8'));
const banned = [/\b8k\b/i, /\b4k\b/i, /\bmasterpiece\b/i, /\bphotorealistic\b/i, /\bhyperrealistic\b/i, /\bstunning\b/i, /\bcinematic\b/i, /\bhigh quality\b/i, /\bdramatic atmosphere\b/i, /\bgrizzy\b/i, /\blemmings?\b/i];
const theme = 'Vibrant 3D animated comedy style, warm amber, forest green, and teal palette, golden daylight, plush fur shading, shallow depth of field.';
let ok = true;
arr.forEach((p, i) => {
  const words = p.trim().split(/\s+/).length;
  const issues = [];
  for (const re of banned) if (re.test(p)) issues.push('BANNED:' + re);
  if (!p.includes('End with ')) issues.push('MISSING_END_WITH');
  if (!p.includes(theme)) issues.push('MISSING_THEME');
  if (!p.includes('Audio:')) issues.push('MISSING_AUDIO');
  if (!p.includes('no background music')) issues.push('MISSING_NO_BGM');
  if (!p.includes('No subtitles, no captions, no text, no watermark')) issues.push('MISSING_NO_SUBS');
  if (!/:\s*"[^"]+"/.test(p)) issues.push('MISSING_COLON_DIALOGUE');
  if (words > 175) issues.push('LONG:' + words + 'w');
  if (issues.length) ok = false;
  const line = (p.match(/:\s*"([^"]+)"/) || [])[1] || '';
  console.log('SHOT_' + String(i + 1).padStart(3, '0'), words + 'w', issues.length ? issues.join(', ') : 'PASS', '|', line);
});
if (!ok) process.exit(1);
console.log('ALL 10 DIALOGUE SHOTS PASSED PRE-FLIGHT VEO 3 LINT!');
