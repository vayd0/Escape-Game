"use client";
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { planX, planZ } from "@/lib/buildHouse";
import { game } from "@/lib/game";
import { voice } from "@/lib/voice";
import { sfx, sfxPick } from "@/lib/sfx";
import { binds } from "@/lib/keys";

const SHUT = 0.14, DARK = 1, INTRO = 6;
const gP = new THREE.Vector3(), gT = new THREE.Vector3();
const Y0 = 0.743, LZ = planZ(471), XMIN = planX(1004), XMAX = planX(1096);
const P0 = planX(1062), E0 = planX(1022), GLUE_X = planX(1005);
const SPEED = 0.3, JUMP = 1.4, GRAV = 7, ATK = 0.42;
const LEFT = ["KeyA", "KeyQ", "ArrowLeft"], RIGHT = ["KeyD", "ArrowRight"], FWD = ["KeyW", "KeyZ", "ArrowUp"], BACK = ["KeyS", "ArrowDown"];
const DESK = [[planX(999), planX(1031), planZ(417), planZ(497.5)], [planX(1031), planX(1098), planZ(468), planZ(497.5)]];
const onDesk = (p: { px: number; pz: number }) => {
  let bx = p.px, bz = p.pz, bd = Infinity;
  for (const [x0, x1, z0, z1] of DESK) { const x = Math.min(x1, Math.max(x0, p.px)), z = Math.min(z1, Math.max(z0, p.pz)), d = (x - p.px) ** 2 + (z - p.pz) ** 2; if (d < bd) { bd = d; bx = x; bz = z; } }
  p.px = bx;
  p.pz = bz;
};
const UP = new THREE.Vector3(0, 1, 0), XA = new THREE.Vector3(1, 0, 0);

type Rig = { fg: THREE.Object3D; root: THREE.Group; hips: THREE.Group; torso: THREE.Group; head: THREE.Group; legs: THREE.Group[]; arms: THREE.Group[]; fist: THREE.Vector3; face: THREE.Vector3; p0: THREE.Vector3; r0: THREE.Euler };
type Shot = { m: THREE.Group; v: THREE.Vector3; on: boolean; low?: boolean; body?: THREE.Group; ring?: THREE.Mesh; glow?: THREE.Sprite; trail?: THREE.Sprite[]; hist?: THREE.Vector3[]; age?: number };
type Burst = { flash: THREE.Sprite; ring: THREE.Mesh; parts: THREE.Sprite[]; vel: THREE.Vector3[]; t: number };
type Pose = { walk: number; guard: number; air: number; tilt: number; fall: number; kneel: number; twist: number; bob: number; fa: number; arm: number; armZ?: number; back: number; step?: number };
const smoother = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);

function rig(fg: THREE.Object3D, c: { legX: number; legY: number; armX: number; armY: number; armMinX: number; headY: number; fist: number[]; face: number[] }): Rig {
  fg.updateMatrixWorld(true);
  const root = new THREE.Group(), hips = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group();
  fg.add(root);
  root.add(hips);
  torso.position.y = c.legY;
  hips.add(torso);
  head.position.y = c.headY - c.legY;
  torso.add(head);
  const legs = [-1, 1].map((sd) => { const g = new THREE.Group(); g.position.set(sd * c.legX, c.legY, 0); hips.add(g); return g; });
  const arms = [-1, 1].map((sd) => { const g = new THREE.Group(); g.position.set(sd * c.armX, c.armY - c.legY, 0); torso.add(g); return g; });
  fg.updateMatrixWorld(true);
  [...fg.children].forEach((o) => {
    if (!(o as THREE.Mesh).isMesh) return;
    const sd = o.position.x < 0 ? 0 : 1;
    if (o.position.y < c.legY - 0.002) legs[sd].attach(o);
    else if (o.position.y >= c.headY - 0.001) head.attach(o);
    else if (Math.abs(o.position.x) > c.armMinX && o.position.y < c.armY + 0.012) arms[sd].attach(o);
    else torso.attach(o);
  });
  return { fg, root, hips, torso, head, legs, arms, fist: new THREE.Vector3(...c.fist), face: new THREE.Vector3(...c.face), p0: fg.position.clone(), r0: fg.rotation.clone() };
}

