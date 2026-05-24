import type { FlightSearchResult } from "./domain.js";

export function formatResult(result: FlightSearchResult): string {
  const { query, offers, currentPriceLevel, source, fetchedAt } = result;
  const head =
    `${query.origin} → ${query.destination} · ${query.departureDate}` +
    (query.returnDate ? ` (volta ${query.returnDate})` : "") +
    ` · ${query.tripType} · ${query.seat}`;

  if (offers.length === 0) {
    return `${head}\nNenhum voo encontrado. (fonte: ${source}, ${fetchedAt})`;
  }

  const priceNote = currentPriceLevel ? ` · preços atuais: ${currentPriceLevel}` : "";
  const lines = offers.map((o, i) => {
    const stops =
      o.stops === "unknown" ? "escalas?" : o.stops === 0 ? "direto" : `${o.stops} escala(s)`;
    const star = o.isBest ? " ⭐" : "";
    return `${i + 1}. ${o.airline}${star} — ${o.departure} → ${o.arrival} · ${o.durationText} · ${stops} · ${o.price.text}`;
  });
  return `${head}${priceNote}\n${lines.join("\n")}\n(fonte: ${source}, ${fetchedAt})`;
}
