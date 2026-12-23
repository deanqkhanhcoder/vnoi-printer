#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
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

function findBrowserExecutable() {
  for (const p of CHROME_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function printUsage() {
  console.log(`
VNOI Wiki -> PDF (tối ưu tiết kiệm giấy)

Cách dùng:
  node vnoi-print.mjs <url | file.txt> [url2 ...] [-o <thư_mục_xuất>] [-m [file_gộp.pdf]]

Ví dụ:
  node vnoi-print.mjs https://wiki.vnoi.info/vi/algo/math/modular-inverse
  node vnoi-print.mjs links.txt -m merged.pdf -o ./pdfs
`.trim());
}

function parseArgs(argv) {
  const inputs = [];
  let outDir = path.resolve(process.cwd(), 'pdfs');
  let mergeTarget = null;
  let mergeAuto = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      printUsage();
      process.exit(0);
    } else if (arg === '-o' || arg === '--out') {
      const next = argv[++i];
      if (!next) {
        console.error('Thiếu đường dẫn sau cờ -o / --out');
        process.exit(1);
      }
      outDir = path.resolve(process.cwd(), next);
    } else if (arg === '-m' || arg === '--merge') {
      const next = argv[i + 1];
      if (next && !next.startsWith('-') && !/^https?:\/\//i.test(next) && /\.pdf$/i.test(next)) {
        mergeTarget = next;
        i++;
      } else {
        mergeAuto = true;
      }
    } else {
      inputs.push(arg);
    }
  }

  let hasFileInput = false;
  const urls = [];
  for (const item of inputs) {
    if (/^https?:\/\//i.test(item)) {
      urls.push(item.trim());
    } else if (fs.existsSync(item) && fs.statSync(item).isFile()) {
      hasFileInput = true;
      const lines = fs.readFileSync(item, 'utf8').split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith('#')) {
          urls.push(trimmed);
        }
      }
    } else {
      console.error(`Không nhận diện được URL hoặc file: ${item}`);
      process.exit(1);
    }
  }

  let mergePath = null;
  if (mergeTarget) {
    mergePath =
      path.isAbsolute(mergeTarget) || mergeTarget.includes('/') || mergeTarget.includes('\\')
        ? path.resolve(process.cwd(), mergeTarget)
        : path.join(outDir, mergeTarget);
  }

  return { urls, outDir, mergePath, mergeAuto, hasFileInput };
}

function buildAutoMergeName(slugs) {
  const MAX_LEN = 180;
  let joined = slugs.join('+');
  if (joined.length > MAX_LEN) {
    joined = `${joined.slice(0, MAX_LEN - 12)}...+${slugs.length}-bai`;
  }
  return `${joined}.pdf`;
}

function slugFromUrl(urlStr) {
  const u = new URL(urlStr);
  const segments = u.pathname.split('/').filter(Boolean);
  const last = segments[segments.length - 1] || 'vnoi-page';
  return last.replace(/[^a-zA-Z0-9._-]+/g, '-');
}

