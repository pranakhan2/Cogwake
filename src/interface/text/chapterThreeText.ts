// Chapter 3's words: the guide's advice for its goals (the reed shoals, clay
// home).

export const chapterThreeText = {
  settlingTheShoals: {
    harbourAtHomeAgain: 'The shoals will keep, but we cannot sail from a beach. A harbour at home first, where the carts can reach it.',
    buildHarbour: 'Mind your boots. A harbour among the reeds, close by the clay; home pays, and I shall pretend not to have seen the bill.',
    lightingTheLamp: 'The harbour stands, and is only sinking a little. Somebody has gone to light the lamp.',
    chartSeaRoute: 'The shoals have a harbour and nobody to wave at. Tap to open a sea route from home.',
    shipFood: 'There is nothing to eat out there but reeds, and the reeds object. Tap to put grain on the ship.',
    shipOnlyFood: 'The shoals have wood and stone enough. Tap to ship only grain from now on, before it all sinks.',
    buildCottage: 'A cottage by the new harbour. Diggers like a dry floor, having spent the day on a wet one.',
    buildMine: 'All that lovely mud, and nobody making a mess of it. A clay pit on one of the beds, in the harbour’s cart reach.',
    loadGoods: (goods: string) => `Tap to have the ship bring ${goods} home. I have put down newspaper.`,
    waitForGoods: (stored: number, required: number) => `${Math.floor(stored)} of ${required} clay in the stores at home. It is on its way, and so are its footprints.`,
  },
} as const;
