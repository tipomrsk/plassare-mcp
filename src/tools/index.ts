import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FlightProvider } from "../providers/types.js";
import type { Config } from "../config.js";
import { registerSearchFlights } from "./search-flights.js";
import { registerServerInfo } from "./server-info.js";

export function registerTools(server: McpServer, provider: FlightProvider, config: Config): void {
  registerSearchFlights(server, provider);
  registerServerInfo(server, provider, config);
}
