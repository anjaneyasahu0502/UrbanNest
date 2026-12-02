const fs = require('fs');
const path = require('path');
const { chromium } = require('./backend/node_modules/playwright');

const sourcePath = path.join(__dirname, 'SWAYAM_Incubation_Entrepreneurship_MCQs.txt');
const htmlPath = path.join(__dirname, 'SWAYAM_Incubation_Entrepreneurship_MCQs.html');
const pdfPath = path.join(__dirname, 'SWAYAM_Incubation_Entrepreneurship_MCQs.pdf');
const source = fs.readFileSync(sourcePath, 'utf8').replace(/^\uFEFF/, '');

function escapeHtml(value) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderLine(line, index) {
  const value = escapeHtml(line.trim());
  if (!value) return '<div class="spacer"></div>';
  if (index === 0) return `<h1>${value.replace(/^# /, '')}</h1>`;
  if (/^## Week 0/.test(line)) return `<h2 class="week first-week">${value.replace(/^## /, '')}</h2>`;
  if (/^## Week /.test(line)) return `<h2 class="week">${value.replace(/^## /, '')}</h2>`;
  if (/^## Coverage check/.test(line)) return `<h2 class="week">${value.replace(/^## /, '')}</h2>`;
  if (/^## /.test(line)) return `<h2>${value.replace(/^## /, '')}</h2>`;
  if (/^### /.test(line)) return `<h3>${value.replace(/^### /, '')}</h3>`;
  if (/^\d+\. /.test(line)) return `<div class="question">${value}</div>`;
  if (/^[A-D]\. /.test(line)) return `<div class="option">${value}</div>`;
  if (/^Correct Answers?:/.test(line)) return `<div class="answer"><strong>${value.slice(0, value.indexOf(':') + 1)}</strong>${value.slice(value.indexOf(':') + 1)}</div>`;
  if (/^Justification:/.test(line)) return `<div class="justification"><strong>Justification:</strong>${value.slice('Justification:'.length)}</div>`;
  if (/^Coverage check:/.test(line)) return `<div class="coverage">${value}</div>`;
  return `<p>${value}</p>`;
}

const body = source.split(/\r?\n/).map(renderLine).join('\n');
const html = `<!doctype html>
<html><head><meta charset="utf-8"><title>SWAYAM: Understanding Incubation and Entrepreneurship</title>
<style>
@page { size: A4; margin: 18mm 16mm 17mm; @bottom-center { content: "SWAYAM | Incubation and Entrepreneurship"; color: #64748b; font: 8pt Arial, sans-serif; } @bottom-right { content: counter(page); color: #64748b; font: 8pt Arial, sans-serif; } }
* { box-sizing: border-box; }
body { color: #172033; font-family: Georgia, 'Times New Roman', serif; font-size: 10.2pt; line-height: 1.42; margin: 0; }
h1 { color: #123b5d; font-family: Arial, sans-serif; font-size: 25pt; line-height: 1.12; margin: 10mm 0 4mm; max-width: 150mm; }
h1 + h2 { margin-top: 0; }
h2 { color: #123b5d; font-family: Arial, sans-serif; font-size: 16pt; line-height: 1.2; margin: 10mm 0 4mm; padding-bottom: 2mm; border-bottom: 2px solid #e1a84b; break-after: avoid; }
h2.week { break-before: page; }
h2.first-week { break-before: auto; }
h3 { color: #486581; font-family: Arial, sans-serif; font-size: 12pt; margin: 7mm 0 2mm; }
p { margin: 2.5mm 0; }
.spacer { height: 2.4mm; }
.question { font-weight: 700; margin-top: 5mm; break-after: avoid; }
.option { margin: 0.8mm 0 0 5mm; }
.answer { background: #eef7f4; border-left: 3px solid #2a8c75; margin: 2.2mm 0 1.2mm; padding: 1.8mm 3mm; break-inside: avoid; }
.answer strong { color: #176b58; }
.justification { color: #4b5563; font-size: 9.4pt; margin: 0 0 3.5mm 3mm; break-inside: avoid; }
.justification strong { color: #374151; }
.coverage { background: #fff6df; border: 1px solid #e1a84b; font-family: Arial, sans-serif; font-weight: 700; margin-top: 6mm; padding: 3mm; }
</style></head><body>${body}</body></html>`;

fs.writeFileSync(htmlPath, html, 'utf8');
(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 1800 } });
  await page.setContent(html, { waitUntil: 'load' });
  await page.pdf({ path: pdfPath, format: 'A4', printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: '<span></span>', margin: { top: '18mm', right: '16mm', bottom: '17mm', left: '16mm' } });
  await browser.close();
  console.log(`Created ${pdfPath}`);
  console.log(`Source characters: ${source.length}`);
  console.log(`Rendered HTML characters: ${html.length}`);
})();
