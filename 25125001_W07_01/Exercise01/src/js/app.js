/**
 * Main interactive controller for LinguaTrip Studio across all four workspaces.
 */

import {
  detectLanguage,
  fetchHealth,
  fetchLanguages,
  translateBulk,
  translateMulti,
  translateStructured,
  translateText,
} from "./api.js";
import {
  DESTINATION_PRESETS,
  MATRIX_DEFAULT_TARGETS,
  PHRASEBOOK_CATEGORIES,
  QUICK_SAMPLES,
  SAMPLE_HOTEL_REVIEWS,
  SAMPLE_TRAVEL_INQUIRIES,
} from "./presets.js";
import {
  copyToClipboard,
  downloadTextFile,
  escapeHtml,
  formatConfidence,
  speakText,
  toCsv,
} from "./utils.js";

const STORAGE_KEYS = {
  theme: "linguatrip_theme",
  history: "linguatrip_history",
  pinned: "linguatrip_pinned",
};

const FALLBACK_LANGUAGES = [
  { code: "auto", name: "Auto-Detect" },
  { code: "en", name: "English" },
  { code: "vi", name: "Vietnamese" },
  { code: "ja", name: "Japanese" },
  { code: "ko", name: "Korean" },
  { code: "fr", name: "French" },
  { code: "es", name: "Spanish" },
  { code: "de", name: "German" },
  { code: "zh-CN", name: "Chinese (Simplified)" },
  { code: "th", name: "Thai" },
];

const state = {
  theme: localStorage.getItem(STORAGE_KEYS.theme) || "light",
  languages: FALLBACK_LANGUAGES,
  activeTab: "translator",
  lastTranslation: null,
  lastBulkReport: null,
  lastGuideReport: null,
  activePhraseCategory: PHRASEBOOK_CATEGORIES[0].id,
  history: loadJsonArray(STORAGE_KEYS.history),
  pinned: loadJsonArray(STORAGE_KEYS.pinned),
};

let translateAbort = null;

