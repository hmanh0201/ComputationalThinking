# Demo Video Script & Walkthrough Guide (`DEMO_GUIDE.md`)

**Application:** GeoWeather & Smart Local Explorer  
**Target Duration:** 3 – 4 minutes  
**Recommended Setup:** Open a terminal window on the left/bottom and Google Chrome (`127.0.0.1:8000`) on the main screen.

---

## Step 1 — Environment & Server Startup (~30 seconds)
1. Show the `25125001_W06_01/Exercise01` directory in the terminal (`dir` or `ls`), highlighting `.env.example`, `server.py`, and the clean `src/` directory (no `node_modules/` or `venv/`).
2. Mention `.env` configuration (keep your real API key hidden; optionally show `.env.example` instead).
3. Run:
   ```powershell
   python server.py
   ```
4. Point out the terminal startup banner confirming `.env API Key: Configured` (or `UI key / Preview mode ready`) and `http://127.0.0.1:8000`.

## Step 2 — Initial Load & Default Inspection (~35 seconds)
1. Open `http://127.0.0.1:8000` in Chrome.
2. Highlight the simultaneous multi-API load at the default location (**HCMUS - District 5, Ho Chi Minh City**):
   - Leaflet OpenStreetMap rendering with center marker and `1 km` scan radius circle.
   - Street address resolved by **Nominatim Reverse Geocoding**.
   - **Current Weather**, **Atmosphere Metrics**, **Air Quality Index (AQI)**, and **24h Forecast** on the right column.
   - **Weather-Aware Smart Advisor** banner and **Nearby POIs** list below the map.
3. Notice the terminal log showing incoming `/api/osm/nominatim`, `/api/osm/overpass`, and `/api/weather` proxy requests.

## Step 3 — Search & Map Click-to-Inspect (~45 seconds)
1. Type `"Tokyo Station"` in the search bar to demonstrate the debounced **Nominatim Forward Geocoding** autocomplete dropdown, then select a suggestion (or click the **Tokyo** quick preset chip).
2. Show the map smoothly flying to Tokyo, updating coordinates, local solar time, weather metrics, and nearby Japanese POIs.
3. Click any arbitrary point on the Leaflet map to trigger **Click-to-Inspect**, showing Reverse Geocoding updating the exact street address and refreshing POIs around the clicked spot.

## Step 4 — Weather-Aware POI Filtering & Map Sync (~40 seconds)
1. Switch the radius selector from `1 km radius` to `2 km radius` and show the blue radius circle expanding on the map.
2. Click category filter chips (`Cafes`, `Parks`, `Pharmacies`, `Hospitals`) to query specific OSM categories.
3. Click a POI card in the list and demonstrate the map panning directly to that POI and opening its popup with distance and address details.

## Step 5 — Forecast, Units, Favorites & Theme Toggle (~40 seconds)
1. Switch the Forecast tab from **24h (3h)** to **5-Day** to show daily min/max temperature summaries and precipitation probability (`POP %`).
2. Toggle **°C / m/s** to **°F / mph** and confirm all current and forecast temperatures recalculate cleanly.
3. Click **Save Place** to add the current location to the **Saved** bar (`localStorage`), then toggle **Dark Mode** to showcase the responsive dark theme.
4. Briefly open **API Settings** modal to show how the key status and fallback toggle work cleanly without exposing `.env` secrets, then conclude the demo.
