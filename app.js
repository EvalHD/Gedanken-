const STORAGE_KEY = "gedankentresor_entries_v1";

const STOPWORDS = new Set([
  "der", "die", "das", "ein", "eine", "einen", "einem", "einer", "und", "oder",
  "aber", "ich", "du", "er", "sie", "es", "wir", "ihr", "mein", "meine", "mit",
  "auf", "in", "im", "an", "am", "zu", "zum", "zur", "von", "vom", "für", "ist",
  "sind", "war", "waren", "haben", "hat", "hatte", "werden", "wird", "nicht",
  "auch", "noch", "schon", "mal", "dann", "wenn", "dass", "als", "wie", "so",
  "sehr", "mehr", "kann", "muss", "will", "soll", "nochmal", "etwas", "alles"
]);

let entries = loadEntries();
let pendingDuplicateId = null;

const entryTypeEl = document.getElementById("entryType");
const entryTitleEl = document.getElementById("entryTitle");
const entryTextEl = document.getElementById("entryText");
const btnSave = document.getElementById("btnSave");
const duplicateAlert = document.getElementById("duplicateAlert");
const duplicateMessage = document.getElementById("duplicateMessage");
const duplicatePreview = document.getElementById("duplicatePreview");
const btnMerge = document.getElementById("btnMerge");
const btnForceSave = document.getElementById("btnForceSave");
const btnCancelDup = document.getElementById("btnCancelDup");
const overallSummaryEl = document.getElementById("overallSummary");
const entriesListEl = document.getElementById("entriesList");
const entryCountEl = document.getElementById("entryCount");
const searchInputEl = document.getElementById("searchInput");
const filterTypeEl = document.getElementById("filterType");
const btnExport = document.getElementById("btnExport");
const importFileEl = document.getElementById("importFile");

function loadEntries() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveEntries() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-zäöüß0-9\s]/g, " ")
    .split(/\s+/)
    .filter(w => w.length > 2 && !STOPWORDS.has(w));
}

function calculateSimilarity(textA, textB) {
  const normA = textA.toLowerCase().trim();
  const normB = textB.toLowerCase().trim();
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;
  if (normA.length > 12 && (normB.includes(normA) || normA.includes(normB))) {
    return 0.85;
  }

  const setA = new Set(tokenize(normA));
  const setB = new Set(tokenize(normB));
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const word of setA) {
    if (setB.has(word)) intersection++;
  }
  const union = new Set([...setA, ...setB]).size;
  return intersection / union;
}

function findSimilarEntry(title, text) {
  const combined = `${title} ${text}`.trim();
  let bestMatch = null;
  let bestScore = 0;

  for (const entry of entries) {
    const existingCombined = `${entry.title} ${entry.text}`.trim();
    const score = calculateSimilarity(combined, existingCombined);
    if (score > bestScore) {
      bestScore = score;
      bestMatch = entry;
    }
  }

  if (bestScore >= 0.45) {
    return { entry: bestMatch, score: bestScore };
  }
  return null;
}

function summarizeText(text) {
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean.length <= 110) return clean;
  const sentences = clean.split(/(?<=[.!?])\s+/);
  if (sentences.length > 1 && sentences[0].length <= 130) {
    return sentences[0];
  }
  return clean.slice(0, 110).trim() + "…";
}

function createEntry(type, title, text) {
  const finalTitle = title.trim() || summarizeText(text).slice(0, 45);
  const newEntry = {
    id: Date.now().toString(),
    type,
    title: finalTitle,
    text: text.trim(),
    summary: summarizeText(text),
    createdAt: new Date().toISOString()
  };
  entries.unshift(newEntry);
  saveEntries();
  clearForm();
  renderAll();
}

function clearForm() {
  entryTitleEl.value = "";
  entryTextEl.value = "";
  hideDuplicateAlert();
}

function hideDuplicateAlert() {
  duplicateAlert.classList.add("hidden");
  pendingDuplicateId = null;
}

function showDuplicateAlert(match) {
  pendingDuplicateId = match.entry.id;
  const percent = Math.round(match.score * 100);
  duplicateMessage.textContent =
    `Du hast bereits etwas sehr Ähnliches gespeichert (${percent}% Übereinstimmung):`;
  duplicatePreview.innerHTML = `
    <strong>${escapeHtml(match.entry.title)}</strong>
    <span class="entry-date">(${formatDate(match.entry.createdAt)})</span>
    <p>${escapeHtml(match.entry.text)}</p>
  `;
  duplicateAlert.classList.remove("hidden");
}

