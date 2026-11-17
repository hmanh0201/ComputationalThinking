#!/usr/bin/env python3
"""
Local web server and secure API proxy for GeoWeather & Smart Local Explorer.

Uses only Python 3 standard library modules (zero external dependencies) to:
1. Serve static frontend assets from ./src.
2. Load OPENWEATHER_API_KEY safely from ./.env or environment variables.
3. Proxy OpenStreetMap (Nominatim & Overpass) requests with a compliant User-Agent
   and server-side rate-limiting (1 req/sec for Nominatim).
4. Proxy OpenWeatherMap API requests without exposing server-side keys to the client.
"""

from __future__ import annotations

import argparse
import http.server
import json
import math
import mimetypes
import os
import socketserver
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent
SRC_DIR = BASE_DIR / "src"
ENV_PATH = BASE_DIR / ".env"

USER_AGENT = "GeoWeatherSmartExplorer/1.0 (CS252-FIT-HCMUS-Lab06; academic-project)"
NOMINATIM_BASE = "https://nominatim.openstreetmap.org"
OVERPASS_MIRRORS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
)
OPENWEATHER_BASE = "https://api.openweathermap.org/data/2.5"
ALLOWED_OWM_ENDPOINTS = {"weather", "forecast", "air_pollution"}
DEFAULT_TIMEOUT_SEC = 12


def load_env_file(env_path: Path) -> dict[str, str]:
    """Parse a simple .env file into key-value pairs without external dependencies."""
    parsed: dict[str, str] = {}
    if not env_path.is_file():
        return parsed

    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key:
            parsed[key] = value
    return parsed


def is_placeholder_key(value: str) -> bool:
    """Return True when the API key is blank or matches the .env.example template."""
    normalized = value.strip().lower()
    return not normalized or normalized in {
        "your_openweather_api_key_here",
        "your_api_key_here",
        "changeme",
    }


class RateLimiter:
    """Thread-safe minimum-interval rate limiter for upstream API politeness."""

    def __init__(self, min_interval_sec: float) -> None:
        self._min_interval = min_interval_sec
        self._lock = threading.Lock()
        self._last_call = 0.0

    def wait(self) -> None:
        with self._lock:
            elapsed = time.monotonic() - self._last_call
            if elapsed < self._min_interval:
                time.sleep(self._min_interval - elapsed)
            self._last_call = time.monotonic()


NOMINATIM_LIMITER = RateLimiter(1.05)


def fetch_upstream(
    url: str,
    *,
    method: str = "GET",
    data: bytes | None = None,
    headers: dict[str, str] | None = None,
    timeout: int = DEFAULT_TIMEOUT_SEC,
) -> tuple[int, bytes, str]:
    """Perform an HTTP request and return (status_code, body_bytes, content_type)."""
    req_headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    if headers:
        req_headers.update(headers)

    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            content_type = resp.headers.get("Content-Type", "application/json; charset=utf-8")
            return resp.status, resp.read(), content_type
    except urllib.error.HTTPError as err:
        body = err.read() if err.fp else b""
        content_type = err.headers.get("Content-Type", "application/json; charset=utf-8") if err.headers else "application/json"
        return err.code, body, content_type


def validate_float(raw: str | None, name: str, min_val: float, max_val: float) -> float:
    """Validate and parse a bounded float query parameter."""
    if raw is None:
        raise ValueError(f"Missing required parameter '{name}'.")
    try:
        value = float(raw)
    except ValueError as exc:
        raise ValueError(f"Parameter '{name}' must be a valid number.") from exc
    if not (min_val <= value <= max_val):
        raise ValueError(f"Parameter '{name}' must be between {min_val} and {max_val}.")
    return value


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


