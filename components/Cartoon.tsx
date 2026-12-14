"use client";

import { useMemo } from "react";
import { BlendFunction, Effect, EffectAttribute } from "postprocessing";

const frag = /* glsl */ `
float zAt(vec2 uv) { return -getViewZ(readDepth(uv)); }
float lumAt(vec2 uv) { return dot(texture2D(inputBuffer, uv).rgb, vec3(0.299, 0.587, 0.114)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  float z = -getViewZ(depth);
  vec2 o = texelSize * 1.5;
  float zl = zAt(uv - vec2(o.x, 0.0)), zr = zAt(uv + vec2(o.x, 0.0));
  float zd = zAt(uv - vec2(0.0, o.y)), zu = zAt(uv + vec2(0.0, o.y));
  float dz = abs(zl + zr - 2.0 * z) + abs(zd + zu - 2.0 * z);
  float edgeZ = smoothstep(0.02, 0.06, dz / z);
  float gl = lumAt(uv - vec2(o.x, 0.0)) - lumAt(uv + vec2(o.x, 0.0));
  float gv = lumAt(uv - vec2(0.0, o.y)) - lumAt(uv + vec2(0.0, o.y));
  float edgeL = smoothstep(0.16, 0.3, length(vec2(gl, gv)));
  float ink = max(edgeZ, edgeL * 0.8);

  vec3 c = inputColor.rgb;
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  float x = l * 3.5;
  float q = (floor(x) + smoothstep(0.3, 0.7, fract(x))) / 3.5;
  float band = mix(q, l, 0.3);
  vec3 hue = c / max(l, 0.001);
  vec3 col = clamp(hue * band, 0.0, 1.2);
  vec3 sepia = vec3(1.07, 0.95, 0.74) * band;
  col = mix(col, sepia, 0.42);
  col = mix(vec3(dot(col, vec3(0.333))), col, 1.15);
  col = col * 0.92 + vec3(0.06, 0.045, 0.02);

  col = mix(col, vec3(0.09, 0.06, 0.05), ink);

  float frame = floor(time * 12.0);
  float grain = hash(uv * resolution + frame * 17.0) - 0.5;
  col += grain * 0.09;
  float scratch = step(0.997, hash(vec2(floor(uv.x * 260.0), frame))) * step(0.3, hash(vec2(frame, 3.0)));
  col = mix(col, vec3(0.95, 0.9, 0.8), scratch * 0.35);
  float dust = step(0.9994, hash(floor(uv * resolution / 3.0) + frame));
  col = mix(col, vec3(0.1, 0.07, 0.05), dust);
  col *= 1.0 + 0.035 * (hash(vec2(frame, 1.0)) - 0.5);
  vec2 vc = uv - 0.5;
  col *= 1.0 - smoothstep(0.35, 0.85, length(vc * vec2(aspect, 1.0) * 0.8)) * 0.65;

  outputColor = vec4(col, inputColor.a);
}
`;

class CartoonEffect extends Effect {
  constructor() {
    super("CartoonEffect", frag, { blendFunction: BlendFunction.NORMAL, attributes: EffectAttribute.DEPTH });
  }
}

export default function Cartoon() {
  const effect = useMemo(() => new CartoonEffect(), []);
  return <primitive object={effect} dispose={null} />;
}
