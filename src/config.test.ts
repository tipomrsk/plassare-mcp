import { test } from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "./config.js";

test("defaults quando env vazio", () => {
  const c = loadConfig({});
  assert.equal(c.provider, "mock");
  assert.equal(c.currency, "BRL");
  assert.equal(c.lang, "en");
  assert.equal(c.timeoutMs, 15000);
});

test("lê env e valida provider", () => {
  const c = loadConfig({ FLIGHTS_PROVIDER: "google-scraper", FLIGHTS_CURRENCY: "USD", FLIGHTS_TIMEOUT_MS: "5000" });
  assert.equal(c.provider, "google-scraper");
  assert.equal(c.currency, "USD");
  assert.equal(c.timeoutMs, 5000);
});

test("provider inválido lança", () => {
  assert.throws(() => loadConfig({ FLIGHTS_PROVIDER: "sabre" }), /inválido/);
});

test("FLIGHTS_LANG do env sobrescreve o default", () => {
  assert.equal(loadConfig({ FLIGHTS_LANG: "pt-BR" }).lang, "pt-BR");
});

test("FLIGHTS_TIMEOUT_MS inválido cai no fallback 15000", () => {
  assert.equal(loadConfig({ FLIGHTS_TIMEOUT_MS: "abc" }).timeoutMs, 15000);
  assert.equal(loadConfig({ FLIGHTS_TIMEOUT_MS: "-5" }).timeoutMs, 15000);
  assert.equal(loadConfig({ FLIGHTS_TIMEOUT_MS: "0" }).timeoutMs, 15000);
});
