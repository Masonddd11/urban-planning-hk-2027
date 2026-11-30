import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";

const [input, output] = process.argv.slice(2);

if (!input || !output) {
  throw new Error("usage: node scripts/extract-notes.mjs <input.pdf> <output.txt>");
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

let text = "";

for (let pageNo = 1; pageNo <= doc.numPages; pageNo++) {
  const page = await doc.getPage(pageNo);
  const content = await page.getTextContent();
  text += `\n\n===== PAGE ${pageNo} =====\n`;
  text += content.items.map((item) => item.str).join(" ");
}

fs.writeFileSync(output, text);
console.log(`${doc.numPages} pages, ${text.length} chars -> ${output}`);
