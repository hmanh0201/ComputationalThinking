"""
Unit and live integration test suite for LinguaTrip Studio.
"""

from __future__ import annotations

import json
import sys
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

import pytest

EXERCISE_DIR = Path(__file__).resolve().parents[1]
if str(EXERCISE_DIR) not in sys.path:
    sys.path.insert(0, str(EXERCISE_DIR))

import server as app_server  # noqa: E402
import translator_service as ts  # noqa: E402


class _FakeHttpResponse:
    def __init__(self, payload: object) -> None:
        self._raw = json.dumps(payload).encode("utf-8")

    def read(self) -> bytes:
        return self._raw

    def __enter__(self) -> _FakeHttpResponse:
        return self

    def __exit__(self, *args: object) -> None:
        return None


def test_parse_payload_word_dictionary_and_pronunciation() -> None:
    sample_payload = [
        [["khách sạn", "hotel", None, None, 10], [None, None, None, "hōˈtel"]],
        [["noun", ["khách sạn", "lữ quán"], [["khách sạn", ["hotel"]]], "hotel", 1]],
        "en",
        None,
        None,
        [["hotel", None, [["khách sạn", None, True], ["nhà nghỉ", None, True]]]],
        0.99,
    ]
    parsed = ts.parse_google_payload(sample_payload, "hotel", "auto", "vi")
    assert parsed["translated"] == "khách sạn"
    assert parsed["src"] == "en"
    assert parsed["srcName"] == "English"
    assert parsed["confidence"] == 0.99
    assert parsed["sourcePronunciation"] == "hōˈtel"
    assert parsed["dictionary"] == [{"partOfSpeech": "noun", "terms": ["khách sạn", "lữ quán"]}]
    assert parsed["alternatives"] == ["nhà nghỉ"]
    assert parsed["needsTranslation"] is True


def test_parse_payload_multiline_and_romanization() -> None:
    sample_payload = [
        [
            ["1 行目: ハノイへようこそ。\n", "Line one: Welcome to Hanoi.\n", None, None, 3],
            ["2 行目: フォーを楽しもう!", "Line two: Enjoy Pho!", None, None, 3],
            [None, None, "1-Gyō-me: Hanoi e yōkoso."],
        ],
        None,
        "en",
        None,
        None,
        None,
        1,
    ]
    parsed = ts.parse_google_payload(sample_payload, "Line one...\nLine two...", "auto", "ja")
    assert parsed["translated"] == "1 行目: ハノイへようこそ。\n2 行目: フォーを楽しもう!"
    assert parsed["pronunciation"] == "1-Gyō-me: Hanoi e yōkoso."
    assert parsed["dictionary"] == []
    assert parsed["alternatives"] == []


def test_ttl_cache_hit_and_expiry() -> None:
    cache = ts.TTLCache(max_size=2, ttl_seconds=0.15)
    cache.set(("k1",), {"val": 1})
    assert cache.get(("k1",)) == {"val": 1}

    cache.set(("k2",), {"val": 2})
    cache.set(("k3",), {"val": 3})
    assert cache.get(("k1",)) is None  # evicted LRU

    time.sleep(0.2)
    assert cache.get(("k2",)) is None  # expired TTL


def test_validation_empty_and_too_long_and_invalid_lang() -> None:
    svc = ts.GoogleTranslateService()
    with pytest.raises(ts.TranslationError) as empty_err:
        svc.translate("   ", src="auto", dest="vi")
    assert empty_err.value.status_code == 400

    with pytest.raises(ts.TranslationError) as long_err:
        svc.translate("a" * (ts.MAX_TEXT_LENGTH + 1), src="auto", dest="vi")
    assert long_err.value.status_code == 400

    with pytest.raises(ts.TranslationError) as dest_err:
        svc.translate("Hello", src="auto", dest="auto")
    assert dest_err.value.status_code == 400

    with pytest.raises(ts.TranslationError) as bad_code_err:
        svc.translate("Hello", src="auto", dest="xx-invalid")
    assert bad_code_err.value.status_code == 400


def test_mirror_failover_falls_back_to_second_host(monkeypatch: pytest.MonkeyPatch) -> None:
    called_hosts: list[str] = []

    def fake_urlopen(req: urllib.request.Request, timeout: int = 8) -> _FakeHttpResponse:
        host = urllib.parse.urlparse(req.full_url).netloc
        called_hosts.append(host)
        if host == "mirror1.local":
            raise urllib.error.URLError("simulated outage")
        return _FakeHttpResponse([[["Xin chào", "Hello"]], None, "en", None, None, None, 1.0])

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)
    svc = ts.GoogleTranslateService(hosts=("mirror1.local", "mirror2.local"))
    res = svc.translate("Hello", src="auto", dest="vi")

    assert called_hosts == ["mirror1.local", "mirror2.local"]
    assert res["serviceHost"] == "mirror2.local"
    assert res["translated"] == "Xin chào"

    # Second call should serve from cache without hitting urlopen again
    cached_res = svc.translate("Hello", src="auto", dest="vi")
    assert cached_res["cached"] is True
    assert len(called_hosts) == 2


