// Construction rules from 1174. Keep search infrastructure offline.
export const recipe = {
  "allowedChoices": {
    "guide": [
      "straight"
    ],
    "velocity": [
      "gradient",
      "components",
      "add",
      "mix",
      "transform",
      "image"
    ],
    "marks": [
      "tone",
      "contours",
      "flow",
      "hatch",
      "stipple"
    ],
    "region": [
      "none"
    ],
    "rewrite": [
      "none",
      "erode",
      "ridge",
      "contour",
      "distance",
      "advect",
      "arithmetic",
      "image",
      "shade",
      "relief"
    ],
    "branchMix": [
      "2"
    ],
    "imageBlend": [
      "none",
      "multiscale"
    ],
    "composition": [
      "allover"
    ],
    "density": [
      "dense"
    ],
    "branchLight": [
      "2"
    ],
    "branchCoverage": [
      "2"
    ],
    "branchAlignment": [
      "shared"
    ],
    "branchStrength": [
      "1",
      "2",
      "3",
      "4"
    ],
    "branchDisplacement": [
      "2"
    ],
    "detailWeave": [
      "none",
      "etched"
    ]
  },
  "finish": {
    "soft": [
      {
        "op": "weather",
        "until": 0.75
      },
      {
        "op": "echo",
        "until": 1
      }
    ],
    "relief": [
      {
        "op": "incise",
        "until": 0.25
      },
      {
        "op": "rake",
        "until": 0.75
      }
    ]
  },
  "detail": {
    "sparse": "distort"
  },
  "tune": {
    "reaction": 12,
    "hatch": 0.55,
    "jump-contours": "partial",
    "waveform": 0.16,
    "sites": 32,
    "cellRange": 52,
    "motif-cellNetwork": "native",
    "motif-tileTubes": "tubes",
    "motif-refract": "facets",
    "motif-structure": "tide",
    "motif-lightShape": "cellSilk",
    "motif-sculpt": "emboss",
    "motif-ripple": "prism",
    "motif-honed": "surface",
    "motif-inkGround": "tint",
    "motif-raking": "all",
    "motif-variedLens": "broad",
    "motif-carve": "pleat",
    "motif-printStudy": "poster",
    "motif-inkSurface": {
      "flame": "wash",
      "deposition": "wash",
      "gabor": "plates",
      "ridged": "plates",
      "physarum": "plates"
    },
    "motif-repeatPrint": {
      "gyroid": "rays",
      "radial": "paper"
    },
    "motif-currentPrint": {
      "gyroid": "veil",
      "shapes": "stain"
    },
    "motif-airAndInk": {
      "terrain": "distance"
    },
    "motif-loadedBrush": {
      "gabor": "ribbon",
      "ridged": "ribbon",
      "reaction": "ribbon",
      "physarum": "ribbon",
      "deposition": "ribbon",
      "flame": "ribbon"
    },
    "motif-vaporStudy": {
      "terrain": "crop"
    },
    "motif-scaffold": {
      "waves": "circuit"
    },
    "motif-networkPrint": {
      "radial": "atlas"
    },
    "motif-blockwork": {
      "cells": "tributary",
      "terrain": "tributary"
    },
    "motif-fieldFinish": "rings",
    "motif-shapeStudy": {
      "layout": "collection",
      "render": "adaptive"
    },
    "motif-paperForms": {
      "pool": "both",
      "layout": "alternating",
      "reliefRate": 0.14,
      "simple": true
    },
    "motif-flameMargin": [
      0.055,
      0.028,
      0.075,
      0
    ],
    "motif-lineStudy": "expandedStudio",
    "motif-printMaterial": {
      "matte": 0.06,
      "cast": 0.05,
      "smooth": 0.04,
      "bristle": 0.05
    },
    "motif-fractureInk": "selective",
    "motif-distancePrint": "collection/hatch/wash"
  },
  "motifRules": {
    "motif-cellNetwork": {
      "rate": 0.5
    },
    "motif-refract": {
      "rate": 0.25
    },
    "motif-inkGround": {
      "rate": 0.75
    },
    "motif-vaporStudy": {
      "styles": [
        "texture"
      ],
      "rate": 1
    },
    "motif-networkPrint": {
      "styles": [
        "relief"
      ],
      "rate": 1
    }
  },
  "gates": {
    "motif-variedLens": [
      "terrain"
    ],
    "motif-carve": [
      "growth",
      "fracture",
      "branches",
      "julia",
      "cells",
      "shapes"
    ],
    "motif-printStudy": [
      "waves"
    ]
  }
};
