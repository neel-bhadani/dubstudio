# DubStudio Restructuring Guide

How to use this: work top to bottom. Each phase is safe to ship on its own —
don't start Phase 2 until Phase 1 is merged and smoke-tested. Every step names
the exact file(s) to touch. Code blocks marked **NEW FILE** are meant to be
created as-is (adjust names/paths to taste); code blocks marked **EDIT** show
what changes inside an existing file.

---

## 1. Target file structure

### Backend (`backend/src/`)

```
src/
├── config/
│   └── env.js                      NEW — validates & exports env vars at boot
├── errors/
│   └── ApiError.js                 NEW — the one ApiError class
├── controllers/                    unchanged filenames, bodies get thinner
│   ├── admin.controller.js
│   ├── auth.controller.js
│   ├── billing.controller.js
│   ├── chat.controller.js
│   ├── job.controller.js           EDIT — streamFile/streamVoice use streamRange.js
│   ├── language.controller.js
│   ├── musicGeneration.controller.js
│   ├── notification.controller.js
│   └── voice.controller.js
├── middlewares/
│   ├── auth.middleware.js          EDIT — exports verifyBearerToken() too
│   ├── admin.middleware.js         EDIT — reuses verifyBearerToken()
│   ├── upload.middleware.js        unchanged
│   └── apiKey.middleware.js        DELETE (unused) or finish it — your call, see §8
├── models/                         unchanged, minus dead fields once confirmed unused
│   └── Job.js                      EDIT (phase 3) — drop `clips`/`transcript`, add
│                                    `translation`/`lipSync` if you wire those stages in
├── routes/                         unchanged
├── seed/                           unchanged
├── services/
│   ├── pipeline/                   NEW — replaces the duplicated logic in job.service.js
│   │   ├── stages/
│   │   │   ├── frameAnalysis.js
│   │   │   ├── audioSeparation.js
│   │   │   ├── transcription.js
│   │   │   ├── faceTracking.js
│   │   │   ├── voiceCloning.js
│   │   │   ├── translation.js      NEW, optional — see §8
│   │   │   └── lipSync.js          NEW, optional — see §8
│   │   └── runPipeline.js          the single orchestrator
│   ├── job.service.js              EDIT — createJob/rerunJob shrink to ~15 lines each
│   ├── mediaAnalysis.service.js    unchanged (still the raw HTTP calls to each microservice)
│   ├── admin.service.js            unchanged
│   ├── auth.service.js             EDIT — imports ApiError instead of defining it
│   ├── billing.service.js          EDIT — same
│   ├── chat.service.js             EDIT — same
│   ├── language.service.js         unchanged
│   ├── musicGeneration.service.js  unchanged
│   ├── notification.service.js     unchanged
│   └── voice.service.js            unchanged
├── utils/
│   └── streamRange.js              NEW — shared HTTP range-streaming helper
└── server.js                       EDIT — reads config/env.js, tightens cors()
```

### Frontend (`frontend/src/`)

