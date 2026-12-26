# Quick Dictionary — Select to Define (Firefox Extension)

Select a word (or a short phrase, up to 3 words) anywhere on a webpage, and a
small dictionary icon appears right next to it. Click the icon to see the
definition, phonetic spelling, part of speech, and an example sentence — all
in a small popup, without leaving the page.

## What it does
- Detects text selections of 1–3 words made with the mouse.
- Shows a small round icon just below the selected text.
- Clicking the icon looks up the first word using the free
  [dictionaryapi.dev](https://dictionaryapi.dev) API and shows the result in
  a popup card.
- Popup and icon disappear automatically on scroll, `Esc`, or clicking
  elsewhere on the page.

## Install in Firefox (temporary, for testing)
1. Download/unzip this folder somewhere on your computer.
2. Open Firefox and go to `about:debugging#/runtime/this-firefox`.
3. Click **"Load Temporary Add-on…"**.
4. Select the `manifest.json` file inside this folder.
5. The extension is now active. Select a word on any webpage to try it.

Note: temporary add-ons are removed when Firefox restarts. To keep it
permanently while developing, you can package and self-sign it, or submit it
to [addons.mozilla.org](https://addons.mozilla.org) (even as an unlisted/
self-distributed add-on) to get a permanent signed `.xpi`.

## Install permanently (signed .xpi)
Firefox requires extensions to be signed by Mozilla to install permanently
(unless you're using Firefox Developer Edition/Nightly with signing
disabled). Steps:
1. Zip the contents of this folder (not the folder itself) into a `.zip`.
2. Create a free account at https://addons.mozilla.org/developers/.
3. Submit the zip for signing (you can choose "on your own" distribution,
   unlisted) — Mozilla will email you back a signed `.xpi` file.
4. Drag the signed `.xpi` into Firefox, or install it via
   `about:addons` → gear icon → "Install Add-on From File".

## Files
- `manifest.json` — extension manifest (Manifest V3, Firefox 109+)
- `content.js` — selection detection, icon, and popup UI (rendered inside a
  Shadow DOM so the host page's CSS can never shrink, hide, or restyle it)
- `background.js` — performs the dictionary API fetch (runs with extension
  privileges, so it isn't blocked by a page's Content-Security-Policy the way
  a fetch from a content script sometimes is)
- `icons/` — toolbar/extension icons

## v1.1 fixes
- **Icon too small / misshapen**: some sites' global CSS (e.g. rules on
  `button`, `svg`, or `*`) was leaking into the injected icon. It's now
  rendered inside a Shadow DOM with `all: initial` resets, so it's fully
  isolated and always renders at the intended 42px size.
- **"No definition found" on valid words**: the API call now runs from
  `background.js` instead of the content script, so it isn't blocked by
  strict page CSPs. Selections are also cleaned of surrounding punctuation
  (e.g. selecting `"hello,"` now correctly looks up `hello`).

## v1.2 — smart selection
- **Auto word-snapping**: if you only manage to select part of a word (e.g.
  `"runn"` instead of `"running"`), the extension automatically expands your
  selection to the full word before showing the icon — you'll see the
  highlight itself snap to the complete word, so you know exactly what will
  be looked up. No more careful, pixel-precise dragging.
- **Auto-expand on miss**: if the exact selection isn't found in the
  dictionary, it automatically retries with one or two neighboring words
  added on either side (catches phrasal verbs, imprecise selections, and
  idioms like "give up"). If a broader match is found, the popup shows a
  small note telling you it expanded the search.

## Customize
- **Max selection length**: change `MAX_WORDS` in `content.js`.
- **Styling**: edit `content.css` — colors, fonts, popup width, etc.
- **Dictionary source**: swap the `API_BASE` URL in `content.js` for another
  dictionary API if you prefer (e.g., Wordnik, Oxford — those require API
  keys, so you'd add a `background.js` to store/manage a key securely).
- **Language**: dictionaryapi.dev supports other languages (e.g., `es`, `fr`,
  `de`) — change the `en` in `API_BASE` accordingly.

## Data & privacy
This extension transmits data to exactly one place: the selected word (or,
as a fallback, up to two neighboring words) is sent over HTTPS to the free
public dictionary API at `https://api.dictionaryapi.dev`, and only at the
moment you click the lookup icon. No browsing history, analytics, or any
other data is collected or transmitted. See [PRIVACY.md](./PRIVACY.md) for
full details — copy this into your AMO listing description/privacy field
when submitting, per Mozilla's "No Surprises" policy.

## Caching
Lookups are cached so repeat selections of the same word are instant and
don't hit the network again:
- **In-memory cache** — instant, used while the background script is
  active in this browser session.
- **Persistent cache** (`browser.storage.local`) — survives the background
  script going idle or Firefox restarting, so it's fast again even after a
  browser restart.
- Entries expire after **30 days** (definitions rarely change) and the
  persistent cache is capped at **500 entries**, automatically evicting the
  oldest when the cap is hit.
- Both successful lookups and "not found" results are cached, so
  repeatedly selecting the same non-word doesn't keep re-hitting the API.

## Permissions used
- `storage` — used only for the local lookup cache described above; it
  never leaves your machine.
- `host_permissions` for `api.dictionaryapi.dev` only — needed to fetch
  definitions. No other data is read, stored, or transmitted.

## AMO submission notes (v1.3)
This version was checked against Mozilla's
[Add-on Policies](https://extensionworkshop.com/documentation/publish/add-on-policies/)
and [Distribution Agreement](https://extensionworkshop.com/documentation/publish/firefox-add-on-distribution-agreement/).
One compliance fix was needed and has been applied:
- **Data collection declaration**: since Nov 3, 2025, new extensions must
  declare their data practices via Firefox's built-in consent system. Added
  `browser_specific_settings.gecko.data_collection_permissions` to
  `manifest.json`, declaring `websiteContent` (the selected text) as the
  only data type transmitted — this qualifies for **implicit consent**
  under Mozilla's policy because the transmission is user-initiated (a
  direct click), self-evident (a lookup icon on the exact text selected),
  and purpose-limited (only the selected text, nothing else).
- The manifest `description` and this README were updated to state plainly
  what data is sent and when, per the "No Surprises" policy.
- **`id` is required, not optional, for Manifest V3 on AMO.** Don't delete
  it or set it to `""` — that fails validation with "The add-on ID is
  required in Manifest Version 3 and above." It must be either an
  email-like string (`name@domain`) or a UUID wrapped in curly braces
  (`{xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx}`). This package ships with a
  generated UUID in `manifest.json` — you can keep it as-is (it's already
  unique) or swap in your own.
