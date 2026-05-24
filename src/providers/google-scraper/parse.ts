import * as cheerio from "cheerio";
import type { FlightOffer, PriceLevel } from "../../domain.js";

export interface ParsedFlights {
  offers: FlightOffer[];
  currentPriceLevel?: PriceLevel;
}

function parsePrice(text: string): number | null {
  const digits = text.replace(/[^\d]/g, "");
  return digits ? Number(digits) : null;
}

function parseDuration(text: string): number | undefined {
  const h = /(\d+)\s*(?:h|hr)/.exec(text);
  const m = /(\d+)\s*(?:m|min)/.exec(text);
  if (!h && !m) return undefined;
  return (h ? Number(h[1]) : 0) * 60 + (m ? Number(m[1]) : 0);
}

export function parseFlights(html: string, currency: string): ParsedFlights {
  const $ = cheerio.load(html);
  const offers: FlightOffer[] = [];

  $('div[jsname="IWWDBc"], div[jsname="YdtKid"]').each((blockIdx, block) => {
    const items = $(block).find("ul.Rk10dc li").toArray();
    const list = blockIdx === 0 ? items : items.slice(0, -1); // descarta o último li dos blocos != 0
    for (const li of list) {
      const $li = $(li);
      const airline = $li.find("div.sSHqwe.tPgKwe.ogfYpf span").first().text().trim();
      if (!airline) continue;

      const times = $li.find("span.mv1WYe div");
      const departure = times.eq(0).text().trim();
      const arrival = times.eq(1).text().trim();
      const durationText = $li.find("div.Ak5kof div").first().text().trim();

      const stopsText = $li.find(".BbR8Ec .ogfYpf").first().text().trim();
      const stops: number | "unknown" = /nonstop/i.test(stopsText)
        ? 0
        : Number.isFinite(parseInt(stopsText, 10))
          ? parseInt(stopsText, 10)
          : "unknown";

      const priceText = $li.find(".YMlIz.FpEdX").first().text().trim();

      offers.push({
        airline,
        departure,
        arrival,
        durationText,
        durationMinutes: parseDuration(durationText),
        stops,
        price: { amount: parsePrice(priceText), currency, text: priceText },
        isBest: blockIdx === 0,
      });
    }
  });

  const levelText = $("span.gOatQ").first().text().trim().toLowerCase();
  const currentPriceLevel = (["low", "typical", "high"] as const).find((l) => levelText.includes(l));

  return { offers, currentPriceLevel };
}
