"""
Google Translate API service module for LinguaTrip Studio.

Uses Python 3 standard library modules only (zero external dependencies) to query
Google Translate's direct Ajax endpoint with mirror failover, defensive JSON
parsing, input validation, and a thread-safe TTL LRU cache.
"""

from __future__ import annotations

import json
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import OrderedDict
from typing import Any

SUPPORTED_LANGUAGES: dict[str, str] = {
    "auto": "Auto-Detect",
    "en": "English",
    "vi": "Vietnamese",
    "ja": "Japanese",
    "ko": "Korean",
    "zh-CN": "Chinese (Simplified)",
    "zh-TW": "Chinese (Traditional)",
    "fr": "French",
    "es": "Spanish",
    "de": "German",
    "th": "Thai",
    "it": "Italian",
    "pt": "Portuguese",
    "ru": "Russian",
    "ar": "Arabic",
    "id": "Indonesian",
    "ms": "Malay",
    "hi": "Hindi",
    "nl": "Dutch",
    "pl": "Polish",
    "tr": "Turkish",
    "sv": "Swedish",
    "da": "Danish",
    "fi": "Finnish",
    "no": "Norwegian",
    "cs": "Czech",
    "el": "Greek",
    "he": "Hebrew",
    "uk": "Ukrainian",
    "ro": "Romanian",
    "hu": "Hungarian",
    "tl": "Filipino (Tagalog)",
    "km": "Khmer",
    "lo": "Lao",
    "my": "Burmese",
    "bn": "Bengali",
    "ta": "Tamil",
}

SERVICE_HOSTS: tuple[str, ...] = (
    "translate.googleapis.com",
    "translate.google.com",
    "translate.google.co.jp",
    "translate.google.co.kr",
)

MAX_TEXT_LENGTH = 5000
MAX_BULK_ITEMS = 30
MAX_MULTI_TARGETS = 10
REQUEST_TIMEOUT_SEC = 8


class TranslationError(Exception):
    """Structured error carrying an HTTP status code and optional upstream detail."""

    def __init__(self, status_code: int, message: str, detail: str = "") -> None:
        super().__init__(message)
        self.status_code = status_code
        self.message = message
        self.detail = detail


class TTLCache:
    """Thread-safe bounded LRU cache with per-entry time-to-live expiration."""

    def __init__(self, max_size: int = 256, ttl_seconds: float = 600.0) -> None:
        self._max_size = max_size
        self._ttl_seconds = ttl_seconds
        self._store: OrderedDict[tuple[Any, ...], tuple[float, Any]] = OrderedDict()
        self._lock = threading.Lock()

    def get(self, key: tuple[Any, ...]) -> Any | None:
        now = time.monotonic()
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                return None
            expires_at, value = entry
            if now >= expires_at:
                del self._store[key]
                return None
            self._store.move_to_end(key)
            return value

    def set(self, key: tuple[Any, ...], value: Any) -> None:
        now = time.monotonic()
        with self._lock:
            self._store[key] = (now + self._ttl_seconds, value)
            self._store.move_to_end(key)
            while len(self._store) > self._max_size:
                self._store.popitem(last=False)

    def clear(self) -> None:
        with self._lock:
            self._store.clear()


def get_language_name(code: str) -> str:
    """Return human-readable language name for a supported code or fallback to code."""
    return SUPPORTED_LANGUAGES.get(code, code)


def normalize_lang_code(code: str | None, *, allow_auto: bool = False, default: str = "en") -> str:
    """Validate and normalize a language code against SUPPORTED_LANGUAGES."""
    raw = (code or default).strip()
    if not raw:
        raw = default
    if raw == "auto" and not allow_auto:
        raise TranslationError(400, "Target language cannot be 'auto'.")
    if raw not in SUPPORTED_LANGUAGES:
        raise TranslationError(400, f"Unsupported language code '{raw}'.")
    return raw


def validate_text(text: Any) -> str:
    """Ensure input text is a non-empty string within MAX_TEXT_LENGTH."""
    if not isinstance(text, str):
        raise TranslationError(400, "Input 'text' must be a string.")
    cleaned = text.strip()
    if not cleaned:
        raise TranslationError(400, "Input text cannot be empty.")
    if len(cleaned) > MAX_TEXT_LENGTH:
        raise TranslationError(
            400,
            f"Input text exceeds maximum length of {MAX_TEXT_LENGTH} characters (got {len(cleaned)}).",
        )
    return cleaned


