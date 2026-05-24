# Plassare Flight MCP — Plano de Desenvolvimento

> Servidor **MCP (Model Context Protocol)** para a agência de viagens **Plassare**.
> Conecta um agente/LLM a dados de voos. MVP básico, porém robusto, com **fonte de dados trocável**.

---

## 1. Objetivo

Construir um MCP server próprio (não depender de uma lib hobby) que permita ao Claude
buscar voos para a agência. O ponto inegociável de design:

> **A fonte de busca (scraper, API, etc.) tem que ser fácil de trocar.**

Começamos com o **scraper grátis do Google Flights** e, mais pra frente, trocamos por uma
**API oficial** (Amadeus, Sabre, Travelport, consolidadora BR...) **sem reescrever o resto**.

## 2. Onde vai rodar

- **Claude Code (terminal)** — via configuração de MCP local.
- **Claude Desktop** — via `claude_desktop_config.json`.

Ambos falam com o servidor por **stdio** (não expõe porta de rede). Ver §12.

---

## 3. Decisões já tomadas (com justificativa)

| Decisão | Escolha | Por quê |
|---|---|---|
| Linguagem | **TypeScript / Node** | Equipe/projeto da agência caminhando p/ JS/TS; SDK MCP em TS é maduro. |
| Fonte de dados (1ª) | **Scraper grátis do Google Flights** | Sem custo, sem chave, p/ validar o produto rápido. |
| Fonte de dados (futuro) | **API oficial (ex.: Amadeus)** | Estável, legal, permite reserva real. Plugável via interface. |
| Padrão central | **Camada de `FlightProvider`** | Trocar fonte = 1 arquivo novo, zero mudança no resto. |
| Default seguro | **Provider `mock` (offline)** | Sempre funciona; permite desenvolver/testar sem rede e sem depender do Google. |

### Sobre o scraper (importante)
O scraper do Google Flights é **frágil por natureza**: o Google pode mudar o HTML, exibir
páginas de consentimento ou bloquear por fingerprint de TLS. Por isso ele é **uma**
implementação atrás da interface — quando incomodar, a gente troca o provider e segue a vida.
Nada do resto do código depende dele.

---

## 4. Stack e versões (já validadas neste ambiente)

- **Node** v26 / **npm** 11 (testado: rede pro Google = HTTP 200 OK)
- **TypeScript** ^6  ·  **tsx** ^4 (dev runner)
- **@modelcontextprotocol/sdk** ^1.29  (aceita zod `^3.25 || ^4.0`)
- **zod** ^4  (validação de input das tools)
- **cheerio** ^1.2  (parsing de HTML — substitui o `selectolax` do Python)
- Protobuf: **encoder próprio, escrito à mão** (sem dependência — a mensagem é pequena)

Projeto ESM (`"type": "module"`). Com `NodeNext`, imports relativos usam extensão `.js`.

---

## 5. Arquitetura — a camada de Provider (peça central)

```
        ┌─────────────────────────────────────────────┐
        │            MCP Tools (search_flights…)        │
        │   validam input (zod) e formatam a resposta   │
        └───────────────────────┬─────────────────────┘
                                 │  fala SÓ com a interface
                                 ▼
                   ┌──────────────────────────┐
                   │   interface FlightProvider │   ← o "contrato" / swap seam
                   │   searchFlights(query)     │
                   └─────────────┬──────────────┘
            ┌────────────────────┼───────────────────────┐
            ▼                    ▼                        ▼
   MockFlightProvider   GoogleScraperProvider     AmadeusProvider (futuro)
   (offline, default)   (grátis, 1ª versão)       (API oficial, depois)
```

**Contrato (`src/providers/types.ts`):**
```ts
export interface FlightProvider {
  readonly id: string;
  searchFlights(
    query: FlightSearchQuery,
    opts?: { signal?: AbortSignal }
  ): Promise<FlightSearchResult>;
}
```

