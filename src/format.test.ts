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

test("mostra preço por pessoa quando há mais de 1 passageiro", () => {
  const multi: FlightSearchResult = {
    ...result,
    query: {
      ...result.query,
      origin: "POA", destination: "SDU", returnDate: "2026-08-02", tripType: "round-trip",
      passengers: { adults: 3, children: 0, infantsInSeat: 0, infantsOnLap: 0 },
    },
    offers: [{ ...result.offers[0]!, price: { amount: 2769, currency: "BRL", text: "R$2,769" } }],
  };
  const txt = formatResult(multi);
  assert.ok(txt.includes("3 passageiros"), "cabeçalho deve indicar a contagem");
  assert.ok(txt.includes("R$2,769"), "deve manter o total do Google");
  assert.ok(txt.includes("923/pessoa"), "2769 / 3 = 923 por pessoa");
  assert.ok(txt.includes("total"), "deve rotular o valor cheio como total");
});

test("não mostra por-pessoa com 1 passageiro", () => {
  const txt = formatResult(result);
  assert.ok(!txt.includes("/pessoa"), "sem rateio quando é 1 passageiro");
  assert.ok(txt.includes("1 passageiro"));
});