function handleSave(force = false) {
  const type = entryTypeEl.value;
  const title = entryTitleEl.value.trim();
  const text = entryTextEl.value.trim();

  if (!text) {
    alert("Bitte gib zuerst eine Idee oder Erinnerung ein.");
    return;
  }

  if (!force) {
    const match = findSimilarEntry(title, text);
    if (match) {
      showDuplicateAlert(match);
      return;
    }
  }

  createEntry(type, title, text);
}

btnSave.addEventListener("click", () => handleSave(false));
btnForceSave.addEventListener("click", () => handleSave(true));
btnCancelDup.addEventListener("click", hideDuplicateAlert);

btnMerge.addEventListener("click", () => {
  if (!pendingDuplicateId) return;
  const target = entries.find(e => e.id === pendingDuplicateId);
  if (target) {
    const extraText = entryTextEl.value.trim();
    target.text = `${target.text}\n\n[Ergänzung ${formatDate(new Date().toISOString())}]: ${extraText}`;
    target.summary = summarizeText(target.text);
    saveEntries();
    clearForm();
    renderAll();
  }
});

function renderOverallSummary() {
  if (entries.length === 0) {
    overallSummaryEl.innerHTML = "Noch keine Einträge vorhanden.";
    return;
  }

  const ideenCount = entries.filter(e => e.type === "Idee").length;
  const erinnerungenCount = entries.filter(e => e.type === "Erinnerung").length;

  const wordFreq = {};
  for (const entry of entries) {
    for (const word of tokenize(`${entry.title} ${entry.text}`)) {
      wordFreq[word] = (wordFreq[word] || 0) + 1;
    }
  }

  const topKeywords = Object.entries(wordFreq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([word]) => `<span class="tag">#${escapeHtml(word)}</span>`)
    .join("");

  const latest = entries.slice(0, 3)
    .map(e => `<li><strong>${escapeHtml(e.title)}:</strong> ${escapeHtml(e.summary)}</li>`)
    .join("");

  overallSummaryEl.innerHTML = `
    <p>Du hast insgesamt <strong>${entries.length} Einträge</strong> lokal gespeichert
    (<strong>${ideenCount} Ideen</strong> und <strong>${erinnerungenCount} Erinnerungen</strong>).</p>
    ${topKeywords ? `<div style="margin-top:8px;">Häufige Themen: ${topKeywords}</div>` : ""}
    <div style="margin-top:10px;">
      <strong>Aktuelle Kurzfassung:</strong>
      <ul style="margin-left:18px; margin-top:4px;">${latest}</ul>
    </div>
  `;
}

function renderEntries() {
  const query = searchInputEl.value.toLowerCase().trim();
  const filter = filterTypeEl.value;

  const filtered = entries.filter(entry => {
    const matchesType = filter === "Alle" || entry.type === filter;
    const matchesQuery =
      !query ||
      entry.title.toLowerCase().includes(query) ||
      entry.text.toLowerCase().includes(query);
    return matchesType && matchesQuery;
  });

  entryCountEl.textContent = filtered.length;

  if (filtered.length === 0) {
    entriesListEl.innerHTML = `<p class="subtitle">Keine passenden Einträge gefunden.</p>`;
    return;
  }

  entriesListEl.innerHTML = filtered
    .map(entry => `
      <article class="entry-card">
        <div class="entry-top">
          <div>
            <span class="entry-badge">${entry.type === "Idee" ? "💡 Idee" : "🧠 Erinnerung"}</span>
            <strong>${escapeHtml(entry.title)}</strong>
          </div>
          <div>
            <span class="entry-date">${formatDate(entry.createdAt)}</span>
            <button class="btn-delete" onclick="deleteEntry('${entry.id}')">Löschen</button>
          </div>
        </div>
        <p style="white-space: pre-wrap;">${escapeHtml(entry.text)}</p>
        <div class="entry-summary"><strong>Kurzfassung:</strong> ${escapeHtml(entry.summary)}</div>
      </article>
    `)
    .join("");
}

window.deleteEntry = function(id) {
  if (!confirm("Diesen Eintrag wirklich löschen?")) return;
  entries = entries.filter(e => e.id !== id);
  saveEntries();
  renderAll();
};

btnExport.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(entries, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "gedankentresor-backup.json";
  a.click();
  URL.revokeObjectURL(url);
});

importFileEl.addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const imported = JSON.parse(e.target.result);
      if (Array.isArray(imported)) {
        entries = imported;
        saveEntries();
        renderAll();
        alert("Backup erfolgreich wiederhergestellt!");
      }
    } catch {
      alert("Die Datei konnte nicht gelesen werden.");
    }
  };
  reader.readAsText(file);
});

searchInputEl.addEventListener("input", renderEntries);
filterTypeEl.addEventListener("change", renderEntries);

function formatDate(iso) {
  return new Date(iso).toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderAll() {
  renderOverallSummary();
  renderEntries();
}

renderAll();
