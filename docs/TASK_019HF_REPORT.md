# TASK 019-HF REPORT — ATMOSPHERE TRANSITION & INDOOR WEATHER INTEGRATION

- **Project:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Branch:** `main`
- **Baseline Commit:** `01afbec2074f5942df6c2c72c2afa9d79bd27e27` (Task 019-H)
- **Status:** **Chờ Game Director nghiệm thu** (không tự đánh dấu Accepted; chưa triển khai Task 020 / Floor 2–100)
- **Evidence Folder:** `docs/evidence/task019hf/`

---

## 1. Root Cause của từng lỗi trong Task 019-H

1. **Nhảy ánh sáng tức thời khi gọi `setTimeOfDay()`:**
   - `AtmosphereWorldBuilder.setTimeOfDay()` gọi trực tiếp `this.lighting.applyImmediate(this.activeBiome, mods)` (`rate = 1.0`) và `WorldLightingManager` chỉ giữ 1 biến `timeOfDay` duy nhất. Hệ quả là cường độ đèn, hướng mặt trời, `shadowGenerator.darkness`, màu sương và vòm trời nhảy trong 1 frame duy nhất.
2. **Nhảy thời tiết tức thời khi gọi `setWeather()`:**
   - `AtmosphereWorldBuilder.setWeather()` gọi `applyImmediate()` và `WeatherManager.updateForBiome()` trả về object `WEATHER_PRESETS[activeWeather]` tĩnh không nội suy, khiến `rainIntensity`, `fogMultiplier`, `windStrength`, `cloudOpacity`, `sunDimFactor`, `skyDesaturation` và tốc độ phát hạt mưa bật/tắt đột ngột.
3. **Vòm trời & đĩa mặt trời/trăng chuyển bậc cứng:**
   - `SkyAtmosphereManager` dùng khóa chuỗi `weather.weather` rời rạc và nhánh cứng `if (daylight < 0.25)` cho màu đĩa mặt trời/trăng.
4. **Phân bổ `new Color4(...)` mỗi frame trong `WorldLightingManager`:**
   - Thay thế bằng `this.scene.clearColor.set(...)` để giảm rác GC mỗi frame.
5. **Indoor Weather Suppression chưa được tích hợp lên runtime:**
   - `WeatherManager.setIndoorOverride()` đã có nội bộ nhưng chưa được expose trên `AtmosphereWorldBuilder`, `WorldManager` và `GameEngine`, đồng thời `EnvironmentalParticleManager` chưa nhận cờ `allowOutdoorWeather` động từ `WeatherManager`.

---

## 2. Danh sách File đã thay đổi / bổ sung

