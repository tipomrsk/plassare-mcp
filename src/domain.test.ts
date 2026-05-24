import { test } from "node:test";
import assert from "node:assert/strict";
import { FlightProviderError, isFlightProviderError } from "./domain.js";

test("FlightProviderError carrega kind e provider", () => {
  const err = new FlightProviderError("bloqueado", "blocked", "google-scraper");
  assert.equal(err.name, "FlightProviderError");
  assert.equal(err.kind, "blocked");
  assert.equal(err.provider, "google-scraper");
  assert.ok(err instanceof Error);
});

test("isFlightProviderError discrimina", () => {
  assert.equal(isFlightProviderError(new FlightProviderError("x", "unknown", "mock")), true);
  assert.equal(isFlightProviderError(new Error("x")), false);
  assert.equal(isFlightProviderError(null), false);
});
