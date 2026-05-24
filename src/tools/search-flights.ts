import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FlightProvider } from "../providers/types.js";
import type { FlightSearchQuery } from "../domain.js";
import { isFlightProviderError } from "../domain.js";
import { applyPostProcessing } from "../postprocess.js";
import { formatResult } from "../format.js";
import { logger } from "../logger.js";

const iata = z.string().regex(/^[A-Za-z]{3}$/, "IATA de 3 letras").transform((s) => s.toUpperCase());
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "data YYYY-MM-DD");
const hhmm = z.string().regex(/^\d{2}:\d{2}$/, "horário HH:MM");

export const searchFlightsInput = {
  origin: iata,
  destination: iata,
  departureDate: date,
  returnDate: date.optional(),
  tripType: z.enum(["one-way", "round-trip"]).default("one-way"),
  seat: z.enum(["economy", "premium-economy", "business", "first"]).default("economy"),
  adults: z.number().int().min(1).max(9).default(1),
  children: z.number().int().min(0).max(8).default(0),
  infantsInSeat: z.number().int().min(0).max(8).default(0),
  infantsOnLap: z.number().int().min(0).max(8).default(0),
  maxStops: z.number().int().min(0).max(3).optional(),
  sort: z.enum(["best", "cheapest", "fastest", "none"]).default("best"),
  departAfter: hhmm.optional(),
  departBefore: hhmm.optional(),
  limit: z.number().int().min(1).max(50).default(20),
};

const offerSchema = z.object({
  airline: z.string(),
  departure: z.string(),
  arrival: z.string(),
  durationText: z.string(),
  durationMinutes: z.number().optional(),
  stops: z.union([z.number(), z.literal("unknown")]),
  price: z.object({ amount: z.number().nullable(), currency: z.string(), text: z.string() }),
  isBest: z.boolean(),
});

export const searchFlightsOutput = {
  query: z.object({
    origin: z.string(),
    destination: z.string(),
    departureDate: z.string(),
    returnDate: z.string().optional(),
    tripType: z.enum(["one-way", "round-trip"]),
    seat: z.enum(["economy", "premium-economy", "business", "first"]),
    passengers: z.object({
      adults: z.number(), children: z.number(), infantsInSeat: z.number(), infantsOnLap: z.number(),
    }),
    maxStops: z.number().optional(),
  }),
  currentPriceLevel: z.enum(["low", "typical", "high"]).optional(),
  offers: z.array(offerSchema),
  source: z.string(),
  fetchedAt: z.string(),
};

interface CrossFieldArgs {
  departureDate: string;
  returnDate?: string;
  tripType: "one-way" | "round-trip";
  adults: number;
  children: number;
  infantsInSeat: number;
  infantsOnLap: number;
}

export function validateCrossFields(a: CrossFieldArgs): string | null {
  if (a.tripType === "round-trip" && !a.returnDate) return "round-trip exige returnDate";
  if (a.tripType === "one-way" && a.returnDate) return "one-way não aceita returnDate";
  if (a.infantsOnLap > a.adults) return "infantsOnLap não pode exceder adults";
  const total = a.adults + a.children + a.infantsInSeat + a.infantsOnLap;
  if (total > 9) return "máximo de 9 passageiros no total";
  if (a.returnDate && a.returnDate < a.departureDate) return "returnDate não pode ser antes de departureDate";
  return null;
}

export function registerSearchFlights(server: McpServer, provider: FlightProvider): void {
  server.registerTool(
    "search_flights",
    {
      title: "Buscar voos",
      description: "Busca voos (ida ou ida-e-volta) com ordenação e filtros opcionais.",
      inputSchema: searchFlightsInput,
      outputSchema: searchFlightsOutput,
    },
    async (args, extra) => {
      const invalid = validateCrossFields(args);
      if (invalid) {
        return { isError: true, content: [{ type: "text", text: `Entrada inválida: ${invalid}` }] };
      }

      const query: FlightSearchQuery = {
        origin: args.origin,
        destination: args.destination,
        departureDate: args.departureDate,
        returnDate: args.returnDate,
        tripType: args.tripType,
        seat: args.seat,
        passengers: {
          adults: args.adults,
          children: args.children,
          infantsInSeat: args.infantsInSeat,
          infantsOnLap: args.infantsOnLap,
        },
        maxStops: args.maxStops,
      };

      try {
        const result = await provider.searchFlights(query, { signal: extra.signal });
        const offers = applyPostProcessing(result.offers, {
          sort: args.sort,
          limit: args.limit,
          departAfter: args.departAfter,
          departBefore: args.departBefore,
        });
        const finalResult = { ...result, offers };
        return {
          content: [{ type: "text", text: formatResult(finalResult) }],
          structuredContent: finalResult as unknown as Record<string, unknown>,
        };
      } catch (e) {
        const msg = isFlightProviderError(e)
          ? `Falha na fonte "${e.provider}" (${e.kind}): ${e.message}`
          : "Erro inesperado ao buscar voos.";
        logger.error("search_flights falhou", { error: String(e) });
        return { isError: true, content: [{ type: "text", text: msg }] };
      }
    },
  );
}
