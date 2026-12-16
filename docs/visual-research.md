# Visual research: UI chrome for Mitsein

Research behind #42, which shipped the current look in v0.1.0. Kept as sources for the open font and panel theme choices in #43.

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
- Pick a size that is a multiple of the design size, or the pixels blur or uneven.
- Press Start 2P is a heavy 8x8 display face, hard to read as body text. Use it for titles or the timer only **[opinion]**.
- m6x11 and Monogram are compact and readable at small sizes **[opinion, not tested here]**. Check Press Start 2P and m6x11 for diacritics if names need them.
- Self-host the font file. Departure Mono and Monogram are the safest licences for bundling.

## 3. Palettes and colour strategy

- **Resurrect 64** by Kerrie Lake: 64 colours in ramps, a widely used general palette. Warm browns and plums (`#2e222f #3e3546 #625565 #966c6c #ab947a`) suit a cozy room. https://lospec.com/palette-list/resurrect-64
- **PICO-8**: 16 colours, saturated and cool-leaning (`#1D2B53` navy, `#FFF1E8` cream, `#FFEC27` yellow). https://lospec.com/palette-list/pico-8
- **Hue-shifted ramps.** Shadows drift cool and highlights warm. Straight brightness ramps look flat and are hard to harmonise. https://www.slynyrd.com/blog/2018/1/10/pixelblog-1-color-palettes
- **Decide the light first.** Warm light makes shadows look cooler by contrast. https://www.adobe.com/uk/products/firefly/discover/pixel-art-colour-palette.html
- **Make ramps intersect** to keep the palette small. https://community.aseprite.org/t/how-do-i-make-cohesive-color-palettes-on-aseprite/7983/2
- **Index chrome colours by role** so a theme swap (day, night, per-Room) is one list. Beastieball source above.
- Lospec tags to browse: https://lospec.com/palette-list/tag/hue%20shift
- Warm vs cool chrome: no authoritative source found.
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
