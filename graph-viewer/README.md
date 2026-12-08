# Graph viewer

A read-only node viewer, maintained separately from `art-gallery`.

```sh
cd graph-viewer
npm run build
npm start
```

Open http://localhost:5174. Select a node to render its output. Click and drag any node to select and reposition it in one gesture; its links follow without rerendering. Auto-layout restores the original arrangement without changing pan or zoom. Node positions are temporary and reset when loading another graph. Drag the divider to resize the graph and preview panels without changing the view; the focused divider also supports arrow keys. Drag the background to pan; scroll or use +/− to zoom; press F to fit. The preview shows scalar fields in grayscale and vector fields as velocity magnitude. Image operations use the gallery renderer. Rendering runs in a cancellable worker. Completed workers stay alive to reuse compiled shaders, GPU resources, and simulation caches.

Use **Settings → Renderer** to choose **Fastest available (GPU)** (the default) or **CPU**. The choice is saved in this browser. Settings also shows the backend and last render time. Automatic mode enables the gallery’s WebGL2 resident graph renderer, mixed CPU/GPU graph fallback, and WebGPU simulation preparation. Unsupported operations or unavailable GPU capabilities fall back to CPU. Switching modes resets the worker and preview cache so CPU mode uses a fresh reference renderer.

Open or drop a JSON artwork (version 2 or 3, optionally wrapped in `genome` or `g`). The three included examples exercise fields, spatial operations, simulations, materials, and effects. Parameters are read-only. No gallery data is modified.

`build.mjs` copies the existing gallery engine into the ignored `dist/engine/` directory. Rebuild after engine changes. There are no runtime dependencies or separate copies of engine source to maintain.

For deployment, build and copy `dist/` to `dist/graph-viewer/` in the separate temporary Site checkout after copying the reviewed gallery source. The hosted path is `/graph-viewer/`; the gallery UI remains separate. Never initialize a Git repository inside either app folder.

Checks: `npm run build && npm test`.

Connections have hover tooltips identifying their destination input. Connected inspector parameters display their source node; hovering or focusing them highlights the matching connection, and hovering an incoming connection highlights its parameter. Palette parameters show actual colors instead of internal palette indices.

Node categories use full-body colors and distinct silhouettes: rounded teal generators, square blue operations, clipped purple spatial transforms, double-bordered amber simulations, pink materials, and olive post-processing with a header band. White outlines indicate selection.

Category stamps use the selected SVG artwork in `icons/`: pattern tile, arithmetic, move axes, cell growth, simplified brush-and-palette, and adjustment sliders. Output stays gray without a category stamp.

Operation names match the gallery JSON: **Apply Palette** (`applyPalette`) and **Shade** (`shade`). Opening older JSON files translates their former names without changing the source file.
