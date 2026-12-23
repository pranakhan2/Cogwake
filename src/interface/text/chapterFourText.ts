// Chapter 4's words: the guide's advice for its goals (the green isle,
// copper home, first brass, the town clock).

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
  brass: {
    build: 'Now for what the copper is for. A brassworks within the carts’ reach of the copper and the coal, please. I have brought my good hammer.',
    buildAnotherLumberCamp: 'A brassworks wants beams, and the wood is all spoken for. A second lumber camp, and we shall be melting by teatime.',
    waitingForInputs: (name: string) => `${name} has its crucible hot and nothing in it. It wants copper and coal together, and the carts are on their way.`,
    waitForOutput: (stored: number, required: number) => `${Math.floor(stored)} of ${required} brass in the stores at home. I can very nearly see my face in it.`,
    cutOff: (goods: string, store: string, works: string) =>
      `There is ${goods} in ${store}, and not a cart that can get it to ${works}. A line of track with a station by each would do it, or a road with a bridge.`,
    buildClockTower: 'Brass and bricks, and nobody on this island agrees what time it is. A clock tower in the middle of town, where the most homes will hear it.',
  },
} as const;
