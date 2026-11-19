# Technical Explanation Report — GeoWeather & Smart Local Explorer

- **Course:** CS252 – Computational Thinking (`25A01`) · FIT – HCMUS
- **Student:** Hoàng Minh Anh (`25125001`)
- **Project Option:** Option 1 — Standalone Web Application
- **Application Name:** **GeoWeather & Smart Local Explorer**

---

## 1. Overview & Application Purpose

**GeoWeather & Smart Local Explorer** is a lightweight, standalone web application that unifies **OpenStreetMap (OSM)** geospatial services with **OpenWeatherMap** meteorological and air-quality telemetry.

Rather than displaying weather numbers or maps in isolation, the application connects environmental conditions directly to real-world local decision-making:
1. Users can inspect any location worldwide by searching a place name, clicking directly on an interactive map, using browser geolocation, or choosing quick city presets.
2. For each selected coordinate, the application resolves the street-level address, retrieves current weather, 5-day / 3-hour forecasts, and Air Quality Index (AQI) pollutants, and queries nearby Points of Interest (POIs) such as cafes, restaurants, parks, pharmacies, hospitals, and ATMs.
3. A **Weather-Aware Smart Advisor** evaluates precipitation, temperature extremes, and AQI severity to recommend whether **outdoor exploration** (e.g., parks) or **indoor stops** (e.g., cafes, restaurants, pharmacies) are preferable at that moment.

---

## 2. System Architecture & Module Structure

The application uses a clean, zero-dependency architecture with **Python 3 Standard Library** on the backend and **modular ES6 JavaScript + HTML5 + CSS3** on the frontend (with **Leaflet.js 1.9.4** for map rendering).

```text
+-------------------------------------------------------------------+
| Browser Frontend (Exercise01/src/)                                |
|  - index.html      : Semantic responsive dashboard & modal UI     |
|  - css/styles.css  : Light/Dark theme CSS variables & grid layout |
|  - js/app.js       : State management, events, DOM rendering      |
|  - js/map.js       : Leaflet map, center pin, radius circle, POIs |
|  - js/api.js       : Fetch wrapper, Overpass QL, OpenWeather calls|
|  - js/utils.js     : Haversine math, formatting, advisor, fallback|
+-------------------------------+-----------------------------------+
                                | HTTP (localhost:8000)
                                v
+-------------------------------------------------------------------+
| Local Server & Secure Proxy (Exercise01/server.py)                |
|  - Static file server with path-traversal protection              |
|  - .env loader (keeps OPENWEATHER_API_KEY hidden from client)     |
|  - /api/osm/nominatim : User-Agent header + 1.05s RateLimiter     |
|  - /api/osm/overpass  : Multi-mirror + Nominatim bounded fallback |
|  - /api/weather       : OpenWeather 2.5 proxy + error normalizer  |
+-------------------------------+-----------------------------------+
                                | HTTPS
        +-----------------------+-----------------------+
        v                                               v
+-------------------------------+       +---------------------------+
| OpenStreetMap Ecosystem       |       | OpenWeatherMap 2.5 APIs   |
|  - Nominatim (/search,/reverse)|      |  - /weather               |
|  - Overpass (/api/interpreter)|       |  - /forecast              |
|  - OSM Tile Server (Leaflet)  |       |  - /air_pollution         |
+-------------------------------+       +---------------------------+
```

### Why a Local Python Proxy (`server.py`)?
- **Nominatim Policy Compliance:** Browser `fetch()` forbids setting a custom `User-Agent` header. Routing requests through `server.py` attaches an explicit `User-Agent` (`GeoWeatherSmartExplorer/1.0`) and enforces a thread-safe `RateLimiter(1.05)` so requests never exceed Nominatim's 1 request/second usage limit.
- **API Key Security:** `OPENWEATHER_API_KEY` is read from `Exercise01/.env` on the server side (`load_env_file`) and never transmitted to browser JavaScript. The `/api/config` endpoint exposes only boolean status flags (`hasServerKey`, `keySource`).
- **Zero External Dependencies:** Everything runs with built-in Python 3 modules (`http.server`, `urllib`, `json`, `threading`, `math`), avoiding `node_modules/` or `venv/` bloat.

---

## 3. Core Features & User Workflow

1. **Interactive Map Inspection (`ExplorerMap` in `src/js/map.js`):**
   - Renders OpenStreetMap standard tiles via Leaflet with a pulsing center marker and a dynamic radius circle (`500 m`, `1 km`, `2 km`, or `5 km`).
   - Clicking anywhere on the map triggers `inspectCoordinates(lat, lon)` to simultaneously resolve the street address, update weather telemetry, and scan nearby POIs.
