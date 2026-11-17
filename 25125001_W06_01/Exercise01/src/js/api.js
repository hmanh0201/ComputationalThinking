/**
 * API integration layer communicating with the local secure proxy endpoints
 * for OpenStreetMap (Nominatim & Overpass) and OpenWeatherMap.
 */

import { formatDistance, haversineMeters } from "./utils.js";

const DEFAULT_TIMEOUT_MS = 12000;

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const externalSignal = options.signal;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    const text = await response.text();
    let payload = null;
    try {
      payload = text ? JSON.parse(text) : {};
    } catch {
      payload = { error: { code: response.status, message: text || "Invalid JSON response" } };
    }

    if (!response.ok) {
      const err = new Error(payload?.error?.message || `HTTP ${response.status} error`);
      err.status = response.status;
      err.service = payload?.error?.service || "api";
      throw err;
    }
    return payload;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export async function fetchServerConfig() {
  return fetchJsonWithTimeout("/api/config", {}, 5000);
}

/**
 * Forward geocoding via Nominatim API proxy.
 */
export async function searchLocations(query, signal) {
  const params = new URLSearchParams({ mode: "search", q: query, limit: "6" });
  return fetchJsonWithTimeout(`/api/osm/nominatim?${params.toString()}`, { signal });
}

/**
 * Reverse geocoding via Nominatim API proxy.
 */
export async function reverseGeocode(lat, lon, signal) {
  const params = new URLSearchParams({
    mode: "reverse",
    lat: String(lat),
    lon: String(lon),
  });
  return fetchJsonWithTimeout(`/api/osm/nominatim?${params.toString()}`, { signal });
}

function buildOverpassQuery(lat, lon, radiusMeters, category) {
  const coord = `${radiusMeters},${lat.toFixed(6)},${lon.toFixed(6)}`;
  let filters = "";

  switch (category) {
    case "cafe":
      filters = `nw["amenity"="cafe"](around:${coord});`;
      break;
    case "restaurant":
      filters = `nw["amenity"="restaurant"](around:${coord});`;
      break;
    case "park":
      filters = `nw["leisure"="park"](around:${coord});`;
      break;
    case "pharmacy":
      filters = `nw["amenity"="pharmacy"](around:${coord});`;
      break;
    case "hospital":
      filters = `nw["amenity"~"^(hospital|clinic)$"](around:${coord});`;
      break;
    case "atm":
      filters = `nw["amenity"~"^(atm|bank)$"](around:${coord});`;
      break;
    case "recommended":
    default:
      filters = [
        `nw["amenity"~"^(cafe|restaurant|pharmacy|hospital)$"](around:${coord});`,
        `nw["leisure"="park"](around:${coord});`,
      ].join("\n  ");
      break;
  }

  return `[out:json][timeout:6];
(
  ${filters}
);
out center 35;`;
}

function classifyOsmElement(tags = {}) {
  if (tags.leisure === "park") return { category: "park", label: "Park" };
  const amenity = tags.amenity || "";
  if (amenity === "cafe") return { category: "cafe", label: "Cafe" };
  if (amenity === "restaurant") return { category: "restaurant", label: "Restaurant" };
  if (amenity === "pharmacy") return { category: "pharmacy", label: "Pharmacy" };
  if (amenity === "hospital" || amenity === "clinic") return { category: "hospital", label: "Healthcare" };
  if (amenity === "atm" || amenity === "bank") return { category: "atm", label: "ATM / Bank" };
  return { category: "default", label: amenity || "Place" };
}

function formatOsmAddress(tags = {}) {
  const parts = [
    tags["addr:housenumber"],
    tags["addr:street"],
    tags["addr:suburb"] || tags["addr:district"],
  ].filter(Boolean);
  return parts.join(", ");
}

/**
 * Query nearby POIs from OpenStreetMap Overpass API proxy (with automatic Nominatim fallback)
 * and normalize results.
 */
export async function fetchNearbyPois(lat, lon, radiusMeters, category, signal) {
  const qlQuery = buildOverpassQuery(lat, lon, radiusMeters, category);
  const raw = await fetchJsonWithTimeout(
    "/api/osm/overpass",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: qlQuery, lat, lon, radius: radiusMeters, category }),
      signal,
    },
    24000
  );

  const elements = Array.isArray(raw.elements) ? raw.elements : [];
  const seen = new Set();
  const normalized = [];

  for (const el of elements) {
    const pLat = el.lat ?? el.center?.lat;
    const pLon = el.lon ?? el.center?.lon;
    if (!Number.isFinite(pLat) || !Number.isFinite(pLon)) continue;

    const tags = el.tags || {};
    const { category: catKey, label: catLabel } = classifyOsmElement(tags);
    const name = (tags.name || tags["name:en"] || `${catLabel} (Unnamed)`).trim();
    const dedupeKey = `${name.toLowerCase()}:${pLat.toFixed(4)}:${pLon.toFixed(4)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const distanceMeters = haversineMeters(lat, lon, pLat, pLon);
    normalized.push({
      id: `${el.type}-${el.id}`,
      name,
      category: catKey,
      categoryLabel: catLabel,
      lat: pLat,
      lon: pLon,
      distanceMeters,
      distanceText: formatDistance(distanceMeters),
      address: formatOsmAddress(tags),
      openingHours: tags.opening_hours || "",
    });
  }

  normalized.sort((a, b) => a.distanceMeters - b.distanceMeters);
  return {
    pois: normalized.slice(0, 28),
    source: raw.source || "overpass",
  };
}

/**
 * Fetch Current Weather, 5-Day/3-Hour Forecast, and Air Quality from OpenWeatherMap.
 */
export async function fetchWeatherBundle(lat, lon, units, userApiKey, signal) {
  const headers = {};
  if (userApiKey && userApiKey.trim()) {
    headers["X-OpenWeather-Key"] = userApiKey.trim();
  }

  const baseParams = (endpoint) =>
    `/api/weather?${new URLSearchParams({
      endpoint,
      lat: String(lat),
      lon: String(lon),
      units,
    }).toString()}`;

  const [weatherRes, forecastRes, airRes] = await Promise.allSettled([
    fetchJsonWithTimeout(baseParams("weather"), { headers, signal }),
    fetchJsonWithTimeout(baseParams("forecast"), { headers, signal }),
    fetchJsonWithTimeout(baseParams("air_pollution"), { headers, signal }),
  ]);

  if (weatherRes.status === "rejected") {
    throw weatherRes.reason;
  }

  const current = weatherRes.value;
  current._units = units;
  current._isPreview = false;

  const forecast = forecastRes.status === "fulfilled" ? forecastRes.value : { list: [] };
  const air = airRes.status === "fulfilled" ? airRes.value : null;

  return { current, forecast, air };
}

