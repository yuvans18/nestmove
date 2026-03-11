# 🏠 NestMove — Full Stack Website

Relocation & Home Installation Service — Complete Frontend + Backend

---

## 📁 Project Structure

```
nestmove-backend/
├── server.js              ← Node.js Express API server
├── package.json           ← Dependencies
├── nestmove.db            ← SQLite database (auto-created on first run)
├── README.md
└── public/
    ├── index.html         ← Main website (frontend)
    └── admin.html         ← Admin dashboard
```

---

## 🚀 Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Start the server
```bash
npm start
# or for development with auto-reload:
npm run dev
```

### 3. Open in browser
| URL | Description |
|-----|-------------|
| http://localhost:3000 | Main website |
| http://localhost:3000/admin | Admin dashboard |

---

## 🔐 Admin Login

| Field | Value |
|-------|-------|
| Email | admin@nestmove.in |
| Password | admin123 |

> ⚠️ Change these credentials in production!

---

## 🔌 API Endpoints

### Public (no auth required)
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/quotes` | Submit quote request |
| POST | `/api/contact` | Send contact message |
| POST | `/api/subscribe` | Newsletter subscribe |
| POST | `/api/testimonials` | Submit review |
| GET | `/api/testimonials` | Get approved reviews |
| POST | `/api/auth/login` | Admin login |

### Protected (requires JWT Bearer token)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/quotes` | List all quotes |
| PATCH | `/api/quotes/:id` | Update quote status |
| GET | `/api/bookings` | List all bookings |
| POST | `/api/bookings` | Create booking |
| PATCH | `/api/bookings/:id` | Update booking |
| GET | `/api/contact` | List messages |
| PATCH | `/api/contact/:id/read` | Mark message read |
| PATCH | `/api/testimonials/:id/approve` | Approve review |
| GET | `/api/subscribers` | List subscribers |
| GET | `/api/stats` | Dashboard stats |

---

## 💾 Database Tables

- **users** — Admin accounts
- **quotes** — Customer quote requests (from website form)
- **bookings** — Confirmed move bookings
- **messages** — Contact form messages
- **testimonials** — Customer reviews (with approval system)
- **subscribers** — Newsletter emails

---

## ✨ Features

### Website (index.html)
- 🔴 **Live backend indicator** — shows "Live" or "Demo" status
- 📦 **Quote form** — submits to `/api/quotes` with validation
- ⭐ **Dynamic reviews** — loads from backend, falls back to demo data
- ✍️ **Review modal** — customers can submit reviews
- 📬 **Newsletter** — email subscription form
- 🎯 **Pricing modals** — quick quote from any pricing plan
- 🔔 **Toast notifications** — success/error feedback

### Admin Dashboard (admin.html)
- 🔐 **JWT authentication** — secure login
- 📊 **Stats overview** — quotes, bookings, messages, subscribers
- 📋 **Quote management** — view & update status (New → Contacted → Confirmed)
- 📅 **Booking management** — track move status
- ✉️ **Message inbox** — read customer messages
- ⭐ **Review moderation** — approve/reject reviews
- 📧 **Subscriber list** — manage newsletter list
- 🎭 **Demo mode** — works without backend (sample data shown)

---

## 🌐 Deployment

### Environment Variables
```bash
PORT=3000
JWT_SECRET=your_very_secure_secret_here
```

### Deploy to any Node.js host:
- **Railway**: `railway up`
- **Render**: Connect GitHub repo
- **Heroku**: `git push heroku main`
- **VPS**: `npm install && npm start` with PM2

---

## 📞 Support
Contact: hello@nestmove.in
