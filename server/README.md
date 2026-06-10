# BlockLib — Express Backend

## Stack
- **Express.js** — HTTP server
- **Firebase Admin SDK** — privileged Firestore access (bypasses security rules)
- **PDFKit** — server-side PDF generation
- **Nodemailer** — email delivery

## Setup

### 1. Install dependencies
```bash
cd server
npm install
```

### 2. Configure environment
```bash
cp .env.example .env
```
Fill in `.env`:
- **Firebase credentials** — go to Firebase Console → Project Settings → Service Accounts → Generate New Private Key. Copy the values into `.env`.
- **SMTP credentials** — use a Gmail App Password (not your real password). See: https://support.google.com/accounts/answer/185833

### 3. Run the server
```bash
# Development (auto-restarts on file changes)
npm run dev

# Production
npm start
```
Server runs on **http://localhost:4000**

---

## API Routes

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/api/health` | Health check |
| GET | `/api/books` | List all books |
| GET | `/api/books/:id` | Get one book |
| POST | `/api/books` | Add a book |
| PATCH | `/api/books/:id` | Update a book |
| DELETE | `/api/books/:id` | Delete a book |
| GET | `/api/receipts/:receiptId` | Get receipt data |
| GET | `/api/receipts/:receiptId/pdf` | Download receipt as PDF |
| POST | `/api/email/send-receipt` | Email a receipt |

### Email receipt body
```json
{
  "receiptId": "RCP-xxx-1234567890",
  "toEmail": "borrower@example.com"
}
```

---

## Running both frontend and backend

Open **two terminals**:

```bash
# Terminal 1 — frontend
npm run dev        (from project root)

# Terminal 2 — backend
cd server
npm run dev
```

The Vite dev server proxies all `/api/*` requests to `http://localhost:4000` automatically.
