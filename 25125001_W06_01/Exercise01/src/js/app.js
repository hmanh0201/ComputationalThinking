/**
 * Application controller coordinating UI state, OpenStreetMap exploration,
 * and OpenWeather telemetry.
 */

import {
  fetchNearbyPois,
  fetchServerConfig,
  fetchWeatherBundle,
  reverseGeocode,
  searchLocations,
} from "./api.js";
import { ExplorerMap } from "./map.js";
import {
  buildSampleWeatherBundle,
  buildWeatherAdvice,
  debounce,
  escapeHtml,
  formatLocalTime,
  formatTemp,
  formatWind,
  getAqiMeta,
  getWeatherEmoji,
  summarizeDailyForecast,
} from "./utils.js";

const STORAGE_KEYS = {
  apiKey: "geoweather_owm_api_key",
  previewFallback: "geoweather_preview_fallback",
  units: "geoweather_units",
  theme: "geoweather_theme",
  favorites: "geoweather_favorites",
};

const DEFAULT_LOCATION = {
  lat: 10.762622,
  lon: 106.68221,
  name: "HCMUS - District 5, Ho Chi Minh City",
};

const state = {
  lat: DEFAULT_LOCATION.lat,
  lon: DEFAULT_LOCATION.lon,
  locationName: DEFAULT_LOCATION.name,
  radius: 1000,
  category: "recommended",
  forecastTab: "hourly",
  units: localStorage.getItem(STORAGE_KEYS.units) || "metric",
  theme: localStorage.getItem(STORAGE_KEYS.theme) || "light",
  userApiKey: localStorage.getItem(STORAGE_KEYS.apiKey) || "",
  usePreviewFallback: localStorage.getItem(STORAGE_KEYS.previewFallback) !== "false",
  hasServerKey: false,
  weatherBundle: null,
  pois: [],
  selectedPoiId: null,
  favorites: loadFavorites(),
};

let mapInstance = null;
let inspectionAbort = null;
let searchAbort = null;

function loadFavorites() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.favorites);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveFavorites() {
  localStorage.setItem(STORAGE_KEYS.favorites, JSON.stringify(state.favorites));
}