def parse_google_payload(
    data: Any,
    origin_text: str,
    requested_src: str,
    dest: str,
) -> dict[str, Any]:
    """Parse Google Translate translate_a/single JSON payload defensively."""
    if not isinstance(data, list) or not data:
        raise TranslationError(502, "Unexpected response structure from Google Translate API.")

    translated_chunks: list[str] = []
    target_pronunciation: str | None = None
    source_pronunciation: str | None = None

    segments = data[0] if isinstance(data[0], list) else []
    for seg in segments:
        if not isinstance(seg, list):
            continue
        if len(seg) > 0 and isinstance(seg[0], str):
            translated_chunks.append(seg[0])
        elif len(seg) > 0 and seg[0] is None:
            if len(seg) > 2 and isinstance(seg[2], str) and seg[2].strip():
                target_pronunciation = seg[2].strip()
            if len(seg) > 3 and isinstance(seg[3], str) and seg[3].strip():
                source_pronunciation = seg[3].strip()

    translated_text = "".join(translated_chunks)

    detected_src = requested_src
    if len(data) > 2 and isinstance(data[2], str) and data[2].strip():
        detected_src = data[2].strip()
    elif detected_src == "auto":
        detected_src = "en"

    confidence: float | None = None
    if len(data) > 6 and isinstance(data[6], (int, float)):
        clamped = max(0.0, min(1.0, float(data[6])))
        confidence = round(clamped, 4)

    dictionary: list[dict[str, Any]] = []
    if len(data) > 1 and isinstance(data[1], list):
        for entry in data[1]:
            if not isinstance(entry, list) or len(entry) < 2:
                continue
            pos = entry[0] if isinstance(entry[0], str) else "other"
            raw_terms = entry[1] if isinstance(entry[1], list) else []
            terms = [str(t) for t in raw_terms[:6] if t]
            if terms:
                dictionary.append({"partOfSpeech": pos, "terms": terms})

    alternatives: list[str] = []
    seen_alts: set[str] = {translated_text.strip().lower()} if translated_text else set()
    if len(data) > 5 and isinstance(data[5], list):
        for phrase_group in data[5]:
            if not isinstance(phrase_group, list) or len(phrase_group) < 3:
                continue
            cand_list = phrase_group[2] if isinstance(phrase_group[2], list) else []
            for cand in cand_list:
                if isinstance(cand, list) and cand and isinstance(cand[0], str):
                    alt_text = cand[0].strip()
                    if alt_text and alt_text.lower() not in seen_alts:
                        seen_alts.add(alt_text.lower())
                        alternatives.append(alt_text)
                        if len(alternatives) >= 5:
                            break
            if len(alternatives) >= 5:
                break

    return {
        "origin": origin_text,
        "translated": translated_text,
        "src": detected_src,
        "srcName": get_language_name(detected_src),
        "dest": dest,
        "destName": get_language_name(dest),
        "confidence": confidence,
        "pronunciation": target_pronunciation,
        "sourcePronunciation": source_pronunciation,
        "dictionary": dictionary,
        "alternatives": alternatives,
        "needsTranslation": detected_src != dest,
    }


