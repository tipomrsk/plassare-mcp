import { test } from "node:test";
import assert from "node:assert/strict";
import { MockFlightProvider } from "./mock.js";
import type { FlightSearchQuery } from "../domain.js";

const query: FlightSearchQuery = {
  origin: "GRU", destination: "JFK", departureDate: "2026-06-15",
  tripType: "one-way", seat: "economy",
  passengers: { adults: 1, children: 0, infantsInSeat: 0, infantsOnLap: 0 },
};

test("é determinístico para a mesma query", async () => {
  const p = new MockFlightProvider("BRL");
  const a = await p.searchFlights(query);
  const b = await p.searchFlights(query);
  assert.deepEqual(a.offers, b.offers);
  assert.equal(a.source, "mock");
});

test("retorna ofertas plausíveis e marca a melhor", async () => {
  const p = new MockFlightProvider("BRL");
  const r = await p.searchFlights(query);
  assert.ok(r.offers.length >= 5 && r.offers.length <= 8);
  assert.equal(r.offers[0]?.isBest, true);
  assert.equal(r.offers[0]?.price.currency, "BRL");
  assert.ok(["low", "typical", "high"].includes(r.currentPriceLevel ?? ""));
});
