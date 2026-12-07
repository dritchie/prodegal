# Artwork palette sampling

Discoveries, mutations, crossovers and hybrid graphs sample one five-color palette before assigning swatches to layers and alternating copies. Stored palettes and assignments survive serialization without resampling. Old programs retain their original palette lookup. Image-stage-only edits preserve colors, as do embedded saved-artwork channel references.

The sampler uses analogous (−30°, 0°, 30°), complementary (0°, 180°), split-complementary (0°, 150°, 210°), and triadic (0°, 120°, 240°) relationships on a digital HSL wheel. Analogous schemes have twice the sampling weight. Shared moderate saturation, separated lightness levels, and quieter endpoints provide tonal structure. Assignments shuffle interior swatches while retaining dark/light endpoints.

## Literature and limits

Johannes Itten, *The Art of Color* (1961), establishes classical hue-wheel relationships. See Adobe's [color wheel guide](https://www.adobe.com/uk/creativecloud/design/discover/color-wheel.html) and the [Interaction Design Foundation overview](https://assets.interaction-design.org/literature/topics/color-harmony). This is a digital HSL adaptation, not Itten's pigment RYB wheel.

Ou and Luo (2006), [A colour harmony model for two-colour combinations](https://doi.org/10.1002/col.20208), *Color Research & Application* 31(3), 191–204, motivates considering lightness and chroma alongside hue. This sampler uses simple tonal and saturation constraints, not their fitted CIELAB model; HSL saturation is not perceptually uniform chroma.

These are design heuristics, not guarantees of aesthetic preference. Shading, interpolation, optical effects and blend operators can produce transformed colors. The palette constrains input slots rather than quantizing final pixels.
