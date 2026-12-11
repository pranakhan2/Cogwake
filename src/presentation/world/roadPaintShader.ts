// GLSL that paints roads onto the ground (see GroundOverlay and RoadLayer).
// Each tile of the road mask says which of its edges the road leaves by;
// the road runs from the tile centre out to the middle of each of those
// edges, round a quarter circle on a bend, so tiles join into continuous
// paths with proper bends, T-junctions and crossroads. The surface is packed
// earth with a cobbled crown and soft, ragged edges where grass creeps in.
// Roads still being built show as freshly dug earth that widens and gains
// its cobbles as the work goes on; planned roads glow as a ghost.
//
// Road mask channels, one texel per tile, each a byte:
//   r: road edges (1 north, 2 east, 4 south, 8 west) + 16 if there is road + 32 if it is a bridge (not painted)
//   g: how far the road is built, 0 to 255
//   b: preview: 0 none, 1 planned and buildable, 2 planned but refused, 3 marked for removal
//   a: the edges the planned road leaves by, as in r

export const roadPaintDeclarations = /* glsl */ `
uniform sampler2D roadMask;

const float roadHalfWidth = 0.15;
const float roadEdgeSoftness = 0.035;

ivec4 roadMaskAt(vec2 tile) {
  if (tile.x < 0.0 || tile.y < 0.0 || tile.x >= overlayMapSize.x || tile.y >= overlayMapSize.y) {
    return ivec4(0);
  }
  return ivec4(texelFetch(roadMask, ivec2(tile), 0) * 255.0 + 0.5);
}

float distanceToSegment(vec2 point, vec2 from, vec2 to) {
  vec2 along = to - from;
  float fraction = clamp(dot(point - from, along) / dot(along, along), 0.0, 1.0);
  return length(point - from - along * fraction);
}

/** Distance from a point in the tile (centre at 0) to the middle line of a road leaving by these edges. */
float roadCentrelineDistance(vec2 pointInTile, int edges) {
  bool north = (edges & 1) != 0;
  bool east = (edges & 2) != 0;
  bool south = (edges & 4) != 0;
  bool west = (edges & 8) != 0;
  int edgeCount = int(north) + int(east) + int(south) + int(west);
  bool isBend = edgeCount == 2 && !(north && south) && !(east && west);
  if (isBend) {
    vec2 corner = vec2(east ? 0.5 : -0.5, south ? 0.5 : -0.5);
    return abs(length(pointInTile - corner) - 0.5);
  }
  float distance = length(pointInTile);
  if (north) distance = min(distance, distanceToSegment(pointInTile, vec2(0.0), vec2(0.0, -0.5)));
  if (east) distance = min(distance, distanceToSegment(pointInTile, vec2(0.0), vec2(0.5, 0.0)));
  if (south) distance = min(distance, distanceToSegment(pointInTile, vec2(0.0), vec2(0.0, 0.5)));
  if (west) distance = min(distance, distanceToSegment(pointInTile, vec2(0.0), vec2(-0.5, 0.0)));
  return distance;
}

/** 0 between cobbles, 1 on a cobble's crown: rows of stones laid like bricks. */
float cobblePattern(vec2 groundPoint) {
  const float stonesPerTile = 16.0;
  vec2 scaled = groundPoint * stonesPerTile;
  scaled.x += mod(floor(scaled.y), 2.0) * 0.5;
  vec2 cell = floor(scaled);
  vec2 withinCell = fract(scaled) - 0.5;
  withinCell += (vec2(overlayHash(cell), overlayHash(cell + 17.0)) - 0.5) * 0.12;
  float stone = roundedSquareDistance(withinCell, 0.4, 0.22);
  return 1.0 - smoothstep(-0.12, 0.02, stone);
}
`;

export const roadPaintChunk = /* glsl */ `
{
  ivec4 road = roadMaskAt(tile);
  bool hasRoad = (road.r & 16) != 0 && (road.r & 32) == 0;
  float edgeWobble = (overlayValueNoise(groundPoint * 9.0) - 0.5) * 0.05;
  if (hasRoad) {
    float built = float(road.g) / 255.0;
    float halfWidth = roadHalfWidth * mix(0.55, 1.0, smoothstep(0.0, 0.6, built));
    float centreDistance = roadCentrelineDistance(pointInTile, road.r & 15);
    float coverage = 1.0 - smoothstep(halfWidth - roadEdgeSoftness, halfWidth + roadEdgeSoftness, centreDistance + edgeWobble);
    const vec3 packedEarth = vec3(0.42, 0.31, 0.17);
    const vec3 freshEarth = vec3(0.27, 0.17, 0.09);
    const vec3 cobbleStone = vec3(0.55, 0.51, 0.44);
    const vec3 cobbleJoint = vec3(0.26, 0.22, 0.16);
    float crown = 1.0 - smoothstep(halfWidth * 0.45, halfWidth * 0.85, centreDistance);
    float cobbles = cobblePattern(groundPoint) * crown * smoothstep(0.65, 0.95, built);
    float pebbles = step(0.82, overlayValueNoise(groundPoint * 31.0)) * 0.3;
    vec3 surface = mix(freshEarth, packedEarth, smoothstep(0.2, 0.8, built));
    surface = mix(surface, mix(cobbleJoint, cobbleStone, cobbles), crown * smoothstep(0.65, 0.95, built));
    surface *= 0.92 + pebbles + overlayValueNoise(groundPoint * 4.0) * 0.12;
    diffuseColor.rgb = mix(diffuseColor.rgb, surface, coverage);
    // Surveyor's stakes mark a road the builders have not started yet.
    float stakeLine = 1.0 - smoothstep(0.0, pixelWidth * 1.5, abs(centreDistance - roadHalfWidth));
    float dashes = step(0.5, fract((groundPoint.x + groundPoint.y) * 5.0));
    totalEmissiveRadiance += vec3(0.9, 0.75, 0.45) * stakeLine * dashes * (1.0 - smoothstep(0.0, 0.15, built)) * 0.35;
  }
  int preview = road.b;
  if (preview != 0) {
    int previewEdges = preview == 3 ? (road.r & 15) : road.a;
    float centreDistance = roadCentrelineDistance(pointInTile, previewEdges);
    float body = 1.0 - smoothstep(roadHalfWidth - pixelWidth, roadHalfWidth + pixelWidth, centreDistance);
    float rim = body * smoothstep(roadHalfWidth - 0.05, roadHalfWidth - 0.01, centreDistance);
    vec3 previewColour = preview == 1 ? vec3(1.0, 0.82, 0.45) : vec3(0.95, 0.22, 0.12);
    float pulse = 0.8 + 0.2 * sin(overlayTime * 5.0);
    float stripes = preview == 3 ? step(0.5, fract((groundPoint.x - groundPoint.y) * 6.0)) : 1.0;
    diffuseColor.rgb = mix(diffuseColor.rgb, previewColour, body * 0.35 * stripes + rim * 0.55);
    totalEmissiveRadiance += previewColour * (body * 0.18 * stripes + rim * 0.45) * pulse;
  }
}
`;
