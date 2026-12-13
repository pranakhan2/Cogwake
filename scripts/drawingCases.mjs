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
  let seen = null;
  await drawing.drag(tiles, async () => {
    seen = await drawing.preview();
    check(seen !== null, 'nothing was previewed during the drag');
    await whileDown(seen);
    if (screenshot !== undefined) {
      await drawing.screenshot(screenshot);
    }
  });
  const works = await drawing.works();
  check(works.length === 1, `lifting the finger started ${works.length} works, not 1`);
  const said = await afterLifting(seen, works[0]);
  await drawing.undo(storesBefore);
  return `${said}; built on release, undone with everything paid back`;
}

export const drawingCases = [
  {
    letter: 'a',
    name: 'diagonal',
    run: async (drawing) => {
      await drawing.use('drawTrack');
      let tag = null;
      return drawAndUndo(drawing, [drawing.at.westLineEnd, drawing.at.openGroundSouthEast], {
        screenshot: 'mid-drag',
        whileDown: async (route) => {
          check(route.willBuild, `the diagonal would not build (stop: ${route.stop}, refusal: ${route.refusal})`);
          check(bendsIn(route.routeTiles) <= 1, `the diagonal has ${bendsIn(route.routeTiles)} bends (finger at ${tileText(route.finger)}): ${route.routeTiles.map(tileText).join(' ')}`);
          check(route.notes.includes('joinsLine'), `no "joins the line" snap at the start (notes: ${route.notes.join(', ')})`);
          tag = await drawing.tag();
          check(tag !== null && /tile/.test(tag.text), 'no cost tag beside the finger during the drag');
        },
        afterLifting: async (route, works) => {
          check(works.kind === 'track' && works.tiles.length === route.lengthTiles, `the works cover ${works.tiles.length} tiles, the ghost showed ${route.lengthTiles}`);
          return `one bend over ${route.lengthTiles} tiles, snapped to the line end; tag "${tag.text}"`;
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
      return drawAndUndo(drawing, [drawing.at.eastLineEnd, depot, tile(17, 25)], {
        whileDown: async (route) => {
          check(route.willBuild, `the route past the depot would not build (stop: ${route.stop})`);
          check(!route.routeTiles.some((each) => sameTile(each, depot)), 'the route runs through the depot');
        },
        afterLifting: async (route) => `the finger crossed the depot; the route went round it (${route.lengthTiles} tiles)`,
      });
    },
  },
  {
    letter: 'c',
    name: 'bridge',
    run: async (drawing) => {
      await drawing.use('drawTrack');
      return drawAndUndo(drawing, [drawing.at.westLineEnd, tile(13, 24), drawing.at.westOfTheInlet], {
        screenshot: 'bridge',
        whileDown: async (route) => {
          check(route.bridges >= 1 && route.notes.includes('bridge'), `no bridge over the inlet (bridges: ${route.bridges}, stop: ${route.stop})`);
        },
        afterLifting: async (route, works) => {
          check(works.tiles.some((each) => each.column === 11), `the works do not cross the inlet: ${works.tiles.map(tileText).join(' ')}`);
          return `bridged the inlet (${route.bridges} bridge, ${route.lengthTiles} tiles)`;
        },
      });
    },
  },
  {
    letter: 'd',
    name: 'track over road',
    run: async (drawing) => {
      await drawing.use('drawTrack');
      return drawAndUndo(drawing, [drawing.at.westLineEnd, tile(13, 20)], {
        screenshot: 'level-crossing',
        whileDown: async (route) => {
          check(route.notes.includes('levelCrossing'), `no level crossing where the track meets the road (notes: ${route.notes.join(', ')}, stop: ${route.stop})`);
        },
        afterLifting: async (route, works) => {
          check(works.tiles.some((each) => sameTile(each, tile(13, 23))), 'the works do not cross the road');
          return `crosses the road at 13,23 as a level crossing`;
        },
      });
    },
  },
  {
    letter: 'd',
    name: 'road over track',
    run: async (drawing) => {
      await drawing.use('drawRoad');
      return drawAndUndo(drawing, [tile(18, 34), tile(18, 26)], {
        whileDown: async (route) => {
          check(route.levelCrossings >= 1, `the road does not cross the track as a level crossing (stop: ${route.stop}, refusal: ${route.refusal})`);
        },
        afterLifting: async (route, works) => {
          check(works.kind === 'road' && works.tiles.some((each) => sameTile(each, tile(18, 30))), 'the road works do not cross the line');
          return `the road crosses the line at 18,30 as a level crossing`;
        },
      });
    },
  },
  {
    letter: 'e',
    name: 'branch from the middle',
    run: async (drawing) => {
      await drawing.use('drawTrack');
      return drawAndUndo(drawing, [drawing.at.middleOfTheLine, tile(17, 35)], {
        whileDown: async (route) => {
          check(route.planKind === 'newBranch' && route.notes.includes('newBranch'), `starting on the middle of the line did not branch (kind: ${route.planKind})`);
        },
        afterLifting: async (route) => `a new branch from the middle of the line (${route.lengthTiles} tiles)`,
      });
    },
  },
  {
    letter: 'e',
    name: 'ending on the bend',
    run: async (drawing) => {
      await drawing.use('drawTrack');
      return drawAndUndo(drawing, [tile(26, 33), drawing.at.bend], {
        whileDown: async (route) => {
          check(route.planKind === 'newBranch', `aiming at the bend did not branch (kind: ${route.planKind}, stop: ${route.stop})`);
          check(!route.routeTiles.some((each) => sameTile(each, drawing.at.bend)), 'the branch joins on the bend itself');
        },
        afterLifting: async (route) => `aimed at the bend, joined at ${tileText(route.routeTiles[0])}, the nearest straight`,
      });
    },
  },
  {
    letter: 'f',
    name: 'loop',
    run: async (drawing) => {
      await drawing.use('drawTrack');
      return drawAndUndo(drawing, [drawing.at.westLineEnd, tile(13, 27), drawing.at.eastLineEnd], {
        screenshot: 'loop-closing',
        whileDown: async (route) => {
          check(route.planKind === 'closeLoop' && route.notes.includes('closesLoop'), `the loop does not close (kind: ${route.planKind}, stop: ${route.stop})`);
        },
        afterLifting: async (route) => `closes the loop with ${route.lengthTiles} tiles`,
      });
    },
  },
  {
    letter: 'g',
    name: 'out to sea',
    run: async (drawing) => {
      await drawing.use('drawTrack');
      let tag = null;
      return drawAndUndo(drawing, [drawing.at.eastLineEnd, drawing.at.outAtSea], {
        screenshot: 'stops-short',
        whileDown: async (route) => {
          check(route.stop !== null && route.willBuild, `a drag out to sea was not offered a partial route with a reason (stop: ${route.stop})`);
          tag = await drawing.tag();
          check(tag?.isWarning === true, 'the tag did not turn amber for a route that stops short');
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
      await drawing.tap(drawing.at.westLineEnd);
      const chosen = await drawing.preview();
      check(chosen?.stage === 'choosingEnd', `the first tap did not choose a start (stage: ${chosen?.stage})`);
      await drawing.tap(tile(13, 24));
      const route = await drawing.preview();
      check(route?.stage === 'waitingToBuild' && route.willBuild, `the second tap did not plan a route to build (stage: ${route?.stage})`);
      check((await drawing.works()).length === 0, 'the taps built without "Build it"');
      await drawing.screenshot('tap-tap');
      await drawing.page.getByTestId('drawing-build').click();
      await drawing.page.waitForTimeout(200);
      check((await drawing.works()).length === 1, '"Build it" did not start the works');
      await drawing.undo(storesBefore);
      return `two taps planned ${route.lengthTiles} tiles, "Build it" started them, undone`;
    },
  },
  {
    letter: 'k',
    name: 'second finger',
    run: async (drawing) => {
      await drawing.use('drawTrack');
      const [start, middle, other] = await drawing.frame([drawing.at.westLineEnd, tile(13, 25), tile(18, 27)]);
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
    name: 'take up',
    run: async (drawing) => {
      await drawing.use('removeTrack');
      const lineBefore = (await drawing.railway()).mainLine.length;
      let marked = null;
      let tag = null;
      await drawing.drag([drawing.at.westLineEnd, tile(17, 30)], async () => {
        marked = await drawing.preview();
        tag = await drawing.tag();
        await drawing.screenshot('erase');
      });
      check(marked?.lengthTiles === 5 && /\+\d+ wood/.test(tag?.text ?? ''), `the stretch to take up was not marked with its refund (${marked?.lengthTiles} tiles, tag "${tag?.text}")`);
      const lineAfter = (await drawing.railway()).mainLine.length;
      check(lineAfter === lineBefore - 5, `lifting took up ${lineBefore - lineAfter} tiles, not 5`);

      await drawing.use('removeRoad');
      const roadsBefore = await drawing.roadTileCount();
      await drawing.drag([drawing.at.roadWest, drawing.at.roadEast]);
      const waiting = await drawing.preview();
      check(waiting?.stage === 'waiting' && (await drawing.roadTileCount()) === roadsBefore, 'a long stretch of road came up without asking');
      await drawing.page.getByTestId('drawing-build').click();
      await drawing.page.waitForTimeout(200);
      const roadsAfter = await drawing.roadTileCount();
      check(roadsAfter === roadsBefore - waiting.lengthTiles, `"Take it up" took up ${roadsBefore - roadsAfter} road tiles, not ${waiting.lengthTiles}`);
      return `5 tiles of track came up on release (tag "${tag.text}"); ${waiting.lengthTiles} tiles of road waited for "Take it up", then came up`;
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

      const lineBefore = (await drawing.railway()).mainLine.length;
      let tag = null;
      await drawing.drag([drawing.at.bend, drawing.at.eastLineEnd], async () => {
        tag = await drawing.tag();
        await drawing.screenshot('remove-stretch');
      });
      const lineAfter = (await drawing.railway()).mainLine.length;
      check(/\+\d+ wood/.test(tag?.text ?? '') && lineAfter < lineBefore, `dragging with Remove did not take the track up with its refund shown (tag "${tag?.text}", ${lineBefore} → ${lineAfter} tiles)`);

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
      return `the dock's Remove button took up track with a drag (tag "${tag.text}") and a cottage with two taps (tag "${pickedTag.text}"), all of its cost back`;
    },
  },
];
