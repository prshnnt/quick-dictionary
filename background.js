const API_BASE = "https://api.dictionaryapi.dev/api/v2/entries/en/";

// ---------- cache config ----------
const CACHE_KEY_PREFIX = "qd-cache:";
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days — definitions don't change often
const MAX_STORED_ENTRIES = 500; // cap persistent cache size

// Fast in-memory cache. Lives as long as the background script stays alive
// (cleared if Firefox suspends the event page after a period of
// inactivity — the storage.local cache below covers that case).
const memoryCache = new Map();

function cacheKey(word) {
  return CACHE_KEY_PREFIX + word.toLowerCase().trim();
}

function isFresh(entry) {
  return entry && Date.now() - entry.timestamp < CACHE_TTL_MS;
}

async function getFromStorage(key) {
  try {
    const result = await browser.storage.local.get(key);
    return result[key] || null;
  } catch (e) {
    return null;
  }
}

async function saveToStorage(key, entry) {
  try {
    await browser.storage.local.set({ [key]: entry });
    trimStorageIfNeeded(); // fire-and-forget, no need to await
  } catch (e) {
    // storage quota issues, etc. — non-fatal, in-memory cache still works
  }
}

let trimInFlight = false;
async function trimStorageIfNeeded() {
  if (trimInFlight) return;
  trimInFlight = true;
  try {
    const all = await browser.storage.local.get(null);
    const entries = Object.entries(all).filter(([k]) =>
      k.startsWith(CACHE_KEY_PREFIX)
    );
    if (entries.length > MAX_STORED_ENTRIES) {
      entries.sort((a, b) => (a[1]?.timestamp || 0) - (b[1]?.timestamp || 0));
      const toRemove = entries
        .slice(0, entries.length - MAX_STORED_ENTRIES)
        .map(([k]) => k);
      if (toRemove.length) await browser.storage.local.remove(toRemove);
    }
  } catch (e) {
    // non-fatal
  } finally {
    trimInFlight = false;
  }
}

async function fetchFromApi(word) {
  const res = await fetch(API_BASE + encodeURIComponent(word.toLowerCase()));
  if (!res.ok) {
    return { ok: false, error: `not-found (${res.status})` };
  }
  const data = await res.json();
  return { ok: true, data };
}

async function lookupWord(word) {
  const key = cacheKey(word);

  // 1) in-memory — instant, no meaningful overhead
  const mem = memoryCache.get(key);
  if (isFresh(mem)) {
    return { ...mem.result, fromCache: true };
  }

  // 2) persistent cache — still much faster than a network round trip
  const stored = await getFromStorage(key);
  if (isFresh(stored)) {
    memoryCache.set(key, stored);
    return { ...stored.result, fromCache: true };
  }

  // 3) network — only when nothing fresh is cached
  const result = await fetchFromApi(word);

  // Cache successes AND clean "not found" misses, so repeatedly selecting
  // a non-word doesn't keep re-hitting the network either.
  const entry = { result, timestamp: Date.now() };
  memoryCache.set(key, entry);
  saveToStorage(key, entry); // don't block the response on this

  return { ...result, fromCache: false };
}

browser.runtime.onMessage.addListener((message) => {
  if (!message || message.type !== "qd-define") return;
  return lookupWord(message.word)
    .then((result) => result)
    .catch((err) => ({ ok: false, error: String(err) }));
});
