import type { FlightProvider } from "./types.js";
import type { FlightSearchQuery, FlightSearchResult, FlightOffer, PriceLevel } from "../domain.js";

const AIRLINES = ["LATAM", "GOL", "Azul", "American Airlines", "United", "Delta"];
const LEVELS: PriceLevel[] = ["low", "typical", "high"];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const pad = (n: number) => String(n).padStart(2, "0");

export class MockFlightProvider implements FlightProvider {
  readonly id = "mock";
  constructor(private readonly currency = "BRL") {}

  async searchFlights(query: FlightSearchQuery): Promise<FlightSearchResult> {
    const seed = hash(`${query.origin}-${query.destination}-${query.departureDate}-${query.seat}`);
    const count = 5 + (seed % 4); // 5..8, determinístico
    const offers: FlightOffer[] = [];
    for (let i = 0; i < count; i++) {
      const s = hash(`${seed}:${i}`);
      const stops = s % 3;
      const durMin = 480 + (s % 360) + stops * 90;
      const amount = 1800 + (s % 4200) + stops * 120;
      const depH = 6 + (s % 16);
      const arrH = (depH + Math.floor(durMin / 60)) % 24;
      offers.push({
        airline: AIRLINES[s % AIRLINES.length]!,
        departure: `${query.departureDate} ${pad(depH)}:${pad(s % 60)}`,
        arrival: `${query.departureDate} ${pad(arrH)}:${pad((s * 7) % 60)}`,
        durationText: `${Math.floor(durMin / 60)}h ${durMin % 60}m`,
        durationMinutes: durMin,
        stops,
        price: { amount, currency: this.currency, text: `${this.currency} ${amount}` },
        isBest: i === 0,
      });
    }
    return {
      query,
      currentPriceLevel: LEVELS[seed % LEVELS.length],
      offers,
      source: this.id,
      fetchedAt: new Date().toISOString(),
    };
  }
}
