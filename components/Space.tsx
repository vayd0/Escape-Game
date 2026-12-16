"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { game } from "@/lib/game";

type Kind = "grass" | "sand" | "gas" | "candy" | "crystal";
const O = new THREE.Vector3(0, -60, 0);
const PLANETS = ([
  { c: [0, 0, 0], r: 1.2, kind: "grass", col: [0x5fb85a, 0x8fd16a, 0x3d8a45], glow: 0x9fe8ff },
  { c: [3.6, 1, -1], r: 0.9, kind: "sand", col: [0xe9b04a, 0xf6d27a, 0xb97a34], glow: 0xffd59a },
  { c: [6.4, 2.6, 1.4], r: 1.1, kind: "gas", col: [0x4f97d9, 0x9fd3f2, 0x2f5fa6], glow: 0x9fd3ff },
  { c: [9.8, 1.6, -0.6], r: 0.8, kind: "candy", col: [0xef7aa0, 0xffc2d6, 0xc44f7d], glow: 0xffb0d0 },
  { c: [12.6, 3.4, 1], r: 1.3, kind: "crystal", col: [0x9a7fd8, 0xc9b6f2, 0x5e4aa6], glow: 0xd2b8ff },
] as { c: number[]; r: number; kind: Kind; col: number[]; glow: number }[]).map((p) => ({ ...p, c: new THREE.Vector3(p.c[0], p.c[1], p.c[2]).add(O) }));
const GOAL = PLANETS[PLANETS.length - 1];
const SHUT = 0.14, DARK = 1, G = 16, SPEED = 2.4, JUMP = 7.6, HOVER = 0.7;
const FWD = ["KeyW", "KeyZ", "ArrowUp"], BACK = ["KeyS", "ArrowDown"], LEFT = ["KeyA", "KeyQ", "ArrowLeft"], RIGHT = ["KeyD", "ArrowRight"];
const UP = new THREE.Vector3(0, 1, 0);

const nz = (x: number, y: number, z: number) => Math.sin(x * 3.1 + Math.sin(y * 2.3 + z * 1.7)) * Math.sin(y * 3.7 + Math.sin(z * 2.9 + x * 1.3)) * Math.sin(z * 3.3 + Math.sin(x * 2.1 + y * 1.9));
const fbm = (v: THREE.Vector3, f: number, s: number) => nz(v.x * f + s, v.y * f, v.z * f) + 0.5 * nz(v.x * f * 2.1, v.y * f * 2.1 + s, v.z * f * 2.1) + 0.25 * nz(v.x * f * 4.3, v.y * f * 4.3, v.z * f * 4.3 + s);

const GLOW_VS = `varying float vI; uniform vec3 uCam; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vec3 n = normalize(mat3(modelMatrix) * normal); vI = pow(max(0.0, 0.72 - abs(dot(n, normalize(uCam - w.xyz)))), 2.5); gl_Position = projectionMatrix * viewMatrix * w; }`;
const GLOW_FS = `varying float vI; uniform vec3 uCol; void main(){ gl_FragColor = vec4(uCol, 1.0) * vI * 1.6; }`;

