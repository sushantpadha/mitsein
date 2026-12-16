# Visual research: UI chrome for Mitsein

Scope: panels, cards, buttons, type. Not the Room art.
Method: web fetches of primary pages. Many studio pages gave no UI detail, so the evidence is thinner than hoped. Each claim cites a URL. **[unverified]** marks claims from memory or from non-primary sources.

## 1. What the good references do in common

Only what I could verify:

- **Chrome is part of the world, not a layer over it.** Stardew's menus are a wooden frame, a paper-like text area and a scroll, cut from spritesheets (`LooseSprites/Cursors`, `Maps/MenuTiles`) with fixed corners and stretched edges. https://stardewmodding.wiki.gg/wiki/Tutorial:_Making_a_UI_Recolor
- **Frames are 9-slice sprites with integer scaling.** A corner margin must cover the whole outline, bevel and rounded pixels. Blur comes from linear filtering or non-integer scale. This source is a third-party Godot guide, so treat it as a rule of thumb. https://www.getly.store/store/procedural-pixel-works-mwgcav1z/posts/9-slice-pixel-ui-in-godot-4-resizable-panels-buttons-and-health-bars-from-tiny-sprites
- **Warm, soft colour in the world.** Eastward's palette is credited as "softened" and its lighting is part of the look. Source is press, not the studio. https://www.80.lv/articles/eastward-charming-chinese-pixel-art-adventure
- **Palette indexed by role, themeable.** Beastieball's UI references a small colour list by index, so swapping the list re-themes every menu. https://gamedeveloper.com/art/deep-dive-developing-a-clear-and-consistent-visual-language-in-the-ui-of-beastieball
- **One distinctive panel shape and a little ambient motion.** Beastieball uses tilted parallelogram panels from one helper, slow scrolling patterns and lazy-tween opens (`pos += (target-pos)*0.3`). Same source. This is a sporty look, not a cozy one. The method transfers.
- **Show state as the world, not a dashboard.** Forest grows a tree per session, leaves dead trees as a record, and shares one tree in group sessions. https://www.forestapp.cc/
- **Warm tone, small consistent icons, a single brand colour.** Focusmate: purple brand colour, rows of small hand-consistent task icons, warm and casual copy. https://www.focusmate.com/
- **Menu friction and rhythm is deliberate.** Animal Crossing's menus slow the player on purpose (a design essay, not Nintendo). https://gamedeveloper.com/design/should-players-buy-their-own-ui-
- Gather took its UI cues from 90s Pokemon and Zelda. A competitor's blog and a paper repeat this. Thin evidence. https://www.wix.com/studio/blog/gathers-nostalgic-metaverse-vision-is-nothing-like-metas

Not found despite searches, so no claims: Unpacking UI, A Short Hike UI, Eastward UI, Spiritfarer UI, Cozy Grove UI, Kind Words UI, Rusty's Retirement UI, Spirit City UI, Bongo Cat UI. Their Steam pages give tags only ("Pixel Graphics", "Cute", "Stylized"). Spirit City is a focus tool with a Pomodoro timer and to-do list: https://store.steampowered.com/app/2113850/Spirit_City_Lofi_Sessions/ (via search summary; page text itself did not load). Everything beyond that is **[unverified]**.

The pattern across the verified items: the chrome is drawn in the same pixel grid and palette as the art, and it does not look like a web card.

## 2. Fonts

Mitsein now uses Press Start 2P everywhere at 9 to 14 px.

| Font | Designer | Designed for | Licence | URL |
|---|---|---|---|---|
| Press Start 2P | CodeMan38 **[unverified]** | 8px multiples (8, 16, 24) **[unverified]** | OFL **[unverified]** | https://fonts.google.com/specimen/Press+Start+2P (page text did not load) |
| m6x11 / m6x11plus | Daniel Linssen | 16, 32, 48 (m6x11); 18, 36, 54 (plus) | Free with attribution | https://managore.itch.io/m6x11 |
| m5x7 | Daniel Linssen | 5x7 glyph, size multiples of 16 **[unverified]** | Free with attribution **[unverified]** | https://managore.itch.io/m5x7 (fetch failed) |
| Monogram | datagoblin | Not stated. Fixed 5px width per a commenter | CC0 | https://datagoblin.itch.io/monogram |
| Departure Mono | Helena Zhang | "Increments of 11px" | OFL (site MIT) | https://github.com/rektdeckard/departure-mono |
| Silkscreen | Jason Kottke | Not stated. All-caps display face **[unverified]** | OFL 1.1 | https://github.com/googlefonts/silkscreen |
| Pixel Operator | Jayvee Enaguas **[unverified]** | 16px multiples **[unverified]** | CC0 **[unverified]** | https://www.dafont.com/pixel-operator.font (fetch failed) |

