# benchama-academic-rebuild

รุ่นทดลองในเครื่องของเว็บกลุ่มบริหารวิชาการ โรงเรียนเบ็ญจะมะมหาราช สร้างจากสำเนาหลักฐานเดิมใน `..\evidence\benchama-audit-2026-12-29` โดยไม่ดึงข้อมูลจากเว็บจริงซ้ำ

- **พาธโปรเจกต์:** `D:\TEST-GAME\ทีม REA\benchama-academic-rebuild`
- **สถานะ:** local prototype เท่านั้น — ยังไม่ push, deploy, ผูกบัญชี หรือล็อกอินที่ใด
- **ผลทดสอบล่าสุด:** 38 ผ่าน / 0 ล้มเหลว (`evidence/test-results.json`, รันเมื่อ 2026-12-29)
- **รันด้วย:** Node v24.14.0, Wrangler 4.177.0, ระบบ Chrome 159 ผ่าน `playwright-core` 1.66.1 (headless)

## สิ่งที่ทำได้ในรุ่นนี้

| เส้นทาง | พฤติกรรม |
| --- | --- |
| `/` | หน้าแรกจาก `index.html` เดิม สลับโหมดสว่าง/มืดและจำค่าใน `localStorage` |
| `/academic-demo` | หน้าวิชาการเดิม แสดง DEMO, ประกาศ 3, ปฏิทิน 14, เอกสาร 4, คู่มือ 3, ระเบียบ 3; ค้นหา/กรองเอกสาร, ขยายปฏิทิน, เปิดตัวอย่างไฟล์แนบ |
| `/admin` | หน้าล็อกอินเดิม เรียก `GET /api/admin/whoami` ได้ `401` แล้วจึงแสดงฟอร์มรหัสผ่าน; ไม่มีแผงหลังบ้านหรือเส้นทางเขียนข้อมูล |
| `GET`/`HEAD /api/site` | คืนข้อมูลทดสอบจาก `data/site.test.json` ตามโครงสร้างที่หน้าเว็บรอ |
| `POST /api/site` | `405 Method Not Allowed`, `Allow: GET, HEAD` |
| `GET /api/admin/whoami` | `401` พร้อม `{"error":"ต้องเข้าสู่ระบบผู้ดูแลก่อน"}` และ `Cache-Control: no-store`; cookie ปลอมไม่ทำให้ผ่าน |

ไฟล์แนบและลิงก์ทั้งหมดในข้อมูลทดสอบถูกแทนด้วยไฟล์ใน `public/test-files/` (PDF ว่างสำหรับทดสอบและ SVG ตัวอย่าง) ไม่มี URL ของ Drive หรือเว็บจริงใน payload ที่เสิร์ฟ

## วิธีรันซ้ำ

เปิด PowerShell ที่โฟลเดอร์โปรเจกต์:

```powershell
Set-Location 'D:\TEST-GAME\ทีม REA\benchama-academic-rebuild'
npm ci
npm run dev
```

เปิด `http://127.0.0.1:8788` (Wrangler Pages local เสิร์ฟทั้ง static assets และ Functions จากโฟลเดอร์ `functions/`)

รันชุดทดสอบเต็ม (เริ่ม Wrangler local เองที่พอร์ต 8788 แล้วปิดเมื่อจบ; ต้องไม่มีโปรเซสอื่นใช้พอร์ตนี้):

```powershell
npm test
```

สร้างข้อมูลทดสอบและไฟล์แนบตัวอย่างใหม่จาก snapshot ที่ปิดข้อมูลแล้ว (ไม่เรียกเครือข่าย):

```powershell
npm run fixture:build
```

สร้างภาพเทียบแบบจัดแนวเพิ่มเติม (ทางเลือก ใช้เมื่อพอร์ต 8788 ว่าง):

```powershell
npm run compare:aligned
```

> `npm test` เขียนทับภาพหน้าจอและ `evidence/test-results.json` ใหม่ตามวันที่รัน

## โครงสร้างไฟล์

