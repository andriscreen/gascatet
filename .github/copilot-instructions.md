# GitHub Copilot Instructions — Daily Operations & Packing Activity Tracker

## 1. Project Overview & Domain Context
Build a real-time **Daily Activities & Operational Time Tracker** web application tailored for production support and warehouse/logistics preparation workflows (e.g., preparing & packing APD, ATK, consumables, receiving incoming goods, stock checking, and line distribution).

### Core Functional Philosophy
- **Low-Friction Field UX:** Users work hands-on on the floor. Logging, starting, pausing, switching, and completing tasks must take 1–2 taps.
- **Session-Based Real-Time Accuracy:** Activities do NOT just store a single total duration. Every continuous work block is recorded as a discrete time session (`started_at` -> `ended_at`), allowing exact timeline audits (e.g., `08:00–08:22` Packing APD -> `08:23–08:28` Receiving Goods -> `08:29–09:00` Resume Packing APD) while automatically aggregating net active duration.
- **Interrupt & Resume ("Hold & Switch"):** Starting or resuming a new task while another task is `in_progress` MUST automatically close the active session of the running task, move it to `on_hold`, and start a new session for the selected task.

---

## 2. Tech Stack & Architecture
- **Framework:** Nuxt 3 / Nuxt 4 (Vue 3 `<script setup lang="ts">`, Composition API, auto-imports).
- **UI Library:** `shadcn-vue` (Reka UI / Radix Vue primitives + Tailwind CSS) + `lucide-vue-next` icons.
- **Backend & Auth:** Supabase (`@nuxtjs/supabase`) with PostgreSQL, Supabase Auth, Realtime subscriptions, and strict Row Level Security (RLS).
- **Typography:** `Plus Jakarta Sans` or `DM Sans` (clean geometric sans-serif with `tabular-nums` for live timers and timestamps).

---

## 3. Visual Design System & Color Palette ("Holst" Blue Scale)
Follow a clean, airy, high-contrast card UI inspired by modern mobile-first health/productivity dashboards:
- **App Background:** `#F3F8FD` (Ice White / Soft Blue-Gray)
- **Elevated Card Surface:** `#FFFFFF` with subtle border `#D0E1F2` and soft shadow
- **Hero / Active Timer Card:** `#223A5E` (Deep Navy) with white text `#FFFFFF` and secondary label `#9FC0E3`
- **Primary Interactive / Accent:** `#355982` (Hover: `#223A5E`)
- **Secondary / Mid-Tone Accent:** `#4D79A8` & `#6E9ECC`
- **Muted / Metric Tile Surface:** `#D0E1F2` / `#E6F0FA` (used for 3-column summary tiles and circular Quick Access icon badges)
- **Status Semantics (harmonized with palette):**
  - `in_progress`: Deep Navy `#223A5E` + pulsing live indicator (`#6E9ECC` / emerald dot)
  - `on_hold`: Amber/Warm slate badge with `#4D79A8` accent ("Tertunda / Lanjutkan")
  - `done`: Soft `#D0E1F2` background with `#223A5E` checkmark
- **Border Radius & Shapes:**
  - Hero & Section Cards: `rounded-3xl` (`24px`)
  - Inner Metric Tiles & List Items: `rounded-2xl` (`16px`)
  - Buttons, Filter Chips, Search Inputs & Floating Nav: `rounded-full`

### CSS Variables Setup (`assets/css/tailwind.css`)
Map shadcn-vue tokens (`--background`, `--foreground`, `--primary`, `--secondary`, `--muted`, `--accent`, `--border`, `--card`) directly to the `#223A5E` – `#F3F8FD` palette in both `:root` and custom utility classes.

---

## 4. Responsive Layout Rules (Mobile-First to Desktop)
The UI must look native on **Mobile (< 768px)**, **Tablet (768px – 1024px)**, and **Desktop (> 1024px)**:
1. **Mobile (`< 768px`):**
   - Single-column scrollable layout (`max-w-md mx-auto` feel, full width with `px-4` padding) on `#F3F8FD`.
   - **Floating Bottom Pill Navigation:** Fixed dark navy (`#223A5E`) pill container at the bottom (`rounded-full`, `mx-4 mb-4`), showing active route with a white pill/icon highlight (`Home / Today`, `Timeline / Riwayat`, `Rekap / Laporan`, `Preset & Profil`).
2. **Tablet (`768px – 1024px`):**
   - 2-column responsive grid: Left column holds the **Hero Live Timer Card + Daily Overview 3-Stat Grid + Quick Access Presets**; Right column holds **On-Hold Tasks + Today's Activity & Session Timeline**.