A **factory** (`src/providers/factory.ts`) escolhe o provider via env var
`FLIGHTS_PROVIDER` (`mock` | `google-scraper`). Trocar de fonte em produção = mudar
uma variável de ambiente. Adicionar Amadeus = criar `amadeus.ts` + um `case` na factory.

---

## 6. Estrutura de diretórios (alvo)

```
plassare-flight-mcp/
├── PLANO-DE-DESENVOLVIMENTO.md   ← este arquivo
├── package.json
├── tsconfig.json
├── .gitignore
├── .env.example
├── README.md
└── src/
    ├── index.ts              # entry: cria server + transporte stdio
    ├── server.ts             # buildServer(provider) — testável, sem I/O de processo
    ├── config.ts             # loadConfig() a partir de env vars
    ├── logger.ts             # log SEMPRE em stderr (stdout é do protocolo MCP!)
    ├── domain.ts             # tipos de domínio (Query, Offer, Result)
    ├── format.ts             # FlightSearchResult -> texto legível p/ o Claude
    ├── providers/
    │   ├── types.ts          # interface FlightProvider  ← swap seam
    │   ├── factory.ts        # createProvider(config)
    │   ├── mock.ts           # MockFlightProvider (offline, determinístico)
    │   └── google-scraper/
    │       ├── index.ts      # GoogleScraperProvider
    │       ├── tfs.ts        # monta a query protobuf "?tfs="
    │       ├── tfs.test.ts   # testa contra os vetores de referência (§9)
    │       └── parse.ts      # parse do HTML (seletores do §9)
    └── tools/
        ├── index.ts          # registerTools(server, provider)
        └── search-flights.ts # a tool principal
```

---

## 7. Ferramentas (MCP tools) do MVP

Em vez das 4 tools quase-duplicadas do projeto original, **1 tool rica e robusta**:

### `search_flights`
Busca voos com ordenação e filtros opcionais.

**Input (validado com zod):**
- `origin: string` — IATA de 3 letras (ex.: `"GRU"`)
- `destination: string` — IATA de 3 letras (ex.: `"JFK"`)
- `departureDate: string` — `YYYY-MM-DD`
- `returnDate?: string` — `YYYY-MM-DD` (obrigatório se `tripType = round-trip`)
- `tripType?: "one-way" | "round-trip"` (default `one-way`)
- `seat?: "economy" | "premium-economy" | "business" | "first"` (default `economy`)
- `adults?, children?, infantsInSeat?, infantsOnLap?: int` (default 1/0/0/0)
- `maxStops?: int`
- `sort?: "best" | "cheapest" | "fastest" | "none"` (default `best`)
- `departAfter?: string` / `departBefore?: string` — filtro de horário `HH:MM`
- `limit?: int` (default 20)

**Output:** `content` (texto legível) **+** `structuredContent` (JSON tipado) —
robusto e fácil de consumir por outros agentes.

### `get_server_info` (saúde/diagnóstico)
Retorna qual provider está ativo e faz um auto-teste leve. Útil pra debugar no Claude Desktop.

> Convenção de round-trip: gera 2 trechos (ida + volta com aeroportos invertidos).
> Diferente do projeto antigo, que fazia o LLM chamar a tool duas vezes.

---

## 8. Modelo de domínio (`src/domain.ts`)

```ts
export type TripType = "one-way" | "round-trip";
export type SeatClass = "economy" | "premium-economy" | "business" | "first";

export interface FlightSearchQuery {
  origin: string; destination: string;
  departureDate: string; returnDate?: string;
  tripType: TripType; seat: SeatClass;
  passengers: { adults: number; children: number; infantsInSeat: number; infantsOnLap: number };
  maxStops?: number;
}

export interface FlightOffer {
  airline: string;
  departure: string; arrival: string;     // texto cru do Google por enquanto
  durationText: string; durationMinutes?: number;
  stops: number | "unknown";
  price: { amount: number | null; currency: string; text: string };
  isBest: boolean;
}

export interface FlightSearchResult {
  query: FlightSearchQuery;
  currentPriceLevel?: string;   // "low" | "typical" | "high" (vem do Google)
  offers: FlightOffer[];
  source: string;               // id do provider
  fetchedAt: string;            // ISO timestamp
}
```

