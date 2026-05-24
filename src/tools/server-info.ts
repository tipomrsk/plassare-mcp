import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FlightProvider } from "../providers/types.js";
import type { Config } from "../config.js";
import { isFlightProviderError } from "../domain.js";

function inOneWeek(): string {
  const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export function registerServerInfo(server: McpServer, provider: FlightProvider, config: Config): void {
  server.registerTool(
    "get_server_info",
    {
      title: "Info do servidor",
      description: "Diagnóstico: qual provider está ativo + auto-teste leve.",
      inputSchema: {},
      outputSchema: {
        provider: z.string(),
        currency: z.string(),
        lang: z.string(),
        selfTest: z.string(),
      },
    },
    async () => {
      let selfTest: string;
      try {
        const r = await provider.searchFlights({
          origin: "GRU", destination: "JFK", departureDate: inOneWeek(),
          tripType: "one-way", seat: "economy",
          passengers: { adults: 1, children: 0, infantsInSeat: 0, infantsOnLap: 0 },
        });
        selfTest = `ok (${r.offers.length} ofertas via ${r.source})`;
      } catch (e) {
        selfTest = isFlightProviderError(e) ? `falhou: ${e.kind}` : "falhou: erro inesperado";
      }
      const info = { provider: provider.id, currency: config.currency, lang: config.lang, selfTest };
      return { content: [{ type: "text", text: JSON.stringify(info, null, 2) }], structuredContent: info };
    },
  );
}
