/* What the wake, the forces and the light on the water all need to know of a hull. */

/** Metres of hull under water, for a wake that is not told how deep each cross-section lies. */
export const DRAUGHT = 0.55
/** Cross-sections along the hull at which its depth in the water is worked out, stern first. */
export const STATIONS = 9

export const WIDTH = /* glsl */ `
/** Half width of the hull as a share of its widest, from -1 (stern) to 1 (bow). A smaller power is sharper. */
float hullWidth(float s, float power) {
  float ahead = max(s + 0.2, 0.0) / 1.2;
  float behind = max(-0.2 - s, 0.0) / 0.8;
  return s > -0.2 ? 1.0 - pow(ahead, power) : 1.0 - 0.18 * behind * behind;
}`
