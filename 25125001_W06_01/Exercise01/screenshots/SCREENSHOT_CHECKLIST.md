# Screenshot Capture Checklist (`SCREENSHOT_CHECKLIST.md`)

Save all captured screenshots inside this folder (`25125001_W06_01/Exercise01/screenshots/`) using the filenames below. Make sure each screenshot clearly displays both the **terminal output / browser address bar** (`http://127.0.0.1:8000`) and the **application UI** where applicable.

## Required Screenshots

- [ ] **`01_server_startup_terminal.png`**
  - Show the PowerShell terminal inside `25125001_W06_01/Exercise01` running `python server.py` with the startup banner (`URL: http://127.0.0.1:8000`, `.env API Key: Configured`) and live API request logs.

- [ ] **`02_dashboard_hcmus_live.png`**
  - Full-page view of `http://127.0.0.1:8000` after loading **HCMUS - District 5, Ho Chi Minh City**.
  - Verify visible: Leaflet map + radius circle, resolved Nominatim address, Live OpenWeather badge (`Live OpenWeather API`), AQI scale bar, and nearby POI cards.

- [ ] **`03_nominatim_search_and_click_inspect.png`**
  - Demonstrate searching a city/landmark (e.g., `"Tokyo"` or `"Ben Thanh Market"`) with the autocomplete dropdown or newly clicked map marker showing updated reverse-geocoded street address and coordinate badge.

- [ ] **`04_poi_category_filter_and_popup.png`**
  - Select a specific POI category (e.g., `Cafes` or `Parks`) with `2 km radius`, click a POI card, and capture the open Leaflet marker popup alongside the highlighted POI card and **Weather-Aware Smart Advisor** banner.

- [ ] **`05_five_day_forecast_and_dark_mode.png`**
  - Switch the forecast panel to **5-Day**, toggle **Dark Mode**, and capture the full dashboard showing responsive dark theme styling and daily forecast summaries.

- [ ] **`06_api_settings_and_error_handling.png`**
  - Open the **API Settings** modal (or capture the warning banner when testing an unconfigured/invalid key) to demonstrate secure key handling and graceful fallback behavior.
