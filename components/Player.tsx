"use client";

import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { PointerLockControls } from "@react-three/drei";
import * as THREE from "three";
import { CHILD, game } from "@/lib/game";

const KEYS: Record<string, [number, number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1],
  KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

const RAY_HEIGHTS = [0.4, 0.62, 0.85, 1.0];
const CROUCH_RAYS = [0.35, 0.5];
const UP = new THREE.Vector3(0, 1, 0);

export default function Player({ spawn = [0, 0.06, 0] as [number, number, number], yaw = 0 }) {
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
    };
  }, []);

  useEffect(() => {
    camera.rotation.set(0, yaw, 0, "YXZ");
    const kd = (e: KeyboardEvent) => {
      s.pressed.add(e.code);
      if (e.code === "KeyE" && game.locked && !e.repeat) {
        game.interact = true;
        game.poke = performance.now();
      }
      if (e.code === "ShiftLeft" || e.code === "ShiftRight") s.run = true;
      if (e.code === "Space" && game.locked && !e.repeat && s.vy === 0 && performance.now() > game.busy) s.vy = 1.1;
    };
    const ku = (e: KeyboardEvent) => {
      s.pressed.delete(e.code);
      if (e.code === "ShiftLeft" || e.code === "ShiftRight") s.run = false;
    };
    const md = (e: MouseEvent) => {
      if (e.button !== 0 || !game.locked) return;
      game.grab = true;
      game.interact = true;
    };
    const mu = (e: MouseEvent) => e.button === 0 && (game.grab = false);
    const blur = () => {
      s.pressed.clear();
      s.run = false;
      game.grab = false;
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
      if (s.ray.intersectObjects(s.near, false).length) return true;
    }
    const nx = s.feet.x + (axis === "x" ? step + Math.sign(step) * CHILD.radius * 0.5 : 0);
    const nz = s.feet.z + (axis === "z" ? step + Math.sign(step) * CHILD.radius * 0.5 : 0);
    return groundAt(nx, nz, s.feet.y + rays[0]) - s.feet.y > CHILD.step;
  };

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    s.near = game.colliders.filter((o, i) => !o.userData.held && game.boxes[i].distanceToPoint(s.feet) < 1.5);

    let ix = 0, iz = 0;
    s.pressed.forEach((c) => {
      const k = KEYS[c];
      if (k) { ix += k[0]; iz += k[1]; }
    });
    s.euler.setFromQuaternion(camera.quaternion);
    const yawNow = s.euler.y;
    const fwdX = -Math.sin(yawNow), fwdZ = -Math.cos(yawNow);
    if (game.sit) {
      const k = 1 - Math.exp(-dt * 6);
      s.feet.lerp(game.sitPos, k);
      s.vel.set(0, 0, 0);
      s.vy = 0;
      s.euler.y += Math.atan2(Math.sin(game.sitYaw - s.euler.y), Math.cos(game.sitYaw - s.euler.y)) * k * (s.feet.distanceTo(game.sitPos) > 0.05 ? 1 : 0);
      camera.quaternion.setFromEuler(s.euler);
      game.crouch = false;
      game.speed = 0;
      s.eyeY += (s.feet.y + CHILD.eye - 0.4 - s.eyeY) * k;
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
    const want = game.holding || s.pressed.has("KeyC") || s.pressed.has("ControlLeft");
    if (!want && game.crouch) {
      s.ray.set(s.tmp.set(s.feet.x, s.feet.y + 0.3, s.feet.z), UP);
      s.ray.far = 0.75;
      game.crouch = s.ray.intersectObjects(s.near, false).length > 0;
    } else game.crouch = want;
    game.tip = !game.crouch && s.pressed.has("KeyQ");
    const speed = game.locked && len > 0 && !busy ? (game.crouch ? CHILD.walk * 0.5 : game.tip ? CHILD.walk * 0.6 : s.run ? CHILD.run : CHILD.walk) : 0;
    if (len > 0) { wx /= len; wz /= len; }
    let spd = speed;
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
    if (blocked("x", sx)) s.vel.x = 0; else s.feet.x += sx;
    if (blocked("z", sz)) s.vel.z = 0; else s.feet.z += sz;

    const g = groundAt(s.feet.x, s.feet.z, s.feet.y + RAY_HEIGHTS[0]);
    if (s.vy <= 0 && g >= s.feet.y - 0.02) {
      s.feet.y = g;
      s.vy = 0;
    } else {
      s.vy -= 9.81 * dt;
      s.feet.y = Math.max(g, s.feet.y + s.vy * dt);
    }

    const moved = Math.hypot(sx, sz);
    game.speed = moved / dt || 0;
    game.bob += (moved / CHILD.stride) * Math.PI;
    const walk = Math.min(game.speed / CHILD.walk, 1.6);

    s.eyeY += (s.feet.y + CHILD.eye + (game.tip ? 0.09 : 0) - (game.crouch ? 0.36 : 0) - s.eyeY) * (1 - Math.exp(-dt * 10));
    camera.position.set(
      s.feet.x + Math.cos(yawNow) * Math.sin(game.bob) * 0.012 * walk,
      s.eyeY - Math.abs(Math.sin(game.bob)) * 0.022 * walk,
      s.feet.z - Math.sin(yawNow) * Math.sin(game.bob) * 0.012 * walk,
    );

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
      minPolarAngle={0.15}
      maxPolarAngle={Math.PI - 0.1}
      pointerSpeed={0.8}
      onLock={() => (game.locked = true)}
      onUnlock={() => {
        game.locked = false;
        game.grab = false;
      }}
    />
  );
}