```
src/
├── App.jsx                         EDIT — shrinks to ~15 lines (Router + Routes only)
├── main.jsx                        unchanged
├── routes.jsx                      NEW — the actual <Routes> tree, moved out of App.jsx
├── AuthPage.jsx                    NEW — the ~350-line inline login/signup form, extracted
├── context/
│   └── AuthContext.jsx             NEW — one auth source of truth
├── layouts/
│   └── AppLayout.jsx               NEW — AppShell turned into a layout route (<Outlet/>)
├── components/
│   ├── layout/
│   │   ├── AppShell.jsx            DELETE — replaced by layouts/AppLayout.jsx
│   │   ├── AdminShell.jsx          same treatment, optional, see §7
│   │   ├── Sidebar.jsx             EDIT — reads user from AuthContext, no onLogout prop
│   │   ├── AdminSidebar.jsx        EDIT — same
│   │   └── MobileTopBar.jsx        unchanged
│   ├── blindsight/                 UNTOUCHED until you decide its fate — see §8
│   ├── pipeline/                   unchanged
│   ├── shared/                     unchanged (NotificationContext is already the right pattern)
│   └── ui/                         unchanged
├── constants/
│   ├── api.js                      EDIT — reads import.meta.env.VITE_API_URL
│   ├── routes.js                   EDIT — becomes complete + actually used
│   └── navigation.js               EDIT — every path pulled from ROUTES, no raw strings
├── services/
│   ├── api/
│   │   └── client.js               NEW — shared fetch wrapper (auth header, 401 handling, JSON)
│   ├── authService.js              EDIT — calls apiClient
│   ├── jobService.js               EDIT — same
│   ├── voiceService.js             EDIT — same
│   ├── languageService.js          EDIT — same
│   ├── billingService.js           EDIT — same
│   ├── chatService.js              EDIT — same
│   ├── musicService.js             EDIT — same
│   ├── videoGeneratorService.js    EDIT — same
│   ├── notificationService.js      EDIT — same
│   ├── adminService.js             EDIT — same
│   └── socketService.js            unchanged (not HTTP)
├── hooks/
│   ├── useAuth.js                  DELETE — logic moves into context/AuthContext.jsx
│   ├── useActiveNav.js             unchanged
│   ├── useIsMobile.js              unchanged
│   ├── useMediaQuery.js            unchanged
│   └── useScrollReveal.js          unchanged
├── utils/
│   ├── format.js                   EDIT — gains formatDuration() and formatTimeAgo()
│   └── errorScreenshot.js          unchanged
└── pages/
    ├── DashboardPage.jsx           EDIT — drop AppShell wrap + onLogout, use utils/format.js
    ├── JobsPage.jsx                EDIT — same treatment
    ├── VoicesPage.jsx              EDIT — same
    ├── LanguagesPage.jsx           EDIT — same
    ├── SettingsPage.jsx            EDIT — same
    ├── WatchPage.jsx               EDIT — same, use utils/format.js
    ├── NewDubPage.jsx              EDIT — same
    ├── admin/*.jsx                 EDIT — AdminShell version of the same treatment
    ├── music-generator/            NEW folder — MusicGeneratorPage split up, see §6
    │   ├── MusicGeneratorPage.jsx
    │   ├── useMusicGeneration.js
    │   ├── constants.js
    │   └── components/
    │       ├── WaveformViz.jsx
    │       └── MusicCard.jsx
    ├── VideoGeneratorPage.jsx      split later, same pattern as music-generator
    ├── VideoPlayerPage.jsx         split later, same pattern
    ├── ChatPage.jsx                split later, same pattern
    ├── JobDetailPage.jsx           split later, same pattern, use utils/format.js
    └── BillingPage.jsx             split later, same pattern
```

---

## 2. Phase 1a — Backend: remove duplication (low risk)

### Step 1 — Shared `ApiError`

**NEW FILE** `backend/src/errors/ApiError.js`
```js
export class ApiError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
  }
}
```

**EDIT** in `auth.service.js`, `billing.service.js`, `admin.service.js`, `chat.service.js`:
remove the local `class ApiError extends Error { ... }` block (it's the same 6 lines in
all four files) and add at the top:
```js
import { ApiError } from '../errors/ApiError.js';
```
Nothing else in those files changes — every `throw new ApiError(...)` call site stays identical.

### Step 2 — Shared JWT verification

**EDIT** `backend/src/middlewares/auth.middleware.js` — add an exported helper next to `requireAuth`:
```js
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET;

// Pulls a userId out of a request, checking (in order): Authorization header,
// then ?token= query param. Returns null instead of throwing — callers decide
// what "no user" means for their route.
export function verifyBearerToken(req) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.split(' ')[1] : req.query.token;
  if (!token) return null;
  try {
    return jwt.verify(token, JWT_SECRET).sub;
  } catch {
    return null;
  }
}

export function requireAuth(req, res, next) {
  const userId = verifyBearerToken(req);
  if (!userId) return res.status(401).json({ message: 'No token provided.' });
  req.userId = userId;
  next();
}
```

**EDIT** `backend/src/middlewares/admin.middleware.js` — reuse it instead of re-verifying:
```js
import { verifyBearerToken } from './auth.middleware.js';
import { User } from '../models/User.js';

export async function requireAdmin(req, res, next) {
  const userId = verifyBearerToken(req);
  if (!userId) return res.status(401).json({ message: 'No token provided.' });

  const user = await User.findById(userId).select('role');
  if (!user || user.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access required.' });
  }
  req.userId = userId;
  next();
}
```

**EDIT** `backend/src/controllers/job.controller.js` — `streamFile` and `streamVoice` both
had ~15 lines of manual `jwt.verify` — replace with:
```js
import { verifyBearerToken } from '../middlewares/auth.middleware.js';
// ...
streamFile: async (req, res, next) => {
  try {
    const userId = verifyBearerToken(req);
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });
    // ...rest of the method unchanged from here
```
(same one-line swap in `streamVoice`)

