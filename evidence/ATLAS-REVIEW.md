# แผ่นตรวจหลักฐานสำหรับ Atlas

- โปรเจกต์: `D:\TEST-GAME\ทีม REA\benchama-academic-rebuild`
- หลักฐานเดิม (ไม่แก้): `D:\TEST-GAME\ทีม REA\evidence\benchama-audit-2026-12-29`
- ผลรันล่าสุด: **38 ผ่าน / 0 ล้มเหลว** (`evidence/test-results.json`)
- Runtime: Node v24.14.0, Wrangler 4.177.0, Chrome 159 headless ผ่าน playwright-core 1.66.1, วันที่ 2026-12-29
- รันซ้ำ: `npm ci` แล้ว `npm test` (พอร์ต 8788 ต้องว่าง)

## ตรวจตามข้อกำหนด

| ข้อกำหนด | หลักฐาน | ผลที่ตรวจได้ |
| --- | --- | --- |
| ใช้ไฟล์กู้คืนเดิม ไม่ดึงเว็บจริงซ้ำ | test “recovered frontend is unchanged…”, “no page errors…” | `index.html`, `admin.html`, `logo.png`, `school.jpg` SHA-256 ตรงหลักฐานเดิม; `academic-demo.html` ต่างเฉพาะ branch `/test-files/` 2 บรรทัด; ไม่มีการเรียกเว็บจริง/Drive (และถูก block ในเบราว์เซอร์ทดสอบ) |
| หน้าแรก หน้าวิชาการ หน้าผู้ดูแล | test ต่อ viewport, `evidence/screenshots/` | `/`, `/academic-demo`, `/admin` คืน 200; clean URL redirect 308 เหมือนเดิม |
| ค้นหา/กรองเอกสาร | test “document filter and search work” | PDF 3/4, ค้นหา “ปพ.5” 1/4, ล้าง 4/4; ข้อความนับตรง |
| ปฏิทิน | test “calendar expands…” | เริ่ม “แสดง 1 จาก 2 เดือน”, ขยาย “แสดงครบ 14 รายการ (2 เดือน)”, ยุบกลับได้ |
| ตัวอย่างไฟล์แนบ | test “local attachment preview…”, “timetable button…” | `<dialog>` เดิมเปิด iframe `/test-files/announcement-sample.svg` และโหลด SVG ได้; ตารางสอนเปิด `/test-files/timetable-teach.pdf`; เอกสาร 4 ลิงก์คืน PDF 200 |
| โหมดสว่าง/มืด มือถือ/เดสก์ท็อป | test ต่อ viewport, ภาพ `academic-*-{light,dark}-{1440,390}.png` | เดสก์ท็อป 1440×900 และมือถือ 390×844 ผ่านทั้งสว่าง/มืด, ธีมคงหลัง reload, ไม่มี horizontal overflow |
| `/admin` อยู่หลังตรวจสิทธิ์ ไม่มีทางเขียนปลอม | test whoami 401, fake cookie, admin write endpoints | `GET /api/admin/whoami` = 401, ไม่ตั้ง cookie, ฟอร์มล็อกอินแสดงและแผงหลังบ้านซ่อน; `/api/login`, `/api/admin/upload-ticket`, `/api/admin/announcements`, `/api/admin/settings` ไม่มี (404/405) |
| `/api/site` จากข้อมูลทดสอบปิดข้อมูล | test `/api/site`, “all test attachment URLs…”, “test fixture source…” | 200 JSON, content-type/cache-control ตรง, payload เท่ากับ `data/site.test.json`, จำนวน 3/14/0/4/3/3, ไม่มี `drive.google.com`, `[REDACTED` หรือ `http(s)://`; HEAD 200; POST 405 |
| Cloudflare Pages Functions/Wrangler ในเครื่อง | log ใน test-results, ไฟล์ `functions/api/*.js` | รันผ่าน `wrangler pages dev public --ip 127.0.0.1 --port 8788` จริง; ไม่มี deploy/login |

## ตรวจภาพเทียบหน้าตา

1. เปิด `evidence/visual-comparison/portal-before-after.png` — ซ้ายคือ `../evidence/benchama-audit-2026-12-29/screenshots/portal.png` และขวาคือ `evidence/screenshots/academic-desktop-dark-1920.png` ใน viewport 1920×947 โหมดมืด
2. `comparison.json`: ภาพเต็มต่างกัน 74,993 / 1,818,240 พิกเซล = **4.1245%** (pixelmatch threshold 0.15, ไม่นับ AA)
3. ภาพอ้างอิงมี scrollbar คลาสสิก 15 px ฝังอยู่ ส่วน Chrome headless ใช้ overlay scrollbar จึงเหลื่อมตำแหน่งทั้งภาพ
4. `comparison-aligned.json`: ตัดภาพอ้างอิงเหลือ 1905×947 (ไม่รวม scrollbar) และถ่ายใหม่ที่ viewport 1905×947 ได้ 62,593 / 1,804,035 พิกเซล = **3.4696%**
5. `portal-diff.png` และ `portal-diff-aligned.png` แสดงพิกเซลต่างเป็นสีแดง ซึ่งกระจุกที่ขอบตัวอักษร/เส้นขอบ ไม่พบโครงสร้าง ส่วนประกอบ หรือข้อมูลหาย
6. ข้อจำกัด: ยังไม่ได้พิสูจน์สาเหตุ residual ถึงระดับ subpixel/rasterization และไม่ได้อ้างว่าตรงกัน 100% เชิงพิกเซล

## สิ่งที่ยังไม่ตรวจและต้องใช้บัญชี/การอนุญาต

- D1: ยังไม่มีฐานข้อมูล/binding/migration จริง — `docs/D1-PLAN.md` และ `docs/d1-sketch/0001_init.sql` เป็นร่างที่ยังไม่ได้รัน
- Cloudflare account, deploy, preview URL, Git repo/push, GitHub App
- OpenCode MCP / Cloudflare MCP, OAuth หรือ token ใด ๆ
- Google Drive upload, Apps Script project/web app, การตั้งสิทธิ์ไฟล์
- ล็อกอินผู้ดูแลจริงและเส้นทางเขียนข้อมูลทั้งหมด

## ไฟล์ที่ควรเปิดคู่กัน

- `README.md` — วิธีรัน ขอบเขต และดัชนีหลักฐาน
- `docs/CONNECT-NEXT.md` — โน้ตเชื่อมต่อพร้อมเอกสารอ้างอิงทั้ง 5 แหล่ง
- `docs/D1-PLAN.md` — แผนและขั้นตอนเปลี่ยนเป็น D1 แยกจากสิ่งที่ตรวจแล้ว
- `tests/run-all.mjs` — ชุดทดสอบจริงทั้งหมด