const dom = {
  searchForm: document.getElementById("search-form"),
  searchInput: document.getElementById("search-input"),
  searchResults: document.getElementById("search-results"),
  locateBtn: document.getElementById("locate-btn"),
  unitToggleBtn: document.getElementById("unit-toggle-btn"),
  saveLocBtn: document.getElementById("save-loc-btn"),
  themeToggleBtn: document.getElementById("theme-toggle-btn"),
  settingsBtn: document.getElementById("settings-btn"),
  keyStatusDot: document.getElementById("key-status-dot"),
  keyStatusLabel: document.getElementById("key-status-label"),
  presetChips: document.getElementById("preset-chips"),
  favoriteChips: document.getElementById("favorite-chips"),
  alertBanner: document.getElementById("alert-banner"),
  alertMessage: document.getElementById("alert-message"),
  alertActionBtn: document.getElementById("alert-action-btn"),
  alertDismissBtn: document.getElementById("alert-dismiss-btn"),
  selectedAddress: document.getElementById("selected-address"),
  coordBadge: document.getElementById("coord-badge"),
  mapLoadingOverlay: document.getElementById("map-loading-overlay"),
  radiusSelect: document.getElementById("radius-select"),
  refreshPoiBtn: document.getElementById("refresh-poi-btn"),
  smartAdvisor: document.getElementById("smart-advisor"),
  advisorModeBadge: document.getElementById("advisor-mode-badge"),
  advisorHeadline: document.getElementById("advisor-headline"),
  advisorDetail: document.getElementById("advisor-detail"),
  poiCategoryTabs: document.getElementById("poi-category-tabs"),
  poiStatus: document.getElementById("poi-status"),
  poiList: document.getElementById("poi-list"),
  weatherSourceBadge: document.getElementById("weather-source-badge"),
  weatherLocationName: document.getElementById("weather-location-name"),
  weatherUpdatedTime: document.getElementById("weather-updated-time"),
  weatherIconBox: document.getElementById("weather-icon-box"),
  weatherTemp: document.getElementById("weather-temp"),
  weatherCondition: document.getElementById("weather-condition"),
  weatherFeelsLike: document.getElementById("weather-feels-like"),
  weatherMinMax: document.getElementById("weather-minmax"),
  metricHumidity: document.getElementById("metric-humidity"),
  metricWind: document.getElementById("metric-wind"),
  metricPressure: document.getElementById("metric-pressure"),
  metricVisibility: document.getElementById("metric-visibility"),
  metricClouds: document.getElementById("metric-clouds"),
  metricSun: document.getElementById("metric-sun"),
  aqiBadge: document.getElementById("aqi-badge"),
  polPm25: document.getElementById("pol-pm25"),
  polPm10: document.getElementById("pol-pm10"),
  polO3: document.getElementById("pol-o3"),
  polNo2: document.getElementById("pol-no2"),
  polSo2: document.getElementById("pol-so2"),
  polCo: document.getElementById("pol-co"),
  forecastList: document.getElementById("forecast-list"),
  forecastTabs: document.querySelectorAll("[data-forecast-tab]"),
  settingsModal: document.getElementById("settings-modal"),
  modalBackdrop: document.getElementById("modal-backdrop"),
  closeModalBtn: document.getElementById("close-modal-btn"),
  modalEnvStatus: document.getElementById("modal-env-status"),
  apiKeyForm: document.getElementById("api-key-form"),
  apiKeyInput: document.getElementById("api-key-input"),
  previewCheckbox: document.getElementById("preview-fallback-checkbox"),
  clearKeyBtn: document.getElementById("clear-key-btn"),
};

function applyTheme() {
  const isDark = state.theme === "dark";
  document.body.classList.toggle("theme-dark", isDark);
  dom.themeToggleBtn.textContent = isDark ? "Light Mode" : "Dark Mode";
}

function updateUnitLabel() {
  dom.unitToggleBtn.textContent = state.units === "imperial" ? "°F / mph" : "°C / m/s";
}

function updateKeyStatusBadge() {
  const hasUiKey = Boolean(state.userApiKey.trim());
  if (hasUiKey) {
    dom.keyStatusDot.className = "status-dot status-ok";
    dom.keyStatusLabel.textContent = "Browser Key";
    dom.modalEnvStatus.textContent = state.hasServerKey
      ? "Configured in .env (overridden by Browser Key)"
      : "Using Browser Key";
  } else if (state.hasServerKey) {
    dom.keyStatusDot.className = "status-dot status-ok";
    dom.keyStatusLabel.textContent = ".env Key Active";
    dom.modalEnvStatus.textContent = "Configured in Exercise01/.env";
  } else {
    dom.keyStatusDot.className = "status-dot status-warn";
    dom.keyStatusLabel.textContent = "Configure Key";
    dom.modalEnvStatus.textContent = "Not set in .env (Preview fallback available)";
  }
}

function showAlert(message, type = "warn", showConfigAction = false) {
  dom.alertMessage.textContent = message;
  dom.alertBanner.className = `alert-banner ${type === "error" ? "alert-error" : type === "info" ? "alert-info" : ""}`;
  dom.alertActionBtn.classList.toggle("hidden", !showConfigAction);
  dom.alertBanner.classList.remove("hidden");
}

function hideAlert() {
  dom.alertBanner.classList.add("hidden");
}

