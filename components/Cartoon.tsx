"use client";

import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Uniform, Vector3 } from "three";
import { game } from "@/lib/game";
import { BlendFunction, Effect, EffectAttribute } from "postprocessing";

const frag = /* glsl */ `
uniform float uDark;
uniform float uSketch;
uniform float uContrast;
vec3 contrast(vec3 c) { float k = 0.7 + uContrast * 0.6; return max((c - 0.42) * k + 0.42, 0.0); }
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
  if (uSketch < 0.5) {
    vec2 d0 = uv - 0.5;
    outputColor = vec4(contrast(neutral(inputColor.rgb)) * (1.0 - dot(d0, d0) * 0.45) * (1.0 - uDark * 0.6), inputColor.a);
    return;
  }
  float px = resolution.y / 1080.0;
  float st = floor(time * 9.0);
  vec2 sp = uv * vec2(aspect, 1.0);
  vec2 jit = vec2(vnoise(sp * 9.0 + st * 7.13), vnoise(sp * 9.0 + st * 3.71 + 19.0)) - 0.5;
  vec2 uvB = uv + jit * texelSize * 3.2 * px;

  vec3 c = samp(uvB);
  float l = pow(max(lum(c), 0.0), 1.0 / 2.2);

  float z0 = lz(uvB);
  vec2 o = texelSize * (1.6 + 0.6 * vnoise(sp * 30.0 + st)) * px;
  float zl = lz(uvB - vec2(o.x, 0.0)), zr = lz(uvB + vec2(o.x, 0.0)), zd = lz(uvB - vec2(0.0, o.y)), zu = lz(uvB + vec2(0.0, o.y));
  float dz = max(max(abs(zl - z0), abs(zr - z0)), max(abs(zd - z0), abs(zu - z0)));
  float lap = abs(zl + zr + zd + zu - 4.0 * z0);
  float edgeD = smoothstep(0.02, 0.06, dz / max(z0, 0.2)) + smoothstep(0.01, 0.035, lap / max(z0, 0.2));
  float ll = lum(samp(uvB - vec2(o.x, 0.0))), lr = lum(samp(uvB + vec2(o.x, 0.0))), ld = lum(samp(uvB - vec2(0.0, o.y))), lu = lum(samp(uvB + vec2(0.0, o.y)));
  float edgeC = smoothstep(0.08, 0.18, max(abs(lr - ll), abs(lu - ld)));
  float far = smoothstep(9.0, 22.0, z0);
  float ink = clamp(max(edgeD, edgeC * 0.7), 0.0, 1.0) * (1.0 - far * 0.5);
  ink *= 0.85 + 0.15 * vnoise(gl_FragCoord.xy * 0.35 / px + st * 13.0);

  vec2 fc = gl_FragCoord.xy / px;
  float wob = (vnoise(fc * 0.012 + st * 0.7) - 0.5) * 0.45 + (vnoise(fc * 0.06) - 0.5) * 0.12;
  float h1 = abs(fract((fc.x + fc.y) / 11.0 + wob) - 0.5);
  float h2 = abs(fract((fc.x - fc.y) / 10.0 + wob * 0.8 + 0.3) - 0.5);
  float h3 = abs(fract(fc.y / 7.0 + wob * 0.6 + 0.6) - 0.5);
  float s1 = smoothstep(0.46, 0.26, l), s2 = smoothstep(0.26, 0.13, l), s3 = smoothstep(0.13, 0.04, l);
  float hatch = smoothstep(mix(0.02, 0.16, s1), mix(0.0, 0.09, s1), h1) * step(0.001, s1);
  hatch = max(hatch, smoothstep(mix(0.02, 0.14, s2), mix(0.0, 0.07, s2), h2) * step(0.001, s2));
  hatch = max(hatch, smoothstep(mix(0.02, 0.15, s3), mix(0.0, 0.08, s3), h3) * step(0.001, s3));
  hatch *= 0.7 + 0.3 * vnoise(fc * 0.12 + st);

  float grain = vnoise(fc * 0.9) * 0.6 + vnoise(fc * 0.18 + 3.0) * 0.4;
  float lq = (floor(l * 4.0) + smoothstep(0.3, 0.7, fract(l * 4.0))) / 4.0;
  vec3 base = c * mix(1.0, pow((lq + 0.05) / (l + 0.05), 2.2), 0.85);
  base = max(mix(vec3(lum(base)), base, 1.08), 0.0);
  base = mix(base, vec3(0.93, 0.9, 0.86), 0.03);
  base = mix(base, base * uPaper, 0.5) * (0.97 + grain * 0.05);
  vec3 hue = c / max(max(c.r, max(c.g, c.b)), 0.04);
  vec3 shadeCol = base * 0.45 + hue * 0.05;
  vec3 lineCol = mix(hue * 0.1, uInk, 0.75);
  c = mix(base, shadeCol, hatch * 0.75);
  c = mix(c, lineCol, ink);

  c = contrast(c);
  vec2 dv = uv - 0.5;
  c *= 1.0 - dot(dv, dv) * 0.2;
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
        ["uSketch", new Uniform(1)],
        ["uContrast", new Uniform(0.5)],
        ["uInk", new Uniform(new Vector3(0.02, 0.018, 0.02))],
        ["uPaper", new Uniform(new Vector3(1.0, 0.98, 0.95))],
      ]),
    });
  }
}

export default function Cartoon() {
  const effect = useMemo(() => new SketchEffect(), []);
  useFrame(() => { effect.uniforms.get("uDark")!.value = game.dark; effect.uniforms.get("uSketch")!.value = game.sketch ? 1 : 0; effect.uniforms.get("uContrast")!.value = game.contrast; });
  return <primitive object={effect} dispose={null} />;
}
