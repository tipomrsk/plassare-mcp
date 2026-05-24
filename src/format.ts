import type { FlightSearchResult } from "./domain.js";

export function formatResult(result: FlightSearchResult): string {
  const { query, offers, currentPriceLevel, source, fetchedAt } = result;
  const { adults, children, infantsInSeat, infantsOnLap } = query.passengers;
  const pax = adults + children + infantsInSeat + infantsOnLap;
  const head =
    `${query.origin} → ${query.destination} · ${query.departureDate}` +
    (query.returnDate ? ` (volta ${query.returnDate})` : "") +
    ` · ${query.tripType} · ${query.seat} · ${pax} ${pax === 1 ? "passageiro" : "passageiros"}`;

  if (offers.length === 0) {
    return `${head}\nNenhum voo encontrado. (fonte: ${source}, ${fetchedAt})`;
  }

  const priceNote = currentPriceLevel ? ` · preços atuais: ${currentPriceLevel}` : "";
  const lines = offers.map((o, i) => {
    const stops =
      o.stops === "unknown" ? "escalas?" : o.stops === 0 ? "direto" : `${o.stops} escala(s)`;
    const star = o.isBest ? " ⭐" : "";
    // O preço do Google é o total da reserva (todos os passageiros). Quando há mais
    // de um, mostramos também o rateio aproximado por pessoa para evitar confusão.
    const price =
      pax > 1 && o.price.amount !== null
        ? `${o.price.text} (total · ≈ ${o.price.currency} ${Math.round(o.price.amount / pax)}/pessoa)`
        : o.price.text;
    return `${i + 1}. ${o.airline}${star} — ${o.departure} → ${o.arrival} · ${o.durationText} · ${stops} · ${price}`;
  });
  return `${head}${priceNote}\n${lines.join("\n")}\n(fonte: ${source}, ${fetchedAt})`;
}
