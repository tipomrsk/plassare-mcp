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
    logger.warn("cuidado");
    logger.error("ruim");
  } finally {
    process.stderr.write = origErr;
    process.stdout.write = origOut;
  }
  const out = errChunks.join("");
  assert.equal(outChunks.length, 0);
  assert.ok(out.includes("INFO oi"));
  assert.ok(out.includes("WARN cuidado"));
  assert.ok(out.includes("ERROR ruim"));
  assert.ok(out.includes('{"a":1}'), "meta deve ser serializada como JSON");
});
