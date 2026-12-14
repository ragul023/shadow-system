# Soul Society

A private, Bleach-inspired personal life progression RPG themed around Soul Reaper training, Zanpakuto releases, and Bankai progression. Built with React, Three.js / React Three Fiber, Node.js, Express.js, PostgreSQL, password-based accounts, and an offline-capable PWA sync engine.

## Core Architecture

- **Frontend (`client/`)**: React 18, Vite, React Router, Playmaker-inspired editorial CSS tokens, Framer Motion, GSAP (`ScrollTrigger`), Lottie (`lottie-react`), Rive (`@rive-app/react-canvas`), Recharts, IndexedDB (`idb`), and Service Worker (`public/sw.js`).
- **Backend (`server/`)**: Node.js, Express.js, PostgreSQL (`pg`), Helmet, CORS, Rate Limiting, scrypt password hashes, HttpOnly/SameSite Cookie Sessions, CSRF double-submit protection, Zod validation, and optional AI Mentor abstraction (OpenAI / Anthropic / Gemini + deterministic offline-capable fallback).

## Prerequisites

- **Node.js** 20+
- **PostgreSQL** 15+ (tested with PostgreSQL 18)

## Local Setup

1. **Create PostgreSQL database**:
   ```sql
   CREATE DATABASE shadow_system;
   ```
2. **Configure environment**:
   Copy `.env.example` to `.env` in `e:\DungeonTracker\.env` and fill in:
   - `DATABASE_URL`
   - `SESSION_SECRET` (use a unique random value of at least 64 characters in production)
3. **Install dependencies**:
   ```bash
   npm install
   npm --prefix server install
   npm --prefix client install
   ```
4. **Run database migrations & seeds**:
   ```bash
   npm run migrate
   npm run seed
   ```
5. **Start development servers**:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173` (and `http://<YOUR_LAN_IP>:5173` for mobile devices on the same Wi-Fi)
   - Backend API: `http://0.0.0.0:4000` (prints all local LAN IPv4 addresses on boot)

## Local Network & Mobile Access

- Backend binds to `0.0.0.0` (`HOST=0.0.0.0`) and automatically allows RFC1918 private LAN CORS origins (`192.168.x.x`, `10.x.x.x`, `172.16-31.x.x`) when `ALLOW_LAN_ORIGINS=true` (enabled by default in development).
- Vite binds with `host: true` and proxies `/api` to `http://localhost:4000`, so opening `http://<PC_LAN_IP>:5173` on your phone routes API calls seamlessly with cookies intact.
- If your phone cannot connect, allow inbound TCP ports `5173` and `4000` in Windows Defender Firewall on your Private network profile.

## Accounts

- The app has a login only. Create the first account from an interactive server shell with `npm run auth:create-account` in the `server` directory (or `npm --prefix server run auth:create-account` from the repository root). The script privately prompts for the email, display name, and password, and only creates an account when the database has none.
- Reset an account password with `npm run auth:reset-password` from the `server` directory. The script revokes existing sessions. Passwords must be 12–128 characters and are stored as scrypt hashes.
- Reset all app data while preserving the owner account and password with `npm run auth:reset-data` from the `server` directory. The script asks for the owner email and requires typing `RESET`; it removes progress, rewards, quests, settings, history, uploaded evidence, and design assets, then provisions fresh starter data. Existing sessions are cleared.
- Do not pass passwords as command-line arguments or commit them to environment files.

## Hosted Frontend

- Production requests use same-origin `/api` URLs, which Vercel proxies to `https://shadow-system-eevd.onrender.com`. This keeps the session cookie first-party in the browser. Local development also uses same-origin `/api` URLs, proxied by Vite to `localhost:4000`.
- Production cookies are secure; the Vercel rewrite keeps browser requests same-origin so the default `SameSite=Lax` session cookie can be sent. For direct cross-origin API use, list the frontend origin in `CORS_ORIGINS`.
- Vercel deployments use the repository-root `vercel.json` when the project Root Directory is the repository root, or `client/vercel.json` when the Root Directory is `client`. Do not combine a `client` Root Directory with commands that use `--prefix client`. A platform-level `NOT_FOUND` response with a Vercel trace ID means the URL did not resolve to a deployed page or function; API endpoints must use the Express API origin.