function buildPlanet(p: (typeof PLANETS)[number], i: number, cam: { value: THREE.Vector3 }) {
  const root = new THREE.Group();
  root.position.copy(p.c);
  const seed = i * 7.3;
  const craters = Array.from({ length: p.kind === "gas" ? 0 : 6 }, () => {
    const d = new THREE.Vector3().randomDirection();
    if ((i === 0 || p === GOAL) && d.y > 0.6) d.y = -d.y;
    return { d, a: 0.18 + Math.random() * 0.16 };
  });
  const geo = new THREE.SphereGeometry(p.r, 96, 64);
  const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3);
  const [base, light, dark] = p.col.map((c) => new THREE.Color(c));
  const v = new THREE.Vector3(), c = new THREE.Color();
  for (let k = 0; k < pos.count; k++) {
    v.fromBufferAttribute(pos, k).normalize();
    const n = fbm(v, 1.6, seed);
    let h = 0, t = n * 0.5 + 0.5;
    if (p.kind === "gas") {
      t = 0.5 + 0.5 * Math.sin(v.y * 14 + n * 2.2);
      c.copy(dark).lerp(light, t);
    } else if (p.kind === "candy") {
      t = 0.5 + 0.5 * Math.sin(Math.atan2(v.z, v.x) * 4 + v.y * 6 + n);
      c.copy(base).lerp(light, t > 0.55 ? 1 : 0.15);
      h = n * 0.012;
    } else {
      h = Math.max(0, n) * 0.035;
      c.copy(dark).lerp(base, Math.min(1, t * 1.6)).lerp(light, Math.max(0, n - 0.25) * 1.5);
      if (p.kind === "grass" && n < -0.35) { c.set(0x3f8fd6); h = 0; }
      if (p.kind === "sand") c.lerp(light, 0.25 + 0.25 * Math.sin(v.y * 22 + n * 5));
    }
    for (const cr of craters) {
      const a = v.angleTo(cr.d) / cr.a;
      if (a < 1.35) {
        h += a < 1 ? -0.045 * (1 - a * a) : 0.02 * Math.sin(((a - 1) / 0.35) * Math.PI);
        if (a < 1) c.lerp(dark, 0.55 * (1 - a));
      }
    }
    if (p.kind === "grass" && Math.abs(v.y) > 0.95 + n * 0.03) c.lerp(new THREE.Color(0xffffff), 0.7);
    pos.setXYZ(k, v.x * p.r * (1 + h), v.y * p.r * (1 + h), v.z * p.r * (1 + h));
    cols.set([c.r, c.g, c.b], k * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  root.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: p.kind === "crystal" ? 0.45 : 0.85, emissive: base, emissiveIntensity: 0.12 })));
  const glow = new THREE.Mesh(new THREE.SphereGeometry(p.r * 1.22, 48, 32), new THREE.ShaderMaterial({ vertexShader: GLOW_VS, fragmentShader: GLOW_FS, uniforms: { uCol: { value: new THREE.Color(p.glow) }, uCam: cam }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, fog: false }));
  root.add(glow);
  const put = (o: THREE.Object3D, d: THREE.Vector3, sink = 0) => {
    o.position.copy(d).multiplyScalar(p.r - sink);
    o.quaternion.setFromUnitVectors(UP, d);
    o.rotateY(Math.random() * 6.28);
    root.add(o);
  };
  const spots = (n: number) => Array.from({ length: n }, () => new THREE.Vector3().randomDirection()).filter((d) => !((i === 0 || p === GOAL) && d.y > 0.8) && !craters.some((cr) => d.angleTo(cr.d) < cr.a * 1.3));
  const rockG = new THREE.DodecahedronGeometry(1, 0), rockM = new THREE.MeshStandardMaterial({ color: dark.clone().multiplyScalar(0.8), roughness: 0.9, flatShading: true });
  spots(10).forEach((d) => { const m = new THREE.Mesh(rockG, rockM); const s = p.r * (0.03 + Math.random() * 0.04); m.scale.set(s, s * 0.7, s * 1.2); put(m, d, -s * 0.2); });
  if (p.kind === "grass") {
    const trunk = new THREE.CylinderGeometry(0.018, 0.026, 0.16, 7).translate(0, 0.08, 0), crown = new THREE.IcosahedronGeometry(0.09, 1);
    const tm = new THREE.MeshStandardMaterial({ color: 0x8a5a2e, roughness: 0.9 }), cm = new THREE.MeshStandardMaterial({ color: 0x3f9c4a, roughness: 0.8, flatShading: true });
    spots(12).forEach((d) => { const g = new THREE.Group(); g.add(new THREE.Mesh(trunk, tm)); const cw = new THREE.Mesh(crown, cm); cw.position.y = 0.2; cw.scale.set(1, 1.15, 1); g.add(cw); g.scale.setScalar(0.8 + Math.random() * 0.6); put(g, d); });
  } else if (p.kind === "sand") {
    const cg = new THREE.CapsuleGeometry(0.03, 0.12, 4, 8).translate(0, 0.09, 0), arm = new THREE.CapsuleGeometry(0.02, 0.05, 4, 8);
    const cm = new THREE.MeshStandardMaterial({ color: 0x4f9a4a, roughness: 0.7 });
    spots(8).forEach((d) => { const g = new THREE.Group(); g.add(new THREE.Mesh(cg, cm)); [-1, 1].forEach((sd) => { const a = new THREE.Mesh(arm, cm); a.position.set(sd * 0.05, 0.1 + sd * 0.02, 0); g.add(a); }); put(g, d); });
  } else if (p.kind === "candy") {
    const st = new THREE.CylinderGeometry(0.02, 0.025, 0.1, 8).translate(0, 0.05, 0), cap = new THREE.SphereGeometry(0.07, 16, 10, 0, 6.29, 0, Math.PI / 2);
    const sm = new THREE.MeshStandardMaterial({ color: 0xfff3e6, roughness: 0.6 }), caps = [0xff5d7a, 0xfff06a, 0x7fd6ff].map((col) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 }));
    spots(10).forEach((d, k) => { const g = new THREE.Group(); g.add(new THREE.Mesh(st, sm)); const cp = new THREE.Mesh(cap, caps[k % 3]); cp.position.y = 0.09; cp.scale.y = 0.7; g.add(cp); put(g, d); });
  } else if (p.kind === "crystal") {
    const cg = new THREE.OctahedronGeometry(1, 0), cms = [0x9ff6ff, 0xffb8f0, 0xe9d8ff].map((col) => new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.5, roughness: 0.2, flatShading: true }));
    spots(14).forEach((d, k) => { const g = new THREE.Group(); for (let j = 0; j < 3; j++) { const m = new THREE.Mesh(cg, cms[(k + j) % 3]); const s = 0.03 + Math.random() * 0.03; m.scale.set(s, s * 3, s); m.position.set((j - 1) * 0.04, s * 2, 0); m.rotation.z = (j - 1) * 0.35; g.add(m); } put(g, d); });
  } else if (p.kind === "gas") {
    const rg = new THREE.RingGeometry(p.r * 1.35, p.r * 2.05, 128, 4), rp = rg.attributes.position, rc = new Float32Array(rp.count * 3);
    for (let k = 0; k < rp.count; k++) { const rr = Math.hypot(rp.getX(k), rp.getY(k)) / p.r; c.set(0xf6e7b0).lerp(new THREE.Color(0xc99a5a), 0.5 + 0.5 * Math.sin(rr * 30)); rc.set([c.r, c.g, c.b], k * 3); }
    rg.setAttribute("color", new THREE.BufferAttribute(rc, 3));
    const ring = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
    ring.rotation.set(Math.PI / 2 - 0.35, 0, 0.3);
    root.add(ring);
    const moon = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 2), new THREE.MeshStandardMaterial({ color: 0xd8d4cc, roughness: 0.9, flatShading: true }));
    moon.name = "moon";
    root.add(moon);
  }
  return root;
}

