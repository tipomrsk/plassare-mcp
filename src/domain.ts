export type TripType = "one-way" | "round-trip";
export type SeatClass = "economy" | "premium-economy" | "business" | "first";
export type SortOrder = "best" | "cheapest" | "fastest" | "none";
export type PriceLevel = "low" | "typical" | "high";

export interface Passengers {
  adults: number;
  children: number;
  infantsInSeat: number;
  infantsOnLap: number;
}

export interface FlightSearchQuery {
  origin: string;
  destination: string;
  departureDate: string;
  returnDate?: string;
  tripType: TripType;
  seat: SeatClass;
  passengers: Passengers;
  maxStops?: number;
}

export interface FlightOffer {
  airline: string;
  departure: string;
  arrival: string;
  durationText: string;
  durationMinutes?: number;
  stops: number | "unknown";
  price: { amount: number | null; currency: string; text: string };
  isBest: boolean;
}

export interface FlightSearchResult {
  query: FlightSearchQuery;
  currentPriceLevel?: PriceLevel;
  offers: FlightOffer[];
  source: string;
  fetchedAt: string;
}

export type ProviderErrorKind =
  | "blocked"
  | "consent"
  | "network"
  | "timeout"
  | "parse"
  | "unknown";

export class FlightProviderError extends Error {
  readonly kind: ProviderErrorKind;
  readonly provider: string;
  constructor(
    message: string,
    kind: ProviderErrorKind,
    provider: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "FlightProviderError";
    this.kind = kind;
    this.provider = provider;
  }
}

export function isFlightProviderError(e: unknown): e is FlightProviderError {
  return e instanceof FlightProviderError;
}