---

## 9. Referência técnica do scraper (RECON JÁ FEITO ✅)

> Extraído da lib `fast-flights==2.2`. **Não precisa redescobrir.**
> A query do Google Flights vai no parâmetro `?tfs=` = **protobuf** serializado em **base64**.

### 9.1 Schema protobuf
```protobuf
message Airport    { string airport = 2; }
message FlightData {
  string  date        = 2;
  Airport from_flight = 13;
  Airport to_flight   = 14;
  optional int32 max_stops = 5;
}
message Info {
  repeated FlightData data       = 3;
  Seat                seat       = 9;   // enum int
  repeated Passenger  passengers = 8;   // PACKED (proto3 default)
  Trip                trip       = 19;
}
enum Seat      { UNKNOWN=0; ECONOMY=1; PREMIUM_ECONOMY=2; BUSINESS=3; FIRST=4; }
enum Trip      { UNKNOWN=0; ROUND_TRIP=1; ONE_WAY=2; MULTI_CITY=3; }
enum Passenger { UNKNOWN=0; ADULT=1; CHILD=2; INFANT_IN_SEAT=3; INFANT_ON_LAP=4; }
```
**Atenção:** `passengers` (campo 8) é **packed** (wiretype 2, comprimento + varints concatenados),
não repetido simples. A serialização sai em ordem de número de campo: data(3), passengers(8), seat(9), trip(19).

### 9.2 Vetores de referência (usar como teste de unidade do `tfs.ts`)
Gerados pela lib Python — o encoder TS tem que bater **byte a byte**:

```
# A) GRU→JFK, 2026-06-15, one-way, economy, 1 adulto
b64 = GhoSCjIwMjYtMDYtMTVqBRIDR1JVcgUSA0pGS0IBAUgBmAEC
hex = 1a1a120a323032362d30362d31356a051203475255720512034a464b4201014801980102

# B) GRU→JFK, 2026-06-15, round-trip, business, 2 adultos + 1 criança + 1 infant_on_lap
#    (1 trecho só; passengers = [1,1,2,4])
b64 = GhoSCjIwMjYtMDYtMTVqBRIDR1JVcgUSA0pGS0IEAQECBEgDmAEB
hex = 1a1a120a323032362d30362d31356a051203475255720512034a464b4204010102044803980101
```

### 9.3 URL e parâmetros
```
GET https://www.google.com/travel/flights
  ?tfs=<base64 do protobuf>   (URL-encoded ao montar a query string)
  &hl=en
  &tfu=EgQIABABIgA           (constante)
  &curr=<moeda, ex. BRL>
```
Mandar headers de navegador (User-Agent Chrome desktop, `Accept-Language: en`).
**Risco:** o `fast-flights` usa `primp` com impersonação de TLS (`chrome_126`). O `fetch` do
Node não imita o fingerprint TLS → o Google **pode** bloquear ou devolver página de consentimento.
Mitigação: headers realistas + `hl=en`; se falhar, é sinal pra trocar de provider (é justamente
o objetivo da arquitetura). Modo "fallback" do fast-flights usa Playwright (navegador headless) —
fica como opção futura se quisermos insistir no scraping.

### 9.4 Seletores de parsing (HTML → cheerio)
```
Blocos de resultado : div[jsname="IWWDBc"], div[jsname="YdtKid"]   (o 1º bloco = "best")
  Itens (voos)      : ul.Rk10dc li     (p/ blocos != 0, descartar o ÚLTIMO li)
  Companhia         : div.sSHqwe.tPgKwe.ogfYpf span
  Saída / chegada   : span.mv1WYe div   ([0] = saída, [1] = chegada)
  Dias adiante      : span.bOzv6
  Duração           : li div.Ak5kof div
  Escalas           : .BbR8Ec .ogfYpf   ("Nonstop" -> 0; "1 stop" -> 1; ...)
  Atraso            : .GsCCve
  Preço             : .YMlIz.FpEdX      (limpar "$" e ",")
Nível de preço atual : span.gOatQ        ("low" / "typical" / "high")
```