function loadJsonArray(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveJsonArray(key, list) {
  localStorage.setItem(key, JSON.stringify(list));
}

const dom = {
  apiHealthBadge: document.getElementById("api-health-badge"),
  apiHealthText: document.getElementById("api-health-text"),
  themeToggleBtn: document.getElementById("theme-toggle-btn"),
  tabButtons: document.querySelectorAll(".tab-pill"),
  panels: {
    translator: document.getElementById("panel-translator"),
    phrasebook: document.getElementById("panel-phrasebook"),
    bulk: document.getElementById("panel-bulk"),
    guide: document.getElementById("panel-guide"),
  },
  alertBanner: document.getElementById("alert-banner"),
  alertMessage: document.getElementById("alert-message"),
  alertDismissBtn: document.getElementById("alert-dismiss-btn"),

  // Workspace 1
  sourceLang: document.getElementById("source-lang"),
  targetLang: document.getElementById("target-lang"),
  swapLangsBtn: document.getElementById("swap-langs-btn"),
  quickSampleChips: document.getElementById("quick-sample-chips"),
  sourceText: document.getElementById("source-text"),
  charCounter: document.getElementById("char-counter"),
  detectBtn: document.getElementById("detect-btn"),
  clearSourceBtn: document.getElementById("clear-source-btn"),
  translateBtn: document.getElementById("translate-btn"),
  detectedBadge: document.getElementById("detected-badge"),
  confidenceBadge: document.getElementById("confidence-badge"),
  mirrorBadge: document.getElementById("mirror-badge"),
  translatedOutput: document.getElementById("translated-output"),
  targetPronBox: document.getElementById("target-pronunciation-box"),
  targetPronText: document.getElementById("target-pronunciation"),
  sourcePronBox: document.getElementById("source-pronunciation-box"),
  sourcePronText: document.getElementById("source-pronunciation"),
  copyTranslationBtn: document.getElementById("copy-translation-btn"),
  speakTranslationBtn: document.getElementById("speak-translation-btn"),
  pinPhraseBtn: document.getElementById("pin-phrase-btn"),
  lexiconGrid: document.getElementById("lexicon-grid"),
  dictionarySection: document.getElementById("dictionary-section"),
  dictionaryList: document.getElementById("dictionary-list"),
  alternativesSection: document.getElementById("alternatives-section"),
  alternativesList: document.getElementById("alternatives-list"),
  pinnedList: document.getElementById("pinned-list"),
  clearPinnedBtn: document.getElementById("clear-pinned-btn"),
  historyList: document.getElementById("history-list"),
  clearHistoryBtn: document.getElementById("clear-history-btn"),

  // Workspace 2
  phrasebookCategories: document.getElementById("phrasebook-categories"),
  phrasebookPhrases: document.getElementById("phrasebook-phrases"),
  matrixInput: document.getElementById("matrix-input"),
  matrixTargets: document.getElementById("matrix-targets"),
  matrixTranslateBtn: document.getElementById("matrix-translate-btn"),
  matrixStatus: document.getElementById("matrix-status"),
  matrixGrid: document.getElementById("matrix-grid"),

  // Workspace 3
  bulkTargetLang: document.getElementById("bulk-target-lang"),
  bulkSkipSame: document.getElementById("bulk-skip-same"),
  loadReviewsBtn: document.getElementById("load-reviews-btn"),
  loadInquiriesBtn: document.getElementById("load-inquiries-btn"),
  bulkInput: document.getElementById("bulk-input"),
  bulkAnalyzeBtn: document.getElementById("bulk-analyze-btn"),
  bulkExportCsvBtn: document.getElementById("bulk-export-csv-btn"),
  bulkExportJsonBtn: document.getElementById("bulk-export-json-btn"),
  bulkSummaryBar: document.getElementById("bulk-summary-bar"),
  bulkStatsText: document.getElementById("bulk-stats-text"),
  bulkLangPills: document.getElementById("bulk-lang-pills"),
  bulkResultsBody: document.getElementById("bulk-results-body"),

  // Workspace 4
  guidePresetChips: document.getElementById("guide-preset-chips"),
  guideTargetLang: document.getElementById("guide-target-lang"),
  guideLocalizeBtn: document.getElementById("guide-localize-btn"),
  guideExportJsonBtn: document.getElementById("guide-export-json-btn"),
  guideName: document.getElementById("guide-name"),
  guideDescription: document.getElementById("guide-description"),
  guideAttractions: document.getElementById("guide-attractions"),
  guideFood: document.getElementById("guide-food"),
  guideBestTime: document.getElementById("guide-best-time"),
  guideTips: document.getElementById("guide-tips"),
  guideTargetBadge: document.getElementById("guide-target-badge"),
  guideLocalizedOutput: document.getElementById("guide-localized-output"),
};

function applyTheme() {
  const isDark = state.theme === "dark";
  document.body.classList.toggle("theme-dark", isDark);
  dom.themeToggleBtn.textContent = isDark ? "Light Mode" : "Dark Mode";
}

function showAlert(message, type = "warn") {
  dom.alertMessage.textContent = message;
  dom.alertBanner.className = `alert-banner ${type === "error" ? "alert-error" : type === "info" ? "alert-info" : ""}`;
  dom.alertBanner.classList.remove("hidden");
}

function hideAlert() {
  dom.alertBanner.classList.add("hidden");
}

function switchTab(tabName) {
  state.activeTab = tabName;
  dom.tabButtons.forEach((btn) => {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  });
  Object.entries(dom.panels).forEach(([name, el]) => {
    el.classList.toggle("hidden", name !== tabName);
  });
}

function populateLanguageSelects(languages) {
  state.languages = languages;
  const targetOnly = languages.filter((item) => item.code !== "auto");

  const fill = (selectEl, items, defaultCode) => {
    selectEl.innerHTML = "";
    for (const lang of items) {
      const opt = document.createElement("option");
      opt.value = lang.code;
      opt.textContent = `${lang.name} (${lang.code})`;
      selectEl.appendChild(opt);
    }
    selectEl.value = defaultCode;
  };

  fill(dom.sourceLang, languages, "auto");
  fill(dom.targetLang, targetOnly, "en");
  fill(dom.bulkTargetLang, targetOnly, "en");
  fill(dom.guideTargetLang, targetOnly, "vi");
}

function updateCharCounter() {
  dom.charCounter.textContent = `${dom.sourceText.value.length} / 5000`;
}

function renderQuickSamples() {
  dom.quickSampleChips.innerHTML = "";
  for (const sample of QUICK_SAMPLES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip";
    btn.textContent = sample.label;
    btn.addEventListener("click", () => {
      dom.sourceLang.value = sample.src;
      dom.targetLang.value = sample.dest;
      dom.sourceText.value = sample.text;
      updateCharCounter();
      runLiveTranslation();
    });
    dom.quickSampleChips.appendChild(btn);
  }
}

function renderTranslationResult(res) {
  state.lastTranslation = res;
  dom.translatedOutput.textContent = res.translated || "";
  dom.detectedBadge.textContent = `Detected: ${res.srcName} (${res.src})`;

  if (res.confidence != null) {
    dom.confidenceBadge.textContent = `Confidence: ${formatConfidence(res.confidence)}`;
    dom.confidenceBadge.classList.remove("hidden");
  } else {
    dom.confidenceBadge.classList.add("hidden");
  }

  dom.mirrorBadge.textContent = res.cached ? "Cache Hit" : `Host: ${res.serviceHost || "googleapis"}`;
  dom.mirrorBadge.classList.remove("hidden");

  if (res.pronunciation) {
    dom.targetPronText.textContent = res.pronunciation;
    dom.targetPronBox.classList.remove("hidden");
  } else {
    dom.targetPronBox.classList.add("hidden");
  }

  if (res.sourcePronunciation) {
    dom.sourcePronText.textContent = res.sourcePronunciation;
    dom.sourcePronBox.classList.remove("hidden");
  } else {
    dom.sourcePronBox.classList.add("hidden");
  }

  const hasDict = Array.isArray(res.dictionary) && res.dictionary.length > 0;
  const hasAlts = Array.isArray(res.alternatives) && res.alternatives.length > 0;
  dom.lexiconGrid.classList.toggle("hidden", !hasDict && !hasAlts);

  dom.dictionarySection.classList.toggle("hidden", !hasDict);
  dom.dictionaryList.innerHTML = "";
  if (hasDict) {
    for (const entry of res.dictionary) {
      const row = document.createElement("div");
      row.className = "dict-row";
      row.innerHTML = `<span class="dict-pos">${escapeHtml(entry.partOfSpeech)}</span><span>${escapeHtml(entry.terms.join(", "))}</span>`;
      dom.dictionaryList.appendChild(row);
    }
  }

  dom.alternativesSection.classList.toggle("hidden", !hasAlts);
  dom.alternativesList.innerHTML = "";
  if (hasAlts) {
    for (const alt of res.alternatives) {
      const chip = document.createElement("span");
      chip.className = "chip";
      chip.textContent = alt;
      dom.alternativesList.appendChild(chip);
    }
  }
}

function addHistoryItem(res) {
  const entry = {
    id: `${res.src}:${res.dest}:${res.origin}`,
    src: res.src,
    srcName: res.srcName,
    dest: res.dest,
    destName: res.destName,
    origin: res.origin,
    translated: res.translated,
  };
  state.history = [entry, ...state.history.filter((item) => item.id !== entry.id)].slice(0, 12);
  saveJsonArray(STORAGE_KEYS.history, state.history);
  renderRecordLists();
}

function renderRecordLists() {
  const renderList = (container, items, emptyMessage, isPinned) => {
    container.innerHTML = "";
    if (!items.length) {
      const p = document.createElement("p");
      p.className = "muted-text";
      p.textContent = emptyMessage;
      container.appendChild(p);
      return;
    }

    for (const item of items) {
      const row = document.createElement("div");
      row.className = "record-item";
      row.innerHTML = `
        <div class="record-main">
          <div class="record-pair">${escapeHtml(item.srcName || item.src)} → ${escapeHtml(item.destName || item.dest)}</div>
          <div class="record-text">${escapeHtml(item.origin)}</div>
          <div class="record-sub">${escapeHtml(item.translated)}</div>
        </div>
        <button type="button" class="btn btn-sm btn-ghost" title="${isPinned ? "Unpin" : "Load"}">${isPinned ? "✕" : "Load"}</button>
      `;
      row.addEventListener("click", (ev) => {
        if (isPinned && ev.target.tagName === "BUTTON") {
          state.pinned = state.pinned.filter((p) => p.id !== item.id);
          saveJsonArray(STORAGE_KEYS.pinned, state.pinned);
          renderRecordLists();
          return;
        }
        dom.sourceLang.value = item.src || "auto";
        dom.targetLang.value = item.dest || "en";
        dom.sourceText.value = item.origin;
        updateCharCounter();
        runLiveTranslation();
      });
      container.appendChild(row);
    }
  };

  renderList(
    dom.pinnedList,
    state.pinned,
    'No pinned phrases yet. Click "Pin to Phrasebook" after translating.',
    true
  );
  renderList(dom.historyList, state.history, "Your recent translations will appear here.", false);
}

async function runLiveTranslation() {
  const text = dom.sourceText.value.trim();
  if (!text) {
    showAlert("Please enter source text before translating.", "warn");
    return;
  }

  if (translateAbort) translateAbort.abort();
  translateAbort = new AbortController();

  dom.translateBtn.disabled = true;
  dom.translateBtn.textContent = "Translating...";
  hideAlert();

  try {
    const res = await translateText(text, dom.sourceLang.value, dom.targetLang.value, translateAbort.signal);
    renderTranslationResult(res);
    addHistoryItem(res);
  } catch (err) {
    if (err.name !== "AbortError") {
      showAlert(`Translation failed: ${err.message}`, "error");
    }
  } finally {
    dom.translateBtn.disabled = false;
    dom.translateBtn.textContent = "Translate";
  }
}

async function runLanguageDetection() {
  const text = dom.sourceText.value.trim();
  if (!text) {
    showAlert("Enter text to detect its language.", "warn");
    return;
  }

  dom.detectBtn.disabled = true;
  dom.detectBtn.textContent = "Detecting...";
  hideAlert();

  try {
    const res = await detectLanguage(text);
    dom.detectedBadge.textContent = `Detected: ${res.langName} (${res.lang})`;
    if (res.confidence != null) {
      dom.confidenceBadge.textContent = `Confidence: ${formatConfidence(res.confidence)}`;
      dom.confidenceBadge.classList.remove("hidden");
    }
    dom.mirrorBadge.textContent = res.cached ? "Cache Hit" : `Host: ${res.serviceHost}`;
    dom.mirrorBadge.classList.remove("hidden");
  } catch (err) {
    showAlert(`Language detection failed: ${err.message}`, "error");
  } finally {
    dom.detectBtn.disabled = false;
    dom.detectBtn.textContent = "Detect Language";
  }
}

/* Workspace 2: Phrasebook Matrix */
function initPhrasebookWorkspace() {
  const renderCategories = () => {
    dom.phrasebookCategories.innerHTML = "";
    for (const cat of PHRASEBOOK_CATEGORIES) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `chip ${cat.id === state.activePhraseCategory ? "active" : ""}`;
      btn.textContent = cat.label;
      btn.addEventListener("click", () => {
        state.activePhraseCategory = cat.id;
        renderCategories();
        renderPhrases();
      });
      dom.phrasebookCategories.appendChild(btn);
    }
  };

  const renderPhrases = () => {
    const active = PHRASEBOOK_CATEGORIES.find((c) => c.id === state.activePhraseCategory) || PHRASEBOOK_CATEGORIES[0];
    dom.phrasebookPhrases.innerHTML = "";
    for (const phrase of active.phrases) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "phrase-btn";
      btn.textContent = phrase;
      btn.addEventListener("click", () => {
        dom.matrixInput.value = phrase;
        runMatrixTranslation();
      });
      dom.phrasebookPhrases.appendChild(btn);
    }
  };

  dom.matrixTargets.innerHTML = "";
  for (const t of MATRIX_DEFAULT_TARGETS) {
    const label = document.createElement("label");
    label.className = "target-check";
    label.innerHTML = `<input type="checkbox" value="${escapeHtml(t.code)}" ${t.checked ? "checked" : ""} /> <span>${escapeHtml(t.name)}</span>`;
    dom.matrixTargets.appendChild(label);
  }

  dom.matrixInput.value = PHRASEBOOK_CATEGORIES[0].phrases[0];
  renderCategories();
  renderPhrases();
}

