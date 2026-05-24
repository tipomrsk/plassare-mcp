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
