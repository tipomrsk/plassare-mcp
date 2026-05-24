// Sobe o server via stdio e exercita as tools. Uso:
//   node scripts/smoke.mjs           -> dev (tsx src/index.ts)
//   node scripts/smoke.mjs dist      -> build (node dist/index.js)
// FLIGHTS_PROVIDER controla a fonte (default mock).
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const target = process.argv[2] ?? "dev";
const spawn = target === "dist"
  ? { command: "node", args: ["dist/index.js"] }
  : { command: "npx", args: ["tsx", "src/index.ts"] };

const transport = new StdioClientTransport({
  command: spawn.command,
  args: spawn.args,
  env: { ...process.env, FLIGHTS_PROVIDER: process.env.FLIGHTS_PROVIDER ?? "mock" },
});
const client = new Client({ name: "smoke", version: "0.0.0" });
await client.connect(transport);

const { tools } = await client.listTools();
console.log("tools:", tools.map((t) => t.name).sort().join(", "));

const res = await client.callTool({
  name: "search_flights",
  arguments: { origin: "GRU", destination: "JFK", departureDate: "2026-06-15", limit: 5 },
});
console.log("isError:", res.isError ?? false);
console.log(res.content?.[0]?.text ?? "(sem texto)");

await client.close();
