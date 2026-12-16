"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { game } from "@/lib/game";

const O = new THREE.Vector3(0, -60, 0);
const PLANETS = [
  { c: [0, 0, 0], r: 1.2, col: 0x6fbf73 },
  { c: [3.6, 1, -1], r: 0.9, col: 0xf2b63c },
  { c: [6.4, 2.6, 1.4], r: 1.1, col: 0x5aa9e6, ring: true },
  { c: [9.8, 1.6, -0.6], r: 0.8, col: 0xe8698a },
  { c: [12.6, 3.4, 1], r: 1.3, col: 0xb48be0 },
].map((p) => ({ ...p, c: new THREE.Vector3(...(p.c as [number, number, number])).add(O) }));
const GOAL = PLANETS[PLANETS.length - 1];
const BLINK = 0.45, G = 7, SPEED = 2.4, JUMP = 5.2;
const FWD = ["KeyW", "KeyZ", "ArrowUp"], BACK = ["KeyS", "ArrowDown"], LEFT = ["KeyA", "KeyQ", "ArrowLeft"], RIGHT = ["KeyD", "ArrowRight"];

export default function Space() {
  const { scene, camera, gl } = useThree();
  const s = useRef({
    st: 0, t: 0, k: 0, last: 0, ground: false, jump: false, walk: 0,
    keys: new Set<string>(),
    fig: null as THREE.Object3D | null,
    goal: new THREE.Vector3(),
    p: new THREE.Vector3(), v: new THREE.Vector3(), f: new THREE.Vector3(1, 0, 0), n: new THREE.Vector3(0, 1, 0),
    cp: new THREE.Vector3(), cu: new THREE.Vector3(0, 1, 0),
    q0: new THREE.Quaternion(), p0: new THREE.Vector3(),
    m: new THREE.Matrix4(), a: new THREE.Vector3(), b: new THREE.Vector3(),
  });

  useEffect(() => {
    const g = new THREE.Group();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(22, 32, 16), new THREE.MeshBasicMaterial({ color: 0x0b0a24, side: THREE.BackSide, fog: false }));
    dome.position.copy(O).add(new THREE.Vector3(6, 1.5, 0));
    g.add(dome);
    const pts = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u) * 20;
      pts.set([Math.cos(a) * r, u * 20, Math.sin(a) * r], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(pts, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xfff6d8, size: 0.14, fog: false }));
    stars.position.copy(dome.position);
    g.add(stars);
    const crater = new THREE.SphereGeometry(1, 14, 8);
    PLANETS.forEach((p, i) => {
      const mat = new THREE.MeshStandardMaterial({ color: p.col, roughness: 0.8 });
      const pm = new THREE.Mesh(new THREE.SphereGeometry(p.r, 48, 32), mat);
      pm.position.copy(p.c);
      g.add(pm);
      const dark = new THREE.MeshStandardMaterial({ color: new THREE.Color(p.col).multiplyScalar(0.75), roughness: 0.9 });
      for (let j = 0; j < 7; j++) {
        const d = new THREE.Vector3().randomDirection();
        if (i === 0 && d.y > 0.7) continue;
        const cm = new THREE.Mesh(crater, dark);
        const cr = p.r * (0.12 + Math.random() * 0.12);
        cm.scale.set(cr, cr * 0.25, cr);
        cm.position.copy(d).multiplyScalar(p.r);
        cm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
        pm.add(cm);
      }
      if (p.ring) {
        const rg = new THREE.Mesh(new THREE.TorusGeometry(p.r * 1.6, p.r * 0.08, 8, 64), new THREE.MeshStandardMaterial({ color: 0xf6e7b0, roughness: 0.6 }));
        rg.rotation.set(Math.PI / 2 - 0.35, 0, 0.3);
        pm.add(rg);
      }
    });
    const sh = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.11 : 0.26;
      if (i) sh.lineTo(Math.cos(a) * r, Math.sin(a) * r); else sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const star = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02 }), new THREE.MeshStandardMaterial({ color: 0xffd23c, emissive: 0xffb000, emissiveIntensity: 0.6, roughness: 0.3 }));
    s.current.goal.copy(GOAL.c).add(new THREE.Vector3(0, GOAL.r + 0.45, 0));
    star.position.copy(s.current.goal);
    star.name = "spaceStar";
    g.add(star);
    g.traverse((o) => { o.frustumCulled = false; });
    g.name = "spaceWorld";
    scene.add(g);
    gl.compile(g, camera, scene);
    g.visible = false;
    const kd = (e: KeyboardEvent) => { if (e.code === "Escape" && s.current.st === 2) game.mini = ""; if (s.current.st) { s.current.keys.add(e.code); if (e.code === "Space" && !e.repeat) s.current.jump = true; } };
    const ku = (e: KeyboardEvent) => s.current.keys.delete(e.code);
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
    const dt = Math.min(delta, 0.033);
    const star = scene.getObjectByName("spaceStar");
    if (star) star.rotation.y += dt * 1.5;
    if (r.st === 0) {
      if (game.mini !== "space") return;
      r.st = 1;
      r.t = 0;
    }
    r.t += dt;
    game.space = r.st > 0 && r.st < 4;
    if (r.st === 1) {
      game.blink = Math.min(1, r.t / BLINK);
      if (r.t >= BLINK) enter();
      return;
    }
    if (r.st === 4) {
      game.blink = Math.max(0, 1 - r.t / BLINK);
      if (r.t >= BLINK) { r.st = 0; game.space = false; }
      return;
    }
    if (r.st === 2) {
      game.blink = Math.max(0, 1 - r.t / BLINK);
      play(dt, state.clock.elapsedTime);
      if (game.mini !== "space") { r.st = 3; r.t = 0; }
    } else if (r.st === 3) {
      game.blink = Math.min(1, r.t / BLINK);
      follow(dt);
      if (r.t >= BLINK) leave();
    }
  });

  function enter() {
    const r = s.current;
    r.q0.copy(camera.quaternion);
    r.p0.copy(camera.position);
    if (!r.fig && game.astro) {
      const f = game.astro.clone();
      f.scale.setScalar(5);
      f.traverse((o) => { o.frustumCulled = false; });
      scene.add(f);
      r.fig = f;
    }
    if (r.fig) r.fig.visible = true;
    scene.getObjectByName("spaceWorld")!.visible = true;
    r.k = r.last = 0;
    spawn();
    r.cp.copy(r.p).addScaledVector(r.f, -1.7).addScaledVector(r.n, 0.9);
    r.cu.copy(r.n);
    r.st = 2;
    r.t = 0;
    follow(1);
  }

  function spawn() {
    const r = s.current, pl = PLANETS[r.last];
    r.n.set(0, 1, 0);
    r.p.copy(pl.c).addScaledVector(r.n, pl.r);
    r.v.set(0, 0, 0);
    r.f.set(1, 0, 0);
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

  function play(dt: number, now: number) {
    const r = s.current, has = (l: string[]) => l.some((c) => r.keys.has(c));
    const mv = (has(FWD) ? 1 : 0) - (has(BACK) ? 1 : 0), tn = (has(LEFT) ? 1 : 0) - (has(RIGHT) ? 1 : 0);
    nearest();
    let pl = PLANETS[r.k];
    r.n.copy(r.p).sub(pl.c).normalize();
    r.f.addScaledVector(r.n, -r.f.dot(r.n));
    if (r.f.lengthSq() < 1e-4) r.f.set(1, 0, 0).addScaledVector(r.n, -r.n.x);
    r.f.normalize().applyAxisAngle(r.n, tn * 2.2 * dt);
    if (r.ground) {
      r.v.copy(r.f).multiplyScalar(mv * SPEED);
      if (r.jump) { r.v.addScaledVector(r.n, JUMP); r.ground = false; }
    } else {
      r.v.addScaledVector(r.n, -G * dt).addScaledVector(r.f, mv * 1.2 * dt);
    }
    r.jump = false;
    r.p.addScaledVector(r.v, dt);
    const gap = nearest();
    pl = PLANETS[r.k];
    r.n.copy(r.p).sub(pl.c).normalize();
    if (gap <= 0.005) {
      r.p.copy(pl.c).addScaledVector(r.n, pl.r);
      const vr = r.v.dot(r.n);
      if (vr < 0) r.v.addScaledVector(r.n, -vr);
      r.ground = true;
      r.last = r.k;
    } else if (gap > 0.05) r.ground = false;
    if (gap > 9) { spawn(); r.ground = true; }
    r.walk += r.ground && mv ? dt * 12 : 0;
    if (r.fig) {
      r.a.crossVectors(r.n, r.f);
      r.m.makeBasis(r.a, r.n, r.f);
      r.fig.quaternion.setFromRotationMatrix(r.m);
      r.fig.position.copy(r.p).addScaledVector(r.n, r.ground ? Math.abs(Math.sin(r.walk)) * 0.04 : 0);
      r.fig.rotateZ(r.ground && mv ? Math.sin(r.walk) * 0.08 : 0);
      r.fig.rotateX(r.ground ? 0 : -0.15 + Math.sin(now * 3) * 0.05);
    }
    follow(dt);
    if (r.p.distanceTo(r.goal) < 0.6) {
      game.mini = "";
    }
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
