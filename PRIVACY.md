# Privacy & Data Disclosure

**Quick Dictionary — Select to Define** is designed to collect and transmit
the absolute minimum data needed to function.

## What is sent, and when

- When you **select text** on a page: nothing is transmitted. The
  extension only detects the selection locally, in your browser, to decide
  where to place the lookup icon.
- When you **click the lookup icon**: the selected word (and, if the exact
  word isn't found, up to two neighboring words already visible on the
  page) is sent over HTTPS to the free public dictionary API at
  `https://api.dictionaryapi.dev` to retrieve its definition.

That's the only network request this extension ever makes.

## What is never collected or sent

- No browsing history, page URLs, or page content beyond the specific text
  you selected and clicked to look up.
- No analytics, telemetry, or usage tracking of any kind.
- No cookies, identifiers, or account/profile data.
- No data from private browsing sessions is read or stored.
- Nothing is sent anywhere beyond the one dictionary API call described
  above. Lookup results **are cached locally** (in your browser's own
  `storage.local`, using the browser's built-in extension storage) purely
  so repeat selections of the same word are instant — this cache never
  leaves your device and isn't a form of data transmission.

## Third-party service

Definitions are provided by [dictionaryapi.dev](https://dictionaryapi.dev),
a free, public dictionary API. Requests to it are subject to that service's
own availability and terms; this extension has no relationship with it
beyond calling its public endpoint.

## Manifest data-collection declaration

In line with Firefox's built-in data collection consent system, this
extension declares `websiteContent` (the text you select) as the only data
type it transmits, via `browser_specific_settings.gecko.data_collection_permissions`
in `manifest.json`. This is a "self-evident, single-use" transmission: it
only ever happens as the direct, immediate result of you clicking the
lookup icon on the exact text you selected.
