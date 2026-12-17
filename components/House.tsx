"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { buildHouse, K, planX, planZ } from "@/lib/buildHouse";
import { CHILD, game } from "@/lib/game";
import { bark, barkSerie, voice } from "@/lib/voice";
import { loop, sfx, sfxPick, doorSfx } from "@/lib/sfx";

type Door = {
  group: THREE.Group;
  open: number;
  closed: number;
  target: number;
  len: number;
  mid: THREE.Vector3;
  openedAt: number;
  levers: THREE.Group[];
  lever?: THREE.Group;
  pending?: number;
  openAt?: number;
  lock?: string;
  shake?: number;
  idx: number[];
};

type Drawer = { knob: THREE.Object3D; ang?: number; at?: number; group: THREE.Group; out?: THREE.Vector3; t: number; target: number; mid: THREE.Vector3; closed: number; idx: number[] };

type HouseCtx = { doors: Door[]; drawers: Drawer[]; stool: THREE.Group; hemi: THREE.HemisphereLight; mobile: THREE.Group; kennel: { eyes: THREE.Sprite[]; grr: THREE.Sprite[]; root: THREE.Group; near: number }; fridge: { low: THREE.Object3D; high: THREE.Object3D }; vase: { mesh: THREE.Mesh; shards: THREE.Mesh[]; label: THREE.Mesh; bowl: THREE.Object3D }; mice: THREE.Group[]; mouseHole: { p: THREE.Vector3; fam: THREE.Group[]; food: THREE.Group; runner: THREE.Group; beam: THREE.Mesh; spotHead: THREE.Mesh }; keys: { id: string; g: THREE.Group }[]; vac: THREE.Group; astro: THREE.Group; robot: THREE.Group; evil: THREE.Group; wallClock: (t: string) => void; helm: THREE.Group; lego: (px: number, py: number, h: number, col: number, ry: number) => THREE.Group; dispose: () => void };

export const ROOMS: [number, number[][]][] = [
  [3, [[392, 78, 991, 506], [392, 506, 779, 604]]],
  [4, [[991, 78, 1281, 306]]],
  [5, [[991, 306, 1281, 511]]],
  [6, [[88, 251, 392, 511]]],
  [7, [[78, 78, 392, 251]]],
];
export const CELLAR = 8;
const LINKS: [number, number, number][] = [[3, 7, 1], [3, 4, 2], [3, 5, 3], [3, 6, 4], [7, CELLAR, -1]];
const px = (x: number) => x / K + 690, pz = (z: number) => z / K + 300;
const roomOf = (b: THREE.Box3) => {
  if (b.max.y < -0.2) return CELLAR;
  if (b.min.y < -0.3) return 0;
  const x0 = px(b.min.x), x1 = px(b.max.x), z0 = pz(b.min.z), z1 = pz(b.max.z);
  for (const [id, rs] of ROOMS) for (const r of rs) if (x0 >= r[0] + 6 && x1 <= r[2] - 6 && z0 >= r[1] + 6 && z1 <= r[3] - 6) return id;
  return 0;
};
export const roomAt = (p: THREE.Vector3) => {
  if (p.y < -0.5) return CELLAR;
  const x = px(p.x), z = pz(p.z);
  for (const [id, rs] of ROOMS) for (const r of rs) if (x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]) return id;
  return 0;
};
const roomBox = new THREE.Box3();
const shineT = { value: 0 };
const shineOn = { value: 1 };
const shineShards = { value: 0 };
const shineGlue = { value: 0 };
const shineVac = { value: 1 };
const EVIL = new THREE.Vector3();
const shineClone = (src: THREE.Material, k: { value: number }) => {
  const m = src.clone();
  const prev = src.onBeforeCompile, prevKey = src.customProgramCacheKey.bind(src);
  m.onBeforeCompile = (sh, r) => {
    prev.call(src, sh, r);
    sh.uniforms.uShineT = shineT;
    sh.uniforms.uShineK = k;
    sh.vertexShader = "varying vec3 vShineW;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\nvShineW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = "uniform float uShineT;\nuniform float uShineK;\nvarying vec3 vShineW;\n" + sh.fragmentShader.replace("#include <dithering_fragment>", "float shS = fract(dot(vShineW, vec3(1.4, 2.2, 0.9)) - uShineT * 0.55);\nfloat shB = smoothstep(0.0, 0.06, shS) * (1.0 - smoothstep(0.06, 0.16, shS));\ngl_FragColor.rgb += vec3(1.0, 0.96, 0.85) * shB * 1.3 * uShineK;\n#include <dithering_fragment>");
  };
  m.customProgramCacheKey = () => prevKey() + "|shine";
  return m;
};
const relayer = (o: THREE.Object3D) => {
  const m = o as THREE.Mesh;
  if (!m.isMesh || (m.layers.mask !== 1 && m.layers.mask !== 4)) return;
  if ((m as THREE.InstancedMesh).isInstancedMesh) { const im = m as THREE.InstancedMesh; if (!im.boundingBox) im.computeBoundingBox(); roomBox.copy(im.boundingBox!); }
  else { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); roomBox.copy(m.geometry.boundingBox!); }
  const r = roomOf(roomBox.applyMatrix4(m.matrixWorld));
  if (r) m.layers.set(r);
};

function mergeStatic(roots: THREE.Object3D[], skip: Set<THREE.Object3D>) {
  const buckets = new Map<string, { mat: THREE.Material; mesh: THREE.Mesh; room: number; geos: THREE.BufferGeometry[] }>();
  roots.forEach((root) =>
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      const mat = m.material as THREE.Material;
      if (!m.isMesh || !m.visible || skip.has(m) || Array.isArray(mat) || mat instanceof THREE.ShaderMaterial) return;
      if ((m as THREE.InstancedMesh).isInstancedMesh || Object.keys(m.geometry.morphAttributes).length || mat.vertexColors) return;
      let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      const n = g.attributes.position.count;
      const out = new THREE.BufferGeometry();
      out.setAttribute("position", g.attributes.position);
      if (!g.attributes.normal) g.computeVertexNormals();
      out.setAttribute("normal", g.attributes.normal);
      out.setAttribute("uv", g.attributes.uv ?? new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      out.applyMatrix4(m.matrixWorld);
      g = out;
      g.computeBoundingBox();
      const room = m.layers.mask === 1 || m.layers.mask === 4 ? roomOf(g.boundingBox!) : 0;
      const key = `${mat.uuid}|${m.layers.mask}|${m.castShadow}|${m.receiveShadow}|${room}`;
      const b = buckets.get(key) ?? { mat, mesh: m, room, geos: [] };
      b.geos.push(g);
      buckets.set(key, b);
      m.visible = false;
      m.userData.frozen = true;
    }),
  );
  const group = new THREE.Group();
  buckets.forEach(({ mat, mesh, room, geos }) => {
    const merged = new THREE.Mesh(mergeGeometries(geos), mat);
    merged.castShadow = mesh.castShadow;
    merged.receiveShadow = mesh.receiveShadow;
    merged.layers.mask = mesh.layers.mask;
    if (room) merged.layers.set(room);
    merged.matrixAutoUpdate = false;
    group.add(merged);
    geos.forEach((g) => g.dispose());
  });
  return group;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const REACH = 1.4;
const ARM = 0.55;
const SEATS = [
  { x: planX(598), z: planZ(321), L: 0.85, D: 0.38, sit: 0.05 },
  { x: planX(1224), z: planZ(162), L: 0.8, D: 0.6, sit: -0.35 },
  { x: planX(1218), z: planZ(405), L: 0.85, D: 0.66, sit: -0.4 },
  { x: planX(300), z: planZ(282) + 0.08, L: 0.22, D: 0.2, sit: 0, wc: true },
].map((q) => ({ ...q, box: new THREE.Box3(new THREE.Vector3(q.x - q.D, 0.06, q.z - q.L), new THREE.Vector3(q.x + q.D, 0.85, q.z + q.L)) }));
let seatI = 0;
let clockM = 0;
let alarmed = false;
const vo = { kNear: false, bNear: false, room: 0, block: 0, deep: false, bark: 0 };
const sndT = new WeakMap<object, number>(), shut = new WeakSet<object>();
let amb: { cave: ReturnType<typeof loop>; vac: ReturnType<typeof loop>; oven: ReturnType<typeof loop> } | null = null;
const voShard = () => {
  const n = game.shards;
  if (n === 1) voice.play("VO-04", "high");
  else if (n === 5) voice.play("VO-05", "high");
  else if (n === 10) voice.play("VO-11", "high");
  else if (n === 14) voice.play("VO-12", "high");
  else if (n >= 15) voice.play(game.keys.includes("glue") ? "VO-13b" : "VO-13a", "high");
  else voice.random(["VO-10a", "VO-10b", "VO-10c"], "high");
};
const voKey = (id: string) => {
  if (id === "torch") voice.play(voice.has("cave") ? "VO-65a" : "VO-65b", "high");
  else if (id === "rod") voice.play(voice.has("bath") ? "VO-106b" : "VO-106a", "high");
  else if (id === "cheese") voice.play("VO-51", "high");
  else if (id === "parents") voice.play("VO-47", "high");
};
const vaseBox = new THREE.Box3();
const shadowDirty = { v: false, n: 0 };
const ashMat = new THREE.MeshStandardMaterial({ color: 0x625e5a, roughness: 1 });
const shineAsh = { value: 1 };
const ashShine = shineClone(ashMat, shineAsh);
const hudCam = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
const invScene = new THREE.Scene(), invCam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
let invQuad: THREE.Mesh | null = null;
const invU = { invMap: { value: null as THREE.Texture | null }, invRect: { value: new THREE.Vector4() }, cutY: { value: 0 } };
const invClip = (mt: THREE.Material, on: number) => {
  mt.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, invU, { clipOn: { value: on } });
    sh.fragmentShader = "uniform sampler2D invMap; uniform vec4 invRect; uniform float cutY; uniform float clipOn;\n" + sh.fragmentShader.replace("void main() {", "void main() {\n  vec2 iuv = (gl_FragCoord.xy - invRect.xy) / invRect.zw;\n  if (clipOn > 0.5 && gl_FragCoord.y < cutY && (iuv.x < 0.0 || iuv.x > 1.0 || iuv.y < 0.0 || texture2D(invMap, iuv).a < 0.3)) discard;");
  };
};
const invBoxes = () => {
  const svg = document.querySelector("svg.inv");
  if (!svg) return null;
  const c = svg.cloneNode(true) as SVGElement;
  c.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  c.setAttribute("width", "1401");
  c.setAttribute("height", "438");
  c.querySelectorAll("path").forEach((p) => { p.setAttribute("fill", "#080808"); p.setAttribute("fill-opacity", "0.6"); });
  const img = new Image();
  const tex = new THREE.Texture(img);
  tex.colorSpace = THREE.SRGBColorSpace;
  img.onload = () => { tex.needsUpdate = true; };
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(c));
  (svg as SVGElement).style.display = "none";
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  invScene.add(m);
  return m;
};
const floorO = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const lookM = new THREE.Matrix4();
const ease = (x: number) => { const k = THREE.MathUtils.clamp(x, 0, 1); return k * k * (3 - 2 * k); };
const hud = new THREE.Scene();
const flatQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0.7, 0));
const dirL = new THREE.DirectionalLight(0xffffff, 2.2);
let dot: THREE.Texture | null = null;
const dotTex = () => {
  if (dot) return dot;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const g = cv.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.5, "rgba(255,255,255,0.8)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  dot = new THREE.CanvasTexture(cv);
  return dot;
};
const sofaMid = new THREE.Vector3();
const DOWN = new THREE.Vector3(0, -1, 0);
const tmpV = new THREE.Vector3(), runF = new THREE.Vector3();
const LEGO = new THREE.Vector3(planX(1046), 0.1, planZ(150)), ASTRO = new THREE.Vector3(planX(1122), 0.2, planZ(234)), kennelP = new THREE.Vector3();
const fishUp = new THREE.Vector3(0, 1, 0), fishTip = new THREE.Vector3(), fishDir = new THREE.Vector3(), fishBase = new THREE.Vector3();
const TUB = new THREE.Vector3(planX(185), 0.2, planZ(462));
const MHOLE = new THREE.Vector3(planX(350), -2.58, planZ(491)), MCAM = new THREE.Vector3(planX(338), -1.84, planZ(345));
const MRUN = [[272, 486], [346, 486], [350, 496], [350, 507]].map((p) => new THREE.Vector3(planX(p[0]), -2.68, planZ(p[1])));
const MLA = new THREE.Vector3(planX(350), -2.56, planZ(491) - 0.3), MLL = new THREE.Vector3(planX(350), -2.54, planZ(491) + 0.06), MLT = new THREE.Vector3(planX(350), -2.64, planZ(514));
const LS = 1.6, ST = 0.016 * LS, LSLOTS = [[4, 0, 0], [8, 0, 0], [12, 0, 0], [1, 0, Math.PI / 2], [15, 0, Math.PI / 2]];
const legoPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), legoNdc = new THREE.Vector2(), legoP = new THREE.Vector3(), legoRay = new THREE.Raycaster(), legoE = new THREE.Euler();
const heldQ = new THREE.Quaternion(), gripW = new THREE.Vector3(), FWD = new THREE.Vector3(0, 0, -1), HOLE = new THREE.Vector3(0, 0.019, -0.0375);
const dropV = new THREE.Vector3(), vacG = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
const FIST = new THREE.Vector3(0, -0.26, -0.57), gripX = new THREE.Vector3(), gripZ = new THREE.Vector3();
const gripHand = (out: THREE.Matrix4, thumb: THREE.Vector3, back: THREE.Vector3, at: THREE.Vector3) => {
  thumb.normalize();
  back.addScaledVector(thumb, -back.dot(thumb)).normalize();
  gripX.copy(thumb).negate();
  gripZ.crossVectors(gripX, back);
  out.makeBasis(gripX, back, gripZ);
  const f = FIST.clone().applyMatrix4(out);
  out.setPosition(at.x * 10 - f.x, at.y * 10 - f.y, at.z * 10 - f.z);
};
const heldM = new THREE.Matrix4(), heldS = new THREE.Matrix4(), heldIt = new THREE.Matrix4(), heldE = new THREE.Euler();
const hBx = new THREE.Vector3(), hBy = new THREE.Vector3();

