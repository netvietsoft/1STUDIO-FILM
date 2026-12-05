#!/usr/bin/env node
/**
 * 1STUDIO Automated Google Drive Folder Creator & Uploader (Playwright)
 * Uses gitignored E:\1STUDIO\RESOURES\drive.playwright.storageState.json
 * Usage:
 *   node upload-to-drive.mjs --folder "1STUDIO_Bruno_And_The_Pips_EP01" --files "path1,path2,..."
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire('E:/ProgramFile/nodejs/node_modules/');
const { chromium } = require('playwright');

const RAW_COOKIES_TXT = 'E:/1STUDIO/RESOURES/drive.google.com_cookies.txt';
const STORAGE_STATE = 'E:/1STUDIO/RESOURES/drive.playwright.storageState.json';
const PROOF_DIR = 'E:/1studio/PROJECTS/flow-pilot-ep01/playwright-runs';
fs.mkdirSync(PROOF_DIR, { recursive: true });

function convertNetscapeCookiesToStorageState(txtPath, outJsonPath) {
  const raw = fs.readFileSync(txtPath, 'utf8');
  const cookies = [];
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const parts = t.split('\t');
    if (parts.length < 7) continue;
    const [domain, , cookiePath, secureStr, expStr, name, value] = parts;
    const expNum = Number(expStr);
    cookies.push({
      name,
      value,
      domain,
      path: cookiePath || '/',
      expires: Number.isFinite(expNum) && expNum > 0 ? expNum : -1,
      httpOnly: false,
      secure: secureStr.toUpperCase() === 'TRUE',
      sameSite: 'Lax',
    });
  }
  fs.writeFileSync(outJsonPath, JSON.stringify({ cookies, origins: [] }, null, 2), 'utf8');
  return cookies.length;
}

function ensureFreshStorageState() {
  const hasTxt = fs.existsSync(RAW_COOKIES_TXT);
  const hasJson = fs.existsSync(STORAGE_STATE);
  if (hasTxt && (!hasJson || fs.statSync(RAW_COOKIES_TXT).mtimeMs > fs.statSync(STORAGE_STATE).mtimeMs)) {
    const count = convertNetscapeCookiesToStorageState(RAW_COOKIES_TXT, STORAGE_STATE);
    console.log(`[drive] Converted ${count} cookies from drive.google.com_cookies.txt -> storageState.`);
  }
  if (!fs.existsSync(STORAGE_STATE)) {
    throw new Error('Không tìm thấy cookie Drive trong E:/1STUDIO/RESOURES/.');
  }
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2);
      out[k] = argv[i + 1];
      i++;
    }
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const folderName = args.folder || '1STUDIO_Bruno_And_The_Pips_EP01';
  const files = String(args.files || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!files.length) throw new Error('Thiếu --files "path1,path2"');
  for (const f of files) {
    if (!fs.existsSync(f)) throw new Error('Không tồn tại file: ' + f);
  }

  ensureFreshStorageState();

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
    console.log('[drive] Opening Drive Home...');
    await page.goto('https://drive.google.com/drive/home', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(5000);

    if (page.url().includes('accounts.google.com')) {
      throw new Error('Google Drive yêu cầu đăng nhập lại (cookie hết phiên).');
    }
    // Persist rotated Google session cookies (__Secure-1PSIDTS / SIDCC) immediately
    await context.storageState({ path: STORAGE_STATE });

    // Navigate to My Drive inside the authenticated session
    const myDriveNav = page.locator('text="Drive của tôi", text="My Drive"').first();
    if (await myDriveNav.isVisible().catch(() => false)) {
      await myDriveNav.click();
      await page.waitForTimeout(4000);
    } else {
      await page.goto('https://drive.google.com/drive/my-drive', { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForTimeout(4000);
    }

    // 1. Check if folder already exists in My Drive; if not, create it via "+ Mới" -> "Thư mục mới"
    let folderRow = page.locator(`[data-tooltip*="${folderName}"], [aria-label*="${folderName}"]`).first();
    const existsAlready = await folderRow.isVisible().catch(() => false);
    if (!existsAlready) {
      console.log(`[drive] Creating folder "${folderName}"...`);
      const newBtn = page.getByRole('button', { name: /^Mới$|^New$/i }).first();
      await newBtn.click();
      await page.waitForTimeout(1000);

      const newFolderItem = page.getByRole('menuitem', { name: /Thư mục mới|New folder/i }).first();
      await newFolderItem.click();
      await page.waitForTimeout(1000);

      // Type folder name in the active modal input
      const dialogInput = page.locator('div[role="dialog"] input[type="text"]').first();
      await dialogInput.waitFor({ state: 'visible', timeout: 10000 });
      await dialogInput.fill(folderName);
      await page.waitForTimeout(300);
      const createBtn = page.locator('div[role="dialog"] button').filter({ hasText: /^Tạo$|^Create$/i }).first();
      await createBtn.click();
      await page.waitForTimeout(4000);
      console.log(`[drive] Created folder "${folderName}".`);
    } else {
      console.log(`[drive] Folder "${folderName}" already exists, opening...`);
    }

    // 2. Open the folder by double-clicking it (or searching for its exact row)
    folderRow = page.locator(`[role="row"]:has-text("${folderName}"), [role="gridcell"]:has-text("${folderName}"), div[data-target="doc"]:has-text("${folderName}")`).first();
    await folderRow.waitFor({ state: 'visible', timeout: 15000 });
    await folderRow.dblclick();
    await page.waitForTimeout(4500);

    const folderUrl = page.url();
    console.log('[drive] Opened folder URL:', folderUrl);
    if (!folderUrl.includes('/folders/')) {
      // Fallback: select row and press Enter
      await folderRow.click();
      await page.keyboard.press('Enter');
      await page.waitForTimeout(4500);
    }
    const confirmedFolderUrl = page.url();
    console.log('[drive] Confirmed folder URL:', confirmedFolderUrl);

    // 3. Upload files using "+ Mới" -> "Tải tệp lên" + filechooser
    console.log(`[drive] Uploading ${files.length} file(s)...`);
    const newBtn2 = page.getByRole('button', { name: /^Mới$|^New$/i }).first();
    await newBtn2.click();
    await page.waitForTimeout(1000);

    const [fileChooser] = await Promise.all([
      page.waitForEvent('filechooser', { timeout: 15000 }),
      page.getByRole('menuitem', { name: /Tải tệp lên|File upload/i }).first().click(),
    ]);
    await fileChooser.setFiles(files);
    console.log('[drive] Files queued for upload:', files.map(f => path.basename(f)));

    // 4. Wait for upload completion toast ("Đã hoàn tất ... lượt tải lên" / "upload complete")
    const deadline = Date.now() + 300000; // up to 5 min for large HD videos
    let uploadedOk = false;
    while (Date.now() < deadline) {
      await page.waitForTimeout(4000);
      const bodyTxt = await page.evaluate(() => (document.body.innerText || '').slice(-3000));
      if (/Đã hoàn tất \d+ lượt tải lên|\d+ uploads? complete|1 upload complete|Đã tải .* lên/i.test(bodyTxt)) {
        uploadedOk = true;
        console.log('[drive] Upload completion confirmed!');
        break;
      }
      // Also check if all file basenames appear in the folder list with no active progress bar
      const allListed = files.every(f => bodyTxt.includes(path.basename(f)));
      const stillUploading = /Đang tải .* lên|Uploading|còn lại|left/i.test(bodyTxt);
      if (allListed && !stillUploading) {
        uploadedOk = true;
        console.log('[drive] All files listed in Drive folder!');
        break;
      }
    }

    await page.waitForTimeout(3000);
    await context.storageState({ path: STORAGE_STATE });
    const proofPng = path.join(PROOF_DIR, 'drive_upload_proof.png');
    await page.screenshot({ path: proofPng, fullPage: false });
    console.log(JSON.stringify({
      ok: uploadedOk,
      folderName,
      folderUrl: confirmedFolderUrl,
      uploadedFiles: files.map(f => ({ name: path.basename(f), bytes: fs.statSync(f).size })),
      proofScreenshot: proofPng,
    }, null, 2));
    if (!uploadedOk) process.exit(1);
  } finally {
    await browser.close();
  }
}

main().catch(err => {
  console.error('[drive] ERROR:', err.message);
  process.exit(1);
});
