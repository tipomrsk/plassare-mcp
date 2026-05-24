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
