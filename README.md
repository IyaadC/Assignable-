# Assignable — AI Assignment Breakdown

A cross-browser extension (**Manifest V3**) for **Chrome**, **Microsoft Edge**, and **Firefox** that captures screenshots, region snips, PDFs, and Word (`.docx`) assignment prompts and turns them into actionable checklists, time estimates, study timers, and calendar exports.

> Looking for store-ready descriptions and permission justifications? See [STORE_LISTING.md](STORE_LISTING.md) for **Chrome Web Store**, **Microsoft Edge Add-ons**, and **Firefox Add-ons (AMO)** listings.

---

## Features

- **Three Capture Modes + Multi-Page Stitching & Selective Pages**
  - **Region / Crop Snipping Tool:** Shadow DOM overlay (`src/content/snipper.ts`) with crosshair selection, live dimensions, and `OffscreenCanvas` cropping in the background worker.
  - **Visible Tab Screenshot & Multi-Page Capture Stitcher:** Capture a single viewport or toggle **Multi-Shot** mode to snap 2–3+ pages of a long prompt and stitch them vertically before analysis.
  - **PDF & Word (`.docx`) Upload with Page Selection:** Local client-side `pdfjs-dist` (with canvas render fallback for scanned PDFs) and `jszip` OOXML `.docx` parser with an interactive page/section picker (`1-3, 5`), plus automatic `.pdf` tab detection.
- **Flexible AI Engine (Automatic Chrome Built-In AI + Free Cloud Keys)**
  - **Automatic Chrome Built-In AI (`LanguageModel` / Gemini Nano):** Zero-key, on-device inference on supported Chrome 138+ desktop hardware, with automatic fallback to your configured cloud provider if unsupported or if a large PDF exceeds local limits.
  - **Multi-Provider Cloud Support (Works on Chrome, Edge & Firefox):** Supports **Google Gemini** (with `404`/`503` and optional `429` model rotation across `2.5-flash` → `3.5-flash-lite` → `3.8-flash`), **OpenRouter** (`:free` vision & text models, no phone SMS required), **Mistral AI** (Free mode), and **OpenAI** (`gpt-4o-mini`, `gpt-4o`).
  - Extracts assignment title, course/subject, deadline (`isoDate` + confidence, with an interactive calendar/time picker), summary, and prioritized subtasks.
  - Cancel in-flight image or document processing anytime before tasks are created.
- **ADHD-Friendly Focus Mode, Micro-Steps & Built-In Timer**
  - **Single-Task Focus Mode:** Spotlight one incomplete subtask at a time with **Done & Next Step**, **Skip for Now**, and a **5-Minute Warm-Up** starter.
  - **Micro-Step Breakdown:** Split large tasks into 5–15 minute micro-steps via AI or offline starter templates + manual entry.
  - **Built-In Subtask Timer:** Persistent countdown/stopwatch timer with `+5m`, actual time tracking, and a gentle completion chime.
- **Side Panel / Sidebar Workspace & Export Tools**
  - Native Chrome/Edge `sidePanel` and Firefox `sidebar_action` dashboard sorted by nearest deadline, with countdown badges and progress bars.
  - Interactive checklist with alternating task colors, headings (`Task N` / `Step N.M`), inline time editing, reordering, custom subtasks, **Break down further**, custom study buffer multipliers (`1.0x`, `1.25x`, `1.5x`, or custom `0.25x`–`4.0x`), and Light / Dark / System theme support.
  - **Exports:** Copy formatted Markdown checklists (for Notion / Obsidian) or download `.ics` calendar files containing both the assignment deadline and scheduled study blocks.

---

## Setup Guide

### 1. How AI Works in Assignable
Assignable is **100% client-side**—there is no tracking server or third-party backend storing your coursework. Your assignments, timers, and API keys stay strictly in local browser storage.

Assignable uses two AI modes:

