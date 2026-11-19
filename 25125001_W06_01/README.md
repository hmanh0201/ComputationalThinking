# Lab 06 — GeoWeather & Smart Local Explorer

- **Course:** CS252 – Computational Thinking (`25A01`) · Faculty of Information Technology (FIT – HCMUS)
- **Student:** Hoàng Minh Anh (`25125001`)
- **Submission Directory:** `25125001_W06_01/`
- **Option:** Option 1 — Standalone Web Application integrating **OpenStreetMap APIs** (Nominatim, Overpass, OSM Tiles) and **OpenWeatherMap APIs** (Current Weather, 5-Day/3-Hour Forecast, Air Pollution).

---

## Part A — Environment & Execution Instructions

### 1. System & Runtime Requirements
- **Operating System:** Windows 10 / 11 (also compatible with macOS and Linux)
- **Python Runtime:** Python 3.9+ (verified on **Python 3.13.2**)
- **External Packages:** **None** (`server.py` uses Python Standard Library only — no `venv/` or `node_modules/` required; Leaflet 1.9.4 is loaded via jsDelivr CDN)
- **Web Browser:** Modern Chromium-based browser (Google Chrome / Microsoft Edge) or Firefox with internet access for map tiles and API calls

### 2. Project Structure
```text
25125001_W06_01/
├── README.md
├── Git Commit Log.md
└── Exercise01/
    ├── .gitignore
    ├── .env.example
    ├── server.py
    ├── Explanation.md
    ├── Explanation.pdf
    ├── DEMO_GUIDE.md
    ├── screenshots/
    │   └── SCREENSHOT_CHECKLIST.md
    └── src/
        ├── index.html
        ├── css/styles.css
        └── js/
            ├── app.js
            ├── api.js
            ├── map.js
            └── utils.js
```

### 3. Configuration (`.env` Setup)
Navigate into `Exercise01/` and create a local `.env` file from `.env.example` (never commit `.env` to Git):

```powershell
cd "25125001_W06_01\Exercise01"
copy .env.example .env
```

Edit `.env` and insert your free OpenWeatherMap API key (obtained at https://home.openweathermap.org/api_keys):

```env
OPENWEATHER_API_KEY=your_actual_openweather_api_key
PORT=8000
HOST=127.0.0.1
```

> **Alternative Runtime Option:** If you prefer not to create a `.env` file, leave it unconfigured and open **API Settings** in the web UI header to enter a key stored locally in `localStorage`, or use the built-in **Sample Weather Preview** fallback while keeping all OpenStreetMap features (Map, Nominatim Geocoding, and Nearby POIs) 100% live.

### 4. Running the Application
From `25125001_W06_01\Exercise01\`, start the local server:

```powershell
python server.py
```

Optional custom port:
```powershell
python server.py --port 8080
```

Then open your browser and visit:
```text
http://127.0.0.1:8000
```

### 5. Verification Commands (Optional Self-Check)
Syntax and utility unit checks (run from the repository root):
```powershell
python -B -m py_compile 25125001_W06_01/Exercise01/server.py
node --check 25125001_W06_01/Exercise01/src/js/app.js
node --check 25125001_W06_01/Exercise01/src/js/api.js
node --check 25125001_W06_01/Exercise01/src/js/map.js
node --check 25125001_W06_01/Exercise01/src/js/utils.js
```

---

## Part B — AI Usage Declaration (Academic Integrity Statement)

### 1. AI Tools & Models Used
- **Antigravity / Argon AI Coding Agent** powered by **Google Gemini**

### 2. Scope & Purpose of AI Assistance
AI tools were used strictly as a collaborative engineering assistant across the following stages:
1. **Architecture & Planning:** Brainstorming the *GeoWeather & Smart Local Explorer* concept, selecting a zero-dependency Python + Vanilla ES6 stack, and designing the 6-milestone Git commit plan before writing code.
2. **Initial Code Scaffolding:** Generating the initial HTML/CSS responsive dashboard layout, Leaflet map module (`map.js`), and secure local Python proxy (`server.py`).
3. **API Integration & Debugging:** Implementing asynchronous `fetch` wrappers with `AbortController` timeouts, `Promise.allSettled` fault isolation, Nominatim rate-limiting (`1.05s`), and diagnosing live Overpass gateway timeouts (`HTTP 502`) to engineer the Nominatim bounded-viewbox fallback (`fallback_nominatim_pois`).
4. **Documentation & Formatting:** Structuring `Explanation.md`, converting it cleanly to `Explanation.pdf`, and drafting `DEMO_GUIDE.md` and `SCREENSHOT_CHECKLIST.md`.

### 3. Human–AI Workflow Summary
1. **Plan-First Gate:** An implementation plan covering application features, tech stack, directory tree, API error-handling design, and commit milestones was reviewed and explicitly approved by the student before any files were created.
2. **Milestone Execution & Live Testing:** Each component was implemented incrementally across separate Git commits, verified using syntax checks, unit assertions on `utils.js`, live proxy tests against OpenStreetMap endpoints, and headless Chrome DOM inspection.
3. **Iterative Refinement:** When live testing revealed public Overpass mirror `502` responses and PDF inline-bold formatting edge cases, both the server fallback strategy and the PDF renderer were refined and re-verified.

### 4. Verification & Ownership Commitment
I, **Hoàng Minh Anh (`25125001`)**, confirm that:
- All source code, API integrations, and technical documentation produced with AI assistance have been thoroughly reviewed, executed, and tested on my local Windows environment.
- I understand the end-to-end architecture, including geospatial Haversine calculations, Nominatim/Overpass/OpenWeather JSON parsing, `.env` secret protection, and error-handling mechanisms.
- I take full responsibility for the correctness, originality, and academic integrity of this submission in accordance with FIT–HCMUS course policies.

