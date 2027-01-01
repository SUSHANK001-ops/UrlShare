# UrlShare

Share any file instantly with just a URL. Upload files, get a short link and QR code, and let anyone download — no sign-up required.

**Live:** [urlshare.sushanka.com.np](https://urlshare.sushanka.com.np)

---

## Features

- **Multi-file upload** — Upload multiple files at once (up to 1 GB per share, 1 GB per file)
- **Short share links** — Get an 8-character short code URL for easy sharing
- **QR code** — Scannable QR code generated for every share link
- **Auto-delete** — Choose when files expire: 10 min, 30 min, 1 hour, 6 hours, 12 hours, or 24 hours. Files are permanently deleted from storage at expiry.
- **Password protection** — Optional password on any share
- **Direct download page** — Recipients see all shared files and can download individually or all at once
- **Storage guard** — Uploads stop with a clear error when the 9.5 GB storage pool is full
- **Copy to clipboard** — One-click link copying
- **Responsive UI** — Works on desktop, tablet, and mobile
- **Cloud storage** — Files stored on Cloudflare R2 (S3-compatible), streamed in and out with multipart uploads

---

## Tech Stack

| Layer    | Technology                                       |
| -------- | ------------------------------------------------ |
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS 4 |
| Backend  | Express 5, Node.js                               |
| Database | PostgreSQL (Sequelize ORM)                       |
| Storage  | Cloudflare R2 (AWS SDK v3, multipart streaming)  |
| Icons    | Lucide React                                     |
| QR Code  | qrcode.react                                     |

---

## Project Structure

```
UrlShare/
├── client/                     # Next.js frontend
│   ├── app/
│   │   ├── layout.tsx          # Root layout
│   │   ├── page.tsx            # Home page
│   │   └── d/[shortCode]/
│   │       └── page.tsx        # Download page (via short link)
│   ├── Components/
│   │   ├── Home.tsx            # App shell: header, tabs, footer
│   │   ├── Uploder.tsx         # Upload UI: drag & drop, options, QR result
│   │   └── Downloader.tsx      # Download UI with code/URL input
│   ├── lib/
│   │   └── utils.tsx           # Formatting + file-type icons
│   └── services/
│       ├── api.ts              # Axios client
│       ├── uploadService.ts    # Upload API call
│       └── downloadService.ts  # Download + storage-status API calls
│
└── Server/                     # Express backend
    ├── server.js               # Entry point
    └── src/
        ├── config/
        │   ├── db.js           # Sequelize + PostgreSQL connection
        │   └── r2.js           # Cloudflare R2 S3 client + limits
        ├── controller/
        │   ├── uploadController.js
        │   └── downloadController.js
        ├── middleware/
        │   └── uploadMulter.js # Streaming R2 storage engine + capacity guard
        ├── models/
        │   └── shareModel.js   # Share + ShareFile models
        ├── routes/
        │   ├── uploadRoute.js
        │   └── downloadRouter.js
        └── services/
            ├── shareCleanupService.js   # Expiry sweep: deletes R2 objects + rows
            └── storageUsageService.js   # 9.5 GB storage accounting
```

---

## Getting Started

### Prerequisites

- Node.js 18+
- PostgreSQL database (e.g., Neon)
- Cloudflare R2 bucket + API token

### 1. Clone the repo

```bash
git clone https://github.com/your-username/UrlShare.git
cd UrlShare
```

### 2. Setup the server

```bash
cd Server
npm install
```

Create a `.env` file in `Server/` (see `.env.example`):

```env
PORT=5000
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DB_NAME?sslmode=require

R2_ACCOUNT_ID=your_cloudflare_account_id
R2_ACCESS_KEY_ID=your_r2_access_key_id
R2_SECRET_ACCESS_KEY=your_r2_secret_access_key
R2_BUCKET_NAME=your_bucket_name

CLIENT_URL=http://localhost:3000
```

Start the server:

```bash
npm start
```

### 3. Setup the client

```bash
cd client
npm install
```

Create a `.env.local` file in `client/`:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api
```

Start the dev server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## API Endpoints

| Method | Endpoint                             | Description                          |
| ------ | ------------------------------------ | ------------------------------------ |
| POST   | `/api/upload`                        | Upload files and create a share      |
| GET    | `/api/download/:shortCode`           | Get share info (file list, stats)    |
| GET    | `/api/download/:shortCode/file/:id`  | Download a specific file             |
| GET    | `/api/storage/status`                | Storage usage vs the 9.5 GB cap      |
| GET    | `/d/:shortCode`                      | Redirect to client download page     |

---

## How It Works

1. **Upload** — Drop files, pick an expiry time, optionally set a password. Files stream directly into R2 as multipart uploads (no buffering on the server).
2. **Storage cap** — If the R2 bucket is at its 9.5 GB limit, uploads are rejected with a clear error until space frees up.
3. **Share** — Copy the generated short link or scan the QR code.
4. **Download** — Open the link, see all files, download individually or all at once. Files stream from R2 through the server, so the bucket stays private.
5. **Expiry** — When the timer ends, objects are permanently deleted from R2 and their rows from PostgreSQL. A periodic sweep (every 60s) is the backstop if the server restarts.

---

## License

MIT

---

Made by [Sushank](https://sushanka.com.np)
