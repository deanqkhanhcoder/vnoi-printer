#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { PDFDocument } from 'pdf-lib';

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

export function findBrowserExecutable() {
  for (const p of CHROME_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export function loadPlaywrightCookies(cookiesPath) {
  if (!cookiesPath || !fs.existsSync(cookiesPath)) return [];
  const raw = JSON.parse(fs.readFileSync(cookiesPath, 'utf8'));
  const list = Array.isArray(raw) ? raw : Array.isArray(raw.cookies) ? raw.cookies : [];
  const sameSiteMap = {
    lax: 'Lax',
    strict: 'Strict',
    none: 'None',
    no_restriction: 'None',
    unspecified: 'Lax',
  };

  return list
    .filter((c) => c && c.name && c.value && c.domain)
    .map((c) => ({
      name: String(c.name),
      value: String(c.value),
      domain: String(c.domain),
      path: c.path || '/',
      expires: typeof c.expirationDate === 'number' ? Math.floor(c.expirationDate) : typeof c.expires === 'number' ? Math.floor(c.expires) : -1,
      httpOnly: Boolean(c.httpOnly),
      secure: Boolean(c.secure),
      sameSite: sameSiteMap[String(c.sameSite || 'lax').toLowerCase()] || 'Lax',
    }));
}

export function normalizeContestInput(input) {
  const trimmed = input.trim().replace(/\/+$/, '');
  if (/^https?:\/\//i.test(trimmed)) {
    const u = new URL(trimmed);
    const m = u.pathname.match(/\/contest\/([^/]+)/);
    const slug = m ? m[1] : 'vnoj-contest';
    return {
      url: `${u.origin}/contest/${slug}`,
      slug: slug.replace(/[^a-zA-Z0-9._-]+/g, '-'),
    };
  }
  const slug = trimmed.replace(/^contest\//i, '').replace(/[^a-zA-Z0-9._-]+/g, '-');
  return {
    url: `https://oj.vnoi.info/contest/${slug}`,
    slug,
  };
}

async function detectProblemPdfUrl(page) {
  return page.evaluate(() => {
    const candidates = [
      document.querySelector('object#pdfContainer')?.getAttribute('data'),
      document.querySelector('object[type="application/pdf"]')?.getAttribute('data'),
      document.querySelector('embed[type="application/pdf"]')?.getAttribute('src'),
      document.querySelector('.content-description iframe[src*=".pdf"]')?.getAttribute('src'),
      document.querySelector('.content-description a[href$=".pdf"]')?.getAttribute('href'),
    ].filter(Boolean);

    if (candidates.length === 0) return null;
    try {
      return new URL(candidates[0], location.href).href;
    } catch {
      return candidates[0];
    }
  });
}

async function exportHtmlProblemPdf(page, problemUrl) {
  const rawUrl = `${problemUrl.replace(/\/+$/, '')}/raw`;
  // Chặn hộp thoại window.print() nếu trang /raw tự gọi
  await page.addInitScript(() => {
    window.print = () => {};
  });
  await page.goto(rawUrl, { waitUntil: 'networkidle', timeout: 60000 });

  // Chờ MathJax, font và ảnh tải xong
  await page.evaluate(async () => {
    if (window.MathJax?.startup?.promise) {
      try {
        await window.MathJax.startup.promise;
      } catch {}
    }
    await document.fonts?.ready;
    const imgs = Array.from(document.querySelectorAll('img'));
    await Promise.all(
      imgs.map((img) => {
        if (img.complete) return Promise.resolve();
        return new Promise((resolve) => {
          img.addEventListener('load', resolve, { once: true });
          img.addEventListener('error', resolve, { once: true });
        });
      })
    );
  });

  await page.emulateMedia({ media: 'print' });
  const pdfBuffer = await page.pdf({
    format: 'A4',
    printBackground: true,
    margin: {
      top: '10mm',
      right: '10mm',
      bottom: '10mm',
      left: '10mm',
    },
  });

  return pdfBuffer;
}

async function mergePdfBuffers(buffers, outPath) {
  const merged = await PDFDocument.create();
  for (const buf of buffers) {
    const doc = await PDFDocument.load(buf);
    const pages = await merged.copyPages(doc, doc.getPageIndices());
    for (const p of pages) {
      merged.addPage(p);
    }
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const bytes = await merged.save();
  fs.writeFileSync(outPath, bytes);
  return merged.getPageCount();
}

export async function crawlContest(contestInput, options = {}) {
  const {
    cookiesPath = path.resolve(process.cwd(), 'cookies.json'),
    outDir = path.resolve(process.cwd(), 'pdfs'),
  } = options;

  const { url: contestUrl, slug: contestSlug } = normalizeContestInput(contestInput);
  const executablePath = findBrowserExecutable();
  if (!executablePath) {
    throw new Error('Không tìm thấy Chrome hoặc Edge trên máy. Hãy đặt biến môi trường CHROME_PATH.');
  }

  const cookies = loadPlaywrightCookies(cookiesPath);
  if (cookies.length > 0) {
    console.log(`Đã nạp ${cookies.length} cookie từ ${cookiesPath}`);
  } else {
    console.log('Không dùng cookies (chỉ crawl được contest công khai).');
  }

  const browser = await chromium.launch({
    executablePath,
    headless: true,
  });

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    if (cookies.length > 0) {
      await context.addCookies(cookies);
    }

    const page = await context.newPage();
    console.log(`Đang mở contest: ${contestUrl}`);
    const res = await page.goto(contestUrl, { waitUntil: 'networkidle', timeout: 60000 });
    const status = res?.status() || 0;

    if (page.url().includes('/accounts/login') || status === 403) {
      throw new Error('Không có quyền truy cập contest (cần đăng nhập hoặc cookies đã hết hạn). Hãy cập nhật cookies.json.');
    }
    if (status === 404) {
      throw new Error(`Không tìm thấy contest (404): ${contestUrl}`);
    }

    const contestData = await page.evaluate(() => {
      const title = document.querySelector('h2')?.innerText?.trim() || document.title;
      // Lấy danh sách bài theo đúng thứ tự hiển thị trên trang contest
      const anchors = Array.from(document.querySelectorAll('a[href*="/problem/"]'));
      const seen = new Set();
      const problems = [];
      for (const a of anchors) {
        const href = a.href.replace(/\/+$/, '');
        if (!/\/problem\/[^/]+$/.test(href)) continue;
        if (seen.has(href)) continue;
        seen.add(href);
        problems.push({
          title: (a.innerText || '').trim() || href.split('/').pop(),
          url: href,
        });
      }
      return { title, problems };
    });

    if (contestData.problems.length === 0) {
      throw new Error('Không tìm thấy bài nào trong contest. Kiểm tra lại quyền truy cập / cookies hoặc trạng thái contest.');
    }

    console.log(`Contest: ${contestData.title} (${contestData.problems.length} bài)`);

    const pdfBuffers = [];
    for (let i = 0; i < contestData.problems.length; i++) {
      const prob = contestData.problems[i];
      process.stdout.write(`[${i + 1}/${contestData.problems.length}] ${prob.title} ... `);

      try {
        await page.goto(prob.url, { waitUntil: 'networkidle', timeout: 60000 });
        const pdfUrl = await detectProblemPdfUrl(page);

        let buf;
        let mode;
        if (pdfUrl) {
          const pdfRes = await context.request.get(pdfUrl);
          if (!pdfRes.ok()) {
            throw new Error(`Tải PDF thất bại (HTTP ${pdfRes.status()})`);
          }
          buf = await pdfRes.body();
          if (buf.subarray(0, 4).toString('latin1') !== '%PDF') {
            throw new Error('Dữ liệu tải về không phải file PDF hợp lệ');
          }
          mode = 'PDF gốc';
        } else {
          const rawPage = await context.newPage();
          try {
            buf = await exportHtmlProblemPdf(rawPage, prob.url);
          } finally {
            await rawPage.close();
          }
          mode = 'HTML (Xem dạng in)';
        }

        const doc = await PDFDocument.load(buf);
        pdfBuffers.push(buf);
        console.log(`OK [${mode}, ${doc.getPageCount()} trang]`);
      } catch (err) {
        console.log('LỖI');
        console.error(`  ${err.message}`);
      }
    }

    if (pdfBuffers.length === 0) {
      throw new Error('Không xuất được bài nào để gộp PDF.');
    }

    const outPath = path.join(outDir, `${contestSlug}.pdf`);
    process.stdout.write(`Đang gộp ${pdfBuffers.length} bài thành 1 PDF ... `);
    const totalPages = await mergePdfBuffers(pdfBuffers, outPath);
    console.log(`OK -> ${outPath} (${totalPages} trang)`);

    return { outPath, totalPages, problemCount: pdfBuffers.length };
  } finally {
    await browser.close();
  }
}

// Cho phép chạy trực tiếp: node vnoi-contest.mjs <contest_url> [-c cookies.json] [-o pdfs]
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  let contest = null;
  let cookiesPath = path.resolve(process.cwd(), 'cookies.json');
  let outDir = path.resolve(process.cwd(), 'pdfs');

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '-c' || args[i] === '--cookies') {
      cookiesPath = path.resolve(process.cwd(), args[++i] || 'cookies.json');
    } else if (args[i] === '-o' || args[i] === '--out') {
      outDir = path.resolve(process.cwd(), args[++i] || 'pdfs');
    } else if (!contest) {
      contest = args[i];
    }
  }

  if (!contest) {
    console.log('Cách dùng: node vnoi-contest.mjs <contest_url_hoac_slug> [-c cookies.json] [-o pdfs]');
    process.exit(1);
  }

  crawlContest(contest, { cookiesPath, outDir }).catch((err) => {
    console.error(`Lỗi: ${err.message}`);
    process.exit(1);
  });
}