async function runMatrixTranslation() {
  const text = dom.matrixInput.value.trim();
  const targets = Array.from(dom.matrixTargets.querySelectorAll("input:checked")).map((el) => el.value);

  if (!text) {
    showAlert("Enter a travel phrase to translate across languages.", "warn");
    return;
  }
  if (!targets.length) {
    showAlert("Select at least one target language for the matrix.", "warn");
    return;
  }
  if (targets.length > 10) {
    showAlert("Please select up to 10 target languages at once.", "warn");
    return;
  }

  dom.matrixTranslateBtn.disabled = true;
  dom.matrixTranslateBtn.textContent = "Translating...";
  dom.matrixStatus.textContent = `Translating phrase into ${targets.length} languages...`;
  dom.matrixStatus.classList.remove("hidden");
  hideAlert();

  try {
    const res = await translateMulti(text, targets, "auto");
    dom.matrixStatus.textContent = `Source detected: ${res.srcName} (${res.src}) · Confidence ${formatConfidence(res.confidence)}`;
    dom.matrixGrid.innerHTML = "";

    for (const item of res.translations) {
      const card = document.createElement("div");
      card.className = "matrix-card";
      if (item.error) {
        card.innerHTML = `
          <div class="matrix-card-head"><span>${escapeHtml(item.destName)} (${escapeHtml(item.dest)})</span><span class="status-tag tag-error">Error</span></div>
          <div class="muted-text">${escapeHtml(item.error)}</div>
        `;
      } else {
        card.innerHTML = `
          <div class="matrix-card-head">
            <span>${escapeHtml(item.destName)} (${escapeHtml(item.dest)})</span>
            <span>${item.cached ? "Cached" : "Live"}</span>
          </div>
          <div class="matrix-card-text">${escapeHtml(item.translated)}</div>
          ${item.pronunciation ? `<div class="matrix-card-pron">${escapeHtml(item.pronunciation)}</div>` : ""}
          <div class="action-group">
            <button type="button" class="btn btn-sm btn-secondary matrix-copy">Copy</button>
            <button type="button" class="btn btn-sm btn-secondary matrix-speak">Listen</button>
          </div>
        `;
        card.querySelector(".matrix-copy").addEventListener("click", async () => {
          await copyToClipboard(item.translated);
        });
        card.querySelector(".matrix-speak").addEventListener("click", () => {
          const sp = speakText(item.translated, item.dest);
          if (!sp.supported) showAlert(sp.message, "info");
        });
      }
      dom.matrixGrid.appendChild(card);
    }
  } catch (err) {
    dom.matrixStatus.classList.add("hidden");
    showAlert(`Matrix translation failed: ${err.message}`, "error");
  } finally {
    dom.matrixTranslateBtn.disabled = false;
    dom.matrixTranslateBtn.textContent = "Translate Matrix";
  }
}

