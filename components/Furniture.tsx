"use client";

import { useLayoutEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { planX, planZ } from "@/lib/buildHouse";
import { game } from "@/lib/game";

const FLOOR = 0.06;
const H = Math.PI / 2;
const m = (id: string) => `/models/${id}/${id}_1k.gltf`;
const hidden = new THREE.MeshBasicMaterial({ visible: false });

type Item = { id: string; at: [number, number]; y?: number; r?: number; s?: number; solid?: boolean; tint?: number; plain?: boolean };

const ITEMS: Item[] = [
  { id: "sofa_02", at: [598, 321], r: -H, s: 1.12, tint: 0x8a7260, plain: true },
  ...[267, 308, 349].flatMap((y): Item[] => [
    { id: "dining_chair_02", at: [727, y], r: H, tint: 0xd9d1c4, plain: true },
    { id: "dining_chair_02", at: [843, y], r: -H, tint: 0xd9d1c4, plain: true },
  ]),
  { id: "dining_chair_02", at: [785, 225], tint: 0xd9d1c4, plain: true },
  { id: "dining_chair_02", at: [785, 391], r: Math.PI, tint: 0xd9d1c4, plain: true },
  { id: "coffee_table_round_01", at: [500, 321], s: 0.85 },
  { id: "modern_ceiling_lamp_01", at: [785, 308], y: 2.4 - 1.173, solid: false },
  ...[460, 520, 580].map((x): Item => ({ id: "bar_chair_round_01", at: [x, 440], tint: 0x3a3836 })),
  { id: "potted_plant_02", at: [855, 100] },
  { id: "wall_clock", at: [397.6, 230], y: 1.85, r: H, solid: false },
  { id: "rubber_duck_toy", at: [210, 462], y: 0.56, r: 0.6, s: 0.4, solid: false },
];

function Model({ id, at, y = FLOOR, r = 0, s = 1, solid = true, tint, plain }: Item) {
  const { gl, scene: root } = useThree();
  const { scene } = useGLTF(m(id));
  const obj = useMemo(() => {
    const o = scene.clone(true);
    o.traverse((c) => {
      const mesh = c as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = mesh.receiveShadow = true;
      if (tint == null) return;
      const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
      mat.color.set(tint);
      if (plain) { mat.map = null; mat.normalScale.setScalar(0.35); mat.roughness = 0.9; }
      mesh.material = mat;
    });
    return o;
  }, [scene, tint, plain]);

  useLayoutEffect(() => {
    gl.shadowMap.needsUpdate = true;
    if (!solid) return;
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(...box.getSize(new THREE.Vector3()).toArray()), hidden);
    box.getCenter(proxy.position);
    proxy.updateMatrixWorld(true);
    root.add(proxy);
    game.colliders.push(proxy);
    game.boxes.push(box);
    return () => {
      root.remove(proxy);
      proxy.geometry.dispose();
      const i = game.colliders.indexOf(proxy);
      if (i >= 0) {
        game.colliders.splice(i, 1);
        game.boxes.splice(i, 1);
      }
    };
  }, [obj, solid, gl, root]);

  return <primitive object={obj} position={[planX(at[0]), y, planZ(at[1])]} rotation-y={r} scale={s} />;
}

export default function Furniture() {
  return ITEMS.map((it, i) => <Model key={i} {...it} />);
}
