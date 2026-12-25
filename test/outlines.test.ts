import { describe, expect, it } from "vitest";
import { furniture, pix, scenic, xmasTree, gifts } from "../src/assets";
import { animals, species, type AnimalId } from "../src/content/animals";
import { basket, garlands, lanternStand, ornaments, pumpkin, skyLantern, snowman, snowPartArt, snowPile } from "../src/content/festival-art";
import { animalArt, nest, pail } from "../src/farm/animal-art";
import { haystack, trough, weathercock } from "../src/farm/farm-art";
import { houseWindow, mailFlag } from "../src/garden/garden-art";
import { isBold, isDark, silhouette, THIN } from "../src/outline";
import { manifest } from "../src/pixel-painter";
import { original } from "../src/sprites";
import { allThings, type ThingId } from "../src/things";

/** What a Plot or Pond or the festival's table is drawn with isn't a sprite with an outline of its own. */
type Drawn = Exclude<ThingId, `plot-${number}`>;
const looks = (id: AnimalId) => (["young", "grown", "full"] as const).map((look) => animalArt(id, animals.find((a) => a.id === id)!.species, look));
/** Every usable thing's art. A new `ThingId` without a row here is a type error; "css" is drawn by CSS (checked on the page by check:sandbox). */
const art: Record<Drawn, string[] | "css"> = {
  campfire: [furniture.campfire],
  couch: [furniture.couch],
  football: [furniture.football],
  radio: [furniture.radio],
  arcade: [furniture.arcade],
  table: [furniture.gamesTable],
  refill: [furniture.refillMachine],
  water: [furniture.waterStation],
  desk: [furniture.desk],
  book: [furniture.book],
  door: [furniture.door],
  "garden-door": [furniture.door],
  "farm-gate": [furniture.gate],
  "garden-gate": [furniture.gate],
  pantry: [furniture.pantryCrate],
  mailbox: [furniture.mailbox, mailFlag],
  merchant: [furniture.merchant, furniture.merchantEyes],
  festival: [basket, lanternStand, skyLantern, snowman, snowPile, snowPartArt.hat, snowPartArt.arms, snowPartArt.buttons],
  pond: "css",
  sign: [furniture.pondSign],
  "animal-hen-1": [...looks("hen-1"), nest],
  "animal-hen-2": [...looks("hen-2"), nest],
  "animal-hen-3": [...looks("hen-3"), nest],
  "animal-cow-1": [...looks("cow-1"), pail],
  "animal-cow-2": [...looks("cow-2"), pail],
  "animal-sheep-1": [...looks("sheep-1"), pail],
  "animal-sheep-2": [...looks("sheep-2"), pail],
};

describe("The bold outline means usable", () => {
  it("every usable thing has art here, and every row is a usable thing", () => {
    const usable = allThings().map((t) => t.id).filter((id) => !id.startsWith("plot-"));
    expect(Object.keys(art).sort()).toEqual([...new Set(usable)].sort());
  });

  it("the art of every usable thing is dark and whole all round its silhouette", () => {
    const gaps: Record<string, string> = {};
    for (const [id, sprites] of Object.entries(art))
      if (sprites !== "css")
        sprites.forEach((markup, i) => {
          const at = silhouette(markup).filter((c) => !isBold(c)).map((c) => c.at);
          if (at.length) gaps[`${id} #${i}`] = at.join(" ");
        });
    expect(gaps).toEqual({});
  });

  it("every animal has a drawing for each look", () => {
    for (const a of animals) expect(art[`animal-${a.id}`]).toHaveLength(4);
    expect(Object.keys(species)).toHaveLength(3);
  });
});

describe("Scenery has a thin, grey outline", () => {
  const scenery = [...manifest().values()].filter((n) => original(n.id).sprite.scenic);

  it("no sprite made with scenic() has a bold edge, and none is drawn dark", () => {
    expect(scenery.length).toBeGreaterThan(10);
    for (const n of scenery) {
      const { markup } = original(n.id);
      expect(silhouette(markup).filter(isBold).map((c) => c.at), n.name).toEqual([]);
      expect(markup, n.name).toContain('data-edge="thin"');
    }
  });

  it("is the grey, and no part of the silhouette is whole near-black", () => {
    expect(isDark(THIN)).toBe(false);
    const s = scenic(["ooo", "owo", "ooo"]);
    expect(s).toContain(`fill="${THIN}"`);
    expect(silhouette(s).filter(isBold)).toEqual([]);
  });

  it("keeps the size and the picture of the bold one", () => {
    const rows = ["..oo..", ".owwo.", ".owwo.", "..oo.."];
    expect(scenic(rows).match(/viewBox="[^"]+"/)![0]).toBe(pix(rows).match(/viewBox="[^"]+"/)![0]);
    expect(scenic(rows).match(/fill="#fbf5ef"/g)).toHaveLength(4);
  });

  it("the Room's, the Garden's and the Farm's objects that can't be used are scenery", () => {
    for (const markup of [furniture.tallPlant, xmasTree, gifts, houseWindow, haystack, trough, weathercock, pumpkin, ...Object.values(garlands), ...Object.values(ornaments)])
      expect(markup).toContain('data-edge="thin"');
  });
});
