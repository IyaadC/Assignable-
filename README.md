# Assignable — AI Assignment Breakdown

A Chrome / Chromium browser extension (**Manifest V3**) that captures screenshots, region snips, or PDFs of assignment prompts and uses multimodal AI to extract deadlines, generate actionable subtasks, estimate study time, and export checklists to Markdown or `.ics` calendar files.

## Features

- **Three Capture Modes**
  - **Region / Crop Snipping Tool:** Shadow DOM overlay (`src/content/snipper.ts`) with crosshair selection, live dimensions, and `OffscreenCanvas` cropping in the background service worker.
  - **Visible Tab Screenshot:** One-click viewport capture via `chrome.tabs.captureVisibleTab`.
  - **PDF Upload & Active Tab Detection:** Drag-and-drop PDF parsing via local `pdfjs-dist` (with automatic canvas-rendering fallback for scanned PDFs), plus automatic detection when the active browser tab is viewing a `.pdf` URL.
- **Multimodal AI Breakdown**
  - Supports **Google Gemini** (`gemini-2.5-flash`, `gemini-2.5-pro`) and **OpenAI** (`gpt-4o-mini`, `gpt-4o`) via standard `fetch` with strict JSON schema output.
  - Extracts assignment title, course/subject, deadline (`isoDate` + confidence, with manual date-picker fallback when omitted), summary, and prioritized subtasks.
- **Side Panel Workspace & Minimal Popup**
  - Persistent Chrome `sidePanel` UI with assignment dashboard sorted by nearest deadline, countdown badges, and progress bars.
  - Interactive checklist: toggle completion, edit time estimates inline, reorder via buttons or drag-and-drop, add/delete subtasks, and **Break down further** using AI.
  - Study session buffer multipliers (`1.0x`, `1.25x`, `1.5x`) and Light / Dark / System theme support.
  - **Export Options:** Copy as Markdown (for Notion / Obsidian) and download `.ics` calendar files containing both the deadline event and scheduled study blocks.

## Tech Stack

- **Extension Platform:** Chrome Manifest V3 (`activeTab`, `scripting`, `storage`, `sidePanel`, `tabs`)
- **Frontend:** React 18, TypeScript, Tailwind CSS, Lucide Icons
- **Bundler:** Vite (multi-entry build for Popup, Side Panel, Background Service Worker, and self-contained IIFE Content Script)
- **PDF Engine:** `pdfjs-dist` (bundled locally in `dist/assets/pdf.worker.min.mjs` for strict MV3 CSP compliance)
- **Testing:** Vitest

## Getting Started

### Prerequisites

- Node.js 18+ and npm
- Google Chrome or a Chromium-based browser

### Install & Build

```bash
npm install
npm run build
```

This runs TypeScript type-checking (`tsc --noEmit`), builds the extension pages and service worker (`vite build`), and compiles the content snipper (`vite build --config vite.content.config.ts`) into `dist/`.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run build` | Type-check and build the production extension into `dist/` |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm run test` | Run unit tests with Vitest |
| `npm run dev` | Start Vite dev server for UI iteration |

## Load Unpacked in Chrome

1. Run `npm run build` to generate the `dist/` directory.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the `dist/` folder.
5. Open the **Assignable** popup or Side Panel, click **Settings** (gear icon), and enter your Google Gemini or OpenAI API key (stored locally in `chrome.storage.local`).

## Project Structure

```text
├── public/
│   ├── icons/                 # Extension icons (16, 48, 128 px)
│   └── manifest.json          # Chrome Manifest V3 configuration
├── src/
│   ├── background/index.ts    # Service worker (tab capture, OffscreenCanvas crop, messaging)
│   ├── content/snipper.ts     # Shadow DOM region selection overlay
│   ├── components/            # Shared React UI components
│   ├── hooks/useTheme.ts      # Light / Dark / System theme hook
│   ├── popup/                 # Minimal action popup launcher
│   ├── sidepanel/             # Primary Side Panel workspace
│   ├── types/index.ts         # Shared TypeScript interfaces
│   └── utils/                 # AI client, PDF parser, storage, date utils, exporters & tests
├── popup.html
├── sidepanel.html
├── vite.config.ts
└── vite.content.config.ts
```

## License

MIT — see [LICENSE](LICENSE).
