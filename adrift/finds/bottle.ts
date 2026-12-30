/* A bottle with a small flag on it that drifts across her course, and what stands in the letters. Needs no browser. */

/** How far ahead of her the next one drifts, and how much sailing there is between two, m. */
const AHEAD = 210
export const BETWEEN = [520, 1100]
/** One that is left behind this far is gone. */
const LOST = 420

export interface Drifting {
  x: number
  z: number
  seed: number
}

export function createBottles(chance: () => number = Math.random) {
  let bottle: Drifting | null = null
  let sailed = 0
  let next = 40
  let was: [number, number] | null = null
  return {
    get bottle() { return bottle },
    take: () => void (bottle = null),
    /** `flows` is how the water moves there, m/s. */
    step(dt: number, x: number, z: number, vx: number, vz: number, flows: (x: number, z: number) => [number, number], shallow: (x: number, z: number) => boolean) {
      if (was) sailed += Math.min(20, Math.hypot(x - was[0], z - was[1]))
      was = [x, z]
      if (bottle) {
        const [u, v] = flows(bottle.x, bottle.z)
        bottle.x += u * dt
        bottle.z += v * dt
        if (Math.hypot(bottle.x - x, bottle.z - z) > LOST) bottle = null
        return
      }
      const fast = Math.hypot(vx, vz)
      if (sailed < next || fast < 0.8) return
      const [ax, az] = [vx / fast, vz / fast]
      const off = (chance() - 0.5) * 36
      const at: [number, number] = [x + ax * AHEAD - az * off, z + az * AHEAD + ax * off]
      if (shallow(...at)) return
      bottle = { x: at[0], z: at[1], seed: chance() }
      sailed = 0
      next = BETWEEN[0] + (BETWEEN[1] - BETWEEN[0]) * chance()
    },
  }
}

export interface Letter {
  text: string
  from: string
  /** What the logbook says of it. */
  about: string
}
/** `where` says in words how to get to the nearest lighthouse. */
export const LETTERS: ((where: string) => Letter)[] = [
  (where) => ({ text: `To whoever finds this.\n\nThe lamp on the rock is lit again. I carried the oil up myself, all ninety-one steps. If you are out there in the dark, look for it: ${where}.\n\nDo not come too close. The rocks have been here longer than any of us.`, from: 'The keeper', about: 'from the keeper of a lighthouse' }),
  () => ({ text: 'Day nine.\n\nThe soup is finished. The biscuits are finished. The concertina, sadly, is not. My brother has learned a second tune, and it is worse.\n\nIf you find this, please send soup, or cotton wool.', from: 'M., somewhere west of you', about: 'about soup and a concertina' }),
  () => ({ text: 'Dear sea,\n\nMy teacher says that letters need a stamp. I told her that you do not have a door to put them through.\n\nPlease give my boat back. It is red and it is called Biscuit.', from: 'Ida, aged seven', about: 'from Ida, who wants her boat back' }),
  () => ({ text: 'Bread for a boat:\n\nFlour, a fistful of salt, water from the kettle and none from the sea. Knead it for as long as it takes to pass a headland. Let it rise where the engine keeps it warm.\n\nIf it does not rise, call it biscuit and serve it with confidence.', from: 'The cook', about: 'with a recipe for bread' }),
  () => ({ text: 'I have dropped one of these every Sunday for thirty years, and never had an answer.\n\nYou need not write back. It is enough to think that somebody once leaned over the side for it, and is reading this with wet hands.', from: 'A friend', about: 'from someone who writes every Sunday' }),
  (where) => ({ text: `Sailing directions, by one who learned them the hard way.\n\nWhite water with no wind means a rock. Gulls that sit mean fish. Gulls that leave mean weather. And if you want company, ${where}.`, from: 'An old pilot', about: 'with sailing directions' }),
  () => ({ text: 'We saw it again last night.\n\nIt came up out of the dark without a sound, longer than the ship, and I swear to you that it was made of stars. The mate says that I should write less and sleep more.', from: 'The second watch', about: 'about something made of stars' }),
  () => ({ text: 'The wager was that a bottle thrown in at noon on my birthday would be found before my next one.\n\nWhoever you are, I hope that I have won. The prize is a hat.', from: 'P. and the other one', about: 'about a wager over a hat' }),
  () => ({ text: 'If dolphins come to your bow, slow down for nothing. They like it when you hurry.\n\nLie down on the foredeck and look straight over the edge. One of them will turn on its side to look at you. After that you will not be quite the same.', from: 'R.', about: 'about dolphins' }),
  () => ({ text: 'An inventory of my island:\n\nOne hut. One goat. One view. One goat.\n\nI have counted the goat twice because she insists.', from: 'The governor', about: 'with an inventory of an island' }),
  () => ({ text: 'Sound your horn when a sail goes by. It costs nothing, and out here it is the whole of good manners.\n\nIn forty years only one ship has not answered me. It turned out to be a cloud.', from: 'Skipper of the Merry Anne', about: 'about good manners at sea' }),
  () => ({ text: 'Nothing is wrong. We are not lost, nobody is ill, and there is plenty of tea.\n\nIt was only such a fine evening that it seemed a pity not to tell anyone.', from: 'Two people in a small boat', about: 'from two people on a fine evening' }),
]
