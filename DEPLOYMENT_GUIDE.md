# AUREXA — Zero-Cost ($0/Month) Portfolio Deployment Guide

This guide documents the complete **$0/month** production deployment architecture for the **AUREXA Multi-Category E-Commerce Portfolio Platform** using **Render Free + Turso Free + Cloudinary Free**, with zero dependency on Render's temporary filesystem.

> [!IMPORTANT]
> **Demonstration Mode Policy:** AUREXA is configured as a public portfolio demonstration application. Checkout explicitly labels `Cash on Delivery (Demo)` and `Direct Bank Transfer (Demo)` as simulated workflows, disables live card collection, and never processes real payments.

---

## 1. Zero-Cost Architecture ($0 / Month)

```text
                        HTTPS (Automatic TLS + HSTS)
                  https://<your-app>.onrender.com
                                   │
                                   ▼
       ┌────────────────────────────────────────────────────────┐
       │   Render Free Web Service (Single Docker Container)    │
       │   Node.js 22 LTS + Express 5 + Built React 19 SPA      │
       │                                                        │
       │   • / , /shop , /cart , /checkout , /account/*         │
       │   • /admin/login , /admin/*     ──► Unified SPA        │
       │   • /images/*                   ──► Bundled Assets     │
       │   • /api/*                      ──► Express MVC APIs   │
       │   • Zero local disk state! (Stateless container)       │
       └──────────────┬─────────────────────────┬───────────────┘
                      │ libSQL (Hrana TLS)      │ Signed REST API
                      ▼                         ▼
       ┌─────────────────────────┐  ┌───────────────────────────┐
       │   Turso Free Cloud DB   │  │   Cloudinary Free CDN     │
       │   (SQLite / libSQL)     │  │   (Product & Avatar Img)  │
       │   5 GB • 500M reads/mo  │  │   25 credits/mo • $0/mo   │
       │   10M writes/mo • $0/mo │  │   HTTPS res.cloudinary    │
       └─────────────────────────┘  └───────────────────────────┘
```

### Why This Architecture Costs Strictly $0/Month With Zero Data Loss
1. **Render Free Web Service ($0/mo):** Hosts both the built React 19 frontend (`frontend/dist`) and Express 5 backend on **one single HTTPS domain** (`https://<your-app>.onrender.com`), keeping `HttpOnly; Secure; SameSite=Lax` cookies strictly first-party across Safari, Chrome, Firefox, and Brave.
2. **Turso Free ($0/mo):** Replaces local disk SQLite in production via `@libsql/client` (`TURSO_DATABASE_URL`), so Render's ephemeral filesystem never stores database rows. Every user, owner admin, product, category, order, coupon, review, and stock movement persists permanently in Turso.
3. **Cloudinary Free ($0/mo):** Product uploads (`POST /api/admin/upload`) and customer avatar uploads (`POST /api/auth/profile/avatar`) are magic-byte verified in memory (`multer.memoryStorage()`) and uploaded server-side via signed Cloudinary REST requests (`CLOUDINARY_API_SECRET` never leaves the server). Bundled catalog images (`/images/*.jpg`) are served directly from `frontend/dist/images/` using zero Cloudinary credits.

---

## 2. Free-Tier Limits, Cold Starts & Expected Monthly Cost

| Service | Plan | Monthly Cost | Free-Tier Limits | Key Limitations to Know |
|---|---|---|---|---|
| **Render** | Free Web Service | **\$0.00** | 750 free instance hours/month, 512 MB RAM, automatic HTTPS | **Spins down after 15 minutes of inactivity.** First visit after sleep takes **~45–60 seconds** (cold start), then responds normally. Ephemeral disk is wiped on restart (safely bypassed because DB is in Turso and uploads are in Cloudinary). |
| **Turso** | Free Starter | **\$0.00** | 5 GB storage, 500M row reads/month, 10M row writes/month, up to 100 databases | Hard free-tier limits with no surprise overage charges on free tier. |
| **Cloudinary** | Free Plan | **\$0.00** | 25 monthly credits (e.g. 1 GB storage + 10 GB bandwidth + 14k transformations), no credit card required | Soft monthly credit cap with warning notifications at ~90% usage; no automatic credit card billing. |
| **Total** | — | **\$0.00 / month** | Suitable for CV, GitHub, and recruiter demos | Expect ~50s initial wake-up if nobody visited for 15+ minutes. |

*(Optional Paid Upgrade Later: If you ever want 0-second always-on cold starts, `fly.toml` for Fly.io (~$3.35/mo) and `railway.json` for Railway Hobby ($5/mo) remain ready in this repository.)*

---

## 3. Required Production Environment Variables (Render Dashboard)

Set these inside **Render → Web Service → Environment** (never commit real values to Git):