| File | Thay đổi chính |
| --- | --- |
| `apps/web/src/game/environment/atmosphere/AtmosphereTypes.ts` | Mở rộng `AtmosphereStats` với `currentTimeOfDay`, `requestedWeather`, `indoorOverride`, `rainEmitRate`, `sunLightIntensity`, `hemiLightIntensity`, `weatherModifiers` (giữ nguyên toàn bộ trường cũ) |
| `apps/web/src/game/environment/atmosphere/WorldLightingManager.ts` | Tách `currentTimeOfDay` & `targetTimeOfDay`, nội suy ngắn nhất trên vòng 24h bằng hàm mũ độc lập FPS (`1 - Math.exp(-4.0 * dt)`), nội suy mượt `currentSunDirection` & `shadowGenerator.darkness`, bỏ `new Color4(...)` mỗi frame |
| `apps/web/src/game/environment/atmosphere/WeatherManager.ts` | Thêm bộ `currentModifiers` nội suy độc lập FPS (`1 - Math.exp(-3.2 * dt)`) cho cả 6 thông số thời tiết, làm sạch residual `< 0.0005`, hỗ trợ `setIndoorOverride()` giữ nguyên `requestedWeather` và ngắt ngay `rainIntensity = 0` khi vào indoor |
| `apps/web/src/game/environment/atmosphere/SkyAtmosphereManager.ts` | Đổi khóa vẽ lại `skyTex` sang bộ lượng tử hóa `daylight`/`sunset`/`weather.skyDesaturation` (cập nhật in-place trên đúng 1 `DynamicTexture`, 0 texture/mesh mới mỗi frame) và nội suy mượt màu đĩa mặt trời/mặt trăng |
| `apps/web/src/game/environment/atmosphere/EnvironmentalParticleManager.ts` | Nhận `allowOutdoorWeather` động, crossfade mượt `pollen`/`fireflies`/`leaves` theo `rainIntensity`, thêm `getRainEmitRate()` |
| `apps/web/src/game/environment/atmosphere/AtmosphereWorldBuilder.ts` | Bỏ `applyImmediate()` khỏi `setTimeOfDay()` và `setWeather()`; truyền `dt` thực tế vào `weather.update()` và `lighting.update()`; thêm `setIndoorOverride(isIndoor)`, `isIndoorOverride()`, `getRequestedWeather()` |
| `apps/web/src/game/world/WorldManager.ts` | Thêm `setAtmosphereIndoorOverride(isIndoor)` và `isAtmosphereIndoorOverride()` sẵn sàng cho hệ thống map/zone/interior runtime |
| `apps/web/src/game/engine/GameEngine.ts` | Expose `setAtmosphereIndoorOverride(isIndoor)` và `isAtmosphereIndoorOverride()` |
| `scripts/verify-task019hf-unit.mjs` | Bộ 8 unit test chuyên biệt Task 019-HF (`HF01–HF08`) |
| `scripts/verify-task019hf-browser.mjs` | Bộ 6 browser test đa mốc thời gian + indoor API + 20-cycle post-GC + benchmark (`HFB01–HFB06`) |

---

## 3. API Runtime mới (Indoor Weather Integration)

- `GameEngine.setAtmosphereIndoorOverride(isIndoor: boolean): boolean`
- `GameEngine.isAtmosphereIndoorOverride(): boolean`
- `WorldManager.setAtmosphereIndoorOverride(isIndoor: boolean): boolean`
- `WorldManager.isAtmosphereIndoorOverride(): boolean`
- `AtmosphereWorldBuilder.setIndoorOverride(isIndoor: boolean): WeatherType`
- `AtmosphereWorldBuilder.isIndoorOverride(): boolean`
- `AtmosphereWorldBuilder.getRequestedWeather(): WeatherType`

Hành vi được bảo đảm:
- Khi `isIndoor = true`: ngắt ngay lập tức `rainEmitRate = 0` và chuyển `activeWeather = "CLEAR"`, **giữ nguyên `requestedWeather`**, không tạo thêm lights.
- Khi `isIndoor = false`: khôi phục `activeWeather = requestedWeather` và nội suy mượt hiệu ứng thời tiết ngoài trời trở lại.
- Trong Dungeon (`dungeon_aethelgard_ruins`): luôn chặn tuyệt đối outdoor weather & sky dome bất kể `indoorOverride`.

---

## 4. Kết quả Unit Tests & Browser Tests

### 4.1 Unit Tests (`scripts/verify-task019hf-unit.mjs` — **8/8 PASS**)
- `HF01`: Day→Night (`13.50 → 19.19 → 22.50`, `sun 1.24 → 1.05 → 0.42`) và Night→Day (`16.81 → 13.50`) nội suy mượt, 0 nhảy tức thời.
- `HF02`: `CLEAR → HEAVY_RAIN` nội suy mượt đủ 6 thông số (`rain 0.00 → 0.55 → 1.00`, `fog 1.41 → 1.75`, `desat 0.30 → 0.55`).
- `HF03`: `HEAVY_RAIN → CLEAR` hạ mượt về đúng `rain = 0`, `fog = 1`, `desat = 0` (0 trạng thái thừa).
- `HF04`: `HEAVY_RAIN → FOG` hạ mượt mưa `0.45 → 0` đồng thời nâng `fogMultiplier` `2.08 → 2.35`.
- `HF05`: Độc lập FPS giữa **10 FPS, 60 FPS và 120 FPS** trong cùng `0.5s`: `clockDiff = 0.00000`, `rainDiff = 0.00000`, `fogDiff = 0.00000`.
- `HF06`: Indoor override ON → `rain = 0`, `active = CLEAR`, `req = HEAVY_RAIN`; OFF → khôi phục `HEAVY_RAIN` mượt (`0.55 → 1.0`).
- `HF07`: Dungeon chặn tuyệt đối outdoor weather kể cả khi `indoorOverride = false`.
- `HF08`: `0` circular imports across 9 atmosphere modules.

