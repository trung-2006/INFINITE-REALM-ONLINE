# TASK 003-A — BÁO CÁO KIỂM THỬ VÀ NGHIỆM THU NỀN TẢNG

- **Dự án:** INFINITE REALM ONLINE
- **Đường dẫn:** `C:\Projects\INFINITE-REALM-ONLINE`
- **Ngày kiểm thử:** 2026-12-29
- **Môi trường:** Windows 11 (64-bit), Node.js `v24.22.1`, npm `11.19.1`
- **Phạm vi:** Nghiệm thu nền tảng kỹ thuật Task 003 (Build, Frontend/Babylon.js, Backend API, Multiplayer/Colyseus 2 client, Shared Package). Không triển khai gameplay, không cài PostgreSQL/Redis/Docker, không thay đổi kiến trúc.

---

## 1. Những lệnh đã chạy

```powershell
# Kiểm tra dependencies đã cài
npm ls --depth=0

# Cài đặt SDK client Colyseus cho trang kiểm thử nội bộ ở apps/web
npm install @colyseus/sdk -w @infinite-realm/web

# Kiểm tra build tổng và build riêng từng workspace
npm run build
npm run build -w @infinite-realm/shared
npm run build -w @infinite-realm/api
npm run build -w @infinite-realm/realtime
npm run build -w @infinite-realm/web

# Kiểm tra TypeScript toàn bộ workspaces
npm run typecheck

# Kiểm tra cảnh báo bảo mật dependencies
npm audit

# Khởi động 3 dịch vụ nền tảng
node apps/api/dist/index.js
node apps/realtime/dist/index.js
npm run dev -w @infinite-realm/web

# Kiểm thử Backend API
Invoke-WebRequest -Uri "http://localhost:3001/api/health" -UseBasicParsing
Invoke-WebRequest -Uri "http://localhost:3001/api/info" -UseBasicParsing
Invoke-WebRequest -Uri "http://localhost:3001/" -UseBasicParsing
Invoke-WebRequest -Uri "http://localhost:3001/api/unknown-route" -UseBasicParsing
Invoke-WebRequest -Uri "http://localhost:3001/api/health" -Method Post -ContentType "application/json" -Body "{bad json" -UseBasicParsing

# Kiểm thử Multiplayer 2 client bằng Node.js (@colyseus/sdk) + kiểm thử trực tiếp trên trình duyệt
node verify-mp.mjs
```

---

## 2. Phiên bản Dependencies đã cài

### Root / Runtime
- **Node.js:** `v24.22.1`
- **npm:** `11.19.1`
- **TypeScript:** `7.1.2`

### Workspace `packages/shared` (`@infinite-realm/shared@0.1.0`)
| Package | Phiên bản | Loại |
| --- | --- | --- |
| `typescript` | `7.1.2` | devDependency |

### Workspace `apps/api` (`@infinite-realm/api@0.1.0`)
| Package | Phiên bản | Loại |
| --- | --- | --- |
| `@infinite-realm/shared` | `0.1.0` (workspace) | dependency |
| `express` | `5.3.0` | dependency |
| `cors` | `2.8.6` | dependency |
| `dotenv` | `18.0.10` | dependency |
| `tsx` | `4.23.16` | devDependency |
| `typescript` | `7.1.2` | devDependency |
| `@types/express` | `5.0.6` | devDependency |
| `@types/cors` | `2.8.19` | devDependency |
| `@types/node` | `26.6.12` | devDependency |

### Workspace `apps/realtime` (`@infinite-realm/realtime@0.1.0`)
| Package | Phiên bản | Loại |
| --- | --- | --- |
| `@infinite-realm/shared` | `0.1.0` (workspace) | dependency |
| `colyseus` | `0.18.12` | dependency |
| `@colyseus/schema` | `5.0.53` | dependency |
| `@colyseus/ws-transport` | `0.18.6` | dependency |
| `express` | `5.3.0` | dependency |
| `dotenv` | `18.0.10` | dependency |
| `tsx` | `4.23.16` | devDependency |
| `typescript` | `7.1.2` | devDependency |
| `@types/express` | `5.0.6` | devDependency |
| `@types/node` | `26.6.12` | devDependency |

