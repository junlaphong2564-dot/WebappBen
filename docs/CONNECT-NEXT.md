# โน้ตเชื่อมต่อระยะถัดไป

เอกสารนี้อ้างอิงเอกสารทางการที่อ่านเมื่อ 2026-12-29 และแยก **สิ่งที่ทดสอบในเครื่องแล้ว** ออกจาก **สิ่งที่ต้องใช้บัญชี/การอนุญาตของผู้ใช้** โปรเจกต์นี้ไม่เก็บรหัสผ่าน โทเคน หรือ secret ใด ๆ

## 0. สถานะปัจจุบัน

ทดสอบแล้วในเครื่อง: `npm test` ผ่าน 38/38 ด้วย `wrangler pages dev public --ip 127.0.0.1 --port 8788`; Functions `/api/site` และ `/api/admin/whoami` ทำงาน; หน้าเว็บไม่เรียกเว็บจริงหรือ Drive

ยังไม่ทดสอบ/ยังไม่ทำ: บัญชี Cloudflare, D1, Git, GitHub, OpenCode MCP, Google Drive, Apps Script, การ deploy หรือ preview ใด ๆ

## 1. Wrangler local (ทดสอบแล้ว)

```powershell
Set-Location 'D:\TEST-GAME\ทีม REA\benchama-academic-rebuild'
npm ci
npm run dev     # = wrangler pages dev public --ip 127.0.0.1 --port 8788
npm test        # เริ่ม/ปิด Wrangler local เอง แล้วทดสอบ API + เบราว์เซอร์
```

- เอกสาร Cloudflare ระบุว่า `wrangler pages dev <DIRECTORY-OF-ASSETS>` เสิร์ฟ static assets และ Functions ในเครื่อง และสามารถแนบ binding ท้องถิ่นผ่าน Wrangler configuration หรือ argument ของคำสั่งได้
- `functions/api/site.js` → `/api/site`; `functions/api/admin/whoami.js` → `/api/admin/whoami`
- รอบนี้ **ไม่มี** binding ใน `wrangler.toml`; Wrangler แสดงเฉพาะตัวแปร `CF_PAGES*` ที่ 시스템สร้างให้ตอน local
- งานถัดไปที่ยังไม่ทำ: ถ้าจะทดสอบ D1 local ให้เพิ่ม binding `DB` แล้วรัน `npx wrangler pages dev public --d1 DB=<DATABASE_ID>` ตามรูปแบบในเอกสาร Bindings (ยังไม่ได้สร้างฐานหรือรันคำสั่งนี้)

อ้างอิง:
- https://developers.cloudflare.com/pages/functions/local-development/
- https://developers.cloudflare.com/pages/functions/bindings/

## 2. OpenCode (ยังไม่ตั้งค่า)

OpenCode เชื่อม MCP ผ่าน project config หรือคำสั่ง `opencode mcp add`; เอกสารระบุว่าที่เก็บ remote server เป็น OAuth โดยปริยาย ถ้า `opencode mcp list` ขึ้น `needs authentication` ให้เปิด OpenCode แล้วรัน `/mcps` เพื่อเลือก server และลงชื่อเข้าใช้

หลังได้รับอนุญาตให้เชื่อม Cloudflare MCP:

```powershell
opencode mcp add cloudflare --url https://mcp.cloudflare.com/mcp
opencode mcp list
# ถ้าต้อง authenticate: เปิด OpenCode -> /mcps -> cloudflare -> sign in
```

- URL `https://mcp.cloudflare.com/mcp` มาจาก README ทางการของ Cloudflare MCP Server (มี OAuth เป็นวิธีแนะนำ) — **ยังไม่ได้ทดสอบเชื่อมในเครื่องนี้**
- ใช้สิทธิ์เท่าที่จำเป็นและตรวจชื่อบัญชีด้วย `whoami` ของ MCP ก่อนสั่งแก้ทรัพยากร
- หลีกเลี่ยงการใส่ API token ลงในไฟล์โปรเจกต์หรือ commit; ใช้ช่องทาง secret/OAuth ของเครื่องมือ
- เอกสาร OpenCode ระบุโครงสร้าง config รุ่น V2 ใต้ `mcp.servers` (ไม่ใช่ `mcp.<name>` แบบเดิม) หากจะเขียน `opencode.jsonc` เอง ให้ตรวจเวอร์ชัน OpenCode ที่ใช้ก่อน

อ้างอิง:
- https://opencode.ai/docs/mcp-servers/
- https://github.com/cloudflare/mcp (Cloudflare MCP Server: URL และ OAuth)

## 3. Private GitHub repo + Cloudflare Pages preview (ยังไม่ทำ)

ขั้นตอนที่ต้องใช้บัญชีและการอนุมัติของผู้ใช้:

