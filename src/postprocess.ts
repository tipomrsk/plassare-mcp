import type { FlightOffer, SortOrder } from "./domain.js";

export interface PostProcessOptions {
  sort: SortOrder;
  limit: number;
  departAfter?: string;
  departBefore?: string;
}

function depTime(offer: FlightOffer): string {
  const m = /(\d{2}:\d{2})/.exec(offer.departure);
  return m ? m[1]! : "";
}

export function applyPostProcessing(offers: FlightOffer[], opts: PostProcessOptions): FlightOffer[] {
  let out = offers;
  if (opts.departAfter) out = out.filter((o) => depTime(o) >= opts.departAfter!);
  if (opts.departBefore) out = out.filter((o) => depTime(o) <= opts.departBefore!);

  const sorted = [...out];
  switch (opts.sort) {
    case "cheapest":
      sorted.sort((a, b) => (a.price.amount ?? Infinity) - (b.price.amount ?? Infinity));
      break;
    case "fastest":
      sorted.sort((a, b) => (a.durationMinutes ?? Infinity) - (b.durationMinutes ?? Infinity));
      break;
    case "best":
      sorted.sort((a, b) => Number(b.isBest) - Number(a.isBest));
      break;
    case "none":
      break;
  }
  return sorted.slice(0, opts.limit);
}