Takeaways:
- Pick a size that is a multiple of the design size, or the pixels blur or uneven. The 12, 11, 10 and 9 px sizes in `src/style.css` fit none of these fonts.
- Press Start 2P is a heavy 8x8 display face, hard to read as body text. Use it for titles or the timer only **[opinion]**.
- m6x11 and Monogram are compact and readable at small sizes **[opinion, not tested here]**. Check Press Start 2P and m6x11 for diacritics if names need them.
- Self-host the font file. Departure Mono and Monogram are the safest licences for bundling.

## 3. Palettes and colour strategy

- **Resurrect 64** by Kerrie Lake: 64 colours in ramps, a widely used general palette. Warm browns and plums (`#2e222f #3e3546 #625565 #966c6c #ab947a`) suit a cozy room. https://lospec.com/palette-list/resurrect-64
- **PICO-8**: 16 colours, saturated and cool-leaning (`#1D2B53` navy, `#FFF1E8` cream, `#FFEC27` yellow). Mitsein's current tokens look close to this family. https://lospec.com/palette-list/pico-8
- **Hue-shifted ramps.** Shadows drift cool and highlights warm. Straight brightness ramps look flat and are hard to harmonise. https://www.slynyrd.com/blog/2018/1/10/pixelblog-1-color-palettes
- **Decide the light first.** Warm light makes shadows look cooler by contrast. https://www.adobe.com/uk/products/firefly/discover/pixel-art-colour-palette.html
- **Make ramps intersect** to keep the palette small. https://community.aseprite.org/t/how-do-i-make-cohesive-color-palettes-on-aseprite/7983/2
- **Index chrome colours by role** so a theme swap (day, night, per-Room) is one list. Beastieball source above.
- Lospec tags to browse: https://lospec.com/palette-list/tag/hue%20shift
- Warm vs cool chrome: no authoritative source found. Mitsein's art is warm wood and cream rooms, and navy-purple chrome is the cool outlier **[opinion]**.
- Text on art: no authoritative source found. Standard practice is a solid panel behind text, or a 1px dark outline or drop shadow on text **[unverified]**.

## 4. Panel, button and HUD patterns

- **9-slice frames.** Fixed corners, stretched or tiled edges, integer scale, `image-rendering: pixelated`. Stardew sources above. In CSS use `border-image` with `border-image-slice` and `border-image-repeat: round` **[unverified here, standard CSS]**.
- **Bevelled buttons** with 3 states (rest, hover, pressed shifted 1 to 2 px down) are typical of sprite UI. **[unverified, no source fetched]**
- **Pixel-stepped corners** (a notched rectangle) read as pixel art where plain `border-radius` does not. **[unverified]**
- **Material cues:** wood plus paper (Stardew), tilted shapes (Beastieball). Pick one material and repeat it.
- **State as a thing in the world** (Forest tree, a lamp, a plant) in place of a number bar. Forest source above.
- **Motion:** slow ambient pattern scroll and lazy-tween open and close (Beastieball source).
- **Icons:** small, consistent, one stroke weight (Focusmate source).
- Keep the HUD sparse so the Room stays the main thing. A Return devlog went from large overlay icons to condensed stats shown only when they change. https://jesseeisenbart.itch.io/return-alpha/devlog/384935/return-devlog-01-creating-effective-pixel-art-uigui

## 5. Hypotheses for Mitsein

