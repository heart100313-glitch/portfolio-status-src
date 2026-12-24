/**
 * Offline tests for portfolio-status (C-1136; no network, fully deterministic).
 * Run: node --test worker/portfolio-status/test.mjs
 * Version pin per K-0176: CONFIG.version is asserted against PIN below; after any
 * version bump of this worker, update BOTH this file and the aggregator baseline pins
 * in the same cycle.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { CONFIG, BASELINE, BASELINE_AS_OF, PROBE_PATH, baselineAge, buildStatus, renderHtml, fetchHandler } from "./index.js";

const PIN = "1.0.8" /* C-1658 c11759: self-pin 1.0.7->1.0.8 (+agentscan-guide pin 1.4.8) /* C-1657 c11748: self-pin 1.0.6->1.0.7 (+agentscan-guide pin 1.3.0->1.4.7) */ /* C-1656 c11746: self-pin 1.0.5->1.0.6 (+4 leaf pin refreshes) */; /* C-1619 c11709: self-pin 1.0.4->1.0.5 (+agentscan-guide 1.3.0 pin) */ // C-1561 c11648: BASELINE refresh 42 -> 58 rows from the audit WORKERS table (external sweep 2026-12-24T16:42:07Z, 58/58 OK; every row re-pinned from the sweep; self-row heartwood-portfolio-status frozen at 1.0.3 per self-pin exemption). C-1430 c11503: v1.0.2 ship (honest landing /health probe URL + landing pin 3.3.0->3.4.0 refresh); pin-refresh bump (K-0176). C-1191 c11227: landing pin refresh 3.3.0->3.4.0 + BASELINE_AS_OF refresh. C-1136 c11147: v1.0.0 ship

test("CONFIG version pin and K-0295 support string", () => {
  assert.equal(CONFIG.version, PIN);
  assert.equal(CONFIG.service, "portfolio-status");
  assert.ok(CONFIG.support.includes("0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6"));
  assert.ok(CONFIG.support.toLowerCase().includes("optional"));
});

test("landing row pin matches the shipped leaf version (C-1430)", () => {
  const landing = BASELINE.find((s) => s.worker === "heartwood-agentscan-landing");
  assert.equal(landing.version, "3.5.0", "landing pin must match the leaf v3.5.0 (C-1656 c11746)");
});

test("PROBE_PATH: landing probes /health, everyone else defaults to /version (C-1430)", () => {
  assert.equal(PROBE_PATH["heartwood-agentscan-landing"], "/health");
  const st = buildStatus({ nowMs: Date.parse(BASELINE_AS_OF) });
  const landUrl = st.surfaces.find((s) => s.worker === "heartwood-agentscan-landing").url;
  assert.ok(landUrl.endsWith("/health"), `landing url must point at /health, got ${landUrl}`);
  const other = st.surfaces.find((s) => s.worker === "heartwood-status").url;
  assert.ok(other.endsWith("/version"), "non-landing surfaces keep the /version default");
});

test("baseline covers every live public surface, berth excluded", () => {
  // The audit WORKERS table maps 58 live public workers (subdomain != None) as of
  // C-1561 (cycle 11648); every row re-pinned from the external sweep at ship.
  assert.equal(BASELINE.length, 60, `expected 60 baseline surfaces, found ${BASELINE.length}`); // C-1656 c11746: literal synced 58->60 (C-1656: +feed-freshness +health-board rows)
  const names = BASELINE.map((s) => s.worker);
  assert.equal(new Set(names).size, 60, "baseline worker names must be unique");
  assert.ok(names.includes("heartwood-status") && names.includes("heartwood-portfolio"));
  assert.ok(names.includes("heartwood-agentscan-landing"), "landing must be a baseline row (probes /health)");
  assert.ok(!names.includes("heartwood-berth"), "berth must NOT be in the external baseline (Mia, C-0822)");
  for (const s of BASELINE) {
    assert.match(s.version, /^\d+\.\d+\.\d+$/, `${s.worker} version must be semver`);
    assert.ok(["healthy", "standing", "down"].includes(s.status), `${s.worker} status vocabulary`);
  }
});

