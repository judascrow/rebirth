# Rebirth — เกมกระดานฟื้นฟูแผ่นดิน

เกมกระดานแนววางไทล์กลยุทธ์สำหรับผู้เล่น **2–4 คน** แบบ Real-time Multiplayer รองรับทั้งแผนที่ **สกอตแลนด์ (Scotland)** และ **ไอร์แลนด์ (Ireland)** พร้อมภาษาไทยทั้งระบบ

- **Tech Stack**: Bun + TypeScript + `Bun.serve` (WebSocket) + React + Vite + SVG Tabletop UI

---

## การเตรียมเครื่อง (Prerequisites)

- ติดตั้ง [Bun](https://bun.sh/) เวอร์ชัน `1.2+` (โปรเจกต์นี้ใช้ Bun โดยตรง ไม่ต้องใช้ Node.js / npm)

```bash
bun install
```

---

## การรันพัฒนาบนเครื่อง (Local Development)

รัน Backend และ Frontend แยกกันคนละ Terminal (Vite จะ proxy `/ws` และ `/api` ไปที่พอร์ต `3001` ให้อัตโนมัติ):

```bash
# Terminal 1: รันเซิร์ฟเวอร์ WebSocket + API (พอร์ต 3001)
bun run start

# Terminal 2: รัน Vite Dev Server (พอร์ต 5173)
bun run dev
```

เปิดเบราว์เซอร์ไปที่ `http://localhost:5173`

### คำสั่งตรวจสอบคุณภาพโค้ดและทดสอบ

```bash
bun run typecheck   # ตรวจสอบ TypeScript ทั้งโปรเจกต์
bun test            # รันชุดทดสอบทั้งหมด (shared + server)
bun run build       # สร้างไฟล์ Production ลงโฟลเดอร์ dist/
```

---

## การรันโหมด Production บนเครื่องเดียว

เมื่อ build แล้ว `server/index.ts` จะเสิร์ฟไฟล์จาก `dist/` พร้อม SPA fallback และ `/ws` ให้ครบในพอร์ตเดียว:

```bash
bun run build
bun run start
```

จากนั้นเปิด `http://localhost:3001` (ตรวจสอบสถานะเซิร์ฟเวอร์ได้ที่ `GET /api/health`)

---

## การเล่นกับเพื่อน (LAN & Cloudflare Tunnel)

### 1. เล่นในวง LAN เดียวกัน (Wi-Fi / Hotspot)

1. Build และรันเซิร์ฟเวอร์โหมด Production (หรือรัน `vite --host` ควบคู่กับ `bun run start`):
   ```bash
   bun run build
   bun run start
   ```
2. หา IP ของเครื่องที่รันเซิร์ฟเวอร์:
   - **Windows**: เปิด PowerShell/CMD แล้วพิมพ์ `ipconfig` (ดูค่า `IPv4 Address` เช่น `192.168.1.42`)
   - **macOS / Linux**: พิมพ์ `ip a` หรือ `ipconfig getifaddr en0`
3. ให้เพื่อนเปิดเบราว์เซอร์เข้า `http://<IP-ของเครื่อง>:3001` หรือกดปุ่ม **คัดลอกลิงก์เชิญ** ในห้องแล้วเปลี่ยน `localhost` เป็น IP ของเครื่อง

> หมายเหตุ: หากเพื่อนเข้าไม่ได้ ให้ตรวจสอบ Windows Firewall และอนุญาตพอร์ต `3001`

### 2. เล่นกับเพื่อนทางไกลด้วย Cloudflare Tunnel (ไม่ต้องตั้งค่า Router / Port Forward)

1. ติดตั้ง [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)
2. รันเซิร์ฟเวอร์โหมด Production ที่พอร์ต `3001`:
   ```bash
   bun run build
   bun run start
   ```
3. เปิด Tunnel ชั่วคราวชี้มาที่พอร์ต `3001`:
   ```bash
   cloudflared tunnel --url http://localhost:3001
   ```
4. นำลิงก์ `https://xxxx.trycloudflare.com` ที่ได้ส่งให้เพื่อนเปิดเล่นได้ทันที (รองรับ WebSocket `wss://` อัตโนมัติ)

---

## การ Deploy ขึ้น Cloud

### Netlify สำหรับ frontend

ใน Netlify ไปที่ **Project configuration → Developer settings → Continuous deployment**

1. เชื่อมไซต์กับ GitHub repository `judascrow/rebirth` และตั้ง production branch เป็น `main`
2. ตั้ง `VITE_WS_URL` ใน Environment variables ให้ใช้ได้ระหว่าง Builds โดยใส่ URL WebSocket แบบเต็มของเซิร์ฟเวอร์ Bun เช่น `wss://game.example.com/ws`
3. Trigger deploy ครั้งแรกจากหน้า Deploys หาก commit ถูก push ก่อนเชื่อม repository หรือตั้งตัวแปร หลังจากนั้นทุก push ไปที่ `main` จะ build และ deploy อัตโนมัติ

ไฟล์ `netlify.toml` กำหนดให้ Netlify รัน `bun run build` และ publish โฟลเดอร์ `dist` เมื่อแก้ `VITE_WS_URL` ให้ deploy ใหม่เพื่อให้ Vite อ่านค่าล่าสุดตอน build

เซิร์ฟเวอร์ Bun ต้องเปิดให้เชื่อมต่อผ่าน TLS และรองรับ WebSocket upgrade ที่ `/ws` เว็บไซต์ Netlify ใช้ HTTPS จึงต้องเชื่อมผ่าน `wss://` หากรัน frontend และ Bun จากโดเมนเดียวกัน เช่น Docker หรือ Vite dev proxy ให้เว้นค่านี้ไว้เพื่อใช้ `/ws` ของโดเมนหน้าเว็บอัตโนมัติ

โปรเจกต์รองรับการ Deploy แบบ Single-Server (Bun เสิร์ฟทั้งไฟล์ Static ใน `dist/` และ WebSocket `/ws` บนพอร์ต `PORT` หรือค่าเริ่มต้น `3001`)

### Docker

```bash
docker build -t rebirth-game .
docker run -p 3001:3001 -e PORT=3001 rebirth-game
```

### Railway

1. เชื่อมต่อ Repository เข้ากับ Railway (ระบบจะตรวจจับ `Dockerfile` หรือใช้ Nixpacks + Bun)
2. หากตั้งค่าแบบไม่ใช้ `Dockerfile`:
   - **Build Command**: `bun install && bun run build`
   - **Start Command**: `bun run start`
3. Railway จะส่งค่า `PORT` เข้ามาให้อัตโนมัติ และตรวจสอบสุขภาพได้ที่ `/api/health`

### Render

1. สร้าง **Web Service** ใหม่จาก Repository
2. เลือก Runtime เป็น **Docker** (แนะนำ — ใช้ `Dockerfile` ในโปรเจกต์ได้เลย) หรือตั้งค่า Native:
   - **Build Command**: `bun install && bun run build`
   - **Start Command**: `bun run start`
3. ตั้ง **Health Check Path** เป็น `/api/health`

### Fly.io

1. ติดตั้ง `flyctl` แล้วรัน `fly launch` (ใช้ `Dockerfile` ที่ให้มาในโปรเจกต์)
2. ตั้งค่า internal port ใน `fly.toml` ให้ตรงกับ `3001` (หรือตั้ง `PORT=8080` ใน `[env]`)
3. ตรวจสอบให้แน่ใจว่ามี health check ไปที่ `/api/health` จากนั้นรัน:
   ```bash
   fly deploy
   ```
