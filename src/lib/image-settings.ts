export const MAX_IMAGE_INPUT_BYTES = 8 * 1024 * 1024;
// Safety ceilings, not target file sizes: preserve detail rather than forcing
// every photograph under a small byte budget.
export const MAX_IMAGE_OUTPUT_BYTES = 4 * 1024 * 1024;
export const MAX_IMAGE_PREPARED_BYTES = 4 * 1024 * 1024;
export const MAX_IMAGE_DIMENSION = 2000;
export const IMAGE_WEBP_QUALITY = 92;
