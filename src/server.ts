import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FlightProvider } from "./providers/types.js";
import type { Config } from "./config.js";
import { registerTools } from "./tools/index.js";

export function buildServer(provider: FlightProvider, config: Config): McpServer {
  const server = new McpServer({ name: "plassare-flights", version: "0.1.0" });
  registerTools(server, provider, config);
  return server;
}
