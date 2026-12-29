# INFINITE REALM ONLINE

Dự án MMORPG 3D Anime Fantasy chạy trực tiếp trên trình duyệt, xây dựng theo kiến trúc monorepo với frontend 3D (Babylon.js), backend API (Express), máy chủ realtime (Colyseus) và hạ tầng dữ liệu (PostgreSQL + Prisma, Redis).

> **Trạng thái hiện tại:** Task 001 (Audit môi trường) và Task 002 (Khởi tạo project & cấu trúc kiến trúc) đã hoàn thành. Task 003 (Khởi tạo nền tảng kỹ thuật) đã dựng xong 4 workspaces (`web`, `api`, `realtime`, `shared`), cài dependencies, build thành công và chạy kiểm thử các dịch vụ. **Chưa triển khai gameplay, chưa có nhân vật/bản đồ chính thức, chưa cấu hình PostgreSQL/Redis/Docker.**

---

## 1. Giới thiệu dự án

**INFINITE REALM ONLINE** là một tựa game MMORPG 3D phong cách Anime Fantasy vận hành trên nền tảng web. Người chơi truy cập trực tiếp qua trình duyệt, khám phá thế giới mở, chiến đấu theo thời gian thực và tương tác nhiều người trong cùng một thế giới ảo.

## 2. Mục tiêu game

- Trải nghiệm MMORPG 3D Anime Fantasy mượt mà trên trình duyệt, không cần cài đặt.
- Thế giới 3D mở với nhân vật, kỹ năng, quái vật và hoạt động cộng đồng.
- Đồng bộ trạng thái nhiều người chơi theo thời gian thực qua WebSocket/Colyseus.
- Hệ thống tài khoản, nhân vật, vật phẩm, tiến trình và dữ liệu bền vững trên PostgreSQL.
- Kiến trúc monorepo mở rộng được, tách biệt rõ frontend, backend API, realtime server và gói dùng chung.

## 3. Công nghệ sử dụng

| Thành phần | Công nghệ |
| --- | --- |
| Frontend | React + TypeScript + Vite |
| 3D Engine | Babylon.js |
| State Management | Zustand |
| Backend API | Node.js + TypeScript + Express |
| Multiplayer | Colyseus + WebSocket |
| Database | PostgreSQL + Prisma |
| Cache / Pub-Sub | Redis |
| Package Manager | npm (npm workspaces) |
| Version Control | Git |

## 4. Cấu trúc thư mục

```text
INFINITE-REALM-ONLINE/
├── apps/
│   ├── web/                  # Frontend React + Vite + Babylon.js + Zustand
│   ├── api/                  # Backend REST API (Express + Prisma)
│   └── realtime/             # Multiplayer server (Colyseus + WebSocket)
├── packages/
│   └── shared/               # Types, DTOs, hằng số dùng chung
├── infrastructure/
│   ├── docker/               # Cấu hình Docker (dự kiến)
│   └── database/             # Schema, migration, seed (dự kiến)
├── docs/
│   ├── PROJECT_AUDIT.md      # Báo cáo kiểm tra môi trường (Task 001)
│   ├── GAME_DESIGN_DOCUMENT.md
│   ├── TECHNICAL_ARCHITECTURE.md
│   └── DEVELOPMENT_STATUS.md
├── scripts/                  # Script tiện ích phát triển / vận hành
├── .gitignore
├── .env.example
├── package.json              # Root package.json (npm workspaces)
├── tsconfig.json             # TypeScript base config dùng chung
└── README.md
```

## 5. Hướng dẫn phát triển

### Yêu cầu môi trường
- Node.js >= 20 (hiện tại: v24.22.1)
- npm >= 10 (hiện tại: 11.19.1)
- Git
- PostgreSQL (port `5432`) — dự kiến cho các task sau
- Redis (port `6379`) — dự kiến cho các task sau

### Cài đặt & chạy
1. Cài dependencies tại thư mục gốc:
   ```bash
   npm install
   ```
2. Sao chép cấu hình môi trường (không commit `.env`):
   ```bash
   cp .env.example .env
   ```
3. Chạy từng dịch vụ (mỗi lệnh ở một terminal riêng):
   ```bash
   npm run dev:api        # http://localhost:3001
   npm run dev:realtime   # ws://localhost:2567
   npm run dev:web        # http://localhost:5173
   ```
4. Build & kiểm tra kiểu:
   ```bash
   npm run typecheck
   npm run build
   ```

### Endpoint kiểm tra nhanh
- API: `GET http://localhost:3001/api/health`, `GET http://localhost:3001/api/info`
- Realtime: `GET http://localhost:2567/health`, room Colyseus `world`
- Web: `http://localhost:5173` (trang khởi đầu + scene Babylon.js thử nghiệm)

### Cổng dịch vụ quy ước

| Dịch vụ | Cổng |
| --- | --- |
| Backend API | `3001` |
| Frontend Web | `5173` |
| Realtime / Colyseus | `2567` |
| PostgreSQL | `5432` |
| Redis | `6379` |

## 6. Tài liệu liên quan

- [docs/PROJECT_AUDIT.md](docs/PROJECT_AUDIT.md) — Báo cáo kiểm tra môi trường (Task 001)
- [docs/TECHNICAL_ARCHITECTURE.md](docs/TECHNICAL_ARCHITECTURE.md) — Kiến trúc kỹ thuật
- [docs/GAME_DESIGN_DOCUMENT.md](docs/GAME_DESIGN_DOCUMENT.md) — Tài liệu thiết kế game (khung ban đầu)
- [docs/DEVELOPMENT_STATUS.md](docs/DEVELOPMENT_STATUS.md) — Trạng thái phát triển
