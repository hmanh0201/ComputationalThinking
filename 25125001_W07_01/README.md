# Lab 07 — LinguaTrip Studio (Google Translate API Workbench)

- **Course:** CS252 – Computational Thinking (`25A01`) · Faculty of Information Technology (FIT – HCMUS)
- **Student:** Hoàng Minh Anh (`25125001`)
- **Submission Folder:** `25125001_W07_01/`
- **Selected API:** Google Translate API (`translate.googleapis.com` / `translate.google.com` mirrors)

---

## Part A — Environment & Execution Instructions

### 1. System & Runtime Requirements
- **Operating System:** Windows 10 / 11, macOS, or Linux
- **Python Runtime:** Python 3.9+ (verified on **Python 3.13.2**)
- **External Runtime Dependencies:** **None** — `server.py` and `translator_service.py` use Python 3 Standard Library only (no `venv/`, no `node_modules/`, no API key required)
- **Test Dependency (Optional for running tests):** `pytest` (verified on `pytest 9.2.0`)
- **Web Browser:** Any modern browser (Google Chrome, Microsoft Edge, Firefox, Safari) with Internet access

### 2. Submission Folder Structure
```text
25125001_W07_01/
├── README.md
├── README.pdf
├── Git Commit Log.md
├── Git Commit Log.pdf
└── Exercise01/
    ├── .gitignore
    ├── translator_service.py
    ├── server.py
    ├── Explanation.md
    ├── Explanation.pdf
    ├── AI_Usage_Declaration.md
    ├── AI_Usage_Declaration.pdf
    ├── DEMO_GUIDE.md
    ├── screenshots/
    │   └── SCREENSHOT_CHECKLIST.md
    ├── tests/
    │   └── test_translator.py
    └── src/
        ├── index.html
        ├── css/styles.css
        └── js/
            ├── presets.js
            ├── utils.js
            ├── api.js
            └── app.js
```

### 3. Running the Application Locally
Open a terminal inside the `25125001_W07_01` folder and enter `Exercise01`:

**Windows (PowerShell / CMD):**
```powershell
cd Exercise01
python server.py
```

**macOS / Linux:**
```bash
cd Exercise01
python3 server.py
```

*(Optional custom port if `8000` is busy: `python server.py --port 8080`)*

Keep the terminal open, then visit **`http://127.0.0.1:8000`** (or `http://localhost:8000`) in your browser.
> **Note:** Do not open `src/index.html` directly via `file:///`; ES6 modules and `/api/*` backend routes require `server.py` to be running.

### 4. Running Automated Tests
From inside `25125001_W07_01/Exercise01/`:
```powershell
python -B -m pytest -p no:cacheprovider -v tests/test_translator.py
```

Syntax checks for frontend modules:
```powershell
node --check src/js/presets.js
node --check src/js/utils.js
node --check src/js/api.js
node --check src/js/app.js
```

---

## Part B — AI Usage Declaration (Academic Integrity Statement)

- **AI Tools & Models Used:** **Antigravity AI Coding Agent** powered by **Google Gemini**.
- **Scope & Purpose:** AI tools assisted with requirement analysis (identifying Python 3.13 `cgi` removal in `googletrans==3.1.0a0` and selecting a stdlib direct-endpoint proxy), scaffolding backend/frontend modules, authoring `pytest` unit/integration tests, and formatting Markdown/PDF documentation.
- **Human–AI Workflow:** A complete 7-step architecture and milestone plan was established before implementation. Each feature was built across incremental Git commits and verified directly via `pytest`, `node --check`, and headless Chrome DOM checks.
- **Ownership & Verification Commitment:** I, **Hoàng Minh Anh (`25125001`)**, confirm that I reviewed, ran, and verified all source code and reports on my local machine, understand every technical detail, and take full academic responsibility for this submission.

*(Full standalone declaration is also available in `Exercise01/AI_Usage_Declaration.md` and `Exercise01/AI_Usage_Declaration.pdf`.)*