### Step 3 — Shared range-streaming helper

`streamFile` and `streamVoice` are ~90% identical past the auth check. Extract the
duplicated part:

**NEW FILE** `backend/src/utils/streamRange.js`
```js
import fs from 'fs';

/** Streams a file to `res`, honoring an HTTP Range header if present. */
export function streamFileWithRange(req, res, filePath, contentType) {
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ message: 'File not found on disk' });
  }
  const stat = fs.statSync(filePath);
  const total = stat.size;
  const range = req.headers.range;

  if (range) {
    const [startStr, endStr] = range.replace(/bytes=/, '').split('-');
    const start = parseInt(startStr, 10);
    const end = endStr ? parseInt(endStr, 10) : total - 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': contentType,
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { 'Content-Length': total, 'Accept-Ranges': 'bytes', 'Content-Type': contentType });
    fs.createReadStream(filePath).pipe(res);
  }
}
```

**EDIT** `job.controller.js`:
```js
import { streamFileWithRange } from '../utils/streamRange.js';
import path from 'path';

const MIME_MAP = {
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.ogg': 'video/ogg',
  '.mov': 'video/quicktime', '.mkv': 'video/x-matroska', '.avi': 'video/x-msvideo',
};

streamFile: async (req, res, next) => {
  try {
    const userId = verifyBearerToken(req);
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });
    const job = await jobService.getJobById(req.params.id, userId);
    if (!job?.audioFilePath) return res.status(404).json({ message: 'File not found' });
    const contentType = MIME_MAP[path.extname(job.audioFilePath).toLowerCase()] || 'application/octet-stream';
    streamFileWithRange(req, res, job.audioFilePath, contentType);
  } catch (err) { next(err); }
},

streamVoice: async (req, res, next) => {
  try {
    const userId = verifyBearerToken(req);
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });
    const job = await jobService.getJobById(req.params.id, userId);
    if (!job?.voiceCloning?.output_path) return res.status(404).json({ message: 'Cloned voice not found' });
    streamFileWithRange(req, res, job.voiceCloning.output_path, 'audio/wav');
  } catch (err) { next(err); }
},
```
`fs` and `jwt` imports can be removed from this file — both are now only used inside the two new shared modules.

### Step 4 — `apiKey.middleware.js`

It's imported nowhere. Either delete `backend/src/middlewares/apiKey.middleware.js`, or —
if you do plan to ship an external API-key path — finish the `// TODO: Validate apiKey
against Subscription/User records in DB` before it's ever wired into a route. Don't leave
it importable-but-insecure.

### Step 5 — Env validation at boot

**NEW FILE** `backend/src/config/env.js`
```js
const required = ['JWT_SECRET', 'MONGO_URI'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  throw new Error(`Missing required env vars: ${missing.join(', ')}`);
}

export const env = {
  port: process.env.PORT || 5000,
  mongoUri: process.env.MONGO_URI,
  jwtSecret: process.env.JWT_SECRET,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mlServiceUrl: process.env.ML_SERVICE_URL || 'http://ml-service:8000',
  audioServiceUrl: process.env.AUDIO_SERVICE_URL || 'http://audio-service:8001',
  speechServiceUrl: process.env.SPEECH_SERVICE_URL || 'http://speech-service:8002',
  translationServiceUrl: process.env.TRANSLATION_SERVICE_URL || 'http://translation-service:8003',
  voiceCloneServiceUrl: process.env.VOICE_CLONE_SERVICE_URL || 'http://voice-clone-service:8004',
  lipsyncServiceUrl: process.env.LIPSYNC_SERVICE_URL || 'http://lipsync-service:8005',
};
```
**EDIT** `server.js` — `import { env } from './config/env.js';` at the top (this line alone
makes the app crash immediately on boot if `JWT_SECRET` is missing, instead of failing
mysteriously on the first login attempt), then swap `process.env.X` reads for `env.x`
where convenient, and tighten:
```js
app.use(cors({ origin: env.clientUrl }));
```

---

## 3. Phase 1b — Frontend: remove duplication (low risk)

### Step 1 — API base URL actually reads the env var

**EDIT** `frontend/src/constants/api.js`
```js
export const API_BASE = `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api`;
```
This is the one-line fix that makes `VITE_API_URL` from `docker-compose.yml` actually do
something.

