import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourcePath = path.join(root, "data", "api-site.redacted.source.json");
const outputPath = path.join(root, "data", "site.test.json");
const testFilesDir = path.join(root, "public", "test-files");

const site = JSON.parse(fs.readFileSync(sourcePath, "utf8"));

site.settings.teachTableUrl = "/test-files/timetable-teach.pdf";
site.settings.studyTableUrl = "/test-files/timetable-study.pdf";

for (const announcement of site.announcements) {
  if (announcement.attachmentUrl) {
    announcement.attachmentUrl = "/test-files/announcement-sample.svg";
    announcement.attachmentName = "ไฟล์แนบตัวอย่างสำหรับทดสอบ.svg";
  }
}

for (const document of site.documents) {
  document.driveUrl = `/test-files/document-${document.id}.pdf`;
}

const serialized = JSON.stringify(site, null, 2) + "\n";
if (/drive\.google\.com|\[REDACTED|https?:\/\//i.test(serialized)) {
  throw new Error("Test fixture still contains a remote or redacted URL.");
}

fs.mkdirSync(testFilesDir, { recursive: true });
fs.writeFileSync(outputPath, serialized, "utf8");

function makePdf(title, subtitle) {
  const esc = (text) => text.replace(/[^\x20-\x7e]/g, "?").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const stream = [
    "q",
    "0.106 0.420 0.227 rg",
    "0 748 595 94 re f",
    "0.776 0.157 0.157 rg",
    "0 738 595 10 re f",
    "Q",
    "BT",
    "/F1 22 Tf",
    "0.95 0.95 0.95 rg",
    "50 792 Td",
    `(${esc(title)}) Tj`,
    "ET",
    "BT",
    "/F2 18 Tf",
    "0.11 0.14 0.11 rg",
    "56 660 Td",
    "(BENCHAMA ACADEMIC REBUILD) Tj",
    "/F1 13 Tf",
    "0 -34 Td",
    `(${esc(subtitle)}) Tj`,
    "0 -28 Td",
    "(This file is a local UI test fixture. It is not an official school document.) Tj",
    "0 -28 Td",
    "(No personal data is stored in this PDF.) Tj",
    "ET",
    "0.106 0.420 0.227 RG",
    "1 w",
    "56 540 483 56 re S",
    "BT",
    "/F1 11 Tf",
    "0.106 0.420 0.227 rg",
    "70 562 Td",
    "(LOCAL TEST FILE ONLY - SAFE TO REPLACE WITH AUTHORISED DRIVE CONTENT LATER) Tj",
    "ET",
  ].join("\n");

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

for (const document of site.documents) {
  const pdf = makePdf(
    `TEST DOCUMENT #${document.id}`,
    `Form placeholder for "${document.unit}" / "${document.format}"`,
  );
  fs.writeFileSync(path.join(testFilesDir, `document-${document.id}.pdf`), pdf);
}

fs.writeFileSync(
  path.join(testFilesDir, "timetable-teach.pdf"),
  makePdf("TEST TIMETABLE - TEACHING", "Local placeholder for settings.teachTableUrl"),
);
fs.writeFileSync(
  path.join(testFilesDir, "timetable-study.pdf"),
  makePdf("TEST TIMETABLE - STUDY", "Local placeholder for settings.studyTableUrl"),
);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="608" viewBox="0 0 1200 760" role="img" aria-labelledby="title desc">
  <title id="title">ไฟล์แนบตัวอย่างสำหรับทดสอบ</title>
  <desc id="desc">ภาพประกอบจำลองสำหรับทดสอบหน้าต่างตัวอย่างไฟล์แนบในเครื่อง ไม่ใช่เอกสารจริงของโรงเรียน</desc>
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#dcefe3"/>
      <stop offset="1" stop-color="#fbf8f3"/>
    </linearGradient>
    <linearGradient id="wall" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f7e8c9"/>
      <stop offset="1" stop-color="#e8b98a"/>
    </linearGradient>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="12" stdDeviation="18" flood-color="#16241b" flood-opacity=".22"/>
    </filter>
  </defs>
  <rect width="1200" height="760" fill="url(#sky)"/>
  <circle cx="1020" cy="118" r="72" fill="#f6d47a" opacity=".8"/>
  <path d="M0 620 C250 570 420 640 650 602 C880 565 1020 590 1200 552 V760 H0Z" fill="#7db58c"/>
  <g filter="url(#shadow)">
    <rect x="118" y="176" width="964" height="464" rx="28" fill="#ffffff"/>
    <rect x="118" y="176" width="964" height="132" rx="28" fill="#1b6b3a"/>
    <rect x="118" y="270" width="964" height="38" fill="#1b6b3a"/>
    <rect x="118" y="308" width="964" height="12" fill="#c62828"/>
    <circle cx="190" cy="240" r="36" fill="#fbf8f3" stroke="#f6d47a" stroke-width="6"/>
    <path d="M172 250 Q190 210 208 250 M180 242 H200" fill="none" stroke="#1b6b3a" stroke-width="6" stroke-linecap="round"/>
    <text x="250" y="236" font-family="Tahoma, sans-serif" font-size="34" font-weight="700" fill="#ffffff">กลุ่มบริหารวิชาการ</text>
    <text x="250" y="278" font-family="Tahoma, sans-serif" font-size="23" fill="#e7f3ea">ไฟล์แนบตัวอย่างสำหรับทดสอบ</text>
  </g>
  <g font-family="Tahoma, sans-serif" text-anchor="middle">
    <text x="600" y="430" font-size="47" font-weight="700" fill="#1d1a16">ภาพทดสอบไฟล์แนบ</text>
    <text x="600" y="488" font-size="26" fill="#5b544a">ใช้ตรวจหน้าต่างแสดงตัวอย่างในเครื่องเท่านั้น</text>
    <rect x="210" y="540" width="780" height="66" rx="33" fill="#faefd3" stroke="#875c08" stroke-width="2"/>
    <text x="600" y="582" font-size="22" font-weight="700" fill="#875c08">LOCAL TEST FIXTURE • NOT AN OFFICIAL DOCUMENT</text>
  </g>
</svg>
`;
fs.writeFileSync(path.join(testFilesDir, "announcement-sample.svg"), svg, "utf8");

console.log(JSON.stringify({
  output: path.relative(root, outputPath),
  testFiles: fs.readdirSync(testFilesDir).sort(),
  counts: {
    announcements: site.announcements.length,
    calendar: site.calendar.length,
    evalCalendar: site.evalCalendar.length,
    documents: site.documents.length,
    guides: site.guides.length,
    rules: site.rules.length,
  },
}, null, 2));