const PRINT_CSS = `
  @page {
    size: A4 portrait;
    margin: 7mm 8mm;
  }

  /* Ẩn toàn bộ chrome / thanh điều hướng / sidebar / bình luận */
  header,
  footer,
  aside,
  .v-app-bar,
  .v-navigation-drawer,
  .vn-rail,
  .vn-sidebar,
  .vn-toc,
  .vn-topbar,
  .vn-crumbs,
  .vn-meta,
  .vn-byline,
  .vn-endtools,
  .vn-nextprev,
  .vn-comments,
  #discussion,
  .toc-anchor,
  .code-toolbar > .toolbar,
  .v-overlay,
  .v-snack {
    display: none !important;
  }

  /* Bung toàn bộ chiều rộng A4, xóa padding/margin thừa của layout web */
  html, body, #root, #app, .v-application, .v-application--wrap,
  main, .v-main, .v-main__wrap, .vn-doc, article.vn-article,
  article.vn-article .contents, article.vn-article .contents > div {
    background: #ffffff !important;
    margin: 0 !important;
    padding: 0 !important;
    width: 100% !important;
    max-width: 100% !important;
    min-height: 0 !important;
    display: block !important;
    box-shadow: none !important;
  }

  /* Font Times New Roman cỡ 12pt chuẩn Word; giữ nguyên font riêng cho KaTeX và code */
  body, article.vn-article, article.vn-article .contents {
    font-family: "Times New Roman", Times, serif !important;
    font-size: 12pt !important;
    line-height: 1.3 !important;
    color: #111827 !important;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }

  article.vn-article h1.vn-title {
    font-family: "Times New Roman", Times, serif !important;
    font-size: 18pt !important;
    line-height: 1.2 !important;
    margin: 0 0 6px 0 !important;
    padding: 0 0 3px 0 !important;
    border-bottom: 1.5px solid #d1d5db !important;
  }

  article.vn-article .contents h1.is-title-repeat {
    display: none !important;
  }

  article.vn-article .contents h2 {
    font-family: "Times New Roman", Times, serif !important;
    font-size: 14pt !important;
    line-height: 1.22 !important;
    margin: 9px 0 3px 0 !important;
    padding: 2px 0 2px 0 !important;
    border-top: none !important;
    border-bottom: 1px solid #e5e7eb !important;
    break-after: avoid !important;
    page-break-after: avoid !important;
  }

  article.vn-article .contents h3 {
    font-family: "Times New Roman", Times, serif !important;
    font-size: 12.5pt !important;
    line-height: 1.22 !important;
    margin: 7px 0 2px 0 !important;
    padding: 0 !important;
    break-after: avoid !important;
    page-break-after: avoid !important;
  }

  article.vn-article .contents h4,
  article.vn-article .contents h5 {
    font-family: "Times New Roman", Times, serif !important;
    font-size: 12pt !important;
    margin: 5px 0 2px 0 !important;
    padding: 0 !important;
    break-after: avoid !important;
    page-break-after: avoid !important;
  }

  /* Xóa padding-top: 16px mặc định của VNOI trên mọi thẻ p */
  article.vn-article .contents p {
    margin: 0 0 4px 0 !important;
    padding: 0 !important;
    line-height: 1.3 !important;
  }

  article.vn-article .contents p:has(.katex-display) {
    margin: 2px 0 !important;
    padding: 0 !important;
  }

  article.vn-article .contents ul,
  article.vn-article .contents ol {
    margin: 2px 0 4px 0 !important;
    padding: 0 0 0 20px !important;
  }

  article.vn-article .contents li {
    margin: 1px 0 !important;
    padding: 0 !important;
    line-height: 1.28 !important;
  }

  article.vn-article .contents li > p {
    margin: 0 0 2px 0 !important;
    padding: 0 !important;
  }

  article.vn-article .contents hr {
    margin: 5px 0 !important;
  }

  /* Công thức toán KaTeX gọn, không đụng vào SVG nội bộ của KaTeX */
  article.vn-article .contents .katex-display {
    margin: 3px 0 !important;
    padding: 0 !important;
    overflow: visible !important;
    break-inside: avoid !important;
  }

  /* Code block rõ nét, giữ màu highlight, tự xuống dòng không bị cắt */
  article.vn-article .contents .code-toolbar,
  article.vn-article .contents pre {
    margin: 3px 0 5px 0 !important;
  }

  article.vn-article .contents pre {
    padding: 5px 8px !important;
    border-radius: 4px !important;
    font-size: 10pt !important;
    line-height: 1.26 !important;
    white-space: pre-wrap !important;
    word-break: break-word !important;
    overflow: visible !important;
  }

  article.vn-article .contents pre code {
    font-size: 10pt !important;
    white-space: pre-wrap !important;
    word-break: break-word !important;
  }

  article.vn-article .contents :not(pre) > code {
    font-size: 10.5pt !important;
    padding: 0 3px !important;
  }

  /* Blockquote / callout */
  article.vn-article .contents blockquote {
    margin: 3px 0 5px 0 !important;
    padding: 3px 9px !important;
  }

  /* Bảng */
  article.vn-article .contents table {
    margin: 4px 0 !important;
    font-size: 11pt !important;
    border-collapse: collapse !important;
  }

  article.vn-article .contents th,
  article.vn-article .contents td {
    padding: 3px 6px !important;
  }

  /* Ảnh vừa trang, không bị cắt đôi (không áp dụng lên SVG của KaTeX) */
  article.vn-article .contents img {
    max-width: 100% !important;
    height: auto !important;
    break-inside: avoid !important;
  }

  /* Mọi spoiler / details / expansion panel luôn mở đầy đủ, không bị cắt chiều cao */
  article.vn-article .contents details {
    display: block !important;
    margin: 4px 0 5px 0 !important;
    padding: 4px 9px !important;
    border-left: 2.5px solid #9ca3af !important;
    background: #f9fafb !important;
    border-radius: 3px !important;
    max-height: none !important;
    overflow: visible !important;
    break-inside: auto !important;
  }

  article.vn-article .contents details > summary {
    font-weight: 600 !important;
    margin: 0 0 3px 0 !important;
    padding: 0 !important;
    list-style: none !important;
    cursor: default !important;
  }

  article.vn-article .contents details > summary::-webkit-details-marker {
    display: none !important;
  }

  article.vn-article .contents .v-expansion-panel-content,
  article.vn-article .contents .spoiler-content,
  article.vn-article .contents .spoiler-body,
  article.vn-article .contents .collapsible-content,
  article.vn-article .contents .collapse,
  article.vn-article .contents [data-spoiler-content] {
    display: block !important;
    visibility: visible !important;
    height: auto !important;
    max-height: none !important;
    opacity: 1 !important;
    overflow: visible !important;
  }

  /* Nếu spoiler kiểu ẩn màu chữ (bôi đen mới thấy) thì hiện rõ chữ */
  article.vn-article .contents .spoiler,
  article.vn-article .contents [data-spoiler] {
    color: inherit !important;
    background: #f3f4f6 !important;
    filter: none !important;
    opacity: 1 !important;
  }
`;

