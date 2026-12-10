# Artwork palette sampling

Discoveries, mutations, crossovers and hybrid graphs sample one five-color palette. Stored palettes survive serialization without resampling. Old programs retain their original palette lookup. Embedded saved-artwork channel references retain their original colors.

The current sampler chooses among 40 authored progressions with distinct dark-ground, body, accent, light and highlight roles. It varies each entire progression slightly in OKLab: shared lightness offset, chroma scale and small hue rotation. These are bounded variations of designed palettes, not arbitrary points on a hue wheel. The sampler mixes tonal palettes (30%), palettes with more distinct hues (35%), neutral-and-color palettes (30%), and occasional entirely monochrome palettes (5%). The neutral-and-color group includes black grounds, gray passages and white highlights within colorful progressions. Exact black and white stay exact; neutral swatches remain achromatic under variation. These weights are sampling priors, not quotas for each gallery.

Assignments preserve stop order throughout the artwork. The previous sampler combined classical HSL harmony rules with random interior-stop shuffles; review feedback identified unattractive combinations despite nominal harmony. Shuffling also destroyed useful tonal progressions. Both behaviors have been removed for newly generated palettes. The whole-artwork assignment architecture remains.

These are explicit aesthetic priors, not a trained preference predictor or a guarantee of good results. The review examined user ratings and one representative from each of 25 saved Favorite collections; no private Favorites or titles are bundled into the generator. Strong color/value organization and detail following larger forms informed the revisions. Shading, optical effects and blending still transform input colors, so rendered images remain the basis for evaluation.

Tests verify deterministic variation, valid swatches, perceptual lightness separation, coverage of all designs, shared assignments, parent immutability and persistence. Aesthetic quality requires visual review.