function pose(R: Rig, dt: number, o: Pose) {
  const k = 1 - Math.exp(-dt * 16);
  const ease = (g: THREE.Object3D, x: number, y: number, z: number) => { g.rotation.x += (x - g.rotation.x) * k; g.rotation.y += (y - g.rotation.y) * k; g.rotation.z += (z - g.rotation.z) * k; };
  const sw = Math.sin(o.walk) * 0.6 * (1 - o.air) * (1 - o.kneel);
  const breathe = Math.sin(o.bob * 2);
  const back = o.fa === 0 ? 1 : 0;
  ease(R.legs[back], sw - o.air * 0.9 + o.kneel * 1.45 - o.guard * 0.25 * (1 - o.kneel), 0, (back ? 1 : -1) * 0.1 * o.guard);
  ease(R.legs[1 - back], -sw - o.air * 0.35 - o.kneel * 0.85 + o.guard * 0.2 * (1 - o.kneel), 0, (back ? -1 : 1) * 0.1 * o.guard);
  const out = (i: number) => (i === 0 ? -1 : 1);
  ease(R.arms[o.fa], o.arm - o.air * 0.6, 0, out(o.fa) * ((o.armZ ?? 0.2) + o.air * 0.9));
  ease(R.arms[1 - o.fa], -0.95 * o.guard - breathe * 0.07 - o.air * 1.5 + o.kneel * 0.9, 0, out(1 - o.fa) * (0.15 * o.guard + o.air * 1.0 + o.kneel * 0.15));
  ease(R.torso, -o.tilt + 0.14 * o.guard + o.kneel * 0.35 + breathe * 0.025 * o.guard, o.twist, 0);
  ease(R.head, o.tilt * 0.6 - o.kneel * 0.25 - breathe * 0.03, -o.twist * 0.6, Math.sin(o.bob * 0.7) * 0.06 * o.guard);
  R.hips.position.y = -o.kneel * 0.017 - o.guard * 0.003 + Math.abs(breathe) * 0.0015 * o.guard - (o.step ?? 0) * 0.002;
  R.hips.position.z = (o.step ?? 0) * 0.008;
  R.root.rotation.x = -o.fall;
  R.root.position.y = Math.sin(Math.min(o.fall, Math.PI / 2)) * 0.018;
  R.root.position.z = -Math.sin(Math.min(o.fall, Math.PI / 2)) * 0.01 * o.back;
}