**A. Wood and paper (Stardew).** Warm brown 9-slice wooden frames, cream paper insets for text, ink-brown text. Font m6x11 at 16 and 32 px, Press Start 2P kept only for the logo. Palette from Resurrect 64's brown ramp plus one muted gold. Buttons are carved planks that press down 2 px. Draws from Stardew's `Cursors` frames. Strongest "not a web card" shift, and it needs real sprite art.

**B. Night desk, warm lamp.** Keep a dark chrome but move it from blue-violet to warm plum-brown (`#2e222f` to `#625565`), with an amber lamp accent in place of the yellow CTA. Font Departure Mono at 11/22 px. Panels are flat blocks with a 2 px darker inner shade and a notched corner, no outline. The palette shifts with the existing time-of-day lighting. Draws from Resurrect 64 and Lospec hue-shifting advice. Cheapest change, pure CSS.

**C. Paper notes and stickers.** Panels are cream paper cards, slightly rotated 1 deg, taped to the screen, with ink text and a hand-drawn pixel border. Actions are stickers. Font Monogram (CC0) at 16 px. Draws from the Kind Words sticker idea (store page: stickers placed on letters, https://store.steampowered.com/app/1070710/) and the Focusmate warm tone. Fits "sending small Actions". Risk: rotated text blurs at non-integer angles, so rotate only the backing.

**D. Garden state UI (Forest).** Timer and presence shown as plants and the Room itself, not as bars: a sprout grows during a Focus, a lamp or cup shows a Break. Chrome is minimal, with flat soft-green and cream panels. Font Silkscreen caps for labels only, Monogram for chat. Draws from Forest (https://www.forestapp.cc/). Biggest change to the app's feel, and it needs new sprites.

**E. Tilted tabs (Beastieball).** One signature shape, a slightly slanted panel from a single helper, with a themeable index palette and a slow dotted pattern in panel backgrounds. Font m6x11. Draws from the Beastieball article. Distinctive, but sporty rather than cozy, so soften the tilt and use warm colours.

**F. Gather-style plain pixel (Zelda/Pokemon).** Light cream dialogue boxes with a double dark border, black text, a small arrow cursor, no accent colour. Font Press Start 2P at 8/16 px only. Draws from Gather's 90s Pokemon and Zelda cues (Wix source above, weak evidence). Closest to the current look, so it is the smallest step, and the smallest gain.

## 6. Why the current CSS reads as AI-generated

Checked against `src/style.css` (654 lines).

- **The default palette.** Dark navy `#1d1a2b`, purple panel `#2b2640`, cream text, one yellow accent and one cyan "me" colour (`:root`, lines 1-19). That is the common "dark mode plus yellow" output. It has no hue-shifted ramp and no relation to the warm Room art. Section 3 explains the ramp advice.
- **One yellow CTA on every screen.** `.btn.primary` (line 51) and the `h2` colour (line 115) both use the same accent. Real games use colour to carry meaning (health, mood), not as a brand highlight.
- **Mono type at one weight everywhere.** `font: 14px/1.5 var(--font)` on `body` (line 24), with 11 sizes between 9 and 14 px (12px x11, 9px x5, 11px x5, 10px x4). Press Start 2P is built on an 8px grid **[unverified]**, so 9, 10, 11 and 12 px are off-grid. There is no hierarchy beyond size.
- **Same chrome on every element.** `.frame`, `.btn`, `.input` all use a 2 px cream border on a flat fill (lines 33-62). Everything reads as a rectangle in a rectangle. There is no bevel, no material, no notched corner, no pressed state beyond a colour change.
- **Layered `box-shadow` as a fake pixel frame** (`0 0 0 2px ink, 4px 4px 0 2px ink`, line 36). It is CSS imitating pixel art, not drawn pixel art. Sprite frames have a highlight and shadow edge that this lacks.
- **Generic layout by CSS.** Stacked `.panel-section` cards with an accent h2, a label column and rows of small buttons (lines 115-125). It reads as a settings form, not a room.
- **Chrome is separate from the world.** The art uses `image-rendering: pixelated` (lines 141, 519), but the chrome uses no sprites at all. The text sits on flat purple while the Room is warm and lit.

Note on the brief: the CSS uses mostly 2 px borders (8 other `1px` borders). The "thin 1px" impression comes from the 12 px mono text and the small inner rules.