class GoogleTranslateService:
    """High-level Google Translate API client with mirror redundancy and caching."""

    def __init__(
        self,
        *,
        hosts: tuple[str, ...] = SERVICE_HOSTS,
        timeout: int = REQUEST_TIMEOUT_SEC,
        cache_ttl: float = 600.0,
    ) -> None:
        self._hosts = hosts
        self._timeout = timeout
        self._cache = TTLCache(max_size=256, ttl_seconds=cache_ttl)

    def request_raw(self, text: str, src: str = "auto", dest: str = "en") -> tuple[Any, str]:
        """Query Google Translate endpoints sequentially until one host succeeds."""
        params = urllib.parse.urlencode(
            [
                ("client", "gtx"),
                ("sl", src),
                ("tl", dest),
                ("hl", "en"),
                ("dt", "t"),
                ("dt", "bd"),
                ("dt", "rm"),
                ("dt", "at"),
                ("ie", "UTF-8"),
                ("oe", "UTF-8"),
                ("q", text),
            ]
        )

        last_error = "No translation mirrors configured."
        for host in self._hosts:
            url = f"https://{host}/translate_a/single?{params}"
            req = urllib.request.Request(
                url,
                headers={
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
                    "Accept": "application/json,text/plain,*/*",
                },
            )
            try:
                with urllib.request.urlopen(req, timeout=self._timeout) as resp:
                    raw_bytes = resp.read()
                    payload = json.loads(raw_bytes.decode("utf-8"))
                    return payload, host
            except urllib.error.HTTPError as err:
                if err.code == 429:
                    last_error = f"{host} returned HTTP 429 (rate limited)"
                else:
                    last_error = f"{host} returned HTTP {err.code}"
            except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, UnicodeDecodeError) as err:
                last_error = f"{host}: {err}"

        raise TranslationError(
            502,
            "Unable to reach Google Translate API mirrors right now. Please try again shortly.",
            last_error,
        )

    def translate(self, text: Any, src: str = "auto", dest: str = "en") -> dict[str, Any]:
        """Translate text from src (or auto-detect) to dest, returning rich metadata."""
        cleaned = validate_text(text)
        norm_src = normalize_lang_code(src, allow_auto=True, default="auto")
        norm_dest = normalize_lang_code(dest, allow_auto=False, default="en")

        cache_key = ("translate", norm_src, norm_dest, cleaned)
        cached_val = self._cache.get(cache_key)
        if cached_val is not None:
            result = dict(cached_val)
            result["cached"] = True
            return result

        raw_payload, host = self.request_raw(cleaned, src=norm_src, dest=norm_dest)
        parsed = parse_google_payload(raw_payload, cleaned, norm_src, norm_dest)
        parsed["serviceHost"] = host
        parsed["cached"] = False

        self._cache.set(cache_key, parsed)
        return dict(parsed)

    def detect(self, text: Any) -> dict[str, Any]:
        """Detect the language of input text and return code, name, and confidence."""
        cleaned = validate_text(text)
        cache_key = ("detect", cleaned)
        cached_val = self._cache.get(cache_key)
        if cached_val is not None:
            result = dict(cached_val)
            result["cached"] = True
            return result

        raw_payload, host = self.request_raw(cleaned, src="auto", dest="en")
        parsed = parse_google_payload(raw_payload, cleaned, "auto", "en")
        detected = {
            "lang": parsed["src"],
            "langName": parsed["srcName"],
            "confidence": parsed["confidence"],
            "serviceHost": host,
            "cached": False,
        }
        self._cache.set(cache_key, detected)
        return dict(detected)

    def translate_multi(
        self,
        text: Any,
        targets: list[str],
        src: str = "auto",
    ) -> dict[str, Any]:
        """Translate a single phrase into multiple target languages concurrently/sequentially."""
        cleaned = validate_text(text)
        norm_src = normalize_lang_code(src, allow_auto=True, default="auto")

        if not isinstance(targets, list) or not targets:
            raise TranslationError(400, "Parameter 'targets' must be a non-empty list of language codes.")
        if len(targets) > MAX_MULTI_TARGETS:
            raise TranslationError(400, f"At most {MAX_MULTI_TARGETS} target languages are supported per request.")

        unique_targets: list[str] = []
        for t in targets:
            code = normalize_lang_code(str(t), allow_auto=False)
            if code not in unique_targets:
                unique_targets.append(code)

        detected_lang: str | None = None
        detected_name: str | None = None
        confidence: float | None = None
        results: list[dict[str, Any]] = []

        for target_code in unique_targets:
            try:
                res = self.translate(cleaned, src=norm_src, dest=target_code)
                if detected_lang is None:
                    detected_lang = res["src"]
                    detected_name = res["srcName"]
                    confidence = res["confidence"]
                results.append(
                    {
                        "dest": res["dest"],
                        "destName": res["destName"],
                        "translated": res["translated"],
                        "pronunciation": res["pronunciation"],
                        "cached": res["cached"],
                        "error": None,
                    }
                )
            except TranslationError as err:
                results.append(
                    {
                        "dest": target_code,
                        "destName": get_language_name(target_code),
                        "translated": None,
                        "pronunciation": None,
                        "cached": False,
                        "error": err.message,
                    }
                )

        return {
            "origin": cleaned,
            "src": detected_lang or norm_src,
            "srcName": detected_name or get_language_name(norm_src),
            "confidence": confidence,
            "translations": results,
        }

    def translate_bulk(
        self,
        texts: list[str],
        dest: str = "en",
        src: str = "auto",
        *,
        skip_same_language: bool = True,
    ) -> dict[str, Any]:
        """
        Detect and translate a batch of texts (mirroring Tutorial Examples 1 & 2).

        Skips translating items already detected in the target language when
        skip_same_language is True.
        """
        if not isinstance(texts, list):
            raise TranslationError(400, "Parameter 'texts' must be a list of strings.")

        cleaned_items = [str(item).strip() for item in texts if isinstance(item, str) and item.strip()]
        if not cleaned_items:
            raise TranslationError(400, "Provide at least one non-empty line to analyze.")
        if len(cleaned_items) > MAX_BULK_ITEMS:
            raise TranslationError(400, f"Bulk translation supports up to {MAX_BULK_ITEMS} items per batch.")

        norm_src = normalize_lang_code(src, allow_auto=True, default="auto")
        norm_dest = normalize_lang_code(dest, allow_auto=False, default="en")

        items_out: list[dict[str, Any]] = []
        lang_counts: dict[str, int] = {}
        translated_count = 0
        skipped_count = 0
        error_count = 0

        for idx, line in enumerate(cleaned_items, start=1):
            try:
                if skip_same_language and norm_src == "auto":
                    det = self.detect(line)
                    src_code = det["lang"]
                    lang_counts[src_code] = lang_counts.get(src_code, 0) + 1
                    if src_code == norm_dest:
                        skipped_count += 1
                        items_out.append(
                            {
                                "index": idx,
                                "origin": line,
                                "translated": line,
                                "src": src_code,
                                "srcName": det["langName"],
                                "dest": norm_dest,
                                "confidence": det["confidence"],
                                "needsTranslation": False,
                                "status": "skipped",
                                "error": None,
                            }
                        )
                        continue

                res = self.translate(line, src=norm_src, dest=norm_dest)
                src_code = res["src"]
                if not (skip_same_language and norm_src == "auto"):
                    lang_counts[src_code] = lang_counts.get(src_code, 0) + 1

                if skip_same_language and src_code == norm_dest:
                    skipped_count += 1
                    status = "skipped"
                    needs_tx = False
                    out_text = line
                else:
                    translated_count += 1
                    status = "translated"
                    needs_tx = True
                    out_text = res["translated"]

                items_out.append(
                    {
                        "index": idx,
                        "origin": line,
                        "translated": out_text,
                        "src": src_code,
                        "srcName": res["srcName"],
                        "dest": norm_dest,
                        "confidence": res["confidence"],
                        "needsTranslation": needs_tx,
                        "status": status,
                        "error": None,
                    }
                )
            except TranslationError as err:
                error_count += 1
                items_out.append(
                    {
                        "index": idx,
                        "origin": line,
                        "translated": None,
                        "src": "unknown",
                        "srcName": "Unknown",
                        "dest": norm_dest,
                        "confidence": None,
                        "needsTranslation": False,
                        "status": "error",
                        "error": err.message,
                    }
                )

        summary = [
            {"lang": code, "langName": get_language_name(code), "count": count}
            for code, count in sorted(lang_counts.items(), key=lambda pair: (-pair[1], pair[0]))
        ]

        return {
            "dest": norm_dest,
            "destName": get_language_name(norm_dest),
            "total": len(cleaned_items),
            "translatedCount": translated_count,
            "skippedCount": skipped_count,
            "errorCount": error_count,
            "languageSummary": summary,
            "items": items_out,
        }

    def translate_structured(
        self,
        fields: dict[str, Any],
        dest: str = "en",
        src: str = "auto",
    ) -> dict[str, Any]:
        """
        Translate all non-empty string fields in a structured destination dictionary
        (mirroring Tutorial Example 3).
        """
        if not isinstance(fields, dict) or not fields:
            raise TranslationError(400, "Parameter 'fields' must be a non-empty JSON object.")

        norm_src = normalize_lang_code(src, allow_auto=True, default="auto")
        norm_dest = normalize_lang_code(dest, allow_auto=False, default="en")

        original: dict[str, Any] = {}
        translated: dict[str, Any] = {}
        field_details: list[dict[str, Any]] = []

        for key, value in fields.items():
            key_str = str(key)
            original[key_str] = value
            if isinstance(value, str) and value.strip():
                try:
                    res = self.translate(value.strip(), src=norm_src, dest=norm_dest)
                    translated[key_str] = res["translated"]
                    field_details.append(
                        {
                            "field": key_str,
                            "src": res["src"],
                            "srcName": res["srcName"],
                            "cached": res["cached"],
                            "error": None,
                        }
                    )
                except TranslationError as err:
                    translated[key_str] = value
                    field_details.append(
                        {
                            "field": key_str,
                            "src": norm_src,
                            "srcName": get_language_name(norm_src),
                            "cached": False,
                            "error": err.message,
                        }
                    )
            else:
                translated[key_str] = value

        return {
            "dest": norm_dest,
            "destName": get_language_name(norm_dest),
            "original": original,
            "translated": translated,
            "details": field_details,
        }
