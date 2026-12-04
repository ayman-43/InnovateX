(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,92485,e=>{"use strict";var t=e.i(89970),o=e.i(75324);let a=`#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`,i=`#version 300 es
precision highp float;
uniform float uCanvasH;
uniform float uStageH;
uniform float uStageW;
uniform vec3 uSky;
uniform float uDpr;
uniform float uUnit;
uniform vec4 uRect;
uniform vec2 uFade;
uniform float uSide;
uniform vec3 uBg;
uniform sampler2D uPhoto;
uniform sampler2D uMatte;
uniform sampler2D uNoise;
uniform vec4 uSpot;
// The spot's vertical scale: a floor ellipse while it lies on the stage floor, 0.94 once it is on him.
uniform float uSpotY;
uniform float uSoft;
uniform float uSpill;
uniform vec2 uShaft;
uniform float uExpo;
uniform float uSweep;
uniform float uRim;
uniform float uLip;
uniform float uDrift;
uniform vec4 uShade;
uniform vec3 uSpotC;
uniform float uHalo;
uniform vec3 uGel;
uniform vec3 uRimC;
uniform vec3 uLipC;
uniform vec3 uHazeC;
uniform vec3 uPoolC;
uniform vec3 uSink;
uniform float uHouse;
uniform vec4 uBeamA[8];
uniform vec4 uBeamB[8];
// 1 lets the singer's stage photo keep a trace of its colour in the dark; the comedian's cut-out has none, so he never
// shows as a ghost before his light.
uniform float uTrace;
// The comedian's cut-out: grade and light wrap on, his contact shadow (centre, half width, strength), and his face
// (centre, radius), which the teal rim must never reach.
uniform float uComic;
uniform vec4 uShadow;
uniform vec3 uFace;
// The comedian's room is up (the wall and its grazes): from then on he hides it even where his key has not reached.
uniform float uRoom;
// How much of the follow spot's shaft shows: all of it for the singer; the comedian's pool on the floor has none.
uniform float uShaftK;
// How far the comedian's spot has climbed from the floor onto him (1 for the singer): low down it lights the fog more
// than his legs.
uniform float uClimb;
// The comedian's room. Brick: level, the top band's depth (stage fraction), where the right band starts (stage
// fraction), sideways drift in px; its box on stage. Stool: box and level. Bulbs: x, y, core radius, level; colour
// and halo radius.
uniform sampler2D uBrickTex;
uniform vec4 uBrick;
uniform vec4 uBrickBox;
uniform sampler2D uStoolTex;
uniform vec4 uStoolBox;
uniform float uStool;
uniform vec4 uBulbA[7];
uniform vec4 uBulbB[7];
// The singer's room: LED bokeh (grid origin and cell; level, columns, rows) and the truss bitmap (box, level) with its
// par cans (x, y, radius, level; colour).
uniform vec4 uBokehGrid;
uniform vec3 uBokeh;
uniform float uTime;
uniform sampler2D uTrussTex;
uniform vec4 uTrussBox;
uniform float uTruss;
uniform vec4 uParA[5];
uniform vec3 uParC[5];
// The comedian's floor: where his reflection starts and how fast it falls off (stage px); and the room's warm light,
// which reaches him from the bulbs and the amber graze on his right.
uniform vec2 uGround;
uniform vec3 uWarmC;
// The comedian's key where it settles on him (centre, radius): he comes up in it whole while the spot climbs.
uniform vec3 uKey;
out vec4 outColor;

float hash(vec2 p) {
  p = fract(p * vec2(443.897, 441.423));
  p += dot(p, p.yx + 19.19);
  return fract((p.x + p.y) * p.x);
}

// A bitmap prop placed in a box on stage, or zero outside.
vec4 prop(sampler2D tex, vec4 box, vec2 q) {
  vec2 u = (q - box.xy) / box.zw;
  if (u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0) return vec4(0.0);
  return texture(tex, u);
}

void main() {
  vec2 q = vec2(gl_FragCoord.x, uCanvasH * uDpr - gl_FragCoord.y) / uDpr;
  float ty = q.y / uStageH;
  vec2 uv = (q - uRect.xy) / uRect.zw;
  float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  vec3 photo = texture(uPhoto, uv).rgb;
  float m = texture(uMatte, uv).r * inside;
  float mask = inside * (1.0 - smoothstep(uFade.x, uFade.y, ty));
  mask *= smoothstep(0.0, uSide, uv.x) * (1.0 - smoothstep(1.0 - uSide, 1.0, uv.x));
  // The photo's top edge melts into the night, so no line runs across under the hero; on phones the lamps along it are
  // soft blurs, so they melt away whole.
  float narrow = step(uStageW, 639.0);
  mask *= smoothstep(uRect.y + 40.0 * narrow, uRect.y + mix(96.0, 170.0, narrow), q.y);

  // The studio cut-out sits darker than a stage photo, with its shadows lifted toward the night.
  float lum0 = dot(photo, vec3(0.299, 0.587, 0.114));
  photo = mix(photo, photo * 0.72 + vec3(0.02, 0.03, 0.08) * (1.0 - smoothstep(0.0, 0.35, lum0)) * m, uComic);

  vec2 hp = q / uUnit;
  float n1 = texture(uNoise, hp * vec2(1.0, 1.5) / 560.0 + vec2(uDrift * 0.05, uDrift * 0.012)).r;
  float n2 = texture(uNoise, hp * vec2(1.0, 1.8) / 210.0 + vec2(-uDrift * 0.08, uDrift * 0.03)).r;
  float haze = smoothstep(0.12, 1.0, n1 * 0.6 + n2 * 0.4) * mix(0.35, 1.0, smoothstep(0.02, 0.5, ty));

  float d = length((q - uSpot.xy) * vec2(1.0, uSpotY));
  float spot = (1.0 - smoothstep(uSpot.z * (1.0 - uSoft), uSpot.z, d)) * uSpot.w;
  float wash = uExpo * (1.0 - smoothstep(uSweep * 0.45, max(uSweep, 0.0001), d));
  // The comedian's climbing spot lights the fog; he comes up whole in the key's settled footprint as it climbs, so no
  // cropped piece of him shows on the way.
  float onHim = smoothstep(0.2, 0.7, uClimb);
  float key = (1.0 - smoothstep(uKey.z * (1.0 - uSoft), uKey.z, length((q - uKey.xy) * vec2(1.0, 0.94)))) * uSpot.w * onHim;
  float light = mix(spot, key, uComic);
  float E = 0.0018 * uTrace + (1.0 - 0.0018 * uTrace) * (1.0 - (1.0 - light * mix(uSpill, 1.0, m)) * (1.0 - wash));
  float lum = dot(photo, vec3(0.299, 0.587, 0.114));
  vec3 night = uBg * mix(1.0, mix(0.8, 1.3, lum), uTrace);
  vec3 lit = photo * pow(E, 0.4545) * (1.0 + (uGel - 1.0) * light);
  vec3 col = lit + night * (1.0 - smoothstep(0.0, 0.75, E));
  // On the graded cut-out the key's light is added back where it falls, most on his face, so the light reads as a key
  // that falls off down his body rather than a flat studio flash.
  vec2 fv = (q - uFace.xy) / uFace.z;
  float fd = length(fv);
  col += photo * uGel * light * m * (0.12 + 0.3 * exp(-fd * fd * 0.35)) * uComic;
  // The room's warm light from his right and above: his face and shoulders warm up on that side, as the wall does.
  float side = smoothstep(-1.4, 1.4, dot(fv, vec2(0.89, -0.45)));
  col += photo * uWarmC * light * m * side * 0.42 * uComic;

  vec2 sh = (q - uShade.xy * uUnit - vec2(uRect.x, 0.0)) / (uShade.zw * uUnit);
  float burn = exp(-dot(sh, sh));
  col = mix(col, uBg, 0.88 * burn * (1.0 - 0.6 * m));
  col = mix(uBg, col, mask);

  // He blocks the haze only where light shows him (or once his room is up behind him), so no silhouette of the cut-out
  // shows in the dark; and only as far down as his photo shows, so his legs sink into the fog instead of cutting it.
  float seen = max(uTrace, max(clamp(light * 3.0, 0.0, 1.0), uRoom));
  float solid = smoothstep(0.3, 0.85, m) * (1.0 - smoothstep(mix(uFade.y, uFade.x, uComic), mix(1.0, uFade.y, uComic), ty));
  float behind = 1.0 - 0.97 * solid * seen;

  // The singer's truss: a dim, soft bitmap cropped by the top edge, behind him and under the haze.
  if (uTruss > 0.001) {
    vec4 t = prop(uTrussTex, uTrussBox, q);
    col = mix(col, t.rgb * 0.75 + uHazeC * 0.02, t.a * uTruss * behind);
  }

  vec3 beam = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    vec4 A = uBeamA[i];
    vec4 B = uBeamB[i];
    if (B.w < 0.002) continue;
    vec2 dir = vec2(sin(A.z), -cos(A.z));
    vec2 v = q - A.xy;
    float along = dot(v, dir);
    if (along <= 0.0) continue;
    float perp = v.x * dir.y - v.y * dir.x;
    float x = abs(perp) / (uUnit * 4.0 + along * A.w);
    if (x > 5.0) continue;
    float streak = texture(uNoise, vec2(along / (300.0 * uUnit) - uDrift * 0.04, perp / (70.0 * uUnit)) + float(i) * 0.37).r;
    float core = exp(-x * x * 3.0);
    float glow = exp(-x * x * 0.22) * 0.32;
    float fall = exp(-along / (900.0 * uUnit));
    // A wall graze is a soft wash with no hot core.
    vec3 c = mix(B.rgb, vec3(1.0), core * 0.45 * (1.0 - uComic));
    beam += c * B.w * (core * (0.55 + 0.7 * streak) + glow * (0.3 + 1.1 * streak)) * fall;
  }
  // Where light falls on the back wall: the grazes and the spot's spill round him.
  float wash0 = exp(-pow(d / (uSpot.z * mix(1.5, 1.1, uComic)), 2.0)) * uSpot.w * mix(0.6, 0.35, uComic);
  float wallLight = clamp(dot(beam, vec3(0.333)) * 2.4 + wash0, 0.0, 1.0);
  // The same light in colour, for the comedian's wall: amber and teal scallops from the grazes, warm from his key.
  vec3 wallC = min(beam * 2.4 + uSpotC * wash0, vec3(1.0));
  beam = 1.0 - exp(-beam * (0.5 + 1.1 * haze) * (1.0 + 0.45 * uExpo) * (1.0 - 0.45 * uComic));
  beam *= behind * (1.0 - smoothstep(uFade.x, uFade.y + 0.04, ty));

  float halo = exp(-pow(d / (uSpot.z * 1.3), 2.0)) * uSpot.w * (0.2 + 0.8 * haze) * 0.42 + spot * (0.25 + 0.75 * haze) * 0.2;
  vec2 sv = uSpot.xy - uShaft;
  float sl = length(sv);
  vec2 sn = sv / sl;
  vec2 pv = q - uShaft;
  float st = dot(pv, sn) / sl;
  float sw = mix(0.1, 0.6, clamp(st, 0.0, 1.0)) * uSpot.z;
  float pd = abs(pv.x * sn.y - pv.y * sn.x);
  float shaft = exp(-pd * pd / (sw * sw) * 1.8) * smoothstep(0.1, 0.5, st) * (1.0 - smoothstep(0.92, 1.0, st));
  shaft *= uSpot.w * (0.2 + 0.8 * haze) * 0.5 * (1.0 - 0.75 * uExpo) * uShaftK;

  float rim = 0.0;
  float ring = 0.0;
  float warm = 0.0;
  if (m > 0.02) {
    if (uRim > 0.0) {
      // The singer's rim comes from behind and above; the comedian's teal comes from the graze on his left and stays on
      // his shoulder, never his face.
      vec2 rd = mix(vec2(-0.4, -1.0), vec2(-1.0, -0.35), uComic);
      vec2 ro = vec2(6.0 * uUnit) / uRect.zw;
      float mu = min(texture(uMatte, uv + rd * ro).r, texture(uMatte, uv + mix(vec2(0.6, -0.9), vec2(-0.8, -0.65), uComic) * ro).r);
      float keep = mix(1.0 - smoothstep(0.25, 0.55, uv.y), smoothstep(1.0, 1.5, fd) * (1.0 - smoothstep(0.62, 0.8, ty)), uComic);
      rim = clamp(m - mu, 0.0, 1.0) * uRim * mask * smoothstep(0.2, 0.9, E) * keep;
      // His edges that face the room's warm side (right and up) catch its amber.
      warm = clamp(m - texture(uMatte, uv + vec2(0.89, -0.45) * ro).r, 0.0, 1.0) * uRim * mask * smoothstep(0.2, 0.9, E) * uComic;
    }
    if (uComic > 0.0) {
      // Light wrap: the inner edge ring of his matte takes a little of the light behind him.
      vec2 wo = vec2(4.0 * uUnit) / uRect.zw;
      float mb = 0.25 * (texture(uMatte, uv + vec2(wo.x, 0.0)).r + texture(uMatte, uv - vec2(wo.x, 0.0)).r +
        texture(uMatte, uv + vec2(0.0, wo.y)).r + texture(uMatte, uv - vec2(0.0, wo.y)).r);
      ring = clamp(m - mb, 0.0, 1.0) * mask * uComic;
    }
  }

  vec3 dark = uSink * smoothstep(0.2, 0.75, ty) * (1.0 - 0.45 * uComic);
  vec3 hazeC = mix(dark, uHazeC * 0.24, uExpo) * haze * behind * mix(1.0, 0.45, mask);
  float lv = (ty - uFade.x - 0.06) / 0.07;
  float lip = exp(-lv * lv) * uLip * 0.1;
  vec3 add = beam + (halo + shaft) * uHalo * uSpotC * behind + rim * uRimC * mix(0.55, 0.4, uComic) + warm * uWarmC * 0.6 + hazeC + lip * uLipC;
  add += (beam + uHazeC * uExpo * 0.6) * ring * 0.35;

  // The comedian's brick: soft and umber, only where light falls, and only in the prop zones (the top band and the
  // right side), so the name's corner stays plain dark stage.
  if (uBrick.x > 0.001) {
    vec3 b = texture(uBrickTex, (q - uBrickBox.xy - vec2(uBrick.w, 0.0)) / uBrickBox.zw).rgb;
    float zone = max(1.0 - smoothstep(uBrick.y * 0.75, uBrick.y * 1.2, ty), smoothstep(uBrick.z - 0.08, uBrick.z + 0.1, q.x / uStageW));
    float wall = uBrick.x * zone * (1.0 - smoothstep(0.5, 0.86, ty));
    add += b * (0.25 * vec3(1.0, 0.86, 0.72) + 0.75 * wallC * 1.25) * wall * 0.42 * behind * (0.8 + 0.2 * haze);
  }
  if (uStool > 0.001) {
    // A near-black stool in the fog: it hides the wall behind it and keeps only its amber edge, lit from the graze.
    vec4 s = prop(uStoolTex, uStoolBox, q);
    col = mix(col, s.rgb * (0.6 + 1.2 * wallLight), s.a * uStool);
    add *= 1.0 - s.a * uStool * 0.8;
  }

  // The singer's LED-wall bokeh: soft discs on a jittered grid, each fading on its own slow phase and never sliding.
  if (uBokeh.x > 0.001) {
    vec2 g = (q - uBokehGrid.xy) / uBokehGrid.zw;
    vec2 gi = floor(g);
    vec3 acc = vec3(0.0);
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 c = gi + vec2(float(i), float(j));
        if (c.x < 0.0 || c.y < 0.0 || c.x >= uBokeh.y || c.y >= uBokeh.z) continue;
        float h0 = hash(c + 0.17);
        float h1 = hash(c + 3.1);
        float h2 = hash(c + 7.7);
        float h3 = hash(c + 11.3);
        if (h3 < 0.3) continue;
        vec2 ctr = uBokehGrid.xy + (c + 0.15 + 0.7 * vec2(h0, h1)) * uBokehGrid.zw;
        float r = mix(7.0, 15.0, h2) * uUnit;
        float dd = length(q - ctr);
        if (dd > r) continue;
        float disc = (1.0 - smoothstep(r * 0.62, r, dd)) * (0.82 + 0.18 * smoothstep(r * 0.3, r * 0.75, dd));
        float a = mix(0.04, 0.12, h0) * (0.5 - 0.5 * cos(6.2832 * (uTime / mix(3.0, 6.0, h1) + h2)));
        a *= 1.0 - 0.6 * abs(ctr.x / uStageW - 0.5) * 2.0;
        vec3 bc = h3 > 0.86 ? vec3(0.416, 0.835, 0.906) : (h3 > 0.58 ? vec3(1.0, 0.31, 0.64) : vec3(0.478, 0.302, 1.0));
        acc += bc * disc * a;
      }
    }
    add += acc * uBokeh.x * behind;
  }
  for (int i = 0; i < 5; i++) {
    vec4 p = uParA[i];
    if (p.w < 0.001) continue;
    float pdd = length(q - p.xy) / p.z;
    add += uParC[i] * (exp(-pdd * pdd * 3.0) * 0.45 + exp(-pdd * pdd * 0.4) * 0.1) * p.w * behind;
  }

  float ext = uCanvasH / uStageH;
  float pool = smoothstep(0.58, ext, ty);
  // The comedian's spot where it lies on the floor: a warm pool in the fog that thins as the spot climbs onto him, and
  // stays as the floor his key lights round his feet.
  add += mix(uSpotC, uLipC, 0.7) * spot * smoothstep(0.6, 0.84, ty) * (0.2 + 0.8 * haze) * 0.4 * uComic * (1.0 - 0.6 * solid * seen) * (1.0 - 0.45 * uClimb);
  add += uPoolC * uExpo * pool * (0.2 + 0.42 * haze) * (1.0 - 0.45 * burn);
  col = 1.0 - (1.0 - col) * (1.0 - clamp(add, 0.0, 1.0));

  // His key's spill on the floor round his feet, so his contact shadow has lit fog to fall on.
  vec2 fs = (q - vec2(uShadow.x, uGround.x)) / (uShadow.z * vec2(1.7, 0.36));
  float floorLit = exp(-dot(fs, fs)) * uShadow.w * uSpot.w * onHim * (0.55 + 0.45 * haze);
  col = 1.0 - (1.0 - col) * (1.0 - clamp(uSpotC * floorLit * 0.2 * (1.0 - 0.7 * solid), 0.0, 1.0));
  // A faint reflection of him on the floor in his own light: mirrored under the floor line, foreshortened, blurred
  // sideways and broken up by the fog.
  float below = q.y - uGround.x;
  if (uShadow.w > 0.0 && below > 0.0) {
    vec2 rq = vec2(q.x, uGround.x - below * 1.6);
    vec2 ruv = (rq - uRect.xy) / uRect.zw;
    vec2 rb = vec2(8.0 * uUnit / uRect.z, 0.0);
    vec3 rc = vec3(0.0);
    for (int k = -1; k <= 1; k++) {
      vec2 u2 = ruv + rb * float(k);
      rc += texture(uPhoto, u2).rgb * texture(uMatte, u2).r;
    }
    float rfade = 1.0 - smoothstep(uFade.y - 0.1, uFade.y, rq.y / uStageH);
    vec3 refl = rc / 3.0 * uGel * rfade * exp(-below / uGround.y) * (0.45 + 0.55 * haze) * 0.4 * uShadow.w * uSpot.w * onHim;
    col = 1.0 - (1.0 - col) * (1.0 - clamp(refl, 0.0, 1.0));
  }
  // Contact shadows in the fog: under him, set away from the key, and under the stool's feet.
  vec2 cs = (q - uShadow.xy) / (uShadow.z * vec2(1.0, 0.2));
  float contact = 0.66 * uShadow.w * onHim * exp(-dot(cs, cs) * 1.4) * (1.0 - 0.5 * solid);
  vec2 ss = (q - uStoolBox.xy - uStoolBox.zw * vec2(0.5, 0.97)) / (uStoolBox.z * vec2(0.7, 0.12));
  contact = max(contact, 0.55 * uStool * exp(-dot(ss, ss) * 1.4));
  col = mix(col, vec3(0.012, 0.016, 0.05), contact);

  col = mix(uSky, col, smoothstep(0.0, 0.2, ty));
  col = mix(col, uBg, smoothstep(0.93, ext, ty));
  col = mix(mix(uSky, uBg, smoothstep(0.0, 0.2, ty)), col, uHouse);

  // The bulb string, drawn over the blackout so a filament can fade after the house goes dark: a soft core and a halo
  // per bulb, the wire between them faintly lit by its neighbours. He hides them only while he is lit.
  if (uBulbA[0].w + uBulbA[3].w + uBulbA[6].w > 0.0005) {
    vec3 bl = vec3(0.0);
    vec3 glass = vec3(0.0);
    float glassA = 0.0;
    float wire = 1e4;
    float wireL = 0.0;
    for (int i = 0; i < 7; i++) {
      vec4 A = uBulbA[i];
      vec4 B = uBulbB[i];
      float dd = length(q - A.xy);
      float core = exp(-dd * dd / (A.z * A.z * 0.55));
      float hl = exp(-dd * dd / (B.w * B.w));
      // The glass is opaque, at about half his face's brightness; only the halo is added light.
      float ga = clamp(core * 1.4, 0.0, 1.0) * min(A.w, 1.0);
      if (ga > glassA) {
        glassA = ga;
        glass = mix(B.rgb, vec3(1.0, 0.72, 0.36), core * core * 0.4 * min(A.w, 1.0)) * mix(0.3, 0.55, min(A.w, 1.0));
      }
      bl += B.rgb * 0.2 * A.w * hl * (0.7 + 0.3 * haze);
      // Phones light fewer bulbs; an unused slot has no size, and no wire runs to it.
      if (i < 7 - 1 && uBulbA[i + 1].z > 0.0) {
        vec2 a = A.xy + vec2(0.0, A.z * 1.4);
        vec2 e = uBulbA[i + 1].xy + vec2(0.0, uBulbA[i + 1].z * 1.4);
        vec2 ab = e - a;
        float h = clamp(dot(q - a, ab) / dot(ab, ab), 0.0, 1.0);
        // The wire sags a little between sockets.
        float sag = 4.0 * h * (1.0 - h);
        vec2 pt = a + ab * h + vec2(0.0, 7.0 * uUnit * sag);
        float wd = length(q - pt);
        if (wd < wire) {
          wire = wd;
          wireL = mix(A.w, uBulbA[i + 1].w, h) * (1.0 - 0.6 * sag);
        }
      }
    }
    vec3 wc = vec3(1.0, 0.6, 0.3) * 0.05 * wireL * (1.0 - smoothstep(0.4 * uUnit, 1.3 * uUnit, wire));
    float hide = 1.0 - 0.97 * solid * seen * uHouse;
    col = 1.0 - (1.0 - col) * (1.0 - clamp((bl + wc) * hide, 0.0, 1.0));
    col = mix(col, glass, glassA * hide);
  }
  col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  outColor = vec4(col, 1.0);
}`;t.e.registerPlugin(o.f);let r={narrow:{design:{w:390,h:700},crop:{x:865,y:0,w:1145,h:2055},photo:[780],fade:[.56,.86],side:1e-4,spot:{from:[40,330],via:[120,222]},shaft:[-40,-140],shade:[195,660,250,105],beams:[{x:250,y:430,a:-9,c:0xe2d4ff,g:0,i:1,w:.085,act:0},{x:212,y:440,a:15,c:0xf0c8dc,g:0,i:.9,w:.08,act:0},{x:26,y:610,a:12,c:0xa070ff,g:1,i:.95,w:.07,act:0},{x:372,y:600,a:-13,c:0xe06ad0,g:1,i:.95,w:.07,act:0},{x:26,y:610,a:33,c:0xe06ad0,g:2,i:.75,w:.06,act:0},{x:372,y:600,a:-35,c:0xa070ff,g:2,i:.75,w:.06,act:0},{x:360,y:700,a:-6,c:0xe8a55a,g:0,i:.35,w:.2,act:1},{x:40,y:700,a:8,c:7001575,g:1,i:.25,w:.18,act:1}],standup:{face:[255.1,280.1],spot:[220,360,265],shaft:[300,-160],fade:[.58,.88],shade:[195,665,250,100],ground:{y:532,x0:72,x1:248}},props:{zone:[.4,.65],pool:[14,110],bulbs:[[250,60,6,18],[305,78,7,22],[365,64,6,20]],accent:1,stool:null,truss:[0,-12,390,82],pars:[[67,51.5,17,2],[130,53,17,0],[316.5,51.5,17,3]],bokeh:[0,0,98,96,4,4]}},wide:{design:{w:1440,h:760},crop:{x:28,y:300,w:2466,h:1301},photo:[1440,2048,2466],fade:[.6,.92],side:.07,spot:{from:[190,440],via:[560,212]},shaft:[260,-220],shade:[300,720,620,250],beams:[{x:905,y:600,a:-26,c:0xe2d4ff,g:0,i:1,w:.15,act:0},{x:880,y:620,a:27,c:0xf0c8dc,g:0,i:.9,w:.14,act:0},{x:330,y:780,a:12,c:0xa070ff,g:1,i:.95,w:.12,act:0},{x:1340,y:780,a:-12,c:0xe06ad0,g:1,i:.95,w:.12,act:0},{x:330,y:780,a:-21,c:0xe06ad0,g:2,i:.75,w:.1,act:0},{x:1340,y:780,a:23,c:0xa070ff,g:2,i:.75,w:.1,act:0},{x:1300,y:760,a:-8,c:0xe8a55a,g:0,i:.35,w:.22,act:1},{x:700,y:760,a:10,c:7001575,g:1,i:.25,w:.2,act:1}],standup:{face:[980.1,289.8],spot:[935,430,370],shaft:[1180,-240],fade:[.6,.92],shade:[280,735,520,190],ground:{y:602.2,x0:760.9,x1:970.1}},props:{zone:[.3,.45],pool:[18,180],bulbs:[[760,96,7,24],[845,118,6,18],[905,128,8,26],[1010,134,9,30],[1090,126,7,22],[1180,108,6,20],[1300,80,8,28]],accent:3,stool:[1140,460,102,260],truss:[0,-8,1440,114],pars:[[193,87,14,4],[333,86,14,2],[746,87,14,0],[1030,86,14,1],[1289,87,14,3]],bokeh:[0,0,180,84,8,5]}}},s=2.95+.7,n=(e,t,o)=>Math.min(o,Math.max(t,e)),u=e=>[(e>>16)/255,(e>>8&255)/255,(255&e)/255],l=(e,t,o)=>[e[0]+(t[0]-e[0])*o,e[1]+(t[1]-e[1])*o,e[2]+(t[2]-e[2])*o],c=[{spot:[.8,.85,1],halo:1,gel:[1,1,1],rim:[.85,.6,1],lip:[.5,.32,.95],haze:[.45,.22,.9],pool:[.5,.25,.95],sink:[.036,.054,.15]},{spot:l([1,.86,.7],[1,.7,.42],.45),halo:.3,gel:l([1,.95,.88],[1,.8,.6],.45),rim:[.42,.84,.91],lip:[.91,.65,.35],haze:[.55,.36,.22],pool:[.42,.28,.2],sink:[.05,.06,.16]}],h={soft:.45,spill:.22,expo:.24,rim:.45,lip:.8},m=[1,.6,.3],f=[1,.8,.58],p=[1,.588,.165],d=[.824,.275,.102],g=()=>({act:0,house:1,spotOn:0,path:0,iris:1.25,soft:.6,spill:.55,expo:0,sweep:0,rim:0,lip:.7,drift:0,zoom:1.05,keyWarm:0,shadow:0,open:1,climb:1,room:1,brick:0,stool:0,bulbs:0,accent:0,cool:-1,truss:0,bokeh:0}),v=e=>{if(!e)return null;let t=document.createRange();return t.selectNodeContents(e),t.getBoundingClientRect()},w=(e,t)=>{let o=e.getBoundingClientRect(),a=v(e)??o,i=parseFloat(getComputedStyle(e).fontSize),r=t?o.right-a.right-.12*i:o.width+.2*i+2;return`inset(${-.3*i}px ${r}px ${-.4*i}px ${-.1*i}px)`};async function x(e){let t=document.createElement("picture"),o=document.createElement("source");o.type="image/avif",o.srcset=`${e}.avif`;let a=document.createElement("img");return t.append(o,a),a.src=`${e}.webp`,await a.decode(),a}let b=()=>new Promise(requestAnimationFrame);async function y(e){let t=(t,o)=>{let a=e.createShader(t);if(!a)throw Error("no shader");return e.shaderSource(a,o),e.compileShader(a),a},o=e.createProgram(),r=t(e.VERTEX_SHADER,a),s=t(e.FRAGMENT_SHADER,i);e.attachShader(o,r),e.attachShader(o,s),e.linkProgram(o);let n=e.getExtension("KHR_parallel_shader_compile");if(n)for(;!e.getProgramParameter(o,n.COMPLETION_STATUS_KHR);)await b();if(!e.getProgramParameter(o,e.LINK_STATUS))throw Error(`${e.getShaderInfoLog(s)??""} ${e.getProgramInfoLog(o)??"link"}`);return o}async function S(e,t,o,a){let i=e.createTexture();return e.activeTexture(e.TEXTURE0+t),e.bindTexture(e.TEXTURE_2D,i),o(),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,a),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,a),await b(),i}let k=(e,t,o,a)=>S(e,t,()=>{e.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,e.BROWSER_DEFAULT_WEBGL),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,o)},a);async function T(e,t,o,a){return[await k(e,t,o,e.CLAMP_TO_EDGE),await S(e,t+1,()=>{e.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,e.NONE),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,a)},e.CLAMP_TO_EDGE)]}async function E(e,a,i,b,E,B,C,A){let z=r[i],{design:R,props:P}=z,L=Math.min(window.devicePixelRatio,2),O=()=>({w:a.clientWidth,h:a.clientHeight}),M=O(),_=R.w*(M.h/R.h)*L,U=z.photo.find(e=>e>=_)??z.photo[z.photo.length-1],[H,D,q,G,F,I,N]=await Promise.all([x(`/art/starnight-${i}-${U}`),x(`/art/starnight-${i}-matte`),x(`/art/starnight-standup-${i}-${U}`),x(`/art/starnight-standup-${i}-matte`),x(`/art/starnight-brick-${i}`),x(`/art/starnight-truss-${i}`),P.stool?x("/art/starnight-stool"):null]),W=e.getContext("webgl2",{alpha:!1,antialias:!1,depth:!1,stencil:!1,powerPreference:"high-performance"});if(!W)throw Error("no webgl2");let j=await y(W);W.useProgram(j);let X=Object.fromEntries(["uCanvasH","uStageH","uStageW","uUnit","uRect","uSpot","uSpotY","uHalo","uSpotC","uGel","uRimC","uLipC","uHazeC","uPoolC","uSink","uHouse","uFade","uShade","uSoft","uSpill","uShaft","uExpo","uSweep","uRim","uLip","uDrift","uBeamA","uBeamB","uPhoto","uMatte","uTime","uTrace","uComic","uShadow","uFace","uRoom","uShaftK","uClimb","uBrick","uBrickBox","uStoolBox","uStool","uBulbA","uBulbB","uBokehGrid","uBokeh","uTrussBox","uTruss","uParA","uParC","uGround","uKey"].map(e=>[e,W.getUniformLocation(j,e)])),K=[...await T(W,0,H,D),await S(W,2,()=>{W.pixelStorei(W.UNPACK_ALIGNMENT,1),W.texImage2D(W.TEXTURE_2D,0,W.R8,128,128,0,W.RED,W.UNSIGNED_BYTE,function(){let e=new Uint8Array(16384),t=new Float32Array(16384),o=1,a=0,i=7,r=()=>(i=16807*i%0x7fffffff)/0x7fffffff;for(let e of[4,8,16,32]){let i=Array.from({length:e*e},r),s=(t,o)=>i[o%e*e+t%e];for(let a=0;a<128;a++){let i=a/128*e,r=Math.floor(i),n=i-r,u=n*n*(3-2*n);for(let i=0;i<128;i++){let n=i/128*e,l=Math.floor(n),c=n-l,h=c*c*(3-2*c),m=s(l,r)+(s(l+1,r)-s(l,r))*h,f=s(l,r+1)+(s(l+1,r+1)-s(l,r+1))*h;t[128*a+i]+=(m+(f-m)*u)*o}}a+=o,o*=.5}for(let o=0;o<t.length;o++)e[o]=Math.round(t[o]/a*255);return e}())},W.REPEAT),...await T(W,3,q,G),await k(W,5,F,W.MIRRORED_REPEAT),await k(W,6,I,W.CLAMP_TO_EDGE),await k(W,7,N??I,W.CLAMP_TO_EDGE)];W.uniform1i(W.getUniformLocation(j,"uNoise"),2),W.uniform1i(W.getUniformLocation(j,"uBrickTex"),5),W.uniform1i(W.getUniformLocation(j,"uTrussTex"),6),W.uniform1i(W.getUniformLocation(j,"uStoolTex"),7);let $=e=>u(parseInt(getComputedStyle(a).getPropertyValue(e).trim().slice(1),16));W.uniform3fv(W.getUniformLocation(j,"uBg"),$("--bg-deep")),W.uniform3fv(W.getUniformLocation(j,"uSky"),$("--sky-above")),W.uniform3fv(W.getUniformLocation(j,"uWarmC"),u(0xe8a55a)),W.uniform1f(W.getUniformLocation(j,"uSide"),z.side),W.uniform1f(W.getUniformLocation(j,"uDpr"),L);let Y={...g(),lean:0,beams:z.beams.map(()=>({on:0,fan:0,chase:0}))},V=0,J=0,Q={unit:1,ox:0},Z=()=>{M=O();let t=e.clientHeight;e.width=Math.round(M.w*L),e.height=Math.round(t*L);let o=M.h/R.h;Q={unit:o,ox:(M.w-R.w*o)/2},W.viewport(0,0,e.width,e.height),W.uniform1f(X.uCanvasH,t),W.uniform1f(X.uStageH,M.h),W.uniform1f(X.uStageW,M.w),W.uniform1f(X.uUnit,o)},ee=R.w/z.crop.w,et=[(1540-z.crop.x)*ee,(715-z.crop.y)*ee],eo=()=>Y.zoom*(1+.012*J),ea=(e,t)=>{let o=Y.act?z.standup.face:et,a=Q.ox+o[0]*Q.unit,i=o[1]*Q.unit,r=eo();return[a+(Q.ox+e*Q.unit-a)*r,i+(t*Q.unit-i)*r]},ei=(e,t)=>[Q.ox+e*Q.unit,t*Q.unit],er=430*ee,es=new Float32Array(32),en=new Float32Array(32),eu=z.beams.map(e=>u(e.c)),el=new Float32Array(20),ec=new Float32Array(15),eh=new Float32Array(28),em=new Float32Array(28),ef=P.bulbs.map((e,t)=>({amp:.02+(.618*t+.31)%1*.04,ph:2.39*t+.7})),[ep,ed]=[(z.standup.ground.x0+z.standup.ground.x1)/2,z.standup.ground.y],eg=()=>{let e=Y.path,[t,o]=z.spot.from,[a,i]=z.spot.via,r=eo(),s=(()=>{let[e,t,o]=z.standup.spot,a=z.standup.ground.y+P.pool[0],i=P.pool[1],r=Y.climb;return{x:e,y:a+(t-a)*r,r:i*Y.open+(o-i*Y.open)*r,squash:2.6+(.94-2.6)*r}})(),[u,h]=Y.act?ea(s.x,s.y):ea((1-e)*(1-e)*t+2*(1-e)*e*a+e*e*et[0],(1-e)*(1-e)*o+2*(1-e)*e*i+e*e*et[1]),[g,v]=ea(0,0);W.uniform1i(X.uPhoto,3*!!Y.act),W.uniform1i(X.uMatte,Y.act?4:1),W.uniform4f(X.uRect,g,v,R.w*Q.unit*r,R.h*Q.unit*r),W.uniform4f(X.uSpot,u,h,(Y.act?s.r:er)*Y.iris*Q.unit*r,Y.spotOn),W.uniform1f(X.uSpotY,Y.act?s.squash:.94);let w=c[Y.act];W.uniform3fv(X.uSpotC,l(w.spot,m,.55*Y.keyWarm)),W.uniform1f(X.uHalo,w.halo),W.uniform3fv(X.uGel,l(w.gel,f,.55*Y.keyWarm)),W.uniform3fv(X.uRimC,w.rim),W.uniform3fv(X.uLipC,w.lip),W.uniform3fv(X.uHazeC,w.haze),W.uniform3fv(X.uPoolC,w.pool),W.uniform3fv(X.uSink,w.sink),W.uniform1f(X.uHouse,Y.house),W.uniform2f(X.uFade,...Y.act?z.standup.fade:z.fade),W.uniform4f(X.uShade,...Y.act?z.standup.shade:z.shade),W.uniform1f(X.uSoft,Y.act?.85+(Y.soft-.85)*Y.climb:Y.soft),W.uniform1f(X.uSpill,Y.spill),W.uniform2f(X.uShaft,...ea(...Y.act?z.standup.shaft:z.shaft)),W.uniform1f(X.uExpo,Y.expo),W.uniform1f(X.uSweep,Y.sweep*Math.hypot(M.w,M.h)*1.25),W.uniform1f(X.uRim,Y.rim),W.uniform1f(X.uLip,Y.lip),W.uniform1f(X.uDrift,Y.drift+.08*V),W.uniform1f(X.uTime,V),W.uniform1f(X.uTrace,1-Y.act),W.uniform1f(X.uComic,Y.act),W.uniform1f(X.uRoom,Y.act?Y.room:0),W.uniform1f(X.uShaftK,Y.act?.6*Y.climb*Y.climb:1),W.uniform1f(X.uClimb,Y.act?Y.climb:1),z.beams.forEach((e,t)=>{let o=Y.beams[t],[a,i]=e.act?ei(e.x,e.y):ea(e.x,e.y),r=e.x<R.w/2?1:-1,s=e.a*(.3+.7*o.fan)+12*r*o.chase+(e.act?0:Y.lean*(.7+.3*r));es.set([a,i,s*Math.PI/180,e.w],4*t),en.set(eu[t],4*t),en[4*t+3]=e.act===Y.act?e.i*o.on:0}),W.uniform4fv(X.uBeamA,es),W.uniform4fv(X.uBeamB,en);let[x]=ea(ep-(z.standup.spot[0]-ep)*.25,ed),[,b]=ea(ep,ed+18),y=(z.standup.ground.x1-z.standup.ground.x0)*.7*Q.unit*r;W.uniform4f(X.uShadow,x,b,y,Y.act?Y.shadow:0);let[,S]=ea(ep,ed+22);W.uniform2f(X.uGround,S,70*Q.unit*r);let[k,T]=ea(z.standup.spot[0],z.standup.spot[1]);W.uniform3f(X.uKey,k,T,z.standup.spot[2]*Y.iris*Q.unit*r);let[E,B]=ea(...z.standup.face);W.uniform3f(X.uFace,E,B,.36*z.standup.spot[2]*Q.unit*r);let[C,A]=ei(0,0);W.uniform4f(X.uBrickBox,C,A,R.w*Q.unit,R.h*Q.unit),W.uniform4f(X.uBrick,Y.act?Y.brick:0,P.zone[0],P.zone[1],-.01*R.w*Q.unit*J);let L=P.stool??[0,0,1,1];W.uniform4f(X.uStoolBox,...ei(L[0],L[1]),L[2]*Q.unit,L[3]*Q.unit),W.uniform1f(X.uStool,Y.act&&P.stool?Y.stool:0);let O=Y.cool>=0,_=O?Math.max(0,(Math.exp(-Y.cool/.11)-Math.exp(-.2/.11))/(1-Math.exp(-.2/.11))):1;eh.fill(0),em.fill(0),(Y.act||O)&&P.bulbs.forEach((e,t)=>{let[o,a,i,r]=e,s=ef[t],u=.6*Math.sin(2.1*V+s.ph)+.4*Math.sin(3.7*V+1.7*s.ph),c=(Y.bulbs*(1+s.amp*u)+(t===P.accent?Y.accent:0))*_,h=l(d,p,O?_:n(1.4*Y.bulbs,0,1));eh.set([...ei(o,a),i*Q.unit,c],4*t),em.set([...h,r*Q.unit],4*t)}),W.uniform4fv(X.uBulbA,eh),W.uniform4fv(X.uBulbB,em);let[U,H,D,q,G,F]=P.bokeh;W.uniform4f(X.uBokehGrid,...ei(U,H),D*Q.unit,q*Q.unit),W.uniform3f(X.uBokeh,Y.act?0:Y.bokeh,G,F);let I=P.truss;W.uniform4f(X.uTrussBox,...ei(I[0],I[1]),I[2]*Q.unit,I[3]*Q.unit),W.uniform1f(X.uTruss,Y.act?0:Y.truss),el.fill(0),P.pars.forEach((e,t)=>{let[o,a,i,r]=e;el.set([...ei(o,a),1.15*i*Q.unit,Y.act?0:Y.truss*Y.beams[r].on*.4],4*t),ec.set(eu[r],3*t)}),W.uniform4fv(X.uParA,el),W.uniform3fv(X.uParC,ec),W.drawArrays(W.TRIANGLES,0,3)},ev=function(e,t){let o=arguments.length>2&&void 0!==arguments[2]?arguments[2]:.36;Y.beams.forEach((a,i)=>{if(z.beams[i].act)return;let r=t+z.beams[i].g*o;e.to(a,{on:1,duration:.3,ease:"power2.out"},r).to(a,{fan:1,duration:.9,ease:"back.out(1.6)"},r)}),e.to(Y,{rim:1,duration:.6,ease:"power2.out"},t).to(Y,{lip:1,duration:.8,ease:"power2.out"},t).to(Y,{expo:1,duration:.7,ease:"power1.out"},t+.1).to(Y,{sweep:1,duration:1.2,ease:"power2.in"},t+.1).to(Y,{spotOn:.55,duration:1.1,ease:"sine.inOut"},t+.35)},ew=(e,t,o,a)=>{e.to(Y,{truss:1,duration:.6,ease:"power2.out"},t+o).to(Y,{bokeh:1,duration:1.2,ease:"sine.inOut"},t+a)},ex=a.querySelector("h2"),eb=a.querySelector("p"),ey=a.querySelector(".sn-swap"),eS=a.querySelector(".sn-rot"),ek=[...a.querySelectorAll("h2 > span")],eT=e=>{let t=B[e].split(" ");ek.forEach((e,o)=>{e.textContent=t[o]??""}),ex?.setAttribute("aria-label",B[e])},eE=e=>{if(t.e.set(ek,{clearProps:"clipPath,opacity,transform"}),e)for(let e of ek)t.e.set(e,{clipPath:w(e,!1)});else t.e.set(ek,{opacity:0,y:8})},eB=!b&&ek[0].getBoundingClientRect().top>innerHeight,eC=[],eA=function(e,t){let o=arguments.length>2&&void 0!==arguments[2]?arguments[2]:.5,a=arguments.length>3&&void 0!==arguments[3]?arguments[3]:.4;e.fromTo(eb,{clipPath:"inset(0 100% 0 0)"},{clipPath:"inset(0 0% 0 0)",duration:o,ease:"steps(14)",immediateRender:!1},t).fromTo(ey,{clipPath:"inset(0 100% 0 0)"},{clipPath:"inset(0 0% 0 0)",duration:a,ease:"steps(12)",immediateRender:!1},t+.9*o).fromTo(eS,{autoAlpha:0},{autoAlpha:1,duration:.12,ease:"none",immediateRender:!1},t+.9*o+a)},ez=(e,o,a)=>{e.call(()=>{for(let e of(Object.assign(Y,{act:1,house:0,spotOn:0,path:1,iris:1,soft:h.soft,spill:h.spill,sweep:1,expo:0,rim:0,lip:0,zoom:1,keyWarm:1,shadow:0,open:0,climb:0,room:0,brick:0,stool:0,bulbs:0,accent:0,cool:-1,truss:0,bokeh:0}),J=0,Y.beams))Object.assign(e,{on:0,fan:1,chase:0});eE(1),t.e.set(ex,{clearProps:"visibility"})},void 0,o),e.to(Y,{house:1,duration:.2,ease:"power1.out"},o).call(()=>C.act(1),void 0,o).to(Y,{bulbs:1,duration:.35,ease:"power1.out"},o).to(Y,{brick:1,stool:1,duration:.4,ease:"power2.out"},o).to(Y,{spotOn:1.08,duration:.18,ease:"power2.out"},o+.1).to(Y,{spotOn:1,duration:.25,ease:"sine.inOut"},o+.28).to(Y,{keyWarm:0,duration:.6,ease:"power2.out"},o+.1).to(Y,{open:1,duration:.4,ease:"power2.out"},o+.1).to(Y,{shadow:1,duration:.5,ease:"power2.out"},o+.2).to(Y,{climb:1,duration:.6,ease:"power2.inOut"},o+.3).to(Y,{room:1,duration:.3,ease:"power1.out"},o+.75).to(Y,{rim:h.rim,expo:h.expo,lip:h.lip,duration:.6,ease:"power2.out"},o+.6).to(Y,{drift:"+="+.3*6,duration:1.6,ease:"power1.out"},o).to(ek[0],{clipPath:()=>w(ek[0],!0),duration:.3,ease:"steps(8)"},o+.52).to(ek[1],{clipPath:()=>w(ek[1],!0),duration:.3,ease:"steps(8)"},o+.52+.3).set(ek,{clearProps:"clipPath"},o+.52+.65),Y.beams.forEach((t,a)=>{z.beams[a].act&&e.to(t,{on:1,duration:.4,ease:"power2.out"},o+.1*z.beams[a].g)}),e.to(Y,{accent:.4,duration:.12,ease:"power2.out"},o+1.3).to(Y,{accent:0,duration:.6,ease:"sine.inOut"},o+1.42),a&&eB&&eA(e,o+1.2,.3,.3)},eR=t.e.timeline({paused:!0}),eP=E,eL=a=>{for(let e of(eR.kill(),eO(),eP=a,Object.assign(Y,g()),Y.beams))Object.assign(e,{on:0,fan:0,chase:0});if(eT(a),C.act(a),eR=t.e.timeline({paused:!0,onComplete:eK}),eB&&(t.e.set([eb,ey],{clipPath:"inset(0 100% 0 0)"}),t.e.set(eS,{autoAlpha:0})),a){Object.assign(Y,{act:1,house:0,lip:0,iris:1,zoom:1}),t.e.set(ex,{visibility:"hidden"}),eE(1),eR.set(Y,{house:0},0),ez(eR,.1,!0);return}t.e.set(ex,{clearProps:"visibility"}),eR.to(Y,{spotOn:1,duration:.5,ease:"power2.out"},.5).to(Y,{path:1.075,duration:1,ease:"power2.inOut"},.9).to(Y,{path:1,duration:.42,ease:"power2.inOut"},1.9).to(Y,{spill:.12,duration:.8,ease:"sine.inOut"},1.6).to(Y,{iris:1,soft:.34,duration:.55,ease:"power3.out"},2).to(Y,{drift:6,duration:5.15,ease:"power1.out"},0).to(Y,{zoom:1,duration:4.95,ease:"power2.inOut"},0),ev(eR,2.95),eB&&(eC=ek.map(e=>o.f.create(e,{type:"chars",aria:"hidden"})),t.e.set(ek,{clipPath:"inset(-0.1em -30% -60% -30%)"}),eC.forEach((e,o)=>{let a=s+.3*o;t.e.set(e.chars,{transformOrigin:"50% 100%"}),eR.fromTo(e.chars,{yPercent:-150},{yPercent:0,duration:.3,ease:"power3.in",stagger:.03},a).fromTo(e.chars,{scaleY:.8,scaleX:1.08},{scaleY:1,scaleX:1,duration:.5,ease:"elastic.out(1, 0.4)",stagger:.03,immediateRender:!1},a+.3)}),eR.to(e,{y:3,duration:.05,ease:"power2.out"},s+.3).to(e,{y:0,duration:.6,ease:"elastic.out(1, 0.3)"},s+.35),eA(eR,s+.95))};function eO(){for(let e of eC)e.revert();eC=[],t.e.set([eb,ey,e],{clearProps:"clipPath,transform"}),t.e.set(ek,{clearProps:"clipPath,opacity,transform"}),t.e.set(eS,{clearProps:"opacity,visibility"})}let eM=null,e_=null,eU=null,eH=b&&!A,eD=!1,eq=0,eG=5.5,eF=0,eI=new Set,eN=()=>!eH&&!eI.has("button"),eW=()=>{C.playing(eN()),C.progress(eH?null:eD?eq/eG:0)},ej=e=>{eD=!0,eq=0,eG=e,eF++,e3()},eX=e=>{var o,a;let i=Y.act;(eD=!1,e_?.kill(),o=eM=t.e.timeline({onComplete:()=>{eM=null,eH||ej(5.5),e7>=0&&te(!1)}}),o.call(()=>{for(let e of(Object.assign(Y,{house:0,spotOn:0,expo:0,rim:0,lip:0,truss:0,bokeh:0,brick:0,stool:0,shadow:0,room:0,accent:0}),Y.beams))Object.assign(e,{on:0,chase:0});t.e.set(ex,{visibility:"hidden"}),eT(e),eE(e),Y.cool=i?0:-1,i||(Y.bulbs=0)},void 0,0),i&&o.to(Y,{cool:.2,duration:.2,ease:"none"},0).set(Y,{cool:-1,bulbs:0},.2),e)?ez(eM,.05,!1):((a=eM).call(()=>{for(let e of(Object.assign(Y,{act:0,house:1,spotOn:0,path:.9,iris:1.12,soft:.8,spill:.4,expo:0,sweep:0,rim:0,lip:0,zoom:1.03,keyWarm:0,truss:0,bokeh:0,bulbs:0,cool:-1}),J=0,Y.beams))Object.assign(e,{on:0,fan:0,chase:0});eE(0),t.e.set(ex,{clearProps:"visibility"}),C.act(0)},void 0,.2),a.to(Y,{spotOn:1,duration:.3,ease:"power2.out"},.2).to(Y,{path:1.075,duration:.3,ease:"power2.inOut"},.5).to(Y,{path:1,duration:.3,ease:"power2.inOut"},.8).to(Y,{iris:1,soft:.34,spill:.12,duration:1.1,ease:"sine.inOut"},.4).to(Y,{zoom:1,duration:2.4,ease:"power2.out"},.2).to(Y,{drift:"+="+.4*6,duration:2.4,ease:"power1.out"},.2),ek.forEach((e,t)=>a.to(e,{opacity:1,y:0,duration:.5,ease:"power2.out"},.25+.15*t)),ev(a,.35,.24),ew(a,.2,.05,1.03)),C.progress(eH?null:0),e3()};function eK(){eO(),eP||ew(eU=t.e.timeline({onComplete:()=>eU=null}),0,0,.4),eF=0,ej(eP?6:3.5)}let e$=!1,eY=!1,eV=()=>eY&&!document.hidden&&!eH&&!eI.has("button")&&(eD||!!eM),eJ=0,eQ=t.e.parseEase("power1.inOut"),eZ=!1,e0=!1,e1=0,e2=0,e5=e=>{let o=Math.min(.1,e1?e-e1:0);e1=e,eV()&&(V+=o),eD&&!eH&&0===eI.size&&(eq+=o,Y.act&&(J=eQ(Math.min(1,eq/eG))),eq>=eG&&(()=>{if(eD=!1,eF>=8){eH=!0,eW();return}eX(+!Y.act)})()),Math.abs(eJ-Y.lean)>.02&&(Y.lean+=(eJ-Y.lean)*.1),eH||C.progress(eD?Math.min(1,eq/eG):0);let a=eR.isActive()||!!eM||!!eU||!!e_?.isActive()||t.e.isTweening(Y)||Math.abs(eJ-Y.lean)>.02,i=a||eV();(a||e0||i&&e-e2>=1/31)&&(eg(),e2=e),e0=!1,i||eD&&0===eI.size&&!eH&&eY||(t.e.ticker.remove(e5),eZ=!1,e1=0)};function e3(){e0=!0,eZ||(eZ=!0,t.e.ticker.add(e5))}if(Z(),b)eT(E),Object.assign(Y,E?{act:1,house:1,spotOn:1,path:1,iris:1,sweep:1,zoom:1,keyWarm:0,shadow:1,open:1,climb:1,room:1,brick:1,stool:1,bulbs:1,accent:0,cool:-1,...h}:{act:0,house:1,spotOn:.55,path:1,iris:1,soft:.34,spill:.12,expo:1,sweep:1,rim:1,lip:1,zoom:1,truss:1,bokeh:1,bulbs:0}),Y.beams.forEach((e,t)=>Object.assign(e,{on:+(z.beams[t].act===E),fan:1})),C.act(E),eH||ej(5.5);else eL(E);let e4={...Y};Object.assign(Y,{act:1,brick:1,stool:1,bulbs:1,shadow:1,spotOn:1}),eg(),Object.assign(Y,{act:0,truss:1,bokeh:1}),eg(),Object.assign(Y,e4),eg();let e8=b,e6=()=>{e8=!0,1>eR.progress()&&eR.progress(1)},e7=-1,e9=0,te=e=>{if(e8&&e7<0)return;let t=a.getBoundingClientRect(),o=(t.top+t.height/2)/innerHeight;if(clearTimeout(e9),t.top<-t.height/3){e8||e6();return}if(o<.58||e&&o<.8)if(e8){if(!eM){let e=e7;e7=-1,e!==Y.act&&to(e)}}else e8=!0,eR.play(),e3();else o<.8&&(e9=window.setTimeout(te,700,!0))},tt=()=>te(!1),to=e=>{eH=!0,e6(),eX(e),eW()},ta=e=>!eM&&e!==Y.act&&(to(e),!0),ti=e=>{if(!e8){e!==eP&&eL(e),eg();return}eH=!0,eD=!1,eW(),e7=e,e$&&te(!1)},tr=(e,t)=>{t?eI.add(e):eI.delete(e),e3()},ts=!1,tn=e=>{if(e.target instanceof Element&&e.target.closest("button"))return;if(ts){ts=!1;return}if(1>eR.progress()||e_?.isActive()||eM)return;let o=t.e.timeline({onInterrupt:()=>tr("flourish",!1)});tr("flourish",!0),o.call(()=>tr("flourish",!1),void 0,1.2),Y.act?o.to(Y,{iris:1.06,duration:.3,ease:"sine.inOut",yoyo:!0,repeat:1}):Y.beams.forEach((e,t)=>{z.beams[t].act||o.to(e,{chase:1,duration:.6,ease:"sine.inOut",yoyo:!0,repeat:1},(2*z.beams[t].g+t%2)*.07)}),e_=o,e3()},tu=0,tl=e=>{e?(clearTimeout(tu),tu=0,tr("hover",!0)):eI.has("hover")&&!tu&&(tu=window.setTimeout(()=>{tu=0,tr("hover",!1)},1e3))},tc=e=>{"mouse"===e.pointerType&&tl(((e,t)=>{let o=[...ek.map(v),v(eb),ey?.getBoundingClientRect()].filter(e=>!!(e&&e.width>0));if(!o.length)return!1;let a=Math.min(...o.map(e=>e.left)),i=Math.max(...o.map(e=>e.right)),r=Math.min(...o.map(e=>e.top)),s=Math.max(...o.map(e=>e.bottom));return e>=a&&e<=i&&t>=r&&t<=s})(e.clientX,e.clientY))},th=e=>{"mouse"===e.pointerType&&tl(!1)},tm=null,tf=0,tp=e=>{"mouse"!==e.pointerType&&(clearTimeout(tf),tm={x:e.clientX,y:e.clientY,id:e.pointerId,timer:window.setTimeout(()=>tr("touch",!0),250)})},td=e=>{if(!tm||e.pointerId!==tm.id)return;clearTimeout(tm.timer);let t=e.clientX-tm.x,o=e.clientY-tm.y;tm=null;let a="pointerup"===e.type&&Math.abs(t)>48&&Math.abs(t)>1.5*Math.abs(o),i=eI.has("touch");if((i||a)&&(ts=!0,window.setTimeout(()=>ts=!1,400)),i&&(tf=window.setTimeout(()=>tr("touch",!1),1e3)),a){let e=+!Y.act;ta(e)?C.act(e):ti(e)}},tg=e=>{e.target instanceof Element&&e.target.matches(":focus-visible")&&eN()&&(eI.add("button"),eW())},tv=e=>{1>Math.abs(e-eJ)||1>eR.progress()||Y.act||(eJ=e,e3())},tw=window.matchMedia("(pointer: fine)").matches,tx=e=>tv(9*n(e.clientX/innerWidth-.5,-.5,.5)),tb=null,ty=e=>{null!==e.gamma&&(tb??=e.gamma,tb+=(e.gamma-tb)*.01,tv(5*n((e.gamma-tb)/20,-1,1)))},tS=e=>{if(!e){removeEventListener("scroll",tt),removeEventListener("pointermove",tx),removeEventListener("deviceorientation",ty);return}addEventListener("scroll",tt,{passive:!0}),tw?addEventListener("pointermove",tx,{passive:!0}):addEventListener("deviceorientation",ty)};a.addEventListener("click",tn),a.addEventListener("pointermove",tc),a.addEventListener("pointerleave",th),a.addEventListener("pointerdown",tp),a.addEventListener("pointerup",td),a.addEventListener("pointercancel",td),a.addEventListener("focusin",tg);let tk=new IntersectionObserver(e=>{let t=e[e.length-1];if(e$=t.isIntersecting,tS(t.isIntersecting),!t.isIntersecting){(eR.isActive()||t.boundingClientRect.bottom<=0)&&e6(),eM?.progress(1);return}tt()});tk.observe(a);let tT=new IntersectionObserver(e=>{let t=e[e.length-1],o=t.intersectionRect.height>=.5*Math.min(t.boundingClientRect.height,innerHeight);o!==eY&&(eY=o,o&&(eq=0),tr("off",!o))},{threshold:Array.from({length:21},(e,t)=>t/20)});tT.observe(a),eI.add("off");let tE=()=>{tr("hidden",document.hidden),document.hidden&&(eR.isActive()&&e6(),eM?.progress(1))};document.addEventListener("visibilitychange",tE);let tB=0,tC=new ResizeObserver(()=>{a.clientWidth!==M.w&&(cancelAnimationFrame(tB),tB=requestAnimationFrame(()=>{Z(),eg()}))});return tC.observe(a),eW(),{played:()=>e8,act:()=>Y.act,go:ta,request:ti,toggle:()=>{eN()?eI.add("button"):(eI.delete("button"),eH&&(eH=!1,eF=0,!eM&&e8&&1===eR.progress()&&ej(5.5))),eW(),e3()},rotating:()=>!eH,dispose(){let e=!(arguments.length>0)||void 0===arguments[0]||arguments[0];for(let e of(eR.kill(),eM?.kill(),e_?.kill(),eO(),t.e.set(ex,{clearProps:"visibility"}),clearTimeout(e9),clearTimeout(tu),clearTimeout(tf),tm&&clearTimeout(tm.timer),cancelAnimationFrame(tB),t.e.ticker.remove(e5),tk.disconnect(),tT.disconnect(),tC.disconnect(),tS(!1),a.removeEventListener("click",tn),a.removeEventListener("pointermove",tc),a.removeEventListener("pointerleave",th),a.removeEventListener("pointerdown",tp),a.removeEventListener("pointerup",td),a.removeEventListener("pointercancel",td),a.removeEventListener("focusin",tg),document.removeEventListener("visibilitychange",tE),K))W.deleteTexture(e);W.deleteProgram(j),e&&W.getExtension("WEBGL_lose_context")?.loseContext()}}}e.s(["mountHouseLights",0,E],92485)}]);