1. **Built-In Browser AI (Free, Zero API Key — Chrome 138+ Default / Edge Flag-Gated)**
   - With **Prefer Built-in Browser AI automatically when available** enabled (default **ON**), Assignable checks the browser's `LanguageModel` (Prompt API) status automatically.
   - When status is **`Available`**, Assignable runs locally on your machine with **no API key and no cloud quota usage**.
   - If status is **`Downloadable`**, open **Assignable → Settings** and click **Download On-Device Model** once—the browser downloads the model into its own internal user data folder (on Windows Chrome: `%LOCALAPPDATA%\Google\Chrome\User Data\OptGuideOnDeviceModel\`, ~3–4 GB; uninstalling the extension does not delete this shared browser component).
   - **Why it usually shows `Unavailable` in Microsoft Edge & Firefox:**
     - **Microsoft Edge:** Edge does *not* share Chrome's Gemini Nano runtime. Edge uses its own local model (Phi-4-mini / Aion Instruct) which is **disabled by default in Edge Stable** and typically requires enabling **Prompt API** in `edge://flags` (primarily on Edge Canary/Dev/preview builds, `158+`) plus checking `edge://on-device-internals` for *Medium*/*High* device performance class. Depending on the Edge build, the local model may also be text-only (screenshots automatically fall back to your cloud provider).
     - **Firefox:** Firefox does not implement Chrome's `LanguageModel` API, so Assignable automatically uses your configured Cloud AI key.
   - Whenever your browser/hardware is **`Unavailable`** (e.g., Firefox, default Edge Stable, or an 8 GB laptop) or a large document exceeds local context limits, Assignable falls back cleanly to your Cloud AI key.

2. **Cloud AI API Keys (Works Everywhere: Chrome, Edge & Firefox)**
   - **Google Gemini** — Free tier available (Google account only, no credit card).
   - **OpenRouter** — Free tier available (`:free` vision/text models, no credit card, no phone SMS).
   - **Mistral AI** — Free mode available (no credit card; requires mobile SMS verification).
   - **OpenAI** — Paid (pay-as-you-go billing required).

---

### 2. PC & Browser Requirements

#### Cloud Mode (Recommended for Firefox & All Laptops)
- **OS:** Windows, macOS, Linux, or ChromeOS.
- **Hardware:** Any standard laptop (4 GB / 8 GB RAM works fine).
- **Browser:** Google Chrome, Microsoft Edge, or Mozilla Firefox **121+**.
- **Network:** Internet connection to call your selected AI provider directly.

#### Built-In On-Device AI Mode (Chrome Default / Edge Experimental — Optional)
- **Chrome (Recommended for On-Device AI):** Google Chrome **138 or newer** (desktop only) on Windows 10/11, macOS 13+ (Ventura+), Linux, or Chromebook Plus, with **≥ 22 GB free storage** on the Chrome profile drive and either **> 4 GB VRAM** or **16+ GB RAM with 4+ CPU cores**.
- **Microsoft Edge:** Requires a build supporting Edge's on-device **Prompt API** (`edge://flags` → search **Prompt API** → **Enabled** → **Restart**, commonly Edge Dev/Canary `158+`), plus an unmetered connection, sufficient free disk space, and *Medium* or *High* device performance class in `edge://on-device-internals`. Standard Edge Stable users should expect to use **Cloud Mode**.
- **Firefox:** Not supported (uses **Cloud Mode**).

---

### 3. How to Get an API Key (Free vs. Paid)

All keys are saved locally in extension storage and only sent directly to your chosen provider.

#### Google Gemini (Free Tier — Recommended Cloud Option)
- **Cost & Verification:** **Free** tier available (no credit card required; Google account only).
- **Steps:**
  1. Visit [Google AI Studio API Keys](https://aistudio.google.com/apikey) and sign in.
  2. Click **Create API key** and choose or create a Google Cloud project.
  3. Copy the key (`AIzaSy...`).
  4. In **Assignable → Settings**, select **Google Gemini**, paste your key, and click **Save Settings**.
- **Quota Stretch Tip:** Keep **Auto-fallback to newer models (`404`/`503`)** and **Also fall back across models on rate limit (`429`)** enabled. Assignable tries `gemini-2.5-flash` first and automatically rotates to `gemini-3.5-flash-lite` and `gemini-3.8-flash` if one model hits temporary rate limits.

#### OpenRouter (Free Tier — Best No-SMS Backup & Great for Firefox)
- **Cost & Verification:** **Free** `:free` models available (no credit card and **no phone SMS verification**).
- **Limits:** **50 requests/day** (20 RPM) on new free accounts; expands to **1,000 requests/day** if the account holds \$10+ lifetime credits.
- **Steps:**
  1. Visit [OpenRouter Keys](https://openrouter.ai/keys) and sign in with Google, GitHub, or email.
  2. Click **Create Key**, name it (e.g., `Assignable`), and copy the `sk-or-v1-...` key.
  3. In **Assignable → Settings**, select **OpenRouter** (default model `openrouter/free` automatically routes to free vision-capable models for screenshots), paste your key, and save.

#### Mistral AI (Free Mode — Requires SMS Verification)
- **Cost & Verification:** **Free mode** available (no credit card, **mobile SMS verification required**; VoIP numbers are usually rejected).
- **Limits & Note:** Tighter rate limit (~1 req/sec) and monthly cap; Mistral's free tier may log prompts unless you opt out in their Admin Console.
- **Steps:**
  1. Sign up and verify your phone at [Mistral La Plateforme Console](https://console.mistral.ai/).
  2. Open **API Keys → Create new key** and copy it.
  3. In **Assignable → Settings**, select **Mistral AI** (`mistral-small-latest` handles both text and screenshots), paste your key, and save.

#### OpenAI (Paid — Pay-As-You-Go)
- **Cost & Verification:** **Paid** (requires active billing/prepaid credits; `gpt-4o-mini` costs fractions of a cent per typical assignment).
- **Steps:**
  1. Add billing credits at [OpenAI API Keys](https://platform.openai.com/api-keys) (**Settings → Billing**).
  2. Click **Create new secret key** (`sk-proj-...`).
  3. Select **OpenAI** in **Assignable → Settings**, paste your key, and save.

---

### 4. How to Use Assignable

#### Capturing Assignments
1. **Snip Area:** Click **Snip Area** in the toolbar popup or Side Panel/Sidebar and drag a box over your Canvas, Blackboard, or course webpage prompt. Press `Esc` anytime to cancel.
2. **Capture Tab:** Click **Full Page Capture** / **Capture Tab** to capture the currently visible viewport.
3. **Multi-Page Capture Stitcher:** For multi-screen prompts, toggle **Multi-Shot Stitcher ON**, scroll and take 2–3+ **Snip** or **Tab** shots, review the combined preview, and click **Stitch & Analyze**.
4. **PDF & Word (`.docx`) Upload:** Click **PDF / Word** (or **Select Pages** when viewing a `.pdf` tab), drop your syllabus or prompt, pick specific pages/sections (e.g., `1-3, 5`), and click **Analyze**. *(Convert legacy `.doc` files to `.docx` or `.pdf` first.)*
5. **Cancel Processing:** Click **Cancel** anytime while an image or file is running to abort before tasks are added.

#### Organizing & Finishing Work
- **Task Headings & Color Grouping:** Main tasks (`Task 1`, `Task 2`, ...) alternate colors; **Break down further** keeps sub-steps (`Step 2.1`, `Step 2.2`, ...) grouped under the parent task's heading and color.
- **Single-Task Focus Mode:** Switch to **Focus** (or enable **Default to Single-Task Focus Mode** in Settings) to show one task at a time with **Done & Next Step**, **Skip for Now**, and a **5-Minute Warm-Up**.
- **Micro-Steps:** Click **Micro-steps** on any task to break it into 5–15 minute mini-steps via AI or offline templates.
- **Built-In Subtask Timer:** Run countdown/stopwatch sessions per task, add `+5m`, persist timing across panel closes, and compare actual minutes vs. estimates.
- **Custom Study Buffer:** Pick `1.0x`, `1.25x`, `1.5x`, or **Custom** (`0.25x`–`4.0x`) in **Settings**.
- **Export:** Copy checklists as **Markdown** or export **`.ics` calendar files** with the due date and study sessions.

---

## Tech Stack

- **Extension Platform:** Cross-browser Manifest V3 via `webextension-polyfill` (Chrome & Edge `sidePanel` + `service_worker`, Firefox `sidebar_action` + `background.scripts`)
- **Frontend:** React 18, TypeScript, Tailwind CSS, Lucide Icons
- **Bundler:** Vite (multi-target build producing `dist-chrome/`, `dist-edge/`, and `dist-firefox/`)
- **Document Engines:** `pdfjs-dist` (bundled locally in `assets/pdf.worker.min.mjs` for strict MV3 CSP compliance) & `jszip` for client-side `.docx` parsing
- **Testing:** Vitest

---

## Developer Quick Start

### Prerequisites
- Node.js 18+ and npm
- Google Chrome, Microsoft Edge, or Mozilla Firefox (121+)

### Install & Build
```bash
npm install
npm run build:all
```

Outputs three ready-to-load folders:
- `dist-chrome/` (`npm run build:chrome`)
- `dist-edge/` (`npm run build:edge`)
- `dist-firefox/` (`npm run build:firefox`)

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run build:chrome` | Build Chrome MV3 bundle into `dist-chrome/` |
| `npm run build:edge` | Build Microsoft Edge MV3 bundle into `dist-edge/` |
| `npm run build:firefox` | Build Firefox MV3 bundle into `dist-firefox/` |
| `npm run build:all` | Type-check and build Chrome, Edge, and Firefox bundles sequentially |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm run test` | Run unit tests with Vitest |
| `npm run dev` | Start Vite dev server for UI iteration |

### Load Unpacked Locally
1. Run `npm run build:all`.
2. Load the matching folder:
   - **Chrome:** `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select `dist-chrome/`.
   - **Microsoft Edge:** `edge://extensions` → enable **Developer mode** → **Load unpacked** → select `dist-edge/`.
   - **Firefox:** `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on...** → select `dist-firefox/manifest.json`.

### Packaging for Store Submission
Zip the **contents** inside each `dist-*` folder so `manifest.json` sits at the root of the archive:

```powershell
# PowerShell (run from project root after npm run build:all)
Compress-Archive -Path dist-chrome\* -DestinationPath assignable-chrome.zip -Force
Compress-Archive -Path dist-edge\* -DestinationPath assignable-edge.zip -Force
Compress-Archive -Path dist-firefox\* -DestinationPath assignable-firefox.zip -Force
```

```bash
# macOS / Linux
(cd dist-chrome && zip -r ../assignable-chrome.zip .)
(cd dist-edge && zip -r ../assignable-edge.zip .)
(cd dist-firefox && zip -r ../assignable-firefox.zip .)
```

---

## Project Structure

```text
├── build.target.mjs           # Browser target resolver & dynamic MV3 manifest generator
├── scripts/build.mjs          # Multi-target build runner (chrome, edge, firefox, all)
├── public/icons/              # Extension icons (16, 48, 128 px)
├── src/
│   ├── background/index.ts    # Service worker / event page (capture, crop, session state)
│   ├── content/snipper.ts     # Shadow DOM region selection overlay
│   ├── components/            # Shared React UI components (Focus, Micro-steps, Timer, Settings)
│   ├── hooks/useTheme.ts      # Light / Dark / System theme hook
│   ├── popup/                 # Minimal action popup launcher
│   ├── sidepanel/             # Primary Side Panel / Sidebar workspace
│   ├── types/index.ts         # Shared TypeScript interfaces
│   └── utils/                 # browserApi, builtInAi, aiClient, pdfParser, docxParser, storage, exporters & tests
├── PRIVACY.md                 # Extension privacy policy
├── STORE_LISTING.md           # Chrome Web Store, Edge Add-ons & Firefox AMO store copy
├── popup.html
├── sidepanel.html
├── vite.config.ts
└── vite.content.config.ts
```

## License

MIT — see [LICENSE](LICENSE).