async function expandAllSpoilers(page) {
  // Lặp nhiều vòng để mở cả spoiler lồng nhau (details trong details, accordion, nút aria-expanded...)
  for (let pass = 0; pass < 4; pass++) {
    const changed = await page.evaluate(() => {
      let count = 0;
      const root = document.querySelector('article.vn-article .contents') || document.querySelector('.contents') || document.body;

      // 1. Mọi thẻ <details>
      document.querySelectorAll('details').forEach((details) => {
        if (!details.open) {
          details.open = true;
          details.setAttribute('open', '');
          count++;
        }
      });

      // 2. Các nút / header đang đóng theo chuẩn aria-expanded="false" bên trong nội dung bài viết
      root.querySelectorAll('[aria-expanded="false"]').forEach((el) => {
        try {
          el.click();
          el.setAttribute('aria-expanded', 'true');
          count++;
        } catch {}
      });

      // 3. Vuetify expansion panels hoặc khối spoiler/collapsible bị ẩn bằng inline style / class
      root.querySelectorAll('.v-expansion-panel-content, .spoiler-content, .spoiler-body, .collapsible-content, .collapse').forEach((el) => {
        if (getComputedStyle(el).display === 'none' || el.hasAttribute('hidden')) {
          el.removeAttribute('hidden');
          el.style.display = 'block';
          el.style.visibility = 'visible';
          el.style.height = 'auto';
          el.style.maxHeight = 'none';
          el.style.opacity = '1';
          count++;
        }
      });

      return count;
    });

    if (changed === 0) break;
    await page.waitForTimeout(150);
  }
}

