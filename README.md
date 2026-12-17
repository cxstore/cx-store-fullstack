# CX STORE v4.1 — Split Hosting (Neon DB + Render Admin/Backend + Vercel User Panel)

## Architecture
- **Neon PostgreSQL (Free)**: Stores users (Name, Email, hashed Password), site settings (all CMS sections + Top 3 Hero cards + YouTube/Instagram/Telegram links), categories, templates (with secret Google Drive download URLs), orders, and verified payment events.
- **Render (Free Web Service)**: Hosts the Node.js/Express Backend API (`/api/*`) **and** the protected **Admin Panel** at `https://your-backend.onrender.com/admin`.
- **Vercel (Free Static Hosting)**: Hosts the **User Panel / Storefront** (`vercel-frontend/`). Admin Panel routes (`#admin`, `/admin`) are blocked on Vercel so only you can access Admin on Render.

---

## Step-by-Step 100% Free Hosting Guide

### Step 1 — Neon PostgreSQL Database (Free)
1. Sign up free at [neon.tech](https://neon.tech) and create a project (`cx-store`).
2. Copy your **Connection String** (`postgresql://...?sslmode=require`).

### Step 2 — Deploy Backend API + Admin Panel on Render (Free)
1. Upload the root folder (`cx-store-fullstack/`) to a free **GitHub** repository.
2. Open [render.com](https://render.com) → **New +** → **Web Service** → connect your GitHub repo.
3. Settings:
   - **Instance Type**: `Free ($0/month)`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
4. Add **Environment Variables** in Render:
   - `NODE_ENV` = `production`
   - `DATABASE_URL` = your Neon PostgreSQL connection string
   - `APP_BASE_URL` = `https://your-service.onrender.com` (your Render URL, no trailing slash)
   - `FRONTEND_URL` = `https://your-store.vercel.app` (add/update this after Step 3!)
   - `ADMIN_EMAIL` = your admin email
   - `ADMIN_PASSWORD_HASH` = bcrypt hash from `npm run hash-password -- "YourStrongPassword"`
   - `JWT_SECRET` = any 32+ random characters
   - `DOWNLOAD_TOKEN_SECRET` = any 32+ random characters
   - `FAMGATEWAY_API_KEY` = your FamGateway v2.0 API key
5. Click **Deploy**. Your Admin Panel is now live at:
   `https://your-service.onrender.com/admin`

### Step 3 — Deploy User Panel (Storefront) on Vercel (Free)
1. Open `vercel-frontend/index.html` and replace `https://your-cx-store.onrender.com` with your real Render URL from Step 2.
2. Push the change to GitHub.
3. Open [vercel.com](https://vercel.com) → **Add New Project** → select the same GitHub repo.
4. Set **Root Directory** to `vercel-frontend` and click **Deploy**.
5. Copy your live Vercel URL (`https://your-store.vercel.app`) and paste it into Render's `FRONTEND_URL` environment variable, then redeploy Render.

### Step 4 — FamGateway Webhook Setup (UPI India Only)
1. Log in to your FamGateway dashboard (`https://famgateway.in`).
2. Set your **Webhook URL** to:
   `https://your-service.onrender.com/api/payments/webhook`
3. Flow when a customer buys with UPI India:
   - Click **Buy Now** → select **UPI (India Only)** → click **Proceed to UPI India Payment**.
   - Backend creates the order in Neon DB, calls FamGateway `POST /api/create-order`, and **auto-redirects directly to FamGateway's hosted checkout page**.
   - After payment, FamGateway redirects the user back to `https://your-store.vercel.app/#purchases` and sends the signed `X-FamGateway-Signature` webhook to Render, unlocking the secret Google Drive download link.
