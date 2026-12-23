// Chapter 2's words: the guide's advice for its goals (fish on the table, the
// black isle, coal home, first steel).

export const chapterTwoText = {
  // Cast a net
  buildFishery: 'There is supper swimming past the harbour and nobody has asked it in. A fishery on the open shore, where the carts can reach it?',
  waitForFish: (eaten: number, required: number) => `The nets are out. ${Math.floor(eaten)} of ${required} plates of fish cleared so far, and not one complaint.`,
  cottageByTheNets: 'The catch is landing, but nobody lives near enough to eat it. A cottage a short walk from the store would have fish by suppertime.',

  // The black isle
  harbourAtHomeAgain: 'We shall want a harbour at home before we go calling on islands. One on the shore, where the carts can reach it.',
  buildHarbourOnTheBlackIsle: 'My chart has a smudge to the south. I took it for ink. A harbour on its shore would settle the matter; home pays, as before.',
  lightingTheLamp: 'The harbour stands. Somebody has gone up to light the lamp.',

  // Coal comes home
  chartSeaRoute: 'The black isle has a harbour and no callers. Tap to open a sea route from home.',
  shipFood: 'Miners cannot eat coal, though I am told one tried. Tap to put grain on the ship.',
  shipOnlyFood: 'The black isle has wood and stone enough. Tap to ship only grain from now on, and leave the hold some room.',
  buildCottage: 'A cottage by the new harbour first. Nobody digs well after a night on the shingle.',
  buildCoalMine: 'Those dark seams are what we came for. A coal mine on one, in the harbour’s cart reach, and mind your cuffs.',
  loadCoal: (goods: string) => `Tap to have the ship bring ${goods} home instead of ballast.`,
  waitForCoal: (stored: number, required: number) => `${Math.floor(stored)} of ${required} coal in the stores at home. The ship is slow, but it is a very good ship.`,

  /** Said of either island over the sea: the ship has nothing to load. */
  homeHarbourFarFromStores: (goods: string, store: string) =>
    `The ship is waiting for ${goods}, and ${store} is a very long push for a handcart with nearer things to do. It will come, in its own time. A line of track with a station by each would bring it in ours.`,
  homeHarbourCutOff: (goods: string, store: string) =>
    `The ship calls for ${goods} and finds none. It is all in ${store}, and not a cart that can get it to the harbour. A line of track with a station by each would do it, or a road with a bridge.`,

  // First steel
  buildSteelworks: 'Iron here, coal there, and nobody has introduced them. A steelworks on this island, within the carts’ reach of both, would make a splendid chaperone.',
  loadIron: (goods: string) => `There is ${goods} sitting overseas with nothing to do. Tap to have the ship bring it home.`,
  buildAnotherLumberCamp: 'The smelter eats wood as fast as one camp can fell it. A second lumber camp, and we shall have a steelworks yet.',
  ironCutOff: (store: string, works: string) =>
    `There is iron in ${store}, and not a cart that can get it to ${works}. A line of track with a station by each would do it, or a road with a bridge.`,
  steelworksWaitingForInputs: (name: string) => `${name} is hot and hungry. It wants iron and coal together, and the carts are on their way.`,
  waitForSteel: (stored: number, required: number) => `${Math.floor(stored)} of ${required} steel in the stores. Stand well back and admire the sparks.`,
} as const;
