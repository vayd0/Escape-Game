"use client";

import { Suspense, useEffect, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { EffectComposer, N8AO, ToneMapping } from "@react-three/postprocessing";
import { Stats } from "@react-three/drei";
import { ToneMappingMode } from "postprocessing";
import House from "./House";
import Player from "./Player";
import Hands from "./Hands";
import Furniture from "./Furniture";
import Outside from "./Outside";
import Cartoon from "./Cartoon";
import { CHILD } from "@/lib/game";

export default function Game() {
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    const onChange = () => setLocked(!!document.pointerLockElement);
    document.addEventListener("pointerlockchange", onChange);
    return () => document.removeEventListener("pointerlockchange", onChange);
  }, []);

  return (
    <div className="game">
      <Canvas
        shadows="soft"
        dpr={1}
        camera={{ fov: 70, near: 0.1, far: 60, position: [0, CHILD.eye, 0] }}
      >
        <Player spawn={[4.5, 0.06, 0]} yaw={Math.PI / 2} />
        <Stats />
        <House />
        <Outside />
        <Suspense fallback={null}>
          <Furniture />
        </Suspense>
        <Hands />
        <EffectComposer multisampling={0}>
          <N8AO halfRes aoRadius={0.6} distanceFalloff={1} intensity={2.6} color="#3a2416" />
          <ToneMapping mode={ToneMappingMode.NEUTRAL} />
          <Cartoon />
        </EffectComposer>
      </Canvas>
      {locked ? (
        <div className="crosshair" />
      ) : (
        <div className="overlay">
          <h1>La maison</h1>
          <p>Cliquer pour jouer</p>
          <p className="keys">ZQSD / flèches : marcher · Maj : courir · souris : regarder · E / clic : porte, attraper · Échap : pause</p>
        </div>
      )}
    </div>
  );
}