### Step 2 — Shared API client

**NEW FILE** `frontend/src/services/api/client.js`
```js
import { API_BASE } from '../../constants/api';

function authHeaders() {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request(path, { method = 'GET', body, isForm = false, signal } = {}) {
  const headers = { ...authHeaders() };
  if (!isForm && body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: isForm ? body : body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });

  if (res.status === 401) {
    localStorage.removeItem('token');
    if (!location.pathname.startsWith('/login')) location.href = '/login';
    throw new Error('Session expired');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `Request failed (${res.status})`);
  return data;
}

export const apiClient = {
  get: (path, opts) => request(path, { ...opts, method: 'GET' }),
  post: (path, body, opts) => request(path, { ...opts, method: 'POST', body }),
  put: (path, body, opts) => request(path, { ...opts, method: 'PUT', body }),
  delete: (path, opts) => request(path, { ...opts, method: 'DELETE' }),
  postForm: (path, formData, opts) => request(path, { ...opts, method: 'POST', body: formData, isForm: true }),
};
```
This is what fixes the "expired token just shows a generic error" problem — a 401 anywhere
now clears the token and redirects, once, in one place.

### Step 3 — Migrate each service file

Worked example, **EDIT** `frontend/src/services/authService.js` (full before/after):
```js
// before: hand-rolled fetch + authHeaders() defined locally in this file
// after:
import { apiClient } from './api/client';

export const authService = {
  async me({ signal } = {}) {
    const data = await apiClient.get('/auth/me', { signal });
    return data.user;
  },
  async login({ identifier, password }) {
    const data = await apiClient.post('/auth/login', { identifier, password });
    localStorage.setItem('token', data.token);
    return data.user;
  },
  async register(formData) {
    const data = await apiClient.post('/auth/register', formData);
    return data.message;
  },
  logout() {
    localStorage.removeItem('token');
  },
  hasToken() {
    return Boolean(localStorage.getItem('token'));
  },
};
```
Apply the same pattern — delete the local `authHeaders()`, delete the manual `fetch`/`res.ok`
blocks, call `apiClient.get/post/put/delete/postForm` instead — to the remaining 9 files:
`jobService.js`, `voiceService.js`, `languageService.js`, `billingService.js`,
`chatService.js`, `musicService.js`, `videoGeneratorService.js`, `notificationService.js`,
`adminService.js`. File uploads (e.g. `jobService.upload`) use `apiClient.postForm`.

### Step 4 — Make `constants/routes.js` real