### Workspace `apps/web` (`@infinite-realm/web@0.1.0`)
| Package | Phiên bản | Loại |
| --- | --- | --- |
| `@infinite-realm/shared` | `0.1.0` (workspace) | dependency |
| `react` | `19.3.1` | dependency |
| `react-dom` | `19.3.1` | dependency |
| `@babylonjs/core` | `9.40.0` | dependency |
| `zustand` | `5.1.1` | dependency |
| `@colyseus/sdk` | `0.18.11` | dependency (bổ sung cho trang test multiplayer nội bộ) |
| `vite` | `8.4.6` | devDependency |
| `@vitejs/plugin-react` | `6.4.0` | devDependency |
| `typescript` | `7.1.2` | devDependency |
| `@types/react` | `19.3.4` | devDependency |
| `@types/react-dom` | `19.3.0` | devDependency |

---

## 3. Kết quả từng bài kiểm thử

### 3.1. Kiểm tra Build & Typecheck — **PASS**

| Lệnh | Exit code | Kết quả | Cảnh báo / Ghi chú |
| --- | --- | --- | --- |
| `npm run build` (root) | `0` | **PASS** | Vite cảnh báo chunk `dist/assets/index-bB2tzul8.js` = `7,685.43 kB` (gzip `1,735.44 kB`) > 500 kB do import `@babylonjs/core` |
| `npm run build -w @infinite-realm/shared` | `0` | **PASS** | Không lỗi, không cảnh báo; xuất `dist/{constants,types,index}.{js,d.ts,js.map,d.ts.map}` |
| `npm run build -w @infinite-realm/api` | `0` | **PASS** | Không lỗi, không cảnh báo |
| `npm run build -w @infinite-realm/realtime` | `0` | **PASS** | Không lỗi, không cảnh báo |
| `npm run build -w @infinite-realm/web` | `0` | **PASS** | `3233 modules transformed`, built in `1.47s–1.49s`; cùng cảnh báo chunk size > 500 kB |
| `npm run typecheck` | `0` | **PASS** | Cả 4 workspaces không có lỗi TypeScript |

**Cảnh báo ghi nhận trong `npm install` / `npm audit`:**
- `npm warn install-scripts`: 2 package có install scripts chưa nằm trong `allowScripts` (`esbuild@0.28.2`, `msgpackr-extract@3.0.7`) — không ảnh hưởng build/chạy trên máy.
- `npm audit`: ghi nhận `18 vulnerabilities (2 low, 16 moderate)` trong cây dependency phụ thuộc (chưa chạy `--force` để tránh breaking change).

---

### 3.2. Kiểm tra Frontend (`apps/web`, `http://localhost:5173`) — **PASS**

- **Vite dev server:** Chạy ổn định trên cổng `5173` (HTTP `200`).
- **Tiêu đề & giao diện:** `<title>` và `<h1>` hiển thị `INFINITE REALM ONLINE`.
- **Trạng thái Engine & Store:**
  - Badge `Babylon.js Engine: READY`
  - Badge `Scene Meshes: 4`
  - Badge `Zustand Store: ACTIVE`
- **Canvas & Render 3D thực tế:**
  - Phần tử `<canvas class="babylon-canvas">` hiển thị kích thước `677 × 428 px`.
  - Ảnh chụp trình duyệt xác nhận scene 3D được render thực sự bằng WebGL: mặt phẳng nền xanh đậm, bệ trụ tối màu, tinh thể đa diện xanh phát sáng và vòng quỹ đạo bao quanh.
- **Console trình duyệt:** Không ghi nhận console error trong quá trình tải trang và chuyển tab kiểm thử. *(Lưu ý: trình chạy trình duyệt chỉ hiển thị console error, không tách riêng log warning — xem mục 8).*

