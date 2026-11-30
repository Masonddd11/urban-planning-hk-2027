import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";

const [input, startArg, endArg] = process.argv.slice(2);

if (!input) {
  throw new Error(
    "usage: node scripts/extract-pdf-columns.mjs <input.pdf> [startPage] [endPage]",
  );
}

const data = new Uint8Array(fs.readFileSync(input));
const doc = await pdfjs.getDocument({
  data,
  useWorkerFetch: false,
  isEvalSupported: false,
  standardFontDataUrl: pathToFileURL(
    path.join(process.cwd(), "node_modules/pdfjs-dist/standard_fonts/"),
  ).href,
}).promise;

const start = Number(startArg ?? 1);
const end = Number(endArg ?? doc.numPages);

for (let pageNo = start; pageNo <= Math.min(end, doc.numPages); pageNo++) {
  const page = await doc.getPage(pageNo);
  const content = await page.getTextContent();
  const lines = new Map();

  for (const item of content.items) {
    if (!item.str.trim()) continue;

    const x = item.transform[4];
    const y = item.transform[5];
    const key = Math.round(y / 4) * 4;
    const existing = lines.get(key) ?? [];
    existing.push({ x, text: item.str });
    lines.set(key, existing);
  }

  console.log(`\n===== PAGE ${pageNo} =====`);

  for (const y of [...lines.keys()].sort((a, b) => b - a)) {
    const items = lines.get(y).sort((a, b) => a.x - b.x);
    const left = [];
    const right = [];

    for (const item of items) {
      (item.x < 280 ? left : right).push(item.text);
    }

    if (left.length) console.log(`L: ${left.join(" ")}`);
    if (right.length) console.log(`R: ${right.join(" ")}`);
  }
}