async function cleanPageDom(page) {
  await page.evaluate(() => {
    // 1. Xóa các thành phần thừa đã xác định
    const removeSelectors = [
      'nav.vn-crumbs',
      'div.vn-meta',
      'div.vn-byline',
      'div.vn-endtools',
      'nav.vn-nextprev',
      'section.vn-comments',
      '#discussion',
      '.code-toolbar > .toolbar',
      'a.toc-anchor',
    ];
    for (const sel of removeSelectors) {
      document.querySelectorAll(sel).forEach((el) => el.remove());
    }

    const contents = document.querySelector('article.vn-article .contents') || document.querySelector('.contents');
    if (contents) {
      // 2. Fallback: nếu bài cũ không bọc .vn-byline mà để <ul> Tác giả / Reviewer ngay đầu bài
      const firstContainer = contents.firstElementChild?.tagName === 'DIV' ? contents.firstElementChild : contents;
      const topChildren = Array.from(firstContainer.children).slice(0, 4);
      for (const el of topChildren) {
        if (el.tagName === 'UL' || el.tagName === 'BLOCKQUOTE' || el.tagName === 'P') {
          const txt = (el.innerText || '').trim();
          if (/^(Tác giả|Người viết|Biên soạn|Dịch giả|Reviewer)\s*:/i.test(txt)) {
            el.remove();
          }
        }
      }

      // 3. Xóa mục "Luyện tập" và "Tài liệu tham khảo" (giữ lại "Bài tập áp dụng")
      const headings = Array.from(contents.querySelectorAll('h1, h2, h3, h4'));
      for (const h of headings) {
        const text = (h.innerText || '').replace(/¶/g, '').trim();
        if (/^(luyện tập|tài liệu tham khảo|nguồn tham khảo|tham khảo|references)$/i.test(text)) {
          const level = Number(h.tagName.slice(1));
          let curr = h.nextElementSibling;
          h.remove();
          while (curr) {
            const next = curr.nextElementSibling;
            if (/^H[1-6]$/.test(curr.tagName) && Number(curr.tagName.slice(1)) <= level) {
              break;
            }
            curr.remove();
            curr = next;
          }
        }
      }
    }
  });

  await expandAllSpoilers(page);
}

async function printUrl(page, url, outPath) {
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForSelector('article.vn-article .contents, .contents', { timeout: 20000 });
  // Chờ font & ảnh tải xong
  await page.evaluate(async () => {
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

  await cleanPageDom(page);
  await page.addStyleTag({ content: PRINT_CSS });
  await page.emulateMedia({ media: 'print' });

  await page.pdf({
    path: outPath,
    format: 'A4',
    printBackground: true,
    preferCSSPageSize: true,
    margin: {
      top: '7mm',
      right: '8mm',
      bottom: '7mm',
      left: '8mm',
    },
  });
}

async function mergePdfs(pdfPaths, outPath) {
  const merged = await PDFDocument.create();
  for (const p of pdfPaths) {
    const bytes = fs.readFileSync(p);
    const doc = await PDFDocument.load(bytes);
    const pages = await merged.copyPages(doc, doc.getPageIndices());
    for (const page of pages) {
      merged.addPage(page);
    }
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const mergedBytes = await merged.save();
  fs.writeFileSync(outPath, mergedBytes);
  return merged.getPageCount();
}

async function main() {
  const { urls, outDir, mergePath, mergeAuto, hasFileInput } = parseArgs(process.argv.slice(2));
  if (urls.length === 0) {
    if (hasFileInput) {
      console.error('File chưa có link nào. Hãy dán link VNOI Wiki vào file (mỗi dòng 1 link) rồi chạy lại.');
    } else {
      printUsage();
    }
    process.exit(1);
  }

  const executablePath = findBrowserExecutable();
  if (!executablePath) {
    console.error('Không tìm thấy Chrome hoặc Edge trên máy. Hãy đặt biến môi trường CHROME_PATH.');
    process.exit(1);
  }

  fs.mkdirSync(outDir, { recursive: true });

  const browser = await chromium.launch({
    executablePath,
    headless: true,
  });

  const printedPaths = [];
  const printedSlugs = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    const usedNames = new Set();

    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      const rawSlug = slugFromUrl(url);
      let base = rawSlug;
      if (usedNames.has(base)) {
        base = `${base}-${i + 1}`;
      }
      usedNames.add(base);

      const outPath = path.join(outDir, `${base}.pdf`);
      process.stdout.write(`[${i + 1}/${urls.length}] Đang in ${url} ... `);
      try {
        await printUrl(page, url, outPath);
        printedPaths.push(outPath);
        printedSlugs.push(rawSlug);
        console.log(`OK -> ${outPath}`);
      } catch (err) {
        console.log('LỖI');
        console.error(`  ${err.message}`);
      }
    }
  } finally {
    await browser.close();
  }

  const finalMergePath = mergePath || (mergeAuto ? path.join(outDir, buildAutoMergeName(printedSlugs)) : null);
  if (finalMergePath && printedPaths.length > 0) {
    process.stdout.write(`Đang gộp ${printedPaths.length} file PDF theo đúng thứ tự ... `);
    const totalPages = await mergePdfs(printedPaths, finalMergePath);
    console.log(`OK -> ${finalMergePath} (${totalPages} trang)`);
  }
}

main();
