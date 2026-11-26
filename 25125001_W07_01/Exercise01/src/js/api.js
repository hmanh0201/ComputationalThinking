/**
 * Frontend REST client communicating with server.py endpoints.
 */

async function fetchJson(url, options = {}, timeoutMs = 12000) {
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
    const rawText = await response.text();
    let payload = {};
    try {
      payload = rawText ? JSON.parse(rawText) : {};
    } catch {
      payload = { error: { code: response.status, message: rawText || "Invalid JSON response" } };
    }

    if (!response.ok) {
      const err = new Error(payload?.error?.message || `HTTP ${response.status} error`);
      err.status = response.status;
      err.detail = payload?.error?.detail || "";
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

export function fetchHealth() {
  return fetchJson("/api/health", {}, 5000);
}

export function fetchLanguages() {
  return fetchJson("/api/languages", {}, 5000);
}

export function detectLanguage(text, signal) {
  return fetchJson(
    "/api/detect",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal,
    },
    12000
  );
}

export function translateText(text, src, dest, signal) {
  return fetchJson(
    "/api/translate",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, src, dest }),
      signal,
    },
    12000
  );
}

export function translateMulti(text, targets, src = "auto", signal) {
  return fetchJson(
    "/api/translate-multi",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, targets, src }),
      signal,
    },
    25000
  );
}

export function translateBulk(texts, dest, src = "auto", skipSameLanguage = true, signal) {
  return fetchJson(
    "/api/bulk-translate",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texts, dest, src, skipSameLanguage }),
      signal,
    },
    30000
  );
}

export function translateStructured(fields, dest, src = "auto", signal) {
  return fetchJson(
    "/api/translate-structured",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields, dest, src }),
      signal,
    },
    25000
  );
}
