import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire('E:/ProgramFile/nodejs/node_modules/');
const { chromium } = require('playwright');

const OUT_DIR = 'E:/1studio/PROJECTS/flow-pilot-ep01/playwright-runs';
const STORAGE_STATE = 'E:/1studio/RESOURES/flow.playwright.storageState.json';
fs.mkdirSync(OUT_DIR, { recursive: true });

async function dumpPage(page, name) {
  const url = page.url();
  const title = await page.title();
  const shot = path.join(OUT_DIR, `${name}.png`);
  await page.screenshot({ path: shot, fullPage: false });
  const summary = await page.evaluate(() => {
    const vis = (el) => {
      const r = el.getBoundingClientRect();
      return r.width > 4 && r.height > 4 && r.bottom >= 0 && r.top <= innerHeight;
    };
    const buttons = [...document.querySelectorAll('button, [role="button"], a[href]')]
      .filter(vis)
      .slice(0, 60)
      .map(el => ({
        tag: el.tagName,
        text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 80),
        aria: el.getAttribute('aria-label') || '',
        href: el.getAttribute('href') || '',
      }))
      .filter(x => x.text || x.aria);
    const inputs = [...document.querySelectorAll('textarea, [contenteditable="true"], input')]
      .filter(vis)
      .map(el => ({
        tag: el.tagName,
        type: el.getAttribute('type') || '',
        placeholder: el.getAttribute('placeholder') || el.getAttribute('aria-label') || '',
        editable: !!el.isContentEditable,
      }));
    return {
      bodyTextSample: (document.body.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 800),
      inputs,
      buttons,
    };
  });
  fs.writeFileSync(path.join(OUT_DIR, `${name}.json`), JSON.stringify({ url, title, ...summary }, null, 2));
  console.log(`[${name}] URL=${url} | inputs=${summary.inputs.length} | buttons=${summary.buttons.length}`);
  console.log(`[${name}] Sample: ${summary.bodyTextSample.slice(0, 260)}`);
  return { url, title, summary };
}

async function main() {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: false,
    args: ['--lang=vi-VN'],
  });
  const context = await browser.newContext({
    storageState: STORAGE_STATE,
    viewport: { width: 1440, height: 900 },
    locale: 'vi-VN',
  });
  const page = await context.newPage();

  try {
    await page.goto('https://flow.google.com/', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(4000);

    const createBtn = page.getByRole('button', { name: /Tạo bằng Google Flow|Create with Flow/i }).first();
    if (await createBtn.isVisible().catch(() => false)) {
      console.log('[recon2] Clicking "Tạo bằng Google Flow"...');
      await createBtn.click();
      await page.waitForTimeout(8000);
    }

    const r2 = await dumpPage(page, 'recon_02_after_create');

    // If inside Flow dashboard (not accounts.google.com), check if there's a "Dự án mới / New project" button
    if (!r2.url.includes('accounts.google.com')) {
      const newProj = page.getByRole('button', { name: /Dự án mới|New project|Tạo dự án|add/i }).first();
      if (await newProj.isVisible().catch(() => false)) {
        console.log('[recon2] Found New Project button, clicking...');
        await newProj.click();
        await page.waitForTimeout(6000);
        await dumpPage(page, 'recon_03_project');
      }
      // Save refreshed storageState (inside gitignored RESOURES/) so session persists
      await context.storageState({ path: STORAGE_STATE });
      console.log('[recon2] Updated gitignored storageState.');
    }
  } finally {
    await browser.close();
  }
}

main().catch(err => {
  console.error('[recon2] ERROR:', err.message);
  process.exit(1);
});
