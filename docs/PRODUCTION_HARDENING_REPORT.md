# IndOS IoT — Production Hardening Report

เอกสารนี้สรุปงานตรวจสอบและ hardening ของ IndOS IoT บน branch `fix/production-hardening-20260827` และ PR [#1](https://github.com/banksaisuoy/indos-iot/pull/1) โดยรักษาฟังก์ชันเดิมและไม่แก้ `main`

## สถานะ source

| รายการ | ค่า |
|---|---|
| Remote PR head | `30fad2a81af8913bc1f07d27556e1c6642d25de8` |
| Local handoff head | `3c72501fb5c62103e9327aa8aa5c69c3d437e849` |
| Handoff bundle | [Google Drive รุ่น 2026-08-27.3](https://drive.google.com/drive/folders/1ermg54w5NpKF7ZLd7RXSJ9PHV9YbegzI) |
| Master report | [FINAL_REPORT_TH.md ใน Drive](https://drive.google.com/drive/folders/1ermg54w5NpKF7ZLd7RXSJ9PHV9YbegzI) |

Remote branch มี source hardening หลักแล้ว ส่วน local handoff head มี workflow patch เพิ่มเติมที่ยัง push ไม่ได้ เพราะ credential ปัจจุบันไม่มีสิทธิ์เขียน `.github/workflows/ci.yml` การนำ workflow patch ขึ้น remote ต้องใช้ credential ที่มี `Contents: Read and write` และ `Workflows: Read and write` เท่านั้น

## การแก้ไขด้าน security และ correctness

แก้ organization isolation ใน topology และ telemetry เพื่อป้องกันการอ่านข้อมูลข้าม tenant เพิ่ม Influx organization filter พร้อม escaping ที่เหมาะสม และติด `orgId` ใน telemetry MQTT tag อย่างสม่ำเสมอ ปิด synthetic series เมื่อรัน production เพื่อไม่ให้ข้อมูลจำลองปะปนกับข้อมูลจริง

ปรับ seed route ให้ใช้ POST และ header token แทนการเปิด endpoint ที่เรียกได้ง่าย เพิ่มการควบคุม setup middleware ไม่ให้ bypass `/api/setup/*` ทั้ง namespace และเพิ่ม regression tests ด้าน organization isolation

เพิ่มการป้องกัน destructive schema-push route ให้เป็น POST-only, ต้องมี `x-setup-token`, และถูกปิดใน production เว้นแต่ตั้ง `SETUP_SCHEMA_PUSH_ENABLED=true` อย่างชัดเจน route นี้ควรถูกใช้เฉพาะงาน setup ที่ควบคุมได้ และควรวางแผนย้ายไป Prisma migration ในระยะถัดไป

## Verification

| Gate | ผลล่าสุด |
|---|---|
| Typecheck | ผ่าน |
| Lint | ผ่าน |
| Tests | 115 tests ผ่าน |
| Production build | ผ่านด้วย build-only values |
| Telemetry mini-service typecheck | ผ่าน |
| Runtime smoke | `/api/health` HTTP 200 บน sandbox PostgreSQL |

คำสั่งอ้างอิงอยู่ใน `delivery/VERIFICATION.md` ของ handoff bundle ห้ามใช้ค่าใน `.env.example` เป็น production secret และห้ามนำค่า test-only ไปใช้กับ deployment จริง

## GitHub CI และ deployment blocker

CI run เดิม [33095074611](https://github.com/banksaisuoy/indos-iot/actions/runs/33095074611) ล้มที่ Bun `1.1.45` อ่าน `bun.lock` รุ่นปัจจุบันไม่ได้ โดย log ระบุ `Unknown lockfile version` local workflow patch เปลี่ยนเป็น Bun `1.3.4`, เพิ่ม PostgreSQL service, รัน typecheck/tests จริง และไม่กลบ audit failure แต่ยังรอ Workflows permission ก่อน push

Vercel deployment `F9qdmnQS1WE6dCLHTmSs1dVPXeAn` ล้มเหลวเช่นกัน ต้องใช้สิทธิ์บัญชี Vercel เปิด deployment log และตรวจ production environment ต่อ จึงยังสรุปไม่ได้ว่าเป็น source build error หรือ configuration/provider error

## Production checklist

ก่อน merge และ deploy ต้องตรวจ PostgreSQL migration/backup/restore, organization seed policy, auth secret, Influx/MQTT credentials, CORS/domain/HTTPS, OTA/storage policy, monitoring/alerts, rate limits และ rollback plan การทดสอบที่ระบุในเอกสารนี้ยืนยันเฉพาะ source และ sandbox runtime ไม่ได้ยืนยัน provider จริง

ห้าม merge PR โดยอัตโนมัติ ให้เจ้าของงานตรวจ workflow permission, Vercel settings และ required checks ก่อนยืนยัน merge
