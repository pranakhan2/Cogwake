// Chapter 3's words: the guide's advice for its goals (the reed shoals, clay
// home, first bricks, a street of townhouses).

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
  bricks: {
    build: 'Clay here, coal there, and I have been patient. A brickworks within the carts’ reach of both, please, with the tallest chimney they will let us have.',
    buildAnotherLumberCamp: 'A chimney that tall wants scaffolding, and scaffolding wants wood. A second lumber camp, and we shall have our brickworks yet.',
    waitingForInputs: (name: string) => `${name} has a hot kiln and nothing to put in it. It wants clay and coal together, and the carts are on their way.`,
    waitForOutput: (stored: number, required: number) => `${Math.floor(stored)} of ${required} bricks in the stores at home. I count each one. It is very soothing.`,
    cutOff: (goods: string, store: string, works: string) =>
      `There is ${goods} in ${store}, and not a cart that can get it to ${works}. A line of track with a station by each would do it, or a road with a bridge.`,
    rebuildCottage: (cottage: string) => `Bricks at last. Tap to rebuild ${cottage} as a townhouse. Nobody need move out; they may even be brought tea.`,
    buildTownhouse: 'We have run out of cottages to improve, which is a fine thing to run out of. Build a townhouse from the ground up, near the stores.',
    waitForTownhouses: (standing: number, required: number) => `${Math.floor(standing)} of ${required} townhouses standing, and the rest are up to their eyebrows in mortar.`,
  },
} as const;