export default function Fight() {
  const { scene, camera, gl } = useThree();
  const s = useRef({ said: false,
    st: 0, t: 0, ph: "intro", kt: 0, it: 0, ft: 0,
    keys: new Set<string>(), fire: false, jump: false,
    me: null as Rig | null, foe: null as Rig | null, eyes: [] as THREE.MeshStandardMaterial[],
    px: P0, py: 0, vy: 0, atk: -1, fired: false, flinch: 0, walk: 0, heal: false, face: -1, land: 0,
    ex: E0, etT: 0, et: 0, fall: 0, down: 0, kneel: 0, eth: 1.6, ew: -1, etype: false, ewalk: 0, egoal: E0, ethrow: 0, emv: 0, ewk: 0,
    balls: [] as Shot[], sticks: [] as Shot[], sparks: [] as Burst[], heals: [] as THREE.Sprite[], pz: LZ, cyaw: 0, cpitch: 0.45, head: -Math.PI / 2, dyaw: 0,
    cp: new THREE.Vector3(), ct: new THREE.Vector3(), p0: new THREE.Vector3(), q0: new THREE.Quaternion(),
    m: new THREE.Matrix4(), up: new THREE.Vector3(0, 1, 0), a: new THREE.Vector3(), b: new THREE.Vector3(), q: new THREE.Quaternion(),
  });

  useEffect(() => {
    const r = s.current;
    const g = new THREE.Group();
    const cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    const cx = cv.getContext("2d")!, gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,0.85)"); gr.addColorStop(0.55, "rgba(255,255,255,0.25)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
    const gtex = new THREE.CanvasTexture(cv);
    const spr = (col: number, op = 1) => new THREE.Sprite(new THREE.SpriteMaterial({ map: gtex, color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    const core = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
    const shell = new THREE.MeshBasicMaterial({ color: 0x7ff0ff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const ringM = new THREE.MeshBasicMaterial({ color: 0x9ff6ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const sg = new THREE.SphereGeometry(1, 16, 12), tg = new THREE.TorusGeometry(1, 0.09, 6, 28);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Group(), body = new THREE.Group();
      m.add(body);
      const c = new THREE.Mesh(sg, core); c.scale.setScalar(0.0055); body.add(c);
      const sh = new THREE.Mesh(sg, shell); sh.scale.setScalar(0.0085); body.add(sh);
      const ring = new THREE.Mesh(tg, ringM); ring.scale.setScalar(0.011); ring.rotation.y = Math.PI / 2; body.add(ring);
      const glow = spr(0x4fd8ff, 0.9); glow.scale.setScalar(0.05); m.add(glow);
      m.visible = false;
      g.add(m);
      const trail = Array.from({ length: 10 }, (_, j) => { const t = spr(j % 2 ? 0x8ff4ff : 0x3aa8ff, 0.6 * (1 - j / 10)); t.visible = false; g.add(t); return t; });
      r.balls.push({ m, v: new THREE.Vector3(), on: false, body, ring, glow, trail, hist: trail.map(() => new THREE.Vector3()), age: 0 });
    }
    for (let i = 0; i < 4; i++) {
      const flash = spr(0xffffff); flash.visible = false; g.add(flash);
      const ring = new THREE.Mesh(tg, ringM.clone()); ring.visible = false; g.add(ring);
      const parts = Array.from({ length: 8 }, () => { const p = spr(0x9ff6ff); p.visible = false; g.add(p); return p; });
      r.sparks.push({ flash, ring, parts, vel: parts.map(() => new THREE.Vector3()), t: 1 });
    }
    for (let i = 0; i < 14; i++) { const h = spr(0x7dff9e, 0.9); h.visible = false; g.add(h); r.heals.push(h); }
    const wood = new THREE.MeshStandardMaterial({ color: 0xe8c48a, roughness: 0.8 }), head = new THREE.MeshStandardMaterial({ color: 0xc8322a, roughness: 0.6 });
    const stG = new THREE.BoxGeometry(0.042, 0.0026, 0.0026), hdG = new THREE.SphereGeometry(0.0032, 10, 8);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Group();
      m.add(new THREE.Mesh(stG, wood));
      const hd = new THREE.Mesh(hdG, head); hd.position.x = 0.021; hd.scale.set(1.3, 1, 1); m.add(hd);
      m.children.forEach((o) => { o.castShadow = true; });
      m.visible = false;
      g.add(m);
      r.sticks.push({ m, v: new THREE.Vector3(), on: false });
    }
    g.traverse((o) => { o.frustumCulled = false; });
    scene.add(g);
    g.traverse((o) => { o.visible = true; });
    g.position.y = -30;
    gl.compile(g, camera, scene);
    g.position.y = 0;
    [...r.balls, ...r.sticks].forEach((b) => { b.m.visible = false; b.trail?.forEach((t) => { t.visible = false; }); });
    r.sparks.forEach((p) => { p.flash.visible = p.ring.visible = false; p.parts.forEach((q) => { q.visible = false; }); });
    r.heals.forEach((h) => { h.visible = false; });
    const kd = (e: KeyboardEvent) => {
      if (!r.st) return;
      r.keys.add(e.code);
      if (e.repeat) return;
      if (e.code === binds.jump) r.jump = true;
      if (e.code === binds.interact) r.fire = true;
    };
    const ku = (e: KeyboardEvent) => r.keys.delete(e.code);
    const mm = (e: MouseEvent) => { if (r.ph !== "loot") return; r.cyaw -= e.movementX * 0.004; r.cpitch = THREE.MathUtils.clamp(r.cpitch + e.movementY * 0.003, 0.08, 1.2); };
    window.addEventListener("mousemove", mm);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    return () => {
      scene.remove(g);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("mousemove", mm);
    };
  }, [scene, camera, gl]);

  useFrame((state, delta) => {
    const r = s.current;
    const dt = Math.min(delta, 0.033), now = state.clock.elapsedTime;
    if (r.st === 0) {
      if (game.mini !== "fight") return;
      r.st = 1;
      r.t = 0;
    }
    r.t += Math.min(delta, 0.1);
    game.fight = r.st === 2 && (r.ph === "fight" || r.ph === "ko" || (r.ph === "intro" && r.it > 0.75));
    if (r.st === 1) {
      game.blink = Math.min(1, r.t / SHUT);
      if (r.t >= SHUT) enter();
      return;
    }
    if (r.st === 5) {
      game.flash = Math.max(0, 1 - r.t / 1.1);
      if (r.t >= 1.1) { r.st = 0; game.flash = 0; }
      return;
    }
    if (r.st !== 2) return;
    game.blink = r.t < DARK ? 1 : Math.max(0, 1 - (r.t - DARK) / SHUT);
    game.hint = game.hintHold = false;
    gl.shadowMap.needsUpdate = true;
    if (r.t > DARK && !game.locked && r.ph !== "got") {
      game.resume = true;
      r.keys.clear();
      r.jump = r.fire = false;
      return;
    }
    if (r.ph === "intro" && r.t > DARK) { r.it = Math.min(1, r.it + dt / INTRO); if (!r.said && r.it > 0.7) { r.said = true; voice.play("VO-69", "high"); } if (r.it >= 1) { r.ph = "fight"; r.ft = 0; sfx("combat/fight", 0.9); } }
    if (r.ph === "fight") r.ft += dt;
    const live = r.ph === "fight" || r.ph === "loot";
    game.fightMsg = r.ph === "fight" && r.ft < 1.3 ? "FIGHT !" : r.ph === "ko" && r.kt < 2.4 ? "K.O." : "";
    player(dt, now, live);
    if (r.ph !== "loot" && r.ph !== "got") enemy(dt, now, r.ph === "fight");
    shots(dt, now);
    if (r.ph === "ko") {
      r.kt += dt;
      const off = THREE.MathUtils.smoothstep(r.kt, 1.4, 2.8);
      r.eyes.forEach((m) => { m.emissiveIntensity = 1.6 * (1 - off); m.color.setRGB(1 - 0.85 * off, 0.23 * (1 - off) + 0.03, 0.16 * (1 - off) + 0.03); });
      if (r.kt > 4.2) { voice.play("VO-112", "high"); r.ph = "loot"; game.won = true; game.glueLit = 1; r.cyaw = 0; r.cpitch = 0.45; r.head = -Math.PI / 2; }
    }
    camShot(dt);
    if (r.ph === "loot") loot();
    if (r.ph === "got") {
      r.kt += dt;
      game.flash = Math.min(1, r.kt / 0.18);
      if (r.kt >= 0.3) leave();
    }
    r.jump = r.fire = false;
  });

  function player(dt: number, now: number, live: boolean) {
    const r = s.current, R = r.me!;
    const has = (l: string[]) => live && l.some((c) => r.keys.has(c));
    const free = r.ph === "loot";
    const run = live && (r.keys.has(binds.run) || r.keys.has("ShiftRight")) ? 1.8 : 1;
    let mv = (has(LEFT) ? 1 : 0) - (has(RIGHT) ? 1 : 0);
    const ground = r.py <= 0;
    const attacking = r.atk >= 0;
    if (free) {
      const fw = (has(FWD) ? 1 : 0) - (has(BACK) ? 1 : 0), sd = -mv;
      const sy = Math.sin(r.cyaw), cy = Math.cos(r.cyaw);
      let mx = fw * sy - sd * cy, mz = fw * cy + sd * sy;
      const l = Math.hypot(mx, mz);
      mv = l > 0 ? 1 : 0;
      if (l > 0) {
        mx /= l; mz /= l;
        r.px += mx * SPEED * run * dt;
        r.pz += mz * SPEED * run * dt;
        const d = Math.atan2(mx, mz) - r.head;
        r.head += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-dt * 12));
      }
      onDesk(r);
    } else {
      if (live) r.px += mv * SPEED * run * dt * (r.flinch > 0 ? 0.3 : attacking && ground ? 0.35 : 1);
      r.px = THREE.MathUtils.clamp(r.px, r.ph === "ko" ? XMIN : r.ex + 0.06, XMAX);
    }
    if (r.jump && ground && live) { r.vy = JUMP; r.land = 0; }
    r.vy -= GRAV * dt;
    const wasAir = r.py > 0;
    r.py = Math.max(0, r.py + r.vy * dt);
    if (r.py <= 0 && r.vy < 0) { r.vy = 0; if (wasAir) r.land = 1; }
    r.land = Math.max(0, r.land - dt * 5);
    if (mv && ground) r.walk += dt * 17 * (run > 1 ? 1.5 : 1);
    r.flinch -= dt;
    if (r.fire && r.ph === "fight" && r.atk < 0) { r.atk = 0; r.fired = false; }
    let arm = -1.05 - Math.sin(now * 6) * 0.08, twist = 0, step = 0, armZ = 0.25;
    if (attacking) {
      r.atk += dt / ATK;
      const a = r.atk;
      if (a < 0.38) { const w = smoother(a / 0.38); arm = -1.05 + w * 1.6; twist = w * 0.55; armZ = 0.25 + w * 0.35; step = -w * 0.5; }
      else if (a < 0.55) { const w = smoother((a - 0.38) / 0.17); arm = 0.55 - w * 2.25; twist = 0.55 - w * 1.0; armZ = 0.6 - w * 0.55; step = -0.5 + w * 1.5; }
      else { const w = smoother((a - 0.55) / 0.45); arm = -1.7 + w * 0.65; twist = -0.45 * (1 - w); armZ = 0.05 + w * 0.2; step = 1 - w; }
      if (!r.fired && a >= 0.46) { r.fired = true; fire(); sfx("combat/whoosh", 0.5, 1.1); }
      if (r.atk >= 1) r.atk = -1;
    }
    if (r.heal) {
      game.fhp = Math.min(1, game.fhp + dt / 1.4);
      if (game.fhp >= 1) r.heal = false;
    }
    const sq = 1 - r.land * 0.18 + (r.vy > 0.3 ? 0.08 : 0);
    R.fg.position.set(r.px, Y0 + r.py, r.pz);
    R.fg.rotation.set(0, free ? r.head : -Math.PI / 2, 0);
    R.root.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    pose(R, dt, { walk: r.walk, guard: free ? 0.25 : 1, air: r.py > 0.004 ? 1 : 0, tilt: Math.max(0, r.flinch) * 2.4, fall: 0, kneel: r.land * 0.25, twist, bob: now * 3, fa: 0, arm: free ? -0.2 : arm, armZ, back: 1, step });
  }

  function enemy(dt: number, now: number, live: boolean) {
    const r = s.current, R = r.foe!;
    if (r.down > 0) { r.down -= dt; r.fall = Math.PI / 2; if (r.down <= 0) r.fall = 1.0; }
    else r.fall = Math.max(0, r.fall - dt * 1.4);
    r.etT = Math.max(0, r.etT - dt * 2.2);
    if (r.ph === "ko") { r.fall = Math.PI / 2; r.etT = 0; }
    r.et += (r.etT - r.et) * (1 - Math.exp(-dt * (r.etT > r.et ? 18 : 6)));
    const kneelT = r.ph === "ko" ? 0 : THREE.MathUtils.clamp((1 - game.ehp - 0.15) * 1.35, 0, 1);
    r.kneel += (kneelT - r.kneel) * (1 - Math.exp(-dt * 3));
    const up = r.down <= 0 && r.fall < 0.3 && r.ph === "fight";
    let mv = 0;
    if (up && live) {
      r.ewalk -= dt;
      if (r.ewalk <= 0) { r.ewalk = 0.8 + Math.random() * 1.2; r.egoal = THREE.MathUtils.clamp(r.px - 0.28 - Math.random() * 0.2, XMIN + 0.04, E0 + 0.12); }
      const d = r.egoal - r.ex;
      if (Math.abs(d) > 0.01 && r.ew < 0) { mv = Math.sign(d); r.ex += mv * 0.1 * (1 - r.kneel * 0.7) * dt; }
      if (r.ew < 0) {
        r.eth -= dt;
        if (r.eth <= 0) { r.ew = 0.55; r.etype = Math.random() < 0.5; }
      } else {
        r.ew -= dt;
        if (r.ew <= 0) { throwStick(r.etype); r.ethrow = 0.3; r.eth = 1.1 + Math.random() * 1.2 * (0.4 + game.ehp * 0.6); r.ew = -1; }
      }
    }
    if (mv) r.ewk += dt * 12;
    r.ethrow -= dt;
    r.ex = THREE.MathUtils.clamp(r.ex, XMIN + 0.02, r.px - 0.06);
    R.fg.position.set(r.ex, Y0, LZ);
    R.fg.rotation.set(0, Math.PI / 2, 0);
    const wind = r.ew >= 0 ? smoother(1 - r.ew / 0.55) : 0, rel = r.ethrow > 0 ? smoother(r.ethrow / 0.3) : 0;
    const arm = r.etype ? -1.0 - wind * 1.9 + rel * 1.6 : -1.0 + wind * 1.6 - rel * 1.2;
    pose(R, dt, {
      walk: r.ewk, guard: up ? 1 : 0.3, air: 0, tilt: r.et, fall: r.fall, kneel: r.kneel, twist: (r.etype ? -0.35 : 0.35) * wind - rel * 0.3, bob: now * 2.6, fa: 1, arm: r.ph === "intro" ? -0.6 - Math.sin(now * 5) * 0.3 : arm, armZ: 0.2 + wind * 0.25, back: 1,
    });
  }

  function fire() {
    const r = s.current, R = r.me!;
    const b = r.balls.find((x) => !x.on);
    if (!b) return;
    b.on = true;
    b.m.visible = true;
    R.fg.updateMatrixWorld(true);
    R.arms[0].localToWorld(b.m.position.copy(R.fist));
    b.m.position.z = r.pz;
    b.v.set(-2.7, 0.1, 0);
    b.age = 0;
    b.hist!.forEach((h) => h.copy(b.m.position));
    b.trail!.forEach((t) => { t.visible = true; t.position.copy(b.m.position); });
    spark(b.m.position, 0x9ff6ff, 0.6);
  }

  function throwStick(high: boolean) {
    const r = s.current;
    const st = r.sticks.find((x) => !x.on);
    if (!st) return;
    st.on = true;
    st.low = !high;
    st.m.visible = true;
    st.m.position.set(r.ex + 0.03, Y0 + (high ? 0.058 : 0.02) - r.kneel * 0.01, LZ);
    st.v.set(high ? 0.5 : 0.45, 0, 0);
  }

  function spark(p: THREE.Vector3, col: number, size = 1) {
    const sp = s.current.sparks.find((x) => x.t >= 1) ?? s.current.sparks[0];
    sp.t = 0;
    sp.flash.position.copy(p);
    sp.flash.material.color.setHex(col);
    sp.flash.visible = sp.ring.visible = true;
    sp.ring.position.copy(p);
    sp.ring.userData.size = size;
    sp.flash.userData.size = size;
    (sp.ring.material as THREE.MeshBasicMaterial).color.setHex(col);
    sp.parts.forEach((q, i) => {
      q.visible = true;
      q.position.copy(p);
      q.material.color.setHex(i % 2 ? 0xffffff : col);
      const a = (i / sp.parts.length) * Math.PI * 2 + Math.random() * 0.5;
      sp.vel[i].set(Math.cos(a), Math.sin(a) + 0.4, (Math.random() - 0.5) * 0.6).multiplyScalar((0.25 + Math.random() * 0.35) * size);
    });
  }

  function shots(dt: number, now: number) {
    const r = s.current;
    for (const b of r.balls) {
      if (!b.on) continue;
      b.v.x *= Math.exp(-dt * 1.1);
      b.v.y -= 0.55 * dt;
      b.m.position.addScaledVector(b.v, dt);
      const sp = b.v.length();
      b.age! += dt;
      r.q.setFromUnitVectors(XA, r.a.copy(b.v).normalize());
      b.body!.quaternion.copy(r.q);
      const st = 1 + sp * 0.9, w = Math.sin(now * 40 + b.m.position.x * 50) * 0.1;
      b.body!.scale.set(st, (1 + w) / Math.sqrt(st), (1 - w) / Math.sqrt(st));
      b.ring!.rotation.x += dt * 30;
      b.ring!.scale.setScalar(0.011 * (1 + Math.sin(now * 50) * 0.18));
      b.glow!.scale.setScalar(0.045 * (1 + Math.sin(now * 37) * 0.15) * Math.min(1, b.age! * 12 + 0.3));
      b.hist!.unshift(b.hist!.pop()!.copy(b.m.position));
      b.trail!.forEach((t, j) => { t.position.lerp(b.hist![j], 0.9); t.scale.setScalar((0.028 - j * 0.0022) * (0.7 + sp * 0.15)); });
      const top = 0.14 * Math.cos(Math.min(r.fall, 1.5)) - r.kneel * 0.017;
      if (r.ph === "fight" && r.down <= 0 && Math.abs(b.m.position.x - r.ex) < 0.03 && Math.abs(b.m.position.z - LZ) < 0.03 && b.m.position.y > Y0 + 0.004 && b.m.position.y < Y0 + top + 0.012) {
        b.on = false;
        b.m.visible = false;
        b.trail!.forEach((t) => { t.visible = false; });
        spark(b.m.position, 0x9ff6ff, 1.4);
        sfxPick(["combat/coup", "combat/coup_2"], 0.7, 0.1);
        game.ehp = Math.max(0, game.ehp - 0.1);
        const weak = 1 - game.ehp;
        r.etT = Math.min(1.1, r.etT + 0.35 + weak * 0.5);
        r.ex -= 0.012 + weak * 0.025;
        r.ew = -1;
        if (game.ehp <= 0) { r.ph = "ko"; r.kt = 0; r.down = 99; sfx("combat/ko", 0.8); sfx("combat/ko_voix", 0.9); }
      } else if (b.m.position.y < Y0 || b.m.position.x < XMIN - 0.15) { b.on = false; b.m.visible = false; b.trail!.forEach((t) => { t.visible = false; }); if (b.m.position.y < Y0) spark(b.m.position, 0x5fe8ff, 0.8); }
    }
    for (const st of r.sticks) {
      if (!st.on) continue;
      st.m.position.addScaledVector(st.v, dt);
      st.m.rotation.z += dt * (st.low ? -22 : 16);
      const H = 0.13, py = Y0 + r.py, sy = st.m.position.y;
      if (r.ph === "fight" && Math.abs(st.m.position.x - r.px) < 0.02 && sy + 0.02 > py + 0.004 && sy - 0.02 < py + H) {
        st.on = false;
        st.m.visible = false;
        spark(st.m.position, 0xffb04a, 1);
        sfxPick(["combat/coup", "combat/coup_2"], 0.6, 0.1);
        game.fhp = Math.max(0, game.fhp - 0.15);
        voice.random(["VO-113a", "VO-113b"], "low");
        r.flinch = 0.25;
        r.px += 0.03;
        if (game.fhp < 0.25 && !r.heal) { r.heal = true; sfx("objet/boire_gorgees", 0.7); }
      } else if (st.m.position.x > XMAX + 0.15) { st.on = false; st.m.visible = false; }
    }
    for (const p of r.sparks) {
      if (p.t >= 1) continue;
      p.t = Math.min(1, p.t + dt / 0.4);
      const sz = p.ring.userData.size as number, e = 1 - (1 - p.t) * (1 - p.t);
      p.flash.scale.setScalar((0.02 + Math.sin(Math.min(1, p.t * 3) * Math.PI) * 0.07) * sz);
      p.flash.material.opacity = Math.max(0, 1 - p.t * 2.5);
      p.ring.scale.setScalar((0.006 + e * 0.05) * sz);
      (p.ring.material as THREE.MeshBasicMaterial).opacity = (1 - p.t) * 0.9;
      p.parts.forEach((q, i) => {
        p.vel[i].y -= dt * 1.2;
        q.position.addScaledVector(p.vel[i], dt);
        q.scale.setScalar(0.012 * (1 - p.t) * sz);
        q.material.opacity = 1 - p.t;
      });
      if (p.t >= 1) { p.flash.visible = p.ring.visible = false; p.parts.forEach((q) => { q.visible = false; }); }
    }
    r.heals.forEach((h, i) => {
      if (!r.heal && (!h.visible || h.material.opacity <= 0.02)) { h.visible = false; return; }
      h.visible = true;
      const ph = (now * 0.9 + i / r.heals.length) % 1, a = i * 2.4 + now * 2;
      h.position.set(r.px + Math.cos(a) * 0.028, Y0 + r.py + ph * 0.15, r.pz + Math.sin(a) * 0.028);
      h.scale.setScalar(0.014 * Math.sin(ph * Math.PI) + 0.004);
      h.material.opacity = (r.heal ? 0.9 : Math.max(0, h.material.opacity - dt * 3)) * Math.sin(ph * Math.PI);
    });
    game.fheal = r.heal;
  }

  function side(pos: THREE.Vector3, tgt: THREE.Vector3) {
    const r = s.current;
    const loot = r.ph === "loot" || r.ph === "got";
    const a = loot ? Math.min(r.px, GLUE_X + 0.25) : r.ex, b2 = loot ? Math.max(r.px, GLUE_X) : r.px;
    const mid = (a + b2) / 2, gap = Math.abs(b2 - a);
    const d = THREE.MathUtils.clamp(gap * 0.48 + 0.17, 0.26, 0.6);
    pos.set(mid, Y0 + 0.06 + d * 0.3, LZ - d);
    tgt.set(mid, Y0 + 0.05, LZ + (loot ? 0.08 : 0.02));
  }

  function faceShot(pos: THREE.Vector3, tgt: THREE.Vector3, dist: number) {
    const R = s.current.foe!;
    R.fg.updateMatrixWorld(true);
    R.head.localToWorld(tgt.copy(R.face));
    R.head.localToWorld(pos.copy(R.face).setZ(R.face.z + 1)).sub(tgt).normalize();
    pos.multiplyScalar(dist).add(tgt);
  }

  function camShot(dt: number) {
    const r = s.current;
    const k = 1 - Math.exp(-dt * 4);
    if (r.ph === "intro") {
      faceShot(r.a, r.b, 0.065);
      r.a.y += 0.004;
      r.a.z -= 0.025;
      game.duel!.glue.updateMatrixWorld(true);
      game.duel!.glue.getWorldPosition(gT);
      gP.copy(gT).add(r.cp.set(0.05, 0.04, -0.14));
      const g1 = smoother(THREE.MathUtils.clamp((r.it - 0.14) / 0.16, 0, 1));
      const g2 = smoother(THREE.MathUtils.clamp((r.it - 0.46) / 0.54, 0, 1));
      r.a.lerp(gP, g1);
      r.b.lerp(gT, g1);
      r.a.lerp(gT, 0.18 * THREE.MathUtils.smoothstep(r.it, 0.28, 0.46));
      side(r.cp, r.ct);
      r.cp.lerpVectors(r.a, r.cp, g2).y += Math.sin(Math.PI * g2) * 0.06;
      r.ct.lerpVectors(r.b, r.ct, g2);
    } else if (r.ph === "ko" && r.kt > 0.5) {
      faceShot(r.a, r.b, 0.075);
      r.a.z -= 0.04;
      const e = THREE.MathUtils.smoothstep(r.kt, 0.5, 2.2);
      r.cp.lerp(r.a, Math.max(k, e * 0.15));
      r.ct.lerp(r.b, Math.max(k, e * 0.2));
      r.foe!.head.getWorldQuaternion(r.q);
      r.up.lerp(r.a.set(0, 1, 0).applyQuaternion(r.q), k);
    } else if (r.ph === "loot" || r.ph === "got") {
      const d = 0.3, cp = Math.cos(r.cpitch);
      r.a.set(r.px - Math.sin(r.cyaw) * d * cp, Y0 + r.py + 0.04 + Math.sin(r.cpitch) * d, r.pz - Math.cos(r.cyaw) * d * cp);
      r.a.x = Math.max(r.a.x, planX(998.5));
      r.a.z = Math.min(r.a.z, planZ(499));
      r.b.set(r.px, Y0 + r.py + 0.05, r.pz);
      r.cp.lerp(r.a, k * 1.5);
      r.ct.lerp(r.b, Math.min(1, k * 3));
    } else {
      side(r.a, r.b);
      r.cp.lerp(r.a, k);
      r.ct.lerp(r.b, k);
    }
    if (r.ph !== "ko") r.up.lerp(UP, k).normalize();
    camera.position.copy(r.cp);
    r.m.lookAt(r.cp, r.ct, r.up.normalize());
    camera.quaternion.setFromRotationMatrix(r.m);
  }

  function loot() {
    const r = s.current, glue = game.duel!.glue;
    glue.updateMatrixWorld(true);
    glue.localToWorld(r.a.set(0, 0.005, 0));
    const near = Math.hypot(r.px - r.a.x, r.pz - r.a.z) < 0.1 && r.py < 0.01;
    if (near && glue.visible) {
      game.hint = true;
      game.hintText = "Ramasser";
      game.hintOff = game.hintLocked = false;
      camera.updateMatrixWorld();
      game.hintPos.copy(r.a).setY(r.a.y + 0.05).project(camera);
      game.hintTilt[0] = game.hintTilt[1] = 0;
      if (r.fire) {
        if (game.keys.length < 3) { game.keys.push("glue"); glue.visible = false; }
        r.ph = "got";
        r.kt = 0;
        game.hint = false;
      }
    }
  }

  function enter() {
    const r = s.current, d = game.duel!;
    if (!r.me) {
      r.me = rig(d.me, { legX: 0.014, legY: 0.031, armX: 0.031, armY: 0.072, armMinX: 0.025, headY: 0.079, fist: [0, -0.038, 0.004], face: [0, 0.019, 0.017] });
      r.foe = rig(d.foe, { legX: 0.015, legY: 0.033, armX: 0.034, armY: 0.078, armMinX: 0.028, headY: 0.083, fist: [0, -0.04, 0.01], face: [0, 0.022, 0.017] });
      d.foe.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const mt = m.material as THREE.MeshStandardMaterial;
        if (mt.emissive && mt.emissiveIntensity > 1) { m.material = mt.clone(); r.eyes.push(m.material as THREE.MeshStandardMaterial); }
      });
    }
    r.p0.copy(camera.position);
    r.q0.copy(camera.quaternion);
    r.ph = "intro";
    r.it = 0;
    r.up.set(0, 1, 0);
    r.px = P0; r.pz = LZ; r.py = 0; r.vy = 0; r.atk = -1; r.said = false; r.flinch = 0; r.heal = false; r.face = -1; r.land = 0;
    r.ex = E0; r.egoal = E0; r.etT = r.et = 0; r.fall = 0; r.kneel = 0; r.down = 0; r.eth = 2; r.ew = -1; r.ewalk = 0; r.ethrow = 0;
    game.fhp = game.ehp = 1;
    r.eyes.forEach((m) => { m.emissiveIntensity = 1.6; m.color.setHex(0xff3b2a); });
    r.cp.set((P0 + E0) / 2, Y0 + 0.09, LZ - 0.45);
    r.ct.set((P0 + E0) / 2, Y0 + 0.055, LZ);
    r.keys.clear();
    r.st = 2;
    r.t = 0;
  }

  function leave() {
    const r = s.current, R = r.me!;
    R.fg.position.copy(R.p0);
    R.fg.rotation.copy(R.r0);
    [...R.legs, ...R.arms, R.torso, R.head, R.root].forEach((p) => p.rotation.set(0, 0, 0));
    R.root.scale.set(1, 1, 1);
    R.root.position.set(0, 0, 0);
    R.hips.position.set(0, 0, 0);
    [...r.balls, ...r.sticks].forEach((b) => { b.on = false; b.m.visible = false; b.trail?.forEach((t) => { t.visible = false; }); });
    r.heal = false;
    r.heals.forEach((h) => { h.visible = false; });
    camera.position.copy(r.p0);
    camera.quaternion.copy(r.q0);
    game.mini = "";
    game.fight = false;
    game.fightMsg = "";
    game.blink = 0;
    game.hint = false;
    r.keys.clear();
    if (!game.locked) { game.resume = true; game.lock(); }
    gl.shadowMap.needsUpdate = true;
    r.st = 5;
    r.t = 0;
  }

  return null;
}