## Production Deployment Checklist

This repository is configured for a Vercel frontend and an Express API host such as Render, using Neon or another managed PostgreSQL database.

### API host

- Use Node.js 20 or newer. Set the service root to the repository root, build command to `npm run build`, start command to `npm start`, and health check path to `/api/health`.
- Set `NODE_ENV=production`, `DATABASE_URL` to the hosted PostgreSQL connection string, `PG_SSL=true`, and `SESSION_SECRET` to a unique random value with at least 64 characters. Do not reuse the local development secret.
- Set `COOKIE_SECURE=true`. Set `CLIENT_ORIGIN` and `CORS_ORIGINS` to the deployed frontend origin(s) if the API is called directly across origins. The Vercel rewrite already proxies `/api` through the frontend origin.
- The `/api/(.*)` rewrite destinations in the repository-root `vercel.json` and `client/vercel.json` point to `https://shadow-system-eevd.onrender.com`.
- Web Push is optional. To enable it, generate VAPID keys with `npx web-push generate-vapid-keys` in `server`, then set matching `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY`, and `WEB_PUSH_SUBJECT` secrets on the API. Never expose the private key to the frontend.
- The timed push scheduler runs inside the API process. Use an always-on API instance for on-time reminders; a host that sleeps or scales the process to zero cannot deliver while stopped.
- Mount persistent storage at `UPLOAD_DIR` if uploaded design assets must survive API restarts. Without a persistent disk, uploaded files may be lost when the API instance is replaced.
- Leave `DB_RESET_TOKEN` unset during normal deployment. Never run `npm run db:reset` against production data.
- Startup applies pending migrations and seeds catalogs. Once the API health check passes, create the first account by opening the host's interactive shell and running `npm run auth:create-account` from `server`. Later deploys retain the database and account.

### Frontend host

- For a repository-root Vercel project, use `vercel.json` for install, build, and output settings. If using `client` as the project root, use `client/vercel.json` instead.
- Verify `/api/health` through the frontend URL, sign-in, deep-link refresh, PWA manifest, and app icons over HTTPS.
- Browser push requires HTTPS and notification permission on each device/browser. Enable it after configuring the API VAPID keys.

### Release checks

- Confirm a hosted database backup exists and `DB_RESET_TOKEN` is absent.
- Confirm API logs report migrations and catalogs ready, followed by `Listening`; check `/api/health`.
- Confirm login and a normal reward action, then sign out and back in to verify Gold, XP, and progression persist.
- If push is enabled, test one reminder and one push notification on the target mobile browser.

## Manual Database Reset

Normal server startup initializes a fresh database and preserves existing data. On hosts without shell access, a deliberate one-time reset can be triggered through the service environment:

1. Back up the hosted database first. This permanently deletes existing accounts and progression.
2. In the backend host's environment settings, set `DB_RESET_TOKEN` to a new random value at least 32 characters long. Keep the server secrets configured.
3. Redeploy/restart the backend. On startup, the app resets the `public` schema, reapplies migrations, and seeds catalogs. It records only a hash of the reset token in a separate schema so the same token will not reset the database again on future restarts/deploys. The reset deletes accounts; create a new account afterward with the interactive script.
4. After confirming the app is initialized, remove `DB_RESET_TOKEN` from the host settings. To intentionally reset again later, set a different random token.

The reset token is a destructive admin control: do not expose it to frontend builds or commit it to source control. The manual `npm run db:reset` command remains available for hosts with shell access.

## Testing & Verification

```bash
npm test
npm run build
```

## Visual & Audio Assets

Bleach character artwork lives in `client/public/assets/Bleach/` and supplies the Soul Society, Zanpakuto, Hollow Incursion, Soul Realms, and Gotei 13 screens. Legacy SVGs remain as compatibility fallbacks. Custom artwork can still be uploaded from the Design Assets screen.
