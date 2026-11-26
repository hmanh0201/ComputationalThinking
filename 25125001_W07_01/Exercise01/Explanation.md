# Technical Explanation Report — LinguaTrip Studio

- **Course:** CS252 – Computational Thinking (`25A01`) · Faculty of Information Technology (FIT – HCMUS)
- **Student:** Hoàng Minh Anh (`25125001`)
- **Assignment:** Lab 07 — Exercise 01 (Google Translate API)
- **Application Name:** **LinguaTrip Studio — Multilingual Travel & Communication Workbench**

---

## 1. Overview & Purpose

**LinguaTrip Studio** is a practical, standalone web application designed for international travelers, hospitality staff, and tourism operators. Building directly on the three travel workflows introduced in the Lab 07 tutorial (`2025 CT - API Translate.docx.pdf`), it turns raw machine translation into four interactive productivity workspaces powered by the **Google Translate API**:

1. **Live Translator & Dictionary:** Instant translation across 37 language options (36 languages plus `auto`-detection) with detection confidence scores, target/source romanization, part-of-speech dictionary breakdowns, alternative phrasings, Web Speech audio playback, and persistent browser history & pinned phrasebook (`localStorage`).
2. **Travel Phrasebook Matrix (1-to-Many):** Curated real-world travel scenarios (*Airport & Transit*, *Hotel Check-in*, *Dining & Allergies*, *Emergency & Health*, *Directions & Tickets*) or any custom phrase translated simultaneously into up to 10 target languages.
3. **Bulk Review & Inquiry Analyzer:** Batch language detection and translation for multi-line hotel reviews or customer inquiries. Automatically skips entries already written in the target language (`needsTranslation: false`), reports language distribution metrics, and exports results to **CSV** or **JSON**.
4. **Destination Guide Localizer:** Structured side-by-side localization of travel destination profiles (`name`, `description`, `attractions`, `food_specialties`, `best_time_to_visit`, `travel_tips`) while preserving schema keys for export.

---

## 2. System Architecture & Design Decisions

```text
+------------------------------------------------------------------------+
| Browser Frontend (Exercise01/src/)                                     |
|  - index.html      : 4-tab semantic workbench UI                       |
|  - css/styles.css  : Responsive Light/Dark theme & accessible layout   |
|  - js/presets.js   : Travel samples, scenarios, destination presets    |
|  - js/utils.js     : XSS escaping, CSV/JSON export, Web Speech TTS     |
|  - js/api.js       : Fetch wrapper with AbortController timeouts       |
|  - js/app.js       : Tab routing, state, history/pins, event bindings  |
+-----------------------------------+------------------------------------+
                                    | HTTP (http://127.0.0.1:8000)
                                    v
+------------------------------------------------------------------------+
| Local Python Server (Exercise01/server.py)                             |
|  - ThreadingHTTPServer serving ./src with path-traversal protection    |
|  - GET  /api/health               GET  /api/languages                  |
|  - POST /api/detect               POST /api/translate                  |
|  - POST /api/translate-multi      POST /api/bulk-translate             |
|  - POST /api/translate-structured                                      |
+-----------------------------------+------------------------------------+
                                    | Python call
                                    v
+------------------------------------------------------------------------+
| Translation Client (Exercise01/translator_service.py)                  |
|  - Input validation (length <= 5000, batch <= 30, targets <= 10)       |
|  - Thread-safe TTLCache (LRU 256 entries, 600s TTL)                    |
|  - Sequential mirror failover across 4 Google Translate hosts          |
|  - Defensive parser for translate_a/single JSON arrays                 |
+-----------------------------------+------------------------------------+
                                    | HTTPS GET
                                    v
+------------------------------------------------------------------------+
| Google Translate Ajax Endpoints (translate_a/single)                   |
|  1. translate.googleapis.com      2. translate.google.com              |
|  3. translate.google.co.jp        4. translate.google.co.kr            |
+------------------------------------------------------------------------+
```

### Why Direct Google Translate Ajax Proxy Instead of `googletrans==3.1.0a0`?
1. **Python 3.13 Compatibility:** The tutorial package `googletrans==3.1.0a0` depends on `httpx==0.13.3` and Python's legacy standard library `cgi` module, which was removed in Python 3.13 (this machine runs **Python 3.13.2**).
2. **Zero External Dependencies:** Implementing `GoogleTranslateService` directly over `urllib.request` hits the same underlying `translate_a/single` Ajax API used by `translate.google.com` without requiring any `pip install` or virtual environment (`venv/`).
3. **CORS Avoidance & Resilience:** Browsers cannot call `translate.googleapis.com` directly across origins without CORS restrictions. Routing through `server.py` solves CORS cleanly, enforces input validation, caches repeat queries in `TTLCache`, and implements multi-host failover across `SERVICE_HOSTS` (`translate.googleapis.com`, `translate.google.com`, `translate.google.co.jp`, `translate.google.co.kr`).

---

## 3. Core Features & Tutorial Alignment

| Workspace | Tutorial Basis (`2025 CT - API Translate`) | Key Interactive Capabilities |
| :--- | :--- | :--- |
| **Live Translator & Dictionary** | Basic `translate()`, `detect()`, `LANGUAGES`, pronunciation & dictionary metadata | Auto-detect + confidence badge, 37 language choices, `⇄` swap, `Ctrl+Enter` shortcut, target/source phonetics, dictionary parts of speech, alternatives, TTS Listen, Copy, Pin & History |
| **Phrasebook Matrix** | Multi-target travel phrase translation | 5 travel categories, 15 clickable phrases + custom input, up to 10 simultaneous target languages, per-card romanization, Copy & Listen buttons |
| **Bulk Review & Inquiry Analyzer** | Example 1 (Hotel Reviews) & Example 2 (Travel Inquiry Language Processor) | 1-click dataset loaders, batch detection, `skipSameLanguage` optimization (`needsTranslation: false`), language count summary pills, CSV & JSON export |
| **Destination Guide Localizer** | Example 3 (Travel Destination Information Translator) | 4 city presets (*Hanoi*, *Ho Chi Minh City*, *Kyoto*, *Paris*), editable structured fields, side-by-side localized travel card, JSON export |