#### Ảnh chụp giao diện 3D thực tế
- File trong project: `docs/evidence/frontend-3d-scene.png`
- Bản sao Downloads: `C:\Users\Admin\Downloads\task003a-frontend-3d.png`

![Giao diện 3D Babylon.js](evidence/frontend-3d-scene.png)

---

### 3.3. Kiểm tra Backend API (`apps/api`, `http://localhost:3001`) — **PASS**

#### Phản hồi JSON thực tế

1. **`GET http://localhost:3001/api/health`** → HTTP `200 OK`
```json
{"status":"ok","service":"infinite-realm-api","timestamp":"2026-12-29T04:21:20.884Z"}
```

2. **`GET http://localhost:3001/api/info`** → HTTP `200 OK`
```json
{"name":"INFINITE REALM ONLINE","service":"infinite-realm-api","version":"0.1.0","environment":"development","protocolVersion":"0.1.0","timestamp":"2026-12-29T04:21:20.897Z","endpoints":{"health":"/api/health","info":"/api/info"}}
```

3. **`GET http://localhost:3001/`** → HTTP `200 OK`
```json
{"service":"infinite-realm-api","message":"INFINITE REALM ONLINE API","health":"/api/health","info":"/api/info"}
```

4. **Kiểm tra xử lý lỗi — Route không tồn tại (`GET /api/unknown-route`)** → HTTP `404 Not Found`
```json
{"error":"Not Found","message":"Route GET /api/unknown-route does not exist","timestamp":"2026-12-29T04:21:20.904Z"}
```

5. **Kiểm tra xử lý lỗi — JSON sai cú pháp (`POST /api/health`, body `{bad json`)** → HTTP `400 Bad Request`
```json
{"error":"Bad Request","message":"Invalid JSON payload","timestamp":"2026-12-29T04:21:20.938Z"}
```
*(Ghi chú: lần kiểm thử đầu phát hiện Express JSON parse error rơi vào global handler trả 500; đã bổ sung nhánh bắt `entity.parse.failed` trả đúng `400 Bad Request` và kiểm thử lại đạt PASS).*

---

### 3.4. Kiểm tra Multiplayer (`apps/realtime`, `ws://localhost:2567`) — **PASS**

Đã kiểm thử theo cả **2 cách độc lập**: (1) script 2 client `@colyseus/sdk` và (2) trang kiểm thử nội bộ tích hợp tại `http://localhost:5173/#mp-test` (`MultiplayerTestPanel.tsx`, không thay đổi gameplay).

#### A. Kết quả kiểm thử 2 client qua script Node.js (`@colyseus/sdk`)

```text
HEALTH[before]:         {"status":"ok","service":"infinite-realm-realtime","room":"world","rooms":0,"clients":0,"timestamp":"2026-12-29T04:20:13.890Z"}
CLIENT1_JOINED:         {"roomId":"HR1ZWKsAS","sessionId":"s0EQMeN-T","players":[{"id":"s0EQMeN-T","name":"HeroOne","x":0,"y":0,"z":0,"joinedAt":1798518013916}]}
HEALTH[after_c1]:       {"status":"ok","service":"infinite-realm-realtime","room":"world","rooms":1,"clients":1,"timestamp":"2026-12-29T04:20:14.235Z"}
CLIENT2_JOINED:         {"roomId":"HR1ZWKsAS","sessionId":"Qmbh4Q2NR","sameRoom":true}
R1_SEES_PLAYERS:        [{"id":"s0EQMeN-T","name":"HeroOne",...},{"id":"Qmbh4Q2NR","name":"HeroTwo",...}]
R2_SEES_PLAYERS:        [{"id":"s0EQMeN-T","name":"HeroOne",...},{"id":"Qmbh4Q2NR","name":"HeroTwo",...}]
HEALTH[after_c2]:       {"status":"ok","service":"infinite-realm-realtime","room":"world","rooms":1,"clients":2,"timestamp":"2026-12-29T04:20:14.545Z"}
AFTER_C2_LEAVE_R1_SEES: [{"id":"s0EQMeN-T","name":"HeroOne",...}]
HEALTH[after_c2_leave]: {"status":"ok","service":"infinite-realm-realtime","room":"world","rooms":1,"clients":1,"timestamp":"2026-12-29T04:20:14.857Z"}
HEALTH[after_c1_leave]: {"status":"ok","service":"infinite-realm-realtime","room":"world","rooms":0,"clients":0,"timestamp":"2026-12-29T04:20:15.262Z"}
```

