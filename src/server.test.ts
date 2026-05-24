import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { buildServer } from "./server.js";
import { MockFlightProvider } from "./providers/mock.js";
import type { Config } from "./config.js";

const config: Config = { provider: "mock", currency: "BRL", lang: "en", timeoutMs: 15000 };

async function connect() {
  const server = buildServer(new MockFlightProvider("BRL"), config);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0.0.0" });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return { client };
}

test("lista as duas tools", async () => {
  const { client } = await connect();
  const { tools } = await client.listTools();
  const names = tools.map((t) => t.name).sort();
  assert.deepEqual(names, ["get_server_info", "search_flights"]);
  await client.close();
});

test("search_flights retorna structuredContent com ofertas", async () => {
  const { client } = await connect();
  const res = await client.callTool({
    name: "search_flights",
    arguments: { origin: "gru", destination: "jfk", departureDate: "2026-06-15", sort: "cheapest", limit: 3 },
  });
  assert.notEqual(res.isError, true);
  const sc = res.structuredContent as { offers: unknown[]; source: string };
  assert.ok(Array.isArray(sc.offers));
  assert.ok(sc.offers.length <= 3);
  assert.equal(sc.source, "mock");
  await client.close();
});

test("entrada inválida vira isError, não exceção", async () => {
  const { client } = await connect();
  const res = await client.callTool({
    name: "search_flights",
    arguments: { origin: "gru", destination: "jfk", departureDate: "2026-06-15", tripType: "round-trip" },
  });
  assert.equal(res.isError, true);
  await client.close();
});
