"use client";

import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { game } from "@/lib/game";

type V3 = [number, number, number];
type Pose = { f: number[][]; t: number[]; spread: number };

const N = 24;

const VS = `in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FS = `precision highp float;
in vec2 vUv; out vec4 oCol;
uniform vec2 uRes; uniform float uFov; uniform vec2 uNF;
uniform mat4 uW2L[2]; uniform vec4 uBound; uniform vec4 uArm; uniform int uO;
uniform vec4 uA[48]; uniform vec4 uB[48];
uniform vec3 uSkin; uniform vec3 uSleeve; uniform vec3 uNail;
const int N = ${N};
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float rcone(vec3 p, vec3 a, vec3 b, float r1, float r2){
 vec3 ba = b - a; float l2 = dot(ba, ba); float rr = r1 - r2; float a2 = l2 - rr * rr; float il2 = 1.0 / l2;
 vec3 pa = p - a; float y = dot(pa, ba); float z = y - l2; vec3 xv = pa * l2 - ba * y; float x2 = dot(xv, xv);
 float y2 = y * y * l2; float z2 = z * z * l2; float k = sign(rr) * rr * rr * x2;
 if (sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - r2;
 if (sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - r1;
 return (sqrt(x2 * a2 * il2) + y * rr) * il2 - r1; }
float seg(vec3 q, int i){ return rcone(q, uA[i].xyz, uB[i].xyz, uA[i].w, uB[i].w); }
float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
 return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
  mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec2 hand(vec3 q, int o, vec4 arm){
 float bound = rcone(q, arm.xyz * arm.w, vec3(0.0, 0.0, -1.95), 0.8, 0.8);
 if (bound > 0.35) return vec2(bound, 0.0);
 float hb = length(q - vec3(0.0, 0.0, -0.7)) - 1.1;
 float d; float m = 0.0;
 if (hb > 0.1) d = min(hb, seg(q, o + 23)); else {
 vec3 qf = vec3(q.x, q.y * 1.7, q.z);
 float palm = seg(qf, o + 0);
 palm = smin(palm, seg(qf, o + 1), 0.08); palm = smin(palm, seg(qf, o + 2), 0.08);
 palm /= 1.7;
 float th = seg(vec3(q.x, q.y * 1.4, q.z), o + 3) / 1.4;
 d = smin(palm, th, 0.08);
 for (int f = 0; f < 4; f++) {
  int b = o + 4 + f * 3;
  float fd = seg(q, b); fd = smin(fd, seg(q, b + 1), 0.02); fd = smin(fd, seg(q, b + 2), 0.018);
  d = smin(d, fd, 0.035);
 }
 float tb = smin(seg(q, o + 16), seg(q, o + 17), 0.025);
 d = smin(d, tb, 0.05);
 d = smin(d, seg(q, o + 23), 0.1);
 for (int n = 0; n < 5; n++) { float dn = seg(q, o + 18 + n); if (dn < d + 0.0035) m = 1.0; d = min(d, dn + 0.0005); }
 }
 float sl = rcone(q, arm.xyz * 0.28 + vec3(0.0, -0.02, 0.0), arm.xyz * arm.w, 0.31, 0.5);
 float az = dot(q, arm.xyz);
 vec3 au = normalize(cross(arm.xyz, vec3(0.0, 1.0, 0.0))); vec3 av = cross(arm.xyz, au);
 float ang = atan(dot(q, av), dot(q, au)); float rib = smoothstep(0.6, 0.28, az) * 0.012 * sin(ang * 30.0);
 sl += rib + 0.006 * vnoise(q * 30.0) + 0.02 * smoothstep(1.0, 2.6, az) * sin(az * 4.0 + ang * 2.0);
 if (sl < d) return vec2(sl, 2.0);
 return vec2(d, m);
}
vec2 map(vec3 p){
 return hand((uW2L[0] * vec4(p, 1.0)).xyz, uO, uArm);
}
vec3 nrm(vec3 p){ const vec2 k = vec2(1.0, -1.0); float e = 0.0015;
 return normalize(k.xyy * map(p + k.xyy * e).x + k.yyx * map(p + k.yyx * e).x + k.yxy * map(p + k.yxy * e).x + k.xxx * map(p + k.xxx * e).x); }
float shadow(vec3 ro, vec3 rd){ float res = 1.0; float t = 0.02; for (int i = 0; i < 14; i++) { float h = map(ro + rd * t).x; res = min(res, 10.0 * h / t); t += clamp(h, 0.02, 0.25); if (res < 0.01 || t > 3.0) break; } return clamp(res, 0.0, 1.0); }
float ao(vec3 p, vec3 n){ float o = 0.0, s = 1.0; for (int i = 1; i <= 5; i++) { float h = 0.02 + 0.06 * float(i); o += (h - map(p + n * h).x) * s; s *= 0.7; } return clamp(1.0 - 2.2 * o, 0.0, 1.0); }
void main(){
 vec2 p = (vUv * 2.0 - 1.0) * vec2(uRes.x / uRes.y, 1.0);
 vec3 ro = vec3(0.0); vec3 rd = normalize(vec3(p * tan(uFov * 0.5), -1.0));
 float bb = dot(rd, uBound.xyz); float disc = bb * bb - dot(uBound.xyz, uBound.xyz) + uBound.w * uBound.w;
 if (disc < 0.0) discard;
 float t = max(bb - sqrt(disc), 0.5), tEnd = bb + sqrt(disc); vec2 h = vec2(0.0); bool hit = false;
 for (int i = 0; i < 64; i++) { h = map(ro + rd * t); if (h.x < 0.0006 * t) { hit = true; break; } t += h.x; if (t > tEnd) break; }
 if (!hit) discard;
 vec3 pos = ro + rd * t; vec3 n = nrm(pos); vec3 v = -rd;
 vec3 L = normalize(vec3(-0.55, 0.75, 0.35));
 vec3 keyC = vec3(1.0, 0.86, 0.68) * 1.7;
 float ndl = dot(n, L); float sh = 1.0;
 vec3 alb = h.y < 0.5 ? uSkin : (h.y < 1.5 ? uNail : uSleeve);
 if (h.y > 1.5) { alb *= 0.85 + 0.25 * vnoise(pos * 60.0); }
 float wrap = max((ndl + 0.35) / 1.35, 0.0);
 vec3 amb = mix(vec3(0.32, 0.24, 0.2), vec3(0.55, 0.47, 0.42), n.y * 0.5 + 0.5);
 vec3 sss = h.y < 0.5 ? vec3(0.9, 0.3, 0.2) * pow(1.0 - max(ndl, 0.0), 3.0) * 0.12 : vec3(0.0);
 vec3 col = alb * (amb + keyC * 0.55 * wrap) + alb * sss;
 vec3 hv = normalize(L + v);
 col += pow(max(dot(n, hv), 0.0), 40.0) * (h.y < 1.5 ? 0.12 : 0.02);
 float rim = 1.0 - max(dot(n, v), 0.0);
 col += alb * pow(rim, 3.0) * 0.15;
 oCol = vec4(col, 1.0);
 float ze = pos.z * 0.1; gl_FragDepth = 0.01 * (0.5 + 0.5 * ((uNF.y + uNF.x) / (uNF.y - uNF.x) + 2.0 * uNF.y * uNF.x / ((uNF.y - uNF.x) * ze)));
}`;

const FING = [
  { base: [-0.265, 0.03, -0.86] as V3, yaw: -0.09, len: [0.36, 0.22, 0.18], r: 0.088 },
  { base: [-0.09, 0.04, -0.92] as V3, yaw: 0.0, len: [0.4, 0.25, 0.19], r: 0.09 },
  { base: [0.095, 0.03, -0.89] as V3, yaw: 0.07, len: [0.37, 0.23, 0.18], r: 0.086 },
  { base: [0.245, 0.0, -0.8] as V3, yaw: 0.16, len: [0.28, 0.17, 0.15], r: 0.076 },
];

const SHOULDER: V3 = [2.2, -3.4, 0.4];
const ARM_MAX = 5.8;
function clampArm(h: V3, s: V3) {
  const d = Math.hypot(h[0] - s[0], h[1] - s[1], h[2] - s[2]);
  if (d <= ARM_MAX) return;
  const f = ARM_MAX / d;
  for (let i = 0; i < 3; i++) h[i] = s[i] + (h[i] - s[i]) * f;
}
const GRIP = new THREE.Vector3(0.2, -0.25, 0.3);
const PINCH = new THREE.Vector3(0.3, -0.8, -1.2);
const PO = [0.7, 0.9, -1.1];
const PRESS = new THREE.Vector3(0.3, -0.8, -1.2);
const ballM = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0.29, 0.96), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0.96, -0.29));
const BD = [0, 1.2, -Math.PI / 2];
const BP = new THREE.Vector3(0, -0.2, -0.55).applyMatrix4(ballM).negate();
const BALL_R = -0.1, BALL_L = -0.1;
const camE = new THREE.Euler();
const camE2 = new THREE.Euler();
const tgtP = new THREE.Vector3(), tgtS = new THREE.Vector3(), tgtQ = new THREE.Quaternion();

const POSES: Record<string, Pose> = {
  rest: { f: [[0.22, 0.32, 0.2], [0.28, 0.38, 0.24], [0.34, 0.44, 0.28], [0.42, 0.5, 0.32]], t: [0.1, 0.2, 0.2], spread: 1.0 },
  open: { f: [[0.05, 0.08, 0.05], [0.04, 0.06, 0.04], [0.05, 0.07, 0.05], [0.08, 0.1, 0.06]], t: [0.35, 0.1, 0.05], spread: 1.35 },
  hold: { f: [[0.75, 0.85, 0.55], [0.8, 0.9, 0.55], [0.8, 0.9, 0.55], [0.85, 0.9, 0.5]], t: [0.45, 0.35, 0.3], spread: 0.85 },
  pinch: { f: [[0.25, 1.25, 0.85], [0.2, 1.3, 0.85], [0.25, 1.3, 0.85], [0.35, 1.25, 0.8]], t: [-0.5, 0.25, 0.35], spread: 0.75 },
  press: { f: [[0.12, 0.1, 0.06], [0.1, 0.08, 0.05], [0.12, 0.1, 0.06], [0.16, 0.12, 0.08]], t: [0.4, 0.12, 0.06], spread: 1.2 },
  ball: { f: [[0.45, 0.55, 0.4], [0.42, 0.55, 0.4], [0.45, 0.55, 0.4], [0.5, 0.6, 0.42]], t: [0.45, 0.3, 0.25], spread: 1.1 },
  torch: { f: [[1.05, 1.25, 0.8], [1.1, 1.3, 0.8], [1.15, 1.3, 0.8], [1.2, 1.3, 0.75]], t: [0.1, 0.15, 0.1], spread: 0.7 },
  grab: { f: [[1.3, 1.55, 1.0], [1.38, 1.6, 1.05], [1.45, 1.6, 1.05], [1.5, 1.6, 1.0]], t: [-0.15, 0.55, 0.5], spread: 0.55 },
};

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sc = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const nz = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const rot = (v: V3, k: V3, t: number): V3 => {
  const c = Math.cos(t), s = Math.sin(t), d = k[0] * v[0] + k[1] * v[1] + k[2] * v[2], x = cross(k, v);
  return [v[0] * c + x[0] * s + k[0] * d * (1 - c), v[1] * c + x[1] * s + k[1] * d * (1 - c), v[2] * c + x[2] * s + k[2] * d * (1 - c)];
};

const clonePose = (p: Pose): Pose => ({ f: p.f.map((r) => [...r]), t: [...p.t], spread: p.spread });

const lerpPose = (c: Pose, target: Pose, k: number) => {
  for (let f = 0; f < 4; f++) for (let j = 0; j < 3; j++) c.f[f][j] += (target.f[f][j] - c.f[f][j]) * k;
  for (let q = 0; q < 3; q++) c.t[q] += (target.t[q] - c.t[q]) * k;
  c.spread += (target.spread - c.spread) * k;
};

function rig(pose: Pose, A: Float32Array, B: Float32Array, o: number, time: number) {
  const put = (i: number, a: V3, ra: number, b: V3, rb: number) => {
    A.set([a[0], a[1], a[2], ra], (o + i) * 4);
    B.set([b[0], b[1], b[2], rb], (o + i) * 4);
  };
  put(0, [0, 0, -0.06], 0.2, [0, 0.03, -0.66], 0.3);
  put(1, [-0.11, 0, -0.24], 0.13, [-0.21, 0.02, -0.8], 0.13);
  put(2, [0.1, 0, -0.24], 0.12, [0.19, 0, -0.74], 0.115);
  put(3, [-0.12, -0.04, -0.2], 0.13, [-0.25, -0.05, -0.42], 0.12);
  const up: V3 = [0, 1, 0];
  for (let f = 0; f < 4; f++) {
    const F = FING[f], yaw = F.yaw * pose.spread;
    const d = nz([Math.sin(yaw), 0.05, -Math.cos(yaw)]);
    const axis = nz(cross(up, d));
    let p = F.base, r = F.r, acc = 0;
    for (let j = 0; j < 3; j++) {
      acc += pose.f[f][j] + Math.sin(time * 1.3 + f * 0.9 + j) * 0.04;
      const dj = rot(d, axis, acc);
      const q = add(p, sc(dj, F.len[j]));
      const r2 = r * (j === 2 ? 0.96 : 0.95);
      put(4 + f * 3 + j, p, r, q, r2);
      if (j === 2) {
        const dor = rot(up, axis, acc);
        put(18 + f, add(add(q, sc(dj, -0.11)), sc(dor, r2 * 0.52)), r2 * 0.62, add(add(q, sc(dj, -0.015)), sc(dor, r2 * 0.42)), r2 * 0.6);
      }
      p = q;
      r = r2;
    }
  }
  const tb: V3 = [-0.24, -0.08, -0.2];
  const td = rot(nz([-0.58, -0.16, -0.8]), [0, 1, 0], pose.t[0]);
  const tax = nz(cross(td, nz([0.65, -0.55, -0.25])));
  let tr = 0.112, tp = add(tb, sc(td, 0.16)), tacc = 0;
  const tl = [0.26, 0.17];
  for (let k = 0; k < 2; k++) {
    tacc += pose.t[k + 1] + (k === 0 ? 0.1 : 0);
    const dk = rot(td, tax, tacc);
    const tq = add(tp, sc(dk, tl[k]));
    const tr2 = tr * (k ? 0.97 : 0.93);
    put(16 + k, k === 0 ? tb : tp, k === 0 ? 0.11 : tr, tq, tr2);
    if (k === 1) {
      let dorF = nz(cross(tax, dk));
      if (dorF[1] < 0) dorF = sc(dorF, -1);
      put(22, add(add(tq, sc(dk, -0.1)), sc(dorF, tr2 * 0.5)), tr2 * 0.6, add(add(tq, sc(dk, -0.02)), sc(dorF, tr2 * 0.42)), tr2 * 0.58);
    }
    tp = tq;
    tr = tr2;
  }
  put(23, [0, -0.01, 0.02], 0.19, [0, -0.03, 2.0], 0.29);
}

function place(out: Float32Array, offset: number, pos: V3, yaw: number, pitch: number, roll: number, mirror: boolean) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  const mm = (A: number[][], B: number[][]) => A.map((row) => [0, 1, 2].map((j) => row[0] * B[0][j] + row[1] * B[1][j] + row[2] * B[2][j]));
  const R = mm(mm([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], [[1, 0, 0], [0, cp, -sp], [0, sp, cp]]), [[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]]);
  const M = [0, 1, 2].map((i) => [R[0][i], R[1][i], R[2][i]].map((v) => (i === 0 && mirror ? -v : v)));
  const t = M.map((row) => -(row[0] * pos[0] + row[1] * pos[1] + row[2] * pos[2]));
  out.set([M[0][0], M[1][0], M[2][0], 0, M[0][1], M[1][1], M[2][1], 0, M[0][2], M[1][2], M[2][2], 0, t[0], t[1], t[2], 1], offset);
}

const srgb = (hex: string) => new THREE.Vector3(...[1, 3, 5].map((i) => Math.pow(parseInt(hex.slice(i, i + 2), 16) / 255, 2.2)));

export default function Hands({ skin = "#f6c9a6", sleeve = "#f2b63c" }: { skin?: string; sleeve?: string }) {
  const size = useThree((s) => s.size);
  const mesh = useRef<THREE.Mesh>(null);
  const mesh2 = useRef<THREE.Mesh>(null);
  const raise = useRef(0);
  const holdUntil = useRef(0);
  const camera = useThree((s) => s.camera);
  const knob = useRef(new THREE.Vector3());
  const hs = useRef(0);
  const tcarry = useRef(0);

  const { material, material2, W2, A, B, W, cur, sm } = useMemo(() => {
    const A = new Float32Array(48 * 4);
    const B = new Float32Array(48 * 4);
    const W = new Float32Array(32);
    const material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: VS,
      fragmentShader: FS,
      depthTest: true,
      depthWrite: true,
      depthFunc: THREE.LessEqualDepth,
      transparent: true,
      uniforms: {
        uRes: { value: new THREE.Vector2(1, 1) },
        uFov: { value: 1.0 },
        uNF: { value: new THREE.Vector2(0.03, 60) },
        uW2L: { value: W },
        uArm: { value: new THREE.Vector4(0, 0, 1, 3) },
        uO: { value: 0 },
        uBound: { value: new THREE.Vector4(0, 0, -2, 2.6) },
        uA: { value: A },
        uB: { value: B },
        uSkin: { value: srgb(skin) },
        uSleeve: { value: srgb(sleeve) },
        uNail: { value: srgb("#ffe3dc") },
      },
    });
    const material2 = material.clone();
    const W2 = new Float32Array(32);
    material2.uniforms.uA.value = A;
    material2.uniforms.uB.value = B;
    material2.uniforms.uW2L.value = W2;
    material2.uniforms.uO.value = N;
    return { material, material2, W2, A, B, W, cur: [clonePose(POSES.rest), clonePose(POSES.rest)], sm: [0, 0] };
  }, [skin, sleeve]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const k = 1 - Math.exp(-dt * 9);
    if (game.grab) holdUntil.current = t + 0.7;
    const dp = (performance.now() - game.busyStart) / game.busyDur;
    const door = dp >= 0 && dp < 1;
    hs.current += ((game.holding ? 1 : 0) - hs.current) * (1 - Math.exp(-dt * 8));
    const two = hs.current;
    const carry = game.carry && !door && !game.holding;
    const pk = carry ? 9 : (performance.now() - game.pocket) / 420;
    const up = game.menu < 0.5 && game.mini !== "space" && game.mini !== "fight" && (door || carry || game.holding || (pk < 1.6 ? pk < 1 : game.grab || t < holdUntil.current || performance.now() - game.poke < 700));
    if (!up && pk < 1.6) raise.current = 0;
    raise.current += ((up ? 1 : 0) - raise.current) * (1 - Math.exp(-dt * (up ? 10 : 4)));
    const r = raise.current;
    if (mesh.current) mesh.current.visible = r > 0.01;
    if (mesh2.current) mesh2.current.visible = r > 0.01 && two > 0.01;
    if (r <= 0.01) return;
    const PP = game.press ? PRESS : game.ball ? BP : PINCH;
    const hpose = game.press ? POSES.press : game.ball ? POSES.ball : game.mini === "fish" ? POSES.torch : POSES.pinch;
    lerpPose(cur[1], game.holding ? hpose : POSES.rest, k);
    lerpPose(cur[0], door && (dp < 0.15 || dp > game.rel) ? POSES.open : game.holding ? hpose : carry ? (POSES[game.carryKind] ?? POSES.pinch) : door ? POSES.hold : pk < 1 && pk > 0.2 ? POSES.pinch : up ? POSES.grab : POSES.rest, door ? 1 - Math.exp(-dt * 16) : k);
    const S = THREE.MathUtils.smoothstep;
    const rel = game.rel;
    const reach = door ? S(dp, 0, 0.14) * (1 - S(dp, rel, rel + 0.13)) : 0;
    const hold = Math.max(door ? S(dp, 0.15, 0.19) * (1 - S(dp, rel - 0.02, rel + 0.06)) : 0, two);
    const kc = camera.worldToLocal(knob.current.copy(game.handle));
    const kt = kc.multiplyScalar(10).add(game.holding ? PP : GRIP);
    if (game.holding && game.ball && !game.press) kt.y += BALL_R;
    const ks = 1 - Math.exp(-dt * 6);
    sm[0] += (game.look[0] - sm[0]) * ks;
    sm[1] += (game.look[1] - sm[1]) * ks;

    const walk = Math.min(game.speed / 2.6, 1);
    const bx = Math.sin(game.bob) * 0.04 * walk;
    const by = -Math.abs(Math.cos(game.bob)) * 0.05 * walk;
    const sway = Math.sin(t * 0.8) * 0.015;
    const ease = r * r * (3 - 2 * r);

    rig(cur[0], A, B, 0, t);
    rig(cur[1], A, B, N, t);
    const hp: V3 = [1.4 * (0.72 - sm[0] * 0.12 + sway + bx), 1.4 * (-3.6 + ease * 2.62 + sm[1] * 0.08 + by), 1.4 * (-2.1 - ease * 0.15)];
    const gw = Math.max(reach, hold);
    hp[0] += (kt.x - hp[0]) * gw; hp[1] += (kt.y - hp[1]) * gw; hp[2] += (kt.z - hp[2]) * gw;
    clampArm(hp, SHOULDER);
    const pz = two;
    const D = game.press ? [0, 0.2 - camE.setFromQuaternion(camera.quaternion, "YXZ").x, 0] : game.ball ? BD : PO;
    let hy = (-0.25 - sm[0] * 0.08 + 0.1 * gw) * (1 - pz) + D[0] * pz, hpi = (0.85 - 0.4 * gw) * (1 - pz) + D[1] * pz, hro = (-0.3 + sway + 0.2 * gw) * (1 - pz) + D[2] * pz;
    tcarry.current += ((carry ? 1 : 0) - tcarry.current) * (1 - Math.exp(-dt * 12));
    if (tcarry.current > 0.001) {
      const w = tcarry.current;
      game.handLocal.decompose(tgtP, tgtQ, tgtS);
      const e = camE2.setFromQuaternion(tgtQ, "YXZ");
      hy += (e.y - hy) * w; hpi += (e.x - hpi) * w; hro += (e.z - hro) * w;
      hp[0] += (tgtP.x - hp[0]) * w; hp[1] += (tgtP.y - hp[1]) * w; hp[2] += (tgtP.z - hp[2]) * w;
    }
    if (pk < 1) { const d = S(pk, 0.3, 0.9); hp[0] += d * 1.5; hp[1] -= d * 7; hp[2] += d * 1.5; hpi -= d * 0.6; }
    place(W, 0, hp, hy, hpi, hro, false);
    game.handW.fromArray(W).invert();
    const lx = W[0] * SHOULDER[0] + W[4] * SHOULDER[1] + W[8] * SHOULDER[2] + W[12];
    const ly = W[1] * SHOULDER[0] + W[5] * SHOULDER[1] + W[9] * SHOULDER[2] + W[13];
    const lz = W[2] * SHOULDER[0] + W[6] * SHOULDER[1] + W[10] * SHOULDER[2] + W[14];
    const al = Math.hypot(lx, ly, lz);
    material.uniforms.uArm.value.set(lx / al, ly / al, lz / al, al);
    B.set([lx, ly, lz, 0.32], 23 * 4);
    const half = Math.hypot(hp[0] - SHOULDER[0], hp[1] - SHOULDER[1], hp[2] - SHOULDER[2]) / 2;
    material.uniforms.uBound.value.set((hp[0] + SHOULDER[0]) / 2, (hp[1] + SHOULDER[1]) / 2, (hp[2] + SHOULDER[2]) / 2, half + 1.9);
    if (two > 0.01) {
      const kl = camera.worldToLocal(knob.current.copy(game.gripL)).multiplyScalar(10);
      const bl = game.ball && !game.press ? BALL_L : 0;
      const hl: V3 = [-1.0 + (kl.x - PP.x + 1.0) * two, -4.5 + (kl.y + PP.y + bl + 4.5) * two, -2.1 + (kl.z + PP.z + 2.1) * two];
      const S2: V3 = [-SHOULDER[0], SHOULDER[1], SHOULDER[2]];
      clampArm(hl, S2);
      place(W2, 0, hl, -(-0.25 + (D[0] + 0.25) * two), 0.85 + (D[1] - 0.85) * two, -(-0.3 + (D[2] + 0.3) * two), true);
      const mx = W2[0] * S2[0] + W2[4] * S2[1] + W2[8] * S2[2] + W2[12];
      const my = W2[1] * S2[0] + W2[5] * S2[1] + W2[9] * S2[2] + W2[13];
      const mz = W2[2] * S2[0] + W2[6] * S2[1] + W2[10] * S2[2] + W2[14];
      const ml = Math.hypot(mx, my, mz);
      material2.uniforms.uArm.value.set(mx / ml, my / ml, mz / ml, ml);
      B.set([mx, my, mz, 0.32], (N + 23) * 4);
      const h2 = Math.hypot(hl[0] - S2[0], hl[1] - S2[1], hl[2] - S2[2]) / 2;
      material2.uniforms.uBound.value.set((hl[0] + S2[0]) / 2, (hl[1] + S2[1]) / 2, (hl[2] + S2[2]) / 2, h2 + 1.9);
      material2.uniforms.uRes.value.set(size.width, size.height);
    }
    material.uniforms.uRes.value.set(size.width, size.height);
    material.uniforms.uFov.value = material2.uniforms.uFov.value = THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov);
    material.uniforms.uNF.value.set((camera as THREE.PerspectiveCamera).near, (camera as THREE.PerspectiveCamera).far);
    material2.uniforms.uNF.value.copy(material.uniforms.uNF.value);
  });

  return (
    <>
    <mesh ref={mesh} visible={false} frustumCulled={false} renderOrder={1000} material={material}>
      <planeGeometry args={[2, 2]} />
    </mesh>
    <mesh ref={mesh2} visible={false} frustumCulled={false} renderOrder={1001} material={material2}>
      <planeGeometry args={[2, 2]} />
    </mesh>
    </>
  );
}
