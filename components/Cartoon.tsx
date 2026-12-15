"use client";

import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Uniform, Vector3 } from "three";
import { game } from "@/lib/game";
import { BlendFunction, Effect, EffectAttribute } from "postprocessing";

const frag = /* glsl */ `
uniform float uDark;
uniform vec3 uInk;
uniform vec3 uPaper;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

vec3 neutral(vec3 c) {
  float x = min(c.r, min(c.g, c.b));
  float off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c -= off;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < 0.76) return c;
  float d = 0.24;
  float np = 1.0 - d * d / (peak + d - 0.76);
  c *= np / peak;
  float g = 1.0 - 1.0 / (0.15 * (peak - np) + 1.0);
  return mix(c, vec3(np), g);
}

vec3 samp(vec2 uv) { return neutral(texture2D(inputBuffer, uv).rgb); }
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float lz(vec2 uv) { return -getViewZ(readDepth(uv)); }

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  float px = resolution.y / 1080.0;
  float st = floor(time * 9.0);
  vec2 sp = uv * vec2(aspect, 1.0);
  vec2 jit = vec2(vnoise(sp * 9.0 + st * 7.13), vnoise(sp * 9.0 + st * 3.71 + 19.0)) - 0.5;
  vec2 uvB = uv + jit * texelSize * 3.2 * px;

  vec3 c = samp(uvB);
  float l = pow(max(lum(c), 0.0), 1.0 / 2.2);

  float z0 = lz(uvB);
  vec2 o = texelSize * (1.8 + 0.8 * vnoise(sp * 30.0 + st)) * px;
  float zl = lz(uvB - vec2(o.x, 0.0)), zr = lz(uvB + vec2(o.x, 0.0)), zd = lz(uvB - vec2(0.0, o.y)), zu = lz(uvB + vec2(0.0, o.y));
  float dz = max(max(abs(zl - z0), abs(zr - z0)), max(abs(zd - z0), abs(zu - z0)));
  float lap = abs(zl + zr + zd + zu - 4.0 * z0);
  float edgeD = smoothstep(0.03, 0.08, dz / max(z0, 0.2)) + smoothstep(0.015, 0.05, lap / max(z0, 0.2)) * 0.7;
  float ll = lum(samp(uvB - vec2(o.x, 0.0))), lr = lum(samp(uvB + vec2(o.x, 0.0))), ld = lum(samp(uvB - vec2(0.0, o.y))), lu = lum(samp(uvB + vec2(0.0, o.y)));
  float edgeC = smoothstep(0.05, 0.12, max(abs(lr - ll), abs(lu - ld)));
  float far = smoothstep(9.0, 22.0, z0);
  float ink = clamp(max(edgeD, edgeC * 0.55), 0.0, 1.0) * (1.0 - far * 0.7);
  ink *= 0.72 + 0.28 * vnoise(gl_FragCoord.xy * 0.35 / px + st * 13.0);

  float q = l * 4.0;
  float lq = (floor(q) + smoothstep(0.35, 0.65, fract(q))) / 4.0;
  c *= mix(1.0, pow((lq + 0.04) / (l + 0.04), 2.2), 0.5);
  c = max(mix(vec3(lum(c)), c, 1.18), 0.0);
  c = mix(c * vec3(0.92, 0.82, 0.78) + vec3(0.025, 0.012, 0.0), c, smoothstep(0.05, 0.55, l));

  vec2 fc = gl_FragCoord.xy / px;
  float wob = (vnoise(fc * 0.012 + st * 0.7) - 0.5) * 0.45 + (vnoise(fc * 0.06) - 0.5) * 0.12;
  float h1 = abs(fract((fc.x + fc.y) / 16.0 + wob) - 0.5);
  float h2 = abs(fract((fc.x - fc.y) / 14.0 + wob * 0.8 + 0.3) - 0.5);
  float dark = smoothstep(0.34, 0.16, l);
  float darker = smoothstep(0.17, 0.06, l);
  float w1 = mix(0.1, 0.26, dark);
  float hatch = smoothstep(w1, w1 - 0.07, h1) * dark;
  hatch = max(hatch, smoothstep(0.14, 0.07, h2) * darker);
  hatch *= 0.75 + 0.25 * vnoise(fc * 0.12 + st);
  vec3 hatchCol = mix(c * vec3(0.55, 0.5, 0.58), uInk, 0.25);
  c = mix(c, hatchCol, hatch * 0.7);

  float grain = vnoise(fc * 0.9) * 0.6 + vnoise(fc * 0.18 + 3.0) * 0.4;
  c *= 0.95 + grain * 0.08;
  c = mix(c, c * uPaper, 0.35);

  c = mix(c, uInk, ink);

  vec2 dv = uv - 0.5;
  c *= 1.0 - dot(dv, dv) * 0.45;
  c *= 1.0 - uDark * 0.6;
  outputColor = vec4(c, inputColor.a);
}
`;

class SketchEffect extends Effect {
  constructor() {
    super("SketchEffect", frag, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.CONVOLUTION | EffectAttribute.DEPTH,
      uniforms: new Map<string, Uniform>([
        ["uDark", new Uniform(0)],
        ["uInk", new Uniform(new Vector3(0.027, 0.022, 0.22))],
        ["uPaper", new Uniform(new Vector3(1.04, 1.0, 0.92))],
      ]),
    });
  }
}

export default function Cartoon() {
  const effect = useMemo(() => new SketchEffect(), []);
  useFrame(() => { effect.uniforms.get("uDark")!.value = game.dark; });
  return <primitive object={effect} dispose={null} />;
}
