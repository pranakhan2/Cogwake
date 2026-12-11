// GLSL for the sea (see WaterSurface): moving wave normals, depth-tinted
// colour from turquoise shallows to deep teal, the sky reflected by Fresnel,
// sun glints, foam where the water meets the beach, and see-through shallows.

export const waterVertexShader = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying vec3 waterWorldPosition;

void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  waterWorldPosition = worldPosition.xyz;
  vec4 mvPosition = viewMatrix * worldPosition;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

export const waterFragmentShader = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float time;
uniform vec3 towardsSun;
uniform vec3 sunColour;
uniform vec3 skyZenithColour;
uniform vec3 skyHorizonColour;
uniform vec3 shallowColour;
uniform vec3 deepColour;
uniform vec3 foamColour;
uniform sampler2D depthMap;
uniform vec2 depthMapOrigin;
uniform vec2 depthMapExtent;
uniform float depthMapMaximum;
varying vec3 waterWorldPosition;

float waterHash(vec2 point) {
  return fract(sin(dot(point, vec2(41.3, 289.1))) * 43758.5453);
}

float waterNoise(vec2 point) {
  vec2 cell = floor(point);
  vec2 blend = fract(point);
  blend = blend * blend * (3.0 - 2.0 * blend);
  float north = mix(waterHash(cell), waterHash(cell + vec2(1.0, 0.0)), blend.x);
  float south = mix(waterHash(cell + vec2(0.0, 1.0)), waterHash(cell + vec2(1.0, 1.0)), blend.x);
  return mix(north, south, blend.y);
}

float waterDepthAt(vec2 point) {
  vec2 mapCoordinate = (point - depthMapOrigin) / depthMapExtent;
  if (any(lessThan(mapCoordinate, vec2(0.0))) || any(greaterThan(mapCoordinate, vec2(1.0)))) {
    return depthMapMaximum;
  }
  return texture2D(depthMap, mapCoordinate).r * depthMapMaximum;
}

/** Adds one travelling wave's slope (its height's gradient) to the running total. */
void addWaveSlope(inout vec2 slope, vec2 point, vec2 direction, float wavelength, float amplitude, float speed) {
  float frequency = 6.2831853 / wavelength;
  float phase = dot(direction, point) * frequency + time * speed;
  slope += direction * cos(phase) * frequency * amplitude;
}

/** Slope of the value noise at a point: small, irregular ripples between the waves. */
vec2 rippleSlope(vec2 point) {
  const float step = 0.08;
  float east = waterNoise(point + vec2(step, 0.0)) - waterNoise(point - vec2(step, 0.0));
  float south = waterNoise(point + vec2(0.0, step)) - waterNoise(point - vec2(0.0, step));
  return vec2(east, south) / (2.0 * step) * 0.1;
}

vec3 waveNormalAt(vec2 point, float calmness) {
  vec2 slope = vec2(0.0);
  addWaveSlope(slope, point, normalize(vec2(1.0, 0.35)), 3.1, 0.03, 1.1);
  addWaveSlope(slope, point, normalize(vec2(-0.4, 1.0)), 2.3, 0.022, 1.4);
  addWaveSlope(slope, point, normalize(vec2(0.8, -0.6)), 1.1, 0.01, 2.0);
  addWaveSlope(slope, point, normalize(vec2(-0.9, -0.2)), 0.61, 0.0045, 2.7);
  addWaveSlope(slope, point, normalize(vec2(0.3, -1.0)), 0.37, 0.0022, 3.4);
  addWaveSlope(slope, point, normalize(vec2(0.95, 0.5)), 0.23, 0.0012, 4.3);
  vec2 drift = vec2(time * 0.13, time * 0.08);
  slope += rippleSlope(point * 5.0 + drift) * 0.35 + rippleSlope(point * 11.0 - drift * 1.7) * 0.2;
  slope *= calmness;
  return normalize(vec3(-slope.x, 1.0, -slope.y));
}

vec3 skyColourInDirection(vec3 direction) {
  float upness = clamp(direction.y, 0.0, 1.0);
  return mix(skyHorizonColour, skyZenithColour, pow(upness, 0.6));
}

void main() {
  vec2 point = waterWorldPosition.xz;
  float depth = waterDepthAt(point);
  // Waves calm down in the shallows, where the sea floor drags on them.
  float calmness = mix(0.45, 1.0, smoothstep(0.0, 1.5, depth));
  vec3 normal = waveNormalAt(point, calmness);
  vec3 towardsViewer = normalize(cameraPosition - waterWorldPosition);

  float depthTint = smoothstep(0.0, 1.9, depth);
  vec3 bodyColour = mix(shallowColour, deepColour, depthTint);
  float sunFacing = max(dot(normal, towardsSun), 0.0);
  bodyColour *= 0.55 + 0.45 * sunFacing;

  vec3 reflected = reflect(-towardsViewer, normal);
  float fresnel = 0.03 + 0.97 * pow(1.0 - max(dot(normal, towardsViewer), 0.0), 5.0);
  // Shallows reflect less of the hazy sky, so their turquoise is not washed out.
  vec3 colour = mix(bodyColour, skyColourInDirection(reflected), fresnel * mix(0.35, 0.8, depthTint));

  float sunAlignment = max(dot(reflected, towardsSun), 0.0);
  colour += sunColour * (pow(sunAlignment, 600.0) * 2.5 + pow(sunAlignment, 40.0) * 0.12);

  float foamBreakup = waterNoise(point * 7.0 + vec2(time * 0.2, -time * 0.15));
  float edgeFoam = smoothstep(0.0, 0.012, depth) * (1.0 - smoothstep(0.02, 0.05 + foamBreakup * 0.05, depth));
  float surfBand = smoothstep(0.75, 1.0, sin(depth * 40.0 - time * 1.7 + foamBreakup * 2.5));
  float surf = surfBand * (1.0 - smoothstep(0.03, 0.18, depth)) * smoothstep(0.35, 0.75, foamBreakup);
  float foam = clamp(edgeFoam * 0.8 + surf * 0.45, 0.0, 1.0);
  colour = mix(colour, foamColour * (0.75 + 0.25 * sunFacing), foam);

  // Near the beach the sea floor shows through.
  float opacity = smoothstep(0.0, 0.06, depth) * mix(0.5, 0.95, smoothstep(0.05, 0.9, depth));
  opacity = max(opacity, foam);
  opacity = max(opacity, smoothstep(1.2, 2.5, depth));
  gl_FragColor = vec4(colour, opacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;
