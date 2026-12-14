"use client";

import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Uniform } from "three";
import { game } from "@/lib/game";
import { BlendFunction, Effect } from "postprocessing";

const frag = /* glsl */ `
uniform float uDark;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = inputColor.rgb;
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, 1.08);
  c = mix(c * vec3(0.92, 0.82, 0.78) + vec3(0.025, 0.012, 0.0), c, smoothstep(0.05, 0.55, l));
  c = mix(c, c * vec3(1.04, 0.98, 0.9), smoothstep(0.5, 1.0, l));
  c = pow(c, vec3(1.08));
  vec2 d = uv - 0.5;
  c *= 1.0 - dot(d, d) * 0.55;
  c *= 1.0 - uDark * 0.6;
  outputColor = vec4(c, inputColor.a);
}
`;

class CartoonEffect extends Effect {
  constructor() {
    super("CartoonEffect", frag, { blendFunction: BlendFunction.NORMAL, uniforms: new Map([["uDark", new Uniform(0)]]) });
  }
}

export default function Cartoon() {
  const effect = useMemo(() => new CartoonEffect(), []);
  useFrame(() => { effect.uniforms.get("uDark")!.value = game.dark; });
  return <primitive object={effect} dispose={null} />;
}
