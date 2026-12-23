// Chapter 5's words: the guide's advice for its goals (the airship dock, the
// first flight, the crystal comes home).

export const chapterFiveText = {
  settlingTheSky: {
    theAirship: 'the airship',
    savingUp: 'We are putting by for the airship. It is mostly brass, and entirely worth it.',
    harbourAtHomeAgain: 'An airship dock, near the stores, so the carts can load it. It wants no shore; you may put it anywhere the washing will not catch.',
    buildHarbour:
      'Now a dock on the sky island. No ship can land there and nobody can walk, so home pays, and a steeplejack goes ahead with the beams, a balloon and no fear at all. Tap, then pick a spot by the crystal.',
    lightingTheLamp: 'The deck is up and the windsock is out. Somebody is lighting the lamps, one hand for the ladder.',
    chartSeaRoute: 'A dock below and a dock above. Tap to build the airship and send it up; I shall wave until my hat goes.',
    loadTheFirstFlight: (goods: string) => `An airship with an empty hold is only a very large hat. Tap to load ${goods} for the first flight.`,
    waitForTheFirstFlight: (landed: number, required: number) => `${Math.floor(landed)} of ${required} goods set down on the sky island. It does not hurry, and neither would you, up there.`,
    shipFood: 'Nothing up there is edible, and the miners have tried the heather. Tap to put grain on the airship.',
    shipOnlyFood: 'The sky island has wood and stone enough. Tap to send up only grain from now on; the hold is small, and appetites are not.',
    buildCottage: 'A cottage by the high dock, for the miners. Good views, and hold on to your hat.',
    buildMine: 'You can hear those crystals from here, humming. A crystal mine on one of the veins, in the dock’s cart reach.',
    loadGoods: (goods: string) => `Tap to have the airship bring ${goods} down. Ask them to pack it in straw; I have asked twice.`,
    waitForGoods: (stored: number, required: number) => `${Math.floor(stored)} of ${required} aether crystal in the stores at home. I have cleared the good shelf.`,
  },
} as const;
