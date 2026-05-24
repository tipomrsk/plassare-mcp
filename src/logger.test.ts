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