class GeoWeatherHandler(http.server.BaseHTTPRequestHandler):
    """HTTP request handler serving static UI files and local API proxy routes."""

    server_version = "GeoWeatherExplorer/1.0"

    def log_message(self, format: str, *args: Any) -> None:
        timestamp = time.strftime("%H:%M:%S")
        print(f"[{timestamp}] {self.address_string()} - {format % args}")

    def send_json(self, status: int, payload: dict[str, Any]) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def send_error_json(self, status: int, service: str, message: str, detail: str = "") -> None:
        error_obj: dict[str, Any] = {
            "error": {
                "code": status,
                "service": service,
                "message": message,
            }
        }
        if detail:
            error_obj["error"]["detail"] = detail
        self.send_json(status, error_obj)

    def send_raw_response(self, status: int, body: bytes, content_type: str) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def get_server_owm_key(self) -> str:
        env_values = load_env_file(ENV_PATH)
        key = env_values.get("OPENWEATHER_API_KEY") or os.environ.get("OPENWEATHER_API_KEY", "")
        return "" if is_placeholder_key(key) else key.strip()

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        query = urllib.parse.parse_qs(parsed.query, keep_blank_values=False)

        if path == "/api/health":
            self.send_json(200, {"status": "ok", "service": "GeoWeather & Smart Local Explorer"})
            return

        if path == "/api/config":
            server_key = self.get_server_owm_key()
            self.send_json(
                200,
                {
                    "hasServerKey": bool(server_key),
                    "keySource": "env" if server_key else "none",
                },
            )
            return

        if path == "/api/osm/nominatim":
            self.handle_nominatim(query)
            return

        if path == "/api/weather":
            self.handle_openweather(query)
            return

        self.serve_static(path)

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/osm/overpass":
            self.handle_overpass()
            return
        self.send_error_json(404, "server", f"Endpoint '{parsed.path}' not found.")

    def handle_nominatim(self, query: dict[str, list[str]]) -> None:
        mode = (query.get("mode") or ["search"])[0]
        if mode not in {"search", "reverse"}:
            self.send_error_json(400, "nominatim", "Parameter 'mode' must be 'search' or 'reverse'.")
            return

        try:
            if mode == "search":
                q = (query.get("q") or [""])[0].strip()
                if not q:
                    self.send_error_json(400, "nominatim", "Search query 'q' cannot be empty.")
                    return
                limit = (query.get("limit") or ["6"])[0]
                params = urllib.parse.urlencode(
                    {
                        "format": "jsonv2",
                        "q": q,
                        "limit": limit,
                        "addressdetails": "1",
                        "accept-language": "en",
                    }
                )
                target_url = f"{NOMINATIM_BASE}/search?{params}"
            else:
                lat = validate_float((query.get("lat") or [None])[0], "lat", -90.0, 90.0)
                lon = validate_float((query.get("lon") or [None])[0], "lon", -180.0, 180.0)
                params = urllib.parse.urlencode(
                    {
                        "format": "jsonv2",
                        "lat": f"{lat:.6f}",
                        "lon": f"{lon:.6f}",
                        "addressdetails": "1",
                        "zoom": "18",
                        "accept-language": "en",
                    }
                )
                target_url = f"{NOMINATIM_BASE}/reverse?{params}"

            NOMINATIM_LIMITER.wait()
            status, body, content_type = fetch_upstream(target_url)
            if status >= 400:
                self.send_error_json(
                    status,
                    "nominatim",
                    f"Nominatim API returned HTTP {status}.",
                    body.decode("utf-8", errors="ignore")[:300],
                )
                return
            self.send_raw_response(status, body, content_type)
        except ValueError as err:
            self.send_error_json(400, "nominatim", str(err))
        except (urllib.error.URLError, TimeoutError) as err:
            self.send_error_json(504, "nominatim", "Failed to reach Nominatim API.", str(err))

    def handle_overpass(self) -> None:
        try:
            content_len = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self.send_error_json(400, "overpass", "Invalid Content-Length header.")
            return

        if content_len <= 0 or content_len > 32_768:
            self.send_error_json(400, "overpass", "Overpass QL payload is missing or too large.")
            return

        raw_body = self.rfile.read(content_len)
        try:
            payload = json.loads(raw_body.decode("utf-8"))
            ql_query = str(payload.get("query", "")).strip()
        except (UnicodeDecodeError, json.JSONDecodeError):
            self.send_error_json(400, "overpass", "Request body must be valid JSON with a 'query' field.")
            return

        if not ql_query:
            self.send_error_json(400, "overpass", "Overpass QL 'query' cannot be empty.")
            return

        encoded_form = urllib.parse.urlencode({"data": ql_query}).encode("utf-8")
        last_error = "Overpass mirrors unavailable."

        for mirror_url in OVERPASS_MIRRORS:
            try:
                status, body, content_type = fetch_upstream(
                    mirror_url,
                    method="POST",
                    data=encoded_form,
                    headers={"Content-Type": "application/x-www-form-urlencoded; charset=UTF-8"},
                    timeout=6,
                )
                if status == 200:
                    self.send_raw_response(200, body, content_type)
                    return
                last_error = f"{mirror_url} returned HTTP {status}"
            except (urllib.error.URLError, TimeoutError) as err:
                last_error = f"{mirror_url}: {err}"

        # Graceful fallback: use Nominatim bounded POI search when Overpass public mirrors are overloaded
        lat = payload.get("lat")
        lon = payload.get("lon")
        radius = payload.get("radius", 1000)
        category = str(payload.get("category", "recommended"))

        if lat is not None and lon is not None:
            try:
                fallback_payload = self.fallback_nominatim_pois(
                    float(lat), float(lon), float(radius), category, last_error
                )
                self.send_json(200, fallback_payload)
                return
            except (ValueError, urllib.error.URLError, TimeoutError) as fb_err:
                last_error = f"{last_error}; Nominatim fallback failed: {fb_err}"

        self.send_error_json(
            502,
            "overpass",
            "Overpass API mirrors are currently busy or unreachable. Please retry shortly.",
            last_error,
        )

    def fallback_nominatim_pois(
        self, lat: float, lon: float, radius_m: float, category: str, reason: str
    ) -> dict[str, Any]:
        """Query live OpenStreetMap POIs via Nominatim bounded viewbox when Overpass is busy."""
        lat_delta = max(0.004, min(0.08, radius_m / 111_320.0))
        cos_lat = max(0.2, math.cos(math.radians(lat)))
        lon_delta = max(0.004, min(0.08, radius_m / (111_320.0 * cos_lat)))

        viewbox = f"{lon - lon_delta:.6f},{lat + lat_delta:.6f},{lon + lon_delta:.6f},{lat - lat_delta:.6f}"
        category_queries = {
            "cafe": [("cafe", "amenity", "cafe")],
            "restaurant": [("restaurant", "amenity", "restaurant")],
            "park": [("park", "leisure", "park")],
            "pharmacy": [("pharmacy", "amenity", "pharmacy")],
            "hospital": [("hospital", "amenity", "hospital")],
            "atm": [("bank", "amenity", "bank"), ("atm", "amenity", "atm")],
            "recommended": [("cafe", "amenity", "cafe"), ("park", "leisure", "park")],
        }
        specs = category_queries.get(category, [("cafe", "amenity", "cafe")])
        elements: list[dict[str, Any]] = []

        for q_term, tag_key, tag_val in specs:
            params = urllib.parse.urlencode(
                {
                    "format": "jsonv2",
                    "q": q_term,
                    "viewbox": viewbox,
                    "bounded": "1",
                    "limit": "12",
                    "addressdetails": "1",
                    "accept-language": "en",
                }
            )
            NOMINATIM_LIMITER.wait()
            status, body, _ = fetch_upstream(f"{NOMINATIM_BASE}/search?{params}", timeout=8)
            if status != 200:
                continue
            items = json.loads(body.decode("utf-8"))
            for item in items:
                try:
                    p_lat = float(item["lat"])
                    p_lon = float(item["lon"])
                except (KeyError, TypeError, ValueError):
                    continue
                addr = item.get("address") or {}
                display = item.get("display_name", "")
                name = item.get("name") or (display.split(",")[0].strip() if display else q_term.title())
                elements.append(
                    {
                        "type": item.get("osm_type", "node"),
                        "id": item.get("osm_id", len(elements) + 1),
                        "lat": p_lat,
                        "lon": p_lon,
                        "tags": {
                            "name": name,
                            tag_key: tag_val,
                            "addr:street": addr.get("road", ""),
                            "addr:housenumber": addr.get("house_number", ""),
                            "addr:suburb": addr.get("suburb") or addr.get("city_district", ""),
                        },
                    }
                )

        return {
            "elements": elements,
            "source": "nominatim-fallback",
            "fallbackReason": reason,
        }

    def handle_openweather(self, query: dict[str, list[str]]) -> None:
        endpoint = (query.get("endpoint") or ["weather"])[0]
        if endpoint not in ALLOWED_OWM_ENDPOINTS:
            self.send_error_json(400, "openweather", f"Unsupported OpenWeather endpoint '{endpoint}'.")
            return

        client_key = (self.headers.get("X-OpenWeather-Key") or "").strip()
        api_key = client_key if not is_placeholder_key(client_key) else self.get_server_owm_key()
        if not api_key:
            self.send_error_json(
                401,
                "openweather",
                "OpenWeather API key is not configured. Add OPENWEATHER_API_KEY in .env or enter it in Settings.",
            )
            return

        try:
            lat = validate_float((query.get("lat") or [None])[0], "lat", -90.0, 90.0)
            lon = validate_float((query.get("lon") or [None])[0], "lon", -180.0, 180.0)
            units = (query.get("units") or ["metric"])[0]
            if units not in {"metric", "imperial"}:
                units = "metric"

            params: dict[str, str] = {
                "lat": f"{lat:.6f}",
                "lon": f"{lon:.6f}",
                "appid": api_key,
            }
            if endpoint in {"weather", "forecast"}:
                params["units"] = units

            target_url = f"{OPENWEATHER_BASE}/{endpoint}?{urllib.parse.urlencode(params)}"
            status, body, content_type = fetch_upstream(target_url)
            if status >= 400:
                detail = body.decode("utf-8", errors="ignore")[:300]
                friendly = (
                    "Invalid or inactive OpenWeather API key (new keys can take up to 2 hours to activate)."
                    if status == 401
                    else f"OpenWeather API returned HTTP {status}."
                )
                self.send_error_json(status, "openweather", friendly, detail)
                return

            self.send_raw_response(status, body, content_type)
        except ValueError as err:
            self.send_error_json(400, "openweather", str(err))
        except (urllib.error.URLError, TimeoutError) as err:
            self.send_error_json(504, "openweather", "Failed to reach OpenWeather API.", str(err))

    def serve_static(self, req_path: str) -> None:
        clean_path = req_path.lstrip("/") or "index.html"
        target = (SRC_DIR / clean_path).resolve()

        # Prevent path traversal outside SRC_DIR
        try:
            target.relative_to(SRC_DIR.resolve())
        except ValueError:
            self.send_error_json(403, "server", "Access denied.")
            return

        if target.is_dir():
            target = target / "index.html"

        if not target.is_file():
            self.send_error_json(404, "server", f"File '{clean_path}' not found.")
            return

        mime_type, _ = mimetypes.guess_type(str(target))
        if target.suffix == ".js":
            mime_type = "application/javascript; charset=utf-8"
        elif target.suffix == ".css":
            mime_type = "text/css; charset=utf-8"
        elif target.suffix == ".html":
            mime_type = "text/html; charset=utf-8"
        elif not mime_type:
            mime_type = "application/octet-stream"

        data = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mime_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def main() -> None:
    env_values = load_env_file(ENV_PATH)
    default_host = env_values.get("HOST") or os.environ.get("HOST", "127.0.0.1")
    default_port = int(env_values.get("PORT") or os.environ.get("PORT", "8000"))

    parser = argparse.ArgumentParser(description="Run GeoWeather & Smart Local Explorer server.")
    parser.add_argument("--host", default=default_host, help=f"Bind host (default: {default_host})")
    parser.add_argument("--port", type=int, default=default_port, help=f"Bind port (default: {default_port})")
    args = parser.parse_args()

    mimetypes.init()
    server = ThreadingHTTPServer((args.host, args.port), GeoWeatherHandler)
    has_key = bool(env_values.get("OPENWEATHER_API_KEY") and not is_placeholder_key(env_values["OPENWEATHER_API_KEY"]))

    print("=" * 64)
    print("  GeoWeather & Smart Local Explorer — Local Server Started")
    print(f"  URL             : http://{args.host}:{args.port}")
    print(f"  Static Root     : {SRC_DIR}")
    print(f"  .env API Key    : {'Configured' if has_key else 'Not set (UI key / Preview mode ready)'}")
    print("  Press Ctrl+C to stop.")
    print("=" * 64)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server cleanly...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()

