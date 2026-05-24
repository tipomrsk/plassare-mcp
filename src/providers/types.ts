import type { FlightSearchQuery, FlightSearchResult } from "../domain.js";

export interface FlightProvider {
  readonly id: string;
  searchFlights(
    query: FlightSearchQuery,
    opts?: { signal?: AbortSignal },
  ): Promise<FlightSearchResult>;
}