3. **Desktop (`> 1024px`):**
   - Clean fixed Left Sidebar (`w-64`, `#FFFFFF` with `#D0E1F2` right border, `#223A5E` active pill states) replacing the bottom floating pill bar.
   - Main content area (`max-w-6xl mx-auto`) arranged in a 12-column grid (5 cols sticky timer/overview/quick-presets + 7 cols live activity feed, session breakdown, and filters).

---

## 5. Supabase Database Schema & Real-Time Timer Logic

### Tables Required
1. **`profiles`**: `id` (uuid, PK ref `auth.users`), `full_name`, `role_title` (e.g., `Production Support`), `work_area` (e.g., `Jatake`), `avatar_url`, `created_at`.
2. **`activity_presets`**: `id` (uuid, PK), `user_id` (uuid, FK), `title` (e.g., `Penyiapan & Packing APD`), `category` (`Penerimaan Barang` | `Penyiapan & Packing` | `Distribusi` | `Stock Opname` | `Lainnya`), `default_area` (text), `icon` (text), `sort_order` (int).
   - Seed default presets automatically for new users on first login!
3. **`activities`**: `id` (uuid, PK), `user_id` (uuid, FK), `title` (text), `category` (text), `target_area` (text, e.g., `Line Produksi`, `Gudang`, `Office`), `quantity` (int, nullable), `unit` (text, e.g., `paket`, `box`, `pcs`), `status` (`in_progress` | `on_hold` | `done`), `notes` (text), `blocker_note` (text), `activity_date` (date, default current local date), `created_at` (timestamptz), `completed_at` (timestamptz, nullable).
4. **`activity_sessions`**: `id` (uuid, PK), `activity_id` (uuid, FK `activities` ON DELETE CASCADE), `user_id` (uuid, FK), `started_at` (timestamptz NOT NULL), `ended_at` (timestamptz, nullable — `NULL` means currently running), `duration_seconds` (int, computed on close as `EXTRACT(EPOCH FROM (ended_at - started_at))::int`), `session_note` (text, nullable).

### Security & Realtime
- Enable RLS on all 4 tables (`auth.uid() = user_id` or `id` for profiles).
- Enable Supabase Realtime on `activities` and `activity_sessions` so multiple tabs/devices stay synchronized immediately.

### Client-Side Resilient Timer Calculation
- Never rely solely on `setInterval` increments for stored duration.
- Every 1 second (`useIntervalFn` from `@vueuse/core`), calculate live elapsed time as:
  `totalSeconds = sum(completedSessions.duration_seconds) + (activeSession ? diffInSeconds(now, activeSession.started_at) : 0)`
- Format live timer in `HH:MM:SS` using `tabular-nums`, and format session ranges in 24-hour `HH:mm` (e.g., `08:00 - 08:22 (22 mnt)`).

---

## 6. Complete Feature & Page Specifications

### A. Authentication Pages (`/login`, `/register`)
- **Design:** Centered split-card on desktop, clean `#F3F8FD` single-card on mobile with `#223A5E` header badge/branding.
- **Features:**
  - Email + Password sign in & sign up using `useSupabaseClient().auth`.
  - Validation states, loading spinner, friendly Indonesian error messages, and password visibility toggle.
  - Nuxt route middleware (`middleware/auth.global.ts`) protecting all app routes and redirecting authenticated users away from `/login`.

### B. Dashboard / Today View (`/`)
1. **Top Header:** User avatar, greeting (`Selamat Pagi/Siang/Sore, [Nama]`), current date, and notification/reminder bell button (alerts if a timer has been running > 2 hours without pause).
2. **Hero Active Timer Card (`#223A5E`):**
   - If an activity is `in_progress`: Shows category pill, activity title, target area, live ticking `HH:MM:SS` display, current session start time (`Mulai sesi: 08:29`), and 3 large touch-friendly pill buttons:
     - **Pause / Hold** (`#355982` / `#4D79A8` button) -> closes active session, sets status to `on_hold`.
     - **Selesai (Done)** (`#FFFFFF` pill with `#223A5E` text) -> closes active session, optionally prompts quick output quantity (`jumlah paket/box`), sets status to `done`.
     - **Ganti Aktivitas** -> opens quick-switch drawer/modal to start another task immediately.
   - If idle (no active timer): Shows `"Siap Mulai Aktivitas"`, quick-start CTA button, and total active work duration today.
3. **Daily Overview Card (3-Column Metric Grid inside white `rounded-3xl` card):**
   - Tile 1 (`#F3F8FD` / `#D0E1F2` tint): **Total Durasi Aktif** (e.g., `4j 15m`)
   - Tile 2: **Aktivitas Selesai** (e.g., `6` tugas)
   - Tile 3: **Tertunda (On Hold)** (e.g., `1` tugas)
