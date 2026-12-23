// Chapter 4's words: the guide's advice for its opening goals (the green
// isle, copper home).

export const chapterFourText = {
  settlingTheGreenIsle: {
    harbourAtHomeAgain: 'The green isle has kept this long. A harbour at home first, where the carts can reach it.',
    buildHarbour: 'Red rock, green streaks, and not a soul about. A harbour close by the lodes; home pays, as home always does.',
    lightingTheLamp: 'The harbour stands. Somebody is up the ladder lighting the lamp, and admiring the colour of everything.',
    chartSeaRoute: 'The green isle has a harbour and no callers. Tap to open a sea route from home; it is a long one.',
    shipFood: 'Nothing grows out there but the colour green. Tap to put grain on the ship.',
    shipOnlyFood: 'The isle has wood and stone enough. Tap to ship only grain from now on; miners cannot eat planks, though one has tried.',
    buildCottage: 'A cottage by the new harbour, for the miners. They ask only for a roof that is not green yet.',
    buildMine: 'Those green crusts are copper, asking to be let out. A copper mine on one of the lodes, in the harbour’s cart reach.',
    loadGoods: (goods: string) => `Tap to have the ship bring ${goods} home. I have polished a shelf for it.`,
    waitForGoods: (stored: number, required: number) => `${Math.floor(stored)} of ${required} copper in the stores at home. It is a long sail, and the ship will not be hurried.`,
  },
} as const;