function renderFavorites() {
  dom.favoriteChips.innerHTML = "";
  if (state.favorites.length === 0) {
    const empty = document.createElement("span");
    empty.className = "muted-text";
    empty.textContent = "No saved places yet";
    dom.favoriteChips.appendChild(empty);
    return;
  }

  for (const fav of state.favorites) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip";
    btn.innerHTML = `${escapeHtml(fav.label)} <span class="chip-remove" title="Remove">&times;</span>`;
    btn.addEventListener("click", (ev) => {
      if (ev.target.classList.contains("chip-remove")) {
        state.favorites = state.favorites.filter((item) => item.id !== fav.id);
        saveFavorites();
        renderFavorites();
        return;
      }
      inspectCoordinates(fav.lat, fav.lon, fav.label, false);
    });
    dom.favoriteChips.appendChild(btn);
  }
}

function renderWeather(bundle) {
  state.weatherBundle = bundle;
  if (!bundle || !bundle.current) {
    dom.weatherSourceBadge.textContent = "No Weather Data";
    dom.weatherSourceBadge.className = "source-badge is-preview";
    dom.weatherLocationName.textContent = state.locationName;
    dom.weatherTemp.textContent = "--°";
    dom.weatherCondition.textContent = "API key required";
    dom.forecastList.innerHTML = `<p class="muted-text">Add an OpenWeather API key in Settings or enable Preview fallback.</p>`;
    renderAdvisor(null, null);
    return;
  }

  const cur = bundle.current;
  const isPreview = Boolean(cur._isPreview);
  dom.weatherSourceBadge.textContent = isPreview ? "Sample Weather Preview" : "Live OpenWeather API";
  dom.weatherSourceBadge.className = `source-badge ${isPreview ? "is-preview" : ""}`;
  dom.weatherLocationName.textContent = cur.name ? `${cur.name}` : state.locationName;
  dom.weatherUpdatedTime.textContent = `Local solar ref: ${formatLocalTime(cur.dt, cur.timezone || 0)}`;

  const cond = cur.weather?.[0] || {};
  const emoji = getWeatherEmoji(cond.main || "");
  if (!isPreview && cond.icon) {
    const img = document.createElement("img");
    img.src = `https://openweathermap.org/img/wn/${cond.icon}@2x.png`;
    img.alt = cond.description || "Weather icon";
    img.onerror = () => {
      dom.weatherIconBox.textContent = emoji;
    };
    dom.weatherIconBox.innerHTML = "";
    dom.weatherIconBox.appendChild(img);
  } else {
    dom.weatherIconBox.textContent = emoji;
  }

  dom.weatherTemp.textContent = formatTemp(cur.main?.temp, state.units);
  dom.weatherCondition.textContent = cond.description || "—";
  dom.weatherFeelsLike.textContent = `Feels like ${formatTemp(cur.main?.feels_like, state.units)}`;
  dom.weatherMinMax.textContent = `L: ${formatTemp(cur.main?.temp_min, state.units)} · H: ${formatTemp(cur.main?.temp_max, state.units)}`;

  dom.metricHumidity.textContent = cur.main?.humidity != null ? `${cur.main.humidity}%` : "—";
  dom.metricWind.textContent = formatWind(cur.wind?.speed, cur.wind?.deg, state.units);
  dom.metricPressure.textContent = cur.main?.pressure != null ? `${cur.main.pressure} hPa` : "—";
  dom.metricVisibility.textContent = cur.visibility != null ? `${(cur.visibility / 1000).toFixed(1)} km` : "—";
  dom.metricClouds.textContent = cur.clouds?.all != null ? `${cur.clouds.all}%` : "—";
  dom.metricSun.textContent = `${formatLocalTime(cur.sys?.sunrise, cur.timezone || 0)} / ${formatLocalTime(cur.sys?.sunset, cur.timezone || 0)}`;

  // Render AQI
  const airItem = bundle.air?.list?.[0];
  const aqiVal = airItem?.main?.aqi ?? null;
  const aqiInfo = getAqiMeta(aqiVal);
  dom.aqiBadge.textContent = aqiInfo.label;
  dom.aqiBadge.className = `aqi-badge ${aqiInfo.className}`;

  document.querySelectorAll(".aqi-seg").forEach((seg, idx) => {
    seg.classList.toggle("active", idx + 1 === aqiVal);
  });

  const comp = airItem?.components || {};
  const fmtPol = (v) => (Number.isFinite(v) ? `${v.toFixed(1)}` : "—");
  dom.polPm25.textContent = fmtPol(comp.pm2_5);
  dom.polPm10.textContent = fmtPol(comp.pm10);
  dom.polO3.textContent = fmtPol(comp.o3);
  dom.polNo2.textContent = fmtPol(comp.no2);
  dom.polSo2.textContent = fmtPol(comp.so2);
  dom.polCo.textContent = fmtPol(comp.co);

  renderForecast();
  renderAdvisor(cur, aqiVal);
}

