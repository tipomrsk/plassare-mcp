import type { FlightSearchQuery, SeatClass, TripType } from "../../domain.js";

const SEAT: Record<SeatClass, number> = { economy: 1, "premium-economy": 2, business: 3, first: 4 };
const TRIP: Record<TripType, number> = { "round-trip": 1, "one-way": 2 };

function varint(n: number): number[] {
  const out: number[] = [];
  let v = n;
  do {
    const b = v & 0x7f;
    v = Math.floor(v / 128);
    out.push(v > 0 ? b | 0x80 : b);
  } while (v > 0);
  return out;
}

const tag = (field: number, wire: number): number[] => varint((field << 3) | wire);
const lenDelim = (field: number, payload: number[]): number[] => [...tag(field, 2), ...varint(payload.length), ...payload];
const bytesOf = (s: string): number[] => [...Buffer.from(s, "utf8")];
const strField = (field: number, s: string): number[] => lenDelim(field, bytesOf(s));
const airport = (code: string): number[] => strField(2, code); // message Airport { string airport = 2; }

function flightData(date: string, from: string, to: string, maxStops?: number): number[] {
  const parts: number[] = [...strField(2, date)];
  if (maxStops !== undefined) parts.push(...tag(5, 0), ...varint(maxStops));
  parts.push(...lenDelim(13, airport(from)));
  parts.push(...lenDelim(14, airport(to)));
  return parts;
}

function passengerList(p: FlightSearchQuery["passengers"]): number[] {
  const list: number[] = [];
  for (let i = 0; i < p.adults; i++) list.push(1);
  for (let i = 0; i < p.children; i++) list.push(2);
  for (let i = 0; i < p.infantsInSeat; i++) list.push(3);
  for (let i = 0; i < p.infantsOnLap; i++) list.push(4);
  return list;
}

export function encodeTfs(q: FlightSearchQuery): string {
  const segments: number[][] = [flightData(q.departureDate, q.origin, q.destination, q.maxStops)];
  if (q.tripType === "round-trip" && q.returnDate) {
    segments.push(flightData(q.returnDate, q.destination, q.origin, q.maxStops));
  }

  const info: number[] = [];
  for (const seg of segments) info.push(...lenDelim(3, seg)); // data = 3 (repeated)
  info.push(...lenDelim(8, passengerList(q.passengers))); // passengers = 8 (packed)
  info.push(...tag(9, 0), ...varint(SEAT[q.seat])); // seat = 9
  info.push(...tag(19, 0), ...varint(TRIP[q.tripType])); // trip = 19

  return Buffer.from(info).toString("base64");
}
