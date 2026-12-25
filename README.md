# Velvet Crema — 3D coffee house

A scroll-driven 3D coffee site. Every model is built in code (no external 3D assets).

**Stack:** React 19 · TypeScript · Vite · three.js via @react-three/fiber + drei · GSAP (ScrollTrigger) · Lenis · Zustand · Tailwind CSS v4 · lucide-react

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # type-check + production build
```

## Sections
| # | Section | What's 3D / interactive |
|---|---------|-------------------------|
| — | Loader | SVG cup fills with coffee as the progress bar |
| — | Hero | Rotating latte with shader steam, tilts with the mouse; beans arc into the cup as you scroll |
| 01 | The ritual | Pinned scroll scene: gooseneck kettle tilts in, a shader stream pours, the cup fills and starts steaming |
| 02 | Menu | Latte, cappuccino, cold brew, mocha — 360° orbit, **cross-section** (clipping planes) with labelled layers, animated latte art (heart / rosetta / tulip) |
| 03 | Build your coffee | Size, milk, syrup, sugar, hot/iced → the 3D cup re-layers live, ice drops, sugar cubes land |
| 04 | Machine room | Guided three-step cortado: grind → brew → steam & pour. Numbered markers on the machine and one main button run each step in order; the camera moves to the working part; live dose, time, yield and milk temperature readouts; the milk is poured into the shot with latte art |
| 05 | Shop | Rotating, draggable coffee bags with canvas-drawn packaging |
| 06 | Weather & mood | Rainy / sunny / cloudy / night scenes (rain, falling ice, stars); optional local weather via Open-Meteo |
| — | Footer | Beans and cups hop on hover; cursor-tracking gradient wordmark |

The cursor is a coffee bean on mouse devices.

## Structure
```
src/
  content/    what the site says and sells: café details and hours, menu and prices, bags, section text
  sections/   page sections
  components/ Loader, Cursor, Nav, UI helpers
  three/      SceneCanvas, Drink (layers, clipping, art, ice), Steam, Beans, Kettle, shaders
    machine/  parts of EspressoMachine: layout, geometry, textures, grinder
    bag/      what is printed on the coffee bags
  store/      Zustand store (+ non-reactive scrollState for render loops)
  lib/        drink recipes, quality, Lenis/GSAP setup, pointer tracking, maths
tests/        unit tests (*.test.ts) and browser tests (*.spec.ts)
```

**To change something:** opening hours, address, phone and links are in `src/content/cafe.ts`, drinks and prices in `menu.ts`, coffee bags in `bags.ts`, headlines and copy in `text.ts`. The brand's colours are at the top of `src/index.css`.

Each `SceneCanvas` (in `src/three/SceneCanvas.tsx`) renders only while it is on screen (IntersectionObserver), so six canvases cost about as much as one or two.

## Realism
- **Lighting:** real studio HDRIs (`public/assets/*.hdr`) plus soft-box Lightformers, soft shadow maps, contact shadows and Khronos *Neutral* tone mapping.
- **Ceramics:** curved cups with a foot ring, rounded rim and a tapered swept handle. The stoneware glaze is generated per cup (`src/three/materials.ts`): a glossy glaze dipped over a bare clay foot, with drips, pooling, iron speckles and a thinned rim. The cross-section shows the clay body.
- **Other materials:** brushed (anisotropic) steel, powder-coat kettle with walnut handle and knob, transmissive glass and ice, oily beans with crease shading and per-bean roast colour, crinkled matte paper bags, and polished marble generated in code.
- **Surfaces:** scanned wood table texture for tables, coasters and handles.

## Performance
- **Two quality modes** (`src/lib/quality.ts`). Integrated and older GPUs (Intel HD/UHD, mobile chips), phones and CPUs with 4 threads or fewer start in *light* mode. Light mode renders at 1× pixel density, drops the cast-shadow maps (the soft contact shadows stay), renders contact shadows and glass refraction at lower resolution, and freezes the film grain. Force a mode with `?quality=low` or `?quality=high`.
- **Adaptive sharpness:** in the full mode, a short speed test behind the loading screen picks the pixel density (1.75×, 1.5×, 1.25× or 1×) this GPU can hold with every effect on. Below 40 fps later on, a canvas drops one step at a time; light mode is the last resort.
- **Warm-up:** while the loading screen is up, every canvas compiles its shaders and renders one frame (`src/lib/warmup.ts`). Otherwise each section froze for up to 1.4 s the first time it scrolled into view.
- **Loading in stages:** the first bundle holds only the loading screen; three.js and the page (`src/Site.tsx`) download behind it. The post-processing effects (`src/three/Effects.tsx`) are a separate file that light mode never downloads, and the mood section's own HDRI is fetched after the page is revealed.
- **Edge fades are done in WebGL** (`src/three/EdgeFade.tsx`), not with a CSS `mask-image` on the canvas. The CSS mask halved the frame rate on integrated GPUs.
- **Benchmark** on an Intel HD Graphics 530 (2015 integrated GPU) at 1440×900: every section runs at 50–60 fps, and scrolling into a section causes no visible freeze.
- **Benchmark scripts:** `node bench/perf.mjs <url> [auto|high|low]` measures FPS, draw calls and load time per section. `node bench/load.mjs <url> [desktop|phone]` measures first paint, time to reveal and download size. `node bench/visual.mjs` takes repeatable screenshots of every scene and compares two builds. All need `npx playwright install chromium` once.
- **Testing speed:** check performance with `npm run build && npm run preview`. `npm run dev` runs React in development mode and is noticeably slower.

## Reliability
- **Something fails, the page stays:** each 3D scene has its own error boundary (`src/components/Boundary.tsx`) and shows a drawn cup if it can't run, also when the browser has no WebGL 2. A missing HDRI or wood texture is replaced by plain lighting or a flat colour. If the page itself can't be downloaded, there is a reload button.
- **Lost WebGL context:** the scene carries on when the browser gives the GPU back, and starts over if that takes longer than 3 seconds.
- **Reduced motion:** with the system setting on, models don't turn or float by themselves, nothing follows the pointer, and links jump instead of scrolling.
- **Touch:** swiping up or down on a scene scrolls the page, swiping sideways turns the model.
- **Error reports** all go through `src/lib/report.ts`, which only writes to the console until a tracking service is added there.

## Before going live
In `src/content/cafe.ts`:
1. Set `url` to the site's address. Link previews (WhatsApp, Instagram and others) need it, and the build then adds a sitemap.
2. Put in the real address, phone, email and links, then set `placeholder` to `false`. From then on search engines get the café's details and hours.

The host has to serve `404.html` for unknown addresses; most static hosts do so by themselves. The link preview picture is `public/share.jpg` (1200×630).

## Checks
```bash
npm run check      # types, lint (oxlint) and unit tests
npm run test:e2e   # browser tests against a production build, about 30 s
npm run size       # download sizes of the last build against their limits
```
GitHub runs all of them on every push and pull request (`.github/workflows/ci.yml`).

Linting uses oxlint because typescript-eslint doesn't support TypeScript 7 yet. The browser tests need `npx playwright install chromium` once.

### Asset credits
HDRIs `studio_small_09` and `brown_photostudio_02`, and texture `wood_table_001`, from [Poly Haven](https://polyhaven.com) (CC0).

Fonts [Fraunces](https://github.com/undercasetype/Fraunces) and [Inter Tight](https://github.com/googlefonts/inter-gf-tight) are self-hosted from `src/assets/fonts` (SIL Open Font License 1.1).
