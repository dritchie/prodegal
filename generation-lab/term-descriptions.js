// Searchable explanations of the semantic choices represented by model terms.
const groups={
 field:{
  terrain:'Build an organic landscape from layered fractal noise, with broad hills and valleys; no mandatory warp or secondary noise.',
  waves:'Combine straight and circular waves into sweeping interference bands.',
  cells:'Divide the image into a Voronoi mosaic using distances to scattered sites.',
  gyroid:'Slice a periodic gyroid surface into folded, interlocking forms without a mandatory warp.',
  radial:'Create concentric rings around an off-center point, with coordinate changes offered separately.',
  ridged:'Use ridged fractal noise to produce sharp mountain crests and branching valleys.',
  reaction:'Simulate reaction–diffusion chemicals to form spots, stripes, and organic islands.',
  fluid:'Move dye through a simulated fluid to produce swirling pigment currents.',
  julia:'Use a Julia fractal to generate recursive boundaries and intricate filigree.',
  growth:'Grow and deform closed curves, retaining earlier outlines as nested organic loops.',
  branches:'Grow a guided branching network resembling veins, roots, or a tree.',
  fracture:'Propagate guided cracks to create fractured seams and branching fissures.',
  flame:'Accumulate recursive transformed points into wispy fractal flame structures.',
  tiles:'Connect paths across a tile grid to create geometric networks and looping routes.',
  deposition:'Simulate pigment deposits guided by a field, producing accumulated stains and texture.',
  gabor:'Combine oriented Gabor wavelets into directional fibers and fine woven-looking texture.',
  physarum:'Simulate trail-following agents to form slime-mold-like transport networks.',
  shapes:'Use bands around a geometric circle, rounded box, hexagon, or star silhouette.'
 },
 rewrite:{
  none:'Keep the original substrate without adding a scalar-field reinterpretation.',
  erode:'Subtract a finer noise field from the substrate to carve smaller irregular details.',
  ridge:'Fold the substrate’s tonal values into ridge-like peaks and valleys.',
  contour:'Extract a narrow equal-value boundary curve and blend it with the substrate.',
  distance:'Replace the substrate with distance from its boundary curves, creating expanded bands.',
  advect:'Carry the substrate through a circulating flow to bend and transport existing structure.',
  arithmetic:'Multiply and add a finer field to couple large forms with smaller-scale variation.',
  image:'Blend brightness from an iridescent rendering back into the original scalar structure.',
  shade:'Combine two internal images using the Shade hybrid, then feed their brightness into the substrate.',
  relief:'Emboss a second structure using the Relief hybrid and blend its brightness into the substrate.',
  multiscale:'Fuse coarse and fine internal images with multiscale synthesis and reuse their brightness.'
 },
 deformation:{
  none:'Keep the substrate’s coordinates without adding an extra spatial deformation.',
  twist:'Rotate coordinates by an amount that varies with position, creating a twisting distortion.',
  bend:'Curve the coordinate domain to bend existing forms without replacing their source.',
  taper:'Vary the width of the coordinate domain along an axis, narrowing or widening forms.',
  pinch:'Compress or expand coordinates around a center to create a pinched or bulging shape.',
  ripple:'Disturb coordinates with radial ripples spreading from a center.',
  wave:'Displace coordinates with a periodic wave to create undulating forms.',
  noise:'Distort coordinates with procedural noise for irregular spatial variation.',
  displace:'Use a separate driver field to displace the substrate’s coordinates.',
  curl:'Use a driver field’s circulating direction to swirl the substrate’s coordinates.',
  flow:'Backtrace coordinates through simulated fluid velocity to carry and stretch the substrate.'
 },
 composition:{
  allover:'Let connected structure fill the frame as a continuous all-over composition.',
  islands:'Threshold the main structural field to reserve ground between its regions.',
  sweep:'Place the main structure inside a broad curved band crossing a quieter background.',
  medallion:'Contain the main structure in an offset rounded silhouette floating against a quiet ground.'
 },
 region:{
  none:'Reserve no additional circular opening in the foreground composition.',
  center:'Cut a small soft circular opening near the center, exposing the underlying ground.',
  offset:'Cut a small off-center circular opening, creating asymmetrical negative space.'
 },
 marks:{
  tone:'Render the substrate mainly as continuous color and tonal planes rather than a pattern of marks.',
  contours:'Draw repeated equal-value contour lines like an engraved topographic map.',
  flow:'Trace many fine strands along a velocity field to create flowing linework.',
  hatch:'Cross two sets of hatching lines over the same structure; this is not an over-under weave.',
  ribbons:'Trace fewer, wider strokes along a velocity field to create broad flowing ribbons.',
  stipple:'Scatter small opaque dots with density controlled by the substrate, like granular pigment.'
 },
 velocity:{
  direction:'Convert local scalar values into angles that steer the flowing strands or ribbons.',
  curl:'Steer marks along circulating directions tangent to the substrate’s equal-value contours.',
  gradient:'Steer marks along the substrate’s slopes, toward increasing scalar values.',
  components:'Build horizontal and vertical velocity components from the field and its inverse.',
  add:'Add circulating motion to the incoming direction field used to trace marks.',
  mix:'Blend the incoming direction with circulating motion to steer traced marks.',
  transform:'Mirror and rotate a circulating velocity field before it steers the marks.',
  image:'Read velocity from an internally simulated fluid artwork to steer the traced marks.'
 },
 guide:{
  straight:'Keep the incoming mark direction; the reserved opening still hides marks inside it.',
  tangent:'Blend in a tangent direction around the reserved opening so strands bend around its edge.'
 },
 density:{
  sparse:'Use fewer strands, ribbons, dots, or contour cycles to leave more open space between marks.',
  dense:'Use more strands, ribbons, dots, or contour cycles to produce closely spaced marks.'
 },
 articulation:{
  calm:'Edit existing sources toward lower frequencies, fewer noise octaves, and gentler warping.',
  pleated:'Increase existing source frequencies and tighten warping and tonal levels into smaller folds.',
  turbulent:'Strengthen existing coordinate warps and change their offsets for a swept distortion.'
 },
 symmetry:{
  none:'Leave the composition asymmetric without adding a shared repetition mapping.',
  mirror:'Reflect the composition horizontally using a shared mirror-X mapping.',
  radial:'Repeat the composition by rotation around a center.',
  mirrorY:'Reflect the composition vertically using a shared mirror-Y mapping.',
  mirrorXY:'Reflect the composition across both axes for four-way mirror symmetry.',
  dihedral:'Combine rotational repetition and reflection into a kaleidoscopic pattern.',
  wallpaper:'Repeat and reflect the composition across a two-dimensional wallpaper tiling.',
  logPolar:'Map the composition into logarithmic radial coordinates for nested scales and spiral repetition.',
  hyperbolic:'Repeat the composition in a hyperbolic disk, with motifs shrinking toward its boundary.',
  mobius:'Apply a Möbius coordinate transformation to curve and redistribute the composition.',
  kelvin:'Invert coordinates around a circle to exchange inner and outer spatial scales.',
  joukowski:'Apply a Joukowski coordinate mapping to bend forms into curved, airfoil-like distortions.'
 },
 surface:{
  flat:'Apply palette colors directly to the foreground without added material shading.',
  relief:'Shade the underlying field as a subtle raised or carved surface with light and shadow.',
  glaze:'Color the foreground with an absorbing pigment glaze for translucent-looking depth.',
  iridescent:'Blend a thin-film iridescent response over a palette-colored substrate for shifting spectral color.'
 },
 ground:{
  ink:'Use a near-black background and lighter marks for dark-ground contrast.',
  paper:'Use a warm white background with darker ink-like marks for light-ground contrast.',
  gray:'Use a neutral charcoal-gray background with lighter marks.'
 },
 palette:{
  mono:'Use a monochrome palette of black, white, and gray with contrasting marks.',
  warm:'Use warm vermilion red, cream, ochre, and dark brown colors.',
  cool:'Use cool glacier colors: pale blue, turquoise, indigo, and navy.',
  ember:'Use charcoal, copper, vermilion, and luminous gold for ember-like warmth.',
  orchid:'Combine deep plum, rose pink, jade green, and ivory.',
  cobalt:'Combine midnight blue, electric cobalt, warm paper, and citron yellow.'
 },
 finish:{
  none:'Leave the assembled image without an additional finishing effect.',
  bloom:'Add restrained glow around bright areas of the finished image.',
  soften:'Apply a subtle softening pass to the finished image.',
  directional:'Blur the finished image gently along a chosen direction.',
  chromaticDispersion:'Separate color channels slightly to create restrained colored edge fringes.',
  grain:'Add fine, low-amplitude grain to the finished image.',
  vignette:'Darken the image toward its edges with a restrained vignette.',
  localRelief:'Apply a subtle relief-shading pass to the final layer using its own height channel.'
 },
 interaction:{'dense-relief':'An extra preference that applies only when dense marks and a relief surface occur together, beyond their individual weights.'}
};
export const termDescriptions=Object.fromEntries(Object.entries(groups).flatMap(([category,terms])=>Object.entries(terms).map(([name,description])=>[`${category}:${name}`,description])));
