// How buildings go up. Placing a building pays for it and opens a
// construction site; the site's work is done by the island's free workers
// (builders) and, slowly, by the company's own standing crew, so a site
// always finishes even when nobody is free to help. Each building kind's
// share of work is its `constructionWorkSeconds` (see buildings).

export interface ConstructionSettings {
  /** Builders beyond this many on one site only get in each other's way, so no more are sent. */
  readonly mostBuildersPerSite: number;
  /**
   * Work the company's standing crew adds to every site each second, on an
   * island where people live. Slow on purpose: free hands build far faster.
   * One fed builder adds 1 work-second per second; a hungry one the hungry
   * work-speed factor.
   */
  readonly standingCrewWorkPerSecond: number;
  /**
   * Work the company's pioneer crew adds to every site each second on an
   * island where nobody lives yet. It raises the very first cottages and the
   * foothold on a new island briskly, since there is nobody else to do it.
   */
  readonly pioneerCrewWorkPerSecond: number;
}

export const constructionSettings: ConstructionSettings = {
  mostBuildersPerSite: 3,
  standingCrewWorkPerSecond: 0.5,
  pioneerCrewWorkPerSecond: 3,
};