export default function Space() {
  const { scene, camera, gl } = useThree();
  const s = useRef({
    st: 0, t: 0, k: 0, last: 0, ground: false, jump: false, ph: 0, sp: 0, land: 1, imp: 0, stretch: 0,
    keys: new Set<string>(),
    fig: null as THREE.Group | null, body: null as THREE.Object3D | null,
    legs: [] as THREE.Object3D[], arms: [] as THREE.Object3D[],
    goal: new THREE.Vector3(), cam: { value: new THREE.Vector3() },
    p: new THREE.Vector3(), v: new THREE.Vector3(), f: new THREE.Vector3(1, 0, 0), n: new THREE.Vector3(0, 1, 0),
    cp: new THREE.Vector3(), cu: new THREE.Vector3(0, 1, 0),
    q0: new THREE.Quaternion(), p0: new THREE.Vector3(),
    m: new THREE.Matrix4(), a: new THREE.Vector3(), b: new THREE.Vector3(),
  });

  useEffect(() => {
    const r = s.current;
    const g = new THREE.Group();
    const center = O.clone().add(new THREE.Vector3(6, 1.5, 0));
    const dg = new THREE.SphereGeometry(22, 48, 24), dp = dg.attributes.position, dc = new Float32Array(dp.count * 3);
    const v = new THREE.Vector3(), c = new THREE.Color(), deep = new THREE.Color(0x0a0a26), neb1 = new THREE.Color(0x3a1a6a), neb2 = new THREE.Color(0x12506a);
    for (let k = 0; k < dp.count; k++) {
      v.fromBufferAttribute(dp, k).normalize();
      const a = Math.max(0, fbm(v, 1.3, 2)), b = Math.max(0, fbm(v, 1.1, 9));
      c.copy(deep).lerp(neb1, Math.min(1, a * 1.4)).lerp(neb2, Math.min(1, b * 1.1));
      dc.set([c.r, c.g, c.b], k * 3);
    }
    dg.setAttribute("color", new THREE.BufferAttribute(dc, 3));
    const dome = new THREE.Mesh(dg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }));
    dome.position.copy(center);
    g.add(dome);
    [[1400, 0.09, 0xfff6d8], [220, 0.2, 0xcfe6ff], [90, 0.28, 0xffd6a8]].forEach(([n, size, col]) => {
      const pts = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { v.randomDirection().multiplyScalar(19 + Math.random() * 2); pts.set([v.x, v.y, v.z], i * 3); }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute("position", new THREE.BufferAttribute(pts, 3));
      const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: col, size, fog: false }));
      stars.position.copy(center);
      g.add(stars);
    });
    PLANETS.forEach((p, i) => g.add(buildPlanet(p, i, r.cam)));
    const ast = new THREE.Group(), ag = new THREE.DodecahedronGeometry(1, 0), am = new THREE.MeshStandardMaterial({ color: 0x8a8090, roughness: 0.9, flatShading: true });
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(ag, am);
      m.scale.setScalar(0.05 + Math.random() * 0.12);
      m.position.set(-3 + Math.random() * 19, -4 + Math.random() * 10, -6 + Math.random() * 3 + (i % 2) * 9);
      m.rotation.set(Math.random() * 6, Math.random() * 6, 0);
      ast.add(m);
    }
    ast.position.copy(O);
    ast.name = "asteroids";
    g.add(ast);
    const sh = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? 0.11 : 0.26;
      if (i) sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    const star = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02 }).center(), new THREE.MeshStandardMaterial({ color: 0xffd23c, emissive: 0xffb000, emissiveIntensity: 0.7, roughness: 0.3 }));
    r.goal.copy(GOAL.c).add(new THREE.Vector3(0, GOAL.r + 0.45, 0));
    star.position.copy(r.goal);
    star.name = "spaceStar";
    g.add(star);
    g.traverse((o) => { o.frustumCulled = false; });
    g.name = "spaceWorld";
    scene.add(g);
    gl.compile(g, camera, scene);
    g.visible = false;
    const kd = (e: KeyboardEvent) => { if (e.code === "Escape" && r.st === 2) game.mini = ""; if (r.st) { r.keys.add(e.code); if (e.code === "Space" && !e.repeat) r.jump = true; } };
    const ku = (e: KeyboardEvent) => r.keys.delete(e.code);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    return () => {
      scene.remove(g);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
    };
  }, [scene, camera, gl]);

  useFrame((state, delta) => {
    const r = s.current;
    const dt = Math.min(delta, 0.033), now = state.clock.elapsedTime;
    if (r.st === 0) {
      if (game.mini !== "space") return;
      r.st = 1;
      r.t = 0;
    }
    r.t += Math.min(delta, 0.1);
    game.space = r.st > 0 && r.st < 4;
    const world = scene.getObjectByName("spaceWorld");
    if (world?.visible) {
      const star = scene.getObjectByName("spaceStar")!;
      star.rotation.y += dt * 1.5;
      star.position.copy(r.goal).addScaledVector(UP, Math.sin(now * 2) * 0.06);
      const moon = scene.getObjectByName("moon");
      if (moon) moon.position.set(Math.cos(now * 0.4) * 2.6, Math.sin(now * 0.4) * 0.5, Math.sin(now * 0.4) * 2.6);
      scene.getObjectByName("asteroids")!.children.forEach((a, i) => { a.rotation.x += dt * (0.2 + (i % 5) * 0.08); a.rotation.y += dt * 0.15; });
      r.cam.value.copy(camera.position);
    }
    if (r.st === 1) {
      game.blink = Math.min(1, r.t / SHUT);
      if (r.t >= SHUT) enter();
      return;
    }
    if (r.st === 4) {
      game.blink = r.t < DARK ? 1 : Math.max(0, 1 - (r.t - DARK) / SHUT);
      if (r.t >= DARK + SHUT) { r.st = 0; game.space = false; }
      return;
    }
    if (r.st === 2) {
      game.blink = r.t < DARK ? 1 : Math.max(0, 1 - (r.t - DARK) / SHUT);
      play(dt, now, r.t > DARK);
      if (game.mini !== "space") { r.st = 3; r.t = 0; }
    } else if (r.st === 3) {
      game.blink = Math.min(1, r.t / SHUT);
      follow(dt);
      if (r.t >= SHUT) leave();
    }
  });

  function rig() {
    const r = s.current;
    if (r.fig || !game.astro) return;
    const body = game.astro.clone();
    body.position.set(0, 0, 0);
    body.rotation.set(0, 0, 0);
    body.scale.setScalar(5);
    const pivot = (x: number, y: number) => { const pv = new THREE.Group(); pv.position.set(x, y, 0); body.add(pv); return pv; };
    const legs = [pivot(-0.01, 0.033), pivot(0.01, 0.033)], arms = [pivot(-0.019, 0.07), pivot(0.019, 0.07)];
    [...body.children].forEach((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      const sd = o.position.x < 0 ? 0 : 1;
      if (o.position.y < 0.03) legs[sd].attach(o);
      else if (Math.abs(o.position.x) > 0.02) arms[sd].attach(o);
    });
    const fig = new THREE.Group();
    fig.add(body);
    fig.traverse((o) => { o.frustumCulled = false; });
    scene.add(fig);
    Object.assign(r, { fig, body, legs, arms });
  }

  function enter() {
    const r = s.current;
    r.q0.copy(camera.quaternion);
    r.p0.copy(camera.position);
    rig();
    if (r.fig) r.fig.visible = true;
    scene.getObjectByName("spaceWorld")!.visible = true;
    r.k = r.last = 0;
    spawn();
    r.cp.copy(r.p).addScaledVector(r.f, -1.7).addScaledVector(r.n, 0.9);
    r.cu.copy(r.n);
    r.st = 2;
    r.t = 0;
    play(0.016, 0, false);
  }

  function spawn() {
    const r = s.current, pl = PLANETS[r.last];
    r.n.set(0, 1, 0);
    r.p.copy(pl.c).addScaledVector(r.n, pl.r);
    r.v.set(0, 0, 0);
    r.f.set(1, 0, 0);
    r.ground = true;
  }

  function leave() {
    const r = s.current;
    if (r.fig) r.fig.visible = false;
    scene.getObjectByName("spaceWorld")!.visible = false;
    camera.position.copy(r.p0);
    camera.quaternion.copy(r.q0);
    r.keys.clear();
    game.lock();
    r.st = 4;
    r.t = 0;
  }

  function nearest() {
    const r = s.current;
    let best = Infinity;
    PLANETS.forEach((pl, i) => { const d = r.p.distanceTo(pl.c) - pl.r; if (d < best) { best = d; r.k = i; } });
    return best;
  }

  function play(dt: number, now: number, live: boolean) {
    const r = s.current, has = (l: string[]) => live && l.some((c) => r.keys.has(c));
    const mv = (has(FWD) ? 1 : 0) - (has(BACK) ? 0.6 : 0), tn = (has(LEFT) ? 1 : 0) - (has(RIGHT) ? 1 : 0);
    nearest();
    let pl = PLANETS[r.k];
    r.n.copy(r.p).sub(pl.c).normalize();
    r.f.addScaledVector(r.n, -r.f.dot(r.n));
    if (r.f.lengthSq() < 1e-4) r.f.set(1, 0, 0).addScaledVector(r.n, -r.n.x);
    r.f.normalize().applyAxisAngle(r.n, tn * 2.4 * dt);
    if (!live) r.jump = false;
    if (r.ground) {
      r.v.copy(r.f).multiplyScalar(mv * SPEED);
      if (r.jump) { r.v.multiplyScalar(0.3).addScaledVector(r.n, JUMP); r.ground = false; r.stretch = 1; }
    } else {
      let vr = r.v.dot(r.n);
      r.v.addScaledVector(r.n, -vr).multiplyScalar(Math.exp(-dt * 2.5)).addScaledVector(r.f, mv * 2.2 * dt).clampLength(0, 1.6);
      vr = Math.max(-1.8, vr - (vr > 0 ? G : G * 0.35) * dt);
      r.v.addScaledVector(r.n, vr);
    }
    r.jump = false;
    const gap0 = r.p.distanceTo(pl.c) - pl.r, vr0 = r.v.dot(r.n);
    if (!r.ground && vr0 < 0 && gap0 < HOVER) r.v.addScaledVector(r.n, (-0.9 - vr0) * (1 - Math.exp(-dt * 7)));
    r.p.addScaledVector(r.v, dt);
    const gap = nearest();
    pl = PLANETS[r.k];
    r.n.copy(r.p).sub(pl.c).normalize();
    if (gap <= 0.005) {
      r.p.copy(pl.c).addScaledVector(r.n, pl.r);
      const vr = r.v.dot(r.n);
      if (!r.ground) { r.land = 0; r.imp = Math.min(1, 0.45 + -vr * 0.25); }
      if (vr < 0) r.v.addScaledVector(r.n, -vr);
      r.ground = true;
      r.last = r.k;
    } else if (gap > 0.05) r.ground = false;
    if (gap > 5) spawn();
    animate(dt, now, mv);
    follow(dt);
    if (live && r.p.distanceTo(r.goal) < 0.6) game.mini = "";
  }

  function animate(dt: number, now: number, mv: number) {
    const r = s.current;
    if (!r.fig || !r.body) return;
    const k = 1 - Math.exp(-dt * 12);
    r.sp += ((r.ground ? Math.abs(mv) : 0) - r.sp) * (1 - Math.exp(-dt * 8));
    r.ph += dt * 10 * r.sp * Math.sign(mv || 1);
    r.land = Math.min(1, r.land + dt / 0.38);
    r.stretch = Math.max(0, r.stretch - dt * 4);
    const air = r.ground ? 0 : 1, sw = Math.sin(r.ph);
    const flex = Math.sin(r.land * Math.PI) * (1 - r.land * 0.4) * r.imp;
    const sq = flex * 0.22 - r.stretch * 0.12;
    const fall = air ? Math.max(-1, Math.min(1, r.v.dot(r.n) / 4)) : 0;
    r.legs.forEach((l, i) => {
      const sd = i ? 1 : -1;
      const tx = air ? (i ? 0.55 : -0.35) + fall * 0.15 : sw * 0.75 * r.sp * sd + flex * 0.35;
      l.rotation.x += (tx - l.rotation.x) * k;
      l.rotation.z += ((air ? sd * 0.12 : sd * flex * 0.15) - l.rotation.z) * k;
    });
    r.arms.forEach((a, i) => {
      const sd = i ? 1 : -1;
      const tx = air ? -0.3 + Math.sin(now * 5 + i) * 0.15 : -sw * 0.65 * r.sp * sd + Math.sin(now * 1.8) * 0.04 - flex * 0.4;
      const tz = air ? sd * (0.95 - fall * 0.3) : sd * (0.12 + flex * 0.5 + r.sp * 0.05);
      a.rotation.x += (tx - a.rotation.x) * k;
      a.rotation.z += (tz - a.rotation.z) * k;
    });
    const bob = r.ground ? Math.abs(Math.cos(r.ph)) * 0.035 * r.sp : 0;
    r.body.position.y = bob - flex * 0.05;
    r.body.scale.set(5 * (1 + sq * 0.6), 5 * (1 - sq), 5 * (1 + sq * 0.6));
    r.body.rotation.x += ((r.ground ? 0.14 * r.sp * Math.sign(mv) + flex * 0.25 : -0.12 + Math.sin(now * 3) * 0.05) - r.body.rotation.x) * k;
    r.body.rotation.z = r.ground ? Math.sin(r.ph) * 0.06 * r.sp : 0;
    r.a.crossVectors(r.n, r.f);
    r.m.makeBasis(r.a, r.n, r.f);
    r.fig.quaternion.setFromRotationMatrix(r.m);
    r.fig.position.copy(r.p);
  }

  function follow(dt: number) {
    const r = s.current, k = 1 - Math.exp(-dt * 6);
    r.b.copy(r.p).addScaledVector(r.f, -1.7).addScaledVector(r.n, 0.9);
    r.cp.lerp(r.b, k);
    r.cu.lerp(r.n, k).normalize();
    camera.position.copy(r.cp);
    r.b.copy(r.p).addScaledVector(r.n, 0.35);
    r.m.lookAt(r.cp, r.b, r.cu);
    camera.quaternion.setFromRotationMatrix(r.m);
  }

  return null;
}
