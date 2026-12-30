# Hướng dẫn chạy E2E

## 1. Chế độ mock (khuyến nghị khi phát triển & CI, không cần server thật)

Chế độ mock thay thế toàn bộ lệnh Tauri IPC trong trình duyệt bằng `window.__TAURI_MOCK_IMPL__`, không gọi AI server hay Facebook Graph thật.

Vì khối `webServer` trong `playwright.config.ts` đang được comment, bạn cần mở sẵn Vite dev server ở `http://127.0.0.1:1420`:

```bash
# Terminal 1: khởi chạy Vite dev server
npm run dev

# Terminal 2: chạy toàn bộ E2E mock (không cần đặt biến môi trường thủ công)
npm exec -- playwright test --config=playwright.e2e-mock.config.ts

# Hoặc chạy riêng 1 file spec:
npm exec -- playwright test --config=playwright.e2e-mock.config.ts e2e/library-image.spec.ts
```

## 2. Chế độ server thật

### Chạy server thật trước
```bash
# Server phải lắng tại http://127.0.0.1:20128/v1
curl -H "Authorization: Bearer $E2E_API_KEY" http://127.0.0.1:20128/v1/models
```

### Chạy E2E
```bash
# Cài tauri-driver (một lần)
cargo install tauri-driver

# Cài deps đã có @playwright/test
npm install

# Chạy Tauri + Playwright (cần 2 terminal hoặc dùng webServer)
# Terminal 1:
npm run tauri:dev

# Terminal 2 (đặt env, không commit key):
$env:E2E_API_KEY="sk-REPLACE_WITH_YOUR_KEY"
$env:E2E_BASE_URL="http://127.0.0.1:20128/v1"
npx playwright test
# hoặc
npm run e2e
```

## Lưu ý
- Ở chế độ server thật, tests skip tự động nếu `E2E_API_KEY` không set hoặc không chạy trong Tauri (`__TAURI_INTERNALS__` missing).
- Key không được commit, chỉ đọc từ env `E2E_API_KEY`.
- Server phải chạy trước khi test ở chế độ thật, nếu không sẽ fail `Không thể kết nối AI provider`.