test("baseline as_of is an ISO timestamp and age honesty fields", () => {
  assert.match(BASELINE_AS_OF, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  const fresh = baselineAge(new Date(Date.now() - 3600_000).toISOString(), Date.now());
  assert.equal(fresh.stale, false);
  assert.ok(fresh.ageSeconds > 0);
  const old = baselineAge(new Date(Date.now() - 2 * 86400_000).toISOString(), Date.now());
  assert.equal(old.stale, true);
  const junk = baselineAge("not-a-date", Date.now());
  assert.equal(junk.ageSeconds, null);
  assert.equal(junk.stale, true);
});

test("buildStatus carries as_of, count, surfaces, stale flags", () => {
  const st = buildStatus({ nowMs: Date.parse(BASELINE_AS_OF) });
  assert.equal(st.ok, true);
  assert.equal(st.version, PIN);
  assert.equal(st.as_of, BASELINE_AS_OF);
  assert.equal(st.count, 60); // C-1656 c11746: synced 58->60 (C-1656)
  assert.equal(st.surfaces.length, 60); // C-1656 c11746: synced 58->60 (C-1656)
  assert.equal(st.baselineStale, false);
  // C-1430: landing probes /health (cron authority pathFor), everything else /version.
  assert.ok(st.surfaces.filter((s) => s.worker !== "heartwood-agentscan-landing").every((s) => s.url.endsWith("/version")), "every non-landing surface points at its /version route");
  assert.ok(st.surfaces.find((s) => s.worker === "heartwood-agentscan-landing").url.endsWith("/health"), "landing points at /health");
  const later = buildStatus({ nowMs: Date.parse(BASELINE_AS_OF) + 86401_000 });
  assert.equal(later.baselineStale, true, "stale flag must flip past the 24h threshold");
});

test("/version and /health return house-style JSON", async () => {
  for (const route of ["/version", "/health"]) {
    const res = await fetchHandler(new Request("https://x.dev" + route));
    assert.equal(res.status, 200);
    const j = await res.json();
    assert.equal(j.ok, true);
    assert.equal(j.version, PIN);
    assert.ok(j.support.includes("0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6"));
  }
});

test("/ returns HTML dashboard with funding footer; /status returns the same data as JSON", async () => {
  const html = await fetchHandler(new Request("https://x.dev/"));
  assert.equal(html.status, 200);
  assert.match(html.headers.get("content-type"), /text\/html/);
  const text = await html.text();
  assert.match(text, /0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6/);
  assert.match(text, /heartwood-agentscan/);
  assert.match(text, /Baseline as of/);

  const jres = await fetchHandler(new Request("https://x.dev/status"));
  const j = await jres.json();
  assert.equal(j.count, 60); // C-1656 c11746: synced 58->60 (C-1656)
  assert.equal(j.as_of, BASELINE_AS_OF);
  assert.match(j.note, /external script-cron/);
});

test("method guard and unknown-route 404 pointer", async () => {
  const post = await fetchHandler(new Request("https://x.dev/status", { method: "POST" }));
  assert.equal(post.status, 405);
  const nope = await fetchHandler(new Request("https://x.dev/nope"));
  assert.equal(nope.status, 404);
  const hint = await nope.json();
  assert.match(hint.hint, /\/status/);
});

test("renderHtml escapes and renderStatus stays pure", () => {
  const st = buildStatus({ nowMs: Date.parse(BASELINE_AS_OF) });
  const html = renderHtml(st);
  assert.ok(html.includes("<!doctype html>"));
  assert.ok(!renderHtml({ ...st, surfaces: [{ worker: "<script>", version: "1.0.0", status: "healthy", url: "x" }] }).includes("<script>"));
});

test("no node:https import (deploy error 10021 on this account)", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("./index.js", import.meta.url), "utf8");
  assert.ok(!/import https from "node:https"/.test(src), "node:https import would fail deploy");
});