import type { Config } from "../config.js";
import type { FlightProvider } from "./types.js";
import { MockFlightProvider } from "./mock.js";
import { GoogleScraperProvider } from "./google-scraper/index.js";

export function createProvider(config: Config): FlightProvider {
  switch (config.provider) {
    case "mock":
      return new MockFlightProvider(config.currency);
    case "google-scraper":
      return new GoogleScraperProvider(config);
    default: {
      const exhaustive: never = config.provider;
      throw new Error(`provider desconhecido: ${String(exhaustive)}`);
    }
  }
}
