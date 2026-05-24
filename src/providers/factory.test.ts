import { test } from "node:test";
import assert from "node:assert/strict";
import { createProvider } from "./factory.js";
import type { Config } from "../config.js";

const base: Config = { provider: "mock", currency: "BRL", lang: "en", timeoutMs: 15000 };

test("cria MockFlightProvider", () => {
  const p = createProvider(base);
  assert.equal(p.id, "mock");
});

test("google-scraper ainda não implementado lança claro", () => {
  assert.throws(() => createProvider({ ...base, provider: "google-scraper" }), /não implementado/);
});