```text
benchama-academic-rebuild/
├─ public/                      static assets และหน้าเว็บที่กู้คืน
│  ├─ index.html                สำเนาเดิม (SHA-256 ตรงหลักฐาน)
│  ├─ academic-demo.html        สำเนาเดิม + branch 2 บรรทัดสำหรับ /test-files/
│  ├─ admin.html                สำเนาเดิม (SHA-256 ตรงหลักฐาน)
│  ├─ logo.png, school.jpg      สำเนาเดิม (SHA-256 ตรงหลักฐาน)
│  └─ test-files/               PDF/SVG สำหรับทดสอบเท่านั้น (สร้างโดย fixture:build)
├─ functions/api/
│  ├─ site.js                   Pages Function: /api/site
│  └─ admin/whoami.js           Pages Function: /api/admin/whoami (ไม่ล็อกอิน)
├─ data/
│  ├─ api-site.redacted.source.json  สำเนา snapshot เดิมที่ปิด Drive ID
│  └─ site.test.json            ข้อมูลทดสอบที่แทน URL ทั้งหมดด้วยไฟล์ในเครื่อง
├─ scripts/
│  ├─ build-test-fixture.mjs    สร้าง site.test.json และไฟล์แนบตัวอย่าง
│  └─ compare-aligned.mjs       สร้างภาพเทียบแบบตัด scrollbar 15 px
├─ tests/run-all.mjs            ทดสอบ API + เบราว์เซอร์มือถือ/เดสก์ท็อป + ภาพเทียบ
├─ docs/
│  ├─ CONNECT-NEXT.md           โน้ตเชื่อมต่อระยะถัดไปและเอกสารอ้างอิง
│  └─ D1-PLAN.md                แผน D1 และขั้นเปลี่ยนจากข้อมูลทดสอบ (ยังไม่ทำ)
├─ evidence/                    ผลทดสอบ ภาพหน้าจอ ตัวอย่าง API และภาพเทียบ
├─ wrangler.toml                ชื่อโปรเจกต์, compatibility date, pages_build_output_dir
└─ package.json / package-lock.json
```

## สิ่งที่ทดสอบแล้ว

- ทั้ง 3 route คืน `200 text/html`; `/index.html`, `/academic-demo.html`, `/admin.html` redirect แบบ `308` ไป clean URL เดิม
- `/api/site` ตรงกับ `data/site.test.json` ทุกไบต์เชิงโครงสร้าง, จำนวนรายการตรง snapshot เดิม, ไม่มี URL ภายนอกหรือ `[REDACTED`
- `/api/admin/whoami` เป็น `401` เสมอ ไม่ตั้ง cookie; `/api/login`, `/api/admin/upload-ticket`, `/api/admin/announcements`, `/api/admin/settings` ไม่ถูก implement (ได้ `404`/`405`)
- ไฟล์ทดสอบทุกไฟล์คืน `200`; PDF ขึ้นต้นด้วย `%PDF-`, SVG เป็นภาพทดสอบ
- เดสก์ท็อป 1440×900 และมือถือ 390×844 (โหมดสว่าง): หน้าแรกโหลดรูปครบ, เข้าสู่วิชาการผ่านลิงก์เดิม, ไม่มี horizontal overflow
- หน้าวิชาการ: สลับธีมแล้วคงอยู่หลัง reload, กรอง PDF ได้ 3/4, ค้นหา “ปพ.5” ได้ 1/4, ล้างแล้วกลับมา 4/4, ปฏิทินเริ่ม “1 จาก 2 เดือน” แล้วขยายเป็น 14 รายการ/2 เดือน
- ตัวอย่างไฟล์แนบเปิดใน `<dialog>` เดิม โดยiframe ชี้ `/test-files/announcement-sample.svg` และโหลด SVG ได้; ปุ่มตารางสอนชี้ `/test-files/timetable-teach.pdf`
- หน้าผู้ดูแล: `whoami` ในเบราว์เซอร์ได้ `401`, ฟอร์มล็อกอินแสดง, `#panel` และ `#logout` ถูกซ่อน
- ไม่มี page error, local request ล้มเหลว หรือการเรียกไปยังเว็บจริง/Drive ในทุกเส้นทางที่ทดสอบ (มี route block กันไว้ด้วย)
- `index.html`, `admin.html`, `logo.png`, `school.jpg` มี SHA-256 ตรงกับหลักฐานเดิม; `academic-demo.html` ต่างเฉพาะ branch ตรวจ `/test-files/` ที่เพิ่มเข้าไป 2 บรรทัด

