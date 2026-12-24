import { expect, it } from "vitest";
import { simulate, wobbly } from "../src/flick/sim";
import { outcomesOf } from "../src/flick/play";
import { TUNING } from "../src/flick/physics";

// Plays whole matches between simple bots with a slightly wrong aim and reports how they go (N=… for more).
it("matches between simple bots end, and report their numbers", () => {
  const n = Number(process.env.N ?? 3);
  const lens: number[] = [];
  let goals = 0, own = 0, flicks = 0, called = 0, golden = 0, soft = 0;
  const t0 = Date.now();
  for (let i = 0; i < n; i++) {
    const r = simulate({ a: "red", b: "blue", c: "red" }, wobbly({ ang: Number(process.env.ANG ?? 60), pw: Number(process.env.PW ?? 10), seed: i + 1 }));
    const o = outcomesOf(r.state);
    flicks += o.length;
    lens.push(o.length);
    goals += o.filter((x) => x.goal).length;
    own += o.filter((x) => x.goal && x.goal !== x.team).length;
    if (o.length > TUNING.softCap) golden++;
    if (o.length >= TUNING.softCap) soft++;
    if (!r.winner) (called++, console.log("CALLED seed", i + 1, JSON.stringify(o.slice(-4).map((x) => [x.team, x.pid, x.ended[0].x, x.ended[0].y, x.score.red, x.score.blue]))));
  }
  lens.sort((a, b) => a - b);
  const q = (p: number) => lens[Math.min(lens.length - 1, Math.floor(p * lens.length))];
  console.log(JSON.stringify({ n, avgFlicks: flicks / n, p10: q(0.1), median: q(0.5), p90: q(0.9), flicksPerGoal: flicks / goals, ownGoalShare: own / goals, past120: soft, goldenGoal: golden, called, ms: Date.now() - t0 }));
  expect(called).toBe(0);
}, 600000);
