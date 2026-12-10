The before/after fixtures are the user-provided purple artwork and its faint overlay (December 9, 2026). Each gzip file contains 420 × 420 RGB pixels, row-major, 8 bits per channel, with no header. They preserve the attachment pixels exactly and are test-only, outside the deployed dist directory.

At 420 pixels: RGB RMS 0.0168285840; block luminance SSIM 0.9858401140. At 96 pixels with area averaging: RMS 0.0163009818; SSIM 0.9796995583. Both permit pruning with SSIM ≥ 0.975 and RMS ≤ 0.02.
