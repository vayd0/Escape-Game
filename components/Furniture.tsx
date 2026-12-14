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

type Item = { id: string; at: [number, number]; y?: number; r?: number; s?: number; solid?: boolean; hide?: string; tint?: number; fabric?: number };

const loader = new THREE.TextureLoader();
const linen = (name: string) => {
  const t = loader.load(`/textures/rough_linen/${name}.jpg`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
let fab: THREE.Texture | null = null;
const fabric = () => (fab ??= linen("diff"));

function reupholster(m: THREE.MeshStandardMaterial, hex: number) {
  const tex = fabric();
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFab = { value: tex };
    sh.uniforms.uTint = { value: new THREE.Color(hex) };
    sh.fragmentShader = "uniform sampler2D uFab;\nuniform vec3 uTint;\n" + sh.fragmentShader.replace(
      "#include <map_fragment>",
      `vec4 sampledDiffuseColor = texture2D(map, vMapUv);
      float lum = dot(sampledDiffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      vec3 fab = uTint * (0.75 + 0.5 * dot(texture2D(uFab, vMapUv * 6.0).rgb, vec3(0.299, 0.587, 0.114)));
      sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb * 0.5, fab, smoothstep(0.0025, 0.005, lum));
      diffuseColor *= sampledDiffuseColor;`,
    );
  };
  m.customProgramCacheKey = () => "fab" + hex;
}

const ITEMS: Item[] = [
  { id: "sofa_02", at: [597, 321], r: -H },
  { id: "coffee_table_round_01", at: [500, 321], s: 0.85 },
  ...[267, 308, 349].flatMap((y): Item[] => [
    { id: "dining_chair_02", at: [727, y], r: H, fabric: 0xcfc8bc },
    { id: "dining_chair_02", at: [843, y], r: -H, fabric: 0xcfc8bc },
  ]),
  { id: "dining_chair_02", at: [785, 225], r: 0, fabric: 0xcfc8bc },
  { id: "dining_chair_02", at: [785, 391], r: Math.PI, fabric: 0xcfc8bc },
  { id: "modern_ceiling_lamp_01", at: [785, 308], y: 2.4 - 1.173, solid: false },
  ...[460, 520, 580].map((x): Item => ({ id: "bar_chair_round_01", at: [x, 440], tint: 0x3a3836 })),
  { id: "potted_plant_02", at: [440, 470] },
  { id: "wall_clock", at: [397.6, 230], y: 1.85, r: H, solid: false },
  { id: "rubber_duck_toy", at: [210, 462], y: 0.56, r: 0.6, s: 0.4, solid: false },
];

function Model({ id, at, y = FLOOR, r = 0, s = 1, solid = true, hide, tint, fabric: fabHex }: Item) {
  const gl = useThree((st) => st.gl);
  const { scene } = useGLTF(m(id));
  const obj = useMemo(() => {
    const o = scene.clone(true);
    if (hide) o.getObjectByName(hide)?.removeFromParent();
    o.traverse((c) => {
      const mesh = c as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = mesh.receiveShadow = true;
      if (tint == null && fabHex == null) return;
      const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
      if (tint != null) mat.color.set(tint);
      if (fabHex != null) reupholster(mat, fabHex);
      mesh.material = mat;
    });
    return o;
  }, [scene, hide, tint, fabHex]);

  useLayoutEffect(() => {
    obj.updateMatrixWorld(true);
    const meshes: THREE.Object3D[] = [];
    if (solid) obj.traverse((c) => (c as THREE.Mesh).isMesh && meshes.push(c));
    meshes.forEach((c) => {
      game.colliders.push(c);
      game.boxes.push(new THREE.Box3().setFromObject(c));
    });
    gl.shadowMap.needsUpdate = true;
    return () => {
      meshes.forEach((c) => {
        const i = game.colliders.indexOf(c);
        if (i >= 0) {
          game.colliders.splice(i, 1);
          game.boxes.splice(i, 1);
        }
      });
    };
  }, [obj, solid, gl]);

  return <primitive object={obj} position={[planX(at[0]), y, planZ(at[1])]} rotation-y={r} scale={s} />;
}

export default function Furniture() {
  return (
    <>
      {ITEMS.map((it, i) => (
        <Model key={i} {...it} />
      ))}
    </>
  );
}
