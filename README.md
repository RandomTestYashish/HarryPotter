# The Castle at Midnight

A full-screen, real-time 3D reconstruction of the castle in `assets/references/reference-1-architecture.jpg`, built with Blender and Three.js.

## Run it

```bash
npm install
```

```bash
npm run dev
```

Then open the address Vite prints. For a production build, use `npm run build` and `npm run preview`.

## The lower ward and the woods

Below the castle stands a walled ward of houses, towers and a gate (`tools/blender/lower_ward.py`). It is not in the reference photos; it was added by request and keeps its own stone rather than the projected photo. Trees are whole models with trunks, limbs and leaf sprays (`tools/blender/build_trees.py`). Passengers' cloaks are draped with Blender's cloth solver (`tools/blender/passengers.py`). Reference 1 was sharpened with Real-ESRGAN (`tools/textures/upscale_reference.py`), which also supplies the rock texture.

## Live site

https://randomtestyashish.github.io/HarryPotter/ is served from the `gh-pages` branch, which holds only the built files (`npm run build -- --base ./`, contents of `dist/`). Settings → Pages must be set to **Deploy from a branch**, `gh-pages`, `/ (root)`. Pushing to `main` alone does not update it: commit, then run `tools/deploy.sh`, which pushes `main`, publishes the build and checks the live files.

## Interaction

Scrolling pulls the view back from Reference 1 to the lake of Reference 2. The boats are real models with clinker planking, cloaked passengers and iron lanterns, built and lantern-lit in Blender (`tools/blender/build_boats.py`, source in `assets/models/boats.blend`). They row in from the far mist, more of them the further you scroll. The water renders the whole scene a second time in its mirror, then breaks it up with waves, wakes and raindrops (`src/scene/Lake.js`).

A floating switch changes the weather: clear, mist, rain, thunderstorm, snow or aurora. The choice is remembered, and `?weather=snow` links to one directly. Weather acts on the scene itself: a height map taken from above decides where rain and snow can land, wet stone picks up the window light, lightning comes from a real direction, and it all shows in the water. Moods live in `src/scene/Weather.js`.

The page opens on a jagged bolt that is drawn as the scene loads and tears open onto the castle (`src/ui/Intro.js`; add `?nointro` to skip it). Moving the pointer draws a spell that is thin at the tip and wide at the tail, and warms nearby windows. Dragging looks around, glides on release and drifts home. A click or tap sends a ring of light through the castle. It is all off when the visitor prefers reduced motion. See `src/scene/Interaction.js` and `src/scene/Sparkles.js`.

## How it works

1. **Modelled in Blender.** `tools/blender/castle_parts.py` holds every tower, wall and roof as separate components, measured from the reference and un-projected through its solved camera. See `docs/REFERENCE_ANALYSIS.md`.
2. **Lit in Blender.** About 100 warm uplights are baked with Cycles into lightmaps. `tools/qa/balance_lights.py` tunes them against the reference.
3. **Surfaced by camera projection.** Reference 1 is projected from the solved camera onto the 3D geometry, as film matte artists do. Surfaces the photo cannot see fall back to the baked stone, slate and rock. **The default view's surface detail therefore comes from the photo, not from the modelled materials.**

| URL | Shows |
|---|---|
| `/` | The finished scene |
| `/?look=model` | The model with its own materials and baked light, no projected photo on it |
| `/?look=clay` | Bare geometry |
| add `&still` | Freezes the opening frame |
| add `&ref` | Restores the exact Reference 1 framing, used for comparisons |
| add `&ui=0` | Hides the title |

The sky in the first two views is the reference sky with the castle painted out and extended. Leaf colours are sampled from the reference.

## Layout

| Path | Contents |
|---|---|
| `src/scene/` | `CastleScene`, `CastleModel`, `Architecture`, `Environment`, `Landscape`, `Lighting`, `Atmosphere`, `Camera`, `Particles`, `Projection`, `Lake`, `Interaction`, `Sparkles`, `Weather` |
| `src/ui/` | Opening bolt, weather switch, hint and the no-WebGL fallback |
| `assets/models/` | `castle.blend` (editable source) and `castle.glb` (uncompressed export) |
| `public/` | Compressed model and textures the site loads |
| `qa/final/` | Comparison renders, overlays, difference images and `metrics.json` |

## Rebuild the model

Needs Python 3.13.

```bash
pip install bpy opencv-python-headless scipy scikit-image
```

```bash
python tools/textures/segment_sky.py && python tools/textures/make_textures.py && python tools/textures/make_lake.py
```

```bash
python tools/blender/build_trees.py && python tools/blender/build_castle.py && python tools/blender/bake_export.py 2048 20 && npm run model:compress
```

`build_castle.py` overwrites `castle.blend`, so keep manual Blender edits in a separate file.

## Repeat the visual comparison

With `npm run build && npm run preview` running, and `CHROME` set to a Chrome or Chromium path:

```bash
npm run qa:shoot && npm run qa:compare
```
