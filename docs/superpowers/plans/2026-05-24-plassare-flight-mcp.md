# Plassare Flight MCP — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir um servidor MCP (stdio) que busca voos para a agência Plassare, com a fonte de dados isolada atrás de uma interface `FlightProvider` trocável por env var.

**Architecture:** As MCP tools falam **só** com a interface `FlightProvider`. Uma factory escolhe a implementação (`mock` default, `google-scraper`, depois `amadeus`) via `FLIGHTS_PROVIDER`. Trocar de fonte = 1 arquivo novo + 1 `case`. Todo log vai pro **stderr** (stdout é do protocolo). Erros de fonte viram `FlightProviderError` tipado → a tool devolve `isError` legível, nunca throw cru pro LLM.

**Tech Stack:** Node 26 (ESM), TypeScript ^6 (NodeNext, strict), `@modelcontextprotocol/sdk` ^1.29, `zod` ^4, `cheerio` ^1.2, `tsx` ^4 (dev/test runner). Protobuf: encoder próprio à mão (sem dep). Testes: `node:test` + `node:assert` rodados via `node --import tsx`.

**Spec de referência:** `PLANO-DE-DESENVOLVIMENTO.md` (recon técnico, schema protobuf, seletores HTML). Este plano é a fonte de verdade para execução; onde divergir do spec, **siga o plano**.

### Correções aplicadas sobre o spec (verificadas)
1. **Round-trip = 2 segmentos.** O spec §9.2 só traz um vetor round-trip de **1 segmento** (vetor B). Este plano mantém B como teste de unidade do encoder **e** adiciona o **vetor C** (2 segmentos, ida+volta invertida) gerado e validado — é o que o código produz de verdade. Vetores A e B foram confirmados byte-a-byte contra os goldens do spec.
2. **Modelo de erro.** `domain.ts` ganha `FlightProviderError` (com `kind`) + `isFlightProviderError`, que o spec §8 não definia mas as fases 5/§13 exigiam.
3. **`outputSchema`.** A tool `search_flights` declara `outputSchema` (zod) — requisito do SDK para devolver `structuredContent`, ausente no spec §7.
4. **`server-info.ts`.** A tool `get_server_info` (spec §7) ganha arquivo próprio, faltante no §6.
5. **Validação cross-field** (returnDate obrigatório em round-trip, `infantsOnLap ≤ adults`, total ≤ 9) roda **no handler** da tool, porque o `inputSchema` do SDK é um `ZodRawShape` e não carrega `superRefine`.

### Convenções de execução
- **Test runner (verificado neste ambiente):** `npm test` → `node --import tsx --test "src/**/*.test.ts"`.
- **Imports relativos usam extensão `.js`** (NodeNext), mesmo apontando para arquivos `.ts`. O `tsx` resolve.
- **Commits frequentes:** um commit por task concluída (mensagem sugerida em cada task).
- **TDD:** onde há comportamento, o teste falho vem antes da implementação. Arquivos só-de-tipos não têm teste próprio — são exercitados pelos consumidores.

---

### Task 0: Scaffold do projeto

**Files:**
- Create: `package.json`, `tsconfig.json`, `tsconfig.build.json`, `.gitignore`, `.env.example`

- [ ] **Step 1: Inicializar git**

Run:
```bash
cd /Users/tipomrsk/plassare-flight-mcp && git init
```
Expected: `Initialized empty Git repository...`

- [ ] **Step 2: Criar `package.json`**

```json
{
  "name": "plassare-flight-mcp",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "bin": { "plassare-flights": "dist/index.js" },
  "scripts": {
    "dev": "tsx src/index.ts",
    "build": "tsc -p tsconfig.build.json",
    "start": "node dist/index.js",
    "typecheck": "tsc --noEmit",
    "test": "node --import tsx --test \"src/**/*.test.ts\""
  },
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.29.0",
    "cheerio": "^1.2.0",
    "zod": "^4.0.0"
  },
  "devDependencies": {
    "@types/node": "^26.0.0",
    "tsx": "^4.22.0",
    "typescript": "^6.0.0"
  }
}
```

- [ ] **Step 3: Criar `tsconfig.json`** (usado por `typecheck` — inclui testes)

```json
{
  "compilerOptions": {
    "target": "ES2023",
    "lib": ["ES2023"],
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "verbatimModuleSyntax": true,
    "outDir": "dist",
    "rootDir": "src",
    "sourceMap": true
  },
  "include": ["src/**/*.ts"]
}
```

- [ ] **Step 4: Criar `tsconfig.build.json`** (usado por `build` — exclui testes)

```json
{
  "extends": "./tsconfig.json",
  "exclude": ["src/**/*.test.ts"]
}
```

- [ ] **Step 5: Criar `.gitignore`**

```gitignore
node_modules/
dist/
.env
*.log
```

- [ ] **Step 6: Criar `.env.example`**

```dotenv
# Fonte de dados: "mock" (default, offline) ou "google-scraper"
FLIGHTS_PROVIDER=mock
# Moeda das ofertas (ex.: BRL, USD)
FLIGHTS_CURRENCY=BRL
# Idioma da página do Google (mantenha "en" — seletores foram mapeados em inglês)
FLIGHTS_LANG=en
# Timeout por requisição do scraper, em ms
FLIGHTS_TIMEOUT_MS=15000
```

- [ ] **Step 7: Instalar dependências**

Run: `npm install`
Expected: cria `node_modules/` e `package-lock.json`, sem erros de peer dependency (SDK aceita zod ^4).

- [ ] **Step 8: Commit**

```bash
git add -A && git commit -m "chore: scaffold ESM/TS + tooling"
```

