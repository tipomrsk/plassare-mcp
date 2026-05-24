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
