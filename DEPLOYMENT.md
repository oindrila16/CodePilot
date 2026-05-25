# Deployment Guide

Deploy **online-code-editor** with:

- **Frontend** — static React build (Vercel, Netlify, or Render Static)
- **Backend** — Node.js API (Render or Railway)
- **Database** — MongoDB Atlas (free tier works)

---

## Prerequisites

1. [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) cluster  
2. GitHub repo with this project pushed  
3. Accounts on [Render](https://render.com) and/or [Railway](https://railway.app)  
4. (Optional) Docker — only if you use `CODE_EXECUTION_MODE=docker` on the server  

---

## Step 1: MongoDB Atlas

1. Create a free cluster at [cloud.mongodb.com](https://cloud.mongodb.com).  
2. **Database Access** → add a database user (username + password).  
3. **Network Access** → allow `0.0.0.0/0` (or restrict to your host IPs in production).  
4. **Connect** → **Drivers** → copy the connection string, e.g.:

   ```
   mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
   ```

5. Append a database name if needed:

   ```
   mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/online-code-editor?retryWrites=true&w=majority
   ```

Save this as `MONGODB_URI`.

---

## Step 2: Deploy the backend

### Option A — Render (Web Service)

1. [Render Dashboard](https://dashboard.render.com) → **New +** → **Web Service**.  
2. Connect your GitHub repository.  
3. Settings:

   | Field | Value |
   | ----- | ----- |
   | **Root Directory** | `backend` |
   | **Runtime** | Node |
   | **Build Command** | `npm install` |
   | **Start Command** | `npm start` |
   | **Health Check Path** | `/api/health` |

4. **Environment Variables** (Environment tab):

   | Key | Value |
   | --- | ----- |
   | `NODE_ENV` | `production` |
   | `HOST` | `0.0.0.0` |
   | `MONGODB_URI` | Your Atlas connection string |
   | `MONGODB_DB` | `online-code-editor` |
   | `JWT_SECRET` | Long random string (e.g. `openssl rand -hex 32`) |
   | `JWT_EXPIRES_IN` | `7d` |
   | `FRONTEND_URL` | Your frontend URL (set after Step 3), e.g. `https://online-code-editor-web.onrender.com` |
   | `CODE_EXECUTION_MODE` | `local` (Render does not provide Docker-in-Docker by default) |

5. Click **Create Web Service**.  
6. Copy the service URL, e.g. `https://online-code-editor-api.onrender.com`.

**Note:** On Render, use `CODE_EXECUTION_MODE=local` so Python runs on the host. For Docker isolation, use Railway with Docker support or a VPS.

---

### Option B — Railway

1. [Railway](https://railway.app) → **New Project** → **Deploy from GitHub repo**.  
2. Select the repository → set **Root Directory** to `backend`.  
3. **Variables** tab — add the same variables as in the Render table above.  
4. Railway sets `PORT` automatically — do not override it.  
5. **Settings** → generate a public domain, e.g. `https://online-code-editor-api.up.railway.app`.  
6. For Docker execution on Railway (advanced): set `CODE_EXECUTION_MODE=docker`, install Docker in a custom Dockerfile, and run `npm run docker:build` in your deploy pipeline.

---

### Verify backend

```bash
curl https://YOUR-BACKEND-URL/api/health
```

Expected:

```json
{
  "status": "ok",
  "environment": "production",
  "executionMode": "local"
}
```

---

## Step 3: Build & deploy the frontend

The frontend must be built with `VITE_API_URL` pointing at your live backend.

### Build locally (test)

```bash
cd frontend
cp .env.production.example .env.production
# Edit .env.production:
# VITE_API_URL=https://YOUR-BACKEND-URL

npm install
npm run build
```

Output is in `frontend/dist/`.

Preview locally:

```bash
npm run preview
```

---

### Option A — Render (Static Site)

1. **New +** → **Static Site** → connect the same repo.  
2. Settings:

   | Field | Value |
   | ----- | ----- |
   | **Root Directory** | `frontend` |
   | **Build Command** | `npm install && npm run build` |
   | **Publish Directory** | `dist` |

3. **Environment Variable**:

   | Key | Value |
   | --- | ----- |
   | `VITE_API_URL` | `https://YOUR-BACKEND-URL` (no trailing slash) |

4. Deploy → copy the static site URL, e.g. `https://online-code-editor-web.onrender.com`.

5. **Update backend** `FRONTEND_URL` on Render/Railway to this URL and redeploy the backend (for CORS + Socket.io).

---

### Option B — Vercel

1. [vercel.com](https://vercel.com) → **Add New Project** → import repo.  
2. **Root Directory** → `frontend`.  
3. Framework: **Vite**.  
4. **Environment Variables** → `VITE_API_URL` = `https://YOUR-BACKEND-URL`.  
5. Deploy.  
6. Update backend `FRONTEND_URL` to your Vercel URL (e.g. `https://your-app.vercel.app`).

`vercel.json` is included for SPA routing.

---

### Option C — Netlify

1. **Add new site** → import from Git.  
2. Base directory: `frontend`.  
3. Build: `npm run build`.  
4. Publish: `dist`.  
5. Env: `VITE_API_URL=https://YOUR-BACKEND-URL`.  
6. `public/_redirects` handles SPA routes.  
7. Update backend `FRONTEND_URL`.

---

## Step 4: Final checklist

| Step | Action |
| ---- | ------ |
| 1 | Backend `/api/health` returns `ok` |
| 2 | `FRONTEND_URL` on backend matches your deployed frontend origin exactly |
| 3 | `VITE_API_URL` on frontend matches backend URL exactly |
| 4 | Register a user on the live site |
| 5 | Run sample Python — check terminal output |
| 6 | Save a snippet — confirm it appears in the sidebar |
| 7 | Open two browser tabs — confirm live collaboration (Socket.io) |

---

## Environment variables reference

### Backend (`backend/.env`)

| Variable | Required (prod) | Description |
| -------- | ----------------- | ----------- |
| `NODE_ENV` | Yes | `production` |
| `PORT` | Auto on Render/Railway | Server port |
| `HOST` | No | `0.0.0.0` for cloud |
| `MONGODB_URI` | Yes | Atlas connection string |
| `MONGODB_DB` | No | Database name (default: `online-code-editor`) |
| `JWT_SECRET` | Yes | Strong random secret |
| `JWT_EXPIRES_IN` | No | e.g. `7d` |
| `FRONTEND_URL` | Yes | Frontend origin(s), comma-separated |
| `CODE_EXECUTION_MODE` | No | `auto`, `docker`, or `local` |
| `PYTHON_CMD` | No | `python` or `python3` |
| `DOCKER_*` | If docker mode | See `backend/.env.example` |

### Frontend (hosting dashboard)

| Variable | Required | Description |
| -------- | -------- | ----------- |
| `VITE_API_URL` | Yes | Backend URL, e.g. `https://api.example.com` |

---

## Deploy with Render Blueprint (optional)

If your repo includes `render.yaml`:

1. Render → **New +** → **Blueprint**.  
2. Connect the repo.  
3. Set `MONGODB_URI`, `FRONTEND_URL`, and `VITE_API_URL` when prompted.  
4. Deploy both services.

---

## Code execution modes in production

| Mode | Where to use | Notes |
| ---- | ------------- | ----- |
| `local` | Render, simple Railway | Python on host; less isolation |
| `docker` | VPS, Docker-enabled Railway | Run `npm run docker:build` on the server |
| `auto` | Local dev, flexible hosts | Uses Docker if available, else local |

---

## Troubleshooting

| Issue | Fix |
| ----- | --- |
| CORS errors | `FRONTEND_URL` must match the browser URL exactly (scheme + host, no path) |
| API calls go to `localhost` | Rebuild frontend with correct `VITE_API_URL` |
| `JWT_SECRET` fatal on start | Set `JWT_SECRET` in backend env |
| MongoDB connection failed | Check Atlas URI, user/password, IP allowlist |
| Run code fails on Render | Set `CODE_EXECUTION_MODE=local`; ensure Python is in the runtime (Node images may need `PYTHON_CMD=python3`) |
| Socket.io not connecting | `VITE_API_URL` must be the backend URL; check CORS origins |

---

## Local production test

```bash
# Terminal 1 — backend
cd backend
cp .env.example .env
# Edit .env with Atlas URI and JWT_SECRET
npm install
npm start

# Terminal 2 — frontend
cd frontend
echo VITE_API_URL=http://localhost:5000 > .env.production
npm install
npm run build
npm run preview
```

Open `http://localhost:4173`.