2. **Smart Location Search & Quick Navigation (`src/js/app.js`):**
   - Debounced (`450 ms`) autocomplete search dropdown backed by Nominatim `/search`.
   - One-click **Locate Me** button using the browser Geolocation API.
   - **Quick Explore** presets (`HCMUS (HCMC)`, `Hanoi`, `Da Nang`, `Tokyo`, `London`, `New York`) and persistent **Saved Places** (`localStorage`).
3. **Weather, Air Quality & Forecast Dashboard (`src/js/app.js`, `src/js/utils.js`):**
   - **Current Weather Hero:** Temperature, feels-like, daily min/max, condition icon/emoji, humidity, wind speed + 8-point compass direction, atmospheric pressure, visibility, cloudiness, and local sunrise/sunset calculated using OpenWeather's `timezone` UTC offset (`formatLocalTime`).
   - **Air Quality Index (AQI):** Visual 1–5 severity bar (`Good` to `Very Poor`) and pollutant breakdown (`PM2.5`, `PM10`, `O3`, `NO2`, `SO2`, `CO`).
   - **Forecast Tabs:** Switch between **24h (3h steps)** and **5-Day Summary** (`summarizeDailyForecast`), displaying min/max temperatures and maximum precipitation probability (`POP %`).
4. **Weather-Aware Nearby Explorer (`fetchNearbyPois`, `buildWeatherAdvice`):**
   - Evaluates weather conditions (rain/drizzle/thunderstorm/snow, temperature `< 6°C` or `>= 35°C`) and AQI (`>= 4`) to display either an **Indoor Recommended** or **Outdoor Friendly** advisory card.
   - Supports category filtering (`Recommended`, `Cafes`, `Restaurants`, `Parks`, `Pharmacies`, `Hospitals`, `ATMs / Banks`) and interactive card-to-map synchronization (`focusPoi`).
5. **Flexible Settings & Theme Controls:**
   - Supports **Metric (`°C / m/s`)** and **Imperial (`°F / mph`)** units, **Light / Dark** theme persistence, and an **API Settings** modal where users can optionally enter a browser-stored key (`X-OpenWeather-Key`) or toggle **Sample Weather Preview** mode.

---

## 4. API Integration Details

### 4.1. OpenStreetMap — Nominatim API
| Operation | Local Proxy Endpoint | Upstream Endpoint & Key Parameters |
| :--- | :--- | :--- |
| **Forward Geocoding** | `GET /api/osm/nominatim?mode=search&q={query}&limit=6` | `GET https://nominatim.openstreetmap.org/search?format=jsonv2&q={query}&limit=6&addressdetails=1&accept-language=en` |
| **Reverse Geocoding** | `GET /api/osm/nominatim?mode=reverse&lat={lat}&lon={lon}` | `GET https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat={lat}&lon={lon}&addressdetails=1&zoom=18&accept-language=en` |

- **JSON Parsing:** Extracts `lat`, `lon`, `display_name`, `name`, and structured `address` fields to populate the address subtitle, map popup, and autocomplete suggestions.

### 4.2. OpenStreetMap — Overpass API & Nominatim Bounded Fallback
- **Local Proxy Endpoint:** `POST /api/osm/overpass`
- **Upstream Mirrors:** `https://overpass-api.de/api/interpreter` and `https://overpass.private.coffee/api/interpreter`
- **Overpass QL Construction (`buildOverpassQuery` in `src/js/api.js`):**
  ```overpass
  [out:json][timeout:6];
  (
    nw["amenity"~"^(cafe|restaurant|pharmacy|hospital)$"](around:1000,10.762622,106.682210);
    nw["leisure"="park"](around:1000,10.762622,106.682210);
  );
  out center 35;
  ```
  *(Using `nw` for nodes and ways with `out center 35` avoids expensive relation traversals and keeps payloads compact.)*
- **Normalization & Geospatial Sorting:**
  - Coordinates are extracted via `el.lat ?? el.center?.lat` and `el.lon ?? el.center?.lon`.
  - Duplicate entries (by lowercase name and rounded coordinates) are filtered using a `Set`.
  - Exact great-circle distance from the inspected center is computed using the **Haversine formula** (`haversineMeters`) and sorted ascending.
