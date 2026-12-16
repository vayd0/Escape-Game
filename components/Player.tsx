"use client";

import { useEffect, useMemo, useRef, type ComponentRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { PointerLockControls } from "@react-three/drei";
import * as THREE from "three";
import { CHILD, game } from "@/lib/game";
import { sfxPick } from "@/lib/sfx";
import { binds } from "@/lib/keys";
import { K, planX, planZ } from "@/lib/buildHouse";

const SX0 = planX(318), SX1 = planX(375), SZ0 = planZ(148), SZ1 = planZ(336);
const onStair = (p: THREE.Vector3) => p.y < 0.12 && p.x > SX0 && p.x < SX1 && p.z > SZ0 && p.z < SZ1;
const stairY = (z: number) => { const pz = z / K + 300; return pz < 159 ? 0.06 : pz > 162 + 14 * 11.63 ? -2.68 : (6 - (THREE.MathUtils.clamp(Math.floor((pz - 162) / 11.63), 0, 13) + 1) * (274 / 15)) / 100; };

const KEYS: Record<string, [number, number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1],
  KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

const RAY_HEIGHTS = [0.4, 0.5, 0.55, 0.62, 0.72, 0.85, 1.0];
const CROUCH_RAYS = [0.35, 0.5];
const UP = new THREE.Vector3(0, 1, 0);

let jumped = false, lastStep = 0;

export default function Player({ spawn = [0, 0.06, 0] as [number, number, number], yaw = 0 }) {
  const plc = useRef<ComponentRef<typeof PointerLockControls>>(null);
  useEffect(() => {
    let fsAt = -1e9, tries = 0, retry = 0;
    const relock = () => {
      clearTimeout(retry);
      if (document.pointerLockElement) return;
      const el = (plc.current as unknown as { domElement?: HTMLElement } | null)?.domElement ?? document.querySelector("canvas") ?? document.body;
      const r = el.requestPointerLock() as unknown as Promise<void> | undefined;
      r?.catch?.(() => onErr());
    };
    const onErr = () => {
      if (performance.now() - fsAt > 2500 || tries > 12) return;
      tries++;
      clearTimeout(retry);
      retry = window.setTimeout(relock, 120);
    };
    game.lock = () => {
      tries = 0;
      fsAt = performance.now();
      relock();
      if (document.fullscreenElement || !document.documentElement.requestFullscreen) return;
      document.documentElement.requestFullscreen({ navigationUI: "hide" }).then(() => {
        (navigator as unknown as { keyboard?: { lock: (k: string[]) => Promise<void> } }).keyboard?.lock(["Escape"]);
        retry = window.setTimeout(relock, 60);
      }).catch(() => relock());
    };
    const settling = () => performance.now() - fsAt < 2500;
    const onFs = () => { if (document.fullscreenElement && settling()) { clearTimeout(retry); retry = window.setTimeout(relock, 60); } };
    const onPl = () => { if (!document.pointerLockElement && document.fullscreenElement && settling()) { clearTimeout(retry); retry = window.setTimeout(relock, 80); } };
    const esc = (e: KeyboardEvent) => {
      if (e.code !== "Escape") return;
      fsAt = -1e9;
      if (document.pointerLockElement) document.exitPointerLock();
    };
    window.addEventListener("keydown", esc);
    document.addEventListener("fullscreenchange", onFs);
    document.addEventListener("pointerlockchange", onPl);
    document.addEventListener("pointerlockerror", onErr);
    return () => {
      clearTimeout(retry);
      document.removeEventListener("pointerlockerror", onErr);
      window.removeEventListener("keydown", esc);
      document.removeEventListener("fullscreenchange", onFs);
      document.removeEventListener("pointerlockchange", onPl);
    };
  }, []);
  const camera = useThree((s) => s.camera);

  const s = useMemo(() => {
    const ray = new THREE.Raycaster();
    ray.layers.enableAll();
    return {
      ray,
      feet: game.feet.set(...spawn),
      vel: new THREE.Vector3(),
      vy: 0,
      eyeY: spawn[1] + CHILD.eye,
      pressed: new Set<string>(),
      run: false,
      lastYaw: yaw,
      lastPitch: 0,
      dir: new THREE.Vector3(),
      tmp: new THREE.Vector3(),
      down: new THREE.Vector3(0, -1, 0),
      euler: new THREE.Euler(0, 0, 0, "YXZ"),
      near: [] as THREE.Object3D[],
      nearT: 0, nearH: -1, nearN: -1, nearP: new THREE.Vector3(1e9, 0, 0),
      dyn: [] as THREE.Box3[],
      peekLook: 0,
      peekSide: 0,
      peekPitch: 0,
    };
  }, []);

  useEffect(() => {
    camera.rotation.set(0, yaw, 0, "YXZ");
    const kd = (e: KeyboardEvent) => {
      s.pressed.add(e.code);
      if (e.code === binds.interact) game.interactDown = true;
      if (!game.ready) return;
      if (/^Digit[123]$/.test(e.code) && game.locked && !game.mini && !e.repeat) { const i = +e.code[5] - 1; game.hand = game.hand === i || i >= game.keys.length ? -1 : i; }
      if (e.code === binds.interact && game.locked && !game.mini && !e.repeat) {
        game.interact = true;
      }
      if (e.code === binds.run || e.code === "ShiftRight") s.run = true;
      if (e.code === binds.jump && !game.fly && game.locked && !game.mini && !e.repeat && s.vy === 0 && performance.now() > game.busy) { s.vy = 1.3; jumped = true; }
    };
    const ku = (e: KeyboardEvent) => {
      s.pressed.delete(e.code);
      if (e.code === binds.interact) game.interactDown = false;
      if (e.code === binds.run || e.code === "ShiftRight") s.run = false;
    };
    const md = (e: MouseEvent) => {
      if (e.button !== 0 || !game.locked || game.mini || !game.ready) return;
      game.grab = true;
      game.click = true;
      game.interact = true;
    };
    const mu = (e: MouseEvent) => e.button === 0 && (game.grab = false);
    const blur = () => {
      s.pressed.clear();
      s.run = false;
      game.grab = false;
      game.interactDown = false;
    };
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    window.addEventListener("mousedown", md);
    window.addEventListener("mouseup", mu);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("mousedown", md);
      window.removeEventListener("mouseup", mu);
      window.removeEventListener("blur", blur);
    };
  }, [camera, s, yaw]);

  const groundAt = (x: number, z: number, fromY: number) => {
    s.ray.set(s.tmp.set(x, fromY, z), s.down);
    s.ray.far = 6;
    const hit = s.ray.intersectObjects(s.near, false)[0];
    return hit ? hit.point.y : -Infinity;
  };

  const blocked = (axis: "x" | "z", step: number) => {
    if (step === 0) return false;
    s.dir.set(axis === "x" ? Math.sign(step) : 0, 0, axis === "z" ? Math.sign(step) : 0);
    s.ray.far = CHILD.radius + Math.abs(step);
    const rays = game.crouch ? CROUCH_RAYS : RAY_HEIGHTS;
    for (const h of rays) {
      s.ray.set(s.tmp.set(s.feet.x, s.feet.y + h, s.feet.z), s.dir);
      if (s.ray.intersectObjects(s.near, false).some((h) => !h.object.userData.stair && !(h.object.userData.climb && s.feet.y > 0.12))) return true;
    }
    const fx = s.feet.x + (axis === "x" ? step : 0), fz = s.feet.z + (axis === "z" ? step : 0);
    for (const b of s.dyn) {
      if (b.min.y > s.feet.y + CHILD.height || b.max.y < s.feet.y + 0.08) continue;
      const after = Math.hypot(fx - THREE.MathUtils.clamp(fx, b.min.x, b.max.x), fz - THREE.MathUtils.clamp(fz, b.min.z, b.max.z));
      const before = Math.hypot(s.feet.x - THREE.MathUtils.clamp(s.feet.x, b.min.x, b.max.x), s.feet.z - THREE.MathUtils.clamp(s.feet.z, b.min.z, b.max.z));
      if (after < CHILD.radius && after < before) return true;
    }
    const nx = s.feet.x + (axis === "x" ? step + Math.sign(step) * CHILD.radius * 0.5 : 0);
    const nz = s.feet.z + (axis === "z" ? step + Math.sign(step) * CHILD.radius * 0.5 : 0);
    s.ray.set(s.tmp.set(nx, s.feet.y + rays[0], nz), s.down);
    s.ray.far = 6;
    const gh = s.ray.intersectObjects(s.near, false)[0];
    return !!gh && !(gh.object.userData.climb && s.feet.y > 0.12) && gh.point.y - s.feet.y > CHILD.step;
  };

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    let heldN = 0;
    for (const o of game.colliders) if (o.userData.held) heldN++;
    if (--s.nearT <= 0 || heldN !== s.nearH || game.colliders.length !== s.nearN || s.nearP.distanceToSquared(s.feet) > 0.04) {
      s.nearT = 20;
      s.nearH = heldN;
      s.nearN = game.colliders.length;
      s.nearP.copy(s.feet);
      s.near = game.colliders.filter((o, i) => !o.userData.held && game.boxes[i].distanceToPoint(s.feet) < 1.7);
      s.dyn = game.boxes.filter((b, i) => game.colliders[i].userData.drawer && b.distanceToPoint(s.feet) < 1.2);
    }

    let ix = 0, iz = 0;
    s.pressed.forEach((c) => {
      const k = KEYS[c];
      if (k) { ix += k[0]; iz += k[1]; }
    });
    s.euler.setFromQuaternion(camera.quaternion);
    const yawNow = s.euler.y;
    const fwdX = -Math.sin(yawNow), fwdZ = -Math.cos(yawNow);
    const standT = (performance.now() - game.standStart) / 700;
    const peekT = (performance.now() - game.peekEnd) / 650;
    if (game.peek || peekT < 1) {
      const ez = (x: number) => { const c = THREE.MathUtils.clamp(x, 0, 1); return c * c * (3 - 2 * c); };
      const k = 1 - Math.exp(-dt * 8);
      const yaw = game.peekYaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const t = (performance.now() - game.peekStart) / 1000;
      let eyeOff = -0.36, lean = 0;
      const mdy = Math.atan2(Math.sin(s.euler.y - s.lastYaw), Math.cos(s.euler.y - s.lastYaw));
      s.peekLook = game.peek && t > 0.5 ? THREE.MathUtils.clamp(s.peekLook + mdy, -0.7, 0.7) : s.peekLook * (1 - k);
      s.peekPitch = game.peek && t > 1.2 ? THREE.MathUtils.clamp(s.peekPitch + (s.euler.x - s.lastPitch), -0.3, 0.22) : s.peekPitch * (1 - k);
      const ty = yaw + s.peekLook;
      s.peekSide = game.peek && t > 1.2 ? THREE.MathUtils.clamp(s.peekSide + ix * dt * 0.5, -0.35, 0.35) : game.peek ? s.peekSide : s.peekSide * (1 - k);
      const rx = Math.cos(yaw) * s.peekSide, rz = -Math.sin(yaw) * s.peekSide;
      s.euler.y = s.lastYaw + Math.atan2(Math.sin(ty - s.lastYaw), Math.cos(ty - s.lastYaw)) * k;
      if (game.peek && t < 0.5) {
        const a = ez(t / 0.5);
        s.feet.lerpVectors(game.peekFrom, game.peekPos, a);
        s.euler.x += (-0.6 - s.euler.x) * k;
      } else if (game.peek) {
        const b = ez((t - 0.5) / 0.75);
        s.feet.copy(game.peekPos);
        s.feet.x += rx;
        s.feet.z += rz;
        s.euler.x = -0.6 + 0.66 * b + s.peekPitch;
        s.euler.z = 0.38 * b + Math.sin(t * 1.3) * 0.015 * b;
        eyeOff = -0.36 - 0.34 * b;
        lean = 0.36 * b;
      } else {
        const d = ez(peekT);
        s.feet.copy(game.peekPos);
        s.feet.x += rx;
        s.feet.z += rz;
        s.euler.x = 0.06 + s.peekPitch - 0.36 * d;
        s.euler.z = 0.38 * (1 - d);
        eyeOff = -0.7 + 0.34 * d - Math.sin(d * Math.PI) * 0.04;
        lean = 0.36 * (1 - d);
      }
      game.holding = game.press = game.peek && t > 0.4 && t < 1.05;
      if (game.holding) {
        game.handle.set(game.peekPos.x + fx * 0.42 - fz * 0.16, game.peekPos.y + 0.045, game.peekPos.z + fz * 0.42 + fx * 0.16);
        game.gripL.set(game.peekPos.x + fx * 0.42 + fz * 0.16, game.peekPos.y + 0.045, game.peekPos.z + fz * 0.42 - fx * 0.16);
      }
      s.vel.set(0, 0, 0);
      s.vy = 0;
      camera.quaternion.setFromEuler(s.euler);
      game.crouch = true;
      game.speed = 0;
      s.eyeY += (s.feet.y + CHILD.eye + eyeOff - s.eyeY) * Math.min(1, dt * 14);
      camera.position.set(s.feet.x + fx * lean, s.eyeY, s.feet.z + fz * lean);
      s.lastYaw = s.euler.y;
      s.lastPitch = s.euler.x;
      return;
    }
    if (game.sit || standT < 1) {
      const ez = (x: number) => { const c = THREE.MathUtils.clamp(x, 0, 1); return c * c * (3 - 2 * c); };
      const k = 1 - Math.exp(-dt * 7);
      const turnTo = (y: number) => { s.euler.y += Math.atan2(Math.sin(y - s.euler.y), Math.cos(y - s.euler.y)) * k; };
      const sp = game.sitPos;
      let eyeOff = -0.4;
      if (game.sit) {
        const ta = game.sitApproach, t0 = (performance.now() - game.sitStart) / 1000, t = t0 - ta + 0.45;
        const sd = game.sitDir, fx = sp.x + sd.x * 0.42, fz = sp.z + sd.z * 0.42;
        game.holding = game.press = t > 0.3 && t < 1.12;
        if (game.holding) {
          game.handle.set(sp.x + sd.x * 0.14 + sd.z * 0.15, game.seatY + 0.045, sp.z + sd.z * 0.14 - sd.x * 0.15);
          game.gripL.set(sp.x + sd.x * 0.14 - sd.z * 0.15, game.seatY + 0.045, sp.z + sd.z * 0.14 + sd.x * 0.15);
        }
        if (t0 < ta) {
          const P = game.sitPath;
          let total = 0;
          for (let i = 1; i < P.length; i++) total += P[i].distanceTo(P[i - 1]);
          let d = ez(t0 / ta) * total, i = 1;
          while (i < P.length - 1 && d > P[i].distanceTo(P[i - 1])) { d -= P[i].distanceTo(P[i - 1]); i++; }
          const sl = P[i].distanceTo(P[i - 1]) || 1;
          s.feet.lerpVectors(P[i - 1], P[i], Math.min(1, d / sl));
          const left = total * (1 - ez(t0 / ta));
          turnTo(left < 0.35 ? game.sitYaw - Math.PI : Math.atan2(-(P[i].x - P[i - 1].x), -(P[i].z - P[i - 1].z)));
          s.euler.x += ((left < 0.35 ? -0.35 : -0.1) - s.euler.x) * k;
          eyeOff = 0;
          game.speed = 1.3;
          game.bob += (1.3 * dt / CHILD.stride) * Math.PI;
        } else if (t < 1.0) {
          const b = ez((t - 0.45) / 0.55);
          s.feet.set(fx + (sp.x - fx) * b, 0.06 + (sp.y + 0.02) * b + Math.sin(b * Math.PI) * 0.09, fz + (sp.z - fz) * b);
          turnTo(game.sitYaw - Math.PI);
          s.euler.x += (-0.65 - s.euler.x) * k;
          eyeOff = -0.1 - 0.25 * Math.sin(b * Math.PI) - 0.1 * b;
          s.euler.z = Math.sin(b * Math.PI * 2) * 0.05;
        } else if (t < 1.55) {
          const c = ez((t - 1.0) / 0.55);
          s.feet.set(sp.x, sp.y + 0.08 - 0.08 * c, sp.z);
          s.euler.y = game.sitYaw - Math.PI + Math.PI * c;
          s.euler.x += (-0.05 - s.euler.x) * k;
          s.euler.z = 0;
          eyeOff = -0.2 - 0.2 * c - Math.sin(c * Math.PI) * 0.04;
        } else {
          s.feet.copy(sp);
          s.euler.z = 0;
        }
      } else {
        game.holding = game.press = false;
        const d = ez(standT);
        s.feet.set(game.sitFrom.x + (game.standTo.x - game.sitFrom.x) * d, game.sitPos.y + (0.06 - game.sitPos.y) * d + Math.sin(d * Math.PI) * 0.05, game.sitFrom.z + (game.standTo.z - game.sitFrom.z) * d);
        eyeOff = -0.4 * (1 - d) - Math.sin(d * Math.PI) * 0.12;
      }
      s.vel.set(0, 0, 0);
      s.vy = 0;
      camera.quaternion.setFromEuler(s.euler);
      game.crouch = false;
      if (!(game.sit && performance.now() - game.sitStart < game.sitApproach * 1000)) game.speed = 0;
      s.eyeY += (s.feet.y + CHILD.eye + eyeOff - s.eyeY) * Math.min(1, dt * 14);
      camera.position.set(s.feet.x, s.eyeY, s.feet.z);
      s.lastYaw = s.euler.y;
      s.lastPitch = s.euler.x;
      return;
    }
    let wx = fwdX * iz - fwdZ * ix;
    let wz = fwdZ * iz + fwdX * ix;
    const len = Math.hypot(wx, wz);
    const busy = game.approach || performance.now() < game.busy;
    if (busy && (game.approach || !game.pull || (performance.now() - game.busyStart) / game.busyDur < 0.3)) {
      const ty = Math.atan2(-(game.handle.x - s.feet.x), -(game.handle.z - s.feet.z));
      const tp = Math.atan2(game.handle.y - s.eyeY, Math.hypot(game.handle.x - s.feet.x, game.handle.z - s.feet.z));
      const kk = 1 - Math.exp(-dt * 6);
      s.euler.y += Math.atan2(Math.sin(ty - s.euler.y), Math.cos(ty - s.euler.y)) * kk;
      s.euler.x += (tp - s.euler.x) * kk;
      camera.quaternion.setFromEuler(s.euler);
    }
    const want = !game.fly && ((game.holding && !game.sheetHeld) || performance.now() < game.squat || s.pressed.has(binds.crouch) || s.pressed.has("ControlLeft"));
    if (!want && game.crouch) {
      s.ray.set(s.tmp.set(s.feet.x, s.feet.y + 0.3, s.feet.z), UP);
      s.ray.far = 0.75;
      game.crouch = s.ray.intersectObjects(s.near, false).length > 0;
    } else game.crouch = want;
    game.tip = !game.crouch && s.pressed.has(binds.tip);
    const speed = game.locked && !game.mini && !game.cine && len > 0 && !busy ? (game.fly ? 2.4 : game.crouch ? CHILD.walk * 0.5 : game.tip ? CHILD.walk * 0.6 : s.run ? CHILD.run : CHILD.walk) : 0;
    if (len > 0) { wx /= len; wz /= len; }
    if (game.drunk > 0.01 && !game.fly) {
      const now = performance.now() / 1000, a = (Math.sin(now * 0.9) + Math.sin(now * 2.3) * 0.5) * 0.55 * game.drunk, ca = Math.cos(a), sa = Math.sin(a);
      if (len > 0) { const rx = wx * ca - wz * sa; wz = wx * sa + wz * ca; wx = rx; }
    }
    let spd = speed;
    if (game.fly && game.locked && !game.mini && !game.cine && !busy) {
      const f = 1.7 + iz * 0.9;
      wx = fwdX * f - fwdZ * ix * 1.2;
      wz = fwdZ * f + fwdX * ix * 1.2;
      spd = Math.hypot(wx, wz);
      wx /= spd;
      wz /= spd;
    }
    const ph = (performance.now() - game.busyStart) / game.busyDur;
    const p0 = game.pull ? 0.22 : 0.28, p1 = game.pull ? 0.46 : 0.8;
    if (busy && !game.approach && ph > p0 && ph < p1) { wx = game.push.x; wz = game.push.z; spd = (game.pull ? 1.8 : 1.0) * Math.sin(((ph - p0) / (p1 - p0)) * Math.PI); }
    if (game.approach) {
      const ax = game.stand.x - s.feet.x, az = game.stand.z - s.feet.z, al = Math.hypot(ax, az);
      if (al > 0.01) { wx = ax / al; wz = az / al; spd = Math.min(CHILD.walk, al * 6); }
    }

    const accel = 1 - Math.exp(-dt * (speed > 0 || busy ? 10 : 14));
    s.vel.x += (wx * spd - s.vel.x) * accel;
    s.vel.z += (wz * spd - s.vel.z) * accel;

    const sx = s.vel.x * dt, sz = s.vel.z * dt;
    if (onStair(s.feet)) {
      s.feet.x = THREE.MathUtils.clamp(s.feet.x + sx, SX0 + CHILD.radius, SX1 - CHILD.radius);
      s.feet.z += sz;
    } else {
      if (blocked("x", sx)) s.vel.x = 0; else s.feet.x += sx;
      if (blocked("z", sz)) s.vel.z = 0; else s.feet.z += sz;
    }
    game.shoveBlocked = false;
    if (onStair(s.feet)) game.shove.set(0, 0, 0);
    if (game.shove.x || game.shove.z) {
      const hx = game.shove.x, hz = game.shove.z;
      if (blocked("x", hx)) game.shoveBlocked = true; else s.feet.x += hx;
      if (blocked("z", hz)) game.shoveBlocked = true; else s.feet.z += hz;
      game.shove.set(0, 0, 0);
    }

    const g = onStair(s.feet) ? stairY(s.feet.z) : groundAt(s.feet.x, s.feet.z, s.feet.y + RAY_HEIGHTS[0]);
    if (game.fly) {
      const up = game.locked && !game.mini ? (s.pressed.has(binds.jump) ? 1 : 0) - (s.pressed.has(binds.crouch) || s.pressed.has("ControlLeft") ? 1 : 0) : 0;
      s.vy += (up * 1.4 - s.vy) * (1 - Math.exp(-dt * 6));
      s.ray.set(s.tmp.set(s.feet.x, s.feet.y + 0.5, s.feet.z), UP);
      s.ray.far = 4;
      const ceil = s.ray.intersectObjects(s.near, false)[0];
      const top = ceil ? s.feet.y + 0.5 + ceil.distance - 1.1 : Infinity;
      s.feet.y = THREE.MathUtils.clamp(s.feet.y + s.vy * dt, g + 0.12, Math.max(g + 0.12, top));
      jumped = false;
    } else if (s.vy <= 0 && g >= s.feet.y - 0.02) {
      jumped = false;
      s.feet.y = g;
      s.vy = 0;
    } else {
      s.vy -= 9.81 * dt;
      s.feet.y = Math.max(g, s.feet.y + s.vy * dt);
    }

    const moved = Math.hypot(sx, sz);
    game.speed = moved / dt || 0;
    game.bob += (moved / CHILD.stride) * Math.PI;
    const stepN = Math.floor(game.bob / Math.PI);
    if (stepN !== lastStep && s.vy === 0 && !game.fly && game.speed > 0.3) sfxPick(s.feet.y < -0.6 ? ["pas/carrelage_1", "pas/carrelage_2", "pas/carrelage_3", "pas/carrelage_4"] : ["pas/bois_1", "pas/bois_2", "pas/bois_3", "pas/bois_4"], (game.crouch ? 0.05 : 0.11) * Math.min(1.4, game.speed / CHILD.walk), 0.1);
    lastStep = stepN;
    const walk = Math.min(game.speed / CHILD.walk, 1.6);

    s.eyeY += (s.feet.y + CHILD.eye + (game.tip ? 0.09 : 0) - (game.crouch ? 0.36 : 0) - s.eyeY) * (1 - Math.exp(-dt * 10));
    camera.position.set(
      s.feet.x + Math.cos(yawNow) * Math.sin(game.bob) * 0.012 * walk,
      s.eyeY - Math.abs(Math.sin(game.bob)) * 0.022 * walk,
      s.feet.z - Math.sin(yawNow) * Math.sin(game.bob) * 0.012 * walk,
    );

    if (game.drunk > 0.001 || s.euler.z !== 0) {
      s.euler.setFromQuaternion(camera.quaternion);
      const now = performance.now() / 1000;
      s.euler.z = game.drunk > 0.001 ? (Math.sin(now * 0.7) * 0.07 + Math.sin(now * 1.9) * 0.025) * game.drunk : 0;
      camera.quaternion.setFromEuler(s.euler);
    }
    let dy = yawNow - s.lastYaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const dp = s.euler.x - s.lastPitch;
    s.lastYaw = yawNow;
    s.lastPitch = s.euler.x;
    const kl = 1 - Math.exp(-dt * 8);
    game.look[0] += (THREE.MathUtils.clamp(-dy / dt / 6, -1, 1) - game.look[0]) * kl;
    game.look[1] += (THREE.MathUtils.clamp(-dp / dt / 6, -1, 1) - game.look[1]) * kl;
  });

  return (
    <PointerLockControls
      ref={plc}
      selector="#no-auto-lock"
      minPolarAngle={0.15}
      maxPolarAngle={Math.PI - 0.1}
      pointerSpeed={0.8}
      onLock={() => {
        if (game.lockPending) return;
        game.locked = true;
        game.started = true;
        game.resume = false;
      }}
      onUnlock={() => {
        game.locked = false;
        game.grab = false;
      }}
    />
  );
}
