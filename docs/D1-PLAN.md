# แผนฐานข้อมูล D1 และขั้นเปลี่ยนจากข้อมูลทดสอบ

> **สถานะ: แผน/ร่าง ยังไม่ได้ทดสอบหรือใช้งานจริง**  
> รอบนี้ยังไม่สร้างฐานข้อมูล D1, ไม่เพิ่ม binding, ไม่รัน migration, ไม่สมัคร/ล็อกอิน Cloudflare และไม่ deploy  
> สิ่งที่ทดสอบแล้วมีเพียง `/api/site` ที่อ่านจาก `data/site.test.json` ในเครื่อง (`evidence/test-results.json`)  
> เอกสารอ้างอิง: https://developers.cloudflare.com/pages/functions/bindings/ (หัวข้อ D1 databases)

## 1. เป้าหมาย

เปลี่ยนแหล่งข้อมูลของ `GET /api/site` จากไฟล์ `data/site.test.json` เป็น D1 โดยไม่เปลี่ยนรูป JSON ที่หน้าเว็บเดิมรอ:

```json
{
  "settings": {},
  "announcements": [],
  "calendar": [],
  "evalCalendar": [],
  "documents": [],
  "guides": [],
  "rules": []
}
```

สัญญาที่ต้องรักษา:

- ชื่อ key ระดับบนทั้ง 7 key และชื่อ field ภายในทุกรายการเหมือน snapshot เดิม
- จำนวนเริ่มต้น: announcements 3, calendar 14, evalCalendar 0, documents 4, guides 3, rules 3
- หน้าเว็บใช้ `GET /api/site` ตัวเดิม ไม่แก้ frontend เว้นแต่จำเป็นและต้องมีหลักฐานว่าโครงสร้างยังตรง
- ข้อมูลทดสอบจะไม่ถูกส่งออกไปเป็นข้อมูลจริงจนกว่าจะผ่านการตรวจและได้รับอนุญาต

## 2. ร่างตาราง (ยังไม่รัน)

ดู SQL ร่างเต็มที่ [`docs/d1-sketch/0001_init.sql`](d1-sketch/0001_init.sql) — เป็น SQLite/D1 syntax เบื้องต้น ต้องตรวจกับ D1 จริงก่อนใช้

| ตาราง | ใช้สร้าง JSON | หมายเหตุ |
| --- | --- | --- |
| `settings` | `settings` | แถวเดียว `id=1`; คอลัมน์ `term`, `term_start`, `term_end`, `teach_table_url`, `study_table_url` |
| `announcements` | `announcements` | `date` เป็นข้อความ `YYYY-MM-DD`, `pinned` เป็น 0/1, `attachment_url`/`attachment_name` ว่างได้ |
| `calendar_events` | `calendar` | `end_date` ว่างได้สำหรับรายการวันเดียว, `type`, `audience`, `note` |
| `calendar_events` (type=`eval`) หรือตารางแยกในอนาคต | `evalCalendar` | **ยังไม่ตัดสิน**; รอบนี้ snapshot มี 0 รายการ จึงคง key ว่างไว้ก่อนแล้วค่อยออกแบบเมื่อมีข้อมูลจริง |
| `documents` | `documents` | `used_for`, `unit`, `audience`, `format`, `drive_url`, `updated` |
| `guides` | `guides` | เก็บ `steps` เป็น JSON array ของข้อความ หรือแยก `guide_steps` หากต้องการ normalize — ร่าง SQL ใช้ `steps_json` เพื่อลดความซับซ้อน |
| `rules` | `rules` | `title`, `body`, `status` |

หลักการออกแบบ:

- เก็บวันที่เป็น `TEXT` รูปแบบ ISO `YYYY-MM-DD` ให้ตรงกับ payload เดิม
- ใช้ `sort_order` และ `id` เพื่อคุมลำดับการแสดงผล และต้องเทียบผลกับ snapshot เดิมก่อนเปลี่ยน
- ยังไม่ใส่ตารางผู้ใช้/session/audit ในร่างนี้ เพราะฟีเจอร์ล็อกอินและเขียนข้อมูลเป็นเฟสถัดไป และต้องออกแบบความปลอดภัยแยกต่างหาก
- URL ของไฟล์ต้องผ่านการตรวจว่าเป็นไฟล์ทดสอบในเครื่องหรือ URL Drive ที่อนุญาต ไม่รับ URL อิสระจากผู้ใช้โดยตรง

## 3. ขั้นตอนเปลี่ยนจากข้อมูลทดสอบเป็น D1

### ขั้น 0 — งานที่ตรวจแล้วในรอบนี้

- `/api/site` อ่าน `data/site.test.json` ผ่าน `functions/api/site.js`
- ไม่มี binding `DB` ใน `wrangler.toml`
- ไม่มี migration หรือสคริปต์เขียน D1 ในโปรเจกต์นี้
- หลักฐาน: `evidence/test-results.json`, `evidence/api-samples/site.response.json`

### ขั้น 1 — เตรียมและทดสอบในเครื่อง (ยังไม่ทำ)

