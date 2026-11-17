/**
 * Utility helpers for geospatial math, formatting, weather advisory logic,
 * and deterministic preview fallback data.
 */

export function escapeHtml(value) {
  const div = document.createElement("div");
  div.textContent = value == null ? "" : String(value);
  return div.innerHTML;
}

export function debounce(fn, waitMs = 450) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), waitMs);
  };
}

/**
 * Compute great-circle distance in meters between two WGS84 coordinates.
 */
export function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistance(meters) {
  if (!Number.isFinite(meters)) return "—";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export function formatTemp(temp, units = "metric") {
  if (!Number.isFinite(temp)) return "--°";
  const symbol = units === "imperial" ? "°F" : "°C";
  return `${Math.round(temp)}${symbol}`;
}

export function compassDirection(deg) {
  if (!Number.isFinite(deg)) return "";
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(((deg % 360) / 45)) % 8];
}

export function formatWind(speed, deg, units = "metric") {
  if (!Number.isFinite(speed)) return "—";
  const unitLabel = units === "imperial" ? "mph" : "m/s";
  const dir = compassDirection(deg);
  return `${speed.toFixed(1)} ${unitLabel}${dir ? ` ${dir}` : ""}`;
}

/**
 * Format a Unix UTC timestamp shifted by OpenWeather's timezone offset (seconds).
 */
