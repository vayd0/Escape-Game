"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { Sky } from "@react-three/drei";
import * as THREE from "three";
import { planX, planZ } from "@/lib/buildHouse";

const SUN: [number, number, number] = [-8.5, 6.2, 9.5];
const TREES = 32;

export default function Outside() {
  const trunks = useRef<THREE.InstancedMesh>(null);
  const crowns = useRef<THREE.InstancedMesh>(null);

  const ground = useMemo(() => {
    const sh = new THREE.Shape([new THREE.Vector2(-60, -60), new THREE.Vector2(60, -60), new THREE.Vector2(60, 60), new THREE.Vector2(-60, 60)]);
    const x0 = planX(40), x1 = planX(1330), y0 = -planZ(650), y1 = -planZ(0);
    sh.holes.push(new THREE.Path([new THREE.Vector2(x0, y0), new THREE.Vector2(x0, y1), new THREE.Vector2(x1, y1), new THREE.Vector2(x1, y0)]));
    return new THREE.ShapeGeometry(sh);
  }, []);

  const spots = useMemo(() => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    return Array.from({ length: TREES }, () => {
      const a = rnd() * Math.PI * 2, d = 16 + rnd() * 26;
      return { x: Math.cos(a) * d * 1.2, z: Math.sin(a) * d, s: 0.8 + rnd() * 0.7, r: rnd() * Math.PI };
    });
  }, []);

  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    spots.forEach((t, i) => {
      q.setFromEuler(e.set(0, t.r, 0));
      trunks.current!.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, 1.2 * t.s, t.z), q, new THREE.Vector3(t.s, t.s, t.s)));
      crowns.current!.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, 3.6 * t.s, t.z), q, new THREE.Vector3(t.s * 1.1, t.s * 1.3, t.s * 1.1)));
    });
    trunks.current!.instanceMatrix.needsUpdate = true;
    crowns.current!.instanceMatrix.needsUpdate = true;
  }, [spots]);

  return (
    <>
      <fog attach="fog" args={["#d4dde3", 28, 58]} />
      <Sky distance={55} sunPosition={SUN} turbidity={4} rayleigh={1.2} mieCoefficient={0.004} mieDirectionalG={0.85} />
      <mesh rotation-x={-Math.PI / 2} position-y={-0.002} geometry={ground} receiveShadow>
        <meshStandardMaterial color="#5f8a3e" roughness={1} />
      </mesh>
      <instancedMesh ref={trunks} args={[undefined, undefined, TREES]}>
        <cylinderGeometry args={[0.12, 0.18, 2.4, 7]} />
        <meshStandardMaterial color="#5a4030" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={crowns} args={[undefined, undefined, TREES]}>
        <icosahedronGeometry args={[1.8, 1]} />
        <meshStandardMaterial color="#4c7a32" roughness={0.85} flatShading />
      </instancedMesh>
    </>
  );
}