export default function House() {
  const { gl, scene, camera } = useThree();
  const ctx = useRef<HouseCtx | null>(null);
  const active = useRef<Door | null>(null);
  const activeDrawer = useRef<Drawer | null>(null);
  const stool = useRef({ pending: 0, heldAt: 0, sv: 0, box: new THREE.Box3(), held: false, idx: [] as number[], meshes: [] as THREE.Object3D[], dist: 0.5, ang: 0, mid: new THREE.Vector3(), closed: 0 });
  const waiting = useRef<{ d: Door; since: number } | null>(null);
  const pendDrawer = useRef<{ d: Drawer; since: number } | null>(null);
  const floorAt = (x: number, z: number, from = 0.5) => {
    let y = 0.062;
    for (const b of game.boxes) if (b.max.y <= from && b.max.y > y && x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z) y = b.max.y + 0.002;
    return y;
  };
  const hudIcon = useRef<THREE.Mesh | null>(null);
  const keysRef = useRef<{ id: string; g: THREE.Group }[]>([]);
  const sunRef = useRef<THREE.DirectionalLight | null>(null);
  const torchRef = useRef<{ g: THREE.Group; light: THREE.SpotLight } | null>(null);
  const mouseMode = useRef(false);
  useFrame(({ clock }) => {
    shineT.value = clock.elapsedTime;
    shineShards.value = cineRef.current.done ? 1 : 0;
    shineVac.value = vacRef.current.held ? 0 : 1;
    shineAsh.value = vacRef.current.held ? 0.4 : 1;
  });
  const roomMask = useRef(-1);
  const lastRoom = useRef(0);
  useFrame(({ camera }) => {
    const sun = sunRef.current, c = ctx.current;
    if (!sun || !c) return;
    const detected = roomAt(camera.position);
    if (detected) lastRoom.current = detected;
    const here = detected || lastRoom.current;
    let vis = 0;
    if (!here) vis = 0x1f8;
    else {
      vis = 1 << here;
      for (let grow = true; grow; ) {
        grow = false;
        for (const [a, b, di] of LINKS) {
          const d = di >= 0 ? c.doors[di] : null;
          const open = !d || d.target !== d.closed || Math.abs(wrap(d.group.rotation.y - d.closed)) > 0.01 || d.shake !== undefined;
          if (!open) continue;
          if (vis & (1 << a) && !(vis & (1 << b))) { vis |= 1 << b; grow = true; }
          if (vis & (1 << b) && !(vis & (1 << a))) { vis |= 1 << a; grow = true; }
        }
      }
    }
    if (vis === roomMask.current) return;
    roomMask.current = vis;
    for (let l = 3; l <= CELLAR; l++) {
      const on = !!(vis & (1 << l));
      camera.layers[on ? "enable" : "disable"](l);
      sun.shadow.camera.layers[on ? "enable" : "disable"](l);
    }
    gl.shadowMap.needsUpdate = true;
  });
  const unlock = useRef<{ d: Door; k: THREE.Group; t0: number; sd: number } | null>(null);
  useFrame((state, delta) => {
    const ic = hudIcon.current;
    if (ic) ic.visible = game.shardsPlaced;
    if (!ic || game.menu > 0.5 || !game.started || game.cine) return;
    const { width: w, height: h } = state.size;
    hudCam.aspect = w / h;
    hudCam.updateProjectionMatrix();
    ic.position.set(1 - (2 * 152) / w, -1 + (2 * 144) / h, 0.5).unproject(hudCam).normalize().multiplyScalar(0.25);
    ic.quaternion.identity();
    const tt = state.clock.elapsedTime;
    ic.rotateZ(-0.38);
    ic.rotateY(-(ic.userData.mid as number) + Math.sin(tt * 0.8) * 0.15);
    ic.scale.setScalar(((36 / h) * 2 * 0.25 * Math.tan((15 * Math.PI) / 180) * 0.5) / ic.geometry.boundingSphere!.radius);
    dirL.position.set(0.3, 1, 0.5).add(ic.position);
    dirL.target.position.copy(ic.position);
    dirL.target.updateMatrixWorld();
    for (const k of keysRef.current) {
      const hk = k.g.userData.hud as THREE.Group, i = game.keys.indexOf(k.id);
      if (k.id === "torch") {
        hk.visible = game.headlamp;
        if (!hk.visible) continue;
        hk.position.set((2 * 64) / w - 1, 1 - (2 * 56) / h, 0.5).unproject(hudCam).normalize().multiplyScalar(0.25);
        hk.quaternion.identity();
        hk.rotateX(0.75);
        hk.rotateY(tt * 0.7);
        hk.scale.setScalar((80 / h) * 2 * 0.25 * Math.tan((15 * Math.PI) / 180) / 0.15);
        continue;
      }
      hk.visible = i >= 0 && i < 3;
      if (!hk.visible) continue;
      const px = (i === game.hand ? 150 : 128) * (k.id === "cheese" ? 0.6 : /^(parents|kids|bath|front)$/.test(k.id) ? 0.7 : 1);
      hk.position.set((2 * (w - 320 + [50, 150, 250][i])) / w - 1, -1 + (2 * (56 + (px - 58) * 0.22)) / h, 0.5).unproject(hudCam).normalize().multiplyScalar(0.25);
      hk.quaternion.identity();
      const wob = k.id === "cheese" ? 0 : 1;
      hk.rotateZ(-0.7 + Math.sin(tt * 0.9 + i) * 0.06 * wob);
      hk.rotateY(Math.sin(tt * 0.6 + i) * 0.25 * wob);
      if (k.id === "bone") hk.rotateX(0.55).rotateY(0.35);
      if (k.id === "cheese") hk.rotateX(0.5).rotateY(0.6);
      hk.translateY((k.g.userData.hy as number) * hk.scale.x);
      hk.scale.setScalar((px / h) * 2 * 0.25 * Math.tan((15 * Math.PI) / 180) / (k.g.userData.size as number));
    }
    gl.autoClear = false;
    invQuad ??= invBoxes();
    if (invQuad) {
      const iw = 300, ih = (300 * 438) / 1401;
      invCam.right = w; invCam.top = h; invCam.updateProjectionMatrix();
      invQuad.scale.set(iw, ih, 1);
      invQuad.position.set(w - 20 - iw / 2, 20 + ih / 2, 0);
      invU.invMap.value = (invQuad.material as THREE.MeshBasicMaterial).map;
      invU.invRect.value.set(w - 20 - iw, 20, iw, ih);
      invU.cutY.value = 20 + ih * 0.72;
      gl.render(invScene, invCam);
    }
    gl.clearDepth();
    gl.render(hud, hudCam);
    gl.autoClear = true;
  }, 3);
  const safeRef = useRef(new THREE.Vector3());
  const backRef = useRef({ on: false, t0: 0 });
  const cineRef = useRef({
    on: false, done: false, t: 0, vo1: false, vo2: false, drib: 0, hitT: -1, kicked: false, held: true, shot: false, pan: 0, endT: -1, placed: false, cam: true, step: 0, run: null as THREE.CatmullRomCurve3 | null, W: new THREE.Vector3(), lk: new THREE.Vector3(), fly1: null as null | { t0: number; T: number; p0: THREE.Vector3; v0: THREE.Vector3 },
    ball: new THREE.Mesh(new THREE.SphereGeometry(0.11, 32, 20), new THREE.MeshStandardMaterial({ color: 0xd9473a, roughness: 0.4 })),
    bv: new THREE.Vector3(), pf: new THREE.Vector3(), sPos: new THREE.Vector3(), sQuat: new THREE.Quaternion(), look: new THREE.Vector3(), P0: new THREE.Vector3(), F: new THREE.Vector3(), fwd: new THREE.Vector3(), right: new THREE.Vector3(),
    mice: [] as { g: THREE.Group; home: THREE.Vector3; homeR: number; path: { p: THREE.Vector3; sh?: THREE.Mesh }[]; i: number; n: number; done: boolean }[],
  });
  const vacRef = useRef({ held: false, run: 0, ph: 0, ash: 1 });
  const fedRef = useRef(false);
  const miceRef = useRef({ cine: 0, t: 0, end: -1, look: -1, out: -1, fed: false, i: 1, s0: new THREE.Vector3(), q0: new THREE.Quaternion(), q: new THREE.Quaternion(), aim: new THREE.Vector3() });
  const legoRef = useRef({ on: false, done: false, bricks: [] as THREE.Group[], ghosts: [] as THREE.LineSegments[], slot: [] as number[], at: [] as number[], o: new THREE.Vector3(), yaw: 0, drag: -1, snap: -1, q: new THREE.Quaternion(), bone: null as THREE.Group | null });
  const slotPos = (k: number, out: THREE.Vector3) => {
    const lr = legoRef.current, x = (LSLOTS[k][0] - 8) * ST, z = LSLOTS[k][1] * ST, cy = Math.cos(lr.yaw), sy = Math.sin(lr.yaw);
    return out.set(lr.o.x + x * cy + z * sy, lr.o.y, lr.o.z - x * sy + z * cy);
  };
  const fishRef = useRef({ on: false, done: false, hook: new THREE.Group(), aim: new THREE.Vector3(), sh: null as THREE.Mesh | null, lift: -1, dip: -1, cam: 0 });
  const legoZoom = (fov: number, dt: number) => {
    const pc = camera as THREE.PerspectiveCamera;
    if (Math.abs(pc.fov - fov) < 0.01) return;
    pc.fov += (fov - pc.fov) * (1 - Math.exp(-dt * 5));
    if (Math.abs(pc.fov - fov) < 0.05) pc.fov = fov;
    pc.updateProjectionMatrix();
  };
  const pocketRef = useRef({ o: null as THREE.Object3D | null, p0: new THREE.Vector3() });
  const endPocket = (o: THREE.Object3D) => {
    o.visible = false;
    o.userData.pk = false;
    o.traverse((n) => { if (n.userData.shineMat) (n as THREE.Mesh).material = n.userData.shineMat; });
    if (!o.userData.keyId) o.position.y = -10;
    pocketRef.current.o = null;
  };
  const vaseSim = useRef({ state: 0, t: 0, spin: 0, dir: new THREE.Vector3(), axis: new THREE.Vector3(), vel: new THREE.Vector3(), lab: null as null | { v: THREE.Vector3; w: THREE.Vector3; q: THREE.Quaternion; rest: number }, mound: null as null | THREE.Mesh, ash: null as null | { grains: { pts: THREE.Points; vel: Float32Array }; dust: { pts: THREE.Points; vel: Float32Array }; pile: THREE.Mesh; t: number; y: number } });
  const tools = useRef({ ray: new THREE.Raycaster(), dir: new THREE.Vector3(), doorMeshes: [] as THREE.Object3D[], hitMeshes: [] as THREE.Object3D[] });

  useLayoutEffect(() => {
    const before = new Set(scene.children);
    const c = buildHouse(gl, scene, camera) as unknown as HouseCtx;
    ctx.current = c;
    const added = scene.children.filter((o) => !before.has(o));
    game.colliders = [];
    scene.updateMatrixWorld(true);
    added.forEach((root) =>
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && !m.userData.noCollide && !(m.material instanceof THREE.ShaderMaterial)) game.colliders.push(m);
      }),
    );
    game.boxes = game.colliders.map((o) => new THREE.Box3().setFromObject(o));
    game.fridge = c.fridge;
    tools.current.doorMeshes = [];
    c.doors.forEach((d) => {
      d.openedAt = 0;
      d.idx = [];
      d.group.traverse((o) => {
        const i = game.colliders.indexOf(o);
        if (i >= 0) d.idx.push(i);
        if ((o as THREE.Mesh).isMesh) {
          o.userData.door = d;
          tools.current.doorMeshes.push(o);
        }
      });
    });
    const drawerMeshes: THREE.Object3D[] = [];
    c.drawers.forEach((d) => {
      d.idx = [];
      d.group.traverse((o) => {
        const i = game.colliders.indexOf(o);
        if (i >= 0) d.idx.push(i);
        if ((o as THREE.Mesh).isMesh && !o.userData.noDrawer) {
          o.userData.drawer = d;
          drawerMeshes.push(o);
        }
      });
    });
    const st = stool.current;
    st.idx = [];
    st.meshes = [];
    c.stool.traverse((o) => {
      const i = game.colliders.indexOf(o);
      if (i >= 0) st.idx.push(i);
      if ((o as THREE.Mesh).isMesh) {
        o.userData.stool = true;
        st.meshes.push(o);
      }
    });
    c.vase.mesh.userData.vase = true;
    const vacMeshes: THREE.Object3D[] = [];
    c.vac.traverse((o) => { if ((o as THREE.Mesh).isMesh) vacMeshes.push(o); });
    tools.current.hitMeshes = [...tools.current.doorMeshes, ...drawerMeshes, ...st.meshes, c.vase.mesh, ...vacMeshes];
    const skip = new Set(tools.current.hitMeshes);
    c.vase.shards.forEach((o) => { skip.add(o); o.geometry.computeBoundingSphere(); });
    const icon = new THREE.Mesh(c.vase.shards[6].geometry, c.vase.mesh.material);
    icon.userData.mid = c.vase.shards[6].userData.mid;
    icon.visible = false;
    icon.geometry.computeBoundingSphere();
    hud.clear();
    hud.add(icon, new THREE.AmbientLight(0xffffff, 1.4), dirL);
    hudIcon.current = icon;
    keysRef.current = c.keys;
    c.keys.forEach((k) => {
      const hk = k.g.clone();
      hk.visible = false;
      hk.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { const mt = (m.material as THREE.MeshStandardMaterial).clone(); mt.emissive.copy(mt.color).multiplyScalar(0.8); invClip(mt, k.id === "torch" ? 0 : 1); m.material = mt; } });
      k.g.userData.hud = hk;
      hud.add(hk);
    });
    const warm = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 4), ashMat);
    warm.position.set(0, -50, 0);
    warm.frustumCulled = false;
    warm.receiveShadow = true;
    scene.add(warm);
    added.push(warm);
    const warmA = new THREE.Mesh(warm.geometry, ashShine);
    warmA.position.set(0, -50, 0);
    warmA.frustumCulled = false;
    warmA.receiveShadow = true;
    scene.add(warmA);
    added.push(warmA);
    const fpOf = (o: THREE.Object3D) => o.traverse((n) => {
      const m = n as THREE.Mesh;
      if (!m.isMesh) return;
      const f = ((m.userData.baseMat ?? m.material) as THREE.Material).clone();
      f.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\ngl_Position.z = 0.01 * gl_Position.z - 0.99 * gl_Position.w;"); };
      f.customProgramCacheKey = () => "fp";
      m.userData.fpMat = f;
      m.userData.ownMat ??= m.material;
      const w = new THREE.Mesh(warm.geometry, f);
      w.position.set(0, -50, 0);
      w.frustumCulled = false;
      scene.add(w);
      added.push(w);
    });
    [[0x5a5652, 0.01, 1], [0xa29c94, 0.05, 0.5]].forEach(([col, size, op]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, -50, 0]), 3));
      const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: col, size, map: dotTex(), alphaTest: op < 1 ? 0.01 : 0.4, transparent: op < 1, opacity: op, depthWrite: op >= 1 }));
      pts.frustumCulled = false;
      scene.add(pts);
      added.push(pts);
    });
    skip.add(c.vase.label);
    c.mobile.traverse((o) => skip.add(o));
    c.vac.traverse((o) => skip.add(o));
    c.mice.forEach((g) => { g.traverse((o) => skip.add(o)); g.visible = false; });
    const rnPc = new THREE.Mesh(c.vase.shards[4].geometry, c.vase.mesh.material);
    rnPc.position.set(0, 0.066, -0.008);
    rnPc.quaternion.setFromUnitVectors(tmpV.set(Math.sin(c.vase.shards[4].userData.mid), 0, Math.cos(c.vase.shards[4].userData.mid)), UP);
    rnPc.rotateY(0.4);
    rnPc.scale.setScalar(0.6);
    rnPc.castShadow = true;
    c.mouseHole.runner.add(rnPc);
    [...c.mouseHole.fam, c.mouseHole.food, c.mouseHole.runner, c.mouseHole.beam, c.mouseHole.spotHead].forEach((g) => g.traverse((o) => skip.add(o)));
    c.keys.forEach((k) => { k.g.userData.keyId = k.id; k.g.userData.s0 = k.g.scale.x; k.g.traverse((o) => skip.add(o)); });
    const cave = c.doors[1];
    cave.target = cave.open;
    cave.group.rotation.y = cave.open;
    game.astro = c.astro.clone();
    game.vaseShards = c.vase.shards;
    game.finish = (kind) => {
      const feet = game.feet;
        const side = (idx: number, room: number, off: number) => {
          const d = c.doors[idx], r = ROOMS.find((q) => q[0] === room)![1][0];
          const al = new THREE.Vector3(d.mid.x - d.group.position.x, 0, d.mid.z - d.group.position.z).normalize();
          const n = new THREE.Vector3(-al.z, 0, al.x);
          const cx = ((r[0] + r[2]) / 2 - 690) * K, cz = ((r[1] + r[3]) / 2 - 300) * K;
          if ((cx - d.mid.x) * n.x + (cz - d.mid.z) * n.z < 0) n.negate();
          return new THREE.Vector3(d.mid.x, 0.06, d.mid.z).addScaledVector(n, off);
        };
        const obst = game.boxes.filter((b, i) => !game.colliders[i].userData.door && !game.colliders[i].userData.held && b.max.y > 0.14 && b.min.y < 1.0).map((b) => b.clone().expandByVector(new THREE.Vector3(0.22, 0, 0.22)));
        const blocked = (x: number, z: number) => obst.some((b) => x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z);
        const clear = (a: THREE.Vector3, b: THREE.Vector3) => {
          const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.04);
          for (let k = 1; k < n; k++) if (blocked(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n)) return false;
          return true;
        };
        const nav = (a: THREE.Vector3, b: THREE.Vector3) => {
          const C = 0.08, x0 = Math.min(a.x, b.x) - 4, z0 = Math.min(a.z, b.z) - 4;
          const W = Math.ceil((Math.abs(a.x - b.x) + 8) / C), H = Math.ceil((Math.abs(a.z - b.z) + 8) / C);
          const wx = (i: number) => x0 + (i % W + 0.5) * C, wz = (i: number) => z0 + (Math.floor(i / W) + 0.5) * C;
          const loc = obst.filter((o) => o.max.x > x0 && o.min.x < x0 + W * C && o.max.z > z0 && o.min.z < z0 + H * C);
          const free = new Uint8Array(W * H);
          for (let k = 0; k < W * H; k++) { const x = wx(k), z = wz(k); free[k] = loc.some((o) => x > o.min.x && x < o.max.x && z > o.min.z && z < o.max.z) ? 0 : 1; }
          const cell = (p: THREE.Vector3) => {
            const ci = THREE.MathUtils.clamp(Math.floor((p.x - x0) / C), 0, W - 1), cj = THREE.MathUtils.clamp(Math.floor((p.z - z0) / C), 0, H - 1);
            let best = cj * W + ci, bd = Infinity;
            if (free[best]) return best;
            for (let k = 0; k < W * H; k++) if (free[k]) { const d = (wx(k) - p.x) ** 2 + (wz(k) - p.z) ** 2; if (d < bd) { bd = d; best = k; } }
            return best;
          };
          const s0 = cell(a), g0 = cell(b);
          const gs = new Float32Array(W * H).fill(Infinity), from = new Int32Array(W * H).fill(-1), done = new Uint8Array(W * H);
          const open: number[] = [s0];
          gs[s0] = 0;
          const hf = (k: number) => Math.hypot(wx(k) - wx(g0), wz(k) - wz(g0));
          while (open.length) {
            let bi = 0;
            for (let k = 1; k < open.length; k++) if (gs[open[k]] + hf(open[k]) < gs[open[bi]] + hf(open[bi])) bi = k;
            const cur = open.splice(bi, 1)[0];
            if (cur === g0) break;
            if (done[cur]) continue;
            done[cur] = 1;
            const ci = cur % W, cj = Math.floor(cur / W);
            for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
              if (!di && !dj) continue;
              const ni = ci + di, nj = cj + dj;
              if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
              const nk = nj * W + ni;
              if (!free[nk] || done[nk] || (di && dj && (!free[cj * W + ni] || !free[nj * W + ci]))) continue;
              const ng = gs[cur] + (di && dj ? Math.SQRT2 : 1) * C;
              if (ng < gs[nk]) { gs[nk] = ng; from[nk] = cur; open.push(nk); }
            }
          }
          const raw: THREE.Vector3[] = [];
          for (let k = g0; k >= 0; k = from[k]) { raw.unshift(new THREE.Vector3(wx(k), 0.06, wz(k))); if (k === s0) break; }
          if (raw.length < 2 || from[g0] < 0 && g0 !== s0) return [a.clone(), b.clone()];
          raw[0] = a.clone();
          raw[raw.length - 1] = b.clone();
          const out = [raw[0]];
          let i0 = 0;
          while (i0 < raw.length - 1) {
            let j = raw.length - 1;
            while (j > i0 + 1 && !clear(raw[i0], raw[j])) j--;
            out.push(raw[j]);
            i0 = j;
          }
          return out;
        };
        const start = new THREE.Vector3(planX(553), 0.06, planZ(321));
        let inner = side(2, 4, 1.15);
        for (const dd of [1.6, 1.45, 1.3, 1.15]) { const q = side(2, 4, dd); if (!blocked(q.x, q.z) && clear(side(2, 4, 0.45), q)) { inner = q; break; } }
        const path = [...nav(start, side(2, 4, -0.6)), side(2, 4, 0.45), inner];
        const kr = ROOMS.find((q) => q[0] === 4)![1][0];
        game.lose = {
          path,
          lean: side(2, 4, 0.32),
          door: c.doors[2].mid.clone().setY(0.9),
          front: c.doors[0].mid.clone().setY(1),
          look: new THREE.Vector3(((kr[0] + kr[2]) / 2 - 690) * K, 0.75, ((kr[1] + kr[3]) / 2 - 300) * K),
          open: (i, v) => { const d = c.doors[i]; d.pending = undefined; d.target = v ? d.open : d.closed; },
        };
        game.cine = true;
        game.end = kind;
    };
    game.vase = { mesh: c.vase.mesh, shards: c.vase.shards, label: c.vase.label, home: c.vase.mesh.position.clone(), lp: c.vase.label.position.clone(), lq: c.vase.label.quaternion.clone() };
    game.duel = { me: c.robot, foe: c.evil, glue: c.keys.find((q) => q.id === "glue")!.g };
    c.helm.traverse((o) => skip.add(o));
    c.robot.traverse((o) => skip.add(o));
    c.evil.traverse((o) => skip.add(o));
    const merged = mergeStatic(added, skip);
    const dyn = new Set<THREE.Object3D>([...skip].filter((o) => !o.userData.drawer));
    st.meshes.forEach((o) => dyn.add(o));
    added.forEach((root) => root.traverse((o) => { if (!dyn.has(o)) relayer(o); }));
    scene.add(merged);
    added.push(merged);
    scene.updateMatrixWorld(true);
    scene.traverse((o) => { if (o.userData.frozen && !o.children.length) { o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; } });
    scene.matrixAutoUpdate = false;
    sunRef.current = (scene.getObjectByProperty("isDirectionalLight", true) as THREE.DirectionalLight) ?? null;
    roomMask.current = -1;
    lastRoom.current = 0;
    tools.current.ray.layers.enableAll();
    const tl = new THREE.SpotLight(0xfff0d0, 0, 14, 0.7, 0.6, 1.4);
    scene.add(tl, tl.target);
    added.push(tl, tl.target);
    torchRef.current = { g: c.keys.find((q) => q.id === "torch")!.g, light: tl };
    game.torchLight = tl;
    game.miceModel = c.mice[0];
    const shineCache = new Map<string, THREE.Material>();
    const shine = (root: THREE.Object3D, k: { value: number }) => root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || Array.isArray(m.material)) return;
      const key = m.material.uuid + (k === shineShards ? "s" : k === shineGlue ? "g" : k === shineVac ? "v" : "k");
      if (!shineCache.has(key)) shineCache.set(key, shineClone(m.material, k));
      m.userData.baseMat = m.material;
      m.material = m.userData.shineMat = shineCache.get(key)!;
    });
    const shineMouse = (root: THREE.Object3D) => root.traverse((o) => {
      if (o.userData.musophobiaForm === "mouse") shine(o, shineOn);
    });
    const highlight = (root: THREE.Object3D) => shine(root, shineOn);
    game.highlight = highlight;
    c.vase.shards.forEach((sh) => shine(sh, shineShards));
    c.keys.forEach((q) => shine(q.g, q.id === "glue" ? shineGlue : shineOn));
    shine(c.vase.mesh, shineOn);
    shine(c.vase.bowl, shineOn);
    shine(c.stool, shineOn);
    shine(c.helm, shineOn);
    shine(c.vac, shineVac);
    shine(c.astro, shineOn);
    shine(c.robot, shineOn);
    shine(c.evil, shineOn);
    shine(c.kennel.root, shineOn);
    c.mouseHole.fam.forEach(shineMouse);
    shine(c.mouseHole.food, shineOn);
    shineMouse(c.mouseHole.runner);
    shine(c.mouseHole.spotHead, shineOn);
    c.keys.forEach((q) => fpOf(q.g));
    c.vase.shards.forEach(fpOf);
    fpOf(c.vac.userData.grip);
    const cb = cineRef.current.ball;
    fpOf(cb);
    cb.position.set(0, -50, 0);
    cb.castShadow = true;
    scene.add(cb);
    added.push(cb);
    const lr = legoRef.current;
    lr.bricks = [[0xd9302b, 0.3, 0.24, 0.4], [0x2a63c9, 0.18, 0.34, 2.1], [0xf5c518, 0.36, 0.06, 1.2], [0x2f9e44, 0.05, 0.3, 2.8], [0xff8a1f, 0.42, 0.2, 0.2]].map(([col, dx, dz, ry]) => { const g = c.lego(0, 0, 0, col, ry); g.scale.setScalar(LS); g.position.set(LEGO.x + dx, 0.06, LEGO.z + dz); added.push(g); shine(g, shineOn); return g; });
    const gGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.064 * LS, 0.023 * LS, 0.032 * LS));
    const gMat = new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.016, gapSize: 0.01, transparent: true });
    const fGeo = new THREE.BoxGeometry(0.064 * LS, 0.023 * LS, 0.032 * LS), fMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, depthWrite: false });
    lr.ghosts = LSLOTS.map(() => { const l = new THREE.LineSegments(gGeo, gMat); l.computeLineDistances(); l.position.set(0, -50, 0); l.frustumCulled = false; const f = new THREE.Mesh(fGeo, fMat); f.frustumCulled = false; l.add(f); scene.add(l); added.push(l); return l; });
    const fr = fishRef.current;
    const hkRing = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 8, 24), new THREE.MeshStandardMaterial({ color: 0xe8423a, roughness: 0.35 }));
    hkRing.rotation.x = Math.PI / 2;
    const hkLine = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 1, 5).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: 0xf4f1ea }));
    fr.hook.add(hkRing, hkLine);
    shine(fr.hook, shineOn);
    fr.hook.traverse((o) => { o.frustumCulled = false; });
    fr.hook.position.set(0, -50, 0);
    scene.add(fr.hook);
    added.push(fr.hook);
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    return () => {
      sunRef.current = null;
      if (game.highlight === highlight) game.highlight = null;
      for (let l = 3; l <= CELLAR; l++) camera.layers.enable(l);
      gl.shadowMap.autoUpdate = true;
      c.dispose();
      added.forEach((o) => scene.remove(o));
      scene.environment = null;
      game.colliders = [];
      game.boxes = [];
    };
  }, [gl, scene, camera]);

  useEffect(() => {
    const el = gl.domElement;
    const aim = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      legoNdc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      legoRay.setFromCamera(legoNdc, camera);
    };
    const down = (e: PointerEvent) => {
      const fr = fishRef.current;
      if (fr.on && !fr.done && fr.lift < 0 && fr.dip < 0) {
        fr.dip = 0;
        sfx("objet/goutte_eau", 0.6, 0.9 + Math.random() * 0.2);
        if (fr.sh && Math.hypot(fr.hook.position.x - fr.sh.position.x, fr.hook.position.z - fr.sh.position.z) < 0.08) { fr.lift = 0; el.style.cursor = ""; sfx("objet/canne_a_peche_moulinet", 0.6, 1.2, 0, 1); }
        return;
      }
      const lr = legoRef.current;
      if (!lr.on || lr.done) return;
      aim(e);
      const h = legoRay.intersectObjects(lr.bricks, true)[0];
      if (!h) return;
      let o: THREE.Object3D | null = h.object;
      while (o && !lr.bricks.includes(o as THREE.Group)) o = o.parent;
      const i = lr.bricks.indexOf(o as THREE.Group);
      lr.drag = i;
      sfx("objet/lego_briques", 0.5, 1.1);
      if (lr.at[i] >= 0) { lr.slot[lr.at[i]] = -1; lr.at[i] = -1; }
      el.style.cursor = "grabbing";
    };
    const move = (e: PointerEvent) => {
      const fr = fishRef.current;
      if (fr.on) {
        aim(e);
        legoPlane.constant = -TUB.y;
        if (legoRay.ray.intersectPlane(legoPlane, legoP)) fr.aim.set(THREE.MathUtils.clamp(legoP.x, TUB.x - 1.15, TUB.x + 1.15), TUB.y, THREE.MathUtils.clamp(legoP.z, TUB.z - 0.36, TUB.z + 0.36));
        return;
      }
      const lr = legoRef.current;
      if (!lr.on || lr.drag < 0) return;
      aim(e);
      legoPlane.constant = -lr.o.y;
      if (!legoRay.ray.intersectPlane(legoPlane, legoP)) return;
      const b = lr.bricks[lr.drag];
      const was = lr.snap;
      lr.snap = -1;
      let bd = 0.05;
      lr.slot.forEach((v, k) => { if (v < 0) { const d = slotPos(k, tmpV2).distanceTo(legoP); if (d < bd) { bd = d; lr.snap = k; } } });
      if (lr.snap >= 0 && lr.snap !== was) sfx("objet/lego_briques", 0.35, 1.3, 0, 0.12);
      if (lr.snap >= 0) { slotPos(lr.snap, b.position); b.rotation.y = lr.yaw + LSLOTS[lr.snap][2]; b.position.y += 0.012; }
      else b.position.copy(legoP).setY(lr.o.y + 0.025);
      gl.shadowMap.needsUpdate = true;
    };
    const up = () => {
      const lr = legoRef.current;
      if (!lr.on || lr.drag < 0) return;
      const b = lr.bricks[lr.drag];
      b.position.y = lr.o.y;
      if (lr.snap >= 0) { lr.at[lr.drag] = lr.snap; lr.slot[lr.snap] = lr.drag; sfx("objet/lego_briques", 0.9, 0.95); } else sfx("objet/lego_briques", 0.4, 0.8, 0, 0.2);
      lr.drag = lr.snap = -1;
      el.style.cursor = "grab";
      gl.shadowMap.needsUpdate = true;
      if (lr.slot.every((v) => v >= 0)) {
        lr.done = true;
        voice.play("VO-109", "high");
        [0, 140, 280].forEach((ms, k) => setTimeout(() => sfx("objet/lego_briques", 0.7, 1 + k * 0.15), ms));
        el.style.cursor = "";
        lr.bone = new THREE.Group();
        lr.bone.position.copy(lr.o);
        lr.bone.rotation.y = lr.yaw;
        scene.add(lr.bone);
        lr.bricks.forEach((k) => lr.bone!.attach(k));
        const bg = lr.bone, cx = ctx.current!;
        Object.assign(bg.userData, { keyId: "bone", size: 0.42, hy: 0, s0: 1, hold: 0.35, pickR: 0.2 });
        const hk = bg.clone();
        hk.visible = false;
        const src: THREE.Mesh[] = [];
        bg.traverse((o) => { if ((o as THREE.Mesh).isMesh) src.push(o as THREE.Mesh); });
        let mi = 0;
        hk.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { const sm = src[mi++]; const mt = ((sm.userData.baseMat ?? sm.material) as THREE.MeshStandardMaterial).clone(); mt.emissive.copy(mt.color).multiplyScalar(0.8); m.material = mt; m.userData = {}; } });
        bg.userData.hud = hk;
        hud.add(hk);
        cx.keys.push({ id: "bone", g: bg });
        window.dispatchEvent(new Event("lego-done"));
      }
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => { el.removeEventListener("pointerdown", down); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  }, [gl, camera, scene]);

  useFrame((state, delta) => {
    const c = ctx.current;
    if (!c) return;
    if (mouseMode.current !== game.musophobia) {
      const form = game.musophobia ? "cursor" : "mouse";
      scene.traverse((o) => {
        if (o.userData.musophobiaForm) o.visible = o.userData.musophobiaForm === form;
        if (o.userData.musophobiaWhack) o.rotation.x = game.musophobia ? -0.04 : -0.25;
      });
      mouseMode.current = game.musophobia;
    }
    if (!game.locked && !game.mini && game.started) for (const d of c.drawers) if (d.target && (d.group === c.fridge.low || d.group === c.fridge.high)) { d.target = 0; d.at = undefined; }
    const now = state.clock.elapsedTime;
    c.mobile.rotation.y = now * 0.12;
    if (!amb && game.ready) amb = { cave: loop("ambiance/cave"), vac: loop("ambiance/aspirateur"), oven: loop("ambiance/four") };
    if (amb) {
      const low = game.feet.y < -0.6;
      amb.cave.set(game.end ? 0 : low ? 0.4 : 0);
      amb.vac.set(vacRef.current.held && game.grab ? 0.22 : 0);
      const od = Math.max(0, 1 - camera.position.distanceTo(tmpV.set(planX(419), 0.5, planZ(565))) / 3.5);
      amb.oven.set(game.end || low ? 0 : 0.3 * od * od);
    }
    const kn = c.kennel, cam = kn.root.worldToLocal(tmpV.copy(state.camera.position));
    kn.near += ((Math.hypot(cam.x, cam.z) < 2.6 ? 1 : 0) - kn.near) * Math.min(1, delta * 3);
    const kd = Math.hypot(cam.x, cam.z), kc = Math.max(0, 1 - kd / 4.5);
    const stairs = camera.position.x > planX(300) && camera.position.x < planX(395) && camera.position.z > planZ(130) && camera.position.z < planZ(350);
    if (!fedRef.current && voice.has("dog") && !stairs && camera.position.y > 0.3 && game.locked && game.ready && kc > 0 && now > vo.bark) {
      const kv = 0.55 * kc * kc * kc, kf = 600 + 1800 * kc;
      if (vo.bark && Math.random() < 0.4) barkSerie(kv, kf); else bark(kv, kf);
      vo.bark = now + 2 + Math.random() * 3 + (1 - kc) * 2;
    }
    if (kc <= 0) vo.bark = 0;
    const blink = fedRef.current ? 0.06 : now % 3.4 < 0.13 ? 0.08 : 1, squint = fedRef.current ? 1 : 0.7 + 0.3 * Math.abs(Math.sin(now * 1.3));
    const lx = THREE.MathUtils.clamp(cam.x * 0.04, -0.035, 0.035), ly = THREE.MathUtils.clamp((cam.y - 0.3) * 0.03, -0.02, 0.03);
    kn.eyes.forEach((e) => {
      e.position.x += (e.userData.sd * 0.05 + lx - e.position.x) * Math.min(1, delta * 4);
      e.position.y += (0.21 + ly - e.position.y) * Math.min(1, delta * 4);
      e.scale.y = 0.09 * blink * squint;
      (e.material as THREE.SpriteMaterial).opacity = kn.near;
    });
    kn.grr.forEach((g, i) => {
      const t = now / 2.6 + i / 4, p = t % 1, sd = Math.floor(t) * 4 + i, a = -0.9 + ((sd * 0.618) % 1) * 1.8;
      const out = 1 - (1 - p) ** 3, k = Math.min(p * 5, 1), pop = 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
      const sh = Math.sin(now * 38 + i * 2) * 0.004 * (1 - p);
      g.position.set(Math.sin(a) * 0.38 * out + sh, 0.5 + p * 0.4, -0.36 - Math.cos(a) * 0.3 * out);
      g.scale.set(0.2 * pop, 0.1 * pop, 1);
      const m = g.material as THREE.SpriteMaterial;
      m.opacity = (p < 0.65 ? 1 : 1 - (p - 0.65) / 0.35) * kn.near * (fedRef.current ? 0 : 1);
      m.rotation = Math.sin(now * 7 + i) * 0.15;
    });
    const { ray, dir, hitMeshes } = tools.current;
    const feet = game.feet;
    if (!game.end && game.started && (game.locked || !!game.mini) && cineRef.current.done) {
      game.timeLeft = Math.max(0, game.timeLeft - delta);
      const m = Math.min(15, Math.floor((900 - game.timeLeft) / 60));
      if (m !== clockM) { clockM = m; c.wallClock(`17${String(m).padStart(2, "0")}`); }
      if (game.timeLeft <= 450) voice.once("VO-17");
      if (game.timeLeft <= 60) voice.once("VO-18", "high");
      if (game.timeLeft <= 120 && !alarmed) { alarmed = true; sfx("objet/alarme_montre", 0.5, 1, 0, 3); }
      if (game.timeLeft <= 0) game.finish("lose");
    }
    const px = feet.x / K + 690, pz = feet.z / K + 300;
    const dark = feet.y < -0.3 ? 1 : px > 270 && px < 392 && pz > 84 && pz < 262 ? THREE.MathUtils.smoothstep(392 - px, 0, 40) : 0;
    game.dark += (dark - game.dark) * (1 - Math.exp(-delta * 3));
    c.hemi.intensity = 0.6 - 0.4 * game.dark;
    scene.environmentIntensity = 0.3 * (1 - game.dark);
    const flat = (v: THREE.Vector3) => Math.hypot(v.x - feet.x, v.z - feet.z);

    camera.getWorldDirection(dir);
    ray.set(camera.position, dir);
    ray.far = REACH;
    let hit: THREE.Intersection | undefined = ray.intersectObjects(hitMeshes, false)[0];
    if (hit) {
      const d0 = hit.distance;
      const blockers = game.colliders.filter((m, i) => !m.userData.door && !m.userData.drawer && !m.userData.stool && game.boxes[i].distanceToPoint(camera.position) < d0 && ray.ray.intersectsBox(game.boxes[i]));
      if (ray.intersectObjects(blockers, false).some((b) => b.distance < d0 - (hit!.object.userData.shard ? 0.1 : 0.02))) hit = undefined;
    }
    const hd = hit?.object.userData.drawer as Drawer | undefined;
    if (hd && (camera.position.x - hd.mid.x) * Math.sin(hd.closed) + (camera.position.z - hd.mid.z) * Math.cos(hd.closed) < 0) hit = undefined;
    const door = hit?.object.userData.door as Door | undefined;
    const drw = hit?.object.userData.drawer as Drawer | undefined;
    const st = stool.current;
    const onStool = !!hit?.object.userData.stool;
    const vs = vaseSim.current;
    const onVase = !!hit?.object.userData.vase && !vs.state;
    const lgr = legoRef.current;
    if (lgr.on) {
      if (game.mini !== "lego") {
        lgr.on = false;
        lgr.ghosts.forEach((g) => g.position.set(0, -50, 0));
        gl.domElement.style.cursor = "";
        gl.shadowMap.needsUpdate = true;
      } else {
        const kc = 1 - Math.exp(-delta * 4);
        feet.x += (LEGO.x + 1.05 - feet.x) * kc;
        feet.z += (LEGO.z - 0.12 - feet.z) * kc;
        tmpV.set(LEGO.x + 0.38, 0.06, LEGO.z - 0.07);
        lgr.q.setFromEuler(legoE.set(Math.atan2(tmpV.y - camera.position.y, Math.hypot(tmpV.x - camera.position.x, tmpV.z - camera.position.z)), Math.atan2(camera.position.x - tmpV.x, camera.position.z - tmpV.z), 0, "YXZ"));
        camera.quaternion.slerp(lgr.q, Math.min(1, kc * 1.5));
        legoZoom(40, delta);
        (lgr.ghosts[0].material as THREE.LineDashedMaterial).opacity = 0.7 + 0.3 * Math.sin(now * 5);
        ((lgr.ghosts[0].children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.18 + 0.12 * Math.sin(now * 5);
        lgr.ghosts.forEach((g, k) => { g.visible = lgr.slot[k] < 0; });
      }
    }
    const fr = fishRef.current;
    if (fr.on) {
      const sh = fr.sh!;
      const rg = c.keys.find((q) => q.id === "rod")!.g;
      if (game.mini !== "fish") {
        fr.on = false;
        fr.hook.position.set(0, -50, 0);
        gl.domElement.style.cursor = "";
        game.holding = false;
        rg.visible = game.hand >= 0 && game.keys[game.hand] === "rod";
        (rg.userData.line as THREE.Object3D[]).forEach((o) => { o.visible = true; });
      } else {
        const kc = 1 - Math.exp(-delta * 4);
        fr.cam = Math.min(1, fr.cam + delta * 1.5);
        camera.position.lerp(tmpV.set(TUB.x, 1.75, TUB.z - 0.8), THREE.MathUtils.smoothstep(fr.cam, 0, 1));
        lgr.q.setFromEuler(legoE.set(-Math.atan2(1.55, 0.8), Math.PI, 0, "YXZ"));
        camera.quaternion.slerp(lgr.q, Math.min(1, kc * 1.5));
        legoZoom(52, delta);
        const hk = fr.hook.position;
        hk.x += (fr.aim.x - hk.x) * Math.min(1, delta * 6);
        hk.z += (fr.aim.z - hk.z) * Math.min(1, delta * 6);
        if (fr.dip >= 0) { fr.dip += delta; if (fr.dip > 0.35) fr.dip = -1; }
        hk.y = TUB.y + 0.12 - (fr.dip >= 0 ? Math.sin((fr.dip / 0.35) * Math.PI) * 0.1 : 0) + Math.sin(now * 3) * 0.008;
        if (fr.lift >= 0 && !fr.done) {
          fr.lift += delta;
          hk.y = TUB.y + fr.lift * 0.9;
          sh.position.set(hk.x, hk.y - 0.01, hk.z);
          if (fr.lift > 0.9) {
            fr.done = true;
            game.done.add("fish");
            game.shards++;
            sfx("objet/goutte_eau", 0.8, 0.8); sfx("objet/goutte_eau", 0.6, 1.2, 0, 0.6);
            if ([1, 5, 10, 14, 15].includes(game.shards)) voShard(); else voice.play("VO-95", "high");
            const po = pocketRef.current;
            if (po.o) endPocket(po.o);
            scene.attach(sh);
            po.o = sh;
            po.p0.copy(sh.position);
            sh.userData.pk = true;
            sh.userData.fish = false;
            sh.traverse((o) => { if (o.userData.fpMat) (o as THREE.Mesh).material = o.userData.fpMat; });
            game.pocket = performance.now();
            fr.hook.position.set(0, -50, 0);
            window.dispatchEvent(new Event("lego-done"));
          }
        }
        const e = THREE.MathUtils.smoothstep(fr.cam, 0, 1);
        camera.updateMatrixWorld();
        camera.localToWorld(fishBase.set(0.3 * (1 - e), -0.7 + 0.42 * e, -0.34));
        fishDir.copy(fishTip.copy(hk).setY(hk.y + 0.55)).sub(fishBase).normalize();
        rg.quaternion.setFromUnitVectors(fishUp, fishDir);
        rg.scale.setScalar(0.8);
        rg.position.copy(fishBase).addScaledVector(fishDir, 0.4);
        rg.visible = true;
        (rg.userData.line as THREE.Object3D[]).forEach((o) => { o.visible = false; });
        rg.updateMatrixWorld();
        rg.localToWorld(fishTip.set(0, 0.51, 0));
        const hl = fr.hook.children[1];
        fishTip.sub(hk);
        hl.scale.y = fishTip.length();
        hl.quaternion.setFromUnitVectors(fishUp, fishTip.normalize());
        game.holding = true;
        game.handle.copy(fishBase).addScaledVector(fishDir, 0.06);
        game.gripL.copy(fishBase).addScaledVector(fishDir, 0.24);
        gl.shadowMap.needsUpdate = true;
      }
    }
    const mr = miceRef.current, mh = c.mouseHole;
    if (!lgr.on && !fr.on && mr.cine !== 1 && mr.look < 0 && game.menu < 0.001) legoZoom(70, delta);
    if (mr.fed && feet.y < -1) mh.fam.forEach((g, i) => { (g.userData.head as THREE.Object3D).rotation.x = 0.22 + Math.sin(now * 9 + i * 1.7) * 0.14; });
    if (!mr.cine && game.headlamp && feet.y < -0.02 && game.started && !game.cine) voice.once("VO-72", "high");
    if (!mr.cine && game.headlamp && feet.y < -1.2 && game.locked && game.started && !game.cine && !game.mini && !vacRef.current.held) {
      mr.cine = 1;
      mr.t = 0;
      mr.end = -1;
      mr.i = 1;
      game.cine = true;
      game.hand = -1;
      mr.s0.copy(camera.position);
      mr.q0.copy(camera.quaternion);
      feet.set(MCAM.x, -2.68, MCAM.z);
      mh.runner.position.copy(MRUN[0]);
      mh.runner.rotation.y = Math.PI / 2;
      mh.runner.visible = true;
      mr.aim.copy(MRUN[0]).setY(-2.64);
    }
    if (mr.cine === 1) {
      mr.t += delta;
      const t = mr.t, r = mh.runner;
      if (t > 0.5 && t - delta <= 0.5) voice.play("VO-75", "high");
      if (t > 1.1 && mr.end < 0) {
        let step = 1.4 * delta;
        while (step > 0 && mr.i < MRUN.length) {
          const wp = MRUN[mr.i], dx = wp.x - r.position.x, dz = wp.z - r.position.z, dl = Math.hypot(dx, dz);
          if (dl <= step) { r.position.x = wp.x; r.position.z = wp.z; step -= dl; mr.i++; }
          else { r.position.x += (dx / dl) * step; r.position.z += (dz / dl) * step; step = 0; r.rotation.y += wrap(Math.atan2(dx, dz) - r.rotation.y) * Math.min(1, delta * 14); }
        }
        r.position.y = -2.68 + Math.abs(Math.sin(t * 34)) * 0.006;
        (r.userData.legs as THREE.Object3D[]).forEach((l, i) => { l.rotation.x = Math.sin(t * 34 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.9; });
        (r.userData.head as THREE.Object3D).rotation.y *= 0.8;
        (r.userData.head as THREE.Object3D).rotation.x = Math.sin(t * 34) * 0.08;
        if (mr.i >= MRUN.length) { mr.end = t; r.visible = false; }
      } else if (mr.end < 0) (r.userData.head as THREE.Object3D).rotation.y = Math.sin(t * 9) * 0.5;
      if (mr.end < 0) mr.aim.lerp(tmpV.copy(r.position).setY(-2.64), Math.min(1, delta * 10));
      const k = ease(t / 1.0);
      camera.position.lerpVectors(mr.s0, MCAM, k);
      mr.q.setFromRotationMatrix(lookM.lookAt(camera.position, mr.aim, UP));
      camera.quaternion.copy(mr.q0).slerp(mr.q, k);
      legoZoom(t > 0.8 && (mr.end < 0 || t < mr.end + 0.4) ? 36 : 70, delta);
      camera.updateMatrixWorld();
      shadowDirty.v = true;
      if (mr.end >= 0 && t > mr.end + 1.0) { mr.cine = 2; game.cine = false; }
    }
    if (mr.look >= 0) {
      mr.look += delta;
      const lt = mr.look;
      if (mr.out < 0 && lt > 1.4 && (game.interact || lt > 9)) mr.out = lt;
      game.interact = false;
      const k = mr.out < 0 ? lt / 1.4 : 1 - (lt - mr.out) / 1.4;
      camera.position.lerpVectors(mr.s0, MLA, ease(k / 0.6)).lerp(MLL, ease((k - 0.6) / 0.4));
      mr.q.setFromRotationMatrix(lookM.lookAt(MLL, MLT, UP));
      camera.quaternion.copy(mr.q0).slerp(mr.q, ease(k / 0.7));
      legoZoom(mr.out < 0 ? 58 : 70, delta);
      camera.updateMatrixWorld();
      if (mr.out >= 0 && k <= 0) { mr.look = -1; game.cine = false; camera.position.copy(mr.s0); camera.quaternion.copy(mr.q0); }
    }
    const po = pocketRef.current;
    if (po.o) {
      const pk = (performance.now() - game.pocket) / 420;
      if (pk >= 1) endPocket(po.o);
      else {
        camera.updateMatrixWorld();
        camera.localToWorld(tmpV.copy(FIST).applyMatrix4(game.handW).multiplyScalar(0.1));
        po.o.position.lerpVectors(po.p0, tmpV, THREE.MathUtils.smoothstep(pk, 0, 0.3));
        if (po.o.userData.hold) po.o.scale.setScalar(1 + (po.o.userData.hold - 1) * THREE.MathUtils.smoothstep(pk, 0, 0.3));
      }
    }
    const vr = vacRef.current;
    const onVac = !!hit?.object.userData.vac && !vr.held;
    let shardHit = null as THREE.Object3D | null;
    if (vs.state >= 2 && cineRef.current.done && game.shardsPlaced) {
      let best = REACH;
      for (const sh of c.vase.shards) {
        if (!sh.visible || !sh.userData.rest || sh.userData.pk || (sh.userData.kennel && !fedRef.current) || (sh.userData.ash && vacRef.current.ash > 0.2) || (sh.userData.slide && !game.peek) || sh.userData.mobile) continue;
        const wp = sh.getWorldPosition(sh.userData.wp ??= new THREE.Vector3());
        const r = game.peek ? 0.15 : Math.max(sh.geometry.boundingSphere!.radius, 0.04);
        const d = camera.position.distanceTo(wp);
        if (d < best && ray.ray.distanceSqToPoint(wp) < r * r) { best = d; shardHit = sh; }
      }
      if (shardHit && hit && hit.distance < best && !game.peek && !(drw && drw.target)) shardHit = null;
    }
    const blockedTo = (g: THREE.Object3D, d: number) => {
      const box = g.parent && g.parent !== scene ? g.parent : null;
      const w = ray.intersectObjects(game.colliders, false).find((h) => { for (let o: THREE.Object3D | null = h.object; o; o = o.parent) if (o === box || o === g) return false; return true; });
      return !!w && w.distance < d - 0.07;
    };
    if (!game.cine) {
      let best = shardHit ? camera.position.distanceTo(shardHit.userData.wp) : REACH;
      for (const k of c.keys) {
        if (!k.g.visible || game.keys.includes(k.id) || (k.id === "glue" && !game.won) || (k.id === "parents" && feet.y < 0.15)) continue;
        const wp = k.g.getWorldPosition(tmpV);
        const d = camera.position.distanceTo(wp);
        if (d < best && ray.ray.distanceSqToPoint(wp) < (k.g.userData.pickR ?? 0.06) ** 2 && !(hit && !(drw && drw.target) && hit.distance < d) && !blockedTo(k.g, d)) { best = d; shardHit = k.g; }
      }
    }
    const aimAt = (p: THREE.Vector3, r: number, max: number) => { const d = camera.position.distanceTo(p); return d < max && ray.ray.distanceSqToPoint(p) < r * r && !(hit && hit.distance < d - 0.3); };
    const onFish = !!shardHit?.userData.fish;
    const tooHigh = shardHit?.userData.keyId === "bath" && !game.tip && feet.y < 0.15;
    const onLego = !legoRef.current.done && !fedRef.current && !vr.held && !shardHit && aimAt(LEGO, 0.25, 1.6);
    const onHole = !shardHit && !vr.held && (mr.fed ? mr.look < 0 : true) && aimAt(MHOLE, 0.3, 1.8);
    const hasBone = game.keys.includes("bone"), onKennel = !fedRef.current && aimAt(c.kennel.root.localToWorld(kennelP.set(0, 0.25, -0.35)), 0.3, 1.8);
    st.mid.copy(c.stool.position).setY(0.55);
    let sofaHit = false;
    if (!hit && !st.held && !game.crouch && !game.sit) {
      SEATS.forEach((q, i) => { if (!sofaHit && ray.ray.intersectBox(q.box, tmpV) && tmpV.distanceTo(camera.position) < 1.8) { sofaHit = true; seatI = i; } });
    }
    const walled = () => { ray.far = 1.8; const w = ray.intersectObjects(game.colliders, false)[0]; ray.far = REACH; return !!w && w.distance < tmpV.distanceTo(camera.position) - 0.15; };
    if (sofaHit && walled()) sofaHit = false;
    let peekHit = false;
    if (!hit && !st.held && game.crouch && !game.sit && !game.peek) {
      SEATS.forEach((q, i) => { if (!peekHit && !q.wc && ray.ray.intersectBox(q.box, tmpV) && tmpV.distanceTo(camera.position) < 1.6) { peekHit = true; seatI = i; } });
    }
    if (peekHit && walled()) peekHit = false;
    const SQ = SEATS[seatI];
    if (sofaHit) { if (SQ.wc) sofaMid.set(SQ.x, 0.62, SQ.z); else sofaMid.set(SQ.x + SQ.sit - 0.05, 0.62, THREE.MathUtils.clamp(tmpV.z, SQ.z - SQ.L + 0.3, SQ.z + SQ.L - 0.3)); }
    const onAstro = !game.mini && !game.spaceDone && !vr.held && !shardHit && !onLego && aimAt(ASTRO, 0.2, 1.8);
    c.evil.getWorldPosition(EVIL).setY(EVIL.y + 0.07);
    if (onKennel) game.seen.add("dog");
    if (onFish) game.seen.add("fish");
    if (onAstro) game.seen.add("space");
    if (feet.y < -0.6) game.seen.add("mice");
    if (vr.held) game.seen.add("ash");
    const onFight = !game.mini && !game.won && !vr.held && !shardHit && !onLego && !onAstro && camera.position.distanceTo(EVIL) < 1.5 && camera.position.x > planX(1001) && camera.position.z > planZ(316);
    if (onFight) game.seen.add("fight");
    shineGlue.value = game.glueLit;
    const looked = onHole || onLego || onKennel || onFish || onAstro || onFight || shardHit ? null : st.held || onStool ? st : door ?? drw;
    const free = game.locked && !game.approach && performance.now() > game.busy;
    if (free && game.ready && !game.cine && !game.mini) {
      const kn = camera.position.distanceTo(c.kennel.root.getWorldPosition(tmpV)) < 1.6;
      if (kn && !vo.kNear) {
        if (fedRef.current) voice.once("VO-31", "low");
        else if (!voice.has("dog")) { voice.flag("dog"); voice.play("VO-27"); }
        else if (!game.keys.includes("bone")) voice.attempt("dog", "VO-28", "VO-29");
      }
      vo.kNear = kn;
      const bn = camera.position.distanceTo(c.vase.bowl.getWorldPosition(tmpV)) < 1.2;
      vo.bNear = bn;
      if (vs.mound?.visible && !vr.held && camera.position.distanceTo(vs.mound.position) < 1.5 && !voice.has("ash")) { voice.flag("ash"); voice.play("VO-20"); }
      if (onVac && voice.has("ash")) voice.once("VO-40", "low");
      const rm = roomAt(camera.position);
      if (rm === 4 && vo.room !== 4) voice.once("VO-100");
      vo.room = rm;
      if (onFish && !voice.has("bath")) { voice.flag("bath"); voice.play("VO-90"); }
      if (onFish && game.interact && !game.keys.includes("rod")) voice.attempt("tub", "VO-91", "VO-92");
      if (onHole && !mr.fed && !voice.has("hole")) { voice.flag("hole"); voice.seq(["VO-80", "VO-81", "VO-82"]); }
      else if (onHole && !mr.fed && game.interact && !game.keys.includes("cheese")) voice.play("VO-77", "low");
      if (shardHit?.userData.keyId === "cheese" && !mr.cine) voice.once("VO-50", "low");
      const pk = c.keys.find((q) => q.id === "parents");
      if (pk && pk.g.visible && !game.keys.includes("parents") && aimAt(pk.g.getWorldPosition(tmpV), 0.2, 2.4)) {
        voice.once("VO-43", "low");
        if (game.interact && feet.y < 0.15) voice.attempt("key", "VO-44", "VO-45");
      }
      if (feet.y < -1.2 && !vo.deep && mr.fed) voice.once("VO-79");
      vo.deep = feet.y < -1.2;
    }
    game.hint = free && (drw ? true : !!door && door.pending === undefined && active.current !== door && waiting.current?.d !== door);
    if (st.held || onStool) game.hint = game.locked;
    if (onVase || shardHit || onVac || onLego || onKennel || onHole || onAstro || onFight) game.hint = free;
    const vacDrop = vr.held && !looked && !shardHit && !onVase;
    if (vacDrop) game.hint = free;
    if (game.cine) game.hint = false;
    if ((sofaHit && free) || (peekHit && free) || game.sit || game.peek) game.hint = game.locked;
    game.hintText = onFight ? "Combattre" : onAstro ? "Jouer" : onLego ? "Construire" : onHole ? (mr.fed ? "Regarder" : "Donner le fromage") : onKennel ? (hasBone ? "Donner l'os" : "Os 0/1") : onVac ? "Prendre" : vacDrop && !sofaHit && !peekHit ? "Poser" : shardHit ? (onFish ? "Pêcher" : "Ramasser") : game.peek ? "Se relever" : peekHit && !looked ? "Regarder dessous" : game.sit ? "Se lever" : sofaHit && !looked ? "S'asseoir" : onVase ? "Pousser" : shardHit ? "Ramasser" : st.held ? "Lâcher" : onStool ? "Attraper" : (drw && drw.target) || (door && !drw && door.target !== door.closed) ? "Fermer" : "Ouvrir";
    game.hintLocked = (onKennel && !hasBone) || (onFish && !game.keys.includes("rod")) || (onHole && !mr.fed && !game.keys.includes("cheese")) || (!onLego && !onKennel && !onHole && !onAstro && !onFight && !!door && !drw && !!door.lock && !game.keys.includes(door.lock));
    game.hintOff = !onLego && !onKennel && !onHole && !onAstro && !onFight && !shardHit && (!!drw && drw.knob.getWorldPosition(tmpV).y - feet.y > (game.tip ? 1.25 : 1.1)) || game.hintLocked;
    if (tooHigh && game.hint) game.hintOff = true;
    if (game.hint && !looked && (sofaHit || game.sit || peekHit || game.peek)) {
      if (game.sit || game.peek) game.hintPos.set(0, -0.7, 0); else if (peekHit) game.hintPos.copy(tmpV).setY(Math.max(tmpV.y, 0.3)).project(camera); else game.hintPos.copy(sofaMid).project(camera);
      game.hintTilt[0] = game.hintTilt[1] = 0;
    }
    if (game.hint && vacDrop && !sofaHit && !peekHit) { game.hintPos.set(0, -0.7, 0); game.hintTilt[0] = game.hintTilt[1] = 0; }
    if (game.hint && (onVase || shardHit || onVac || onLego || onKennel || onHole || onAstro || onFight)) {
      if (onLego || onKennel || onHole || onAstro || onFight) { const hp = onFight ? EVIL : onAstro ? ASTRO : onLego ? LEGO : onHole ? MHOLE : kennelP; game.hintPos.copy(hp).setY(hp.y + 0.25).project(camera); }
      else if (onVac) c.vac.getWorldPosition(game.hintPos).setY(game.hintPos.y + 0.6).project(camera);
      else if (shardHit) { shardHit.getWorldPosition(game.hintPos); game.hintPos.setY(game.hintPos.y + 0.12).project(camera); } else game.hintPos.copy(c.vase.mesh.position).setY(c.vase.mesh.position.y + 0.3).project(camera);
      game.hintTilt[0] = game.hintTilt[1] = 0;
    }
    if (game.hint && looked) {
      if (looked === door) { const a = door.group.rotation.y, h = door.group.position; door.mid.set(h.x + Math.cos(a) * door.len * 0.5, 1, h.z - Math.sin(a) * door.len * 0.5); }
      game.hintPos.copy(looked.mid).project(camera);
      const ca = looked === door ? door.group.rotation.y : looked.closed;
      const nx = Math.sin(ca), nz = Math.cos(ca);
      const s = Math.sign((feet.x - looked.mid.x) * nx + (feet.z - looked.mid.z) * nz) || 1;
      game.hintTilt[0] = Math.atan2(dir.x * nz - dir.z * nx, -(dir.x * nx + dir.z * nz)) * s * 0.05;
      game.hintTilt[1] = dir.y * 0.05;
    }
    const doorReady = !!door && looked === door && game.hint && !game.sit && !game.peek;
    game.hintHold = doorReady;
    if (!game.interactDown) game.holdLock = false;
    if (doorReady && game.interactDown && !game.holdLock) game.hold = Math.min(1, game.hold + delta / 0.5);
    else game.hold = Math.max(0, game.hold - delta * 4);
    if (doorReady) {
      game.interact = false;
      if (game.hold >= 1) { game.hold = 0; game.holdLock = true; game.interact = true; }
    }
    const paused = game.started && !game.locked && !game.mini;
    const heldId = game.hand >= 0 && !paused ? game.keys[game.hand] : undefined;
    const held = heldId ? c.keys.find((q) => q.id === heldId)!.g : null;
    for (const q of c.keys) if (q.g !== held && q.g.userData.inHand) { q.g.visible = false; q.g.userData.inHand = false; }
    if (vr.held && game.hand >= 0) game.hand = -1;
    game.carry = (!!held || vr.held) && !paused && (!game.cine || mr.cine === 1);
    game.vacHeld = vr.held && !game.cine && !paused;
    c.vac.visible = !(vr.held && paused);
    game.fishing = fishRef.current.on && !fishRef.current.done && fishRef.current.lift < 0;
    if (vr.held && !paused) {
      vr.run += ((game.grab ? 1 : 0) - vr.run) * (1 - Math.exp(-delta * 8));
      vr.ph += delta * 7 * vr.run;
      game.carryKind = "torch";
      camera.updateMatrixWorld();
      const vg = [0.13, -0.18, -0.4];
      vacG.set(vg[0], vg[1], vg[2] - Math.sin(vr.ph) * 0.13 * vr.run);
      camera.localToWorld(gripW.copy(vacG));
      camera.getWorldDirection(dropV).setY(0).normalize();
      const sa = THREE.MathUtils.clamp((gripW.y - floorAt(gripW.x, gripW.z, camera.position.y - 0.2) - 0.11) / 0.79, 0.2, 0.98);
      tmpV2.copy(dropV).multiplyScalar(Math.sqrt(1 - sa * sa)).setY(-sa);
      c.vac.position.copy(gripW).addScaledVector(tmpV2, 0.79);
      c.vac.position.y = floorAt(c.vac.position.x, c.vac.position.z, camera.position.y - 0.2);
      c.vac.rotation.set(0, Math.atan2(-dropV.x, -dropV.z), 0);
      c.vac.updateMatrixWorld();
      const stk = c.vac.userData.stick as THREE.Object3D;
      stk.quaternion.setFromUnitVectors(UP, c.vac.worldToLocal(tmpV.copy(gripW)).sub(stk.position).normalize());
      stk.updateMatrixWorld(true);
      heldQ.setFromUnitVectors(FWD, tmpV2.transformDirection(camera.matrixWorldInverse));
      hBx.set(0, Math.sin(1.2), -Math.cos(1.2)).applyQuaternion(heldQ);
      hBy.set(Math.cos(-0.8), Math.sin(-0.8), 0).applyQuaternion(heldQ);
      gripHand(game.handLocal, hBx, hBy, vacG.sub(tmpV.copy(HOLE).applyQuaternion(heldQ)));
      c.vac.position.y += Math.sin(vr.ph * 2) * 0.002 * vr.run;
      const m = vs.mound, ash = vs.ash;
      if (m && ash && vr.run > 0.3 && m.visible) {
        c.vac.localToWorld(tmpV.set(0, 0, -0.02));
        if (Math.hypot(tmpV.x - m.position.x, tmpV.z - m.position.z) < 0.3) {
          vr.ash = Math.max(0, vr.ash - delta * 0.35 * vr.run);
          voice.once("VO-22");
          if (vr.ash <= 0) voice.once("VO-23");
          const k = vr.ash;
          m.scale.set(0.17 * k, 0.065 * k, 0.14 * k);
          ash.pile.scale.setScalar(k);
          const gp = ash.grains.pts.geometry;
          gp.setDrawRange(0, Math.floor(gp.attributes.position.count * k));
          if (k <= 0) { m.visible = ash.pile.visible = ash.grains.pts.visible = false; }
          gl.shadowMap.needsUpdate = true;
        }
      }
    }
    if (held && !fr.on) {
      if (held.parent !== scene) scene.attach(held);
      if (!held.userData.inHand) held.traverse((o) => { if (o.userData.fpMat) (o as THREE.Mesh).material = o.userData.fpMat; });
      held.userData.inHand = true;
      held.visible = true;
      const torch = heldId === "torch";
      game.carryKind = "torch";
      const hg = torch ? [1.2, -0.8, 0.17, -0.17, -0.42] : [1.2, 0, 0.17, -0.17, -0.42];
      vacG.set(hg[2], hg[3], hg[4]);
      gripHand(game.handLocal, hBx.set(0, Math.sin(hg[0]), -Math.cos(hg[0])), hBy.set(Math.cos(hg[1]), Math.sin(hg[1]), 0), vacG);
      if (torch) heldIt.makeRotationX(-Math.PI / 2).setPosition(vacG.x + HOLE.x, vacG.y + HOLE.y, vacG.z + HOLE.z);
      else if (heldId === "rod") { heldIt.makeRotationX(-1.05); hBy.set(0, -0.39 * 0.7, 0).applyMatrix4(heldIt); heldIt.setPosition(vacG.x + HOLE.x - hBy.x, vacG.y + HOLE.y - hBy.y, vacG.z + HOLE.z - hBy.z); }
      else if (heldId === "bone") heldIt.makeRotationFromQuaternion(heldQ.setFromUnitVectors(hBy.set(1, 0, 0), hBx.set(-0.45, 0.2, -1).normalize())).setPosition(vacG.x + HOLE.x, vacG.y + HOLE.y - 0.006, vacG.z + HOLE.z);
      else {
        heldIt.makeRotationFromQuaternion(heldQ.setFromUnitVectors(DOWN, hBx.set(-0.5, 0.1, -1).normalize())).multiply(heldS.makeRotationY(Math.PI / 2));
        heldIt.setPosition(vacG.x + HOLE.x - (heldId === "cheese" ? 0.055 : 0), vacG.y + HOLE.y - 0.01, vacG.z + HOLE.z + (heldId === "cheese" ? -0.01 : 0));
      }
      camera.updateMatrixWorld();
      heldM.copy(camera.matrixWorld).multiply(heldIt);
      heldM.decompose(held.position, held.quaternion, held.scale);
      held.scale.setScalar(held.userData.hold ?? (torch ? 1 : 1.2));
      held.updateMatrixWorld();
    }
    const tc = torchRef.current;
    if (game.click) {
      game.click = false;
      if (vacRef.current.held) game.interact = false;
      else if (heldId === "torch" && !game.hint) { game.torchOn = !game.torchOn; game.interact = false; sfx("objet/lampe_interrupteur", 0.8); }
    }
    const lit = game.headlamp && feet.y < -0.3 && mr.cine !== 1 && mr.look < 0;
    const safe = safeRef.current;
    const bk = backRef.current;
    if (!lit && !game.cine && !bk.on && feet.y < -0.7 && feet.y > -1.7 && game.locked) {
      bk.on = true;
      bk.t0 = now;
      game.approach = true;
      game.hand = -1;
      game.stand.set(planX(346), feet.y, planZ(178));
      game.handle.set(planX(346), 0.9, planZ(130));
      if (performance.now() - vo.block > 4000) { voice.flag("cave"); voice.attempt("cave", "VO-70", "VO-71"); }
      vo.block = performance.now();
    }
    if (bk.on && (Math.hypot(feet.x - game.stand.x, feet.z - game.stand.z) < 0.08 || now - bk.t0 > 3)) { bk.on = false; game.approach = false; }
    if (!lit && !game.cine && !bk.on && feet.y < -1.7 && feet.y < safe.y - 0.001) feet.copy(safe);
    else safe.copy(feet);
    if (tc) {
      tc.light.intensity = lit ? 25 : 0;
      ((tc.g.userData.lens as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = lit ? 4 : 0.3;
      if (lit) {
        tc.light.position.copy(camera.position).add(tmpV.set(0, 0.08, 0));
        tc.light.target.position.copy(tc.light.position).addScaledVector(camera.getWorldDirection(tmpV), 3);
        tc.light.target.updateMatrixWorld();
      }
    }
    let forced: Door | null = null;
    const u = unlock.current;
    if (u) {
      const e = now - u.t0, S = THREE.MathUtils.smoothstep;
      u.k.position.set(u.d.len - 0.07, 0.866, u.sd * (0.2 - 0.125 * S(e, 0, 0.35)));
      u.k.rotation.set((u.sd * Math.PI) / 2, -(Math.PI / 2) * S(e, 0.4, 0.75) * u.sd, 0);
      game.interact = false;
      if (e > 0.95) {
        if (u.d.lock) game.done.add("door:" + u.d.lock);
        u.d.lock = undefined;
        forced = u.d;
        unlock.current = null;
        gl.shadowMap.needsUpdate = true;
      }
    }
    if (game.cine) game.interact = false;
    if (game.interact || forced) {
      game.interact = false;
      if (forced) {
      } else if (onFight && free) {
        game.hand = -1;
        game.mini = "fight";
      } else if (onAstro && free) {
        game.hand = -1;
        game.mini = "space";
        voice.seq(["VO-102", "VO-103"]);
      } else if (onLego && free) {
        if (voice.has("dog")) voice.once("VO-108", "high");
        game.hand = -1;
        const lr = legoRef.current;
        camera.getWorldDirection(dropV).setY(0).normalize();
        lr.yaw = Math.PI / 2 + 0.4;
        lr.o.set(LEGO.x + 0.5, 0.06, LEGO.z - 0.22);
        lr.slot = LSLOTS.map(() => -1);
        lr.at = LSLOTS.map(() => -1);
        lr.ghosts.forEach((g, k) => { slotPos(k, g.position).setY(lr.o.y + 0.0115 * LS); g.rotation.y = lr.yaw + LSLOTS[k][2]; });
        lr.on = true;
        lr.done = false;
        game.mini = "lego";
        document.exitPointerLock();
        gl.domElement.style.cursor = "grab";
        gl.shadowMap.needsUpdate = true;
        window.dispatchEvent(new Event("lego-open"));
      } else if (onHole && free && !game.hintLocked) {
        game.hand = -1;
        if (mr.fed) {
          mr.look = 0;
          mr.out = -1;
          mr.s0.copy(camera.position);
          mr.q0.copy(camera.quaternion);
          game.cine = true;
        } else {
          game.keys.splice(game.keys.indexOf("cheese"), 1);
          const cg = c.keys.find((q) => q.id === "cheese")!.g;
          cg.visible = false;
          cg.userData.inHand = false;
          (cg.userData.hud as THREE.Group).visible = false;
          c.keys.splice(c.keys.findIndex((q) => q.id === "cheese"), 1);
          mr.fed = true;
          game.done.add("mice");
          voice.seq(["VO-83", "VO-84", "VO-85"]);
          sfx("ambiance/souris", 0.6);
          mh.food.visible = true;
          c.vase.shards.forEach((s) => { if (s.userData.mice) s.visible = true; });
          gl.shadowMap.needsUpdate = true;
        }
      } else if (onKennel && hasBone && free) {
        game.keys.splice(game.keys.indexOf("bone"), 1);
        game.hand = -1;
        const bg = legoRef.current.bone!;
        bg.visible = false;
        bg.userData.inHand = false;
        fedRef.current = true;
        game.done.add("dog");
        voice.play("VO-30", "high");
        sfx("objet/os", 0.7);
        sfx("chien/gemissement_merci", 0.8);
        c.vase.shards.forEach((s) => { if (s.userData.kennel && s.userData.kOut) { s.position.copy(s.userData.kOut as THREE.Vector3); s.updateMatrixWorld(); } });
        const lr = legoRef.current;
        bg.traverse((o) => { if (o.userData.baseMat) (o as THREE.Mesh).material = o.userData.baseMat; });
        bg.position.copy(c.kennel.root.localToWorld(tmpV.set(-0.03, 0.022, -0.34)));
        bg.quaternion.copy(c.kennel.root.quaternion).multiply(heldQ.setFromEuler(legoE.set(0, Math.PI / 2 + 0.35, -0.11)));
        bg.scale.setScalar(1);
        bg.visible = true;
        (bg.userData.hud as THREE.Group).visible = false;
        c.keys.splice(c.keys.findIndex((q) => q.id === "bone"), 1);
        gl.shadowMap.needsUpdate = true;
      } else if (onVac && free) {
        vr.held = true;
        voice.once("VO-41");
        (c.vac.userData.grip as THREE.Mesh).material = c.vac.userData.grip.userData.fpMat;
        game.hand = -1;
      } else if (vacDrop && free && !sofaHit && !peekHit) {
        vr.held = false;
        (c.vac.userData.grip as THREE.Mesh).material = c.vac.userData.grip.userData.ownMat;
        vr.run = 0;
        (c.vac.userData.stick as THREE.Object3D).quaternion.identity();
        game.carry = false;
        gl.shadowMap.needsUpdate = true;
      } else if (game.peek && !shardHit) {
        if (performance.now() - game.peekStart > 1300) {
          game.peek = false;
          game.peekEnd = performance.now();
        }
      } else if (peekHit && free && !shardHit) {
        game.hand = -1;
        const dx = feet.x - SQ.x, dz = feet.z - SQ.z;
        const sideX = Math.abs(dx) - SQ.D > Math.abs(dz) - SQ.L;
        const nx = sideX ? Math.sign(dx) || 1 : 0, nz = sideX ? 0 : Math.sign(dz) || 1;
        game.peekFrom.copy(feet);
        game.peekPos.set(
          sideX ? SQ.x + nx * (SQ.D + 0.42) : THREE.MathUtils.clamp(feet.x, SQ.x - SQ.D + 0.2, SQ.x + SQ.D - 0.2),
          feet.y,
          sideX ? THREE.MathUtils.clamp(feet.z, SQ.z - SQ.L + 0.25, SQ.z + SQ.L - 0.25) : SQ.z + nz * (SQ.L + 0.42),
        );
        game.peekYaw = Math.atan2(nx, nz);
        game.peek = true;
        game.peekStart = performance.now();
        voice.play(c.vase.shards.some((s) => s.userData.slide && s.visible && !s.userData.pk) ? "VO-32" : "VO-33", "low");
      } else if (game.sit) {
        if (!game.mini && performance.now() - game.sitStart > (game.sitApproach + 1.15) * 1000) {
          game.sit = false;
          game.standStart = performance.now();
          game.sitFrom.copy(game.feet);
          game.standTo.copy(game.sitPos).addScaledVector(game.sitDir, 0.67).setY(0.06);
        }
      } else if (sofaHit && free && !shardHit) {
        game.hand = -1;
        game.sit = true;
        if (SQ === SEATS[0]) voice.play("VO-15", "low");
        game.sitStart = performance.now();
        game.sitFrom.copy(game.feet);
        game.sitPos.set(SQ.x + SQ.sit, 0.42, sofaMid.z);
        game.sitDir.set(SQ.wc ? 0 : -1, 0, SQ.wc ? 1 : 0);
        game.sitYaw = Math.atan2(-game.sitDir.x, -game.sitDir.z);
        if (SQ.wc) {
          game.seatY = 0.545;
          game.sitPos.y = game.seatY - 0.09;
          game.sitPath = [game.feet.clone(), game.sitPos.clone().addScaledVector(game.sitDir, 0.42).setY(0.06)];
        } else {
          ray.set(tmpV.set(game.sitPos.x - 0.12, 1.2, game.sitPos.z), DOWN);
          ray.far = 1.2;
          const seat = ray.intersectObjects(scene.children, true).find((h) => {
            const m = (h.object as THREE.Mesh).material as THREE.Material;
            return (h.object as THREE.Mesh).isMesh && m.visible && !(m instanceof THREE.ShaderMaterial);
          });
          game.seatY = seat ? seat.point.y : 0.45;
          game.sitPos.y = game.seatY - 0.09;
          const front = new THREE.Vector3(game.sitPos.x - 0.42, 0.06, sofaMid.z);
          const path = [game.feet.clone()];
          if (game.feet.x > SQ.x - SQ.D - 0.05) {
            const ze = SQ.z + (Math.sign(game.feet.z - SQ.z) || 1) * (SQ.L + 0.3);
            if (Math.abs(game.feet.z - SQ.z) < SQ.L + 0.25) path.push(new THREE.Vector3(Math.max(game.feet.x, SQ.x + SQ.D + 0.1), 0.06, ze));
            path.push(new THREE.Vector3(SQ.x - SQ.D - 0.3, 0.06, ze));
          }
          path.push(front);
          game.sitPath = path;
        }
        const path = game.sitPath;
        let len = 0;
        for (let i = 1; i < path.length; i++) len += path[i].distanceTo(path[i - 1]);
        game.sitApproach = Math.max(0.45, len / 1.3);
      } else if (st.held) {
        st.held = false;
        game.press = false;
        c.stool.rotation.x = c.stool.rotation.z = 0;
        c.stool.position.y = 0;
        game.holding = false;
        st.meshes.forEach((o) => { o.userData.held = false; o.castShadow = true; });
        gl.shadowMap.needsUpdate = true;
      } else if (onFish && free && game.keys.includes("rod")) {
        const fr = fishRef.current;
        fr.sh = shardHit as THREE.Mesh;
        fr.on = true;
        fr.done = false;
        fr.lift = fr.dip = -1;
        fr.cam = 0;
        const rg = c.keys.find((q) => q.id === "rod")!.g;
        scene.attach(rg);
        rg.traverse((o) => { if (o.userData.fpMat) (o as THREE.Mesh).material = o.userData.fpMat; });
        rg.userData.inHand = true;
        fr.aim.copy(TUB);
        fr.hook.position.copy(TUB);
        game.mini = "fish";
        voice.play("VO-93");
        document.exitPointerLock();
        gl.domElement.style.cursor = "crosshair";
        window.dispatchEvent(new Event("lego-open"));
      } else if (shardHit && free && tooHigh) {
        voice.attempt("bathKey", "VO-44", "VO-45");
      } else if (shardHit && free && !onFish) {
        if (shardHit.userData.keyId && game.keys.length >= 3) {
          shardHit.visible = false;
          const di = game.hand >= 0 ? game.hand : 0;
          const dg = c.keys.find((q) => q.id === game.keys[di])!.g;
          scene.attach(dg);
          camera.getWorldDirection(dropV).setY(0).normalize();
          const dx = camera.position.x + dropV.x * 0.35, dz = camera.position.z + dropV.z * 0.35, a = Math.atan2(dropV.x, dropV.z);
          const torch = game.keys[di] === "torch";
          const bone = game.keys[di] === "bone" || game.keys[di] === "cheese";
          dg.position.set(dx, floorAt(dx, dz, camera.position.y - 0.2) + (torch ? 0.027 : bone ? 0 : 0.012), dz);
          if (torch) dg.rotation.set(0, a, Math.PI / 2); else if (bone) dg.rotation.set(0, a, 0); else dg.rotation.set(-Math.PI / 2, 0, a);
          dg.scale.setScalar(dg.userData.s0);
          dg.traverse((o) => { if (o.userData.shineMat) (o as THREE.Mesh).material = o.userData.shineMat; });
          dg.userData.inHand = false;
          dg.visible = true;
          game.keys[di] = shardHit.userData.keyId;
          game.hand = di;
          sfx("objet/ramasser", 0.6);
        } else {
          if (shardHit.userData.keyId) { if (shardHit.userData.keyId === "torch") game.headlamp = true; else game.keys.push(shardHit.userData.keyId); voKey(shardHit.userData.keyId as string); sfx(shardHit.userData.keyId === "cheese" ? "objet/fromage" : /^(parents|kids|bath)$/.test(shardHit.userData.keyId as string) ? "objet/cle" : "objet/ramasser", 0.7); } else { game.shards++; if (shardHit.userData.shelf) voice.play("VO-49", "high"); else voShard(); sfxPick(["objet/morceau"], 0.7, 0.12); }
          const po = pocketRef.current;
          if (po.o) endPocket(po.o);
          scene.attach(shardHit);
          po.o = shardHit;
          po.p0.copy(shardHit.position);
          shardHit.userData.pk = true;
          shardHit.traverse((o) => { if (o.userData.fpMat) (o as THREE.Mesh).material = o.userData.fpMat; });
          game.pocket = performance.now();
        }
        gl.shadowMap.needsUpdate = true;
      } else if (onVase && free) {
        game.hand = -1;
        const m = c.vase.mesh;
        const dx = camera.position.x - m.position.x, dz = camera.position.z - m.position.z, dl = Math.hypot(dx, dz) || 1;
        vs.dir.set(dx / dl, 0, dz / dl);
        vs.axis.set(vs.dir.z, 0, -vs.dir.x);
        vs.state = 1;
        m.attach(c.vase.label);
        vs.vel.copy(vs.dir).multiplyScalar(0.7);
        vs.spin = 0;
        vs.t = 0;
        game.poke = performance.now();
      } else if (onStool && free && !st.pending) {
        game.hand = -1;
        const sp = c.stool.position, r = c.stool.rotation.y;
        const side = Math.round(wrap(Math.atan2(feet.x - sp.x, feet.z - sp.z) - r) / (Math.PI / 2)) * (Math.PI / 2);
        st.ang = -side;
        game.stand.set(sp.x + Math.sin(r + side) * 0.4, feet.y, sp.z + Math.cos(r + side) * 0.4);
        game.handle.set(sp.x, 0.4, sp.z);
        game.approach = true;
        st.pending = now;
        sfxPick(["objet/tabouret_1", "objet/tabouret_2", "objet/tabouret_3", "objet/tabouret_4", "objet/tabouret_5"], 0.3, 0.05);
      } else if (drw && free && !game.hintOff) {
        game.hand = -1;
        drw.knob.getWorldPosition(tmpV);
        const far = flat(tmpV) - ARM;
        if (far > 0) {
          const dx = tmpV.x - feet.x, dz = tmpV.z - feet.z, dl = Math.hypot(dx, dz);
          game.stand.set(feet.x + (dx / dl) * far, feet.y, feet.z + (dz / dl) * far);
          game.approach = true;
        }
        pendDrawer.current = { d: drw, since: now };
      }
      const d = forced ?? (shardHit && free && !onFish ? undefined : door);
      if (d) {
        if (d.lock && !game.keys.includes(d.lock)) {
          d.shake = now;
          if (d.lock !== "front") game.seen.add("door:" + d.lock);
          doorSfx("verrouillee", 0.8);
          if (d.lock === "parents") voice.attempt("parents", "VO-60", "VO-61");
          else if (d.lock === "front") voice.play("VO-36", "low");
        } else if (d.lock) {
          if (d.lock === "parents") voice.once("VO-62");
          if (!unlock.current) {
            const h = d.group.position, nx = Math.sin(d.closed), nz = Math.cos(d.closed);
            const sd = Math.sign((feet.x - h.x) * nx + (feet.z - h.z) * nz) || 1;
            const k = c.keys.find((q) => q.id === d.lock)!.g;
            game.keys.splice(game.keys.indexOf(d.lock), 1);
            game.hand = -1;
            d.group.add(k);
            k.scale.setScalar(1.2);
            k.traverse((o) => { if (o.userData.baseMat) (o as THREE.Mesh).material = o.userData.baseMat; });
            k.visible = true;
            unlock.current = { d, k, t0: now, sd };
            doorSfx("deverrouille", 0.9);
          }
        } else if (d.target === d.closed) {
          game.hand = -1;
          const h = d.group.position;
          d.pending = d.open;
          d.openAt = Infinity;
          d.openedAt = Infinity;
          const nx = Math.sin(d.closed), nz = Math.cos(d.closed);
          const side = Math.sign((feet.x - h.x) * nx + (feet.z - h.z) * nz) || 1;
          const swing = Math.sign(Math.cos(d.open) * nx - Math.sin(d.open) * nz);
          game.pull = swing === side;
          game.push.set(-nx * side, 0, -nz * side).multiplyScalar(game.pull ? -1 : 1);
          d.lever = d.levers[side > 0 ? 1 : 0];
          d.lever.localToWorld(game.handle.set(-0.07, 0, (side > 0 ? 1 : -1) * 0.052));
          game.stand.set(game.handle.x + nx * side * 0.3 - Math.cos(d.closed) * 0.12, feet.y, game.handle.z + nz * side * 0.3 + Math.sin(d.closed) * 0.12);
          game.approach = true;
          waiting.current = { d, since: now };
        } else {
          game.hand = -1;
          d.target = d.closed;
        }
      }
    }

    const pd = pendDrawer.current;
    if (pd && (!game.approach || flat(game.stand) < 0.05 || now - pd.since > 2)) {
      game.approach = false;
      game.pull = false;
      game.push.set(0, 0, 0);
      game.busyDur = 1500;
      game.rel = 0.72;
      game.busyStart = performance.now();
      game.busy = game.busyStart + game.busyDur;
      pd.d.at = now + 0.3;
      if (!pd.d.target) {
        if (pd.d.group === c.fridge.low || pd.d.group === c.fridge.high) { if (!c.keys.some((q) => q.id === "cheese")) voice.play("VO-52", "low"); }
        else if (roomAt(pd.d.group.getWorldPosition(tmpV)) === 5) voice.random(["VO-64a", "VO-64b"], "low");
      }
      pd.d.knob.getWorldPosition(game.handle);
      activeDrawer.current = pd.d;
      pendDrawer.current = null;
    }
    const w = waiting.current;
    if (w && (flat(game.stand) < 0.05 || now - w.since > 2.5)) {
      game.approach = false;
      game.busyStart = performance.now();
      game.busy = game.busyStart + 3000;
      game.busyDur = 3000;
      game.rel = game.pull ? 0.36 : 0.82;
      w.d.openAt = now + (game.pull ? 0.75 : 0.85);
      w.d.openedAt = w.d.openAt;
      active.current = w.d;
      waiting.current = null;
    }
    if (active.current) {
      const a = active.current, lv = a.lever!;
      const dp = (performance.now() - game.busyStart) / 3000;
      const S = THREE.MathUtils.smoothstep;
      const push = S(dp, 0.19, 0.27) * (1 - S(dp, 0.4, 0.48)) * 0.6;
      a.levers.forEach((l) => (l.rotation.z = push));
      a.group.updateMatrixWorld(true);
      lv.localToWorld(game.handle.set(-0.07, 0, Math.sign(lv.position.z) * 0.052));
      if (performance.now() > game.busy) { a.levers.forEach((l) => (l.rotation.z = 0)); active.current = null; }
    }

    if (st.pending && (flat(game.stand) < 0.05 || now - st.pending > 2)) {
      st.pending = 0;
      game.approach = false;
      st.held = true;
      voice.once("VO-46");
      st.heldAt = now;
      st.dist = 0.4;
      game.holding = true;
      st.meshes.forEach((o) => { o.userData.held = true; o.castShadow = false; });
      gl.shadowMap.needsUpdate = true;
    }
    const shatter = (kick: boolean) => {
      const m = c.vase.mesh;
      vs.state = 2;
      sfx("objet/vase_casse", 1);
      m.visible = false;
      m.updateMatrixWorld();
      c.vase.shards.forEach((sh, i) => {
        const cc = sh.userData.c as THREE.Vector3;
        sh.position.copy(cc).applyMatrix4(m.matrixWorld);
        sh.quaternion.copy(m.quaternion);
        sh.visible = true;
        const rx = sh.position.x - m.position.x, rz = sh.position.z - m.position.z, rl = Math.hypot(rx, rz) || 1;
        const sp = 0.35 + ((i * 7) % 5) * 0.12, kf = 0.9 + (i % 4) * 0.25;
        sh.userData.v = kick ? new THREE.Vector3(vs.dir.x * kf + (rx / rl) * 0.4, 0.45 + ((i * 3) % 4) * 0.22, vs.dir.z * kf + (rz / rl) * 0.4) : new THREE.Vector3((rx / rl) * sp + vs.dir.x * 0.3, 0.5 + ((i * 3) % 4) * 0.2, (rz / rl) * sp + vs.dir.z * 0.3);
        sh.userData.w = new THREE.Vector3(Math.sin(i * 2.1) * 9, Math.cos(i * 1.7) * 9, Math.sin(i * 3.3) * 9);
        sh.userData.rest = false;
        sh.userData.fy = undefined;
      });
      const vol = (o: THREE.Mesh) => o.geometry.boundingBox!.getSize(tmpV).toArray().reduce((a, b) => a * b, 1);
      const tiny = c.vase.shards.reduce((a, b) => (vol(b) < vol(a) ? b : a));
      const bw = c.vase.bowl.getWorldPosition(new THREE.Vector3());
      const T = 0.6;
      bw.y += 0.022;
      tiny.userData.v = new THREE.Vector3((bw.x - tiny.position.x) / T, (bw.y - tiny.position.y + 4.9 * T * T) / T, (bw.z - tiny.position.z) / T);
      tiny.userData.fy = bw.y;
      tiny.userData.bowl = true;
      tiny.userData.tb = T;
      tiny.userData.to = bw;
      const sofa = c.vase.shards.filter((o) => o !== tiny).reduce((a, b) => (vol(b) > vol(a) ? b : a));
      const sf = new THREE.Vector3(planX(566), 0.08, planZ(352)), Ts = 0.9;
      sofa.userData.v = new THREE.Vector3((sf.x - sofa.position.x) / Ts, (sf.y - sofa.position.y + 4.9 * Ts * Ts) / Ts, (sf.z - sofa.position.z) / Ts);
      sofa.userData.tb = Ts;
      sofa.userData.to = sf;
      sofa.userData.bowl = true;
      sofa.userData.slide = new THREE.Vector3(planX(600), 0.062 + sofa.geometry.boundingBox!.getSize(tmpV).z / 2, planZ(352));
      const lb = c.vase.label;
      scene.attach(lb);
      vs.lab = { v: new THREE.Vector3(vs.dir.x * 1.6, 1.2, vs.dir.z * 1.6), w: new THREE.Vector3(2, 5, 3), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.random() * 6.28, Math.PI / 2, "YXZ")), rest: 0 };
      const at = m.position.clone();
      if (kick) at.addScaledVector(vs.dir, 0.4);
      const PAD = 0.2;
      const inFurniture = () => game.boxes.some((b) => b.min.y < 0.2 && b.max.y > 0.15 && b.max.y < 1.2 && at.x > b.min.x - PAD && at.x < b.max.x + PAD && at.z > b.min.z - PAD && at.z < b.max.z + PAD);
      for (let i = 0; i < 40 && inFurniture(); i++) at.addScaledVector(vs.dir, 0.03);
      at.y = floorAt(at.x, at.z) + 0.01;
      c.vase.shards.find((o) => o !== tiny && o !== sofa)!.userData.ash = true;
      const mk = (n: number, col: number, size: number, op: number) => {
        const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * 0.06;
          pos.set([at.x + Math.cos(a) * r, at.y + Math.random() * 0.08, at.z + Math.sin(a) * r], i * 3);
          const sp = 0.2 + Math.random() * (op < 1 ? 0.5 : 1.1);
          vel.set([Math.cos(a) * sp + vs.dir.x * 0.3, 0.2 + Math.random() * (op < 1 ? 0.7 : 1.3), Math.sin(a) * sp + vs.dir.z * 0.3], i * 3);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: col, size, map: dotTex(), alphaTest: op < 1 ? 0.01 : 0.4, transparent: op < 1, opacity: op, depthWrite: op >= 1 }));
        pts.frustumCulled = false;
        scene.add(pts);
        return { pts, vel };
      };
      const pileShape = new THREE.Shape();
      for (let i = 0; i <= 28; i++) {
        const a = (i / 28) * Math.PI * 2, r = 0.22 * (0.75 + 0.25 * Math.sin(a * 3 + 1) * Math.cos(a * 5));
        if (i) pileShape.lineTo(Math.cos(a) * r, Math.sin(a) * r); else pileShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      const pile = new THREE.Mesh(new THREE.ShapeGeometry(pileShape), ashShine);
      pile.rotation.x = -Math.PI / 2;
      pile.position.set(at.x + vs.dir.x * 0.08, at.y - 0.008, at.z + vs.dir.z * 0.08);
      pile.scale.setScalar(0.01);
      pile.receiveShadow = true;
      scene.add(pile);
      const mound = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), pile.material);
      mound.scale.set(0.17, 0.065, 0.14);
      mound.position.set(pile.position.x, at.y - 0.01, pile.position.z);
      scene.add(mound);
      vs.mound = mound;
      const ashS = c.vase.shards.find((o) => o.userData.ash)!;
      ashS.quaternion.setFromEuler(new THREE.Euler(-Math.PI / 2, 1.1, 0, "YXZ"));
      ashS.position.set(mound.position.x + 0.02, mound.position.y, mound.position.z);
      ashS.userData.rest = true;
      vs.ash = { grains: mk(140, 0x5a5652, 0.012, 1), dust: mk(50, 0xa29c94, 0.05, 0.5), pile, t: 0, y: at.y - 0.006 };
    };
    const cn = cineRef.current;
    if (!cn.on && !cn.done && game.locked && game.started && !vs.state) {
      cn.on = true;
      game.cine = true;
      game.fade = 1;
      cn.t = 0;
      cn.sPos.copy(camera.position);
      cn.sQuat.copy(camera.quaternion);
      const V = c.vase.mesh.position;
      cn.P0.set(planX(565), 0.9, planZ(250));
      cn.W.set(planX(491), 0.3, planZ(88) + 0.11);
      cn.fwd.set(cn.W.x - cn.P0.x, 0, cn.W.z - cn.P0.z).normalize();
      cn.right.set(-cn.fwd.z, 0, cn.fwd.x);
      cn.F.copy(cn.P0).addScaledVector(cn.fwd, 0.5).setY(0.17);
      cn.look.copy(cn.W).setY(0.4);
      cn.lk.copy(cn.look);
      cn.mice = c.mice.map((g) => ({ g, home: g.position.clone(), homeR: g.rotation.y, path: [], i: 0, n: 0, done: false }));
      c.mice.forEach((g) => (g.visible = false));
      cn.run = new THREE.CatmullRomCurve3([[660, 170], [575, 225], [480, 252], [438, 321], [478, 382], [545, 375], [551, 318], [565, 250]].map((q) => new THREE.Vector3(planX(q[0]), 0.9, planZ(q[1]))));
    }
    if (cn.on) {
      cn.t += delta;
      const RUN = 6.2, t = cn.t - RUN, V = c.vase.mesh.position;
      if (cn.endT < 0) game.fade = cn.t < 0.45 ? 1 : 1 - THREE.MathUtils.clamp((cn.t - 0.45) / 1.1, 0, 1);
      else game.fade = 0;
      if (cn.t < 0.4) return;
      if (t < 0 && cn.run) {
        const u = THREE.MathUtils.clamp((cn.t - 0.4) / (RUN - 0.4), 0, 1), e = 1 - (1 - u) * (1 - u) * (1 - 0.7 * u), sp = 1 - u * u * u;
        const pos = cn.run.getPointAt(e, floorO);
        pos.y += Math.abs(Math.sin(cn.t * 9)) * 0.04 * sp;
        const dn = THREE.MathUtils.smoothstep(u, 0.4, 0.55) * (1 - THREE.MathUtils.smoothstep(u, 0.85, 1));
        const ahead = cn.run.getPointAt(Math.min(1, e + 0.1), tmpV).setY(0.75 - dn * 0.6).lerp(cn.look, THREE.MathUtils.smoothstep(u, 0.8, 1));
        camera.position.copy(pos);
        camera.quaternion.setFromRotationMatrix(lookM.lookAt(pos, ahead, UP));
        camera.rotateZ(Math.sin(cn.t * 4.5) * 0.02 * sp);
        camera.updateMatrixWorld();
        if (sp > 0.2 && cn.t > cn.step) { cn.step = cn.t + 0.34; sfx(`pas/bois_${1 + Math.floor(Math.random() * 4)}`, 0.14, 1.1); }
        const b = cn.ball;
        const r = tmpV.set(1, 0, 0).applyQuaternion(camera.quaternion), f = runF.set(0, 0, -1).applyQuaternion(camera.quaternion);
        const fl = cn.run.getTangentAt(e, cn.bv).setY(0).normalize();
        const foot = floorO.copy(pos).setY(0.17).addScaledVector(fl, 0.42 + Math.max(0, Math.sin(cn.t * 6)) * 0.22);
        if (u < 0.45) {
          const toss = u > 0.1 && u < 0.3 ? Math.sin(((u - 0.1) / 0.2) * Math.PI) : 0;
          const put = THREE.MathUtils.smoothstep(u, 0.38, 0.45);
          camera.localToWorld(b.position.set(0, -0.045 + toss * 0.3 + Math.sin(cn.t * 9) * 0.01 * sp, -0.38 - toss * 0.06)).lerp(foot, put);
          b.rotateX(-delta * (2 + toss * 10));
          b.material = b.userData.ownMat;
          game.holding = put < 0.6;
          game.press = false;
          game.ball = put < 0.6;
          const gap = toss > 0.3 ? 0.13 + (toss - 0.3) * 0.25 : 0.13;
          game.handle.copy(b.position).addScaledVector(r, gap).addScaledVector(f, -0.02);
          game.gripL.copy(b.position).addScaledVector(r, -gap).addScaledVector(f, -0.02);
          if (toss > 0.3) { game.handle.y = Math.min(game.handle.y, camera.position.y - 0.25); game.gripL.y = Math.min(game.gripL.y, camera.position.y - 0.25); }
        } else {
          if (game.holding) { game.holding = false; game.ball = false; sfx("objet/ballon_rebond", 0.8, 1, 0, 0.28); }
          const dk = Math.floor(cn.t * 6 / (Math.PI * 2));
          if (dk !== cn.drib && sp > 0.2) { cn.drib = dk; sfx("objet/ballon_rebond", 0.4, 1.15, 2500, 0.22); }
          const prev = runF.copy(b.position);
          b.position.lerp(foot, 1 - Math.exp(-delta * 10));
          const mv = prev.sub(b.position);
          b.rotateOnWorldAxis(r.set(mv.z, 0, -mv.x).normalize(), -mv.length() / 0.11);
        }
        cn.held = false;
        shadowDirty.v = true;
        return;
      }
      const pos = floorO.copy(cn.P0);
      if (t > 0 && t < 0.35) { const k = Math.sin((t / 0.35) * Math.PI); pos.addScaledVector(cn.fwd, k * 0.12); pos.y -= k * 0.06; }
      let py = Math.sin(t * 1.3) * 0.03 + Math.sin(t * 2.9) * 0.012, pp = Math.sin(t * 1.7) * 0.02;
      if (cn.hitT >= 0) {
        const pt = t - cn.hitT, seq = [0, 0.45, -0.4, 0.3, -0.5, 0.2, -0.25, 0.4, 0];
        const si = Math.min(seq.length - 1, Math.floor(Math.max(0, pt - 0.15) / 0.32));
        cn.pan += (seq[si] - cn.pan) * (1 - Math.exp(-delta * 14));
        py += cn.pan + Math.sin(t * 9) * 0.015;
        pp += Math.sin(t * 7.3) * 0.02 - Math.min(pt, 1) * 0.05;
        pos.y += Math.sin(t * 11) * 0.006;
      }
      if (cn.cam) {
        camera.position.copy(pos);
        const tg = cn.hitT >= 0 ? tmpV.copy(V).setY(0.4).lerp(cn.look, 0.35) : cn.shot ? tmpV.copy(cn.ball.position) : cn.look;
        cn.lk.lerp(tg, 1 - Math.exp(-delta * (cn.shot && cn.hitT < 0 ? 9 : 4)));
        camera.quaternion.setFromRotationMatrix(lookM.lookAt(pos, cn.lk, UP));
        camera.rotateOnWorldAxis(UP, py);
        camera.rotateX(pp);
        camera.updateMatrixWorld();
      }
      const b = cn.ball;
      if (cn.held) {
        const hand = camera.localToWorld(new THREE.Vector3(0, -0.18 + Math.sin(t * 2.2) * 0.006, -0.36));
        b.position.copy(hand);
        game.holding = true;
        game.press = false;
        game.ball = true;
        b.material = b.userData.fpMat;
        game.handle.copy(b.position).addScaledVector(cn.right, 0.14).addScaledVector(cn.fwd, -0.02);
        game.gripL.copy(b.position).addScaledVector(cn.right, -0.14).addScaledVector(cn.fwd, -0.02);
      } else if (cn.held) {
        cn.held = false;
        b.material = b.userData.ownMat;
        game.holding = false;
        game.ball = false;
        cn.bv.copy(cn.fwd).multiplyScalar(0.5).setY(-0.3);
        cn.kicked = true;
      }
      if (!cn.kicked && !cn.held) { cn.kicked = true; cn.bv.set(0, 0, 0); }
      if (cn.kicked && cn.hitT < 0 && t > 0.15 && !cn.shot) {
        cn.shot = true;
        const T = 0.34, aim = cn.W;
        cn.bv.set((aim.x - b.position.x) / T, (aim.y - b.position.y + 4.9 * T * T) / T, (aim.z - b.position.z) / T);
        cn.fly1 = { t0: t, T, p0: b.position.clone(), v0: cn.bv.clone() };
      }
      const f1 = cn.fly1;
      if (f1 && !b.userData.fly) {
        const tau = Math.min(t - f1.t0, f1.T);
        b.position.copy(f1.p0).addScaledVector(f1.v0, tau).y -= 4.9 * tau * tau;
        b.rotateOnWorldAxis(cn.right, -delta * 20);
        if (tau >= f1.T) {
          sfx("objet/ballon_rebond", 1, 1, 0, 0.3);
          const T = 0.5, aim = V.clone().setY(V.y + 0.22);
          cn.bv.set((aim.x - b.position.x) / T, (aim.y - b.position.y + 4.9 * T * T) / T, (aim.z - b.position.z) / T);
          b.userData.fly = { t0: t, T, p0: b.position.clone(), v0: cn.bv.clone() };
        }
        shadowDirty.v = true;
      }
      const fly = b.userData.fly as { t0: number; T: number; p0: THREE.Vector3; v0: THREE.Vector3 } | undefined;
      if (cn.kicked && fly && cn.hitT < 0) {
        const tau = Math.min(t - fly.t0, fly.T);
        b.position.copy(fly.p0).addScaledVector(fly.v0, tau).y -= 4.9 * tau * tau;
        cn.bv.copy(fly.v0).y -= 9.8 * tau;
        b.rotateOnWorldAxis(cn.right, -cn.bv.dot(cn.fwd) * delta / 0.11);
        if (tau >= fly.T) {
          cn.hitT = t;
          cn.vo1 = voice.play("VO-01", "high");
          vs.dir.copy(cn.fwd).negate();
          shatter(true);
          sfx("objet/ballon_rebond", 0.9, 1.05, 0, 0.3);
          cn.bv.set(-cn.fwd.x * 1.1, 0.6, -cn.fwd.z * 1.1);
        }
        shadowDirty.v = true;
      } else if (cn.kicked && cn.cam && (!cn.fly1 || cn.hitT >= 0)) {
        cn.bv.y -= 9.8 * delta;
        b.position.addScaledVector(cn.bv, delta);
        b.rotateOnWorldAxis(cn.right, -cn.bv.dot(cn.fwd) * delta / 0.11);
        if (b.position.y < 0.17) {
          b.position.y = 0.17;
          if (cn.bv.y < -0.6) sfx("objet/ballon_rebond", Math.min(0.9, -cn.bv.y * 0.3), 1.05, 0, 0.28);
          cn.bv.y = Math.abs(cn.bv.y) * 0.5;
          if (cn.bv.y < 0.3) cn.bv.y = 0;
          cn.bv.x *= Math.exp(-delta * 1.5);
          cn.bv.z *= Math.exp(-delta * 1.5);
        }
        if (b.position.x < planX(421) + 0.11 && b.position.y < 0.66) { b.position.x = planX(421) + 0.11; if (cn.bv.x < -0.4) sfx("objet/ballon_rebond", 0.6, 1.1, 0, 0.28); cn.bv.x = Math.abs(cn.bv.x) * 0.5; }
        shadowDirty.v = true;
      }
      if (cn.hitT >= 0 && t > cn.hitT + 5.2 && cn.mice.length && !cn.mice[0].path.length) {
        const holes = (c as unknown as { holes: { p: THREE.Vector3; out: THREE.Vector3 }[] }).holes;
        const carry = c.vase.shards.filter((o) => !o.userData.bowl && !o.userData.ash).sort((a, b2) => a.position.z - b2.position.z);
        cn.mice.forEach((m, k) => {
          const hl = holes[k % holes.length];
          m.g.position.set(hl.p.x, 0.06, hl.p.z);
          m.g.visible = true;
          m.path.push({ p: hl.out.clone() });
          let cur = hl.out.clone();
          const left = carry.filter((_, j2) => j2 % 3 === k);
          while (left.length) {
            left.sort((a, b2) => a.position.distanceTo(cur) - b2.position.distanceTo(cur));
            const sh = left.shift()!;
            m.path.push({ p: sh.position.clone().setY(0.06), sh });
            cur = sh.position;
          }
          m.path.push({ p: hl.out.clone() }, { p: hl.p.clone() });
        });
      }
      cn.mice.forEach((m) => {
        if (m.done || !m.path.length) return;
        const wp = m.path[m.i];
        const dx = wp.p.x - m.g.position.x, dz = wp.p.z - m.g.position.z, dl = Math.hypot(dx, dz);
        const step = 2.3 * delta;
        if (dl <= step + 0.02) {
          m.g.position.x = wp.p.x;
          m.g.position.z = wp.p.z;
          if (wp.sh) {
            m.g.attach(wp.sh);
            wp.sh.position.set(0, 0.1 + m.n * 0.022, -0.01);
            wp.sh.quaternion.setFromEuler(new THREE.Euler(-Math.PI / 2, m.n * 1.3, 0));
            wp.sh.scale.setScalar(1);
            m.n++;
          }
          m.i++;
          if (m.i >= m.path.length) { m.done = true; m.g.visible = false; }
        } else {
          m.g.position.x += (dx / dl) * step;
          m.g.position.z += (dz / dl) * step;
          const yaw = Math.atan2(dx, dz);
          let dy = yaw - m.g.rotation.y;
          dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          m.g.rotation.y += dy * Math.min(1, delta * 12);
        }
        m.g.position.y = 0.06 + Math.abs(Math.sin(t * 26 + m.home.x * 40)) * 0.006;
      });
      if (!cn.vo2 && cn.vo1 && cn.mice.every((m) => m.path.length > 0 && !m.path.slice(m.i).some((step) => step.sh))) {
        cn.vo2 = true;
        voice.play("VO-02", "normal");
      }
      if (cn.mice.some((m) => m.path.length && !m.done)) shadowDirty.v = true;
      if (cn.endT < 0 && cn.hitT >= 0 && t > cn.hitT + 1.6) cn.endT = t;
      if (cn.cam && cn.endT >= 0) {
        cn.cam = false;
        game.cine = false;
        cn.done = true;
        game.ready = true;
        game.feet.set(cn.P0.x, 0.06, cn.P0.z);
        game.spawn.copy(game.feet);
      }
      if (!cn.cam && !cn.placed && (cn.mice.every((m) => m.done) || t > cn.hitT + 25)) {
        cn.placed = true;
        game.shardsPlaced = true;
        window.dispatchEvent(new Event("mice-placed"));
        gl.shadowMap.needsUpdate = true;
        const flat = (sh: THREE.Mesh, x: number, z: number, y?: number) => {
          scene.attach(sh);
          sh.quaternion.setFromEuler(new THREE.Euler(-Math.PI / 2, Math.random() * 6.28, 0, "YXZ"));
          sh.position.set(x, (y ?? floorAt(x, z)) + sh.geometry.boundingBox!.getSize(floorO).z / 2, z);
        };
        const carried = c.vase.shards.filter((o) => !o.userData.bowl && !o.userData.ash);
        const spots: ((sh: THREE.Mesh) => void)[] = [
          (sh) => { flat(sh, planX(341), planZ(482), -2.68); sh.userData.mice = true; },
          (sh) => flat(sh, planX(1205), planZ(420), 0.062),
          (sh) => {
            c.mobile.attach(sh);
            sh.userData.mobile = true;
            const a = 0.8, x = Math.cos(a) * 0.24, z = Math.sin(a) * 0.24, top = -0.3, y = -0.95;
            sh.position.set(x, y, z);
            sh.quaternion.identity();
            const str = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, top - y - 0.04, 4), new THREE.MeshStandardMaterial({ color: 0xf4f1ea }));
            str.position.set(x, (top + y + 0.04) / 2, z);
            c.mobile.add(str);
          },
          (sh) => {
            const p = c.kennel.root.localToWorld(new THREE.Vector3(0.02, 0, -0.33));
            flat(sh, p.x, p.z, 0.065);
            sh.userData.kennel = true;
            sh.userData.kOut = c.kennel.root.localToWorld(new THREE.Vector3(0.17, 0, -0.48)).setY(sh.position.y);
          },
          (sh) => { flat(sh, planX(170), planZ(462), 0.16); sh.userData.fish = true; },
          (sh) => {
            scene.attach(sh);
            sh.quaternion.setFromAxisAngle(UP, -Math.PI / 2 - (sh.userData.mid as number));
            sh.userData.shelf = true;
            sh.position.set(planX(961), floorAt(planX(961), planZ(265.5), 1.0) + sh.geometry.boundingBox!.getSize(floorO).y / 2, planZ(265.5));
          },
          (sh) => {
            scene.attach(sh);
            sh.position.set(planX(368) - 0.06, 0.06 + 0.34 * 0.88 + 0.02, planZ(474) + 0.05);
            sh.quaternion.setFromEuler(new THREE.Euler(0.3, 0.9, 0.25));
          },
          ...[[760, 150], [680, 535], [1080, 200], [1050, 340], [330, 380]].map((f) => (sh: THREE.Mesh) => flat(sh, planX(f[0]), planZ(f[1]))),
        ];
        carried.forEach((sh, i) => { spots[i % spots.length](sh); sh.visible = !sh.userData.mice || miceRef.current.fed; sh.userData.rest = true; });
        cn.mice.forEach((m) => { m.g.position.copy(m.home); m.g.rotation.y = m.homeR; m.g.visible = false; });
        shadowDirty.v = true;
      }
      if (cn.placed && t > cn.endT + 1.05) {
        game.fade = 0;
        cn.on = false;
        cn.done = true;
        game.ready = true;
        voice.once("VO-03");
      }
    }
    if (cn.kicked && !cn.cam) {
      const b = cn.ball, bp = b.position, r = 0.11, v = cn.bv;
      const pdx = bp.x - feet.x, pdz = bp.z - feet.z, pd = Math.hypot(pdx, pdz) || 1, reach = CHILD.radius + r;
      if (pd < reach && bp.y < feet.y + 0.7 && delta > 0) {
        const nx = pdx / pd, nz = pdz / pd;
        bp.x = feet.x + nx * reach;
        bp.z = feet.z + nz * reach;
        const pv = ((feet.x - cn.pf.x) * nx + (feet.z - cn.pf.z) * nz) / delta, vn = v.x * nx + v.z * nz, want = Math.max(pv * 1.7, 0.3);
        if (vn < want) { v.x += nx * (want - vn); v.z += nz * (want - vn); if (pv > 1.5) v.y = Math.max(v.y, 1.2); }
      }
      cn.pf.copy(feet);
      v.y -= 9.8 * delta;
      bp.addScaledVector(v, delta);
      const fy = floorAt(bp.x, bp.z, bp.y - r + 0.06) + r;
      if (bp.y < fy) {
        bp.y = fy;
        v.y = Math.abs(v.y) > 0.6 ? Math.abs(v.y) * 0.5 : 0;
        const f = Math.exp(-delta * 1.1);
        v.x *= f;
        v.z *= f;
      }
      for (const bx of game.boxes) {
        if (bx.max.y <= bp.y - r + 0.03 || bx.min.y >= bp.y + r) continue;
        const cx = THREE.MathUtils.clamp(bp.x, bx.min.x, bx.max.x), cz = THREE.MathUtils.clamp(bp.z, bx.min.z, bx.max.z);
        const dx = bp.x - cx, dz = bp.z - cz, d = Math.hypot(dx, dz);
        if (d >= r || d === 0) continue;
        const nx = dx / d, nz = dz / d, vn = v.x * nx + v.z * nz;
        bp.x = cx + nx * r;
        bp.z = cz + nz * r;
        if (vn < 0) { v.x -= 1.6 * vn * nx; v.z -= 1.6 * vn * nz; }
      }
      const sp = Math.hypot(v.x, v.z);
      if (sp > 0.01) { b.rotateOnWorldAxis(tmpV.set(v.z / sp, 0, -v.x / sp), (sp * delta) / r); shadowDirty.v = true; }
    }
    if (vs.state === 1) {
      const m = c.vase.mesh;
      vs.t += delta;
      vs.spin = Math.min(vs.spin + delta * 9, 5);
      m.rotateOnWorldAxis(vs.axis, vs.spin * delta);
      m.position.addScaledVector(vs.vel, delta);
      if (vs.t > 0.18) vs.vel.y -= 9.8 * delta;
      shadowDirty.v = true;
      if (m.position.y < 0.1) shatter(false);
    } else if (vs.state === 2) {
      let moving = false;
      c.vase.shards.forEach((sh) => {
        if (sh.userData.rest || sh.parent !== scene) return;
        moving = true;
        const v = sh.userData.v as THREE.Vector3, w = sh.userData.w as THREE.Vector3;
        if (!(sh.userData.bowl && sh.userData.tb <= 0)) v.y -= 9.8 * delta;
        sh.position.addScaledVector(v, delta);
        const wl = w.length();
        if (wl > 0.01) sh.rotateOnWorldAxis(tmpV.copy(w).divideScalar(wl), wl * delta);
        if (!sh.userData.bowl && sh.position.x < planX(400)) { sh.position.x = planX(400); v.x = Math.abs(v.x) * 0.3; }
        sh.updateMatrixWorld();
        vaseBox.setFromObject(sh, true);
        if (sh.userData.bowl) {
          sh.userData.tb -= delta;
          if (sh.userData.tb <= 0) {
            const sl = sh.userData.slide as THREE.Vector3 | undefined;
            if (!sl) { sh.position.copy(sh.userData.to); sh.userData.rest = true; return; }
            w.set(0, 0, 0);
            v.set(0, 0, 0);
            sh.quaternion.slerp(flatQ, Math.min(1, delta * 12));
            sh.position.lerp(sl, Math.min(1, delta * 4));
            if (sh.position.distanceTo(sl) < 0.01) { sh.position.copy(sl); sh.quaternion.copy(flatQ); sh.userData.rest = true; }
            return;
          }
          return;
        }
        if (sh.userData.fy === undefined && vaseBox.min.y < 0.3) sh.userData.fy = floorAt(sh.position.x, sh.position.z);
        const fy = (sh.userData.fy as number | undefined) ?? 0.062;
        if (vaseBox.min.y < fy) {
          sh.position.y += fy - vaseBox.min.y;
          if (sh.userData.bowl) { v.set(0, 0, 0); w.set(0, 0, 0); sh.userData.rest = true; return; }
          v.y = Math.abs(v.y) * 0.28;
          v.x *= 0.55;
          v.z *= 0.55;
          w.multiplyScalar(0.45);
          if (v.y < 0.25 && Math.hypot(v.x, v.z) < 0.08) sh.userData.rest = true;
        }
      });
      shadowDirty.v = true;
      if (!moving) { vs.state = 3; gl.shadowMap.needsUpdate = true; }
    }
    const lab = vs.lab;
    if (lab && lab.rest < 1) {
      const lb = c.vase.label;
      if (!lab.rest && lb.position.y > 0.12) {
        lab.v.y -= 9.8 * delta;
        lab.v.multiplyScalar(Math.exp(-delta * 1.5));
        lb.position.addScaledVector(lab.v, delta);
        lb.rotateOnWorldAxis(tmpV.copy(lab.w).normalize(), lab.w.length() * delta);
        if (lb.position.x < planX(402)) lb.position.x = planX(402);
      } else {
        lab.rest = Math.min(1, lab.rest + delta * 3.5);
        lb.position.y += (-0.06 - lb.position.y) * Math.min(1, delta * 10);
        lb.quaternion.slerp(lab.q, Math.min(1, delta * 10));
        if (lab.rest >= 1) { lb.position.y = -0.06; lb.quaternion.copy(lab.q); }
      }
    }
    if (shadowDirty.v && ++shadowDirty.n % 40 === 0) { gl.shadowMap.needsUpdate = true; shadowDirty.v = false; }
    const ash = vs.ash;
    if (ash && ash.t < 6) {
      ash.t += delta;
      ash.pile.scale.setScalar(Math.min(1, 0.01 + ash.t * 1.6));
      ([[ash.grains, 9.8, 0.4], [ash.dust, 0.5, 2.2]] as const).forEach(([sys, grav, drag]) => {
        const pa = sys.pts.geometry.attributes.position as THREE.BufferAttribute, p = pa.array as Float32Array, v = sys.vel;
        const k = Math.exp(-drag * delta);
        for (let i = 0; i < p.length; i += 3) {
          if (p[i + 1] <= ash.y && v[i + 1] === 0) continue;
          v[i] *= k;
          v[i + 2] *= k;
          v[i + 1] = v[i + 1] * k - grav * delta;
          p[i] += v[i] * delta;
          p[i + 1] += v[i + 1] * delta;
          p[i + 2] += v[i + 2] * delta;
          if (p[i] < planX(399)) { p[i] = planX(399); v[i] = 0; }
          if (p[i + 1] < ash.y) { p[i + 1] = ash.y; v[i] = v[i + 1] = v[i + 2] = 0; }
        }
        pa.needsUpdate = true;
      });
      (ash.dust.pts.material as THREE.PointsMaterial).opacity = 0.55 * Math.max(0, 1 - ash.t / 3.5);
      if (ash.t >= 3.5) ash.dust.pts.visible = false;
    }
    if (st.held) {
      const ox = c.stool.position.x, oz = c.stool.position.z, oy = c.stool.rotation.y;
      const yaw = Math.atan2(-dir.x, -dir.z);
      const ramp = THREE.MathUtils.smoothstep(now - st.heldAt, 0.1, 0.45);
      const k = (1 - Math.exp(-delta * 7)) * ramp, kr = (1 - Math.exp(-delta * 3.5)) * ramp;
      const tx = feet.x - Math.sin(yaw) * st.dist, tz = feet.z - Math.cos(yaw) * st.dist;
      c.stool.position.x += (tx - ox) * k;
      c.stool.position.z += (tz - oz) * k;
      const lag = Math.hypot(c.stool.position.x - tx, c.stool.position.z - tz), ml = 0.1 + 0.5 * (1 - ramp);
      if (lag > ml) { c.stool.position.x = tx + (c.stool.position.x - tx) * ml / lag; c.stool.position.z = tz + (c.stool.position.z - tz) * ml / lag; }
      c.stool.rotation.y += wrap(yaw + st.ang - oy) * kr;
      const sv = Math.min(1, Math.hypot(c.stool.position.x - ox, c.stool.position.z - oz) / Math.max(delta, 1e-3) / 0.8);
      st.sv += (sv - st.sv) * (1 - Math.exp(-delta * 8));
      c.stool.rotation.z = Math.sin(now * 17) * 0.012 * st.sv;
      c.stool.rotation.x = Math.sin(now * 11 + 1) * 0.008 * st.sv;
      c.stool.position.y = Math.abs(Math.sin(now * 17)) * 0.004 * st.sv;
      c.stool.updateMatrixWorld(true);
      st.box.setFromObject(c.stool);
      st.box.min.y = 0.12;
      st.box.expandByScalar(-0.01);
      const hitIdx = game.boxes.findIndex((b, i) => b.max.y > 0.12 && !st.idx.includes(i) && b.intersectsBox(st.box));
      const blockedStool = hitIdx >= 0;
      if (blockedStool) {
        c.stool.position.x = ox;
        c.stool.position.z = oz;
        c.stool.rotation.y = oy;
        c.stool.updateMatrixWorld(true);
      }
      st.meshes.forEach((o) => (o.userData.held = !blockedStool));
      c.stool.worldToLocal(tmpV.copy(feet));
      const pl = Math.hypot(tmpV.x, tmpV.z - 0.1) || 1, ux = tmpV.x / pl, uz = (tmpV.z - 0.1) / pl;
      const ex = Math.abs(ux) > 1e-3 ? 0.17 / Math.abs(ux) : 1e9, ezz = Math.abs(uz) > 1e-3 ? 0.08 / Math.abs(uz) : 1e9, e = Math.min(ex, ezz);
      const hx = ux * e, hz = 0.1 + uz * e;
      const sx = Math.abs(ux) > Math.abs(uz) ? 0 : 0.13, sz = Math.abs(ux) > Math.abs(uz) ? 0.07 : 0;
      st.dist += (Math.max(0.28, 0.34 + hx * ux + hz * uz) - st.dist) * (1 - Math.exp(-delta * 4));
      game.handle.set(hx + sx, 0.54, hz + sz);
      game.gripL.set(hx - sx, 0.54, hz - sz);
      c.stool.localToWorld(game.handle);
      c.stool.localToWorld(game.gripL);
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      if ((game.handle.x - game.gripL.x) * rx + (game.handle.z - game.gripL.z) * rz < 0) { tmpV.copy(game.handle); game.handle.copy(game.gripL); game.gripL.copy(tmpV); }
      game.press = true;
      st.idx.forEach((i) => game.boxes[i].setFromObject(game.colliders[i]));
    }
    const ad = activeDrawer.current;
    if (ad) {
      if (ad.at !== undefined && now >= ad.at) { ad.target = ad.target ? 0 : 1; ad.at = undefined; }
      ad.knob.getWorldPosition(game.handle);
      if (performance.now() > game.busy) activeDrawer.current = null;
    }
    const pinned = game.shoveBlocked;
    game.shove.set(0, 0, 0);
    const pushOut = (idx: number[], fx: number, fz: number) => {
      let hitAny = false;
      idx.forEach((i) => {
        const b = game.boxes[i];
        if (b.max.y < feet.y + 0.1 || b.min.y > feet.y + 1.0) return;
        const cx = THREE.MathUtils.clamp(feet.x, b.min.x, b.max.x), cz = THREE.MathUtils.clamp(feet.z, b.min.z, b.max.z);
        let dx = feet.x - cx, dz = feet.z - cz;
        const dd = Math.hypot(dx, dz), r = CHILD.radius + 0.02;
        if (dd >= r) return;
        hitAny = true;
        if (dd > 1e-4) { dx /= dd; dz /= dd; } else { const fl = Math.hypot(fx, fz) || 1; dx = fx / fl; dz = fz / fl; }
        game.shove.x += dx * (r - dd);
        game.shove.z += dz * (r - dd);
      });
      return hitAny;
    };
    c.drawers.forEach((d) => {
      if (sndT.get(d) !== d.target) {
        if (sndT.has(d)) { const f = d.group === c.fridge.low || d.group === c.fridge.high; sfx(`meuble/${f ? "frigo" : "tiroir"}_${d.target > d.t ? "ouvre" : "ferme"}`, 0.6, 0.95 + Math.random() * 0.1); }
        sndT.set(d, d.target);
      }
      if (Math.abs(d.target - d.t) < 0.001) return;
      const pt = d.t;
      d.t += (d.target - d.t) * (1 - Math.exp(-delta * 4));
      const apply = () => {
        if (d.ang !== undefined) d.group.rotation.y = d.ang * d.t;
        else d.group.position.copy(d.out!).multiplyScalar(d.t);
        d.group.updateMatrixWorld(true);
        d.idx.forEach((i) => game.boxes[i].setFromObject(game.colliders[i]));
      };
      apply();
      d.group.getWorldPosition(tmpV);
      const ox = d.out ? d.out.x : feet.x - tmpV.x, oz = d.out ? d.out.z : feet.z - tmpV.z;
      if (pushOut(d.idx, ox, oz) && pinned && d.t > pt) { d.t = pt; apply(); }
      gl.shadowMap.needsUpdate = true;
    });

    c.doors.forEach((d) => {
      if (d.shake !== undefined) {
        const k = (now - d.shake) / 0.5;
        if (k < 1) {
          d.group.rotation.y = d.closed + Math.sin(k * 42) * 0.014 * (1 - k);
          d.levers.forEach((l) => (l.rotation.z = Math.abs(Math.sin(k * 30)) * 0.35 * (1 - k)));
          d.group.updateMatrixWorld(true);
          gl.shadowMap.needsUpdate = true;
          return;
        }
        d.shake = undefined;
        d.levers.forEach((l) => (l.rotation.z = 0));
        d.group.rotation.y = d.closed;
      }
      if (d.pending !== undefined && now >= (d.openAt ?? 0)) { d.target = d.pending; d.pending = undefined; }
      const diff = wrap(d.target - d.group.rotation.y);
      if (sndT.get(d) !== d.target) {
        if (sndT.has(d)) { if (d.target === d.closed) shut.add(d); else { shut.delete(d); sfx("porte/ouvre", 0.6, 0.95 + Math.random() * 0.1, 0, 1.8); } }
        sndT.set(d, d.target);
      }
      if (shut.has(d) && Math.abs(diff) < 0.03) { shut.delete(d); doorSfx("ferme", 0.9); }
      if (Math.abs(diff) < 0.0005) return;
      const pr = d.group.rotation.y;
      d.group.rotation.y += diff * (1 - Math.exp(-delta * (d.target === d.closed ? 3 : 2.2)));
      gl.shadowMap.needsUpdate = true;
      d.group.updateMatrixWorld(true);
      const h = d.group.position, a = d.group.rotation.y;
      const ux = Math.cos(a), uz = -Math.sin(a);
      const rx = feet.x - h.x, rz = feet.z - h.z;
      const along = THREE.MathUtils.clamp(rx * ux + rz * uz, 0, d.len);
      const px = rx - ux * along, pz = rz - uz * along, pd = Math.hypot(px, pz), r = CHILD.radius + 0.05;
      if (pd < r && feet.y < 1.5 && feet.y > h.y - 0.4) {
        const side = Math.sign(rx * Math.sin(pr) + rz * Math.cos(pr)) || 1;
        const nx = Math.sin(a) * side, nz = Math.cos(a) * side;
        game.shove.x += nx * (r - pd);
        game.shove.z += nz * (r - pd);
        if (pinned) { d.group.rotation.y = pr; d.group.updateMatrixWorld(true); }
      }
      d.idx.forEach((i) => game.boxes[i].setFromObject(game.colliders[i]));
    });
  });

  return null;
}
