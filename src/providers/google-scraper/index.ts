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