function renderForecast() {
  const bundle = state.weatherBundle;
  const list = bundle?.forecast?.list || [];
  const tzOffset = bundle?.forecast?.city?.timezone ?? bundle?.current?.timezone ?? 0;

  if (!list.length) {
    dom.forecastList.innerHTML = `<p class="muted-text">No forecast entries available.</p>`;
    return;
  }

  dom.forecastList.innerHTML = "";
  if (state.forecastTab === "hourly") {
    for (const slot of list.slice(0, 8)) {
      const cond = slot.weather?.[0] || {};
      const row = document.createElement("div");
      row.className = "forecast-row";
      row.innerHTML = `
        <span class="forecast-time">${escapeHtml(formatLocalTime(slot.dt, tzOffset))}</span>
        <span class="forecast-desc">${getWeatherEmoji(cond.main)} ${escapeHtml(cond.description || "—")}${slot.pop ? ` (${Math.round(slot.pop * 100)}%)` : ""}</span>
        <span class="forecast-temp">${escapeHtml(formatTemp(slot.main?.temp, state.units))}</span>
      `;
      dom.forecastList.appendChild(row);
    }
  } else {
    const daily = summarizeDailyForecast(list, tzOffset);
    for (const day of daily) {
      const row = document.createElement("div");
      row.className = "forecast-row";
      row.innerHTML = `
        <span class="forecast-time">${escapeHtml(day.label)}</span>
        <span class="forecast-desc">${getWeatherEmoji(day.main)} ${escapeHtml(day.condition)}${day.popPercent > 0 ? ` (${day.popPercent}%)` : ""}</span>
        <span class="forecast-temp">${escapeHtml(formatTemp(day.minTemp, state.units))} / ${escapeHtml(formatTemp(day.maxTemp, state.units))}</span>
      `;
      dom.forecastList.appendChild(row);
    }
  }
}

function renderAdvisor(weather, aqiVal) {
  const advice = buildWeatherAdvice(weather, aqiVal);
  dom.smartAdvisor.className = `smart-advisor ${advice.mode === "indoor" ? "mode-indoor" : advice.mode === "outdoor" ? "mode-outdoor" : ""}`;
  dom.advisorModeBadge.textContent = advice.badge;
  dom.advisorHeadline.textContent = advice.headline;
  dom.advisorDetail.textContent = advice.detail;
}