def test_bulk_skips_same_language_and_counts_summary(monkeypatch: pytest.MonkeyPatch) -> None:
    svc = ts.GoogleTranslateService()

    def fake_detect(text: str) -> dict[str, object]:
        if text.startswith("I want"):
            return {"lang": "en", "langName": "English", "confidence": 1.0, "serviceHost": "mock", "cached": False}
        return {"lang": "vi", "langName": "Vietnamese", "confidence": 1.0, "serviceHost": "mock", "cached": False}

    def fake_translate(text: str, src: str = "auto", dest: str = "en") -> dict[str, object]:
        return {
            "origin": text,
            "translated": "I want to book a hotel in Hanoi",
            "src": "vi",
            "srcName": "Vietnamese",
            "dest": dest,
            "destName": "English",
            "confidence": 1.0,
            "pronunciation": None,
            "sourcePronunciation": None,
            "dictionary": [],
            "alternatives": [],
            "serviceHost": "mock",
            "cached": False,
            "needsTranslation": True,
        }

    monkeypatch.setattr(svc, "detect", fake_detect)
    monkeypatch.setattr(svc, "translate", fake_translate)

    report = svc.translate_bulk(
        ["Tôi muốn đặt phòng", "I want to book a hotel", "   "],
        dest="en",
        skip_same_language=True,
    )
    assert report["total"] == 2
    assert report["translatedCount"] == 1
    assert report["skippedCount"] == 1
    assert report["items"][0]["status"] == "translated"
    assert report["items"][1]["status"] == "skipped"
    assert report["items"][1]["needsTranslation"] is False
    assert {s["lang"]: s["count"] for s in report["languageSummary"]} == {"vi": 1, "en": 1}


def test_structured_translation_preserves_keys(monkeypatch: pytest.MonkeyPatch) -> None:
    svc = ts.GoogleTranslateService()
    monkeypatch.setattr(
        svc,
        "translate",
        lambda text, src="auto", dest="vi": {
            "origin": text,
            "translated": f"[{dest}] {text}",
            "src": "en",
            "srcName": "English",
            "dest": dest,
            "destName": "Vietnamese",
            "cached": False,
        },
    )

    out = svc.translate_structured(
        {"name": "Hanoi", "empty_note": "", "rating": 5},
        dest="vi",
    )
    assert out["original"]["name"] == "Hanoi"
    assert out["translated"]["name"] == "[vi] Hanoi"
    assert out["translated"]["empty_note"] == ""
    assert out["translated"]["rating"] == 5


@pytest.fixture()
def live_http_server() -> str:
    httpd = app_server.create_server("127.0.0.1", 0, quiet=True)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    yield f"http://127.0.0.1:{port}"
    httpd.shutdown()
    httpd.server_close()


def _http_json(url: str, payload: dict[str, object] | None = None) -> tuple[int, dict[str, object]]:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"Content-Type": "application/json"} if payload is not None else {}
    req = urllib.request.Request(url, data=data, headers=headers, method="POST" if payload is not None else "GET")
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        return err.code, json.loads(err.read().decode("utf-8"))


def test_server_health_and_languages_endpoints(live_http_server: str) -> None:
    st, health = _http_json(f"{live_http_server}/api/health")
    assert st == 200
    assert health["status"] == "ok"
    assert health["languageCount"] >= 30

    st, langs = _http_json(f"{live_http_server}/api/languages")
    assert st == 200
    codes = {item["code"] for item in langs["languages"]}  # type: ignore[index]
    assert {"auto", "en", "vi", "ja", "fr"}.issubset(codes)


def test_server_rejects_bad_json_and_path_traversal(live_http_server: str) -> None:
    req = urllib.request.Request(
        f"{live_http_server}/api/translate",
        data=b"{bad json",
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with pytest.raises(urllib.error.HTTPError) as bad_json:
        urllib.request.urlopen(req, timeout=5)
    assert bad_json.value.code == 400

    with pytest.raises(urllib.error.HTTPError) as traversal:
        urllib.request.urlopen(f"{live_http_server}/../server.py", timeout=5)
    assert traversal.value.code == 403


def test_live_google_translate_end_to_end(live_http_server: str) -> None:
    st, det = _http_json(f"{live_http_server}/api/detect", {"text": "¿Dónde está el hotel?"})
    assert st == 200
    assert det["lang"] == "es"

    st, tx = _http_json(
        f"{live_http_server}/api/translate",
        {"text": "Hello, how are you?", "src": "en", "dest": "vi"},
    )
    assert st == 200
    assert "Xin chào" in str(tx["translated"])

    st, multi = _http_json(
        f"{live_http_server}/api/translate-multi",
        {"text": "Thank you very much", "src": "en", "targets": ["vi", "ja", "fr"]},
    )
    assert st == 200
    assert len(multi["translations"]) == 3  # type: ignore[arg-type]

    st, bulk = _http_json(
        f"{live_http_server}/api/bulk-translate",
        {
            "texts": [
                "Khách sạn này rất tuyệt vời!",
                "I want to book a hotel in Hanoi",
                "空港からホテルまでの交通手段は？",
            ],
            "dest": "en",
            "skipSameLanguage": True,
        },
    )
    assert st == 200
    assert bulk["total"] == 3
    assert bulk["skippedCount"] == 1
    assert bulk["translatedCount"] == 2

    st, guide = _http_json(
        f"{live_http_server}/api/translate-structured",
        {
            "fields": {
                "name": "Hanoi",
                "description": "The capital city of Vietnam",
            },
            "dest": "vi",
        },
    )
    assert st == 200
    assert guide["translated"]["name"] == "Hà Nội"  # type: ignore[index]
    assert "Việt Nam" in str(guide["translated"]["description"])  # type: ignore[index]
