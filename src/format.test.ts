import { test } from "node:test";
import assert from "node:assert/strict";
import { formatResult } from "./format.js";
import type { FlightSearchResult } from "./domain.js";

const result: FlightSearchResult = {
  query: {
    origin: "GRU", destination: "JFK", departureDate: "2026-06-15",
    tripType: "one-way", seat: "economy",
    passengers: { adults: 1, children: 0, infantsInSeat: 0, infantsOnLap: 0 },
  },
  currentPriceLevel: "typical",
  offers: [{
    airline: "LATAM", departure: "2026-06-15 08:00", arrival: "2026-06-15 18:00",
    durationText: "10h", durationMinutes: 600, stops: 0,
    price: { amount: 3200, currency: "BRL", text: "BRL 3200" }, isBest: true,
  }],
  source: "mock", fetchedAt: "2026-05-24T00:00:00.000Z",
};

test("formata cabeçalho, oferta e fonte", () => {
  const txt = formatResult(result);
  assert.ok(txt.includes("GRU → JFK"));
  assert.ok(txt.includes("LATAM"));
  assert.ok(txt.includes("direto"));
  assert.ok(txt.includes("BRL 3200"));
  assert.ok(txt.includes("fonte: mock"));
});

test("caso vazio é explícito", () => {
  const txt = formatResult({ ...result, offers: [] });
  assert.ok(txt.includes("Nenhum voo encontrado"));
});
