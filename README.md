# FOLD® Studio — Website + Backend + Admin Dashboard

Production-ready marketing website for FOLD Studio with a complete Node.js backend.

- **Frontend:** vanilla HTML, CSS and JavaScript (existing design, animations and responsiveness preserved) with database-driven portfolio, services and testimonials. Smooth scrolling and motion use self-hosted GSAP/ScrollTrigger/SplitText/CustomEase + Lenis under `js/vendor/` (no build step, no external CDN). The hero renders a Canvas 2D vignette voxel sea with a mirrored headline reflection and pointer/touch ripples (`js/hero-sea.js`, DPR-aware, reduced-motion static fallback); on `≤768px` the reflection is a compact, clipped band fitted between the headline and bottom actions with tighter dots and gentler distortion (hidden when no clear gap exists, e.g. short landscape). The About section overlaps the sticky hero immediately and runs a pinned nested zoom-reveal timeline (red center strip expanding to a 78vw mobile / 100vw desktop backdrop → four stacked concentric image layers revealing one after another with overlapping `clip-path: inset()` transitions and inner images zooming from `scale(.35)` to `1` → a centered red About card opening to 60vw × 55vh on mobile and 58vw × 55vh on desktop) driven by GSAP ScrollTrigger (`scrub: 1`, `pin: true`) with a manual scroll fallback, reduced-motion static card and no-JS fallback. Mobile hero, navigation, floating controls and corner badge are tuned for 360–430px viewports with `100svh` media, `clamp()` typography and safe-area padding (`viewport-fit=cover`).
- **Backend:** Node.js, Express 5, MongoDB Atlas + Mongoose, JWT + bcrypt authentication, Cloudinary image uploads, Resend email notifications, validation, rate limiting, Helmet, CORS.
- **Admin dashboard:** served by the backend at `/admin` — overview stats, enquiry management, portfolio/services/testimonials CRUD with image uploads and role-based access.
- **Contact form:** stores every enquiry (name, email, phone, company, service, budget, message, date) in MongoDB and emails the studio via Resend. Includes server-side validation, honeypot spam protection, link-spam filtering and rate limiting.

---

## Contents