/* Workspace 3: Bulk Review & Inquiry Analyzer */
async function runBulkAnalysis() {
  const lines = dom.bulkInput.value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (!lines.length) {
    showAlert("Enter at least one line or load a sample dataset first.", "warn");
    return;
  }

  dom.bulkAnalyzeBtn.disabled = true;
  dom.bulkAnalyzeBtn.textContent = "Analyzing...";
  hideAlert();

  try {
    const res = await translateBulk(lines, dom.bulkTargetLang.value, "auto", dom.bulkSkipSame.checked);
    state.lastBulkReport = res;
    dom.bulkExportCsvBtn.disabled = false;
    dom.bulkExportJsonBtn.disabled = false;

    dom.bulkSummaryBar.classList.remove("hidden");
    dom.bulkStatsText.textContent = `Processed ${res.total} items → ${res.translatedCount} translated · ${res.skippedCount} skipped (already ${res.dest}) · ${res.errorCount} errors`;
    dom.bulkLangPills.innerHTML = "";
    for (const stat of res.languageSummary) {
      const pill = document.createElement("span");
      pill.className = "chip";
      pill.textContent = `${stat.langName}: ${stat.count}`;
      dom.bulkLangPills.appendChild(pill);
    }

    dom.bulkResultsBody.innerHTML = "";
    for (const row of res.items) {
      const tr = document.createElement("tr");
      const statusBadge =
        row.status === "translated"
          ? '<span class="status-tag tag-translated">Translated</span>'
          : row.status === "skipped"
          ? '<span class="status-tag tag-skipped">Skipped (Same Lang)</span>'
          : '<span class="status-tag tag-error">Error</span>';

      tr.innerHTML = `
        <td>${row.index}</td>
        <td><strong>${escapeHtml(row.srcName)}</strong> (${escapeHtml(row.src)})<br><span class="muted-text">Conf: ${formatConfidence(row.confidence)}</span></td>
        <td>${escapeHtml(row.origin)}</td>
        <td>${row.error ? `<span class="muted-text">${escapeHtml(row.error)}</span>` : escapeHtml(row.translated)}</td>
        <td>${statusBadge}</td>
      `;
      dom.bulkResultsBody.appendChild(tr);
    }
  } catch (err) {
    showAlert(`Bulk analysis failed: ${err.message}`, "error");
  } finally {
    dom.bulkAnalyzeBtn.disabled = false;
    dom.bulkAnalyzeBtn.textContent = "Analyze & Translate All";
  }
}

