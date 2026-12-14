"use client";

import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Uniform } from "three";
import { game } from "@/lib/game";
import { BlendFunction, Effect, EffectAttribute } from "postprocessing";

const frag = /* glsl */ `
float zAt(vec2 uv) { return -getViewZ(readDepth(uv)); }

uniform float uDark;

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  float z = -getViewZ(depth);
  vec2 o = texelSize * mix(1.2, 0.6, smoothstep(1.5, 7.0, z));
  float zl = zAt(uv - vec2(o.x, 0.0)), zr = zAt(uv + vec2(o.x, 0.0));
  float zd = zAt(uv - vec2(0.0, o.y)), zu = zAt(uv + vec2(0.0, o.y));
  float crease = (abs(zl + zr - 2.0 * z) + abs(zd + zu - 2.0 * z)) / z;
  float jump = max(max(abs(zl - z), abs(zr - z)), max(abs(zd - z), abs(zu - z))) / z;
  float ink = max(smoothstep(0.015, 0.04, crease), smoothstep(0.05, 0.1, jump)) * mix(1.0, 0.45, smoothstep(3.0, 12.0, z));

  vec3 c = inputColor.rgb / vec3(1.0, 0.92, 0.78);
  float l = max(max(c.r, c.g), c.b);
  float band = l < 0.22 ? min(0.4, l * 2.0) : l < 0.6 ? 0.68 : 0.86;
  band = mix(band, min(l, 1.0) * 0.88, 0.15);
  vec3 hue = c / max(l, 0.001);
  hue = mix(vec3(dot(hue, vec3(0.333))), hue, 1.15);
  vec3 col = clamp(hue * band, 0.0, 1.0);

  col = mix(col, vec3(0.06, 0.04, 0.05), ink);
  col *= 1.0 - uDark * 0.94;
  outputColor = vec4(col, inputColor.a);
}
`;

class CartoonEffect extends Effect {
  constructor() {
    super("CartoonEffect", frag, { blendFunction: BlendFunction.NORMAL, attributes: EffectAttribute.DEPTH, uniforms: new Map([["uDark", new Uniform(0)]]) });
  }
}

export default function Cartoon() {
  const effect = useMemo(() => new CartoonEffect(), []);
  useFrame(() => { effect.uniforms.get("uDark")!.value = game.dark; });
  return <primitive object={effect} dispose={null} />;
}
