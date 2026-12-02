# Assignable — AI Assignment Breakdown

A cross-browser extension (**Manifest V3**) for **Chrome**, **Microsoft Edge**, and **Firefox** that captures screenshots, region snips, or PDFs of assignment prompts and uses multimodal AI to extract deadlines, generate actionable subtasks, estimate study time, and export checklists to Markdown or `.ics` calendar files.

## Features

- **Three Capture Modes + Stitching & Selective Pages**
  - **Region / Crop Snipping Tool:** Shadow DOM overlay (`src/content/snipper.ts`) with crosshair selection, live dimensions, and `OffscreenCanvas` cropping in the background worker.
  - **Visible Tab Screenshot & Multi-Page Capture Stitcher:** Capture a single viewport or turn on **Multi-Shot** mode to snap 2–3+ pages of a long assignment and stitch them vertically before analysis.
  - **PDF & Word (`.docx`) Upload with Page Selection:** Drag-and-drop PDF or `.docx` parsing (local `pdfjs-dist` with canvas fallback for scanned PDFs, plus local `jszip` OOXML parsing for Word documents) with an interactive page/section selector (`1-3, 5`), plus automatic detection when the active tab is a `.pdf`.
- **Multimodal AI Breakdown**
  - Supports **Google Gemini** (`gemini-2.5-flash`, `gemini-2.5-pro`) and **OpenAI** (`gpt-4o-mini`, `gpt-4o`) via standard `fetch` with strict JSON schema output.
  - Extracts assignment title, course/subject, deadline (`isoDate` + confidence, with an interactive date-time popup picker fallback), summary, and prioritized subtasks.
  - Cancel in-flight image or PDF processing at any time before tasks are generated.
- **Side Panel / Sidebar Workspace & Minimal Popup**
  - Chrome/Edge `sidePanel` and Firefox `sidebar_action` workspace with assignment dashboard sorted by nearest deadline, countdown badges, and progress bars.
  - Interactive checklist with alternating task colors, task headings (`Task N` / `Step N.M`), inline time editing, reordering, custom subtasks, and **Break down further** (preserving the parent task's color and heading).
  - Study session buffer multipliers (`1.0x`, `1.25x`, `1.5x`, or custom `0.25x`–`4.0x`) and Light / Dark / System theme support.
  - **Export Options:** Copy as Markdown (for Notion / Obsidian) and download `.ics` calendar files containing both the deadline event and scheduled study blocks.

## Tech Stack

- **Extension Platform:** Cross-browser Manifest V3 via `webextension-polyfill` (Chrome & Edge `sidePanel` + `service_worker`, Firefox `sidebar_action` + `background.scripts`)
- **Frontend:** React 18, TypeScript, Tailwind CSS, Lucide Icons
- **Bundler:** Vite (multi-target build producing `dist-chrome/`, `dist-edge/`, and `dist-firefox/`)
- **Document Engines:** `pdfjs-dist` (bundled locally in `assets/pdf.worker.min.mjs` for strict MV3 CSP compliance) & `jszip` for client-side `.docx` parsing
- **Testing:** Vitest

## Getting Started

### Prerequisites

- Node.js 18+ and npm
- Google Chrome, Microsoft Edge, or Mozilla Firefox (121+)

### Install & Build

```bash
npm install
npm run build:all
```

This runs TypeScript type-checking (`tsc --noEmit`) and builds three ready-to-load extension directories:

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

## Load Unpacked Locally

1. Run `npm run build:all`.
2. Load the matching build folder in your browser:
   - **Chrome:** Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `dist-chrome/`.
   - **Microsoft Edge:** Open `edge://extensions`, enable **Developer mode**, click **Load unpacked**, and select `dist-edge/`.
   - **Firefox:** Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on...**, and select `dist-firefox/manifest.json`.
3. Open **Assignable**, open **Settings** (gear icon), and enter your Google Gemini or OpenAI API key (stored locally on your device).

## Packaging for Store Submission

When submitting to the Chrome Web Store, Microsoft Edge Add-ons, or Firefox Add-ons (AMO), zip the **contents** inside each `dist-*` folder (so `manifest.json` sits at the root of the `.zip`, not inside a subfolder):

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

## Project Structure

```text
├── build.target.mjs           # Browser target resolver & dynamic MV3 manifest generator
├── scripts/build.mjs          # Multi-target build runner (chrome, edge, firefox, all)
├── public/icons/              # Extension icons (16, 48, 128 px)
├── src/
│   ├── background/index.ts    # Service worker / event page (capture, crop, session state)
│   ├── content/snipper.ts     # Shadow DOM region selection overlay
│   ├── components/            # Shared React UI components
│   ├── hooks/useTheme.ts      # Light / Dark / System theme hook
│   ├── popup/                 # Minimal action popup launcher
│   ├── sidepanel/             # Primary Side Panel / Sidebar workspace
│   ├── types/index.ts         # Shared TypeScript interfaces
│   └── utils/                 # browserApi, AI client, PDF parser, storage, exporters & tests
├── popup.html
├── sidepanel.html
├── vite.config.ts
└── vite.content.config.ts
```

## License

MIT — see [LICENSE](LICENSE).