| Variable | Value | Notes |
|---|---|---|
| `NODE_ENV` | `production` | Enables `Secure` cookies, HSTS, production error masking, strict `JWT_SECRET` check |
| `PORT` | `8080` | Container listening port |
| `TRUST_PROXY` | `1` | Trusts Render's TLS reverse proxy for accurate client IP rate limiting |
| `SERVE_FRONTEND` | `true` | Serves `frontend/dist` SPA for `/` and `/admin/*` on the same domain |
| `REQUIRE_TURSO` | `true` | Refuses to boot if `TURSO_DATABASE_URL` is missing (prevents accidental ephemeral SQLite) |
| `REQUIRE_CLOUD_UPLOADS` | `true` | Refuses local disk fallback if Cloudinary keys are missing (prevents ephemeral upload loss) |
| `JWT_SECRET` | *(Auto-generated 64+ hex)* | Required `>= 32` chars. Generate via `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"` |
| `FRONTEND_ORIGIN` | `https://<your-service>.onrender.com` | Exact HTTPS URL of your Render app (no trailing slash) |
| `TURSO_DATABASE_URL` | `libsql://<db-name>-<org>.turso.io` | Copied from Turso dashboard |
| `TURSO_AUTH_TOKEN` | `<turso-rw-token>` | Read/Write token created in Turso dashboard |
| `CLOUDINARY_CLOUD_NAME` | `<your-cloud-name>` | From Cloudinary Dashboard |
| `CLOUDINARY_API_KEY` | `<your-api-key>` | From Cloudinary Dashboard |
| `CLOUDINARY_API_SECRET` | `<your-api-secret>` | Server-side only; never exposed to browser |
| `CLOUDINARY_FOLDER` | `aurexa` | Organizes uploads under `aurexa/products` and `aurexa/avatars` |

---

## 4. Step-by-Step Zero-Cost Launch Guide

### Step A — Create Free Turso Database & Migrate Your Existing Local Data
1. Create a free account at [turso.tech](https://turso.tech) and create a database (e.g., `aurexa-demo`) in your nearest region.
2. Copy your **Database URL** (`libsql://...`) and generate a **Read & Write Auth Token**.
3. First create a verified local backup snapshot of your untouched local database (`backend/data/aurexa.db`):
   ```powershell
   cd backend
   npm run db:backup
   ```
4. Migrate all 17 tables (preserving your **personal owner administrator account**, 16 products, 7 categories, 5 orders, 3 promo codes, settings, and relationships) safely from a read-only `VACUUM INTO` snapshot to Turso:
   ```powershell
   $env:TURSO_DATABASE_URL="libsql://<your-db>-<your-org>.turso.io"
   $env:TURSO_AUTH_TOKEN="<your-turso-auth-token>"
   npm run db:migrate-turso
   ```
   The script automatically verifies row counts across all 17 tables and `0` foreign-key violations on Turso without modifying `backend/data/aurexa.db`.

### Step B — Create Free Cloudinary Account
1. Create a free account at [cloudinary.com](https://cloudinary.com) (no credit card required).
2. From the **Programmable Media Dashboard**, copy:
   - `Cloud Name`
   - `API Key`
   - `API Secret`

### Step C — Deploy on Render Free (`render.yaml`)
1. Push your committed repository to GitHub (verifying `.env`, `*.db*`, and `backups/` are excluded by `.gitignore`).
2. In [dashboard.render.com](https://dashboard.render.com), click **New + → Blueprint** and select your GitHub repository.
3. Render reads `render.yaml` (`plan: free`, `runtime: docker`, `/api/health`) and prompts you to enter the secret environment variables:
   - `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
   - `FRONTEND_ORIGIN` (set to your assigned `https://<your-service>.onrender.com` URL; update immediately once Render displays the service URL)
4. Wait ~3–5 minutes for the Docker multi-stage build to compile `frontend/dist` and start Express.

---

## 5. Backups & Troubleshooting

- **Local SQLite Backup:** Run `cd backend; npm run db:backup` anytime to create an integrity-verified `VACUUM INTO` snapshot in `backend/backups/` (git-ignored).
- **Turso Backups:** Export a logical SQL dump anytime via `turso db shell aurexa-demo .dump > backup.sql`, or re-run `npm run db:migrate-turso` from a verified local backup.
- **Cold Start Note for Recruiters:** Render Free sleeps after 15 minutes of inactivity. Consider noting in your GitHub README / CV link: *"Hosted on Render Free tier — first load may take ~45s to wake."*
- **Troubleshooting:**
  - `FATAL: TURSO_DATABASE_URL must be configured`: Verify `TURSO_DATABASE_URL` starts with `libsql://` and `TURSO_AUTH_TOKEN` is set in Render Environment.
  - `503 Cloud image storage (Cloudinary) is not configured`: Verify `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` are all set in Render Environment.
  - `403 Cross-origin request blocked by CORS policy`: Ensure `FRONTEND_ORIGIN` matches your exact `https://<service>.onrender.com` URL with no trailing slash.

---

## 6. Post-Deployment Verification Checklist

- [ ] `GET https://<service>.onrender.com/api/health` returns `200 OK` with `"database": "libsql (Turso Cloud)"`, `"uploadsStorage": "cloudinary"`, `"demoMode": true`.
- [ ] `GET https://<service>.onrender.com/aurexa.db` and `/.env` return `404`.
- [ ] Refreshing `/`, `/shop`, `/product/7`, `/cart`, `/checkout`, and `/admin/login` renders cleanly over HTTPS.
- [ ] Customer signup, login, cart, coupon `AUREXA10`, and **Demonstration Mode** checkout work end-to-end.
- [ ] Sign in at `/admin/login` with your personal owner admin account, upload a product image (confirming URL starts with `https://res.cloudinary.com/...`), and verify orders/products persist across a Render manual restart.
