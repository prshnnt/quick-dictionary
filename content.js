(() => {
  const MAX_WORDS = 5;

  // ---------- shadow DOM setup (fully isolated from host page CSS) ----------

  const hostContainer = document.createElement("div");
  hostContainer.id = "qd-host-container";
  hostContainer.style.cssText =
    "all: initial !important; position: fixed !important; top: 0 !important; left: 0 !important; width: 0 !important; height: 0 !important; z-index: 2147483647 !important; pointer-events: none !important;";
  (document.documentElement || document.body).appendChild(hostContainer);

  const shadow = hostContainer.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = `
    * { box-sizing: border-box; }

    #qd-icon {
      all: initial;
      position: fixed;
      width: 42px;
      height: 42px;
      border-radius: 50%;
      background: #2d5adc;
      box-shadow: 0 3px 10px rgba(0, 0, 0, 0.3);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      pointer-events: auto;
      border: 2px solid #ffffff;
    }

    #qd-icon:hover {
      background: #1f47c2;
    }

    #qd-icon svg {
      width: 22px;
      height: 22px;
      display: block;
    }

    #qd-popup {
      all: initial;
      position: fixed;
      pointer-events: auto;
      max-width: 320px;
      min-width: 260px;
      background: #ffffff;
      color: #1a1a1a;
      border-radius: 10px;
      box-shadow: 0 8px 30px rgba(0, 0, 0, 0.25);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      font-size: 14px;
      line-height: 1.5;
      padding: 14px 16px;
      border: 1px solid rgba(0, 0, 0, 0.08);
      display: block;
    }

    #qd-popup .qd-header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 6px;
    }

    #qd-popup .qd-word {
      font-weight: 700;
      font-size: 17px;
      color: #111;
    }

    #qd-popup .qd-phonetic {
      color: #6b7280;
      font-size: 13px;
      font-style: italic;
      margin-bottom: 4px;
    }

    #qd-popup .qd-close {
      all: unset;
      cursor: pointer;
      color: #9ca3af;
      font-size: 18px;
      line-height: 1;
      padding: 2px 6px;
      border-radius: 4px;
    }

    #qd-popup .qd-close:hover {
      background: #f3f4f6;
      color: #374151;
    }

    #qd-popup .qd-pos {
      display: inline-block;
      font-size: 11px;
      font-weight: 700;
      color: #2d5adc;
      background: #eaf0ff;
      border-radius: 4px;
      padding: 2px 7px;
      margin: 6px 0 4px 0;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }

    #qd-popup .qd-def-list {
      margin: 0 0 6px 0;
      padding-left: 20px;
    }

    #qd-popup .qd-def-list li {
      margin-bottom: 5px;
    }

    #qd-popup .qd-example {
      color: #6b7280;
      font-style: italic;
      font-size: 13px;
    }

    #qd-popup .qd-loading,
    #qd-popup .qd-error {
      color: #6b7280;
      padding: 4px 0;
    }

    #qd-popup .qd-source {
      margin-top: 10px;
      padding-top: 8px;
      border-top: 1px solid #f0f0f0;
      font-size: 11px;
      color: #9ca3af;
      text-align: right;
    }

    #qd-popup .qd-source a {
      color: #9ca3af;
      text-decoration: none;
    }

    #qd-popup .qd-source a:hover {
      text-decoration: underline;
    }

    #qd-popup .qd-expanded-note {
      margin-top: 8px;
      font-size: 11.5px;
      color: #9a6b00;
      background: #fff7e6;
      border-radius: 6px;
      padding: 6px 8px;
    }
  `;
  shadow.appendChild(style);

  let iconEl = null;
  let popupEl = null;

  // ---------- helpers ----------

  function removeIcon() {
    if (iconEl) {
      iconEl.remove();
      iconEl = null;
    }
  }

  function removePopup() {
    if (popupEl) {
      popupEl.remove();
      popupEl = null;
    }
  }

  function removeAll() {
    removeIcon();
    removePopup();
  }

  const WORD_CHAR = /[A-Za-z'\u2019-]/; // letters, apostrophes (straight/curly), hyphens

  function cleanWord(raw) {
    // Strip surrounding punctuation/quotes that often get included in selections
    return raw.replace(/^[^a-zA-Z']+|[^a-zA-Z']+$/g, "");
  }

  // Expands a plain-text selection outward to full word boundaries, and
  // grabs a couple of neighboring words on each side (used later as
  // fallback lookup candidates if the exact selection isn't in the
  // dictionary). Only works when the selection lives in a single text
  // node, which covers the vast majority of real-world selections; for
  // anything more exotic (spanning tags, etc.) we fall back gracefully
  // to the raw selection with no neighbor context.
  function snapSelection(sel) {
    const original = sel.getRangeAt(0);
    const startNode = original.startContainer;
    const endNode = original.endContainer;

    const simpleCase =
      startNode.nodeType === Node.TEXT_NODE &&
      endNode.nodeType === Node.TEXT_NODE &&
      startNode === endNode;

    if (!simpleCase) {
      return { range: original, neighbors: null };
    }

    const text = startNode.textContent;
    let start = original.startOffset;
    let end = original.endOffset;

    while (start > 0 && WORD_CHAR.test(text[start - 1])) start--;
    while (end < text.length && WORD_CHAR.test(text[end])) end++;

    const range = document.createRange();
    range.setStart(startNode, start);
    range.setEnd(startNode, end);

    // Pull up to 2 words of context on each side for fallback expansion
    const beforeWords = text
      .slice(0, start)
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(-2)
      .map(cleanWord)
      .filter(Boolean);

    const afterWords = text
      .slice(end)
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(cleanWord)
      .filter(Boolean);

    return { range, neighbors: { before: beforeWords, after: afterWords } };
  }

  function getSelectionInfo() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    const rawText = sel.toString().trim();
    if (!rawText) return null;
    if (!/^[a-zA-Z'\u2019\-\s]+$/.test(rawText)) return null;
    if (rawText.length > 60) return null;
    if (rawText.split(/\s+/).length > MAX_WORDS) return null;

    const { range, neighbors } = snapSelection(sel);
    const snappedText = range.toString().trim();
    const cleaned = cleanWord(snappedText) || cleanWord(rawText);
    if (!cleaned) return null;

    // Reflect the snapped word in the visible selection so the user sees
    // exactly what will be looked up (fixes the "letters cut off" feel).
    try {
      if (snappedText && snappedText !== rawText) {
        sel.removeAllRanges();
        sel.addRange(range);
      }
    } catch (e) {
      // some pages restrict selection mutation; safe to ignore
    }

    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return null;

    return { text: cleaned, rect, neighbors };
  }

  function svgIcon() {
    return `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M4 4.5C4 3.67157 4.67157 3 5.5 3H11V21H5.5C4.67157 21 4 20.3284 4 19.5V4.5Z" fill="white"/>
      <path d="M20 4.5C20 3.67157 19.3284 3 18.5 3H13V21H18.5C19.3284 21 20 20.3284 20 19.5V4.5Z" fill="white" fill-opacity="0.6"/>
    </svg>`;
  }

  function showIcon(rect, text, neighbors) {
    removeIcon();
    removePopup();

    iconEl = document.createElement("button");
    iconEl.id = "qd-icon";
    iconEl.type = "button";
    iconEl.innerHTML = svgIcon();
    iconEl.title = `Define "${text}"`;

    const top = rect.bottom + 6;
    const left = Math.max(4, rect.left + rect.width / 2 - 21);

    iconEl.style.top = `${top}px`;
    iconEl.style.left = `${left}px`;

    iconEl.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });

    iconEl.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      showPopup(text, rect, neighbors);
    });

    shadow.appendChild(iconEl);
  }

  function escapeHtml(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderEntry(data, word) {
    if (!Array.isArray(data) || data.length === 0) {
      return `
        <div class="qd-header">
          <span class="qd-word">${escapeHtml(word)}</span>
          <button class="qd-close" title="Close">&times;</button>
        </div>
        <div class="qd-error">No definition found.</div>
      `;
    }

    const entry = data[0];
    const phonetic =
      entry.phonetic ||
      (entry.phonetics && entry.phonetics.find((p) => p.text)?.text) ||
      "";

    let html = `
      <div class="qd-header">
        <span class="qd-word">${escapeHtml(entry.word || word)}</span>
        <button class="qd-close" title="Close">&times;</button>
      </div>
    `;

    if (phonetic) {
      html += `<div class="qd-phonetic">${escapeHtml(phonetic)}</div>`;
    }

    const meaningsToShow = (entry.meanings || []).slice(0, 3);
    for (const meaning of meaningsToShow) {
      html += `<div class="qd-pos">${escapeHtml(meaning.partOfSpeech || "")}</div>`;
      html += `<ol class="qd-def-list">`;
      const defs = (meaning.definitions || []).slice(0, 2);
      for (const def of defs) {
        html += `<li>${escapeHtml(def.definition)}`;
        if (def.example) {
          html += `<div class="qd-example">"${escapeHtml(def.example)}"</div>`;
        }
        html += `</li>`;
      }
      html += `</ol>`;
    }

    html += `
      <div class="qd-source">
        <a href="https://www.merriam-webster.com/dictionary/${encodeURIComponent(
          (entry.word || word).toLowerCase()
        )}" target="_blank" rel="noopener noreferrer">More at Merriam-Webster ↗</a>
      </div>
    `;

    return html;
  }

  function positionPopup(rect) {
    if (!popupEl) return;
    let top = rect.bottom + 10;
    let left = rect.left;

    const popupWidth = popupEl.offsetWidth || 280;
    const popupHeight = popupEl.offsetHeight || 150;
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = document.documentElement.clientHeight;

    if (left + popupWidth > viewportWidth - 10) {
      left = viewportWidth - popupWidth - 10;
    }
    if (left < 4) left = 4;

    if (top + popupHeight > viewportHeight - 10) {
      // flip above the selection if there isn't room below
      top = Math.max(4, rect.top - popupHeight - 10);
    }

    popupEl.style.top = `${top}px`;
    popupEl.style.left = `${left}px`;
  }

  function attachCloseHandler() {
    const closeBtn = popupEl.querySelector(".qd-close");
    if (closeBtn) {
      closeBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        removePopup();
      });
    }
  }

  function buildCandidates(word, neighbors) {
    // Ordered list of things to try against the dictionary API.
    // 1) the (already word-snapped) selection itself
    // 2) small phrase expansions using 1-2 neighboring words, in case
    //    the selection landed on part of a phrasal verb / idiom, or the
    //    click was just slightly imprecise
    const seen = new Set();
    const candidates = [];
    const add = (c) => {
      const key = c.toLowerCase();
      if (c && !seen.has(key)) {
        seen.add(key);
        candidates.push(c);
      }
    };

    add(word);

    const before = (neighbors && neighbors.before) || [];
    const after = (neighbors && neighbors.after) || [];
    const prev1 = before[before.length - 1];
    const prev2 = before[before.length - 2];
    const next1 = after[0];
    const next2 = after[1];

    if (next1) add(`${word} ${next1}`);
    if (prev1) add(`${prev1} ${word}`);
    if (prev1 && next1) add(`${prev1} ${word} ${next1}`);
    if (next1 && next2) add(`${word} ${next1} ${next2}`);
    if (prev2 && prev1) add(`${prev2} ${prev1} ${word}`);

    return candidates;
  }

  async function showPopup(word, rect, neighbors) {
    removeIcon();
    removePopup();

    popupEl = document.createElement("div");
    popupEl.id = "qd-popup";
    popupEl.innerHTML = `<div class="qd-loading">Looking up "${escapeHtml(
      word
    )}"…</div>`;
    shadow.appendChild(popupEl);
    positionPopup(rect);

    popupEl.addEventListener("mousedown", (e) => e.stopPropagation());

    const candidates = buildCandidates(word, neighbors);

    let result = null;
    let matchedCandidate = word;
    for (const candidate of candidates) {
      try {
        result = await browser.runtime.sendMessage({
          type: "qd-define",
          word: candidate,
        });
      } catch (err) {
        result = { ok: false, error: String(err) };
      }
      if (result && result.ok) {
        matchedCandidate = candidate;
        break;
      }
    }

    if (!popupEl) return; // closed while awaiting

    if (result && result.ok) {
      let html = renderEntry(result.data, matchedCandidate);
      if (matchedCandidate.toLowerCase() !== word.toLowerCase()) {
        html += `<div class="qd-expanded-note">Showing results for "${escapeHtml(
          matchedCandidate
        )}" (expanded from your selection)</div>`;
      }
      popupEl.innerHTML = html;
    } else {
      popupEl.innerHTML = `
        <div class="qd-header">
          <span class="qd-word">${escapeHtml(word)}</span>
          <button class="qd-close" title="Close">&times;</button>
        </div>
        <div class="qd-error">No definition found, even after checking nearby words. Try selecting just the core word.</div>
      `;
    }
    attachCloseHandler();
    positionPopup(rect);
  }

  // ---------- event wiring ----------

  document.addEventListener("mouseup", (e) => {
    const path = e.composedPath ? e.composedPath() : [];
    if (path.includes(iconEl) || path.includes(popupEl)) return;

    setTimeout(() => {
      const info = getSelectionInfo();
      if (!info) return;
      showIcon(info.rect, info.text, info.neighbors);
    }, 5);
  });

  document.addEventListener("mousedown", (e) => {
    const path = e.composedPath ? e.composedPath() : [];
    if (path.includes(iconEl) || path.includes(popupEl)) return;
    removeAll();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") removeAll();
  });

  window.addEventListener("scroll", () => removeAll(), {
    passive: true,
    capture: true,
  });
})();