function renderPois(pois, errorMessage = "", source = "overpass") {
  state.pois = pois;
  dom.poiList.innerHTML = "";

  if (errorMessage) {
    dom.poiStatus.textContent = errorMessage;
    dom.poiStatus.classList.remove("hidden");
    mapInstance?.renderPois([], () => {});
    return;
  }

  if (!pois.length) {
    dom.poiStatus.textContent = "No matching OpenStreetMap places found inside this radius. Try expanding the radius or switching categories.";
    dom.poiStatus.classList.remove("hidden");
    mapInstance?.renderPois([], () => {});
    return;
  }

  if (source === "nominatim-fallback") {
    dom.poiStatus.textContent =
      "Overpass public mirrors are busy — showing live OpenStreetMap places via Nominatim Bounded Search.";
    dom.poiStatus.classList.remove("hidden");
  } else {
    dom.poiStatus.classList.add("hidden");
  }

  mapInstance?.renderPois(pois, (poi) => {
    state.selectedPoiId = poi.id;
    highlightSelectedPoiCard();
  });

  for (const poi of pois) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "poi-item";
    card.dataset.poiId = poi.id;
    card.innerHTML = `
      <div class="poi-item-top">
        <span class="poi-name">${escapeHtml(poi.name)}</span>
        <span class="poi-distance">${escapeHtml(poi.distanceText)}</span>
      </div>
      <div class="poi-meta">${escapeHtml(poi.categoryLabel)}${poi.address ? ` · ${escapeHtml(poi.address)}` : ""}</div>
      ${poi.openingHours ? `<div class="poi-meta">Hours: ${escapeHtml(poi.openingHours)}</div>` : ""}
    `;
    card.addEventListener("click", () => {
      state.selectedPoiId = poi.id;
      highlightSelectedPoiCard();
      mapInstance?.focusPoi(poi.id);
    });
    dom.poiList.appendChild(card);
  }
}

function highlightSelectedPoiCard() {
  dom.poiList.querySelectorAll(".poi-item").forEach((el) => {
    el.classList.toggle("selected", el.dataset.poiId === state.selectedPoiId);
  });
}

async function refreshPoisOnly() {
  dom.poiStatus.textContent = "Querying OpenStreetMap places...";
  dom.poiStatus.classList.remove("hidden");
  try {
    const { pois, source } = await fetchNearbyPois(state.lat, state.lon, state.radius, state.category);
    renderPois(pois, "", source);
  } catch (err) {
    renderPois([], `Overpass API error: ${err.message}`);
  }
}

async function refreshWeatherOnly(signal) {
  try {
    const bundle = await fetchWeatherBundle(state.lat, state.lon, state.units, state.userApiKey, signal);
    renderWeather(bundle);
    hideAlert();
  } catch (err) {
    if (err.name === "AbortError") return;

    const isKeyIssue = err.status === 401;
    if (state.usePreviewFallback) {
      const sample = buildSampleWeatherBundle(state.lat, state.lon, state.locationName, state.units);
      renderWeather(sample);
      showAlert(
        `${err.message} Showing Sample Weather Preview while OpenStreetMap maps & POIs remain 100% live.`,
        "warn",
        isKeyIssue
      );
    } else {
      renderWeather(null);
      showAlert(err.message, "error", isKeyIssue);
    }
  }
}

/**
 * Full multi-API coordinate inspection pipeline:
 * 1. Update Leaflet map view + coordinates badge.
 * 2. Run Nominatim reverse geocoding (if needed), OpenWeather suite, and Overpass POI scan in parallel.
 */
