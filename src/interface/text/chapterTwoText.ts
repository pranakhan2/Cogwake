// Chapter 2's words: the guide's advice for its goals (fish on the table, the
// black isle, coal home).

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
} as const;
