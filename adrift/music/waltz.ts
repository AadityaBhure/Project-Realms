/* The radio's own station: a slow waltz of our own, melody and bass, as MIDI notes; 0 is silence. Three beats to a bar. */

export const MELODY = [
  76, 0, 74, 72, 0, 67, 69, 0, 72, 71, 0, 0, 74, 0, 72, 71, 0, 67, 69, 71, 74, 72, 0, 0,
  76, 0, 77, 79, 0, 76, 74, 0, 72, 69, 0, 0, 67, 69, 71, 72, 0, 76, 74, 0, 71, 72, 0, 0,
]
export const BASS = [48, 45, 53, 55, 55, 52, 50, 48, 48, 52, 53, 50, 55, 45, 55, 48]
export const CHORDS = [[64, 67], [60, 64], [65, 69], [62, 67], [62, 65], [60, 67], [65, 69], [64, 67], [64, 67], [67, 72], [65, 69], [62, 69], [62, 65], [60, 64], [62, 65], [64, 67]]
export const BEAT = 0.52
export const pitch = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
