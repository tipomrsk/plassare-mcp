import type { Config } from "../config.js";
import type { FlightProvider } from "./types.js";
import { MockFlightProvider } from "./mock.js";

export function createProvider(config: Config): FlightProvider {
  switch (config.provider) {
    case "mock":
      return new MockFlightProvider(config.currency);
    case "google-scraper":
      // Plugado na Task 13 (google-scraper/index.ts).
      throw new Error('provider "google-scraper" ainda não implementado');
    default: {
      const exhaustive: never = config.provider;
      throw new Error(`provider desconhecido: ${String(exhaustive)}`);
    }
  }
}
