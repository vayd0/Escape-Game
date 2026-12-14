"use client";

import { useLayoutEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { buildHouse } from "@/lib/buildHouse";
import { CHILD, game } from "@/lib/game";

type Door = {
  group: THREE.Group;
  open: number;
  closed: number;
  target: number;
  len: number;
  mid: THREE.Vector3;
  openedAt: number;
  idx: number[];
};

type HouseCtx = { doors: Door[]; dispose: () => void };

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const REACH = 1.6;

export default function House() {
  const { gl, scene, camera } = useThree();
  const ctx = useRef<HouseCtx | null>(null);
  const tools = useRef({ ray: new THREE.Raycaster(), dir: new THREE.Vector3(), doorMeshes: [] as THREE.Object3D[] });

  useLayoutEffect(() => {
    const before = new Set(scene.children);
    const c = buildHouse(gl, scene, camera) as HouseCtx;
    ctx.current = c;
    const added = scene.children.filter((o) => !before.has(o));
    game.colliders = [];
    scene.updateMatrixWorld(true);
    added.forEach((root) =>
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && !(m.material instanceof THREE.ShaderMaterial)) game.colliders.push(m);
      }),
    );
    game.boxes = game.colliders.map((o) => new THREE.Box3().setFromObject(o));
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
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    return () => {
      gl.shadowMap.autoUpdate = true;
      c.dispose();
      added.forEach((o) => scene.remove(o));
      scene.environment = null;
      game.colliders = [];
      game.boxes = [];
    };
  }, [gl, scene, camera]);

  useFrame((state, delta) => {
    const c = ctx.current;
    if (!c) return;
    const now = state.clock.elapsedTime;
    const { ray, dir, doorMeshes } = tools.current;
    const feet = game.feet;
    const flat = (v: THREE.Vector3) => Math.hypot(v.x - feet.x, v.z - feet.z);

    if (game.interact) {
      game.interact = false;
      camera.getWorldDirection(dir);
      ray.set(camera.position, dir);
      ray.far = REACH;
      const hit = ray.intersectObjects(doorMeshes, false)[0];
      const d = hit?.object.userData.door as Door | undefined;
      if (d) {
        if (d.target === d.closed) {
          const h = d.group.position;
          const leafMid = (a: number) => Math.hypot(h.x + Math.cos(a) * d.len * 0.5 - feet.x, h.z - Math.sin(a) * d.len * 0.5 - feet.z);
          const a1 = d.closed + Math.PI / 2, a2 = d.closed - Math.PI / 2;
          d.target = leafMid(a1) > leafMid(a2) ? a1 : a2;
          d.openedAt = now;
        } else if (flat(d.mid) > 0.6) {
          d.target = d.closed;
        }
      }
    }

    c.doors.forEach((d) => {
      if (d.target !== d.closed && now - d.openedAt > 1.5 && flat(d.mid) > d.len + CHILD.radius + 0.5) d.target = d.closed;
      const diff = wrap(d.target - d.group.rotation.y);
      if (Math.abs(diff) < 0.0005) return;
      d.group.rotation.y += diff * (1 - Math.exp(-delta * (d.target === d.closed ? 4 : 6)));
      d.group.updateMatrixWorld(true);
      d.idx.forEach((i) => game.boxes[i].setFromObject(game.colliders[i]));
    });
  });

  return null;
}
