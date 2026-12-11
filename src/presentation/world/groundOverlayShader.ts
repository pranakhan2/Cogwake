// GLSL for the ground overlay (see GroundOverlay). Injected into the ground's
// standard material just after its emissive colour is known, so markings can
// both tint the ground and glow softly regardless of the light.

export const groundOverlayFragmentDeclarations = /* glsl */ `
varying vec3 groundWorldPosition;
uniform sampler2D overlayTileMask;
uniform vec2 overlayMapSize;
uniform float overlayStrength;
uniform float overlayTime;
uniform vec4 overlayHover;
uniform vec4 overlayCatchment;

float overlayHash(vec2 point) {
  return fract(sin(dot(point, vec2(127.1, 311.7))) * 43758.5453);
}

float overlayValueNoise(vec2 point) {
  vec2 cell = floor(point);
  vec2 blend = fract(point);
  blend = blend * blend * (3.0 - 2.0 * blend);
  float north = mix(overlayHash(cell), overlayHash(cell + vec2(1.0, 0.0)), blend.x);
  float south = mix(overlayHash(cell + vec2(0.0, 1.0)), overlayHash(cell + vec2(1.0, 1.0)), blend.x);
  return mix(north, south, blend.y);
}

/** Signed distance to a square with rounded corners centred on the origin; negative inside. */
float roundedSquareDistance(vec2 point, float halfSize, float cornerRadius) {
  vec2 beyondCorner = abs(point) - vec2(halfSize - cornerRadius);
  return length(max(beyondCorner, 0.0)) + min(max(beyondCorner.x, beyondCorner.y), 0.0) - cornerRadius;
}

vec4 overlayMaskAt(vec2 tile) {
  if (tile.x < 0.0 || tile.y < 0.0 || tile.x >= overlayMapSize.x || tile.y >= overlayMapSize.y) {
    return vec4(0.0);
  }
  return texelFetch(overlayTileMask, ivec2(tile), 0);
}
`;

export const groundOverlayFragmentChunk = /* glsl */ `
{
  vec2 groundPoint = groundWorldPosition.xz;
  // Close up, the ground gets sun-bleached patches, mottling and a fine grain.
  float bleachedPatches = smoothstep(0.45, 0.85, overlayValueNoise(groundPoint * 1.4));
  float mottling = overlayValueNoise(groundPoint * 6.0);
  float grain = overlayValueNoise(groundPoint * 23.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, 1.06, 0.82), bleachedPatches * 0.45);
  diffuseColor.rgb *= 0.88 + mottling * 0.16 + grain * 0.08;

  vec2 tile = floor(groundPoint + 0.5);
  vec2 pointInTile = groundPoint - tile;
  float pixelWidth = max(fwidth(groundPoint.x), fwidth(groundPoint.y));
  vec4 mask = overlayMaskAt(tile) * overlayStrength;

  const vec3 highlightColour = vec3(1.0, 0.82, 0.45);
  const vec3 patinaColour = vec3(0.08, 0.38, 0.33);
  float tileShape = roundedSquareDistance(pointInTile, 0.44, 0.14);
  float tileFill = 1.0 - smoothstep(-pixelWidth, pixelWidth, tileShape);
  float tileRim = tileFill * smoothstep(-0.06, -0.015, tileShape);
  float highlight = mask.r * (tileFill * 0.12 + tileRim * 0.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, highlightColour, highlight * 0.55);
  totalEmissiveRadiance += highlightColour * highlight * 0.3;

  float pulse = 0.65 + 0.35 * sin(overlayTime * 4.0);
  float ringDistance = abs(length(pointInTile) - 0.47) - 0.04;
  float candidateRing = 1.0 - smoothstep(0.0, pixelWidth * 1.5, ringDistance);
  totalEmissiveRadiance += vec3(0.35, 0.95, 0.85) * mask.g * candidateRing * pulse * 0.8;

  if (overlayHover.z > 0.5 && tile == overlayHover.xy) {
    vec3 hoverColour = overlayHover.w > 0.75 ? highlightColour
      : overlayHover.w < 0.25 ? vec3(0.9, 0.22, 0.12) : vec3(0.95, 0.92, 0.85);
    float hoverRim = tileFill * smoothstep(-0.12, -0.03, tileShape);
    diffuseColor.rgb = mix(diffuseColor.rgb, hoverColour, tileFill * 0.25 + hoverRim * 0.6);
    totalEmissiveRadiance += hoverColour * (tileFill * 0.12 + hoverRim * 0.4);
  }

  if (overlayCatchment.w > 0.5) {
    float edgeDistance = roundedSquareDistance(groundPoint - overlayCatchment.xy, overlayCatchment.z + 0.5, 0.4);
    float edgeLine = 1.0 - smoothstep(0.035, 0.035 + pixelWidth * 1.5, abs(edgeDistance));
    float inside = 1.0 - smoothstep(-pixelWidth, pixelWidth, edgeDistance);
    diffuseColor.rgb = mix(diffuseColor.rgb, patinaColour, inside * 0.12 + edgeLine * 0.5);
    totalEmissiveRadiance += vec3(0.3, 0.85, 0.75) * edgeLine * 0.45;
  }
}
`;