---

## 4. API Integration Details

### 4.1. Upstream Request Specification
- **Method & URL:** `GET https://{host}/translate_a/single`
- **Query Parameters:**
  - `client=gtx` — selects the lightweight Google Translate extension JSON response format
  - `sl={src}` — source ISO-639-1 code or `auto` for automatic language detection
  - `tl={dest}` — target ISO-639-1 language code
  - `hl=en` — interface language for dictionary part-of-speech labels
  - `dt=t` (translated segments), `dt=bd` (bilingual dictionary), `dt=rm` (romanization/transliteration), `dt=at` (alternative translations)
  - `ie=UTF-8`, `oe=UTF-8`, `q={text}`

### 4.2. JSON Payload Parsing (`parse_google_payload`)
Google Translate returns nested positional JSON arrays rather than named keys. `parse_google_payload` extracts fields defensively:
- `data[0]`: List of sentence chunks `[translated_chunk, origin_chunk, ...]` plus an optional trailing phonetic tuple `[None, None, target_pronunciation, source_pronunciation]`. All non-null `seg[0]` strings are joined into `translated`.
- `data[1]`: Bilingual dictionary grouped by part of speech (`[pos, [term1, term2, ...], ...]`). Parsed into `[{"partOfSpeech": pos, "terms": [...]}]`.
- `data[2]`: Detected source language code (e.g., `"vi"`, `"ja"`, `"es"`).
- `data[5]`: Alternative phrase candidates extracted as up to 5 distinct alternatives.
- `data[6]`: Language detection confidence float in `[0.0, 1.0]`.

### 4.3. Local REST Endpoints (`server.py`)
| Route | Request Payload | Behavior & Response Fields |
| :--- | :--- | :--- |
| `GET /api/health` | — | Returns `{"status": "ok", "service": "LinguaTrip Studio", "mirrors": [...], "languageCount": 37}` |
| `GET /api/languages` | — | Returns list of `{"code", "name"}` pairs from `SUPPORTED_LANGUAGES` |
| `POST /api/detect` | `{"text": "..."}` | Returns `{"lang", "langName", "confidence", "serviceHost", "cached"}` |
| `POST /api/translate` | `{"text", "src", "dest"}` | Returns full translation, phonetics, dictionary, alternatives, and `needsTranslation` |
| `POST /api/translate-multi` | `{"text", "src", "targets": [...]}` | Translates 1 text into up to 10 languages, isolating per-target errors |
| `POST /api/bulk-translate` | `{"texts": [...], "dest", "src", "skipSameLanguage"}` | Batch analysis with `translatedCount`, `skippedCount`, `languageSummary`, and `items` |
| `POST /api/translate-structured` | `{"fields": {...}, "dest", "src"}` | Translates all non-empty string values while preserving schema keys |

---

## 5. Error Handling, Caching & Security

- **Input Validation:** Rejects non-string or empty input (`400`), enforces `MAX_TEXT_LENGTH = 5000`, `MAX_BULK_ITEMS = 30`, `MAX_MULTI_TARGETS = 10`, rejects `dest="auto"`, checks all language codes against `SUPPORTED_LANGUAGES`, and caps request bodies at `128 KB` (`413`).
- **Mirror Redundancy & Error Mapping:** `request_raw` retries across all 4 `SERVICE_HOSTS` with an `8s` timeout per host, surfacing `HTTP 502` structured JSON errors (`{"error": {"code", "message", "detail"}}`) if upstream mirrors are unreachable or rate-limited (`429`).
- **TTL LRU Cache:** `TTLCache` stores up to 256 normalized responses for 600 seconds (`cached: true` on hits) to minimize redundant upstream calls.
- **Browser Concurrency & XSS Safety:** `api.js` enforces `AbortController` timeouts (`12s`–`30s`) and cancels superseded live requests; `utils.js` escapes all dynamic API strings via `escapeHtml` before inserting into DOM elements.
- **Path Traversal Guard:** `serve_static` resolves requested paths and verifies `target.relative_to(src_root)`, returning `HTTP 403` for escape attempts.

---

## 6. Verification & Observed Results

All checks were executed after code completion:
- **Frontend Unit Tests (`test_utils.mjs`):** Passed (`W07_UTILS_TESTS_PASSED`), verifying `escapeHtml`, `formatConfidence`, `buildLanguageSummary`, and RFC-4180 CSV escaping in `toCsv`.
- **Pytest Unit & Live Integration Suite (`tests/test_translator.py`):** **10/10 tests passed in 5.40s**, covering payload parsing, LRU/TTL eviction, validation errors, mock mirror failover, bulk same-language skipping, structured key preservation, HTTP `400`/`403` guards, and live Google Translate API calls (`/api/detect`, `/api/translate`, `/api/translate-multi`, `/api/bulk-translate`, `/api/translate-structured`).
- **Headless Chrome End-to-End Verification:** Served the app on `http://127.0.0.1:18070`, confirmed HTTP `200` on all HTML/CSS/JS assets, and verified via `--dump-dom` that `#api-health-text` rendered `Online · 37 Languages`, `#detected-badge` rendered `Detected: Vietnamese (vi)` (`Confidence: 100%`), and `#translated-output` rendered the live English translation.