1. เพิ่ม migration ในโฟลเดอร์จริง เช่น `migrations/0001_init.sql` (ตอนนี้มีเพียงร่างใน `docs/d1-sketch/`)
2. เขียนสคริปต์แปลง `data/site.test.json` เป็นคำสั่ง seed หรือ SQL ที่ parameterized แล้วสร้าง local D1
3. เพิ่มชั้นอ่านข้อมูล เช่น `functions/_lib/site-repository.js` ที่รับ `env.DB` และคืน payload รูปเดียวกับ `site.test.json`
4. ทดสอบ local ตามเอกสาร Cloudflare:
   - ตั้ง binding ชื่อ `DB` ใน Wrangler config หรือส่ง `--d1 DB=<DATABASE_ID>` ตอนรัน
   - รัน `wrangler pages dev public --d1 DB=<DATABASE_ID>` (เป็นคำสั่งที่ **ยังไม่ได้รันในรอบนี้**)
5. เพิ่มชุดทดสอบที่ยืนยันว่า JSON จาก D1 เท่ากับ `data/site.test.json` ทุก field/ลำดับ/จำนวน, `HEAD` ยังทำงาน, `POST` ยังได้ 405
6. ทดสอบกรณีตารางว่าง, ค่า `NULL` ที่ควรเป็น `""`, วันที่รูปแบบผิด และกรณี D1 error ว่า API ตอบ error อย่างชัดเจน (ไม่ fallback เงียบไปไฟล์ทดสอบ)

เกณฑ์ผ่านขั้น 1: `npm test` เดิมผ่านทั้งหมด และมี test ของ repository/D1 local เพิ่มโดยไม่ลดทอนการทดสอบเดิม

### ขั้น 2 — สร้าง Resources บนบัญชี Cloudflare (ต้องใช้บัญชี/การอนุมัติ)

1. ขออนุญาตสร้าง D1 สำหรับ **preview** ก่อน (แยกจาก production)
2. สร้างฐานผ่าน Dashboard หรือ Wrangler CLI หลังได้รับอนุญาต แล้วเก็บ `database_id` ไว้ใน config ของ environment นั้นตามแนวทาง Cloudflare
3. กำหนด binding `DB` ให้ Pages project ทั้ง Production และ Preview ตามเอกสาร Bindings (เลือกฐานคนละตัวตาม environment)
4. รัน migration กับ preview DB และ seed ด้วยข้อมูลทดสอบที่ปิดข้อมูลแล้ว
5. ตรวจว่า preview URL ตอบ `/api/site` ตรงกับ snapshot และหน้าเว็บทำงานผ่านชุดทดสอบเดิม

ตัวอย่างโครงสมมติ (ยังไม่ได้ตรวจกับ Wrangler/บัญชีจริง):

```toml
# ตัวอย่างสำหรับคุยกันเท่านั้น ยังไม่ได้เพิ่มในโปรเจกต์
[[d1_databases]]
binding = "DB"
database_name = "benchama-academic-preview"
database_id = "<PREVIEW_DATABASE_ID>"
```

ข้อควรระวัง: การตั้งค่า binding ผ่าน Wrangler config กับ Dashboard มีลำดับความสำคัญและข้อจำกัดตาม environment; ต้องตรวจกับเอกสาร/ผลลัพธ์ Wrangler จริงก่อนสรุป

### ขั้น 3 — เปลี่ยน traffic เป็น D1 (หลังตรวจ preview ผ่าน)

1. เลือกวิธีสลับที่ย้อนกลับได้: ผูก production DB กับ deployment ใหม่ หรือใช้ feature flag ฝั่งเซิร์ฟเวอร์ที่เลือก repository ตาม environment
2. ก่อนสลับ: สำรองข้อมูลเดิม/export ตาราง และบันทึก deployment รุ่นก่อนหน้าไว้ rollback
3. ตรวจ production หลังสลับ: `/api/site` เทียบกับ fixture, หน้า `/`, `/academic-demo`, `/admin` และไฟล์แนบยังทำงาน
4. หากผิดพลาด: กลับ deployment เดิมหรือสลับ flag กลับเป็นข้อมูลทดสอบทันทีโดยไม่ลบข้อมูลใน D1

### ขั้น 4 — ฟีเจอร์เขียนข้อมูลและ Drive (คนละเฟส)

- ต้องมีระบบล็อกอินผู้ดูแลจริงก่อน เช่น session cookie แบบ HttpOnly/Secure/SameSite, hash รหัสผ่านที่เหมาะสม, CSRF protection, rate limit
- `/api/login`, `/api/logout`, `/api/admin/*` ยังไม่มีในรุ่นนี้ และห้ามเปิดใช้ก่อนมี auth จริง
- การอัปโหลดจริงควรผ่าน signed upload ticket/Apps Script ตามโน้ต `docs/CONNECT-NEXT.md`
- ทุกการเขียนควรมี validation ฝั่งเซิร์ฟเวอร์และ audit log ในเฟสถัดไป

## 4. สิ่งที่ต้องตัดสินก่อนลงมือจริง

- จะใช้ D1 เป็นแหล่งข้อมูลหลักหรือเป็น cache ของ Google Sheets/Drive
- รูปแบบ `evalCalendar` เมื่อมีข้อมูลจริง (ตารางเดียวกับ `calendar` หรือแยก)
- นโยบายว่าไฟล์แนบจะเปิดผ่าน Drive โดยตรงหรือผ่าน Apps Script proxy
- ใครเป็นผู้ดูแลระบบและจะยืนยันตัวตนอย่างไร
- ชื่อฐานข้อมูลและบัญชี Cloudflare ที่จะใช้กับ preview และ production

ทั้งหมดนี้ยังเป็นข้อเสนอ ไม่ใช่สิ่งที่ตรวจแล้ว
