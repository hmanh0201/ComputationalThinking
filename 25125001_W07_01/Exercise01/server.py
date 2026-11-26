#!/usr/bin/env python3
"""
Local HTTP server and REST JSON API for LinguaTrip Studio.

Uses Python 3 standard library modules only (zero external dependencies) to serve
static frontend assets from ./src and expose translation endpoints backed by
GoogleTranslateService.
"""

from __future__ import annotations

import argparse
import http.server
import json
import mimetypes
import os
import socketserver
import sys
import time
import urllib.parse
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent
SRC_DIR = BASE_DIR / "src"
MAX_JSON_BODY_BYTES = 131_072  # 128 KB

if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from translator_service import (  # noqa: E402
    SERVICE_HOSTS,
    SUPPORTED_LANGUAGES,
    GoogleTranslateService,
    TranslationError,
)


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(
        self,
        server_address: tuple[str, int],
        handler_cls: type[http.server.BaseHTTPRequestHandler],
        service: GoogleTranslateService,
        *,
        quiet: bool = False,
    ) -> None:
        self.translator_service = service
        self.quiet = quiet
        super().__init__(server_address, handler_cls)


class LinguaTripHandler(http.server.BaseHTTPRequestHandler):
    """HTTP request handler serving static UI files and translation API routes."""

    server_version = "LinguaTripStudio/1.0"

    def log_message(self, format: str, *args: Any) -> None:
        if getattr(self.server, "quiet", False):
            return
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

    def send_error_json(self, status: int, message: str, detail: str = "") -> None:
        err: dict[str, Any] = {"code": status, "message": message}
        if detail:
            err["detail"] = detail
        self.send_json(status, {"error": err})

    def read_json_body(self) -> dict[str, Any]:
        try:
            content_len = int(self.headers.get("Content-Length", "0"))
        except ValueError as exc:
            raise TranslationError(400, "Invalid Content-Length header.") from exc

        if content_len <= 0:
            raise TranslationError(400, "Request body cannot be empty.")
        if content_len > MAX_JSON_BODY_BYTES:
            raise TranslationError(413, f"Request body exceeds {MAX_JSON_BODY_BYTES} bytes limit.")

        raw = self.rfile.read(content_len)
        try:
            parsed = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise TranslationError(400, "Request body must be valid UTF-8 JSON.") from exc

        if not isinstance(parsed, dict):
            raise TranslationError(400, "JSON request body must be an object.")
        return parsed

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/health":
            self.send_json(
                200,
                {
                    "status": "ok",
                    "service": "LinguaTrip Studio",
                    "mirrors": list(SERVICE_HOSTS),
                    "languageCount": len(SUPPORTED_LANGUAGES),
                },
            )
            return

        if path == "/api/languages":
            langs = [{"code": code, "name": name} for code, name in SUPPORTED_LANGUAGES.items()]
            self.send_json(200, {"languages": langs})
            return

        self.serve_static(path)

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        service: GoogleTranslateService = self.server.translator_service  # type: ignore[attr-defined]

        try:
            body = self.read_json_body()

            if path == "/api/detect":
                result = service.detect(body.get("text"))
                self.send_json(200, result)
                return

            if path == "/api/translate":
                result = service.translate(
                    body.get("text"),
                    src=str(body.get("src", "auto")),
                    dest=str(body.get("dest", "en")),
                )
                self.send_json(200, result)
                return

            if path == "/api/translate-multi":
                targets = body.get("targets")
                result = service.translate_multi(
                    body.get("text"),
                    targets=targets,  # type: ignore[arg-type]
                    src=str(body.get("src", "auto")),
                )
                self.send_json(200, result)
                return

            if path == "/api/bulk-translate":
                texts = body.get("texts")
                skip_same = bool(body.get("skipSameLanguage", True))
                result = service.translate_bulk(
                    texts,  # type: ignore[arg-type]
                    dest=str(body.get("dest", "en")),
                    src=str(body.get("src", "auto")),
                    skip_same_language=skip_same,
                )
                self.send_json(200, result)
                return

            if path == "/api/translate-structured":
                fields = body.get("fields")
                result = service.translate_structured(
                    fields,  # type: ignore[arg-type]
                    dest=str(body.get("dest", "en")),
                    src=str(body.get("src", "auto")),
                )
                self.send_json(200, result)
                return

            self.send_error_json(404, f"API endpoint '{path}' not found.")
        except TranslationError as err:
            self.send_error_json(err.status_code, err.message, err.detail)
        except Exception as err:  # pragma: no cover - defensive server guard
            self.send_error_json(500, "Unexpected internal server error.", str(err))

    def serve_static(self, req_path: str) -> None:
        clean_path = urllib.parse.unquote(req_path).lstrip("/") or "index.html"
        src_root = SRC_DIR.resolve()
        target = (SRC_DIR / clean_path).resolve()

        try:
            target.relative_to(src_root)
        except ValueError:
            self.send_error_json(403, "Access denied.")
            return

        if target.is_dir():
            target = target / "index.html"

        if not target.is_file():
            self.send_error_json(404, f"File '{clean_path}' not found.")
            return

        mime_type, _ = mimetypes.guess_type(str(target))
        if target.suffix == ".js":
            mime_type = "application/javascript; charset=utf-8"
        elif target.suffix == ".css":
            mime_type = "text/css; charset=utf-8"
        elif target.suffix == ".html":
            mime_type = "text/html; charset=utf-8"
        elif target.suffix == ".json":
            mime_type = "application/json; charset=utf-8"
        elif not mime_type:
            mime_type = "application/octet-stream"

        data = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mime_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def create_server(
    host: str = "127.0.0.1",
    port: int = 8000,
    service: GoogleTranslateService | None = None,
    *,
    quiet: bool = False,
) -> ThreadingHTTPServer:
    """Instantiate a configured ThreadingHTTPServer (supports port=0 for tests)."""
    mimetypes.init()
    svc = service or GoogleTranslateService()
    return ThreadingHTTPServer((host, port), LinguaTripHandler, svc, quiet=quiet)


def main() -> None:
    default_host = os.environ.get("HOST", "127.0.0.1")
    default_port = int(os.environ.get("PORT", "8000"))

    parser = argparse.ArgumentParser(description="Run LinguaTrip Studio local server.")
    parser.add_argument("--host", default=default_host, help=f"Bind host (default: {default_host})")
    parser.add_argument("--port", type=int, default=default_port, help=f"Bind port (default: {default_port})")
    args = parser.parse_args()

    server = create_server(args.host, args.port)
    print("=" * 64)
    print("  LinguaTrip Studio — Local Server Started")
    print(f"  Local URL   : http://{args.host}:{args.port}")
    print(f"  Static Root : {SRC_DIR}")
    print(f"  Languages   : {len(SUPPORTED_LANGUAGES)} supported (Google Translate API)")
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