1. [Project structure](#project-structure)
2. [Quick start (local)](#quick-start-local)
3. [Environment variables](#environment-variables)
4. [Database setup — MongoDB Atlas](#database-setup--mongodb-atlas)
5. [Admin account setup](#admin-account-setup)
6. [Email notifications — Resend](#email-notifications--resend)
7. [Image uploads — Cloudinary](#image-uploads--cloudinary)
8. [Frontend ↔ backend integration](#frontend--backend-integration)
9. [Admin dashboard](#admin-dashboard)
10. [API documentation](#api-documentation)
11. [Data models](#data-models)
12. [Security](#security)
13. [Testing](#testing)
14. [Deployment](#deployment)
15. [Troubleshooting](#troubleshooting)

---

## Project structure

```
.
├── index.html              # Main website (DB-driven sections fall back to saved markup)
├── privacy.html
├── terms.html
├── favicon.svg
├── package.json            # Root runtime deps for the Vercel serverless API
├── api/index.js            # Vercel serverless entry -> existing Express API (no static serving)
├── vercel.json             # Static site/admin + /api/* serverless rewrite + headers
├── .vercelignore           # Excludes node_modules, env files, tests, templates and docs
├── .gitignore              # Ignores node_modules and every .env file
├── assets/                 # Images, fonts, icons
├── css/style.css           # Existing site styles + integration state helpers
├── js/
│   ├── config.js           # window.FOLD_API_BASE (set for split frontend/backend deployments)
│   ├── api.js              # Fetches public content, renders sections, submits enquiries
│   ├── hero-sea.js         # Canvas voxel sea (mirrored headline + idle/pointer ripples)
│   ├── app.js              # Motion, scroll and interaction layer (ES module awaiting content)
│   └── vendor/             # Self-hosted GSAP, ScrollTrigger, SplitText, CustomEase and Lenis
├── admin/                  # Admin dashboard (served by Express at /admin)
│   ├── index.html
│   ├── admin.css
│   └── admin.js
└── server/
    ├── package.json
    ├── package-lock.json
    ├── .env.example        # Copy to server/.env (never committed)
    ├── src/
    │   ├── server.js       # Entry point: config → DB → admin bootstrap → listen
    │   ├── app.js          # Express app, security middleware, API + frontend/admin serving
    │   ├── config/         # env, database, Cloudinary
    │   ├── models/         # Admin, Enquiry, Project, Service, Testimonial
    │   ├── middleware/     # auth/JWT/roles, validation, rate limiting, upload, errors
    │   ├── controllers/    # public, auth, admin handlers
    │   ├── routes/         # /api, /api/auth, /api/admin
    │   ├── services/       # Resend email service
    │   └── utils/          # bootstrap, seed script, seed data, helpers
    └── tests/api.test.js   # API + security integration tests (node:test + supertest)
```

---

## Quick start (local)

**Prerequisites:** Node.js 20+ (tested on Node 24), npm, a MongoDB connection string (local MongoDB or MongoDB Atlas), plus optional Resend and Cloudinary accounts.

```bash
# 1. Install backend dependencies
cd server
npm install

# 2. Configure environment
cp .env.example .env
#    Edit server/.env — at minimum set MONGO_URI and JWT_SECRET.
#    Set ADMIN_NAME / ADMIN_EMAIL / ADMIN_PASSWORD for the admin account.

# 3. Seed the admin account + initial content (8 projects, 10 services, 3 testimonials)
npm run seed

# 4. Start the server (serves website + API + admin dashboard)
npm run dev        # auto-restarts on file changes
# or: npm start
```

Open:

| URL | Description |
| --- | --- |
| `http://localhost:5000` | Public website (same origin as the API) |
| `http://localhost:5000/admin` | Admin dashboard (sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`) |
| `http://localhost:5000/api/health` | Health check (`db: "connected"` when MongoDB is reachable) |

**Useful scripts** (run inside `server/`):

| Command | What it does |
| --- | --- |
| `npm run dev` | Start with `node --watch` |
| `npm start` | Start in production mode |
| `npm run seed` | Create the admin from env (if missing) and insert initial content into empty collections. Existing collections are left untouched. |
| `npm test` | Runs the integration test suite against an in-memory MongoDB. |

> The seed script never overwrites existing content, so it is safe to run again. Use the admin dashboard for day-to-day edits.
> `AUTO_SEED=true` can seed empty collections at boot (useful for a fresh staging environment), but explicit `npm run seed` is recommended.

---

## Environment variables

All variables live in `server/.env` (see `server/.env.example`). `server/.env` is gitignored; never commit real credentials.

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | recommended | `development` | Set `production` on Render. Enables secure admin cookies + stricter CSP. |
| `PORT` | no | `5000` | Server port. Render supplies its own `PORT`. |
| `TRUST_PROXY` | on Render: `1` | `0` | Set `1` behind Render/reverse proxy so rate limiting uses the real client IP. |
| `MONGO_URI` | **yes** | — | MongoDB Atlas (or local) connection string. |
| `MONGO_DB_NAME` | no | from URI | Optional override for the database name. |
| `JWT_SECRET` | **yes** | — | Secret for signing admin JWTs, **min 32 characters** (`openssl rand -hex 48`). |
| `JWT_EXPIRES_IN` | no | `7d` | Admin session lifetime. |
| `ADMIN_COOKIE_NAME` | no | `fold_admin_token` | Name of the httpOnly admin cookie. |
| `ADMIN_NAME` | no | `FOLD Admin` | Display name for the bootstrapped admin. |
| `ADMIN_EMAIL` | for seeding | — | Admin login email. |
| `ADMIN_PASSWORD` | for seeding | — | Admin password (min 8 chars). Hashed with bcrypt (cost 12) before storage. |
| `CLIENT_ORIGIN` | split deploy | — | Comma-separated allowed frontend origins for CORS, e.g. `https://fold.vercel.app`. Requests without an `Origin` (same-origin, curl, server-side) are always allowed. |
| `RESEND_API_KEY` | for email | — | Resend API key. If empty, enquiries are still saved; emails are skipped and logged. |
| `MAIL_FROM` | for email | `FOLD Studio <onboarding@resend.dev>` | Verified sender on Resend. |
| `OWNER_EMAIL` | for email | falls back to `ADMIN_EMAIL` | Inbox that receives new-enquiry notifications. |
| `SEND_VISITOR_ACK` | no | `false` | `true` sends the visitor a confirmation email as well. |
| `CLOUDINARY_CLOUD_NAME` | for uploads | — | Cloudinary cloud name. |
| `CLOUDINARY_API_KEY` | for uploads | — | Cloudinary API key. |
| `CLOUDINARY_API_SECRET` | for uploads | — | Cloudinary API secret. |
| `CLOUDINARY_FOLDER` | no | `fold-studio` | Cloudinary folder for uploaded images. |
| `AUTO_SEED` | no | `false` | Seed default content at boot if collections are empty. |

Generate a strong secret:

```bash
openssl rand -hex 48
```

---

## Database setup — MongoDB Atlas

1. Create a free account at [mongodb.com/atlas](https://www.mongodb.com/atlas) and create a **Database** (M0 free tier is fine).
2. Under **Database Access**, create a database user with read/write access (e.g. `fold_app`). Use a strong password.
3. Under **Network Access**, allow connections from your Render backend (or `0.0.0.0/0` for testing — restrict it for production if you have static egress IPs).
4. Click **Connect → Drivers**, choose Node.js, and copy the SRV connection string:
   `mongodb+srv://<user>:<password>@cluster0.xxxxx.mongodb.net/fold_studio?retryWrites=true&w=majority`
5. Put it in `server/.env` as `MONGO_URI` (URL-encode special characters in the password).
6. Run `npm run seed` and verify `curl http://localhost:5000/api/health` returns `"db":"connected"`.

Collections created automatically by Mongoose:

| Collection | Contents |
| --- | --- |
| `admins` | Admin users (bcrypt password hashes, roles) |
| `enquiries` | Contact-form submissions and workflow status/notes |
| `projects` | Portfolio case studies for the Selected Work grid + modal |
| `services` | Interactive services list, captions, dropdown options |
| `testimonials` | Client stories slider |

**Local MongoDB alternative:** install MongoDB Community Server and set
`MONGO_URI=mongodb://127.0.0.1:27017/fold_studio`.

---

## Admin account setup

1. Set `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` (min 8 characters) in `server/.env`.
2. Run `npm run seed` **or** simply start the server. On startup the server creates the admin if no account with that email exists.
3. Sign in at `/admin` (or `http://localhost:5000/admin` locally).

Notes:

- Passwords are hashed with **bcrypt** (cost 12) and excluded from every API response.
- Admin credentials live only in `server/.env` — no credentials or password hints are shipped to the browser.
- Existing admin accounts are **not** overwritten when `ADMIN_PASSWORD` changes. To change a password while signed in:

  ```bash
  curl -X PATCH http://localhost:5000/api/auth/password \
    -H "Content-Type: application/json" \
    --cookie "fold_admin_token=<cookie-from-login>" \
    -d '{"currentPassword":"OldPassword!","newPassword":"NewPassword123!"}'
  ```

  If you lose access, remove the admin document in Atlas and run `npm run seed` again with the desired env values.
- **Roles:** `admin` (full access, including deletes and image cleanup) and `editor` (view/manage enquiries and create/edit content, but cannot delete records or Cloudinary assets).
- The admin session is a signed JWT stored in an **httpOnly cookie** (`fold_admin_token`, `SameSite=Lax`, `Secure` in production). `Authorization: Bearer <token>` is also accepted for API clients.

---

## Email notifications — Resend

1. Create a [Resend](https://resend.com) account and an API key.
2. Verify your sending domain (or use Resend's `onboarding@resend.dev` sender for testing to your own account email).
3. Set in `server/.env`:

   ```env
   RESEND_API_KEY=re_xxxxxxxxxxxxxxxxxxxxxxxx
   MAIL_FROM="FOLD Studio <hello@your-verified-domain.com>"
   OWNER_EMAIL=hello@your-verified-domain.com
   SEND_VISITOR_ACK=false
   ```

4. Submit a test enquiry from the website. The owner inbox receives an HTML notification containing every field + the full project message, with `Reply-To` set to the visitor's email. Set `SEND_VISITOR_ACK=true` to also send a confirmation to the visitor.

Behaviour when Resend is not configured or fails: **the enquiry is still saved** to MongoDB with `emailStatus.owner` set to `skipped` or `failed`, and the visitor still receives a success response. Email delivery state is visible in the admin enquiry detail modal.

---

## Image uploads — Cloudinary

1. Create a [Cloudinary](https://cloudinary.com) account (free tier works).
2. Copy **Cloud name**, **API key** and **API secret** from the Cloudinary dashboard.
3. Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (optionally `CLOUDINARY_FOLDER`) in `server/.env`.
4. In the admin dashboard, open a project/service/testimonial form and choose an image file (JPG, PNG, WebP, GIF or AVIF, max 6 MB). The file is uploaded server-side to Cloudinary; the secure URL, public ID and alt text are saved with the record.

Details:

- Uploads are stored in memory with `multer`; only image MIME types are accepted and the size limit is 6 MB.
- New uploads use `quality: auto:good, fetch_format: auto`.
- Deleting a record (as `admin`) removes its Cloudinary asset when a `publicId` exists. Replacing an image on update also removes the previous Cloudinary asset.
- You can also paste an image URL (Cloudinary, `https://`, or a local `assets/...` path) instead of uploading.
- If Cloudinary is not configured the upload endpoint returns `503 CLOUDINARY_NOT_CONFIGURED`; URL-based images still work and the admin UI shows the server message.

---

## Frontend ↔ backend integration

- `js/config.js` sets `window.FOLD_API_BASE` (default `''` = same origin).
- `js/api.js` runs before `app.js`:
  - fetches `GET /api/projects`, `/api/services`, `/api/testimonials` (in parallel, with a 3.5s timeout),
  - renders the Selected Work grid (including the title block position and the cursor-following preview image), the services list/preview/dropdown, and the testimonial slider,
  - exposes `window.FOLD_DATA_READY` and `window.FOLD_API.submitEnquiry()`.
- `js/app.js` is loaded as an ES module and awaits `window.FOLD_DATA_READY` before initializing animations/interactions, so all existing motion works on the database-rendered markup.
- **Graceful fallback:** if the API is unreachable, the saved HTML content stays visible (with a subtle status notice) and the admin/public API is not faked. If the form cannot reach the API, a real error message is shown (never a fake success).
- **Contact form:** the existing form keeps its design and gains a required phone field plus a hidden honeypot (`website`). Client-side validation mirrors server rules; server field errors are mapped back to inputs; loading/success/error states are real.
- **Project modal:** reads from the live DB content (`window.__FOLD_PROJECTS__`) and shows a "Visit live site" link only when the project has a valid `http(s)` `websiteUrl`.

### Split deployment (Vercel frontend + Render backend)

1. Deploy the backend to Render first and note its URL, e.g. `https://fold-studio-api.onrender.com`.
2. Edit `js/config.js`:

   ```js
   window.FOLD_API_BASE = window.FOLD_API_BASE || 'https://fold-studio-api.onrender.com';
   ```

3. Commit and deploy the frontend to Vercel.
4. On Render set `CLIENT_ORIGIN=https://your-site.vercel.app` (comma-separated for multiple domains, e.g. preview + custom domain) and redeploy/restart.
5. The admin dashboard remains on the backend origin: `https://fold-studio-api.onrender.com/admin`.

> With the default `window.FOLD_API_BASE = ''`, the frontend expects the API on the same origin (local Express server or all-in-one Render deployment).

---

## Admin dashboard

Open `/admin`.

- **Login / logout** — email + password, bcrypt verification, JWT in an httpOnly cookie, rate-limited login.
- **Overview** — total, new, pending, contacted and completed enquiry counts; totals for projects/services/testimonials; latest 6 enquiries.
- **Enquiries** — paginated table, search across name/email/phone/company/service/budget/message, status filter (`new`, `pending`, `contacted`, `completed`), inline status changes, detail modal with full message, mailto/tel links, internal notes, status update and delete (admin role).
- **Projects** — create, edit, delete; fields: title, card label (`shortTitle`), slug (auto-generated from title if blank), display number, category/tag, summary, description, services (one per line), results (`value | label` per line), live website URL, order, published, featured, image (upload or URL) + alt text.
- **Services** — create, edit, delete; title, list line 1/line 2 (accent), description/caption, order, active, image + alt.
- **Testimonials** — create, edit, delete; client name, role, company, location, tag, quote, rating 1–5, order, active, image + alt.
- Every view has loading, empty and inline error states; feedback is shown via toasts/alerts. The layout is responsive (off-canvas sidebar on mobile).

Changes made in the dashboard appear on the public website immediately after reload (the frontend reads live API data on page load).

---

## API documentation

**Base URL (local):** `http://localhost:5000`

**Content type:** `application/json` (except image upload which is `multipart/form-data`).

**Success shape:** `{ "success": true, ... }`

**Error shape:**

```json
{
  "success": false,
  "message": "Enter a valid phone number.",
  "code": "VALIDATION_ERROR",
  "errors": [{ "field": "phone", "message": "Enter a valid phone number." }]
}
```

Common codes: `VALIDATION_ERROR` (422), `AUTH_REQUIRED` / `AUTH_INVALID` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `DUPLICATE` (409), `RATE_LIMITED` (429), `SPAM_SUSPECTED` (422), `CLOUDINARY_NOT_CONFIGURED` (503), `INVALID_FILE_TYPE` (400), `FILE_TOO_LARGE` (413).

### Public endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Health check. `200` when MongoDB is connected, otherwise `503`. |
| `GET` | `/api/projects` | Published projects ordered by `order`, then creation date. |
| `GET` | `/api/projects/:slug` | Single published project by slug (`404` if missing/unpublished). |
| `GET` | `/api/services` | Active services ordered by `order`. |
| `GET` | `/api/testimonials` | Active testimonials ordered by `order`. |
| `POST` | `/api/enquiries` | Submit a project enquiry. Rate limited (6 per 15 minutes per IP). |

**`POST /api/enquiries` request:**

```json
{
  "name": "Jane Cooper",
  "email": "jane@company.com",
  "phone": "+91 98765 43210",
  "company": "Acme Studio",
  "service": "Custom website development",
  "budget": "$5,000 – $10,000",
  "message": "We need a new marketing website with a CMS for our studio.",
  "website": ""
}
```

Validation: `name` 2–100 chars; valid `email` ≤ 180; `phone` 7–30 chars with at least 7 digits; `company` optional ≤ 120; `service` required 2–140; `budget` optional ≤ 80; `message` 10–5000 chars; hidden `website` honeypot must stay empty; messages with more than 3 URLs are rejected.

Responses: `201` with `{ success, message, id, createdAt }`; `422` on validation failure. Honeypot submissions get a `201` success response but are **not** stored.

```bash
curl -X POST http://localhost:5000/api/enquiries \
  -H "Content-Type: application/json" \
  -d '{"name":"Jane Cooper","email":"jane@company.com","phone":"+91 98765 43210","service":"Custom website development","message":"We need a new marketing website with a CMS."}'
```

### Authentication endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/login` | — | Body `{ email, password }`. Rate limited (10 failed attempts / 15 min / IP). Sets httpOnly cookie and returns `{ token, admin }`. |
| `POST` | `/api/auth/logout` | — | Clears the admin cookie. |
| `GET` | `/api/auth/me` | Required | Returns the signed-in admin (no password). |
| `PATCH` | `/api/auth/password` | Required | Body `{ currentPassword, newPassword }` (new password ≥ 8 chars). |

```bash
# Login and keep the session cookie
curl -c cookies.txt -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@fold.studio","password":"your-password"}'

# Authenticated request with cookie
curl -b cookies.txt http://localhost:5000/api/admin/stats

# Or with the returned bearer token
curl -H "Authorization: Bearer <token>" http://localhost:5000/api/admin/stats
```

### Admin endpoints

All `/api/admin/*` routes require a valid admin session (`admin` or `editor` role). Routes marked **admin only** additionally require `role: "admin"`.

| Method | Path | Role | Description |
| --- | --- | --- | --- |
| `GET` | `/api/admin/stats` | any | Dashboard totals + 6 most recent enquiries. |
| `GET` | `/api/admin/enquiries` | any | Query: `page` (default 1), `limit` (1–100, default 12), `status` (`new\|pending\|contacted\|completed`), `search`. Returns `enquiries` + `pagination`. |
| `GET` | `/api/admin/enquiries/:id` | any | Full enquiry details. |
| `PATCH` | `/api/admin/enquiries/:id` | any | Update `{ status?, adminNotes? }`. |
| `DELETE` | `/api/admin/enquiries/:id` | **admin** | Permanently delete an enquiry. |
| `GET` | `/api/admin/projects` | any | All projects (published + drafts). |
| `POST` | `/api/admin/projects` | any | Create project. Required: `title`. Optional: `shortTitle`, `slug`, `num`, `tag`, `summary`, `description`, `services` (array or newline/comma string), `results` (array of `{value,label}` or `value \| label` lines), `websiteUrl`, `image` (`{url, publicId, alt}`), `featured`, `published`, `order`. |
| `PUT` | `/api/admin/projects/:id` | any | Partial update of a project. |
| `DELETE` | `/api/admin/projects/:id` | **admin** | Delete project + its Cloudinary image. |
| `GET` | `/api/admin/services` | any | All services (active + hidden). |
| `POST` | `/api/admin/services` | any | Create service. Required: `title`. Optional: `line1`, `line2`, `description`, `image`, `order`, `active`. |
| `PUT` | `/api/admin/services/:id` | any | Partial update. |
| `DELETE` | `/api/admin/services/:id` | **admin** | Delete service + its Cloudinary image. |
| `GET` | `/api/admin/testimonials` | any | All testimonials (active + hidden). |
| `POST` | `/api/admin/testimonials` | any | Create testimonial. Required: `name`, `quote` (10+ chars). Optional: `role`, `company`, `location`, `tag`, `rating` (1–5), `image`, `order`, `active`. |
| `PUT` | `/api/admin/testimonials/:id` | any | Partial update. |
| `DELETE` | `/api/admin/testimonials/:id` | **admin** | Delete testimonial + its Cloudinary image. |
| `POST` | `/api/admin/uploads` | any | `multipart/form-data` with field `image` (JPG/PNG/WebP/GIF/AVIF, ≤ 6 MB). Returns `{ image: { url, publicId, width, height, format } }`. |
| `DELETE` | `/api/admin/uploads` | **admin** | Body `{ publicId }` — remove an uploaded Cloudinary asset. |

```bash
# Create a project
curl -b cookies.txt -X POST http://localhost:5000/api/admin/projects \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Studio North",
    "shortTitle": "North",
    "tag": "ARCHITECTURE · PORTFOLIO",
    "summary": "A calm portfolio for a modern architecture practice.",
    "description": "Full case study text…",
    "services": ["Web design", "Web development"],
    "results": [{"value": "+64%", "label": "Enquiries"}],
    "websiteUrl": "https://example.com",
    "published": true,
    "image": {"url": "https://res.cloudinary.com/…/image.jpg", "alt": "Studio North homepage"}
  }'

# Upload an image
curl -b cookies.txt -X POST http://localhost:5000/api/admin/uploads -F "image=@./cover.jpg"
```

### Static routes served by Express

| Path | Serves |
| --- | --- |
| `/` | `index.html` |
| `/privacy.html`, `/terms.html`, `/favicon.svg`, `/robots.txt` | Supporting files |
| `/assets/*`, `/css/*`, `/js/*` | Public frontend static assets |
| `/admin`, `/admin/*` | Admin dashboard |

The project root is **not** served as a directory — only these allow-listed paths. `server/`, `.env` files, dependencies and source code are never publicly accessible.

---

## Data models

All schemas use Mongoose validation and `timestamps: true` (`createdAt`, `updatedAt`).

**Admin** — `name`, `email` (unique, lowercase), `password` (bcrypt hash, `select: false`), `role` (`admin` | `editor`), `isActive`, `lastLoginAt`.

**Enquiry** — `name`, `email`, `phone`, `company`, `service`, `budget`, `message`, `status` (`new` | `pending` | `contacted` | `completed`, default `new`), `source` (default `website`), `adminNotes`, `emailStatus { owner, visitor }` (`pending` | `sent` | `failed` | `skipped`).

**Project** — `num`, `title`, `shortTitle` (card label), `slug` (unique lowercase), `tag`, `summary`, `description`, `image { url, publicId, alt }`, `services[]`, `results[{ value, label }]`, `websiteUrl`, `featured`, `published`, `order`.

**Service** — `title`, `line1`, `line2`, `description`, `image { url, publicId, alt }`, `order`, `active`.

**Testimonial** — `name`, `role`, `company`, `location`, `tag`, `quote`, `rating` (1–5), `image { url, publicId, alt }`, `order`, `active`.

---

## Security

- **Authentication:** bcrypt password hashing (cost 12), JWT signed with `JWT_SECRET` (issuer/audience checked, configurable expiry), httpOnly cookie + optional Bearer token, active-account check on every request, role-based authorization (`admin` vs `editor`).
- **No exposed credentials:** admin credentials come only from `server/.env`; login responses omit password hashes; the admin UI never contains credentials.
- **Input validation:** `express-validator` on every public/auth/admin write route, plus Mongoose schema validation (types, lengths, enums, email/phone patterns, URL/image URL allow-listing). Mongoose query objects are never passed from raw user input; search terms are regex-escaped.
- **Spam / abuse protection:** hidden honeypot field, link-count filter, request body size limits (200 kB JSON), multer limits (6 MB / 1 file), and multi-tier rate limiting (public API, enquiries, login failures, uploads).
- **Headers & CORS:** Helmet with a strict Content-Security-Policy (`script-src 'self'`, no inline scripts), frame denial, nosniff, referrer policy; CORS limited to the origins listed in `CLIENT_ORIGIN` (plus same-origin/no-Origin requests). Browser security headers for Vercel are in `vercel.json`.
- **XSS safety:** admin dashboard escapes all API data before inserting it into HTML; frontend renders DB content with DOM APIs (`textContent`), and only allows `http(s)` website URLs.
- **Secrets & static serving:** `.env` files are gitignored; Express serves only explicit frontend/admin directories — `/server/.env`, source files and `node_modules` return `404`.
- **Production cookies:** `Secure` + `SameSite=Lax` in production; run behind HTTPS.

Rate limits are defined in `server/src/middleware/rateLimit.js`.

---

## Testing

```bash
cd server
npm test
```

The suite (`server/tests/api.test.js`, 21 tests) spins up an in-memory MongoDB via `mongodb-memory-server` (the first run downloads the MongoDB binary) and covers:

- health + public content endpoints, single project lookup
- enquiry validation, persistence of every field, sanitisation, honeypot, rate limiting
- CORS allow-list behaviour
- admin route protection, invalid login, bcrypt hash storage, cookie + Bearer auth, tampered tokens
- password change flow
- dashboard stats, enquiry search/filter/update/notes/delete
- editor role restrictions (`403` on deletes)
- projects/services/testimonials CRUD and public visibility rules
- upload validation, unconfigured Cloudinary handling
- static/admin asset serving and privacy of server files
- logout cookie clearing

Frontend/motion integration: GSAP + ScrollTrigger + SplitText + CustomEase and Lenis (1.2s smooth scroll) are loaded from the self-hosted `js/vendor/` scripts, so the existing `script-src 'self'` CSP needs no changes. Animations respect `prefers-reduced-motion` (preloader, reveals and smooth scrolling fall back to static content). GSAP is © GreenSock and is subject to its standard license; Lenis is MIT-licensed.

End-to-end browser checks (Selenium, not required to run) verified the full flow: homepage DB rendering, existing animations, form validation + submission persisted to the admin, admin login, all CRUD flows, live frontend updates, logout, mobile layout and static fallback.

---

## Deployment

### 1. MongoDB Atlas

Follow [Database setup](#database-setup--mongodb-atlas). Use a dedicated database user and restrict network access where possible. Copy the SRV URI for Render.

### 2. Deploy on Vercel (static site + admin + serverless API)

1. Import the repository in Vercel.
2. Framework preset: **Other**; Root Directory: `.`; no build command. `vercel.json` routes `/api/*` to the serverless function (`api/index.js` -> existing Express app in API-only mode) and serves the website + `/admin` dashboard as static files. `.vercelignore` excludes `node_modules`, env files, tests, templates and docs from the deployment.
3. Add the environment variables from `server/.env.example` in **Vercel → Project Settings → Environment Variables** (at minimum `MONGO_URI` and a 32+ character `JWT_SECRET`; add `RESEND_API_KEY`, Cloudinary keys and other values as needed). Set `NODE_ENV=production`, `TRUST_PROXY=1`, and `CLIENT_ORIGIN=https://agency-website-omega-lovat.vercel.app` (the live origin is also allowed by default in code).
4. Deploy. The serverless API connects to MongoDB on cold start and bootstraps the admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD` if set.
5. Seed initial content (optional): either set `AUTO_SEED=true` for one deploy (only fills empty collections), or run `cd server && npm run seed` locally with the same `MONGO_URI`.
6. Verify on `https://agency-website-omega-lovat.vercel.app`:
   - `GET https://agency-website-omega-lovat.vercel.app/api/health` returns `200` with `"db":"connected"`.
   - Website content loads from `/api/projects`, `/api/services`, `/api/testimonials`.
   - `/admin` loads the static admin dashboard and login works over HTTPS.
   - Contact form submits to `/api/enquiries`.

> `js/config.js` stays `window.FOLD_API_BASE = ''` because the frontend and `/api/*` share the same Vercel origin; all frontend and admin calls use relative `/api/...` paths.

### 3. Alternative: backend on Render + frontend on Vercel (split deployment)

If you prefer a long-running Express server instead of Vercel Functions:

1. Deploy the backend on Render with **Root Directory:** `server`, **Build Command:** `npm install`, **Start Command:** `npm start`, **Health Check Path:** `/api/health`, and the env vars from `server/.env.example` (plus `CLIENT_ORIGIN=https://agency-website-omega-lovat.vercel.app` and `TRUST_PROXY=1`).
2. Commit and deploy the frontend to Vercel.
3. Set `window.FOLD_API_BASE` in `js/config.js` to the Render backend URL, e.g. `https://fold-studio-api.onrender.com`.
4. Admin dashboard then lives on the Render origin: `https://fold-studio-api.onrender.com/admin`.

> The backend also serves the frontend and admin dashboard, so a single Render service can host the entire site without Vercel.

### 4. After deployment checklist

- [ ] `GET /api/health` returns `200` with `db: "connected"`.
- [ ] `/admin` login works over HTTPS and the cookie is set (`Secure`, `HttpOnly`).
- [ ] Change the initial admin password (see [Admin account setup](#admin-account-setup)).
- [ ] Submit a test enquiry → saved in admin, notification received via Resend.
- [ ] Upload a test image in admin → stored on Cloudinary, visible on the site.
- [ ] Confirm `/server/.env` and `/api/admin/stats` (unauthenticated) are not accessible.
- [ ] `JWT_SECRET` is long, random and unique to production. Never reuse the example value.

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Missing or invalid environment configuration: MONGO_URI` / `JWT_SECRET` | Copy `server/.env.example` to `server/.env` and fill in values; `JWT_SECRET` must be ≥ 32 chars. |
| Server starts then exits with Mongo connection error | Check Atlas user/password (URL-encode special characters), Network Access IP allow-list, and that the cluster hostname is correct. |
| `npm run seed` says collections were left untouched | Seeding only fills empty collections by design. Delete the documents/collections you want to re-seed (or edit them in `/admin`) and run again. |
| CORS error from the Vercel frontend | Keep `https://agency-website-omega-lovat.vercel.app` (including `https://`, or a custom domain if used) in `CLIENT_ORIGIN` on Render/Vercel, and make sure `window.FOLD_API_BASE` in `js/config.js` points to the API URL for split deployments. |
| Admin login succeeds but requests return 401 | Cookie is `Secure` only in production with HTTPS; ensure you are using `https://` on Render. Local HTTP dev works because `NODE_ENV=development`. Confirm `TRUST_PROXY=1` on Render. |
| Rate-limited too quickly on Render | Set `TRUST_PROXY=1` so the real client IP is used; adjust limits in `server/src/middleware/rateLimit.js`. |
| Enquiries save but no email arrives | Check `RESEND_API_KEY`, verified `MAIL_FROM` domain, `OWNER_EMAIL`, and the `emailStatus` in the admin enquiry detail. Resend failures never block saving. |
| Image upload returns 503 / “Cloudinary is not configured” | Add `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` to the server env and restart. Or paste an image URL instead. |
| Frontend shows “Live portfolio unavailable — showing saved work.” | The browser could not reach the API: start the Express server, or set the correct `window.FOLD_API_BASE` in `js/config.js` for split deployment. |
| `npm test` fails downloading MongoDB | `mongodb-memory-server` needs internet access on first run to fetch the MongoDB binary; subsequent runs use the cache. |