---

### Task 1: Modelo de domínio + erro tipado

**Files:**
- Create: `src/domain.ts`
- Test: `src/domain.test.ts`

- [ ] **Step 1: Escrever o teste falho** (`src/domain.test.ts`)

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { FlightProviderError, isFlightProviderError } from "./domain.js";

test("FlightProviderError carrega kind e provider", () => {
  const err = new FlightProviderError("bloqueado", "blocked", "google-scraper");
  assert.equal(err.name, "FlightProviderError");
  assert.equal(err.kind, "blocked");
  assert.equal(err.provider, "google-scraper");
  assert.ok(err instanceof Error);
});

test("isFlightProviderError discrimina", () => {
  assert.equal(isFlightProviderError(new FlightProviderError("x", "unknown", "mock")), true);
  assert.equal(isFlightProviderError(new Error("x")), false);
  assert.equal(isFlightProviderError(null), false);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL — `Cannot find module './domain.js'` (ainda não existe).

- [ ] **Step 3: Implementar `src/domain.ts`**

```ts
export type TripType = "one-way" | "round-trip";
export type SeatClass = "economy" | "premium-economy" | "business" | "first";
export type SortOrder = "best" | "cheapest" | "fastest" | "none";
export type PriceLevel = "low" | "typical" | "high";

export interface Passengers {
  adults: number;
  children: number;
  infantsInSeat: number;
  infantsOnLap: number;
}

export interface FlightSearchQuery {
  origin: string;
  destination: string;
  departureDate: string;
  returnDate?: string;
  tripType: TripType;
  seat: SeatClass;
  passengers: Passengers;
  maxStops?: number;
}

export interface FlightOffer {
  airline: string;
  departure: string;
  arrival: string;
  durationText: string;
  durationMinutes?: number;
  stops: number | "unknown";
  price: { amount: number | null; currency: string; text: string };
  isBest: boolean;
}

export interface FlightSearchResult {
  query: FlightSearchQuery;
  currentPriceLevel?: PriceLevel;
  offers: FlightOffer[];
  source: string;
  fetchedAt: string;
}

export type ProviderErrorKind =
  | "blocked"
  | "consent"
  | "network"
  | "timeout"
  | "parse"
  | "unknown";

export class FlightProviderError extends Error {
  readonly kind: ProviderErrorKind;
  readonly provider: string;
  constructor(
    message: string,
    kind: ProviderErrorKind,
    provider: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "FlightProviderError";
    this.kind = kind;
    this.provider = provider;
  }
}

export function isFlightProviderError(e: unknown): e is FlightProviderError {
  return e instanceof FlightProviderError;
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS (2 testes).

- [ ] **Step 5: Commit**

```bash
git add src/domain.ts src/domain.test.ts && git commit -m "feat: domain types + FlightProviderError"
```

---

### Task 2: Interface do provider, config e logger

**Files:**
- Create: `src/providers/types.ts`, `src/config.ts`, `src/logger.ts`
- Test: `src/config.test.ts`, `src/logger.test.ts`

- [ ] **Step 1: Escrever os testes falhos**

`src/config.test.ts`:
```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "./config.js";

test("defaults quando env vazio", () => {
  const c = loadConfig({});
  assert.equal(c.provider, "mock");
  assert.equal(c.currency, "BRL");
  assert.equal(c.lang, "en");
  assert.equal(c.timeoutMs, 15000);
});

test("lê env e valida provider", () => {
  const c = loadConfig({ FLIGHTS_PROVIDER: "google-scraper", FLIGHTS_CURRENCY: "USD", FLIGHTS_TIMEOUT_MS: "5000" });
  assert.equal(c.provider, "google-scraper");
  assert.equal(c.currency, "USD");
  assert.equal(c.timeoutMs, 5000);
});

test("provider inválido lança", () => {
  assert.throws(() => loadConfig({ FLIGHTS_PROVIDER: "sabre" }), /inválido/);
});
```

`src/logger.test.ts`:
```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { logger } from "./logger.js";

test("logger escreve no stderr, nunca no stdout", () => {
  const errChunks: string[] = [];
  const outChunks: string[] = [];
  const origErr = process.stderr.write.bind(process.stderr);
  const origOut = process.stdout.write.bind(process.stdout);
  process.stderr.write = ((s: string) => { errChunks.push(String(s)); return true; }) as typeof process.stderr.write;
  process.stdout.write = ((s: string) => { outChunks.push(String(s)); return true; }) as typeof process.stdout.write;
  try {
    logger.info("oi", { a: 1 });
    logger.error("ruim");
  } finally {
    process.stderr.write = origErr;
    process.stdout.write = origOut;
  }
  assert.equal(outChunks.length, 0);
  assert.ok(errChunks.join("").includes("INFO oi"));
  assert.ok(errChunks.join("").includes("ERROR ruim"));
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL — módulos `./config.js` e `./logger.js` não existem.

- [ ] **Step 3: Implementar `src/providers/types.ts`**

```ts
import type { FlightSearchQuery, FlightSearchResult } from "../domain.js";

export interface FlightProvider {
  readonly id: string;
  searchFlights(
    query: FlightSearchQuery,
    opts?: { signal?: AbortSignal },
  ): Promise<FlightSearchResult>;
}
```

- [ ] **Step 4: Implementar `src/config.ts`**

```ts
export type ProviderId = "mock" | "google-scraper";

export interface Config {
  provider: ProviderId;
  currency: string;
  lang: string;
  timeoutMs: number;
}

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const provider = env.FLIGHTS_PROVIDER ?? "mock";
  if (provider !== "mock" && provider !== "google-scraper") {
    throw new Error(`FLIGHTS_PROVIDER inválido: "${provider}" (use "mock" ou "google-scraper")`);
  }
  const timeoutMs = Number(env.FLIGHTS_TIMEOUT_MS ?? "15000");
  return {
    provider,
    currency: env.FLIGHTS_CURRENCY ?? "BRL",
    lang: env.FLIGHTS_LANG ?? "en",
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 15000,
  };
}
```

- [ ] **Step 5: Implementar `src/logger.ts`**

```ts
type Meta = Record<string, unknown> | undefined;

function emit(level: string, msg: string, meta: Meta): void {
  const ts = new Date().toISOString();
  const tail = meta === undefined ? "" : ` ${JSON.stringify(meta)}`;
  process.stderr.write(`[${ts}] ${level} ${msg}${tail}\n`);
}

export const logger = {
  info: (msg: string, meta?: Meta) => emit("INFO", msg, meta),
  warn: (msg: string, meta?: Meta) => emit("WARN", msg, meta),
  error: (msg: string, meta?: Meta) => emit("ERROR", msg, meta),
};
```

- [ ] **Step 6: Rodar e ver passar**

Run: `npm test`
Expected: PASS (domain + config + logger).

- [ ] **Step 7: Commit**

```bash
git add src/providers/types.ts src/config.ts src/logger.ts src/config.test.ts src/logger.test.ts
git commit -m "feat: FlightProvider interface + config + stderr logger"
```

---

### Task 3: MockFlightProvider (default offline)

**Files:**
- Create: `src/providers/mock.ts`
- Test: `src/providers/mock.test.ts`

- [ ] **Step 1: Escrever o teste falho** (`src/providers/mock.test.ts`)

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { MockFlightProvider } from "./mock.js";
import type { FlightSearchQuery } from "../domain.js";

const query: FlightSearchQuery = {
  origin: "GRU", destination: "JFK", departureDate: "2026-06-15",
  tripType: "one-way", seat: "economy",
  passengers: { adults: 1, children: 0, infantsInSeat: 0, infantsOnLap: 0 },
};

test("é determinístico para a mesma query", async () => {
  const p = new MockFlightProvider("BRL");
  const a = await p.searchFlights(query);
  const b = await p.searchFlights(query);
  assert.deepEqual(a.offers, b.offers);
  assert.equal(a.source, "mock");
});

test("retorna ofertas plausíveis e marca a melhor", async () => {
  const p = new MockFlightProvider("BRL");
  const r = await p.searchFlights(query);
  assert.ok(r.offers.length >= 5 && r.offers.length <= 8);
  assert.equal(r.offers[0]?.isBest, true);
  assert.equal(r.offers[0]?.price.currency, "BRL");
  assert.ok(["low", "typical", "high"].includes(r.currentPriceLevel ?? ""));
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL — `./mock.js` não existe.

- [ ] **Step 3: Implementar `src/providers/mock.ts`**

```ts
import type { FlightProvider } from "./types.js";
import type { FlightSearchQuery, FlightSearchResult, FlightOffer, PriceLevel } from "../domain.js";

const AIRLINES = ["LATAM", "GOL", "Azul", "American Airlines", "United", "Delta"];
const LEVELS: PriceLevel[] = ["low", "typical", "high"];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const pad = (n: number) => String(n).padStart(2, "0");

export class MockFlightProvider implements FlightProvider {
  readonly id = "mock";
  constructor(private readonly currency = "BRL") {}

  async searchFlights(query: FlightSearchQuery): Promise<FlightSearchResult> {
    const seed = hash(`${query.origin}-${query.destination}-${query.departureDate}-${query.seat}`);
    const count = 5 + (seed % 4); // 5..8, determinístico
    const offers: FlightOffer[] = [];
    for (let i = 0; i < count; i++) {
      const s = hash(`${seed}:${i}`);
      const stops = s % 3;
      const durMin = 480 + (s % 360) + stops * 90;
      const amount = 1800 + (s % 4200) + stops * 120;
      const depH = 6 + (s % 16);
      const arrH = (depH + Math.floor(durMin / 60)) % 24;
      offers.push({
        airline: AIRLINES[s % AIRLINES.length]!,
        departure: `${query.departureDate} ${pad(depH)}:${pad(s % 60)}`,
        arrival: `${query.departureDate} ${pad(arrH)}:${pad((s * 7) % 60)}`,
        durationText: `${Math.floor(durMin / 60)}h ${durMin % 60}m`,
        durationMinutes: durMin,
        stops,
        price: { amount, currency: this.currency, text: `${this.currency} ${amount}` },
        isBest: i === 0,
      });
    }
    return {
      query,
      currentPriceLevel: LEVELS[seed % LEVELS.length],
      offers,
      source: this.id,
      fetchedAt: new Date().toISOString(),
    };
  }
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/providers/mock.ts src/providers/mock.test.ts && git commit -m "feat: deterministic MockFlightProvider"
```

---

### Task 4: Factory de providers

**Files:**
- Create: `src/providers/factory.ts`
- Test: `src/providers/factory.test.ts`

> Nesta task a factory conhece só o `mock`. O `case "google-scraper"` lança um erro claro até a Task 13 plugá-lo.

- [ ] **Step 1: Escrever o teste falho** (`src/providers/factory.test.ts`)

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { createProvider } from "./factory.js";
import type { Config } from "../config.js";

const base: Config = { provider: "mock", currency: "BRL", lang: "en", timeoutMs: 15000 };

test("cria MockFlightProvider", () => {
  const p = createProvider(base);
  assert.equal(p.id, "mock");
});

test("google-scraper ainda não implementado lança claro", () => {
  assert.throws(() => createProvider({ ...base, provider: "google-scraper" }), /não implementado/);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL — `./factory.js` não existe.

- [ ] **Step 3: Implementar `src/providers/factory.ts`**

```ts
import type { Config } from "../config.js";
import type { FlightProvider } from "./types.js";
import { MockFlightProvider } from "./mock.js";

export function createProvider(config: Config): FlightProvider {
  switch (config.provider) {
    case "mock":
      return new MockFlightProvider(config.currency);
    case "google-scraper":
      // Plugado na Task 13 (google-scraper/index.ts).
      throw new Error('provider "google-scraper" ainda não implementado');
    default: {
      const exhaustive: never = config.provider;
      throw new Error(`provider desconhecido: ${String(exhaustive)}`);
    }
  }
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/providers/factory.ts src/providers/factory.test.ts && git commit -m "feat: provider factory (mock)"
```

---

### Task 5: Pós-processamento (sort / filtro de horário / limit)

**Files:**
- Create: `src/postprocess.ts`
- Test: `src/postprocess.test.ts`

> `maxStops` vai dentro da query do provider (o scraper o coloca no protobuf). `sort`, `departAfter/Before` e `limit` são responsabilidade da tool e operam sobre as ofertas já retornadas — agnóstico de fonte.

- [ ] **Step 1: Escrever o teste falho** (`src/postprocess.test.ts`)

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyPostProcessing } from "./postprocess.js";
import type { FlightOffer } from "./domain.js";

const offer = (over: Partial<FlightOffer>): FlightOffer => ({
  airline: "X", departure: "2026-06-15 08:00", arrival: "2026-06-15 18:00",
  durationText: "10h", durationMinutes: 600, stops: 0,
  price: { amount: 1000, currency: "BRL", text: "BRL 1000" }, isBest: false, ...over,
});

const offers: FlightOffer[] = [
  offer({ price: { amount: 3000, currency: "BRL", text: "BRL 3000" }, durationMinutes: 500, departure: "2026-06-15 06:00" }),
  offer({ price: { amount: 1000, currency: "BRL", text: "BRL 1000" }, durationMinutes: 900, departure: "2026-06-15 12:00" }),
  offer({ price: { amount: 2000, currency: "BRL", text: "BRL 2000" }, durationMinutes: 700, departure: "2026-06-15 20:00" }),
];

test("cheapest ordena por preço", () => {
  const r = applyPostProcessing(offers, { sort: "cheapest", limit: 20 });
  assert.deepEqual(r.map(o => o.price.amount), [1000, 2000, 3000]);
});

test("fastest ordena por duração", () => {
  const r = applyPostProcessing(offers, { sort: "fastest", limit: 20 });
  assert.deepEqual(r.map(o => o.durationMinutes), [500, 700, 900]);
});

test("limit corta e departAfter filtra", () => {
  const r = applyPostProcessing(offers, { sort: "none", limit: 2, departAfter: "10:00" });
  assert.equal(r.length, 2);
  assert.ok(r.every(o => o.departure.includes("12:00") || o.departure.includes("20:00")));
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL — `./postprocess.js` não existe.

- [ ] **Step 3: Implementar `src/postprocess.ts`**

```ts
import type { FlightOffer, SortOrder } from "./domain.js";

export interface PostProcessOptions {
  sort: SortOrder;
  limit: number;
  departAfter?: string;
  departBefore?: string;
}

function depTime(offer: FlightOffer): string {
  const m = /(\d{2}:\d{2})/.exec(offer.departure);
  return m ? m[1]! : "";
}

export function applyPostProcessing(offers: FlightOffer[], opts: PostProcessOptions): FlightOffer[] {
  let out = offers;
  if (opts.departAfter) out = out.filter((o) => depTime(o) >= opts.departAfter!);
  if (opts.departBefore) out = out.filter((o) => depTime(o) <= opts.departBefore!);

  const sorted = [...out];
  switch (opts.sort) {
    case "cheapest":
      sorted.sort((a, b) => (a.price.amount ?? Infinity) - (b.price.amount ?? Infinity));
      break;
    case "fastest":
      sorted.sort((a, b) => (a.durationMinutes ?? Infinity) - (b.durationMinutes ?? Infinity));
      break;
    case "best":
      sorted.sort((a, b) => Number(b.isBest) - Number(a.isBest));
      break;
    case "none":
      break;
  }
  return sorted.slice(0, opts.limit);
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/postprocess.ts src/postprocess.test.ts && git commit -m "feat: sort/filter/limit post-processing"
```

---

### Task 6: Formatter (resultado → texto legível)

**Files:**
- Create: `src/format.ts`
- Test: `src/format.test.ts`

- [ ] **Step 1: Escrever o teste falho** (`src/format.test.ts`)

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { formatResult } from "./format.js";
import type { FlightSearchResult } from "./domain.js";

const result: FlightSearchResult = {
  query: {
    origin: "GRU", destination: "JFK", departureDate: "2026-06-15",
    tripType: "one-way", seat: "economy",
    passengers: { adults: 1, children: 0, infantsInSeat: 0, infantsOnLap: 0 },
  },
  currentPriceLevel: "typical",
  offers: [{
    airline: "LATAM", departure: "2026-06-15 08:00", arrival: "2026-06-15 18:00",
    durationText: "10h", durationMinutes: 600, stops: 0,
    price: { amount: 3200, currency: "BRL", text: "BRL 3200" }, isBest: true,
  }],
  source: "mock", fetchedAt: "2026-05-24T00:00:00.000Z",
};

test("formata cabeçalho, oferta e fonte", () => {
  const txt = formatResult(result);
  assert.ok(txt.includes("GRU → JFK"));
  assert.ok(txt.includes("LATAM"));
  assert.ok(txt.includes("direto"));
  assert.ok(txt.includes("BRL 3200"));
  assert.ok(txt.includes("fonte: mock"));
});

test("caso vazio é explícito", () => {
  const txt = formatResult({ ...result, offers: [] });
  assert.ok(txt.includes("Nenhum voo encontrado"));
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL — `./format.js` não existe.

- [ ] **Step 3: Implementar `src/format.ts`**

```ts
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
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/format.ts src/format.test.ts && git commit -m "feat: human-readable result formatter"
```

---

### Task 7: Tool `search_flights` (schema + validação cross-field)

**Files:**
- Create: `src/tools/search-flights.ts`
- Test: `src/tools/search-flights.test.ts`

> O `inputSchema` do SDK é um `ZodRawShape` (valida campo-a-campo + defaults + coerção). Regras cruzadas vão em `validateCrossFields`, exportada e testada isoladamente. O handler completo é exercitado de ponta a ponta na Task 9 (in-memory transport).

- [ ] **Step 1: Escrever o teste falho** (`src/tools/search-flights.test.ts`)

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCrossFields } from "./search-flights.js";

const base = {
  origin: "GRU", destination: "JFK", departureDate: "2026-06-15",
  returnDate: undefined as string | undefined,
  tripType: "one-way" as const, seat: "economy" as const,
  adults: 1, children: 0, infantsInSeat: 0, infantsOnLap: 0,
};

test("round-trip exige returnDate", () => {
  assert.match(validateCrossFields({ ...base, tripType: "round-trip" })!, /returnDate/);
  assert.equal(validateCrossFields({ ...base, tripType: "round-trip", returnDate: "2026-06-22" }), null);
});

test("infantsOnLap não excede adults", () => {
  assert.match(validateCrossFields({ ...base, infantsOnLap: 2 })!, /infantsOnLap/);
});

test("total de passageiros <= 9", () => {
  assert.match(validateCrossFields({ ...base, adults: 9, children: 1 })!, /9 passageiros/);
});

test("returnDate não pode ser antes da ida", () => {
  assert.match(
    validateCrossFields({ ...base, tripType: "round-trip", returnDate: "2026-06-10" })!,
    /antes/,
  );
});

test("entrada válida retorna null", () => {
  assert.equal(validateCrossFields(base), null);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL — `./search-flights.js` não existe.

- [ ] **Step 3: Implementar `src/tools/search-flights.ts`**

```ts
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
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS (testes de `validateCrossFields`).

- [ ] **Step 5: Commit**

```bash
git add src/tools/search-flights.ts src/tools/search-flights.test.ts
git commit -m "feat: search_flights tool (zod in/out + cross-field validation)"
```

---

### Task 8: Tool `get_server_info`

**Files:**
- Create: `src/tools/server-info.ts`

> Sem teste de unidade próprio — é exercitada no teste de integração (Task 9). É um arquivo pequeno de diagnóstico.

- [ ] **Step 1: Implementar `src/tools/server-info.ts`**

```ts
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
```

- [ ] **Step 2: Verificar tipos**

Run: `npm run typecheck`
Expected: sem erros.

- [ ] **Step 3: Commit**

```bash
git add src/tools/server-info.ts && git commit -m "feat: get_server_info diagnostics tool"
```

---

### Task 9: Wiring do server + teste de integração

**Files:**
- Create: `src/tools/index.ts`, `src/server.ts`
- Test: `src/server.test.ts`

- [ ] **Step 1: Escrever o teste falho** (`src/server.test.ts`)

```ts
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
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL — `./server.js` não existe.

- [ ] **Step 3: Implementar `src/tools/index.ts`**

```ts
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FlightProvider } from "../providers/types.js";
import type { Config } from "../config.js";
import { registerSearchFlights } from "./search-flights.js";
import { registerServerInfo } from "./server-info.js";

export function registerTools(server: McpServer, provider: FlightProvider, config: Config): void {
  registerSearchFlights(server, provider);
  registerServerInfo(server, provider, config);
}
```

- [ ] **Step 4: Implementar `src/server.ts`**

```ts
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FlightProvider } from "./providers/types.js";
import type { Config } from "./config.js";
import { registerTools } from "./tools/index.js";

export function buildServer(provider: FlightProvider, config: Config): McpServer {
  const server = new McpServer({ name: "plassare-flights", version: "0.1.0" });
  registerTools(server, provider, config);
  return server;
}
```

- [ ] **Step 5: Rodar e ver passar**

Run: `npm test`
Expected: PASS (3 testes de integração + todos os anteriores).

- [ ] **Step 6: Commit**

```bash
git add src/server.ts src/tools/index.ts src/server.test.ts
git commit -m "feat: buildServer + tool registration + in-memory integration test"
```

---

### Task 10: Entrypoint stdio + script de smoke + smoke com mock

**Files:**
- Create: `src/index.ts`, `scripts/smoke.mjs`

- [ ] **Step 1: Implementar `src/index.ts`**

```ts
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
```

- [ ] **Step 2: Criar `scripts/smoke.mjs`** (cliente MCP real via stdio — confiável, sem montar JSON-RPC na mão)

```js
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
```

- [ ] **Step 3: Typecheck do projeto inteiro**

Run: `npm run typecheck`
Expected: sem erros.

- [ ] **Step 4: Smoke com mock**

Run: `node scripts/smoke.mjs`
Expected: `tools: get_server_info, search_flights`, depois `isError: false` e o texto formatado com ~5 ofertas `GRU → JFK`.

- [ ] **Step 5: Commit**

```bash
git add src/index.ts scripts/smoke.mjs && git commit -m "feat: stdio entrypoint + smoke client"
```

---

### Task 11: Encoder `tfs` (protobuf → base64)

**Files:**
- Create: `src/providers/google-scraper/tfs.ts`
- Test: `src/providers/google-scraper/tfs.test.ts`

> **Vetores golden (verificados neste ambiente):** A e B batem com o spec §9.2; C é round-trip de 2 segmentos gerado pelo mesmo encoder. O encoder serializa por número de campo: `data(3)` repetido, `passengers(8)` packed, `seat(9)`, `trip(19)`; dentro de `FlightData`: `date(2)`, `max_stops(5)` se presente, `from(13)`, `to(14)`.
> **Nota de risco:** não há golden com `maxStops`; a posição de `max_stops(5)` (logo após a data) é a ordem-por-campo do protobuf, mas não foi confirmada contra a lib de referência. Se o Google rejeitar buscas com `maxStops`, regenerar um vetor pelo `fast-flights` e ajustar.

- [ ] **Step 1: Escrever o teste falho** (`src/providers/google-scraper/tfs.test.ts`)

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeTfs } from "./tfs.js";
import type { FlightSearchQuery } from "../../domain.js";

const pax = (over: Partial<FlightSearchQuery["passengers"]> = {}) => ({
  adults: 1, children: 0, infantsInSeat: 0, infantsOnLap: 0, ...over,
});

// A) GRU->JFK 2026-06-15, one-way, economy, 1 adulto
test("vetor A (one-way)", () => {
  const q: FlightSearchQuery = {
    origin: "GRU", destination: "JFK", departureDate: "2026-06-15",
    tripType: "one-way", seat: "economy", passengers: pax(),
  };
  assert.equal(encodeTfs(q), "GhoSCjIwMjYtMDYtMTVqBRIDR1JVcgUSA0pGS0IBAUgBmAEC");
});

// B) GRU->JFK 2026-06-15, round-trip SEM returnDate (1 segmento), business, [adult,adult,child,infant_on_lap]
test("vetor B (round-trip 1 segmento — edge do encoder)", () => {
  const q: FlightSearchQuery = {
    origin: "GRU", destination: "JFK", departureDate: "2026-06-15",
    tripType: "round-trip", seat: "business",
    passengers: pax({ adults: 2, children: 1, infantsOnLap: 1 }),
  };
  assert.equal(encodeTfs(q), "GhoSCjIwMjYtMDYtMTVqBRIDR1JVcgUSA0pGS0IEAQECBEgDmAEB");
});

// C) round-trip REAL com 2 segmentos: GRU->JFK 2026-06-15, volta JFK->GRU 2026-06-22
test("vetor C (round-trip 2 segmentos)", () => {
  const q: FlightSearchQuery = {
    origin: "GRU", destination: "JFK", departureDate: "2026-06-15", returnDate: "2026-06-22",
    tripType: "round-trip", seat: "economy", passengers: pax(),
  };
  assert.equal(
    encodeTfs(q),
    "GhoSCjIwMjYtMDYtMTVqBRIDR1JVcgUSA0pGSxoaEgoyMDI2LTA2LTIyagUSA0pGS3IFEgNHUlVCAQFIAZgBAQ==",
  );
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL — `./tfs.js` não existe.

- [ ] **Step 3: Implementar `src/providers/google-scraper/tfs.ts`**

```ts
import type { FlightSearchQuery, SeatClass, TripType } from "../../domain.js";

const SEAT: Record<SeatClass, number> = { economy: 1, "premium-economy": 2, business: 3, first: 4 };
const TRIP: Record<TripType, number> = { "round-trip": 1, "one-way": 2 };

function varint(n: number): number[] {
  const out: number[] = [];
  let v = n;
  do {
    const b = v & 0x7f;
    v = Math.floor(v / 128);
    out.push(v > 0 ? b | 0x80 : b);
  } while (v > 0);
  return out;
}

const tag = (field: number, wire: number): number[] => varint((field << 3) | wire);
const lenDelim = (field: number, payload: number[]): number[] => [...tag(field, 2), ...varint(payload.length), ...payload];
const bytesOf = (s: string): number[] => [...Buffer.from(s, "utf8")];
const strField = (field: number, s: string): number[] => lenDelim(field, bytesOf(s));
const airport = (code: string): number[] => strField(2, code); // message Airport { string airport = 2; }

function flightData(date: string, from: string, to: string, maxStops?: number): number[] {
  const parts: number[] = [...strField(2, date)];
  if (maxStops !== undefined) parts.push(...tag(5, 0), ...varint(maxStops));
  parts.push(...lenDelim(13, airport(from)));
  parts.push(...lenDelim(14, airport(to)));
  return parts;
}

function passengerList(p: FlightSearchQuery["passengers"]): number[] {
  const list: number[] = [];
  for (let i = 0; i < p.adults; i++) list.push(1);
  for (let i = 0; i < p.children; i++) list.push(2);
  for (let i = 0; i < p.infantsInSeat; i++) list.push(3);
  for (let i = 0; i < p.infantsOnLap; i++) list.push(4);
  return list;
}

export function encodeTfs(q: FlightSearchQuery): string {
  const segments: number[][] = [flightData(q.departureDate, q.origin, q.destination, q.maxStops)];
  if (q.tripType === "round-trip" && q.returnDate) {
    segments.push(flightData(q.returnDate, q.destination, q.origin, q.maxStops));
  }

  const info: number[] = [];
  for (const seg of segments) info.push(...lenDelim(3, seg)); // data = 3 (repeated)
  info.push(...lenDelim(8, passengerList(q.passengers))); // passengers = 8 (packed)
  info.push(...tag(9, 0), ...varint(SEAT[q.seat])); // seat = 9
  info.push(...tag(19, 0), ...varint(TRIP[q.tripType])); // trip = 19

  return Buffer.from(info).toString("base64");
}
```

- [ ] **Step 4: Rodar e ver passar (byte-a-byte)**

Run: `npm test`
Expected: PASS — os três vetores batem exatamente.

- [ ] **Step 5: Commit**

```bash
git add src/providers/google-scraper/tfs.ts src/providers/google-scraper/tfs.test.ts
git commit -m "feat: hand-rolled tfs protobuf encoder (vetores A/B/C)"
```

---

### Task 12: Parser de HTML (cheerio)

**Files:**
- Create: `src/providers/google-scraper/parse.ts`
- Test: `src/providers/google-scraper/parse.test.ts`

> O fixture do teste é HTML **sintético** com os mesmos `jsname`/classes do spec §9.4 — testa a lógica de parsing, não o HTML real do Google (que muda e é frágil). A validação contra HTML real é o smoke ao vivo da Task 13.

- [ ] **Step 1: Escrever o teste falho** (`src/providers/google-scraper/parse.test.ts`)

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseFlights } from "./parse.js";

const html = `
<div jsname="IWWDBc">
  <ul class="Rk10dc">
    <li>
      <div class="sSHqwe tPgKwe ogfYpf"><span>LATAM</span></div>
      <span class="mv1WYe"><div>08:00</div><div>18:00</div></span>
      <div class="Ak5kof"><div>10 hr</div></div>
      <div class="BbR8Ec"><div class="ogfYpf">Nonstop</div></div>
      <div class="YMlIz FpEdX"><span>R$ 3.200</span></div>
    </li>
  </ul>
</div>
<span class="gOatQ">Prices are currently typical</span>
`;

test("extrai uma oferta com os campos mapeados", () => {
  const { offers, currentPriceLevel } = parseFlights(html, "BRL");
  assert.equal(offers.length, 1);
  const o = offers[0]!;
  assert.equal(o.airline, "LATAM");
  assert.equal(o.departure, "08:00");
  assert.equal(o.arrival, "18:00");
  assert.equal(o.stops, 0);
  assert.equal(o.durationMinutes, 600);
  assert.equal(o.price.amount, 3200);
  assert.equal(o.isBest, true);
  assert.equal(currentPriceLevel, "typical");
});

test("HTML sem resultados → lista vazia, sem throw", () => {
  const { offers } = parseFlights("<html><body>nada</body></html>", "BRL");
  assert.deepEqual(offers, []);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL — `./parse.js` não existe.

- [ ] **Step 3: Implementar `src/providers/google-scraper/parse.ts`**

```ts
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
      const departure = $(times.get(0)).text().trim();
      const arrival = $(times.get(1)).text().trim();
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
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/providers/google-scraper/parse.ts src/providers/google-scraper/parse.test.ts
git commit -m "feat: cheerio HTML parser for Google Flights"
```

---

### Task 13: GoogleScraperProvider + wiring na factory + smoke ao vivo

**Files:**
- Create: `src/providers/google-scraper/index.ts`
- Modify: `src/providers/factory.ts` (trocar o `throw` pelo provider real)

- [ ] **Step 1: Implementar `src/providers/google-scraper/index.ts`**

```ts
import { encodeTfs } from "./tfs.js";
import { parseFlights } from "./parse.js";
import type { FlightProvider } from "../types.js";
import type { Config } from "../../config.js";
import type { FlightSearchQuery, FlightSearchResult } from "../../domain.js";
import { FlightProviderError } from "../../domain.js";

const TFU = "EgQIABABIgA";
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

export class GoogleScraperProvider implements FlightProvider {
  readonly id = "google-scraper";
  constructor(private readonly config: Config) {}

  async searchFlights(query: FlightSearchQuery, opts?: { signal?: AbortSignal }): Promise<FlightSearchResult> {
    const url = new URL("https://www.google.com/travel/flights");
    url.searchParams.set("tfs", encodeTfs(query));
    url.searchParams.set("hl", this.config.lang);
    url.searchParams.set("tfu", TFU);
    url.searchParams.set("curr", this.config.currency);

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.config.timeoutMs);
    if (opts?.signal) opts.signal.addEventListener("abort", () => ctrl.abort(), { once: true });

    let html: string;
    try {
      const res = await fetch(url, {
        signal: ctrl.signal,
        headers: {
          "User-Agent": UA,
          "Accept-Language": "en-US,en;q=0.9",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
      });
      if (!res.ok) {
        throw new FlightProviderError(
          `HTTP ${res.status}`,
          res.status === 429 || res.status === 403 ? "blocked" : "network",
          this.id,
        );
      }
      html = await res.text();
    } catch (e) {
      clearTimeout(timer);
      if (e instanceof FlightProviderError) throw e;
      const kind = (e as { name?: string })?.name === "AbortError" ? "timeout" : "network";
      throw new FlightProviderError(`fetch falhou: ${String(e)}`, kind, this.id, { cause: e });
    }
    clearTimeout(timer);

    if (/consent\.google\.com|Before you continue|Antes de continuar/i.test(html)) {
      throw new FlightProviderError("página de consentimento do Google", "consent", this.id);
    }

    let parsed;
    try {
      parsed = parseFlights(html, this.config.currency);
    } catch (e) {
      throw new FlightProviderError("falha ao parsear HTML", "parse", this.id, { cause: e });
    }

    return {
      query,
      currentPriceLevel: parsed.currentPriceLevel,
      offers: parsed.offers,
      source: this.id,
      fetchedAt: new Date().toISOString(),
    };
  }
}
```

- [ ] **Step 2: Plugar na factory** — em `src/providers/factory.ts`

Adicionar o import no topo:
```ts
import { GoogleScraperProvider } from "./google-scraper/index.js";
```
E trocar o corpo do `case "google-scraper"` (que hoje lança) por:
```ts
    case "google-scraper":
      return new GoogleScraperProvider(config);
```

- [ ] **Step 3: Atualizar o teste da factory** — em `src/providers/factory.test.ts`

Substituir o teste `google-scraper ainda não implementado lança claro` por:
```ts
test("cria GoogleScraperProvider", () => {
  const p = createProvider({ ...base, provider: "google-scraper" });
  assert.equal(p.id, "google-scraper");
});
```

- [ ] **Step 4: Rodar a suíte e o typecheck**

Run: `npm test && npm run typecheck`
Expected: PASS (suíte verde, sem erros de tipo).

- [ ] **Step 5: Smoke ao vivo (manual, pode falhar — é esperado)**

Run: `FLIGHTS_PROVIDER=google-scraper node scripts/smoke.mjs`
Expected: idealmente o texto com ofertas reais e `isError: false`. **Se vier `isError: true` com mensagem `consent`/`blocked`/`parse`**, isso é o sinal previsto pela arquitetura (fingerprint TLS do `fetch` ≠ Chrome): o `mock` continua o default e a troca para API oficial fica trivial. Registrar o resultado no README.

- [ ] **Step 6: Commit**

```bash
git add src/providers/google-scraper/index.ts src/providers/factory.ts src/providers/factory.test.ts
git commit -m "feat: GoogleScraperProvider + factory wiring"
```

---

### Task 14: README, build e registro no Claude

**Files:**
- Create: `README.md`

- [ ] **Step 1: Escrever `README.md`**

````markdown
# Plassare Flight MCP

Servidor MCP (stdio) que busca voos para a agência Plassare. Fonte de dados trocável
via `FLIGHTS_PROVIDER` (`mock` default · `google-scraper`). Veja o design em
`PLANO-DE-DESENVOLVIMENTO.md` e o plano de execução em `docs/superpowers/plans/`.

## Tools
- `search_flights` — busca ida/ida-e-volta, com `sort`, filtros de horário e `limit`.
- `get_server_info` — diagnóstico: provider ativo + auto-teste.

## Dev
```bash
npm install
npm run dev        # provider = mock (default)
npm test           # vetores tfs (A/B/C), mock, parser, integração
npm run build      # gera dist/
FLIGHTS_PROVIDER=google-scraper npm run dev   # scraper (pode ser bloqueado pelo Google)
```

## Variáveis de ambiente
| Var | Default | Descrição |
|---|---|---|
| `FLIGHTS_PROVIDER` | `mock` | `mock` ou `google-scraper` |
| `FLIGHTS_CURRENCY` | `BRL` | moeda das ofertas |
| `FLIGHTS_LANG` | `en` | idioma da página (manter `en`) |
| `FLIGHTS_TIMEOUT_MS` | `15000` | timeout do scraper |

## Claude Code
```bash
npm run build
claude mcp add plassare-flights -- node /Users/tipomrsk/plassare-flight-mcp/dist/index.js
```

## Claude Desktop
`~/Library/Application Support/Claude/claude_desktop_config.json`:
```json
{
  "mcpServers": {
    "plassare-flights": {
      "command": "node",
      "args": ["/Users/tipomrsk/plassare-flight-mcp/dist/index.js"],
      "env": { "FLIGHTS_PROVIDER": "mock", "FLIGHTS_CURRENCY": "BRL" }
    }
  }
}
```
Reabrir o Claude Desktop após editar.

## Trocar de fonte (Amadeus etc.)
1. `src/providers/amadeus.ts` implementando `FlightProvider`.
2. `case "amadeus": return new AmadeusProvider(config)` na factory + tipo em `ProviderId`.
3. `FLIGHTS_PROVIDER=amadeus` + chaves no `.env`. Nenhuma tool/formatter/domínio muda.

## Status do scraper ao vivo
> Anotar aqui o resultado do smoke da Task 13 (funcionou / consent / blocked).
````

- [ ] **Step 2: Build de produção**

Run: `npm run build`
Expected: gera `dist/index.js` e demais arquivos compilados, sem erros. (Testes não vão pro `dist/`.)

- [ ] **Step 3: Smoke do build**

Run: `node scripts/smoke.mjs dist`
Expected: `tools: get_server_info, search_flights` e `isError: false` rodando contra `dist/index.js`.

- [ ] **Step 4: Commit**

```bash
git add README.md && git commit -m "docs: README com configs de Claude Code/Desktop"
```

---

## Verificação final (rodar antes de declarar pronto)

- [ ] `npm test` — toda a suíte verde (domain, config, logger, mock, factory, postprocess, format, search-flights, server, tfs, parse).
- [ ] `npm run typecheck` — zero erros.
- [ ] `npm run build` — gera `dist/` sem erros; smoke do `dist/index.js` lista as duas tools.
- [ ] Vetores `tfs` A/B/C passam byte-a-byte.
- [ ] Smoke ao vivo do scraper anotado no README (sucesso OU sinal de bloqueio — ambos são resultado válido).

## Futuro (fora deste MVP)
`AmadeusProvider` (plano grátis em developers.amadeus.com), hotéis, cotação voo+hotel, persistência de clientes/reservas (SQLite). Cada um é um plano próprio.
