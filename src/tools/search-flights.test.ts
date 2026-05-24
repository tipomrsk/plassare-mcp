import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCrossFields } from "./search-flights.js";

const base = {
  origin: "GRU", destination: "JFK", departureDate: "2026-06-15",
  returnDate: undefined as string | undefined,
  tripType: "one-way" as const, seat: "economy" as const,
  adults: 1, children: 0, infantsInSeat: 0, infantsOnLap: 0,
};

test("round-trip exige returnDate", () => {
  assert.match(validateCrossFields({ ...base, tripType: "round-trip" })!, /returnDate/);
  assert.equal(validateCrossFields({ ...base, tripType: "round-trip", returnDate: "2026-06-22" }), null);
});

test("infantsOnLap não excede adults", () => {
  assert.match(validateCrossFields({ ...base, infantsOnLap: 2 })!, /infantsOnLap/);
});

test("total de passageiros <= 9", () => {
  assert.match(validateCrossFields({ ...base, adults: 9, children: 1 })!, /9 passageiros/);
});

test("returnDate não pode ser antes da ida", () => {
  assert.match(
    validateCrossFields({ ...base, tripType: "round-trip", returnDate: "2026-06-10" })!,
    /antes/,
  );
});

test("one-way não aceita returnDate", () => {
  assert.match(validateCrossFields({ ...base, returnDate: "2026-06-22" })!, /one-way/);
});

test("entrada válida retorna null", () => {
  assert.equal(validateCrossFields(base), null);
});