- **Resilience Fallback (`fallback_nominatim_pois` in `server.py`):**
  - During live testing, public Overpass mirrors occasionally returned `HTTP 502 Bad Gateway` or timed out under heavy global load.
  - When all Overpass mirrors fail, `server.py` computes a geographic `viewbox` from `(lat, lon, radius)` and queries `nominatim.openstreetmap.org/search` with `bounded=1`, transforming the results into Overpass-compatible `elements` tagged with `"source": "nominatim-fallback"`. The UI transparently informs the user while continuing to show live OpenStreetMap places.

### 4.3. OpenWeatherMap 2.5 API Suite
All three weather calls are dispatched concurrently via `Promise.allSettled` in `fetchWeatherBundle`:

| Data Stream | Local Proxy Route | Upstream Endpoint & Query Parameters | Extracted JSON Fields |
| :--- | :--- | :--- | :--- |
| **Current Weather** | `GET /api/weather?endpoint=weather` | `https://api.openweathermap.org/data/2.5/weather?lat=...&lon=...&units=...&appid=...` | `name`, `dt`, `timezone`, `weather[0].{main,description,icon}`, `main.{temp,feels_like,temp_min,temp_max,humidity,pressure}`, `wind.{speed,deg}`, `visibility`, `clouds.all`, `sys.{sunrise,sunset}` |
| **5-Day / 3-Hour Forecast** | `GET /api/weather?endpoint=forecast` | `https://api.openweathermap.org/data/2.5/forecast?lat=...&lon=...&units=...&appid=...` | `city.timezone`, `list[].{dt,pop,main.temp,main.temp_min,main.temp_max,weather[0]}` |
| **Air Pollution** | `GET /api/weather?endpoint=air_pollution` | `https://api.openweathermap.org/data/2.5/air_pollution?lat=...&lon=...&appid=...` | `list[0].main.aqi`, `list[0].components.{pm2_5,pm10,o3,no2,so2,co}` |

---

## 5. Error Handling, Concurrency & Security

1. **Request Cancellation & Timeouts:**
   - Every browser `fetch` call wraps an `AbortController` timer (`12s` default, `24s` for Overpass+fallback).
   - Rapid map clicks or consecutive searches abort stale in-flight requests (`inspectionAbort.abort()`, `searchAbort.abort()`) to prevent out-of-order UI updates.
2. **Fault Isolation (`Promise.allSettled`):**
   - Nominatim reverse geocoding, OpenWeather telemetry, and POI scanning resolve independently. An OpenWeather `401 Unauthorized` (missing or newly created key) never prevents OpenStreetMap maps, addresses, or nearby POIs from rendering.
   - If the optional **Sample Weather Preview** fallback is enabled, deterministic coordinate-based preview telemetry is displayed with an explicit orange `Sample Weather Preview` badge and top alert banner.
3. **Input Validation & Security:**
   - `server.py` validates `lat` (`[-90, 90]`), `lon` (`[-180, 180]`), and endpoint allowlists (`{"weather", "forecast", "air_pollution"}`), and enforces `target.relative_to(SRC_DIR)` to block path-traversal attacks.
   - Frontend rendering sanitizes dynamic strings from external APIs with `escapeHtml` before inserting markup.

---

## 6. Verification & Observed Test Results

All code modules and live endpoints were verified prior to documentation export:
- **Static & Syntax Checks:** `python -B -m py_compile server.py` and `node --check` on `app.js`, `api.js`, `map.js`, and `utils.js` exited with code `0`.
- **Unit Assertions (`utils.js`):** Verified `haversineMeters`, `formatDistance`, `formatLocalTime` (UTC offset formatting), `buildWeatherAdvice` (indoor vs. outdoor classification), and `summarizeDailyForecast` aggregation (`ALL_UTILS_TESTS_PASSED`).
- **Live Server & API Smoke Test:** Verified `GET /api/health` (`200 OK`), `GET /api/config` (`200 OK`), `GET /api/osm/nominatim` search & reverse geocoding (`200 OK`, resolving HCMUS Campus 1 on Nguyen Van Cu Street), `POST /api/osm/overpass` graceful fallback (`200 OK`, `21` live OSM POIs returned), and `GET /api/weather` unconfigured key guard (`401` structured JSON error).
- **Headless Chrome DOM Render:** Loaded `http://127.0.0.1:8000` in headless Chrome (`--dump-dom`), confirming all HTML/CSS/JS modules served `200 OK`, address resolved via Nominatim, `21` POI cards rendered in `#poi-list`, and Sample Weather Preview populated `#weather-location-name`.

