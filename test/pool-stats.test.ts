import { expect, it } from "vitest";
import { simulate, wobbly } from "../src/pool/sim";
import { outcomesOf } from "../src/pool/play";
it("whole matches always finish, and report their numbers (N=… for more)", () => {
  const n = Number(process.env.N ?? 3);
  let shots = 0, pots = 0, fouls = 0, called = 0, again = 0;
  const t0 = Date.now();
  for (let i = 0; i < n; i++) {
    const r = simulate({ a: "red", b: "blue", c: "red" }, wobbly({ ang: Number(process.env.ANG ?? 20), pw: Number(process.env.PW ?? 10), seed: i + 1 }));
    const o = outcomesOf(r.state);
    shots += o.length; pots += o.filter((x) => x.potted.some((id) => id !== 0)).length; fouls += o.filter((x) => x.foul).length; again += o.filter((x) => x.again).length;
    if (!r.winner) called++;
    expect(r.winner, `match ${i}`).not.toBeNull();
  }
  console.log(JSON.stringify({ n, avgShots: shots / n, potRate: pots / shots, foulRate: fouls / shots, againRate: again / shots, called, ms: Date.now() - t0 }));
}, 600000);
