# AI Usage Declaration — Lab 07 (Exercise 01)

- **Course:** CS252 – Computational Thinking (`25A01`) · Faculty of Information Technology (FIT – HCMUS)
- **Student:** Hoàng Minh Anh (`25125001`)
- **Project:** **LinguaTrip Studio — Multilingual Travel & Communication Workbench** (`25125001_W07_01`)

---

## 1. AI Tools & Models Used

| Tool / Platform | Model / Engine | Role in Lab 07 |
| :--- | :--- | :--- |
| **Antigravity AI Coding Agent** | Google Gemini | Requirement analysis, architecture planning, backend/frontend scaffolding, test suite creation, and documentation formatting |

---

## 2. Scope & Purpose of AI Assistance

AI assistance was used transparently as an engineering productivity aid across the following phases:
1. **Survey & Architecture Design:** Analyzed the Lab 07 tutorial (`2025 CT - API Translate.docx.pdf`), identified Python 3.13 compatibility issues with the legacy `googletrans==3.1.0a0` dependency (`cgi` module removal), and designed a zero-dependency Python Standard Library client (`translator_service.py`) targeting Google Translate's direct `translate_a/single` endpoint.
2. **Code Scaffolding:** Generated the modular backend (`translator_service.py`, `server.py`) and the 4-workspace frontend (`index.html`, `styles.css`, `presets.js`, `utils.js`, `api.js`, `app.js`).
3. **Testing & Verification:** Authored unit and live integration tests in `tests/test_translator.py` using `pytest`, plus headless Chrome DOM verification scripts to confirm live translation rendering.
4. **Documentation & Formatting:** Drafted and formatted `Explanation.md`, `README.md`, `DEMO_GUIDE.md`, `SCREENSHOT_CHECKLIST.md`, and exported corresponding PDF deliverables.

---

## 3. Human–AI Workflow Summary

1. **Specification & Plan Review:** Reviewed the Lab 07 prompt PDFs and local runtime environment (`Python 3.13.2`, `pytest 9.2.0`, `Node 24.13.1`) before finalizing a 7-commit implementation plan.
2. **Incremental Development:** Built the application incrementally across logical Git commits (client -> HTTP server -> UI/presets -> app controller -> test suite -> documentation -> Git log export).
3. **Direct Verification & Refinement:** Verified real API responses against `translate.googleapis.com` for single-word dictionary lookups, multi-line text, language detection, bulk skip-same-language logic, and structured destination translation; resolved PowerShell quoting nuances during test runs and verified PDF outputs visually.

---

## 4. Academic Integrity & Ownership Commitment

I, **Hoàng Minh Anh (`25125001`)**, declare that:
- All source code, automated tests, and written reports assisted by AI tools have been reviewed, executed, and verified directly on my local Windows machine.
- I understand how every component operates, including `translate_a/single` JSON index parsing, mirror failover, thread-safe TTL LRU caching, CORS-free local proxying, and frontend XSS sanitization.
- I assume full responsibility for the correctness, originality, and academic integrity of this submission under FIT–HCMUS course policies.