1. สร้าง private repository บน GitHub และ push โปรเจกต์นี้ (ยังไม่รวม `node_modules/`, `.wrangler/` ตาม `.gitignore`)
2. ใน Cloudflare Dashboard ไปที่ **Workers & Pages → Create → Pages → Connect to Git** อนุญาต GitHub App ให้เห็น repository ส่วนตัวนั้น
3. ตั้งค่า build โดยใช้ค่าที่เหมาะกับโปรเจกต์นี้:
   - Framework preset: `None`
   - Build command: `npm run fixture:build` (ไม่เรียกเครือข่าย; สร้าง `data/site.test.json` และ `public/test-files/` จาก snapshot ใน repo)
   - Build output directory: `public`
   - Production branch: `main` (หรือชื่อที่เลือก)
4. ตรวจว่า preview deployment ของ branch ที่ไม่ใช่ production ได้ URL ของตัวเองก่อน merge; เอกสาร Git integration ระบุว่า Cloudflare สร้าง preview URL ให้ commit บน custom branch และมี URL ใน pull request
5. เมื่อพร้อมค่อยเพิ่ม environment variables/bindings (เช่น D1) แยก production และ preview ตามเอกสาร Bindings

ข้อควรระวังจากเอกสาร: เมื่อใช้ Git integration แล้ว **ไม่สามารถเปลี่ยนไปใช้ Direct Upload ภายหลังได้**; และการตั้งค่า repo ส่วนตัวต้องให้ Cloudflare เข้าถึง repo ได้ผ่านการอนุญาตของผู้ใช้ ซึ่งยังไม่ได้ทดสอบในรอบนี้

อ้างอิง:
- https://developers.cloudflare.com/pages/configuration/git-integration/
- https://developers.cloudflare.com/pages/functions/bindings/

## 4. Google Drive + Apps Script (ยังไม่ทำ)

เป้าหมายระยะถัดไป: ใช้ไฟล์จริงใน Drive ของผู้ใช้สำหรับตารางสอน/ตารางเรียน/เอกสาร และใช้ Apps Script เป็นชั้นอัปโหลดหรืออ่านรายการไฟล์ โดยไม่ให้ credential อยู่ในหน้าเว็บ

ขั้นตอนที่ต้องได้รับอนุญาตก่อน:

1. ผู้ใช้เตรียมโฟลเดอร์ Drive และไฟล์จริง ตรวจสิทธิ์การแชร์ของแต่ละไฟล์/โฟลเดอร์ (รอบนี้ยังไม่แตะ Drive จริง)
2. สร้าง Apps Script project แล้วเขียน `doGet(e)` และ/หรือ `doPost(e)` ให้คืน `TextOutput`/`HtmlOutput` ตามรูปแบบที่ต้องการ (เอกสาร Google ระบุว่าต้องมีฟังก์ชันเหล่านี้และคืนอ็อบเจ็กต์จาก Content Service หรือ HTML Service)
3. ตั้งค่า deploy เป็น Web app ผ่าน **Deploy → New deployment → Web app** และเลือก “Execute as” กับ “Who has access” ให้เหมาะกับงาน:
   - endpoint อ่านข้อมูลสาธารณะ: ต้องพิจารณาความเสี่ยงถ้าเลือกให้ใครก็ได้เข้าถึง
   - endpoint ผู้ดูแล/อัปโหลด: จำกัดเฉพาะบัญชีที่ได้รับอนุญาต และตรวจสิทธิ์ซ้ำฝั่งเซิร์ฟเวอร์
4. เก็บ URL ของ Web app และ secret (ถ้ามี) ใน environment variables ของ Cloudflare Pages Functions หรือ secret store ไม่ใส่ใน `public/`
5. ให้ Pages Function เป็นผู้เรียก Apps Script/Drive แทนเบราว์เซอร์ผู้ใช้ และเพิ่มการตรวจสอบสิทธิ์ผู้ดูแลก่อนทำ write path จริง

ยังไม่ได้สร้าง Apps Script, ตั้งค่า OAuth consent, แชร์ไฟล์ หรือ deploy Web app ในรอบนี้ และยังไม่ได้ยืนยันว่า Apps Script/Drive ของโรงเรียนจะยอมรับโดเมนหรือบัญชีใดได้บ้าง

อ้างอิง:
- https://developers.google.com/apps-script/guides/web

## 5. ลำดับที่แนะนำหลังอนุมัติ

1. ทดสอบ D1 local ตาม `docs/D1-PLAN.md` แล้วให้ `npm test` ผ่านทั้งของเดิมและของที่อ่านจาก D1
2. สร้าง private GitHub repo และเปิด Cloudflare Pages preview โดยยังใช้ข้อมูลทดสอบ
3. เชื่อม OpenCode กับ Cloudflare MCP และตรวจ `whoami`/สิทธิ์แบบอ่านก่อน
4. เตรียม Drive + Apps Script และทดสอบกับไฟล์ตัวอย่างที่ผู้ใช้อนุญาต
5. ค่อยเพิ่ม `/api/login`, session, upload ticket และเส้นทางเขียนข้อมูลผู้ดูแล พร้อมทดสอบสิทธิ์และ CSRF ก่อนเปิดใช้จริง