#### B. Kết quả kiểm thử trên trình duyệt (`http://localhost:5173/#mp-test`)

- **Bước 1 (Client A kết nối):** `TesterAlpha` (`sessionId: 5fYsZHa_w`) vào room `forLvigtc`; `players in room: 1`; Server Health `rooms=1 · clients=1`.
- **Bước 2 (Client B kết nối):** `TesterBeta` (`sessionId: sohZuTEgg`) vào **cùng room** `forLvigtc`; cả Client A và Client B đều thấy đủ **2 người chơi** (`TesterAlpha`, `TesterBeta`); Server Health `rooms=1 · clients=2`.
- **Bước 3 (Client B ngắt kết nối):** Client B về `DISCONNECTED`, Client A chỉ còn **1 người chơi** (`TesterAlpha`), Server Health `rooms=1 · clients=1`.
- **Bước 4 (Client A ngắt kết nối):** Cả hai `DISCONNECTED`, Server Health `rooms=0 · clients=0`, room tự động dispose.

#### Log thực tế từ server Colyseus (`apps/realtime`)
```text
[realtime] WorldRoom created (options: {"name":"HeroOne"})
[realtime] Player joined: HeroOne (s0EQMeN-T)
[realtime] Player joined: HeroTwo (Qmbh4Q2NR)
[realtime] Player left: Qmbh4Q2NR (code=4000)
[realtime] Player left: s0EQMeN-T (code=4000)
[realtime] WorldRoom disposed
[realtime] WorldRoom created (options: {"name":"TesterAlpha"})
[realtime] Player joined: TesterAlpha (5fYsZHa_w)
[realtime] Player joined: TesterBeta (sohZuTEgg)
[realtime] Player left: sohZuTEgg (code=4000)
[realtime] Player left: 5fYsZHa_w (code=4000)
[realtime] WorldRoom disposed
```

#### Ảnh chụp kiểm thử 2 client kết nối cùng Room `world`
- File trong project: `docs/evidence/multiplayer-two-clients.png`
- Bản sao Downloads: `C:\Users\Admin\Downloads\task003a-multiplayer-2clients.png`

![Kiểm thử Multiplayer 2 client](evidence/multiplayer-two-clients.png)

---

### 3.5. Kiểm tra Shared Package (`packages/shared`) — **PASS**

- **Build output (`packages/shared/dist`):** Đầy đủ `index.js`, `index.d.ts`, `constants.js`, `constants.d.ts`, `types.js`, `types.d.ts` và source maps.
- **Xác minh import từ các workspace:**
  - `apps/api/src/index.ts` → import `API_ROUTES`, `DEFAULT_PORTS`, `GAME_NAME`, `PROTOCOL_VERSION`, `ApiErrorResponse`, `HealthResponse`, `InfoResponse` từ `@infinite-realm/shared`.
  - `apps/realtime/src/index.ts` → import `DEFAULT_PORTS`, `GAME_NAME`, `REALTIME_ROOM_NAME`, `REALTIME_STATUS_ROUTE`, `RealtimeStatusResponse` từ `@infinite-realm/shared`.
  - `apps/realtime/src/rooms/WorldRoom.ts` → import `WorldRoomOptions` từ `@infinite-realm/shared`.
  - `apps/web/src/App.tsx` → import `API_ROUTES`, `DEFAULT_PORTS`, `GAME_NAME`, `PROTOCOL_VERSION`, `REALTIME_ROOM_NAME` từ `@infinite-realm/shared`.
  - `apps/web/src/components/MultiplayerTestPanel.tsx` → import `DEFAULT_PORTS`, `REALTIME_ROOM_NAME`, `REALTIME_STATUS_ROUTE`, `PlayerStateDTO`, `RealtimeStatusResponse`, `WorldRoomOptions` từ `@infinite-realm/shared`.