---

## 10. Roadmap por fases

- [ ] **Fase 0 — Scaffold**: `package.json` (ESM), `tsconfig.json` (NodeNext, strict), `.gitignore`, `.env.example`.
- [ ] **Fase 1 — Núcleo**: `domain.ts`, `providers/types.ts` (interface), `config.ts`, `logger.ts` (stderr!), `factory.ts`.
- [ ] **Fase 2 — MockProvider**: dados determinísticos e realistas por rota. Vira o **default**.
- [ ] **Fase 3 — Server + tool**: `server.ts`, `tools/search-flights.ts`, `tools/index.ts`, `format.ts`, `index.ts`. Rodar com mock no Claude.
- [ ] **Fase 4 — Scraper**: `tfs.ts` + `tfs.test.ts` (bater nos vetores §9.2), `parse.ts`, `google-scraper/index.ts`. **Teste ao vivo** GRU→JFK.
- [ ] **Fase 5 — Robustez**: timeouts/`AbortSignal`, erros estruturados (nada de throw cru pro LLM), validação de IATA/data, limites de passageiros (≤9, infant_on_lap ≤ adults).
- [ ] **Fase 6 — Empacotar**: `npm run build`, README com configs de Claude Code + Desktop, `get_server_info`.
- [ ] **Futuro**: AmadeusProvider, hotéis, cotação voo+hotel, persistência de clientes/reservas (SQLite).

---

## 11. Como trocar de fonte depois (o objetivo de tudo)

1. Criar `src/providers/amadeus.ts` que implementa `FlightProvider`.
2. Adicionar `case "amadeus": return new AmadeusProvider(cfg)` em `factory.ts`.
3. Setar `FLIGHTS_PROVIDER=amadeus` + chaves no `.env`.

Nenhuma tool, nenhum formatter, nenhum tipo de domínio muda. Esse é o teste de que a
abstração está certa: **trocar o provider não toca em mais nada.**

Amadeus tem plano **gratuito de testes** (`developers.amadeus.com`) — dá pra desenvolver o
provider sem custo antes de ir pra produção.

---

## 12. Como rodar / configurar

### Dev (terminal)
```bash
npm install
npm run dev          # tsx src/index.ts  (provider = mock por default)
FLIGHTS_PROVIDER=google-scraper npm run dev   # usa o scraper
npm test             # testes (vetores tfs, mock provider)
npm run build        # gera dist/
```

### Claude Code
```bash
claude mcp add plassare-flights -- node /Users/tipomrsk/plassare-flight-mcp/dist/index.js
# (em dev dá pra usar: npx tsx /caminho/src/index.ts)
```

### Claude Desktop — `claude_desktop_config.json`
`~/Library/Application Support/Claude/claude_desktop_config.json`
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
Reabrir o Claude Desktop após editar. Trocar `mock` por `google-scraper` quando quiser dados reais.

---

## 13. Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Google bloqueia / muda HTML | Provider isolado; default `mock`; trocar p/ API oficial é trivial. |
| stdout poluído quebra o MCP | **Todo log vai pro stderr** (`logger.ts`). Nunca `console.log` no fluxo. |
| Input ruim do LLM | Validação zod + checagens (IATA, data, ≤9 passageiros, infant_on_lap ≤ adults). |
| Scraper trava a requisição | `AbortSignal` com timeout configurável. |
| ToS do Google (scraping) | Zona cinzenta; é etapa de protótipo. Produção = API oficial. |

---

### Estado atual
Recon técnico **concluído** (schema, vetores de teste, seletores, versões, rede OK).
Pronto pra começar a **Fase 0**. As skills que você adicionar aqui guiam a execução.
