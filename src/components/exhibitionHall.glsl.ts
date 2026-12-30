/*
 * The exhibition hall: one analytic fragment shader, no textures, no geometry.
 *
 * Units are metres. The camera stands at eye height looking down +z towards a freestanding
 * doorway. Light on the floor and columns is the exact irradiance of the rectangular opening
 * (Lambert's polygon form factor), so the spill falls off as it would in a real room.
 */

export const vertexShader = /* glsl */ `#version 300 es
void main() {
  // A single triangle that covers the viewport.
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`

export const fragmentShader = /* glsl */ `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform vec2 uDoor;     // x: threshold height from the bottom, y: opening height (device px)
uniform vec2 uPointer;  // -1..1, smoothed
uniform float uTime;    // seconds

out vec4 outColor;

const float EYE = 1.5;
const float DOOR_Z = 8.0;
const float DOOR_DEPTH = 0.55;
const vec2 OPENING = vec2(0.72, 3.0);   // half width, height
const vec2 SLAB = vec2(1.3, 3.55);      // half width, height
const float CEILING = 7.5;
const float FAR_Z = 26.0;
const float PI = 3.14159265;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

float fbm(vec2 p) {
  return 0.55 * noise(p) + 0.3 * noise(p * 2.13 + 7.1) + 0.15 * noise(p * 4.37 + 3.7);
}

float sdBox(vec2 p, vec2 half_) {
  vec2 d = abs(p) - half_;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

float edge(vec3 a, vec3 b, vec3 n) {
  return acos(clamp(dot(a, b), -0.9999, 0.9999)) * dot(normalize(cross(a, b)), n);
}

// Fraction of the hemisphere above (p, n) that is lit by the opening.
float doorLight(vec3 p, vec3 n) {
  if (p.z > DOOR_Z - 0.01) return 0.0;
  vec3 a = normalize(vec3(-OPENING.x, 0.0, DOOR_Z) - p);
  vec3 b = normalize(vec3( OPENING.x, 0.0, DOOR_Z) - p);
  vec3 c = normalize(vec3( OPENING.x, OPENING.y, DOOR_Z) - p);
  vec3 d = normalize(vec3(-OPENING.x, OPENING.y, DOOR_Z) - p);
  float sum = edge(a, b, n) + edge(b, c, n) + edge(c, d, n) + edge(d, a, n);
  if (dot(n, vec3(0.0, OPENING.y * 0.5, DOOR_Z) - p) <= 0.0) return 0.0;
  return abs(sum) / (2.0 * PI);
}

// The light of what lies through the doorway, as the floor mirrors it: too blurred for more than a horizon.
float beyond(vec2 q) {
  float haze = fbm(vec2(q.x * 1.3 + uTime * 0.025, q.y * 2.2 - uTime * 0.008));
  float sky = mix(1.25, 0.62, smoothstep(1.0, 3.0, q.y));
  float ground = mix(0.34, 0.8, smoothstep(0.0, 1.15, q.y));
  float l = mix(ground, sky, smoothstep(1.02, 1.3, q.y));
  return l + (haze - 0.5) * 0.3;
}

// Adrift, through the doorway: haze over a slow sea, and a small wooden yacht on the horizon.
float sea(vec2 way, float pixel) {
  float haze = fbm(vec2(way.x * 11.0 + uTime * 0.02, way.y * 26.0 - uTime * 0.008));
  float l = mix(1.3, 0.6, smoothstep(0.0, 0.18, way.y)) + (haze - 0.5) * 0.3;

  // Waves shrink towards the horizon and melt into its light before they become finer than a pixel.
  float far = 2.4 / max(-way.y, 0.0004);
  vec2 at = vec2(way.x * far, far);
  float swell = fbm(vec2(at.x * 0.22 + uTime * 0.05, at.y * 0.3 + uTime * 0.22));
  float ripple = fbm(vec2(at.x * 0.9 - uTime * 0.1, at.y * 1.5 + uTime * 0.6));
  float seen = exp(-far / 90.0);
  float glint = smoothstep(0.52, 0.78, mix(ripple, swell, 0.45)) * exp(-way.x * way.x * 500.0);
  float water = mix(0.95, 0.2 + 0.32 * swell + 0.9 * glint, seen);
  water = mix(water, 0.16, 0.25 * smoothstep(0.02, 0.17, -way.y));
  l = mix(l, water, clamp(0.5 - way.y / pixel, 0.0, 1.0));

  // The yacht, one unit being half her length.
  const float SIZE = 0.027;
  float heave = 0.035 * sin(uTime * 0.55), roll = 0.022 * sin(uTime * 0.43 + 1.0);
  vec2 p = (way - vec2(0.024 + 0.008 * sin(uTime * 0.013), -0.0035)) / SIZE - vec2(0.0, heave);
  p.y -= roll * p.x;
  float soft = pixel / SIZE;
  float sheer = 0.2 + 0.07 * p.x + 0.07 * p.x * p.x;
  float hull = max(max(p.y - sheer, -p.y - 0.04), max(-p.x - 0.92 + 0.12 * p.y, p.x - 0.8 - 0.62 * p.y));
  // A low cabin aft, the long wheelhouse with its raked front and three windows, and the tall mast between them.
  float cabin = sdBox(p - vec2(-0.36, 0.22), vec2(0.27, 0.07)) - 0.02;
  float lean = p.y - 0.2;
  float house = max(max(-p.x - 0.04, p.x - 0.52 + 0.35 * lean), abs(p.y - 0.3) - 0.17);
  float roof = sdBox(p - vec2(0.21, 0.485), vec2(0.29, 0.0)) - 0.02;
  float mast = sdBox(p - vec2(-0.1, 0.74), vec2(0.0, 0.6)) - 0.013;
  float yard = sdBox(p - vec2(-0.1, 1.0), vec2(0.06, 0.0)) - 0.007;
  float panes = max(abs(fract((p.x + 0.02) / 0.155) - 0.5) - 0.31, max(abs(p.y - 0.385) - 0.048, abs(p.x - 0.2125) - 0.23));
  float boat = max(min(min(min(hull, house), min(cabin, roof)), min(mast, yard)), -panes);
  l = mix(l, 0.05, clamp(0.5 - boat / soft, 0.0, 1.0));
  // Her dark image lies broken on the water below.
  float image = (1.0 - smoothstep(0.5, 0.95, abs(p.x))) * smoothstep(-0.75, -0.04, p.y) * step(p.y, -0.04);
  return l * (1.0 - 0.6 * image * (0.55 + 0.45 * ripple));
}

// Two colonnades, intersected as boxes. Returns (distance, light) of the nearest hit
// closer than maxT, or (maxT, 0).
vec2 columns(vec3 ro, vec3 rd, float columnX, float maxT) {
  float t = maxT;
  float l = 0.0;
  vec3 inv = 1.0 / rd;
  for (int i = 0; i < 4; i++) {
    float z = 6.2 + float(i) * 4.6;
    for (int s = -1; s <= 1; s += 2) {
      vec3 centre = vec3(float(s) * columnX, CEILING * 0.5, z);
      vec3 halfSize = vec3(0.42, CEILING * 0.5, 0.42);
      vec3 t0 = (centre - halfSize - ro) * inv;
      vec3 t1 = (centre + halfSize - ro) * inv;
      vec3 near3 = min(t0, t1);
      vec3 far3 = max(t0, t1);
      float tn = max(max(near3.x, near3.y), near3.z);
      float tf = min(min(far3.x, far3.y), far3.z);
      if (tn > 0.0 && tn < tf && tn < t) {
        t = tn;
        vec3 p = ro + rd * t;
        bool sideFace = near3.x > near3.z;
        vec3 n = sideFace ? vec3(-sign(rd.x), 0.0, 0.0) : vec3(0.0, 0.0, -1.0);
        float grain = 0.75 + 0.5 * fbm(vec2(p.y * 2.0, (p.x + p.z) * 5.0));
        float skylight = 0.0006 + 0.0012 * smoothstep(0.0, CEILING, p.y);
        l = (skylight * (sideFace ? 1.5 : 0.6) + doorLight(p, n) * 0.32) * grain;
        // Contact shadow where the column meets the floor.
        l *= 0.45 + 0.55 * smoothstep(0.0, 0.6, p.y);
      }
    }
  }
  return vec2(t, l);
}

// Everything behind the doorway slab: columns, walls, ceiling.
float hall(vec3 ro, vec3 rd, float columnX) {
  float t = (FAR_Z - ro.z) / rd.z;
  vec3 p = ro + rd * t;

  // Far wall: board-marked fins, barely there, with air glowing behind the doorway.
  float fins = smoothstep(0.35, 0.5, abs(fract(p.x * 0.55) - 0.5));
  float halo = exp(-dot(vec2(rd.x * 1.5, rd.y - 0.06), vec2(rd.x * 1.5, rd.y - 0.06)) * 14.0);
  float l = (0.0006 + 0.009 * halo) * (1.0 - 0.55 * fins);

  float ceilingT = rd.y > 0.0 ? (CEILING - ro.y) / rd.y : 1e4;
  if (ceilingT < t) { t = ceilingT; l = 0.0004; }

  vec2 column = columns(ro, rd, columnX, t);
  if (column.x < t) { t = column.x; l = column.y; }

  return l;
}

// The doorway and whatever is visible around it, without the floor.
float scene(vec3 ro, vec3 rd, float columnX, float pixel) {
  float tDoor = (DOOR_Z - ro.z) / rd.z;
  vec3 q = ro + rd * tDoor;

  float slabD = sdBox(q.xy - vec2(0.0, SLAB.y * 0.5), vec2(SLAB.x, SLAB.y * 0.5));
  float openD = sdBox(q.xy - vec2(0.0, OPENING.y * 0.5 - 0.5), vec2(OPENING.x, OPENING.y * 0.5 + 0.5));
  float slabCover = clamp(0.5 - slabD / pixel, 0.0, 1.0);
  float openCover = clamp(0.5 - openD / pixel, 0.0, 1.0);

  float l = 0.0;
  if (slabCover < 1.0) l = hall(ro, rd, columnX);

  if (slabCover > 0.0) {
    // Front face: unlit concrete, catching light only along the lip of the opening.
    float concrete = 0.7 + 0.6 * fbm(q.xy * vec2(2.5, 9.0));
    float face = (0.0010 + 0.0011 * q.y / SLAB.y) * concrete;
    face += 0.16 * exp(-max(openD, 0.0) * 34.0) + 0.012 * exp(-max(openD, 0.0) * 5.0);
    face += 0.012 * exp(min(q.y - SLAB.y, 0.0) * 60.0);
    face += 0.004 * exp(-abs(slabD) * 70.0);

    if (openCover > 0.0) {
      float back = DOOR_Z + DOOR_DEPTH;
      vec3 b = ro + rd * ((back - ro.z) / rd.z);
      float inside = sea(rd.xy, pixel / DOOR_Z);
      // The reveal: inner faces of the slab, lit from the far side.
      float side = (OPENING.x - abs(b.x)) / pixel;
      float head = (OPENING.y - b.y) / pixel;
      float wall = min(side, head);
      if (wall < 0.5) {
        float tw = side < head
          ? (sign(rd.x) * OPENING.x - ro.x) / rd.x
          : (OPENING.y - ro.y) / rd.y;
        float depth = clamp((ro.z + rd.z * tw - DOOR_Z) / DOOR_DEPTH, 0.0, 1.0);
        float jamb = (side < head ? 0.5 : 0.2) * (0.25 + 0.75 * depth * depth);
        inside = mix(jamb, inside, clamp(wall + 0.5, 0.0, 1.0));
      }
      face = mix(face, inside, openCover);
    }
    l = mix(l, face, slabCover);
  }
  return l;
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  float doorPx = uDoor.y;
  float focal = doorPx * DOOR_Z / OPENING.y;
  float horizon = uDoor.x + doorPx * EYE / OPENING.y;

  // Cursor parallax: move the camera, and mostly counter the shift at the doorway's depth.
  vec3 ro = vec3(uPointer.x * 0.22, EYE + uPointer.y * 0.09, 0.0);
  vec2 principal = vec2(uResolution.x * 0.5, horizon) + 0.7 * focal / DOOR_Z * (ro.xy - vec2(0.0, EYE));
  vec3 rd = vec3((frag - principal) / focal, 1.0);

  float aspect = uResolution.x / uResolution.y;
  float columnX = clamp(aspect * 2.5, 2.3, 4.3);
  float breath = 1.0 + 0.07 * sin(uTime * 0.7);

  float l;
  float tFloor = rd.y < 0.0 ? -ro.y / rd.y : 1e4;

  float nearLimit = min(tFloor, DOOR_Z - ro.z);
  vec2 front = columns(ro, rd, columnX, nearLimit);

  if (front.x < nearLimit) {
    l = front.y * breath;
  } else if (tFloor < DOOR_Z) {
    // Polished concrete.
    vec3 p = ro + rd * tFloor;
    float concrete = 0.72 + 0.56 * fbm(p.xz * vec2(1.7, 1.1));
    float footprint = tFloor / focal;
    vec2 seam = abs(fract(p.xz / 2.4) - 0.5) * 2.4;
    float joint = 1.0 - 0.5 * max(
      1.0 - smoothstep(0.0, max(footprint * 1.5, 0.012), 1.2 - seam.x),
      1.0 - smoothstep(0.0, max(footprint * tFloor, 0.012), 1.2 - seam.y));

    float diffuse = (0.0004 + doorLight(p, vec3(0.0, 1.0, 0.0)) * 0.62) * concrete * joint;

    // Soft mirror of the doorway: blur widens with the distance the reflected ray travels.
    vec3 rr = vec3(rd.x, -rd.y, rd.z);
    float travel = (DOOR_Z - p.z) / rr.z;
    vec3 q = p + rr * travel;
    float blur = 0.015 + travel * 0.045;
    q.x += (noise(p.xz * vec2(5.0, 1.3)) - 0.5) * blur * 1.6;
    float mirrored = smoothstep(-blur, blur, OPENING.x - abs(q.x))
                   * smoothstep(-blur * 4.0, blur * 4.0, OPENING.y - q.y);
    float cosine = abs(rd.y) / length(rd);
    float fresnel = 0.04 + 0.96 * pow(1.0 - cosine, 5.0);
    float reflection = mirrored * fresnel * beyond(q.xy) * exp(-travel * 0.3) * (0.8 + 0.4 * concrete);

    l = (diffuse + reflection) * breath;
  } else {
    l = scene(ro, rd, columnX, DOOR_Z / focal);
    l *= breath;
  }

  // Air: light scattering around the opening, drifting slowly.
  vec2 doorCentre = vec2(principal.x - focal * ro.x / DOOR_Z, uDoor.x + doorPx * 0.5);
  vec2 doorHalf = vec2(OPENING.x * focal / DOOR_Z, doorPx * 0.5);
  float away = max(sdBox(frag - doorCentre, doorHalf), 0.0) / doorPx;
  float drift = fbm(frag / doorPx * 1.7 + vec2(uTime * 0.018, -uTime * 0.011));
  float glow = 0.026 * exp(-away * 9.0) + 0.006 * exp(-away * 2.4);
  l += glow * (0.45 + 1.1 * drift) * breath * smoothstep(0.0, 0.02, away);

  vec2 v = (frag / uResolution - vec2(0.5, 0.56)) * vec2(1.05, 1.0);
  l *= 1.0 - 0.6 * smoothstep(0.3, 0.85, length(v));

  l = 1.0 - exp(-l * 1.5);
  l = pow(l, 1.0 / 2.2);
  l += (hash(frag) - 0.5) / 255.0; // dither away banding in the dark gradients

  outColor = vec4(vec3(l) * vec3(0.99, 0.995, 1.0), 1.0);
}
`
