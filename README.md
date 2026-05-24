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
Smoke de 2026-05-24 (`FLIGHTS_PROVIDER=google-scraper node scripts/smoke.mjs`):
**funcionou** — o Google retornou dados reais (5 voos GRU→JFK, nível de preço "typical"),
sem página de consentimento ou bloqueio. Observação: o `fetch` do Node não imita o
fingerprint TLS do Chrome, então o bloqueio pode acontecer a qualquer momento; quando
acontecer, o provider devolve um `FlightProviderError` tipado (`consent`/`blocked`) e o
caminho previsto é trocar para uma API oficial (Amadeus). O default permanece `mock`.