/* Workspace 4: Destination Guide Localizer */
function loadDestinationPreset(preset) {
  dom.guideName.value = preset.fields.name;
  dom.guideDescription.value = preset.fields.description;
  dom.guideAttractions.value = preset.fields.attractions;
  dom.guideFood.value = preset.fields.food_specialties;
  dom.guideBestTime.value = preset.fields.best_time_to_visit;
  dom.guideTips.value = preset.fields.travel_tips;
}

function initGuideWorkspace() {
  dom.guidePresetChips.innerHTML = "";
  DESTINATION_PRESETS.forEach((preset, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `chip ${idx === 0 ? "active" : ""}`;
    btn.textContent = preset.label;
    btn.addEventListener("click", () => {
      dom.guidePresetChips.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
      btn.classList.add("active");
      loadDestinationPreset(preset);
    });
    dom.guidePresetChips.appendChild(btn);
  });

  loadDestinationPreset(DESTINATION_PRESETS[0]);
}

async function runGuideLocalization() {
  const fields = {
    name: dom.guideName.value.trim(),
    description: dom.guideDescription.value.trim(),
    attractions: dom.guideAttractions.value.trim(),
    food_specialties: dom.guideFood.value.trim(),
    best_time_to_visit: dom.guideBestTime.value.trim(),
    travel_tips: dom.guideTips.value.trim(),
  };

  if (!Object.values(fields).some(Boolean)) {
    showAlert("Provide at least one destination field before localizing.", "warn");
    return;
  }

  dom.guideLocalizeBtn.disabled = true;
  dom.guideLocalizeBtn.textContent = "Localizing...";
  hideAlert();

  try {
    const res = await translateStructured(fields, dom.guideTargetLang.value, "auto");
    state.lastGuideReport = res;
    dom.guideExportJsonBtn.disabled = false;
    dom.guideTargetBadge.textContent = `${res.destName} (${res.dest})`;

    const labels = {
      name: "Destination Name",
      description: "Overview Description",
      attractions: "Top Attractions",
      food_specialties: "Local Food Specialties",
      best_time_to_visit: "Best Time to Visit",
      travel_tips: "Practical Travel Tips",
    };

    dom.guideLocalizedOutput.innerHTML = "";
    for (const [key, label] of Object.entries(labels)) {
      const box = document.createElement("div");
      box.className = "guide-field-box";
      box.innerHTML = `
        <div class="guide-field-label">${escapeHtml(label)}</div>
        <div class="guide-field-val">${escapeHtml(res.translated[key] || "—")}</div>
      `;
      dom.guideLocalizedOutput.appendChild(box);
    }
  } catch (err) {
    showAlert(`Guide localization failed: ${err.message}`, "error");
  } finally {
    dom.guideLocalizeBtn.disabled = false;
    dom.guideLocalizeBtn.textContent = "Localize Guide";
  }
}

