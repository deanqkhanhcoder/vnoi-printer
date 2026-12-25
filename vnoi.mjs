#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { fileURLToPath } from 'node:url';
import { crawlContest, loadPlaywrightCookies } from './vnoi-contest.mjs';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const COOKIES_PATH = path.join(ROOT_DIR, 'cookies.json');
const LINKS_PATH = path.join(ROOT_DIR, 'links.txt');
const WIKI_SCRIPT = path.join(ROOT_DIR, 'vnoi-print.mjs');
const OUT_DIR = path.join(ROOT_DIR, 'pdfs');

function getCookieStatus() {
  try {
    const cookies = loadPlaywrightCookies(COOKIES_PATH);
    if (cookies.length === 0) return 'Chưa có cookies.json';
    const hasSession = cookies.some((c) => c.name === 'sessionid');
    return `Đã có (${cookies.length} cookies${hasSession ? ', có sessionid' : ', thiếu sessionid'})`;
  } catch {
    return 'cookies.json bị lỗi định dạng JSON';
  }
}

function runWikiPrinter() {
  return new Promise((resolve) => {
    if (!fs.existsSync(LINKS_PATH)) {
      console.error(`Không tìm thấy ${LINKS_PATH}`);
      resolve();
      return;
    }
    const child = spawn(process.execPath, [WIKI_SCRIPT, LINKS_PATH, '--merge'], {
      cwd: ROOT_DIR,
      stdio: 'inherit',
    });
    child.on('close', () => resolve());
  });
}

async function importCookiesInteractive(rl) {
  console.log('\n--- NHẬP / CẬP NHẬT COOKIES (oj.vnoi.info) ---');
  console.log('Bạn có thể:');
  console.log('  - Dán đường dẫn tới file .json chứa cookies, HOẶC');
  console.log('  - Dán trực tiếp JSON cookies (export từ Cookie-Editor), rồi nhấn Enter 2 lần.');
  console.log('  - Nhấn Enter trống để hủy.\n');

  const firstLine = (await rl.question('> ')).trim();
  if (!firstLine) {
    console.log('Đã hủy.');
    return;
  }

  // Trường hợp dán đường dẫn file .json
  const cleanedPath = firstLine.replace(/^["']|["']$/g, '');
  let rawText = '';
  if (!firstLine.startsWith('[') && !firstLine.startsWith('{') && fs.existsSync(cleanedPath) && fs.statSync(cleanedPath).isFile()) {
    rawText = fs.readFileSync(cleanedPath, 'utf8');
  } else {
    const lines = [firstLine];
    while (true) {
      // Nếu đã parse được JSON hợp lệ thì dừng ngay không cần chờ thêm
      try {
        JSON.parse(lines.join('\n'));
        break;
      } catch {}
      const line = await rl.question('');
      if (line.trim() === '' && lines.length > 0) break;
      lines.push(line);
    }
    rawText = lines.join('\n');
  }

  try {
    const parsed = JSON.parse(rawText);
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed.cookies) ? parsed.cookies : null;
    if (!list || list.length === 0) {
      console.error('JSON hợp lệ nhưng không tìm thấy danh sách cookies.');
      return;
    }
    fs.writeFileSync(COOKIES_PATH, JSON.stringify(list, null, 2) + '\n', 'utf8');
    console.log(`Đã lưu ${list.length} cookies vào ${COOKIES_PATH}`);
  } catch (err) {
    console.error(`Lỗi JSON không hợp lệ: ${err.message}`);
  }
}

async function main() {
  const rl = readline.createInterface({ input, output });
  try {
    while (true) {
      console.log('\n================================================');
      console.log('             VNOI PRINTER - CLI MENU            ');
      console.log('================================================');
      console.log(`  Cookies VNOJ : ${getCookieStatus()}`);
      console.log('------------------------------------------------');
      console.log('  1. In VNOI Wiki (từ links.txt -> tự gộp PDF)');
      console.log('  2. Crawl & in Contest VNOJ (ra 1 file PDF)');
      console.log('  3. Nhập / cập nhật cookies.json (VNOJ)');
      console.log('  0. Thoát');
      console.log('================================================');

      const choice = (await rl.question('Chọn chức năng [0-3]: ')).trim();

      if (choice === '1') {
        console.log('');
        await runWikiPrinter();
      } else if (choice === '2') {
        const contestInput = (await rl.question('\nNhập link contest (hoặc mã contest, VD: ceoacmin_lqdoj_29): ')).trim();
        if (!contestInput) {
          console.log('Đã hủy.');
          continue;
        }
        console.log('');
        try {
          await crawlContest(contestInput, { cookiesPath: COOKIES_PATH, outDir: OUT_DIR });
        } catch (err) {
          console.error(`Lỗi: ${err.message}`);
        }
      } else if (choice === '3') {
        await importCookiesInteractive(rl);
      } else if (choice === '0' || choice.toLowerCase() === 'q') {
        break;
      } else {
        console.log('Lựa chọn không hợp lệ, vui lòng chọn 0-3.');
      }
    }
  } finally {
    rl.close();
  }
}

main();