### 4.2 Browser Tests (`scripts/verify-task019hf-browser.mjs` — **6/6 PASS**)
- `HFB01` (Day→Night đa mốc `t0 / 160ms / 420ms / 1520ms`):
  - `t0_before`: `clock = 13.5`, `sunLightIntensity = 1.24`
  - `t0_immediate` (ngay sau `setAtmosphereTimeOfDay(22.5)`): `clock = 13.5`, `sunLightIntensity = 1.24` (**0 nhảy tức thời**)
  - `t160_mid` (hoàng hôn): `clock = 18.063`, `sunLightIntensity = 1.1931`
  - `t420_late`: `clock = 22.086`, `sunLightIntensity = 0.4983`
  - `t1520_settled`: `clock = 22.496`, `sunLightIntensity = 0.4208`, `meshes = 1187/1187`, `textures = 68/68`, `lights = 2`
- `HFB02` (`CLEAR → HEAVY_RAIN → FOG → CLEAR`):
  - `rainIntensity`: `0.00 → 0.53 → 1.00 → (FOG mid 0.48 → 0.00) → 0.00`
  - `fogDensity`: `0.0021 → 0.00365 → 0.00489 → 0.00221`, `textures = 68/68`, `meshes = 1187/1187`
- `HFB03` (Indoor Override API):
  - Trước vào nhà (`HEAVY_RAIN`): `rainEmitRate = 206`
  - Bật `setAtmosphereIndoorOverride(true)`: `rainEmitRate = 0`, `weather = "CLEAR"`, `requestedWeather = "HEAVY_RAIN"`, `lights = 2`
  - Tắt `setAtmosphereIndoorOverride(false)`: `weather = "HEAVY_RAIN"`, `rainEmitRate = 206`
- `HFB04`: Dungeon `applied = "CLEAR"`, `skyMeshes = 0`, `rainEmitRate = 0`, `lights = 2`.
- `HFB05`: 20 chu kỳ Floor 1 ↔ Dungeon (Post-GC): `0` leaks, heap `+3.28 MB`.
- `HFB06`: `0` console errors, `0` page errors.

---

## 5. Evidence Screenshots (`docs/evidence/task019hf/`)

1. `01_transition_day_start.png` — Sanctuary Plaza ban ngày (`13.5h`, trước chuyển đổi).
2. `02_transition_dusk_mid.png` — Trạng thái hoàng hôn trung gian (`18.063h`, `sun = 1.1931`) khi chuyển mượt Day → Night.
3. `03_transition_night_end.png` — Trạng thái đêm ổn định (`22.496h`, `sun = 0.4208`).
4. `04_weather_rain_mid.png` — Chuyển mượt `CLEAR → HEAVY_RAIN` tại thời điểm giữa (`rainIntensity = 0.53`, `rainEmitRate = 112`).
5. `05_weather_fog_settled.png` — Chuyển mượt `HEAVY_RAIN → FOG` (mưa tắt `0`, sương dày `0.00489`).
6. `06_indoor_override_suppressed.png` — `setAtmosphereIndoorOverride(true)` trong lúc `requestedWeather = "HEAVY_RAIN"` (`rainEmitRate = 0`).
7. `unit-results.json` & `browser-results.json` — Log số liệu chi tiết từng mốc thời gian.

