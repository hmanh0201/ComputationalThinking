# Demo Video Script & Local Launch Guide (`DEMO_GUIDE.md`)

**Application:** GeoWeather & Smart Local Explorer  
**Target Duration:** 3 – 4 minutes  
**Local URL:** `http://127.0.0.1:8000` (or `http://localhost:8000`)  
**Recommended Setup:** Open a terminal window on the left/bottom and Google Chrome (`http://127.0.0.1:8000`) on the main screen.

---

## Part 0 — Making the Local Link Work (Before Recording)

> **Important:** Do **NOT** double-click `src/index.html` directly (`file:///...`). Opening the HTML file directly from File Explorer blocks ES6 module imports (`<script type="module">`) and prevents local proxy routes (`/api/osm/nominatim`, `/api/osm/overpass`, `/api/weather`) from working. The local link `http://127.0.0.1:8000` only works while `server.py` is running in a terminal.

### Step-by-Step Setup on Windows (PowerShell / Command Prompt)

1. **Open a terminal inside the `Exercise01` directory:**
   ```powershell
   cd "D:\APCS\CS252 - Computational Thinking\Lab\ComputationalThinking\25125001_W06_01\Exercise01"
   ```
2. **Verify Python 3 is available:**
   ```powershell
   python --version
   ```
   *(If `python` is not recognized on your PATH, try `py --version` and replace `python` with `py` in the commands below.)*
3. **(Optional) Configure your OpenWeatherMap API key in `.env`:**
   ```powershell
   copy .env.example .env
   notepad .env
   ```
   Replace `your_openweather_api_key_here` with your OpenWeatherMap API key and save the file.
   *(If you skip this step, the local website still runs cleanly: OpenStreetMap maps, Nominatim search, and Nearby POIs stay 100% live, and you can either enter a key in the **API Settings** button on the webpage or view the built-in Sample Weather Preview.)*
4. **Start the local HTTP server and KEEP this terminal window open:**
   ```powershell
   python server.py
   ```
   Wait until you see the startup banner:
   ```text
   ================================================================
     GeoWeather & Smart Local Explorer — Local Server Started
     URL             : http://127.0.0.1:8000
     Static Root     : ...\25125001_W06_01\Exercise01\src
     .env API Key    : Configured (or Not set)
     Press Ctrl+C to stop.
   ================================================================
   ```
   > **Keep this terminal running:** Closing the terminal or pressing `Ctrl+C` shuts down `server.py`, and the local link will immediately stop loading.
5. **Open the local link in your browser:**
   - Paste **`http://127.0.0.1:8000`** (or **`http://localhost:8000`**) into the Chrome / Edge address bar and press Enter.
   - Make sure the URL begins with **`http://`**, **NOT** `https://`.

### Troubleshooting Local Link Issues

| Symptom | Cause | Fix |
| :--- | :--- | :--- |
| **`ERR_CONNECTION_REFUSED` / "This site can't be reached"** | `server.py` is not running or its terminal window was closed. | Run `python server.py` inside `Exercise01/` and keep the terminal open. |
| **`OSError: [WinError 10048] ... address already in use`** | Another process is already using port `8000`. | Start the server on another port: `python server.py --port 8080`, then open `http://127.0.0.1:8080`. |
| **`ERR_SSL_PROTOCOL_ERROR`** | Browser auto-upgraded the URL to `https://`. | Manually edit the address bar to **`http://127.0.0.1:8000`**. |
| **Blank page or broken `/api/*` calls** | Opened `src/index.html` directly via `file:///`. | Close the `file://` tab and open `http://127.0.0.1:8000` via `server.py`. |
| **Verify server before demo** | Want to confirm the backend is alive. | Open `http://127.0.0.1:8000/api/health` in a tab; it should return `{"status": "ok", ...}`. |
| **Maps or APIs fail to load** | No internet connection or strict firewall/proxy. | Ensure internet access is active for OSM tiles, jsDelivr Leaflet CDN, Nominatim, Overpass, and OpenWeatherMap. |

---

## Part 1 — Demo Video Walkthrough Script

### Step 1 — Environment & Server Startup (~30 seconds)
1. Show the `25125001_W06_01/Exercise01` directory in the terminal (`dir` or `ls`), highlighting `.env.example`, `server.py`, and the clean `src/` directory (no `node_modules/` or `venv/`).
2. Mention `.env` configuration (keep your real API key hidden; show `.env.example` instead).
3. Run:
   ```powershell
   python server.py
   ```
4. Point out the terminal startup banner confirming `.env API Key: Configured` (or `UI key / Preview mode ready`) and the active local link `http://127.0.0.1:8000`.

### Step 2 — Initial Load & Default Inspection (~35 seconds)
1. Open `http://127.0.0.1:8000` in Chrome.
2. Highlight the simultaneous multi-API load at the default location (**HCMUS - District 5, Ho Chi Minh City**):
   - Leaflet OpenStreetMap rendering with center marker and `1 km` scan radius circle.
   - Street address resolved by **Nominatim Reverse Geocoding**.
   - **Current Weather**, **Atmosphere Metrics**, **Air Quality Index (AQI)**, and **24h Forecast** on the right column.
   - **Weather-Aware Smart Advisor** banner and **Nearby POIs** list below the map.
3. Notice the terminal log showing incoming `/api/osm/nominatim`, `/api/osm/overpass`, and `/api/weather` proxy requests.

### Step 3 — Search & Map Click-to-Inspect (~45 seconds)
1. Type `"Tokyo Station"` in the search bar to demonstrate the debounced **Nominatim Forward Geocoding** autocomplete dropdown, then select a suggestion (or click the **Tokyo** quick preset chip).
2. Show the map smoothly flying to Tokyo, updating coordinates, local solar time, weather metrics, and nearby Japanese POIs.
3. Click any arbitrary point on the Leaflet map to trigger **Click-to-Inspect**, showing Reverse Geocoding updating the exact street address and refreshing POIs around the clicked spot.

### Step 4 — Weather-Aware POI Filtering & Map Sync (~40 seconds)
1. Switch the radius selector from `1 km radius` to `2 km radius` and show the blue radius circle expanding on the map.
2. Click category filter chips (`Cafes`, `Parks`, `Pharmacies`, `Hospitals`) to query specific OSM categories.
3. Click a POI card in the list and demonstrate the map panning directly to that POI and opening its popup with distance and address details.

### Step 5 — Forecast, Units, Favorites & Theme Toggle (~40 seconds)
1. Switch the Forecast tab from **24h (3h)** to **5-Day** to show daily min/max temperature summaries and precipitation probability (`POP %`).
2. Toggle **°C / m/s** to **°F / mph** and confirm all current and forecast temperatures recalculate cleanly.
3. Click **Save Place** to add the current location to the **Saved** bar (`localStorage`), then toggle **Dark Mode** to showcase the responsive dark theme.
4. Briefly open the **API Settings** modal to show how the key status and fallback toggle work cleanly without exposing `.env` secrets, then conclude the demo.