- **Kiểm tra kiểu (`npm run typecheck`):** Exit code `0` trên toàn bộ 4 workspaces.

---

## 4. Lỗi còn tồn tại & Cảnh báo cần lưu ý

1. **Cảnh báo kích thước bundle frontend (Warning, không chặn chạy):** `dist/assets/index-*.js` ~`7.68 MB` (`1.74 MB` gzip) do import từ `@babylonjs/core`. Nên áp dụng tree-shaking / code splitting khi bước sang giai đoạn tối ưu.
2. **Lỗ hổng trong dependency trung gian (`npm audit`):** `18 vulnerabilities (2 low, 16 moderate)`. Chưa can thiệp để tránh breaking change ngoài phạm vi Task 003-A.
3. **Cảnh báo `npm warn install-scripts`:** `esbuild@0.28.2` và `msgpackr-extract@3.0.7` (không ảnh hưởng build/chạy hiện tại).
4. **Cảnh báo `.env` trên Colyseus:** Log khởi động hiện `optional .env file not found: .env.development, .env` vì hiện dùng cấu hình mặc định (chưa tạo `.env` chứa bí mật).
5. **Hạ tầng cơ sở dữ liệu (ngoài phạm vi Task 003-A):** PostgreSQL (thiếu `bin` + service), Redis (chưa cài), Docker (chưa cài), WSL2 (chưa bật Virtual Machine Platform) — đã ghi nhận từ Task 001.

---

## 5. Những hạng mục chưa kiểm thử

- **Tương tác chuột trực tiếp trong scene 3D** (xoay/zoom `ArcRotateCamera` trên canvas) — chưa thao tác kéo/cuộn thực tế trong bài test tự động.
- **Console warnings riêng lẻ trên trình duyệt** — môi trường browser test chỉ báo cáo console errors (0 lỗi), không xuất danh sách `console.warn` tách biệt.
- **Trường hợp lỗi 500 thực tế trên API** — chưa có endpoint cố tình throw runtime exception để đo phản hồi `500` (chỉ kiểm thử `404` và `400` JSON lỗi).
- **Kịch bản mất kết nối đột ngột (unconsented drop / reconnect)** và **tải cao (> 2 client / giới hạn `maxClients = 50`)** trên Colyseus.
- **Production preview (`vite preview`)** và **chạy chế độ watch (`npm run dev:api`, `npm run dev:realtime`)** dài hạn.
- **PostgreSQL / Prisma, Redis, Docker, Authentication, Gameplay** — nằm ngoài phạm vi Task 003 và chưa được triển khai.

---

## 6. Kết luận đề nghị nghiệm thu

| Hạng mục | Trạng thái | Bằng chứng |
| --- | --- | --- |
| Build & Typecheck (root + 4 workspaces) | **PASS** | Exit code `0` toàn bộ |
| Frontend + Babylon.js 3D Render | **PASS** | `Babylon.js Engine: READY`, ảnh chụp 3D thực tế, 0 console error |
| Backend API (`/api/health`, `/api/info`, 404, 400) | **PASS** | JSON thực tế đầy đủ |
| Multiplayer Colyseus (2 client join/sync/leave/dispose) | **PASS** | Output script + log server + ảnh chụp 2 client |
| Shared Package (`@infinite-realm/shared`) | **PASS** | Build `dist/` + import thành công ở cả 3 app + `typecheck` pass |

Đề nghị Game Director xem xét nghiệm thu **Task 003 / Task 003-A**. Đã dừng và chờ chỉ đạo cho bước tiếp theo.
