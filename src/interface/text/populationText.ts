// Words for the population overview: the figures, their labels and the
// one-line explanation behind each figure that points at a hitch.
// The explanations double as goal-card advice, so they follow the same
// voice: what is wrong first, then what to do.

export const populationText = {
  title: 'Who is doing what',
  open: 'Workers: tap to see who is working, building or idle',
  close: 'Close',
  housed: 'Living here',
  workRow: 'Work',
  foodRow: 'Food',
  housingToCome: (count: number) => `+${count} moving in soon`,
  working: 'Working',
  building: 'Building',
  jobless: 'No work',
  fed: 'Fed',
  hungry: 'Hungry',
  posts: 'Posts',
  postsFilled: (filled: number, total: number) => `${filled} of ${total} filled`,
  postsToCome: (count: number) => `+${count} being built`,
  commute: 'Trip to work',
  commuteSeconds: (seconds: number) => `about ${seconds} s each way`,
  nobodyCommutes: 'nobody at work yet',
  nobodyLivesHere: 'Nobody lives here yet. Settlers come to a cottage with food in reach and work to do.',
  allWell: 'All well: everyone housed, fed and busy.',
  hitchesHeading: 'Worth a look',
  showMe: 'Show me',
  growth: 'Newcomers',
  spareBeds: (count: number) => (count === 1 ? '1 spare bed' : `${count} spare beds`),
  settlersOnTheirWay: (count: number) => (count === 1 ? '1 settler walking in' : `${count} settlers walking in`),
  settlersComing: (secondsPerSettler: number) => `A newcomer about every ${secondsPerSettler} s`,
  holdUpWords: {
    noSpareBeds: 'No newcomers until there are spare beds',
    noFoodInReach: 'No newcomers until there is food by the beds',
    noWorkWaiting: 'No newcomers until there is work for them',
  },
  chipBuilding: (count: number) => ` · ${count} building`,
  chipSummary: (housed: number, employed: number, building: number, jobless: number, hungry: number) =>
    [
      `${housed} living here, ${employed} at work`,
      building > 0 ? `${building} building` : '',
      jobless > 0 ? `${jobless} with no work` : '',
      hungry > 0 ? `${hungry} hungry` : '',
    ]
      .filter((part) => part !== '')
      .join(', ') + '. Tap for who is doing what.',

  // The figures that point at a hitch, as tappable labels.
  hungryLabel: (count: number) => `${count} hungry`,
  joblessNoFreePostsLabel: (count: number) => `${count} jobless: no free posts`,
  joblessNothingInReachLabel: (count: number) => `${count} jobless: nothing within reach`,
  emptyPostsLabel: (count: number) => (count === 1 ? '1 post empty' : `${count} posts empty`),
  longCommuteLabel: (seconds: number) => `Long trips to work: ${seconds} s`,
  siteWithoutBuildersLabel: (count: number) => (count === 1 ? '1 site with no builders' : `${count} sites with no builders`),
  noSpareBedsLabel: 'No newcomers: no spare beds',
  noFoodInReachLabel: 'No newcomers: no food by the spare beds',
  noWorkWaitingLabel: 'No newcomers: no work for them',

  // One line each: what is wrong, then what to do.
  pantriesRefilling: (count: number) =>
    `${count} hungry while their pantries refill. Food is in store, so it is on its way; they work at half speed meanwhile.`,
  farmCannotKeepUp: (count: number) =>
    `${count} hungry and the stores are out of food: the farms cannot keep up. Build another farm the depot can reach.`,
  nothingInReach: (count: number, workplaceName: string) =>
    `${count} can't reach the free posts at ${workplaceName}. A cottage beside it fills them; a railway between would bring these over.`,
  longCommute: (seconds: number, workplaceName: string) =>
    `Workers spend about ${seconds} seconds getting to work. A cottage a short walk from ${workplaceName} leaves more of the day for work.`,
  noSpareBeds: (workplaceName: string) =>
    `Settlers would come for the work, but every bed is taken. Build a cottage a short walk from ${workplaceName}.`,
  noSpareBedsAnywhere: 'Settlers would come for the work, but every bed is taken. Build a cottage near the stores.',
  noFoodByTheBeds: (cottageName: string) =>
    `Nobody settles where there is nothing to eat: ${cottageName} has no food within a short walk. Knock it down for a full refund and rebuild it nearer the stores.`,
  emptyStoreByTheBeds: (storeName: string) =>
    `Nobody settles where the larder is bare: ${storeName}, by the spare beds, has no food. Build a farm to stock it.`,
  foodComingByTrain: (cottageName: string) =>
    `The trains are bringing food to the platform by ${cottageName}. Settlers will move in once the first loaf lands.`,
  foodComingByCart: (cottageName: string) =>
    `A cart is on its way from the stores with food for the pantry at ${cottageName}. Settlers will move in once it is stocked.`,
  foodCutOff: (larder: string, emptyStore: string) =>
    `There is plenty to eat in ${larder} and not a crumb in ${emptyStore}, where the newcomers' beds are, and no cart can get from one to the other. A line of track with a station by each would do it, or a road with a bridge.`,
  noFoodForNewcomers: 'Newcomers wait until there is food within a short walk of a spare bed.',
  freeHandsForTheFarm: (buildingName: string, farmName: string) =>
    `Nobody new will settle without food, and ${farmName} has nobody to work it. Knock down ${buildingName} (you get back all it cost): its hands will take up the farm.`,
  emptyPostsCovered: (count: number) => `${count} posts empty, but enough hands are on their way to fill them. Nothing to do.`,
} as const;
