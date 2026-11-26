/**
 * Pure formatting, CSV/JSON serialization, clipboard, and speech helpers.
 */

const SPEECH_LANG_MAP = {
  en: "en-US",
  vi: "vi-VN",
  ja: "ja-JP",
  ko: "ko-KR",
  "zh-CN": "zh-CN",
  "zh-TW": "zh-TW",
  fr: "fr-FR",
  es: "es-ES",
  de: "de-DE",
  th: "th-TH",
  it: "it-IT",
  pt: "pt-PT",
  ru: "ru-RU",
};

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatConfidence(confidence) {
  if (confidence == null || !Number.isFinite(Number(confidence))) {
    return "N/A";
  }
  const pct = Math.round(Number(confidence) * 100);
  return `${pct}%`;
}

export function buildLanguageSummary(items = []) {
  const counts = new Map();
  for (const item of items) {
    const code = item.src || "unknown";
    const name = item.srcName || code;
    const prev = counts.get(code) || { lang: code, langName: name, count: 0 };
    prev.count += 1;
    counts.set(code, prev);
  }
  return Array.from(counts.values()).sort((a, b) => b.count - a.count || a.lang.localeCompare(b.lang));
}

function escapeCsvCell(value) {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function toCsv(items = []) {
  const header = ["Index", "DetectedCode", "DetectedLanguage", "Confidence", "Status", "Origin", "Translated", "Error"];
  const lines = [header.join(",")];
  for (const item of items) {
    lines.push(
      [
        item.index ?? "",
        item.src ?? "",
        item.srcName ?? "",
        item.confidence ?? "",
        item.status ?? "",
        item.origin ?? "",
        item.translated ?? "",
        item.error ?? "",
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }
  return lines.join("\r\n");
}

export function downloadTextFile(filename, content, mimeType = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function copyToClipboard(text) {
  if (!text) return false;
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand("copy");
  area.remove();
  return ok;
}

export function getSpeechLangTag(code) {
  return SPEECH_LANG_MAP[code] || code || "en-US";
}

export function speakText(text, langCode) {
  if (!text || typeof window === "undefined" || !("speechSynthesis" in window)) {
    return { supported: false, message: "Web Speech synthesis is unavailable in this browser." };
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = getSpeechLangTag(langCode);
  utterance.rate = 0.96;
  window.speechSynthesis.speak(utterance);
  return { supported: true, message: "" };
}
