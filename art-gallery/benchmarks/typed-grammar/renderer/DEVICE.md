# Renderer device audit

The comparison is with the accelerated paths in the gallery, including its
asynchronous WebGPU simulation preparation. Running the JS oracle in Node
alone would miss the paths that require browser GPU APIs.

## Drawing and simulation

| Work | Gallery execution | Python execution |
| --- | --- | --- |
| Stipple and filament placement | [gpu-particles.js](../../../dist/gpu-particles.js) reads fields and walks paths on the CPU. [patterns.js](../../../dist/patterns.js) does the same for pattern channels. | [paint.py](paint.py) uses tensor sampling, seeded jump indices and parallel stroke trajectories. |
| Ordinary mark rasterization | [gpu-raster.js](../../../dist/gpu-raster.js) draws instanced stamps. | [raster.py](raster.py) computes footprints, last-writer values and coverage on the tensor device. |
| Guided filaments | [gpu-guided.js](../../../dist/gpu-guided.js) integrates CPU paths and renders background, ink and density on the GPU. | [compatibility.py](compatibility.py) and [raster.py](raster.py) use tensor operations for both paths and ordered blending. |
| Reaction and fluid | [gpu-prepare.js](../../../dist/gpu-prepare.js) initializes on CPU and calls [gpu-compute.js](../../../dist/gpu-compute.js) for solver steps. | [solvers.py](solvers.py) keeps seed spot selection and vortex parameters on CPU. Grids, projections, transport and solver steps use the tensor device. |
| Deposition | [gpu-deposition.js](../../../dist/gpu-deposition.js) initializes substrate and drops on CPU and evolves textures on GPU. | Drop parameters come from the host. Substrate generation, pool construction and transport use tensors. |
| Geometry rasterization | [gpu-raster.js](../../../dist/gpu-raster.js) accelerates selected channels at 768 px and up. | [raster.py](raster.py) draws segment footprints on the tensor device even at 192 px. Fracture region labeling is an exception below. |
| Fields, shapes, filters, transforms, materials and hybrid image arithmetic | [gpu-resident.js](../../../dist/gpu-resident.js), [gpu-pipeline.js](../../../dist/gpu-pipeline.js) and [gpu-graph.js](../../../dist/gpu-graph.js) mix shader paths and CPU helpers. | Field and image math use tensors. The host selects operations, builds scalar controls and issues calls. |

## Remaining CPU work

- [structures.js](../../../dist/structures.js) and [gpu-graph.js](../../../dist/gpu-graph.js)
  construct growth, branches, tiles and fractures from CPU guide samples.
  [structures.py](structures.py) retains the ordered point, segment and topology
  decisions on CPU. Branch attraction also uses CPU tensors so the tree loop
  does not transfer the distance matrix each iteration.
- The same files evaluate the flame orbit and Physarum on CPU. Each orbit step
  depends on the previous position. Each agent senses the trail including
  earlier deposits in that iteration. A simultaneous update changes that rule.
  The Python implementation retains the serial loops and keeps diffusion next
  to its CPU trail buffer. It transfers the completed grid for normalization.
- [curve-growth.js](../../../dist/curve-growth.js) and [contour-ops.js](../../../dist/contour-ops.js)
  trace contours on CPU. Python transfers the scalar grid for marching squares
  or the thinned mask for path assembly. Fracture regions use CPU connected
  components, flood fill and coverage, as in the gallery's rasterizeRegions.
- The program decoder, graph traversal, control values, random seeds and
  dispatch are host work. The gallery also sets up uniforms, geometry and
  seeds on CPU. See [gpu-fields.js](../../../dist/gpu-fields.js) and
  [gpu-shapes.js](../../../dist/gpu-shapes.js).

These placements preserve the current reference behavior. They do not imply
that a specialized GPU implementation of the serial algorithms is impossible.
Dynamic tensor sizes, compaction, sorting and ordered overlap loops may still
synchronize CUDA with the host. The explicit-read guard in device_check.py
checks selected paths. It cannot establish absence of synchronization or
measure performance. Run the CUDA checks and profile on an idle training GPU.

## Cross-program scheduling

The planner runs on the host. Each ready tensor group executes on the selected
device. Variable-duration simulations retire completed lanes using the host
iteration counts from the program, without inspecting device state to test
convergence. With CPU workers enabled the parent supplies host arrays to the
ordered growth, Physarum and flame loops, then performs rasterization and
normalization on the selected device. The parent process owns the CUDA context.
The worker pool uses spawn, so scripts using it need a guarded entry point.

The [batched execution report](../../../dist/renderer-dag/index.html) includes
the 32-program CUDA replay and an independent width comparison on 15 programs.
The sample exercises all three simulation families. The known CUDA difference in
filament coverage for 85-0193 is still present. The full saved-program audit
uses CPU.
