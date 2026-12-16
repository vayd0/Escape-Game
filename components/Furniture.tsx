"use client";

import { useLayoutEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { SimplifyModifier } from "three/examples/jsm/modifiers/SimplifyModifier.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { planX, planZ } from "@/lib/buildHouse";
import { game } from "@/lib/game";

const FLOOR = 0.06;
const H = Math.PI / 2;
const m = (id: string) => `/models/${id}/${id}_1k.gltf`;
const hidden = new THREE.MeshBasicMaterial({ visible: false });
const LOD_IDS = new Set(["potted_plant_02", "bar_chair_round_01"]);
const LOD_FAR = 7;
const lodCache = new Map<THREE.BufferGeometry, Promise<THREE.BufferGeometry>>();
const simplified = (src: THREE.BufferGeometry) => {
  let p = lodCache.get(src);
  if (!p) {
    const g = src.clone();
    g.deleteAttribute("normal");
    g.deleteAttribute("tangent");
    const welded = mergeVertices(g, 1e-4);
    p = new SimplifyModifier().modify(welded, Math.floor(welded.attributes.position.count * 0.8)).then((out) => {
      out.computeVertexNormals();
      return out;
    });
    lodCache.set(src, p);
  }
  return p;
};

type Item = { id: string; at: [number, number]; y?: number; r?: number; s?: number; solid?: boolean; tint?: number; plain?: boolean };

const ITEMS: Item[] = [
  { id: "sofa_02", at: [598, 321], r: -H, s: 0.95, tint: 0x8a7260, plain: true },
  { id: "coffee_table_round_01", at: [500, 321], s: 0.85 },
  { id: "modern_ceiling_lamp_01", at: [785, 308], y: 2.4 - 1.173, solid: false },
  ...[460, 520, 580].map((x): Item => ({ id: "bar_chair_round_01", at: [x, 440], tint: 0x3a3836 })),
  { id: "potted_plant_02", at: [855, 100] },
  { id: "rubber_duck_toy", at: [210, 462], y: 0.56, r: 0.6, s: 0.4, solid: false },
];

function Model({ id, at, y = FLOOR, r = 0, s = 1, solid = true, tint, plain }: Item) {
  const { gl, scene: root } = useThree();
  const { scene } = useGLTF(m(id));
  const obj = useMemo(() => {
    const o = scene.clone(true);
    o.name = id;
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
    if (!LOD_IDS.has(id)) return o;
    const lod = new THREE.LOD();
    const far = o.clone(true);
    lod.addLevel(o, 0);
    lod.addLevel(far, LOD_FAR);
    far.traverse((c) => {
      const mesh = c as THREE.Mesh;
      if (mesh.isMesh) simplified(mesh.geometry).then((g) => { mesh.geometry = g; });
    });
    return lod;
  }, [scene, tint, plain, id]);

  useLayoutEffect(() => {
    gl.shadowMap.needsUpdate = true;
    obj.updateMatrixWorld(true);
    obj.traverse((c) => { c.matrixAutoUpdate = false; });
    if (!solid) return;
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