---

## 6. Resource Lifecycle (20 chu kỳ Floor 1 ↔ Dungeon, Post-GC)

| Metric | Before 20 Cycles | After 20 Cycles | Delta |
| --- | ---: | ---: | ---: |
| Meshes | 1,187 | 1,187 | **0** |
| Geometries | 517 | 517 | **0** |
| Materials | 203 | 203 | **0** |
| Textures | 68 | 68 | **0** |
| Lights | 2 | 2 | **0** |
| ParticleSystems | 6 | 6 | **0** |
| Colliders (Platforms / Boxes / Cylinders) | 5 / 149 / 129 | 5 / 149 / 129 | **0 / 0 / 0** |
| JS Heap (Post-GC) | 192.49 MB | 195.77 MB | **+3.28 MB** |

---

## 7. Performance Comparison (Task 019-H Baseline vs Task 019-HF)

- **GPU thực tế:** `ANGLE (Intel, Intel(R) UHD Graphics (0x0000468B) Direct3D11 vs_5_0 ps_5_0, D3D11)` · `1366×768` · **Strict 1P**

| Scenario | Baseline 019-H (FPS Avg) | Task 019-HF (FPS Avg) | Delta | Lights | Meshes | Textures |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **City Day** | 46.4 | **57.3** | +10.9 | 2 | 1,187 | 68 |
| **City Night** | 50.9 | **54.4** | +3.5 | 2 | 1,187 | 68 |
| **Rain** | 75.6 | **80.7** | +5.1 | 2 | 1,187 | 68 |
| **Fog** | 77.4 | **81.8** | +4.4 | 2 | 1,187 | 68 |
| **Full Floor 1** | 59.5 | **83.3** | +23.8 | 2 | 1,187 | 68 |

---

## 8. Regression Suite (21/21 Suites — 193/193 Assertions PASS)

- Task 019-HF Unit (`8/8`) & Browser (`6/6`)
- Task 019-H Unit (`6/6`) & Browser (`6/6`)
- Task 019-G Foliage (`8/8`), Browser (`5/5`), G-HF 4-Biome Walkthrough (`4/4`)
- Task 019-F City (`8/8`), F-HF (`5/5`), Browser (`7/7`)
- Task 019-E Terrain (`12/12`), E-HF Unit (`4/4`), E-HF Browser (`5/5`), E Browser (`7/7`)
- Task 012–013 (`6/6`), Task 015-A (`9/9`), Task 017 (`23/23`), Task 018 (`35/35`)
- Task 019-B (`14/14`), Task 019-B-P (`6/6`), Task 019-C-HF (`9/9`)

---

## 9. Graphify, Build & Typecheck

- **Graphify (`graphify update . --no-cluster`):** `5,024` nodes, `13,269` edges, **`0` circular imports**.
- **Luồng phụ thuộc API mới (1 chiều sạch):** `GameEngine.setAtmosphereIndoorOverride` → `WorldManager.setAtmosphereIndoorOverride` → `AtmosphereWorldBuilder.setIndoorOverride` → `WeatherManager.setIndoorOverride` + `EnvironmentalParticleManager.update`.
- **`npm run typecheck`:** 5/5 workspaces PASS.
- **`npm run build`:** 5/5 workspaces PASS (`vite build` in `1.85s`).

---

## 10. Known Limitations

1. Trigger tự động gọi `setAtmosphereIndoorOverride(true/false)` khi bước qua cửa công trình nội thất chưa được gắn vì hệ thống Interior/Building-Entry runtime chưa thuộc phạm vi Task 019-HF (chỉ cung cấp interface runtime sạch và sẵn sàng tích hợp).
2. Tốc độ chuyển đổi Day/Night (`k = 4.0`) và Weather (`k = 3.2`) hiện đang dùng hằng số mượt ~1–1.5 giây để phục vụ chuyển đổi thời gian thực và kiểm thử tự động; có thể cấu hình theo từng Floor trong các giai đoạn sau.
