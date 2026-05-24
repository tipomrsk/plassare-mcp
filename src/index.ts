import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadConfig } from "./config.js";
import { createProvider } from "./providers/factory.js";
import { buildServer } from "./server.js";
import { logger } from "./logger.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const provider = createProvider(config);
  const server = buildServer(provider, config);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  logger.info("plassare-flights MCP no ar (stdio)", { provider: provider.id, currency: config.currency });
}

main().catch((e) => {
  logger.error("falha ao iniciar", { error: String(e) });
  process.exit(1);
});
