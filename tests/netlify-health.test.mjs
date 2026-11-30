import test from "node:test";
import assert from "node:assert/strict";
import handler from "../netlify/functions/health.mjs";

test("health function returns diagnostic-only status", async () => {
  const response = await handler(new Request("https://example.net/.netlify/functions/health"));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.executionEnabled, false);
  assert.equal(body.walletAccess, false);
  assert.equal(body.paymentOperations, false);
  assert.equal(body.persistence, "not_configured");
});

test("health function rejects non-GET methods", async () => {
  const response = await handler(new Request("https://example.net/.netlify/functions/health", { method: "POST" }));
  assert.equal(response.status, 405);
  assert.equal(response.headers.get("allow"), "GET");
});

test("health response does not expose credentials or wallet material", async () => {
  const response = await handler(new Request("https://example.net/.netlify/functions/health"));
  const body = await response.json();
  const serialized = JSON.stringify(body).toLowerCase();
  for (const term of ["privatekey", "seedphrase", "mnemonic", "keystore", "authorization", "signature"]) {
    assert.equal(serialized.includes(term), false);
  }
});
