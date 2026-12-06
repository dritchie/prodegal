# Browser GPU validation and timings

From `art-gallery`, run `python3 benchmarks/gpu/serve.py`, open `http://127.0.0.1:5174/benchmarks/gpu/`, and click **Run CPU / GPU comparison**. Keep the tab visible: background browsers may throttle GPU completion. The server listens on loopback only and saves the displayed report to `browser-results.json`. It is a development helper, not a production API.

CPU and accelerated workloads each run in their own fresh worker, sequentially. Actual OffscreenCanvas/WebGL2 and WebGPU execute; there are no mocked shaders. The app and benchmark share the rendering modules. The recorded run includes 62 cases: source reaction/fluid, procedural fields, all fourteen SDF shapes with chained analytic warps, three source artworks (initial and repeat renders), six layer treatments, five effects, eight symmetry modes, all thirteen hybrid operators, native 900px cross-advection, and a three-candidate coupled audit. Read the JSON for the exact case list/count. Small cases deliberately retained on CPU also appear to check fallback equivalence.

The workload records initialization/compilation wherever it occurs; later cases share the worker's device, pipelines, and simulation caches. Browser/driver shader caches can survive worker replacement or page reload. Therefore artwork rows are **not cold-browser startup measurements**. First use can be slower: the first SDF case cost 128 ms versus 50 ms on CPU because of shader compilation, while subsequent shape cases took 17–20 ms versus 45–195 ms on CPU. Timings are one run on this Mac's in-app browser, not cross-device guarantees or a 30 fps claim.

Selected measured results:

| Work | CPU | Accelerated | Speedup |
| --- | ---: | ---: | ---: |
| Reaction–diffusion, 520 steps | 128.1 ms | 18.8 ms | 6.8× |
| Fluid simulation, 32 steps plus projections | 159.2 ms | 29.6 ms | 5.4× |
| Gabor field, 192px | 25.7 ms | 8.0 ms | 3.2× |
| Source 34, 420px | 226.8 ms | 112.2 ms | 2.0× |
| Source 78, 420px | 1210.0 ms | 683.2 ms | 1.8× |
| Source 10, 420px | 2268.6 ms | 1255.8 ms | 1.8× |
| Native 900px hybrid cross-advection | 2678.6 ms | 1762.2 ms | 1.5× |
| Coupled audit, three candidates | 950.0 ms | 229.8 ms | 4.1× |
| Complex native 1600px source export | 11695.5 ms | 5845.7 ms | 2.0× |

Repeated source 10 improved less (1133 → 976 ms), and small CPU-dominated hybrid operators did not improve materially. Cheap operations are not universally faster on GPU. An initial WebGL simulation experiment was rejected: 520 reaction draws cost 147 ms versus 126 ms CPU, and fluid cost 661 ms versus 157 ms CPU. The shipped simulations instead batch compute dispatches in WebGPU; WebGL is used for coarse image passes.

The report must show both `webgl2` and `webgpu`, no backend error, and `passed: true`. Current tolerances are float-field RMS < 0.005, byte-image RMS < 2 levels, fewer than 1% of values differing by >0.01 (float) or >8 levels (byte), and identical winning candidate IDs for the audit fixture. These are engineering checks, not a guarantee of identical artwork for all genomes. Reaction RMS was 7.5e-6; fluid dye RMS 4.4e-7. Source image RMS was 0.016–0.090 levels. Native advection RMS was 1.009 levels, with 0.025% of channels differing by more than 8 levels and an isolated maximum of 208; long advection amplifies tiny field differences. Images are displayed for visual review.

GPU coverage: source/coupled reaction and fluid simulation; expensive field kernels; large analytic SDF evaluation; material shading; symmetry; blur/postprocessing; hybrid cross-advection. Remaining CPU work: geometry generation/rasterization, Physarum/deposition, flames, strokes, most hybrid masks/composition, normalization, and transfers. A future fully GPU-resident graph could avoid many of the current upload/readback boundaries, but requires changing channel storage and consumers throughout the renderer.

References: [WebGPU compute](https://developer.apple.com/videos/play/wwdc2025/236/), [OffscreenCanvas](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas), [floating-point WebGL2 targets](https://developer.mozilla.org/en-US/docs/Web/API/EXT_color_buffer_float).

## Complex export check

Open `/benchmarks/gpu/export.html` on the same development server and click **Compare complex export**. The saved three-layer fixture exercises reaction/fluid, growth, analytic shapes, field advection, directional blur, bloom, and alternating symmetry at native 1600px. `export-results.json` records a separate fresh-worker comparison, including initialization. CPU took 11.70 seconds; accelerated took 5.85 seconds. RMS pixel difference was 0.029 levels, with two of 10,240,000 channels differing by more than eight levels (maximum 64). Both backends reported no errors; displayed images were visually reviewed. A PNG downloaded from the actual app was verified as 1600×1600. That initial interactive export exhibited a much longer wall-clock delay, which did not reproduce in this isolated test; its cause remains unconfirmed. This benchmark excludes PNG encoding/download and concurrent title-model activity.