function bindEvents() {
  dom.themeToggleBtn.addEventListener("click", () => {
    state.theme = state.theme === "light" ? "dark" : "light";
    localStorage.setItem(STORAGE_KEYS.theme, state.theme);
    applyTheme();
  });

  dom.alertDismissBtn.addEventListener("click", hideAlert);

  dom.tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  dom.sourceText.addEventListener("input", updateCharCounter);
  dom.sourceText.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      runLiveTranslation();
    }
  });

  dom.translateBtn.addEventListener("click", runLiveTranslation);
  dom.detectBtn.addEventListener("click", runLanguageDetection);

  dom.clearSourceBtn.addEventListener("click", () => {
    dom.sourceText.value = "";
    updateCharCounter();
    dom.translatedOutput.textContent = "Translation will appear here...";
    dom.detectedBadge.textContent = "Detected: —";
    dom.confidenceBadge.classList.add("hidden");
    dom.mirrorBadge.classList.add("hidden");
    dom.targetPronBox.classList.add("hidden");
    dom.sourcePronBox.classList.add("hidden");
    dom.lexiconGrid.classList.add("hidden");
    state.lastTranslation = null;
  });

  dom.swapLangsBtn.addEventListener("click", () => {
    const currentSrc = dom.sourceLang.value;
    const currentDest = dom.targetLang.value;
    const resolvedSrc = currentSrc === "auto" ? state.lastTranslation?.src || "en" : currentSrc;
    dom.sourceLang.value = currentDest;
    if (resolvedSrc !== "auto") {
      dom.targetLang.value = resolvedSrc;
    }
    if (state.lastTranslation?.translated) {
      dom.sourceText.value = state.lastTranslation.translated;
      updateCharCounter();
      runLiveTranslation();
    }
  });

  dom.copyTranslationBtn.addEventListener("click", async () => {
    const text = state.lastTranslation?.translated;
    if (!text) return;
    await copyToClipboard(text);
    const oldLabel = dom.copyTranslationBtn.textContent;
    dom.copyTranslationBtn.textContent = "Copied!";
    setTimeout(() => {
      dom.copyTranslationBtn.textContent = oldLabel;
    }, 1200);
  });

  dom.speakTranslationBtn.addEventListener("click", () => {
    const res = state.lastTranslation;
    if (!res?.translated) return;
    const sp = speakText(res.translated, res.dest);
    if (!sp.supported) showAlert(sp.message, "info");
  });

  dom.pinPhraseBtn.addEventListener("click", () => {
    const res = state.lastTranslation;
    if (!res?.translated) {
      showAlert("Translate a phrase first before pinning it.", "info");
      return;
    }
    const id = `${res.src}:${res.dest}:${res.origin}`;
    if (!state.pinned.some((item) => item.id === id)) {
      state.pinned.unshift({
        id,
        src: res.src,
        srcName: res.srcName,
        dest: res.dest,
        destName: res.destName,
        origin: res.origin,
        translated: res.translated,
      });
      state.pinned = state.pinned.slice(0, 20);
      saveJsonArray(STORAGE_KEYS.pinned, state.pinned);
      renderRecordLists();
    }
  });

  dom.clearPinnedBtn.addEventListener("click", () => {
    state.pinned = [];
    saveJsonArray(STORAGE_KEYS.pinned, state.pinned);
    renderRecordLists();
  });

  dom.clearHistoryBtn.addEventListener("click", () => {
    state.history = [];
    saveJsonArray(STORAGE_KEYS.history, state.history);
    renderRecordLists();
  });

  // Workspace 2
  dom.matrixTranslateBtn.addEventListener("click", runMatrixTranslation);

  // Workspace 3
  dom.loadReviewsBtn.addEventListener("click", () => {
    dom.bulkInput.value = SAMPLE_HOTEL_REVIEWS.join("\n");
  });
  dom.loadInquiriesBtn.addEventListener("click", () => {
    dom.bulkInput.value = SAMPLE_TRAVEL_INQUIRIES.join("\n");
  });
  dom.bulkAnalyzeBtn.addEventListener("click", runBulkAnalysis);
  dom.bulkExportCsvBtn.addEventListener("click", () => {
    if (!state.lastBulkReport) return;
    downloadTextFile("linguatrip_bulk_analysis.csv", toCsv(state.lastBulkReport.items), "text/csv;charset=utf-8");
  });
  dom.bulkExportJsonBtn.addEventListener("click", () => {
    if (!state.lastBulkReport) return;
    downloadTextFile(
      "linguatrip_bulk_analysis.json",
      JSON.stringify(state.lastBulkReport, null, 2),
      "application/json;charset=utf-8"
    );
  });

  // Workspace 4
  dom.guideLocalizeBtn.addEventListener("click", runGuideLocalization);
  dom.guideExportJsonBtn.addEventListener("click", () => {
    if (!state.lastGuideReport) return;
    downloadTextFile(
      `destination_guide_${state.lastGuideReport.dest}.json`,
      JSON.stringify(state.lastGuideReport, null, 2),
      "application/json;charset=utf-8"
    );
  });
}

async function init() {
  applyTheme();
  populateLanguageSelects(FALLBACK_LANGUAGES);
  renderQuickSamples();
  renderRecordLists();
  initPhrasebookWorkspace();
  initGuideWorkspace();
  bindEvents();

  try {
    const [health, langRes] = await Promise.all([fetchHealth(), fetchLanguages()]);
    if (Array.isArray(langRes.languages) && langRes.languages.length > 0) {
      populateLanguageSelects(langRes.languages);
    }
    dom.apiHealthBadge.className = "status-pill status-ok";
    dom.apiHealthText.textContent = `Online · ${health.languageCount || state.languages.length} Languages`;
  } catch (err) {
    dom.apiHealthBadge.className = "status-pill status-error";
    dom.apiHealthText.textContent = "Server Offline";
    showAlert(`Unable to connect to local server: ${err.message}`, "error");
  }

  // Load and run the first quick travel sample so live API output appears immediately
  const first = QUICK_SAMPLES[0];
  dom.sourceLang.value = first.src;
  dom.targetLang.value = first.dest;
  dom.sourceText.value = first.text;
  updateCharCounter();
  dom.bulkInput.value = SAMPLE_TRAVEL_INQUIRIES.join("\n");
  await runLiveTranslation();
}

init();