export function formatLocalTime(unixSec, tzOffsetSec = 0) {
  if (!Number.isFinite(unixSec)) return "--:--";
  const shifted = new Date((unixSec + tzOffsetSec) * 1000);
  const hh = String(shifted.getUTCHours()).padStart(2, "0");
  const mm = String(shifted.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function formatLocalDate(unixSec, tzOffsetSec = 0) {
  if (!Number.isFinite(unixSec)) return "—";
  const shifted = new Date((unixSec + tzOffsetSec) * 1000);
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${days[shifted.getUTCDay()]}, ${months[shifted.getUTCMonth()]} ${shifted.getUTCDate()}`;
}

export function getWeatherEmoji(main = "") {
  const key = main.toLowerCase();
  if (key.includes("thunder")) return "⛈️";
  if (key.includes("drizzle")) return "🌦️";
  if (key.includes("rain")) return "🌧️";
  if (key.includes("snow")) return "❄️";
  if (key.includes("clear")) return "☀️";
  if (key.includes("cloud")) return "⛅";
  if (key.includes("mist") || key.includes("fog") || key.includes("haze")) return "🌫️";
  return "🌤️";
}

export function getAqiMeta(aqi) {
  const map = {
    1: { label: "1 · Good", className: "aqi-1" },
    2: { label: "2 · Fair", className: "aqi-2" },
    3: { label: "3 · Moderate", className: "aqi-3" },
    4: { label: "4 · Poor", className: "aqi-4" },
    5: { label: "5 · Very Poor", className: "aqi-5" },
  };
  return map[aqi] || { label: "N/A", className: "aqi-unknown" };
}

/**
 * Aggregate 3-hour forecast slots into daily min/max summaries.
 */
export function summarizeDailyForecast(list = [], tzOffsetSec = 0) {
  const byDay = new Map();

  for (const item of list) {
    const shifted = new Date((item.dt + tzOffsetSec) * 1000);
    const dayKey = shifted.toISOString().slice(0, 10);
    if (!byDay.has(dayKey)) {
      byDay.set(dayKey, []);
    }
    byDay.get(dayKey).push(item);
  }

  const summaries = [];
  for (const [dayKey, slots] of byDay.entries()) {
    let minTemp = Infinity;
    let maxTemp = -Infinity;
    let maxPop = 0;

    for (const s of slots) {
      if (s.main?.temp_min < minTemp) minTemp = s.main.temp_min;
      if (s.main?.temp_max > maxTemp) maxTemp = s.main.temp_max;
      if ((s.pop || 0) > maxPop) maxPop = s.pop || 0;
    }

    const repSlot = slots[Math.floor(slots.length / 2)] || slots[0];
    summaries.push({
      dayKey,
      label: formatLocalDate(repSlot.dt, tzOffsetSec),
      minTemp,
      maxTemp,
      popPercent: Math.round(maxPop * 100),
      condition: repSlot.weather?.[0]?.description || "clear",
      main: repSlot.weather?.[0]?.main || "Clear",
      icon: repSlot.weather?.[0]?.icon || "",
    });
  }

  return summaries.slice(0, 5);
}

/**
 * Generate actionable local exploration advice based on weather and AQI.
 */
export function buildWeatherAdvice(weather, aqiValue) {
  if (!weather) {
    return {
      mode: "neutral",
      badge: "Location Explorer",
      headline: "Weather context unavailable — browsing live OpenStreetMap places.",
      detail: "Configure an OpenWeather API key in Settings or .env to unlock weather-aware recommendations.",
      preferredCategories: ["cafe", "restaurant", "park"],
    };
  }

  const mainCond = (weather.weather?.[0]?.main || "").toLowerCase();
  const tempC = weather._units === "imperial" ? ((weather.main?.temp - 32) * 5) / 9 : weather.main?.temp;
  const isPrecip = ["rain", "drizzle", "thunderstorm", "snow"].some((k) => mainCond.includes(k));
  const isPoorAir = Number.isFinite(aqiValue) && aqiValue >= 4;
  const isExtremeTemp = Number.isFinite(tempC) && (tempC >= 35 || tempC <= 6);

  if (isPrecip || isPoorAir || isExtremeTemp) {
    const reasons = [];
    if (isPrecip) reasons.push(`active ${mainCond}`);
    if (isPoorAir) reasons.push(`elevated air pollution (AQI ${aqiValue}/5)`);
    if (isExtremeTemp) reasons.push(`extreme temperature (${Math.round(tempC)}°C)`);

    return {
      mode: "indoor",
      badge: "Indoor Recommended",
      headline: `Prefer indoor stops due to ${reasons.join(" & ")}.`,
      detail: "Prioritizing sheltered cafes, restaurants, and nearby pharmacies/hospitals within your radius.",
      preferredCategories: ["cafe", "restaurant", "pharmacy"],
    };
  }

  return {
    mode: "outdoor",
    badge: "Outdoor Friendly",
    headline: "Great conditions for walking and outdoor exploration.",
    detail: "Air quality and weather are favorable — highlighting nearby parks, cafes, and local dining.",
    preferredCategories: ["park", "cafe", "restaurant"],
  };
}

/**
 * Deterministic preview bundle used only when no OpenWeather API key is active.
 */
export function buildSampleWeatherBundle(lat, lon, label, units = "metric") {
  const nowSec = Math.floor(Date.now() / 1000);
  const absLat = Math.abs(lat);
  const baseC = Math.max(12, Math.min(33, Math.round(31 - absLat * 0.32 + Math.sin(lon * 0.1) * 2)));
  const toUnit = (c) => (units === "imperial" ? Math.round((c * 9) / 5 + 32) : c);

  const tzOffsetSec = Math.round(lon / 15) * 3600;
  const conditionPool = [
    { main: "Clouds", description: "scattered clouds", icon: "03d" },
    { main: "Clear", description: "clear sky", icon: "01d" },
    { main: "Rain", description: "light rain", icon: "10d" },
  ];
  const pick = conditionPool[Math.abs(Math.round(lat + lon)) % conditionPool.length];

  const current = {
    name: label || "Selected Area",
    dt: nowSec,
    timezone: tzOffsetSec,
    _isPreview: true,
    _units: units,
    weather: [pick],
    main: {
      temp: toUnit(baseC),
      feels_like: toUnit(baseC + 2),
      temp_min: toUnit(baseC - 2),
      temp_max: toUnit(baseC + 3),
      humidity: 68,
      pressure: 1011,
    },
    wind: {
      speed: units === "imperial" ? 7.4 : 3.3,
      deg: 135,
    },
    visibility: 10000,
    clouds: { all: pick.main === "Clear" ? 10 : 45 },
    sys: {
      sunrise: nowSec - 18000,
      sunset: nowSec + 25200,
    },
  };

  const list = Array.from({ length: 16 }, (_, idx) => {
    const slotDt = nowSec + (idx + 1) * 10800;
    const delta = Math.round(Math.sin(idx * 0.7) * 3);
    const slotCond = conditionPool[(idx + Math.abs(Math.round(lat))) % conditionPool.length];
    return {
      dt: slotDt,
      pop: slotCond.main === "Rain" ? 0.55 : 0.1,
      main: {
        temp: toUnit(baseC + delta),
        temp_min: toUnit(baseC + delta - 1),
        temp_max: toUnit(baseC + delta + 1),
      },
      weather: [slotCond],
    };
  });

  const air = {
    _isPreview: true,
    list: [
      {
        main: { aqi: 2 },
        components: {
          pm2_5: 14.2,
          pm10: 26.8,
          o3: 48.5,
          no2: 18.1,
          so2: 5.4,
          co: 310.0,
        },
      },
    ],
  };

  return { current, forecast: { list, city: { timezone: tzOffsetSec } }, air };
}