รายละเอียดทุกข้ออยู่ใน `evidence/test-results.json` และ `tests/run-all.mjs`

## หลักฐานให้ Atlas ตรวจ

| หลักฐาน | ใช้ตรวจอะไร |
| --- | --- |
| `evidence/test-results.json` | ผลจริง 38/38, runtime, รายละเอียดแต่ละ assertion |
| `evidence/visual-comparison/portal-before-after.png` | หน้าวิชาการโหมดมืด 1920×947: หลักฐานเดิม (ซ้าย) เทียบรุ่นทดลอง (ขวา) |
| `evidence/visual-comparison/comparison.json` | ผล pixelmatch ภาพเต็ม 1920×947: ต่าง 4.1245% |
| `evidence/visual-comparison/comparison-aligned.json` | ผลหลังตัด scrollbar 15 px ของภาพอ้างอิงและถ่ายใหม่ที่ 1905×947: ต่าง 3.4696% |
| `evidence/visual-comparison/portal-diff*.png` | ตำแหน่งพิกเซลที่ต่าง (สีแดง) |
| `evidence/screenshots/academic-desktop-light-1440.png`, `academic-desktop-dark-1440.png` | หน้าวิชาการเดสก์ท็อปสองธีม |
| `evidence/screenshots/academic-mobile-light-390.png`, `academic-mobile-dark-390.png` | หน้าวิชาการมือถือสองธีม |
| `evidence/screenshots/academic-desktop-preview-1440.png`, `academic-mobile-preview-390.png` | หน้าต่างตัวอย่างไฟล์แนบในเครื่อง |
| `evidence/screenshots/home-*.png`, `admin-*.png` | หน้าแรกและหน้าล็อกอินผู้ดูแล |
| `evidence/api-samples/site.response.json`, `whoami.response.json` | ตัวอย่าง payload จริงจาก local server |

**อ่านผลภาพเทียบอย่างตรงไปตรงมา:** ภาพอ้างอิงเดิมมี scrollbar แบบคลาสสิกกว้าง 15 px อยู่ในภาพ ขณะที่ Chrome headless ของชุดทดสอบใช้ overlay scrollbar จึงทำให้ภาพเต็มมีความต่างทั้งตำแหน่งแนวตั้ง/แนวนอนเล็กน้อย หลังตัดขอบ 15 px และจัดความกว้าง viewport ให้ตรงกัน (1905×947) ความต่างลดจาก 4.1245% เหลือ 3.4696% แต่ยังเหลือที่ขอบตัวอักษรและเส้นขอบจาก rasterization/subpixel ของสภาพแวดล้อมที่จับภาพ ยังไม่ได้พิสูจน์สาเหตุถึงระดับ subpixel ในรอบนี้; สิ่งที่ยืนยันได้คือโครงสร้าง ส่วนประกอบ ตำแหน่งบล็อก ข้อความ และข้อมูลตรงกับภาพอ้างอิง และไม่มีบล็อกใดหายไป

## ขอบเขตที่ยังไม่ทำ / ต้องใช้บัญชีหรือการอนุญาต

- ยังไม่ได้สมัคร/ล็อกอิน Cloudflare, สร้าง D1, deploy, สร้าง preview หรือเปิดเผย URL สาธารณะ
- ยังไม่ได้สร้าง Git repository, commit, push หรือเชื่อม GitHub กับ Cloudflare
- ยังไม่ได้เชื่อม OpenCode MCP, Cloudflare MCP หรือบัญชี Google
- ยังไม่ได้อัปโหลดไฟล์จริงเข้า Drive, สร้าง Apps Script project/web app, ตั้งสิทธิ์ Drive หรือทำ `/api/login`, `/api/logout`, upload ticket หรือเส้นทางเขียนข้อมูลผู้ดูแล
- หน้ารายละเอียด/สัญญา API หลังบ้านที่เหลือ รวมถึง D1 เป็น **แผน** ใน `docs/D1-PLAN.md` เท่านั้น ไม่ใช่สิ่งที่ทดสอบแล้ว

โน้ตเชื่อมต่อและเอกสารอ้างอิงอย่างเป็นทางการอยู่ใน [`docs/CONNECT-NEXT.md`](docs/CONNECT-NEXT.md)
