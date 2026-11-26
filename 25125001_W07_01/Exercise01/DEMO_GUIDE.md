# Demo Video Script & Local Launch Guide (`DEMO_GUIDE.md`)

**Application:** LinguaTrip Studio — Multilingual Travel & Communication Workbench  
**Target Duration:** 3 – 4 minutes  
**Local URL:** `http://127.0.0.1:8000` (or `http://localhost:8000`)  
**Recommended Setup:** Open a terminal on one side and Google Chrome (`http://127.0.0.1:8000`) on the main screen.

---

## Part 0 — Making the Local Link Work (Portable Launch Guide)

> **Important:** Do **NOT** open `src/index.html` directly from File Explorer (`file:///...`). Opening the file directly blocks ES6 JavaScript modules and prevents `/api/*` translation endpoints from responding. Always start `server.py` first.

### Step-by-Step Setup
1. **Open a terminal inside the downloaded `25125001_W07_01` folder, then enter `Exercise01`:**
   - **Windows (PowerShell / CMD):**
     ```powershell
     cd Exercise01
     python server.py
     ```
     *(If `python` is not recognized, run `py server.py`.)*
   - **macOS / Linux:**
     ```bash
     cd Exercise01
     python3 server.py
     ```
2. **Wait for the startup banner and KEEP the terminal open:**
   ```text
   ================================================================
     LinguaTrip Studio — Local Server Started
     Local URL   : http://127.0.0.1:8000
     Static Root : ...\25125001_W07_01\Exercise01\src
     Languages   : 37 supported (Google Translate API)
     Press Ctrl+C to stop.
   ================================================================
   ```
3. **Open the local link in your browser:**
   - Enter **`http://127.0.0.1:8000`** (make sure it starts with **`http://`**, not `https://`).

### Quick Troubleshooting
| Issue | Cause | Solution |
| :--- | :--- | :--- |
| **`ERR_CONNECTION_REFUSED`** | `server.py` is stopped or terminal closed. | Run `python server.py` inside `Exercise01` and keep the window open. |
| **Port `8000` already in use** | Another local app uses port `8000`. | Run `python server.py --port 8080` and visit `http://127.0.0.1:8080`. |
| **`ERR_SSL_PROTOCOL_ERROR`** | Browser auto-switched to `https://`. | Change address bar back to **`http://127.0.0.1:8000`**. |
| **Health check** | Verify backend is responding. | Visit `http://127.0.0.1:8000/api/health` (`{"status": "ok", ...}`). |

---

## Part 1 — Demo Video Walkthrough Script

### Step 1 — Server Startup & Live Initial Translation (~35 seconds)
1. Show the clean `Exercise01/` folder (no `venv/` or `node_modules/`) and start `python server.py`.
2. Open `http://127.0.0.1:8000` and point out the top status pill (`Online · 37 Languages`).
3. Highlight the automatic live translation of the Vietnamese hotel review into English, showing `Detected: Vietnamese (vi)` and `Confidence: 100%`.

### Step 2 — Language Detection, Dictionary, Romanization & Phrasebook Pinning (~50 seconds)
1. Click **Japanese Inquiry** in Quick Samples: show auto-detection (`Japanese`), English output, and **Target/Source Pronunciation**.
2. Click **Dictionary Word** (`hotel` -> Vietnamese): show the **Dictionary Breakdown** (noun terms) and **Alternative Translations** chips.
3. Click **Listen** (Web Speech audio), **Copy**, and **Pin to Phrasebook** so it appears under **Pinned Phrasebook** and **Recent History**.
4. Click the `⇄` swap button to demonstrate reverse translation.

### Step 3 — Travel Phrasebook Matrix (1-to-Many) (~40 seconds)
1. Switch to the **Phrasebook Matrix (1-to-Many)** tab.
2. Click a scenario (e.g., *Dining & Allergies* or *Airport & Transit*) and click a curated phrase.
3. Show the simultaneous translation cards across Vietnamese, Japanese, Korean, French, and Spanish with romanization and audio/copy actions.

### Step 4 — Bulk Review & Inquiry Analyzer (~45 seconds)
1. Switch to the **Bulk Review & Inquiry Analyzer** tab.
2. Click **Load Travel Inquiries** (or **Load Hotel Reviews**), ensure **Skip items already in target language** is checked, and click **Analyze & Translate All**.
3. Highlight the summary metrics (`5 items -> 4 translated · 1 skipped`), the detected language distribution pills, and the `Skipped (Same Lang)` badge on the English line.
4. Click **Export CSV** (or **Export JSON**) to show downloadable structured output.

### Step 5 — Destination Guide Localizer, Dark Mode & Error Handling (~40 seconds)
1. Switch to **Destination Guide Localizer**, choose a city preset (*Hanoi* or *Kyoto*), select target language (e.g., Vietnamese or Japanese), and click **Localize Guide** to display the side-by-side translated travel card.
2. Toggle **Dark Mode** in the top bar to demonstrate responsive theme switching.
3. Briefly clear the input in **Live Translator** and click **Translate** to demonstrate clean input validation (`alert-banner`) before closing.
