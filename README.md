# AutoQuest Discord Bot

SOURCE CODE BOT DISCORD AUTO QUEST GAY.

Source được PUBLIC và miễn phí 100% tuyệt đối không trao đổi/buôn bán dưới mọi hình thức hoặc bạn bị gay
---

## Tính năng hỗ trợ

- **Xem video:** `WATCH_VIDEO`, `WATCH_VIDEO_ON_MOBILE`
- **Chơi game PC:** `PLAY_ON_DESKTOP`
- **Hoạt động & Stream Discord:** `PLAY_ACTIVITY`, `STREAM_ON_DESKTOP`
- **Hoạt động nhúng (Activity):** `ACHIEVEMENT_IN_ACTIVITY`, `LAUNCH_ACTIVITY`
- Tự động đăng ký (enroll), chạy song song nhiều quest, cập nhật tiến độ trực tiếp qua DM/kênh và tự động nhận thưởng (claim reward).
- Hỗ trợ nút **HỦY QUEST** giữa chừng và kênh log riêng cho từng server (lưu cache trong RAM).

## Cấu trúc thư mục

```text
autoquest-discord-bot/
├── bot.js
├── package.json
├── .env
├── README.md
└── quests/
    ├── Video.js
    ├── game1.js
    └── game2.js
```

## Yêu cầu hệ thống

- Node.js **v18+** (khuyến nghị v20+)
- Token Bot Discord (tạo tại [Discord Developer Portal](https://discord.com/developers/applications))

## Cài đặt & Khởi chạy

1. Cài đặt thư viện:
   ```bash
   npm install
   ```
2. Mở file `.env` và điền Bot Token:
   ```env
   DISCORD_BOT_TOKEN=YOUR_BOT_TOKEN
   QUEST_CONCURRENCY=4
   ```
3. Chạy bot:
   ```bash
   npm start
   ```

## Danh sách lệnh

| Lệnh | Quyền hạn | Chức năng |
| --- | --- | --- |
| `/quest` | Mọi người | Mở hộp thoại nhập User Token và tự động làm toàn bộ quest hiện có |
| `/logquest` | Chủ server | Đặt kênh hiện tại làm kênh nhận log khi hoàn thành quest |
| `?logquest` | Chủ server | Lệnh prefix tương đương `/logquest` (cần bật Message Content Intent) |

## Thông tin tác giả

- **Make by:** `vtloveem.xyz`
- **Discord:** `vtloveem.xyz`
- **NẾU BẠN SKID SOURCE VỀ ĐỂ SHARE THÌ PLS CRE HOẶC BẠN SẼ BỊ GAY**