**EDIT** `frontend/src/constants/routes.js` — replace the whole file with every route that
actually exists in `App.jsx` today:
```js
export const ROUTES = {
  LANDING: '/',
  LOGIN: '/login',
  SIGNUP: '/signup',
  PRODUCT: '/product',
  ABOUT: '/about',
  PRICING: '/pricing',
  CONTACT: '/contact',
  DASHBOARD: '/dashboard',
  JOBS: '/jobs',
  JOB_DETAIL: '/job/:id',
  JOB_PLAY: '/job/:id/play',
  WATCH: '/watch/:id',
  UPLOAD: '/upload',
  VOICES: '/voices',
  LANGUAGES: '/languages',
  VIDEO_GENERATOR: '/generate',
  MUSIC_GENERATOR: '/music',
  CLIPS: '/clips',
  BILLING: '/billing',
  SETTINGS: '/settings',
  CHAT: '/chat',
  ADMIN: '/admin',
  ADMIN_USERS: '/admin/users',
  ADMIN_JOBS: '/admin/jobs',
  ADMIN_PLANS: '/admin/plans',
  ADMIN_SUBSCRIPTIONS: '/admin/subscriptions',
  ADMIN_INVOICES: '/admin/invoices',
  ADMIN_VOICES: '/admin/voices',
  ADMIN_LANGUAGES: '/admin/languages',
  ADMIN_CHATS: '/admin/chats',
};
```
Dropped versus the old file: `PROCESSING`/`RESULTS` (pointed at routes that don't exist)
and the stale `ALL_JOBS: '/dashboard'` alias. Also dropped `/memories`, `/memories/:slug`,
`/test`, `/tunnel`, `/test-vintage`, `/episode/:id/play` — see §8, these need a decision
before they get a permanent home in the route table.

**EDIT** `frontend/src/constants/navigation.js` — the `Jobs` and `Chat` links currently
hardcode `'/jobs'` and `'/chat'` instead of using `ROUTES`; change both to
`ROUTES.JOBS` / `ROUTES.CHAT` now that those keys exist.

### Step 5 — De-duplicate `formatTimeAgo` / `formatDuration`

**EDIT** `frontend/src/utils/format.js` — add:
```js
export function formatDuration(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatTimeAgo(dateStr) {
  if (!dateStr) return '—';
  const diffMins = Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000);
  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins} min ago`;
  const hrs = Math.floor(diffMins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}
```
Then in each of `DashboardPage.jsx`, `admin/AdminDashboardPage.jsx`, `VideoGeneratorPage.jsx`,
`JobsPage.jsx`, `WatchPage.jsx`, `MusicGeneratorPage.jsx`, `JobDetailPage.jsx`: delete the
local `const formatTimeAgo = ...` / `const formatDuration = ...` and add
`import { formatTimeAgo, formatDuration } from '../utils/format';` (adjust relative path
for files in `pages/admin/`).

---

## 4. Phase 2 — Frontend: layout route + auth context (low risk, more files touched)

### Step 1 — One auth source of truth

**NEW FILE** `frontend/src/context/AuthContext.jsx`
```jsx
import { createContext, useContext, useState, useEffect } from 'react';
import { authService } from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    const ctrl = new AbortController();
    if (!authService.hasToken()) {
      setCheckingSession(false);
      return;
    }
    authService.me({ signal: ctrl.signal })
      .then(setUser)
      .catch(() => { if (!ctrl.signal.aborted) authService.logout(); })
      .finally(() => { if (!ctrl.signal.aborted) setCheckingSession(false); });
    return () => ctrl.abort();
  }, []);

  const handleLoginSuccess = (userData) => setUser(userData);
  const handleLogout = () => { authService.logout(); setUser(null); };

  return (
    <AuthContext.Provider value={{ user, checkingSession, handleLoginSuccess, handleLogout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
```
This is your existing `hooks/useAuth.js` logic, unchanged — just provided once instead of
re-run per component. **DELETE** `frontend/src/hooks/useAuth.js` once every import of it
points at `context/AuthContext.jsx` instead (same exported name `useAuth`, so it's a
one-line import-path change everywhere it's used).

**EDIT** `frontend/src/components/layout/Sidebar.jsx` — no functional change needed to the
`useAuth()` call itself, just the import path:
```js
import { useAuth } from '../../context/AuthContext';
```

### Step 2 — Layout route instead of manual wrapping

**NEW FILE** `frontend/src/layouts/AppLayout.jsx`
```jsx
import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { useTheme } from '../components/shared/ThemeContext';
import { useIsMobile } from '../hooks/useMediaQuery';
import Sidebar from '../components/layout/Sidebar';

export function AppLayout() {
  const { colors } = useTheme();
  const isMobile = useIsMobile();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div style={{ display: 'flex', minHeight: '100vh', width: '100%', color: colors.text, position: 'relative', zIndex: 1 }}>
      <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
      {isMobile && (
        <button onClick={() => setMobileOpen(true)} style={{ position: 'fixed', top: 14, left: 14, zIndex: 50 }}>
          {/* same hamburger icon markup that lived in AppShell.jsx */}
        </button>
      )}
      <main style={{ flex: 1, padding: isMobile ? '16px 16px 16px 56px' : '24px', maxWidth: 1200, width: '100%', margin: '0 auto' }}>
        <Outlet />
      </main>
    </div>
  );
}
```
`onLogout` is gone from the props entirely — `Sidebar` now reads `handleLogout` from
`useAuth()` directly (Step 1 above already gives it access).

**EDIT** every page that currently does this:
```jsx
// before
const DashboardPage = ({ onLogout }) => {
  return (
    <AppShell onLogout={onLogout}>
      {/* page content */}
    </AppShell>
  );
};
```
becomes:
```jsx
// after
const DashboardPage = () => {
  return (
    <>
      {/* page content, unindented one level */}
    </>
  );
};
```
Do this for: `DashboardPage.jsx`, `JobsPage.jsx`, `JobDetailPage.jsx`, `VoicesPage.jsx`,
`LanguagesPage.jsx`, `WatchPage.jsx`, `BillingPage.jsx`, `SettingsPage.jsx`,
`NewDubPage.jsx`, `ChatPage.jsx`, `VideoGeneratorPage.jsx`, `MusicGeneratorPage.jsx`,
`VideoPlayerPage.jsx` — 13 files, same two-line change each. **DELETE**
`components/layout/AppShell.jsx` once all 13 are migrated.

### Step 3 — Route tree moves out of `App.jsx`, nests under the layout

**NEW FILE** `frontend/src/routes.jsx` (trimmed to show the structural change — copy the
existing `<Route>` elements from `App.jsx` into the two groups below):
```jsx
import { Routes, Route } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { AppLayout } from './layouts/AppLayout';
import ProtectedRoute from './components/ProtectedRoute';
import AdminProtectedRoute from './components/AdminProtectedRoute';
import { ROUTES } from './constants/routes';
// ...page imports unchanged from App.jsx

export function AppRoutes() {
  return (
    <AnimatePresence mode="wait">
      <Routes>
        {/* public marketing routes, unchanged */}
        <Route path={ROUTES.LANDING} element={<PipelinePage />} />
        <Route path={ROUTES.LOGIN} element={<AuthPage />} />
        {/* ...ABOUT, PRICING, CONTACT, PRODUCT, SIGNUP as before */}

        {/* everything that used to be manually wrapped in AppShell */}
        <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
          <Route path={ROUTES.DASHBOARD} element={<DashboardPage />} />
          <Route path={ROUTES.JOBS} element={<JobsPage />} />
          <Route path={ROUTES.JOB_DETAIL} element={<JobDetailPage />} />
          {/* ...WATCH, UPLOAD, VOICES, LANGUAGES, VIDEO_GENERATOR, MUSIC_GENERATOR,
                 CLIPS, BILLING, SETTINGS, CHAT, JOB_PLAY as before, no onLogout prop */}
        </Route>

        {/* admin routes, same idea with AdminLayout if you extract one from AdminShell */}
      </Routes>
    </AnimatePresence>
  );
}
```
`ProtectedRoute` needs a small update since it currently likely reads from the old
`useAuth()` hook — repoint its import at `context/AuthContext.jsx` too.

### Step 4 — `App.jsx` shrinks to its real job

**EDIT** `frontend/src/App.jsx` — everything except the shell below moves to `routes.jsx`,
`AuthPage.jsx` (the ~350-line login/signup form + its `AuthField`/`AuthInput`/`TTSBackground`
helper components), and `layouts/AppLayout.jsx`:
```jsx
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { NotificationProvider } from './components/shared/NotificationContext';
import BackgroundLayer from './effects/BackgroundLayer';
import CustomCursor from './components/ui/CustomCursor';
import { AppRoutes } from './routes';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <NotificationProvider>
          <BackgroundLayer />
          <CustomCursor />
          <AppRoutes />
        </NotificationProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
```

---

## 5. Phase 3 — Backend: pipeline refactor (medium risk — this is the core product flow, test thoroughly)

### Step 1 — One stage module per microservice call

**NEW FILE** `backend/src/services/pipeline/stages/audioSeparation.js` (pattern is identical
for the other four — `frameAnalysis.js`, `transcription.js`, `faceTracking.js`,
`voiceCloning.js` — just swap in the matching `mediaAnalysisService` method and error label):
```js
import { mediaAnalysisService } from '../../mediaAnalysis.service.js';

export async function runAudioSeparation(filePath, originalName) {
  try {
    return await mediaAnalysisService.separateAudio(filePath, originalName);
  } catch (err) {
    return { error: err.message };
  }
}
```

### Step 2 — The orchestrator

**NEW FILE** `backend/src/services/pipeline/runPipeline.js` — this is the exact sequence
that's currently duplicated between `createJob` and `rerunJob` in `job.service.js`,
written once:
```js
import { Job } from '../../models/Job.js';
import { createNotification } from '../notification.service.js';
import { runFrameAnalysis } from './stages/frameAnalysis.js';
import { runAudioSeparation } from './stages/audioSeparation.js';
import { runTranscription } from './stages/transcription.js';
import { runFaceTracking } from './stages/faceTracking.js';
import { runVoiceCloning } from './stages/voiceCloning.js';

const SUPPORTED_VOICE_LANGUAGES = ['EN', 'ES', 'FR', 'ZH', 'JP', 'KR'];

function toBackendPath(audioServicePath) {
  return audioServicePath.replace('/app/output', '/app/audio-output');
}

// jobId/userId/title identify the job doc; filePath/originalFilename/language
// describe the source media. Same shape whether it's a first run or a re-run.
export async function runPipeline({ jobId, userId, title, filePath, originalFilename, language, notifyLabel = 'Job analysis' }) {
  const updates = {};

  updates.frameAnalysis = await runFrameAnalysis(filePath, originalFilename);
  updates.audioSeparation = await runAudioSeparation(filePath, originalFilename);

  updates.speechAnalysis = updates.audioSeparation?.vocals_path
    ? await runTranscription(toBackendPath(updates.audioSeparation.vocals_path), 'vocals.wav')
    : { error: 'no_vocals_available' };

  updates.characterAnalysis = await runFaceTracking(filePath, originalFilename);

  const targetLang = (language || 'en').toUpperCase();
  const hasSpeechSegments = updates.speechAnalysis?.segments?.length > 0;
  const hasVocalsPath = updates.audioSeparation?.vocals_path;

  if (!SUPPORTED_VOICE_LANGUAGES.includes(targetLang)) {
    updates.voiceCloning = { skipped: true, reason: `voice_clone_unsupported_language:${targetLang}` };
  } else if (!hasSpeechSegments || !hasVocalsPath) {
    updates.voiceCloning = { error: 'missing_transcription_or_reference_audio' };
  } else {
    const combinedText = updates.speechAnalysis.segments.map((s) => s.text || s.transcript).filter(Boolean).join(' ');
    updates.voiceCloning = await runVoiceCloning(
      toBackendPath(updates.audioSeparation.vocals_path),
      combinedText,
      targetLang,
      `${filePath}.cloned.wav`
    );
  }

  // A job only counts as "complete" if the stages required for a usable dub actually
  // succeeded. Adjust this list if frame/character analysis should also be required —
  // right now they're treated as supplementary metadata, not blockers.
  const requiredOk = !updates.audioSeparation?.error
    && !updates.speechAnalysis?.error
    && (updates.voiceCloning?.output_path || updates.voiceCloning?.skipped);

  updates.status = requiredOk ? 'complete' : 'failed';
  if (!requiredOk) {
    updates.errorMessage = [updates.audioSeparation?.error, updates.speechAnalysis?.error, updates.voiceCloning?.error]
      .filter(Boolean).join('; ');
  }

  await Job.findByIdAndUpdate(jobId, updates);

  try {
    await createNotification(userId, {
      type: 'job',
      title: requiredOk ? `${notifyLabel} complete` : `${notifyLabel} failed`,
      message: requiredOk
        ? `Your job "${title}" has finished processing.`
        : `Your job "${title}" hit an error: ${updates.errorMessage}`,
      link: `/job/${jobId}`,
    });
  } catch (notifErr) {
    console.error('Failed to create job notification:', notifErr);
  }
}
```
> **Behavior change, on purpose:** today `status` is hardcoded to `'complete'` even when
> every stage fails, and `errorMessage` is never set. The block above is the fix. Confirm
> the `requiredOk` definition matches what "a usable dub" means for you before shipping —
> this is a product call, not just a refactor.

### Step 3 — `job.service.js` shrinks

**EDIT** `backend/src/services/job.service.js` — `createJob` and `rerunJob` go from
~230 combined lines to about this:
```js
import { Job } from '../models/Job.js';
import { runPipeline } from './pipeline/runPipeline.js';

export const jobService = {
  createJob: async ({ userId, file, title, showName, language, voiceProfile }) => {
    const job = await Job.create({
      userId,
      title: title || file.originalname.replace(/\.[^/.]+$/, ''),
      showName: showName || '',
      originalFilename: file.originalname,
      audioFilePath: file.path,
      language: language || 'en',
      voiceProfile: voiceProfile || 'auto',
      status: 'processing',
      durationSeconds: 0,
    });

    runPipeline({
      jobId: job._id, userId: job.userId, title: job.title,
      filePath: file.path, originalFilename: file.originalname, language: job.language,
    }); // fire-and-forget, same as before

    return job;
  },

  // getJobById / listJobs / updateJob / deleteJob — unchanged, keep as-is

  rerunJob: async (id, userId) => {
    const job = await Job.findOne({ _id: id, userId });
    if (!job) return null;
    if (!job.audioFilePath || !fs.existsSync(job.audioFilePath)) return { error: 'file_missing' };
    if (job.status === 'processing') return { error: 'already_processing' };

    const updated = await Job.findByIdAndUpdate(id, {
      status: 'processing',
      frameAnalysis: undefined, audioSeparation: undefined, speechAnalysis: undefined,
      characterAnalysis: undefined, voiceCloning: undefined, errorMessage: undefined,
    }, { new: true });

    runPipeline({
      jobId: updated._id, userId: updated.userId, title: updated.title,
      filePath: updated.audioFilePath, originalFilename: updated.originalFilename,
      language: updated.language, notifyLabel: 'Job re-run',
    });

    return updated;
  },
};
```

---

## 6. Phase 4 — Split the big pages (repeatable pattern, medium risk)

`MusicGeneratorPage.jsx` (1,141 lines) as the worked example — it already has clean seams:

- Lines 9–50 (`MODELS`, `DURATIONS`, `GENRES`, `PROMPT_SUGGESTIONS`, `STATUS_CONFIG`) →
  **NEW FILE** `pages/music-generator/constants.js`
- Lines 70–111 (`WaveformViz`) → **NEW FILE** `pages/music-generator/components/WaveformViz.jsx`
- Lines 112–373 (`MusicCard`, ~260 lines on its own) →
  **NEW FILE** `pages/music-generator/components/MusicCard.jsx`
- The fetching/mutation logic inside the main component (generations list, create/cancel/
  delete handlers, polling effect) → **NEW FILE** `pages/music-generator/useMusicGeneration.js`,
  a hook returning `{ generations, loading, generate, cancel, remove }`
- What's left in `MusicGeneratorPage.jsx` itself is composition: the form markup + calls
  into the hook + renders `MusicCard`/`WaveformViz` — should land under ~150 lines.

Apply the same read-the-file-first-then-extract approach to `VideoGeneratorPage.jsx`,
`VideoPlayerPage.jsx`, `ChatPage.jsx`, `JobDetailPage.jsx`, `BillingPage.jsx`. Each has its
own natural seams (a data-fetching hook + one or two sub-components) — don't force the exact
music-generator shape onto them.

---

## 7. Optional cleanup

- `components/layout/AdminShell.jsx` — same wrap-per-page problem as `AppShell.jsx`, same
  fix (`AdminLayout` as a layout route). Lower priority since there are fewer admin pages.
- `admin.service.js` (318 lines, handles users/jobs/plans/subscriptions/invoices/voices/
  languages) — not urgent, but if it keeps growing it's a natural split into
  `admin/users.service.js`, `admin/billing.service.js`, etc.

---

## 8. Needs your decision before touching

- **`translation-service` / `lipsync-service`** (§1 backend tree, `stages/translation.js` /
  `stages/lipSync.js`): wire these into `runPipeline` now, or leave the pipeline at 5 stages
  for this round? Note the frontend already has UI copy for all 7 stages
  (`DashboardPage.jsx`'s `STAGE_LABELS` lists Separation → Transcription → Translation →
  Voice match → Synthesis → Lip-sync → Mux), so right now the product promises more than the
  backend delivers.
- **`components/blindsight/`**: live marketing site or leftover template? If it's live, it
  should move out of the product's component tree into its own top-level area rather than
  sit next to `pipeline/`/`ui/`. If it's dead, it's ~13 files and their routes
  (`/memories`, `/memories/:slug`) safe to delete.
- **`/clips`**: currently routes to `DashboardPage` — real planned feature (needs its own
  page) or should the nav item just go away for now?
- **`/test`, `/tunnel`, `/test-vintage`**: dev-only pages currently reachable in production.
  Gate behind `import.meta.env.DEV` or remove from the router entirely.
- **`/job/:id/play` vs `/episode/:id/play`**, and backend `/api/jobs` vs `/api/episodes`
  (same router, and the Mongo collection is literally named `episodes`): pick one name and
  retire the other, or keep both intentionally for backward compatibility — just make it a
  decision rather than a leftover.
- **`backend/.env`** was present in the archive you uploaded — worth confirming it's not
  committed to version control.

---

## 9. Suggested order

1. Backend Phase 1a (§2) — ship, smoke-test job upload/streaming/login still work
2. Frontend Phase 1b (§3) — ship, smoke-test every page still loads and API calls succeed
3. Frontend Phase 2 (§4) — ship, click through every route, confirm sidebar/logout still work
4. Backend Phase 3 (§5) — ship behind a staging job upload before trusting it with real users
5. Frontend Phase 4 (§6) — one page at a time, whenever you touch that page next
6. §8 decisions — whenever you're ready to make the call