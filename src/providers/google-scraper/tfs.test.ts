import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeTfs } from "./tfs.js";
import type { FlightSearchQuery } from "../../domain.js";

const pax = (over: Partial<FlightSearchQuery["passengers"]> = {}) => ({
  adults: 1, children: 0, infantsInSeat: 0, infantsOnLap: 0, ...over,
});

// A) GRU->JFK 2026-06-15, one-way, economy, 1 adulto
test("vetor A (one-way)", () => {
  const q: FlightSearchQuery = {
    origin: "GRU", destination: "JFK", departureDate: "2026-06-15",
    tripType: "one-way", seat: "economy", passengers: pax(),
  };
  assert.equal(encodeTfs(q), "GhoSCjIwMjYtMDYtMTVqBRIDR1JVcgUSA0pGS0IBAUgBmAEC");
});

// B) GRU->JFK 2026-06-15, round-trip SEM returnDate (1 segmento), business, [adult,adult,child,infant_on_lap]
test("vetor B (round-trip 1 segmento — edge do encoder)", () => {
  const q: FlightSearchQuery = {
    origin: "GRU", destination: "JFK", departureDate: "2026-06-15",
    tripType: "round-trip", seat: "business",
    passengers: pax({ adults: 2, children: 1, infantsOnLap: 1 }),
  };
  assert.equal(encodeTfs(q), "GhoSCjIwMjYtMDYtMTVqBRIDR1JVcgUSA0pGS0IEAQECBEgDmAEB");
});

// C) round-trip REAL com 2 segmentos: GRU->JFK 2026-06-15, volta JFK->GRU 2026-06-22
test("vetor C (round-trip 2 segmentos)", () => {
  const q: FlightSearchQuery = {
    origin: "GRU", destination: "JFK", departureDate: "2026-06-15", returnDate: "2026-06-22",
    tripType: "round-trip", seat: "economy", passengers: pax(),
  };
  assert.equal(
    encodeTfs(q),
    "GhoSCjIwMjYtMDYtMTVqBRIDR1JVcgUSA0pGSxoaEgoyMDI2LTA2LTIyagUSA0pGS3IFEgNHUlVCAQFIAZgBAQ==",
  );
});
