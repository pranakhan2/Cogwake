// The cases of the drawing check (scripts/drawingCheck.mjs), each drawn with
// real touches on `?preview=drawing` and checked in the game state. Each
// returns one line saying what it showed. Tiles come from the world's
// landmarks (src/interface/development/previewDrawingWorld.ts).

export function check(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

const tile = (column, row) => ({ column, row });
const sameTile = (first, second) => first.column === second.column && first.row === second.row;
const tileText = (each) => `${each.column},${each.row}`;

/** How often the route turns: a clean L has one bend, a staircase many. */
function bendsIn(routeTiles) {
  let bends = 0;
  for (let index = 2; index < routeTiles.length; index += 1) {
    const [first, second, third] = routeTiles.slice(index - 2, index + 1);
    const before = [second.column - first.column, second.row - first.row];
    const after = [third.column - second.column, third.row - second.row];
    if (before[0] !== after[0] || before[1] !== after[1]) {
      bends += 1;
    }
  }
  return bends;
}

/** Drags, checks the route while the finger is still down, lifts, checks the works, then undoes them. */
async function drawAndUndo(drawing, tiles, { whileDown, afterLifting, screenshot }) {
  const storesBefore = await drawing.stores();
  const seen = await drawAndLift(drawing, tiles, { whileDown, screenshot });
  const works = await drawing.works();
  check(works.length === 1, `lifting the finger started ${works.length} works, not 1`);
  const said = await afterLifting(seen, works[0]);
  await drawing.undo(storesBefore);
  return `${said}; built on release, undone with everything paid back`;
}

/** Drags and lifts, checking the route while the finger is still down; returns what was previewed. */
async function drawAndLift(drawing, tiles, { whileDown, screenshot }) {
  let seen = null;
  await drawing.drag(tiles, async () => {
    seen = await drawing.preview();
    check(seen !== null, 'nothing was previewed during the drag');
    await whileDown(seen);
    if (screenshot !== undefined) {
      await drawing.screenshot(screenshot);
    }
  });
  return seen;
}

/** The track keeps to the finger's trail: no way back or shortcut is added (a little slack for joins and corners). */
function keepsToTheFinger(route, drawnTiles) {
  return route.lengthTiles <= drawnTiles + 3;
}

export const drawingCases = [
  {
    letter: 'a',
    name: 'diagonal',
    run: async (drawing) => {
      await drawing.use('drawTrack');
      let tag = null;
      return drawAndUndo(drawing, [drawing.at.middleOfTheLine, drawing.at.openGroundSouthEast], {
        screenshot: 'mid-drag',
        whileDown: async (route) => {
          check(route.willBuild, `the diagonal would not build (stop: ${route.stop}, refusal: ${route.refusal})`);
          check(route.planKind === 'staysDormant', `a drag from the loop out into open ground is not an unfinished line (kind: ${route.planKind})`);
          check(bendsIn(route.routeTiles) <= 2, `the diagonal has ${bendsIn(route.routeTiles)} bends (finger at ${tileText(route.finger)}): ${route.routeTiles.map(tileText).join(' ')}`);
          check(route.notes.includes('leavesTrack') && !route.notes.includes('rejoinsTrack'), `the line does not show only where it leaves the track (notes: ${route.notes.join(', ')})`);
          check(keepsToTheFinger(route, 7), `the game added track the finger did not draw (${route.lengthTiles} tiles)`);
          tag = await drawing.tag();
          check(tag !== null && /loop/i.test(tag.text), `the tag does not say the line is not a loop yet ("${tag?.text}")`);
        },
        afterLifting: async (route, works) => {
          check(works.kind === 'track' && works.tiles.length === route.lengthTiles, `the works cover ${works.tiles.length} tiles, the ghost showed ${route.lengthTiles}`);
          return `the line followed the finger (${route.lengthTiles} tiles, no way back added) and stays dormant; tag "${tag.text}"`;
        },
      });
    },
  },
  {
    letter: 'b',
    name: 'through the depot',
    run: async (drawing) => {
      await drawing.use('drawTrack');
      const depot = tile(20, 26);
      return drawAndUndo(drawing, [tile(16, 27), depot, tile(23, 23)], {
        whileDown: async (route) => {
          check(route.willBuild, `the line past the depot would not build (stop: ${route.stop}, refusal: ${route.refusal})`);
          check(!route.routeTiles.some((each) => sameTile(each, depot)), 'the line runs through the depot');
        },
        afterLifting: async (route) => `the finger crossed the depot; the line went round it (${route.lengthTiles} tiles)`,
      });
    },
  },
  {
    letter: 'c',
    name: 'bridge',
    run: async (drawing) => {
      await drawing.use('drawTrack');
      return drawAndUndo(drawing, [tile(14, 27), tile(14, 24), drawing.at.westOfTheInlet], {
        screenshot: 'bridge',
        whileDown: async (route) => {
          check(route.bridges >= 1 && route.notes.includes('bridge'), `no bridge over the inlet (bridges: ${route.bridges}, stop: ${route.stop}, refusal: ${route.refusal})`);
        },
        afterLifting: async (route, works) => {
          check(works.tiles.some((each) => each.column === 11), `the works do not cross the inlet: ${works.tiles.map(tileText).join(' ')}`);
          return `bridged the inlet (${route.bridges} bridges, ${route.lengthTiles} tiles)`;
        },
      });
    },
  },
  {
    letter: 'd',
    name: 'track over road',
    run: async (drawing) => {
      await drawing.use('drawTrack');
      return drawAndUndo(drawing, [tile(16, 27), tile(16, 20)], {
        screenshot: 'level-crossing',
        whileDown: async (route) => {
          check(route.notes.includes('levelCrossing'), `no level crossing where the track meets the road (notes: ${route.notes.join(', ')}, stop: ${route.stop}, refusal: ${route.refusal})`);
        },
        afterLifting: async (route, works) => {
          check(works.tiles.some((each) => sameTile(each, tile(16, 23))), 'the works do not cross the road');
          return `crosses the road at 16,23 as a level crossing`;
        },
      });
    },
  },
  {
    letter: 'd',
    name: 'road over track',
    run: async (drawing) => {
      await drawing.use('drawRoad');
      return drawAndUndo(drawing, [tile(18, 34), tile(18, 24)], {
        whileDown: async (route) => {
          check(route.levelCrossings >= 1, `the road does not cross the track as a level crossing (stop: ${route.stop}, refusal: ${route.refusal})`);
        },
        afterLifting: async (route, works) => {
          check(works.kind === 'road' && works.tiles.some((each) => sameTile(each, tile(18, 30))), 'the road works do not cross the loop');
          return `the road crosses the loop at 18,30 as a level crossing`;
        },
      });
    },
  },
  {
    letter: 'e',
    name: 'ending on the corner',
    run: async (drawing) => {
      await drawing.use('drawTrack');
      return drawAndUndo(drawing, [tile(16, 30), tile(16, 34), tile(24, 34), drawing.at.bend], {
        whileDown: async (route) => {
          check(route.planKind === 'wakesSideLoop' && route.willBuild, `aiming back at the corner did not make a side loop that wakes (kind: ${route.planKind}, stop: ${route.stop}, refusal: ${route.refusal})`);
          check(!route.routeTiles.some((each) => sameTile(each, drawing.at.bend)), 'the side loop joins on the corner itself');
        },
        afterLifting: async (route) => `aimed at the corner, the side loop rejoined on plain straight track (${route.lengthTiles} tiles)`,
      });
    },
  },
  {
    letter: 'f',
    name: 'loop',
    run: async (drawing) => {
      await drawing.use('drawTrack');
      return drawAndUndo(drawing, [tile(15, 30), tile(15, 33), tile(20, 33), tile(20, 30)], {
        screenshot: 'loop-closing',
        whileDown: async (route) => {
          check(route.planKind === 'wakesSideLoop' && route.notes.includes('rejoinsTrack'), `a drag out and back onto the track does not make a side loop that wakes (kind: ${route.planKind}, stop: ${route.stop}, refusal: ${route.refusal})`);
          check(keepsToTheFinger(route, 10) && route.lengthTiles >= 8, `the line does not follow the finger (${route.lengthTiles} tiles for a 10-tile drag): ${route.routeTiles.map(tileText).join(" ")}`);
        },
        afterLifting: async (route) => `drawn out and back onto the track: a side loop of ${route.lengthTiles} tiles that wakes once built`,
      });
    },
  },
  {
    letter: 'h',
    name: 'bring it round',
    run: async (drawing) => {
      await drawing.use('drawTrack');
      const storesBefore = await drawing.stores();
      const openEnd = tile(18, 34);
      const outward = await drawAndLift(drawing, [tile(15, 30), tile(15, 34), openEnd], {
        whileDown: async (route) => check(route.planKind === 'staysDormant' && route.willBuild, `the first stretch is not an unfinished line (kind: ${route.planKind}, refusal: ${route.refusal})`),
      });
      await drawing.use('drawTrack');
      const homeward = await drawAndLift(drawing, [openEnd, tile(20, 34), tile(20, 30)], {
        screenshot: 'bring-it-round',
        whileDown: async (route) => {
          check(route.planKind === 'wakesSideLoop' && route.willBuild, `carrying the line on from its open end back to the track does not wake it (kind: ${route.planKind}, stop: ${route.stop}, refusal: ${route.refusal}, waking: ${route.wakingRefusal})`);
          check(sameTile(route.routeTiles[0], openEnd), `the second stretch does not carry on from the open end (starts at ${tileText(route.routeTiles[0])})`);
        },
      });
      const [first] = await drawing.works();
      check((await drawing.works()).length === 2, 'the two stretches are not both under way');
      // Undo calls off the last stretch; the first is called off from its works, as from the railway panel.
      await drawing.page.evaluate((worksId) => window.cogwakeDevelopment.session.submit({ kind: 'cancelWorks', worksId }), first.id);
      await drawing.undo(storesBefore);
      return `out to an open end (${outward.lengthTiles} tiles, dormant), then on from it back to the track (${homeward.lengthTiles} tiles): the line will wake; both called off, everything paid back`;
    },
  },
  {
    letter: 'g',
    name: 'out to sea',
    run: async (drawing) => {
      await drawing.use('drawTrack');
      let tag = null;
      return drawAndUndo(drawing, [tile(22, 28), drawing.at.outAtSea], {
        screenshot: 'stops-short',
        whileDown: async (route) => {
          check(route.stop !== null && route.willBuild, `a drag out to sea was not offered a shorter line with a reason (stop: ${route.stop}, refusal: ${route.refusal})`);
          tag = await drawing.tag();
          check(tag?.isWarning === true, 'the tag did not turn amber for a line that stops short');
        },
        afterLifting: async (route) => `stopped at the coast (${route.stop}), built ${route.lengthTiles} tiles; amber tag "${tag.text}"`,
      });
    },
  },
  {
    letter: 'j',
    name: 'tap-tap',
    run: async (drawing) => {
      await drawing.use('drawTrack');
      const storesBefore = await drawing.stores();
      await drawing.tap(drawing.at.middleOfTheLine);
      const chosen = await drawing.preview();
      check(chosen?.stage === 'choosingEnd', `the first tap did not choose a start (stage: ${chosen?.stage})`);
      await drawing.tap(tile(17, 34));
      const route = await drawing.preview();
      check(route?.stage === 'waitingToBuild' && route.willBuild, `the second tap did not plan a line to build (stage: ${route?.stage}, refusal: ${route?.refusal})`);
      check((await drawing.works()).length === 0, 'the taps built without "Build it"');
      await drawing.screenshot('tap-tap');
      await drawing.page.getByTestId('drawing-build').click();
      await drawing.page.waitForTimeout(200);
      check((await drawing.works()).length === 1, '"Build it" did not start the works');
      await drawing.undo(storesBefore);
      return `two taps planned a line of ${route.lengthTiles} tiles, "Build it" started it, undone`;
    },
  },
  {
    letter: 'k',
    name: 'second finger',
    run: async (drawing) => {
      await drawing.use('drawTrack');
      const [start, middle, other] = await drawing.frame([drawing.at.middleOfTheLine, tile(17, 34), tile(20, 25)]);
      const { touch } = drawing;
      await touch.down(0, start);
      await touch.moveTo(0, middle);
      // The route is worked out on the next frame, which software rendering can be slow to draw.
      await drawing.page.waitForFunction(() => window.cogwakeDevelopment.transportPreview()?.willBuild === true, null, { timeout: 5000 }).catch(() => undefined);
      const during = await drawing.preview();
      check(during?.willBuild === true, `the one-finger drag showed nothing to build (${JSON.stringify(during)})`);
      await touch.down(1, other);
      await touch.moveTo(1, { left: other.left + 40, top: other.top + 20 });
      await touch.up(1);
      await touch.up(0);
      await drawing.page.waitForTimeout(200);
      check((await drawing.works()).length === 0, 'a second finger landing mid-drag still built the route');
      check((await drawing.preview()) === null, 'the cancelled drag left a ghost behind');
      return 'a second finger landing mid-drag cancelled it: nothing built, no ghost left';
    },
  },
  {
    letter: 'i',
    name: 'take up road',
    run: async (drawing) => {
      await drawing.use('removeRoad');
      const roadsBefore = await drawing.roadTileCount();
      await drawing.drag([drawing.at.roadWest, drawing.at.roadEast], async () => {
        await drawing.screenshot('erase');
      });
      const waiting = await drawing.preview();
      check(waiting?.stage === 'waiting' && (await drawing.roadTileCount()) === roadsBefore, 'a long stretch of road came up without asking');
      await drawing.page.getByTestId('drawing-build').click();
      await drawing.page.waitForTimeout(200);
      const roadsAfter = await drawing.roadTileCount();
      check(roadsAfter === roadsBefore - waiting.lengthTiles, `"Take it up" took up ${roadsBefore - roadsAfter} road tiles, not ${waiting.lengthTiles}`);
      return `${waiting.lengthTiles} tiles of road waited for "Take it up", then came up`;
    },
  },
  {
    letter: 'l',
    name: 'remove tool',
    run: async (drawing) => {
      const page = drawing.page;
      await page.getByTestId('build-remove').tap();
      const barTitle = await page.getByTestId('drawing-bar').locator('.drawing-bar__title').textContent();
      check(barTitle === 'Removing', `one tap on the dock's Remove did not take up the Remove tool (drawing bar: "${barTitle}")`);

      const trackBefore = (await drawing.railway()).track.length;
      await drawing.tap(drawing.at.middleOfTheLine);
      await page.waitForTimeout(200);
      const pickedTrack = await drawing.preview();
      const tag = await drawing.tag();
      await drawing.screenshot('remove-stretch');
      check(pickedTrack?.planKind === 'track' && /\+\d+ wood/.test(tag?.text ?? ''), `tapping the loop did not mark its track with what comes back (${JSON.stringify(pickedTrack)}, tag "${tag?.text}")`);
      await drawing.tap(drawing.at.middleOfTheLine);
      await page.waitForTimeout(200);
      const trackAfter = (await drawing.railway()).track.length;
      check(trackAfter < trackBefore, `a second tap did not take the track up (${trackBefore} → ${trackAfter} tiles)`);

      const site = drawing.at.openGroundNorthWest;
      const placed = await page.evaluate((tile) => window.cogwakeDevelopment.session.submit({ kind: 'placeBuilding', buildingKind: 'cottage', tile }).succeeded, site);
      check(placed, 'could not stake out a cottage to remove');
      const storesBefore = await drawing.stores();
      await drawing.tap(site);
      await page.waitForTimeout(200);
      const picked = await drawing.preview();
      const pickedTag = await drawing.tag();
      check(picked?.tool === 'remove' && picked.planKind === 'building' && /\+\d+ wood/.test(pickedTag?.text ?? ''), `tapping the cottage did not mark it with what comes back (${JSON.stringify(picked)}, tag "${pickedTag?.text}")`);
      await drawing.screenshot('remove-building');
      await drawing.tap(site);
      await page.waitForTimeout(200);
      const cost = await page.evaluate(() => window.cogwakeDevelopment.session.gameData.buildings.cottage.constructionCost);
      const storesAfter = await drawing.stores();
      for (const [resource, amount] of Object.entries(cost)) {
        check(Math.abs((storesAfter[resource] ?? 0) - (storesBefore[resource] ?? 0) - amount) < 0.5, `removing the cottage gave back ${(storesAfter[resource] ?? 0) - (storesBefore[resource] ?? 0)} ${resource}, not ${amount}`);
      }
      return `the dock's Remove button took up the loop with two taps (tag "${tag.text}", ${trackBefore} → ${trackAfter} tiles) and a cottage with two taps (tag "${pickedTag.text}"), all of its cost back`;
    },
  },
];