4. **Quick Access Presets (Horizontal scroll on mobile / 4-col circular icon grid):**
   - Circular `#F3F8FD` / `#D0E1F2` icon buttons with `#223A5E` Lucide icons (matching reference layout):
     - `Packing APD`, `Packing ATK`, `Terima Barang`, `Distribusi`, `+ Custom`
   - Tapping any preset opens a fast-start sheet (pre-filled title, category, area, optional qty) OR 1-tap instant start (automatically pausing any currently running activity).
5. **On-Hold / Perlu Dilanjutkan Section (Highlighted when `on_hold` count > 0):**
   - Cards showing paused tasks, accumulated duration so far (e.g., `Sudah jalan 22 mnt`), previous session timestamp, and a prominent **"Lanjutkan"** pill button.
6. **Today's Activity & Session Timeline:**
   - Expandable accordion/cards per activity showing:
     - Total accumulated duration + status badge + category + target area + output qty.
     - **Exact Session Log Breakdown:** e.g.:
       - `Sesi 1: 08:00 – 08:22` (22 mnt)
       - `Sesi 2: 08:29 – 09:00` (31 mnt)
     - **Session Time Editor & Manual Entry:** Ability to adjust `started_at` / `ended_at` of a session (with validation preventing overlapping/negative durations) or add a manual forgotten activity.

### C. Timeline & Riwayat (`/history`)
- Date picker & date-range filter, search bar (`rounded-full` white input matching reference screen 2), category filter chips (`Semua`, `APD`, `ATK`, `Penerimaan Barang`, `Distribusi`, `Stock Opname`), and status filter (`Done`, `On Hold`).
- Chronological vertical timeline view showing exact time blocks across the day (including gaps between tasks).

### D. Rekap & Laporan (`/reports`)
- Period selector: `Hari Ini`, `Minggu Ini`, `Bulan Ini`, `Custom Range`.
- **Category Breakdown:** Visual horizontal progress bars / donut summary in `#223A5E` – `#9FC0E3` shades showing total minutes/hours and percentage per category (e.g., APD vs ATK vs Terima Barang) + average duration per task type.
- **Export Actions:**
  - **1-Click Copy WhatsApp / Standup Text:** Formats date, completed tasks, exact durations, output quantities, and blockers into clean copy-pasteable text.
  - **Download CSV / Excel-compatible report** with full activity and session details.

### E. Preset & Profil (`/settings`)
- Manage custom `activity_presets` (add, edit, reorder, delete preset buttons for Quick Access).
- Manage `target_area` options (e.g., `Line Produksi`, `Gudang Utama`, `Office`, `QC`).
- Edit user profile (`full_name`, `role_title`, `work_area`) and Sign Out button.

---

## 7. Coding Standards & Folder Structure
Generate clean, modular TypeScript files following this structure:
- `types/database.ts` — Strong TypeScript interfaces for `Profile`, `ActivityPreset`, `Activity`, `ActivitySession`, and `ActivityWithSessions`.
- `composables/useActivityTimer.ts` — Core state machine handling `startActivity()`, `pauseActivity()`, `resumeActivity()`, `switchActivity()`, `completeActivity()`, `updateSessionTime()`, and live `now` ticker.
- `composables/useReports.ts` — Aggregations by category, daily totals, average task benchmarks, CSV generator, and WhatsApp text formatter.
- `components/layout/AppNavigation.vue` — Responsive switcher (Floating Navy Pill on mobile `< md`, Fixed Sidebar on desktop `>= lg`).
- `components/timer/HeroTimerCard.vue` — Deep navy `#223A5E` active timer card with large touch controls.
- `components/timer/QuickPresetGrid.vue` — Circular icon quick-start buttons.
- `components/activity/ActivityCard.vue` — Expandable activity item showing session timestamps (`08:00 - 08:22`), notes, blocker badge, and edit modal trigger.
- `components/activity/SessionEditDialog.vue` — Modal/Drawer (`Dialog` on desktop, `Drawer` on mobile) to edit session start/end times or add manual logs.
- `supabase/migrations/001_initial_schema.sql` — Complete SQL migration with tables, indexes, RLS policies, and default preset trigger on user signup.

---

## 8. Execution Instructions for Copilot
When asked to scaffold or implement this project:
1. Start by providing the complete `supabase/migrations/001_initial_schema.sql` and `types/database.ts`.
2. Configure Tailwind + `shadcn-vue` theme variables using the exact `#223A5E`, `#355982`, `#4D79A8`, `#6E9ECC`, `#9FC0E3`, `#D0E1F2`, `#F3F8FD` palette.
3. Implement `composables/useActivityTimer.ts` ensuring zero race conditions when switching activities (`on_hold` previous -> `in_progress` new).
4. Build all pages (`/login`, `/register`, `/`, `/history`, `/reports`, `/settings`) with full mobile-to-desktop responsiveness, Indonesian UI copy, and zero placeholder `TODO` comments.