async function inspectCoordinates(lat, lon, knownLabel = "", runReverse = true) {
  if (inspectionAbort) {
    inspectionAbort.abort();
  }
  inspectionAbort = new AbortController();
  const { signal } = inspectionAbort;

  state.lat = lat;
  state.lon = lon;
  if (knownLabel) {
    state.locationName = knownLabel;
  }

  dom.coordBadge.textContent = `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  dom.selectedAddress.textContent = knownLabel || "Resolving street address via Nominatim...";
  dom.mapLoadingOverlay.classList.remove("hidden");
  mapInstance?.setLocation(lat, lon, state.locationName, state.radius);

  const reverseTask = runReverse
    ? reverseGeocode(lat, lon, signal)
    : Promise.resolve({ display_name: knownLabel });

  const weatherTask = refreshWeatherOnly(signal);
  const poiTask = fetchNearbyPois(lat, lon, state.radius, state.category, signal);

  const [revRes, , poiRes] = await Promise.allSettled([reverseTask, weatherTask, poiTask]);

  if (signal.aborted) return;
  dom.mapLoadingOverlay.classList.add("hidden");

  if (revRes.status === "fulfilled" && revRes.value?.display_name) {
    const shortTitle = revRes.value.name || revRes.value.display_name.split(",").slice(0, 2).join(",");
    state.locationName = knownLabel || shortTitle;
    dom.selectedAddress.textContent = revRes.value.display_name;
    mapInstance?.setLocation(lat, lon, state.locationName, state.radius);
  } else if (revRes.status === "rejected" && revRes.reason?.name !== "AbortError") {
    dom.selectedAddress.textContent = knownLabel || `Coordinates: ${lat.toFixed(5)}, ${lon.toFixed(5)}`;
  }

  if (poiRes.status === "fulfilled") {
    renderPois(poiRes.value.pois, "", poiRes.value.source);
  } else if (poiRes.reason?.name !== "AbortError") {
    renderPois([], `Overpass API error: ${poiRes.reason?.message || "Unable to fetch nearby POIs."}`);
  }
}

function renderSearchDropdown(results) {
  dom.searchResults.innerHTML = "";
  if (!results.length) {
    dom.searchResults.classList.add("hidden");
    return;
  }

  for (const item of results) {
    const li = document.createElement("li");
    li.setAttribute("role", "option");
    const parts = (item.display_name || "").split(",");
    const title = parts.slice(0, 2).join(", ");
    const meta = parts.slice(2).join(", ").trim();
    li.innerHTML = `
      <span class="search-item-title">${escapeHtml(title)}</span>
      <span class="search-item-meta">${escapeHtml(meta)}</span>
    `;
    li.addEventListener("click", () => {
      dom.searchResults.classList.add("hidden");
      dom.searchInput.value = title;
      inspectCoordinates(Number(item.lat), Number(item.lon), title, false);
      dom.selectedAddress.textContent = item.display_name;
    });
    dom.searchResults.appendChild(li);
  }

  dom.searchResults.classList.remove("hidden");
}

async function performSearch(query, autoSelectFirst = false) {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    dom.searchResults.classList.add("hidden");
    return;
  }

  if (searchAbort) searchAbort.abort();
  searchAbort = new AbortController();

  try {
    const results = await searchLocations(trimmed, searchAbort.signal);
    if (autoSelectFirst && results.length > 0) {
      const first = results[0];
      const shortName = first.display_name.split(",").slice(0, 2).join(", ");
      dom.searchResults.classList.add("hidden");
      await inspectCoordinates(Number(first.lat), Number(first.lon), shortName, false);
      dom.selectedAddress.textContent = first.display_name;
      return;
    }
    if (!results.length && autoSelectFirst) {
      showAlert(`No matching locations found for "${trimmed}". Try another city or landmark.`, "info");
    }
    renderSearchDropdown(results);
  } catch (err) {
    if (err.name !== "AbortError") {
      showAlert(`Location search error: ${err.message}`, "error");
    }
  }
}

function openSettingsModal() {
  dom.apiKeyInput.value = state.userApiKey;
  dom.previewCheckbox.checked = state.usePreviewFallback;
  dom.settingsModal.classList.remove("hidden");
}

function closeSettingsModal() {
  dom.settingsModal.classList.add("hidden");
}

function bindEvents() {
  const debouncedAutocomplete = debounce((val) => performSearch(val, false), 500);
  dom.searchInput.addEventListener("input", (e) => debouncedAutocomplete(e.target.value));

  dom.searchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    performSearch(dom.searchInput.value, true);
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-wrapper")) {
      dom.searchResults.classList.add("hidden");
    }
  });

  dom.locateBtn.addEventListener("click", () => {
    if (!navigator.geolocation) {
      showAlert("Geolocation is not supported by your browser.", "error");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        inspectCoordinates(pos.coords.latitude, pos.coords.longitude, "My Current Location", true);
      },
      (geoErr) => {
        showAlert(`Unable to retrieve your location: ${geoErr.message}`, "warn");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  });

  dom.unitToggleBtn.addEventListener("click", () => {
    state.units = state.units === "metric" ? "imperial" : "metric";
    localStorage.setItem(STORAGE_KEYS.units, state.units);
    updateUnitLabel();
    refreshWeatherOnly();
  });

  dom.themeToggleBtn.addEventListener("click", () => {
    state.theme = state.theme === "light" ? "dark" : "light";
    localStorage.setItem(STORAGE_KEYS.theme, state.theme);
    applyTheme();
  });

  dom.saveLocBtn.addEventListener("click", () => {
    const label = state.locationName.split(",")[0].trim() || `${state.lat.toFixed(2)}, ${state.lon.toFixed(2)}`;
    const id = `${state.lat.toFixed(3)}:${state.lon.toFixed(3)}`;
    if (!state.favorites.some((item) => item.id === id)) {
      state.favorites.unshift({ id, label, lat: state.lat, lon: state.lon });
      state.favorites = state.favorites.slice(0, 8);
      saveFavorites();
      renderFavorites();
    }
  });

  dom.presetChips.addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    const lat = Number(chip.dataset.lat);
    const lon = Number(chip.dataset.lon);
    const name = chip.dataset.name;
    inspectCoordinates(lat, lon, name, true);
  });

  dom.radiusSelect.addEventListener("change", () => {
    state.radius = Number(dom.radiusSelect.value);
    mapInstance?.updateRadius(state.radius);
    refreshPoisOnly();
  });

  dom.refreshPoiBtn.addEventListener("click", refreshPoisOnly);

  dom.poiCategoryTabs.addEventListener("click", (e) => {
    const tab = e.target.closest(".filter-chip");
    if (!tab) return;
    state.category = tab.dataset.category;
    dom.poiCategoryTabs.querySelectorAll(".filter-chip").forEach((el) => el.classList.remove("active"));
    tab.classList.add("active");
    refreshPoisOnly();
  });

  dom.forecastTabs.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.forecastTab = btn.dataset.forecastTab;
      dom.forecastTabs.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderForecast();
    });
  });

  dom.settingsBtn.addEventListener("click", openSettingsModal);
  dom.alertActionBtn.addEventListener("click", openSettingsModal);
  dom.alertDismissBtn.addEventListener("click", hideAlert);
  dom.closeModalBtn.addEventListener("click", closeSettingsModal);
  dom.modalBackdrop.addEventListener("click", closeSettingsModal);

  dom.apiKeyForm.addEventListener("submit", (e) => {
    e.preventDefault();
    state.userApiKey = dom.apiKeyInput.value.trim();
    state.usePreviewFallback = dom.previewCheckbox.checked;
    if (state.userApiKey) {
      localStorage.setItem(STORAGE_KEYS.apiKey, state.userApiKey);
    } else {
      localStorage.removeItem(STORAGE_KEYS.apiKey);
    }
    localStorage.setItem(STORAGE_KEYS.previewFallback, String(state.usePreviewFallback));
    updateKeyStatusBadge();
    closeSettingsModal();
    refreshWeatherOnly();
  });

  dom.clearKeyBtn.addEventListener("click", () => {
    state.userApiKey = "";
    dom.apiKeyInput.value = "";
    localStorage.removeItem(STORAGE_KEYS.apiKey);
    updateKeyStatusBadge();
    refreshWeatherOnly();
  });
}

async function init() {
  applyTheme();
  updateUnitLabel();
  renderFavorites();
  bindEvents();

  try {
    mapInstance = new ExplorerMap("map", {
      onMapClick: (lat, lon) => inspectCoordinates(lat, lon, "", true),
    });
  } catch (err) {
    showAlert(err.message, "error");
  }

  try {
    const cfg = await fetchServerConfig();
    state.hasServerKey = Boolean(cfg.hasServerKey);
  } catch {
    state.hasServerKey = false;
  }

  updateKeyStatusBadge();
  await inspectCoordinates(DEFAULT_LOCATION.lat, DEFAULT_LOCATION.lon, DEFAULT_LOCATION.name, true);
}

init();

