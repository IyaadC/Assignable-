# Assignable — Store Listings (Chrome, Edge & Firefox)

Copy-ready metadata, feature lists, requirements, and permission disclosures tailored for **Chrome Web Store**, **Microsoft Edge Add-ons**, and **Firefox Add-ons (AMO)**.

---

## Shared Store Metadata

- **Extension Name:** `Assignable — AI Assignment Breakdown`
- **Short Summary (`129` chars — satisfies Chrome's `<= 132` character policy):**
  ```text
  Capture screenshots & PDFs of assignment prompts and use AI to extract deadlines, actionable subtasks, and realistic time estimates.
  ```
- **Suggested Category:** `Productivity` / `Education`
- **Pricing:** Free (Bring-Your-Own-Key cloud free tiers, plus Chrome Built-In AI on supported Chrome PCs)

---

## 1. Chrome Web Store (and Microsoft Edge Add-ons) Listing

> **Target Manifest:** `sidePanel` + MV3 `service_worker` (`dist-chrome/` and `dist-edge/`)

### Full Description (Chrome / Edge)

Turn overwhelming assignment prompts, syllabi, and screenshots into clear, time-estimated action plans—right inside Chrome's native **Side Panel** beside your Canvas, Blackboard, Moodle, or Google Classroom tab.

#### Chrome Features
- **Native Side Panel Workspace:** Keep your assignment checklist, countdown badges, and study timer docked alongside your coursework tab—never lose your place switching windows.
- **Three Ways to Capture Coursework:**
  - **Region Snipping Tool:** Drag a crosshair selection box over any webpage prompt or rubric and crop cleanly.
  - **Visible Tab Capture & Multi-Page Stitcher:** Snap a full viewport or stitch **2–3+ screenshots** of long scrolling prompts into one clean capture before analyzing.
  - **PDF & Word (`.docx`) Upload with Selective Pages:** Drop a syllabus or assignment document, pick only the pages or sections you want (`1-3, 5`), and parse locally in your browser (including canvas rendering for scanned PDFs).
- **Automatic On-Device Built-In AI + Free Cloud Key Fallback:**
  - **Built-In Browser AI (`Gemini Nano` on Chrome / Experimental `Prompt API` on Edge):** On **Chrome 138+** desktop PCs meeting Google's hardware requirements (**≥ 22 GB free disk space** and **> 4 GB VRAM or 16+ GB RAM with 4+ CPU cores**), Assignable automatically detects and uses on-device AI with **zero API keys and zero cloud quota limits** (click **Download On-Device Model** once in Settings if marked `Downloadable`). On **Microsoft Edge**, Edge manages its own separate on-device runtime which is off by default in Edge Stable (`edge://flags` → **Prompt API** on supported builds), so most Edge users will use one of the free cloud options below.
  - **Flexible Cloud Providers (Fallback or Primary):** Works on **every Chrome/Edge laptop** (including 8 GB laptops) with your own key from:
    - **Google Gemini** *(Free tier, no credit card; includes automatic `404`/`503`/`429` model fallback across `2.5-flash` → `3.5-flash-lite` → `3.8-flash`)*
    - **OpenRouter** *(Free `:free` vision & text models, no credit card or SMS verification)*
    - **Mistral AI** *(Free mode, SMS verification)*
    - **OpenAI** *(Paid pay-as-you-go)*
- **ADHD-Friendly Single-Task Focus Mode:** Switch from a long checklist to a calm one-step view with **Done & Next Step**, **Skip for Now**, and a **5-Minute Warm-Up** starter.
- **AI & Manual Micro-Step Breakdown:** Split daunting steps into concrete **5–15 minute micro-steps** (with offline starter templates and manual editing).
- **Persistent Built-In Subtask Timer:** Start, pause, reset, or add `+5m` on any subtask. Elapsed time persists even if you close the Side Panel and tracks actual minutes vs. estimates.
- **Custom Study Pace & Exports:** Choose `1.0x`, `1.25x`, `1.5x`, or custom (`0.25x–4.0x`) study time buffers, adjust deadlines with a calendar/time picker, copy checklists as **Markdown** (Notion / Obsidian), or export **`.ics` calendar files** with your deadline and study blocks.

---

## 2. Firefox Add-ons (AMO) Listing

> **Target Manifest:** `sidebar_action` + MV3 `background.scripts` + `browser_specific_settings.gecko` (`strict_min_version: 121.0`, `dist-firefox/`)

### Full Description (Firefox)

Turn messy assignment pages, syllabi, PDFs, and Word documents into step-by-step action plans with realistic study time estimates—docked cleanly inside Firefox's native **Sidebar** (`View → Sidebar → Assignable` or click the extension popup).

#### Firefox Features
- **Native Firefox Sidebar Workspace:** View your assignment list, progress bars, and active timer directly in Firefox's left/right Sidebar while keeping your LMS tab open.
- **Works on Any Standard PC or Laptop (No Heavy Local Model Download):**
  - Firefox connects directly to your chosen **cloud AI provider**—no 22 GB disk requirement or high-end GPU needed, so it runs smoothly on 4 GB / 8 GB student laptops across Windows, macOS, and Linux.
  - **Easy Free AI Options Included:**
    - **Google Gemini (Free Tier):** Google account only, no credit card, with built-in fallback across `2.5-flash` → `3.5-flash-lite` → `3.8-flash` on temporary `404`/`503`/`429` errors.
    - **OpenRouter (`:free` Models):** Free vision & text routing with no credit card and **no phone SMS verification**.
    - **Mistral AI (Free Mode):** Free account with mobile SMS verification.
    - **OpenAI:** Optional paid API support (`gpt-4o-mini`, `gpt-4o`).
  - *(Note: Firefox does not support Chrome's on-device `LanguageModel` API, so Assignable uses your selected cloud provider on Firefox.)*
- **Region Snip, Multi-Page Stitch & Document Parser:**
  - **Region Snipping Tool:** Draw a crop box over any Canvas, Blackboard, Moodle, or PDF tab.
  - **Multi-Shot Screenshot Stitcher:** Capture 2–3+ viewport/snip screenshots of long assignment pages and stitch them vertically before sending to AI.
  - **PDF & `.docx` Selective Page Extractor:** Upload PDFs or Word `.docx` files and choose exact pages/sections (`1-3, 5`) locally in your browser without sending unused syllabus pages.
- **Single-Task Focus Mode & 5-Minute Warm-Up:** Cut overwhelm by spotlighting one incomplete task at a time with **Done & Next Step** and **Skip for Now**.
- **Micro-Step Breakdown & Built-In Subtask Timer:** Break any step into 5–15 minute micro-steps and track sessions with start/pause/reset/`+5m` controls that persist across Firefox restarts.
- **Custom Time Buffers & Calendar/Markdown Export:** Multiply AI time estimates (`0.25x–4.0x`), edit due dates visually, copy Markdown for Notion/Obsidian, or export `.ics` files for your calendar app.

---

## 3. Privacy Disclosure & Permission Justifications (For Store Reviewers)

Use this section when filling out the **Chrome Web Store Privacy Practices** tab, **Edge Add-ons Certification Notes**, and **Firefox AMO Reviewer Notes**:

### Privacy Policy Summary
See [PRIVACY.md](PRIVACY.md) for the standalone privacy policy (contact: `kipakip4@gmail.com`).
- **No Developer Backend / No Analytics:** Assignable does not operate any remote server, analytics tracker, or telemetry service.
- **Local-Only Storage:** All saved assignments, subtasks, micro-steps, timers, settings, and user-entered API keys are stored strictly locally via `browser.storage.local` / `browser.storage.session`.
- **User-Triggered AI Transmission Only:** Webpage screenshots, pasted text, and extracted document pages leave the browser **only** when the user explicitly triggers an analysis/breakdown action—and are sent **only** directly from the browser to the user's selected AI provider (Google Gemini, OpenRouter, Mistral AI, or OpenAI), or processed 100% on-device via Chrome's local `LanguageModel` API when enabled and available.

### Manifest Permission Justifications
- `activeTab` & `scripting`: Inject the Shadow DOM crop selection overlay (`content/snipper.js`) on the active tab strictly when the user clicks **Snip Area**, and detect whether the active tab is a `.pdf` URL.
- `tabs`: Identify the active tab URL/title during capture and capture visible tab images for **Capture Tab** / **Snip Area** / **Multi-Shot Stitcher**.
- `storage`: Persist user assignments, timer state, theme, study buffer multiplier, and user-provided API keys locally on the device.
- `sidePanel` *(Chrome & Edge builds only)*: Open the extension's Side Panel workspace via `chrome.sidePanel`. *(Removed from Firefox build; replaced with `sidebar_action`.)*
- `host_permissions` (`<all_urls>`): Required so students can capture region snips and full-tab screenshots across any university LMS (`Canvas`, `Blackboard`, `Moodle`, `Brightspace`, Google Docs, institutional portals, or `.pdf` URLs) and call their configured AI provider endpoint cleanly.

### Firefox AMO Source Code / Build Reproducibility Note
Firefox builds in `dist-firefox/` are compiled from TypeScript + React using Vite:
```bash
npm install
npm run build:firefox
```
The production output is placed in `dist-firefox/`, bundling `pdfjs-dist` (`assets/pdf.worker.min.mjs`) and `jszip` locally with no remote runtime code evaluation (`script-src 'self'; object-src 'self';`).
