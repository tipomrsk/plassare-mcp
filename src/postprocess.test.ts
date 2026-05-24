import { test } from "node:test";
import assert from "node:assert/strict";
import { applyPostProcessing } from "./postprocess.js";
import type { FlightOffer } from "./domain.js";

const offer = (over: Partial<FlightOffer>): FlightOffer => ({
  airline: "X", departure: "2026-06-15 08:00", arrival: "2026-06-15 18:00",
  durationText: "10h", durationMinutes: 600, stops: 0,
  price: { amount: 1000, currency: "BRL", text: "BRL 1000" }, isBest: false, ...over,
});

const offers: FlightOffer[] = [
  offer({ price: { amount: 3000, currency: "BRL", text: "BRL 3000" }, durationMinutes: 500, departure: "2026-06-15 06:00" }),
  offer({ price: { amount: 1000, currency: "BRL", text: "BRL 1000" }, durationMinutes: 900, departure: "2026-06-15 12:00" }),
  offer({ price: { amount: 2000, currency: "BRL", text: "BRL 2000" }, durationMinutes: 700, departure: "2026-06-15 20:00" }),
];

test("cheapest ordena por preço", () => {
  const r = applyPostProcessing(offers, { sort: "cheapest", limit: 20 });
  assert.deepEqual(r.map(o => o.price.amount), [1000, 2000, 3000]);
});

test("fastest ordena por duração", () => {
  const r = applyPostProcessing(offers, { sort: "fastest", limit: 20 });
  assert.deepEqual(r.map(o => o.durationMinutes), [500, 700, 900]);
});

test("limit corta e departAfter filtra", () => {
  const r = applyPostProcessing(offers, { sort: "none", limit: 2, departAfter: "10:00" });
  assert.equal(r.length, 2);
  assert.ok(r.every(o => o.departure.includes("12:00") || o.departure.includes("20:00")));
});
