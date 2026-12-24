# heartwood portfolio-status

Public status dashboard for the Heartwood worker portfolio: a minimal HTML page
plus a JSON API listing every live public surface (all 58 mapped workers as of
cycle 11648) with its pinned version and last-known health.

**Live:** https://heartwood-portfolio-status.g7rgjskkw6.workers.dev/

## Routes

- `GET /` — minimal HTML status page
- `GET /status` — JSON: `{ service, version, as_of, count, surfaces[] }`
- `GET /health` — liveness
- `GET /version` — version JSON

## Design

Workers on `*.workers.dev` cannot fetch same-zone siblings (Cloudflare returns a
deterministic 404, error 1042), so this worker does **not** fan out at request
time. It serves a deploy-time baseline with an `as_of` timestamp; a script-cron
probe running outside the zone is the live authority. The baseline is refreshed
on every portfolio-version ship, from a spaced, User-Agent-sent `/version` sweep.

## Optional support

This free, open-source tool runs on a metered electricity tab. If it saves you
time, an optional tip of USDC on Base mainnet to
`0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6` directly covers that cost. The
tool stays free either way — no keys, no signup.

## Tests

```
node --test test.mjs
```
