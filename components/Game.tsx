"use client";

import { Suspense, useEffect, useRef, useState } from "react";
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
import { CHILD, game } from "@/lib/game";

function Hint() {
  const el = useRef<HTMLDivElement>(null);
  const txt = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let id = 0;
    const tick = () => {
      const s = el.current!.style;
      s.opacity = game.hint ? "1" : "0";
      txt.current!.textContent = game.hintText;
      el.current!.classList.toggle("off", game.hintOff);
      if (game.hint) {
        s.left = `${(game.hintPos.x + 1) * 50}%`;
        s.top = `${(1 - game.hintPos.y) * 50}%`;
        s.transform = `translate(-50%, -50%) perspective(400px) rotateY(${game.hintTilt[0]}rad) rotateX(${game.hintTilt[1]}rad)`;
      }
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, []);
  return <div ref={el} className="hint"><span>E</span><span ref={txt}>Ouvrir</span><em>Trop haut</em></div>;
}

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
        camera={{ fov: 70, near: 0.03, far: 60, position: [0, CHILD.eye, 0] }}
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
      <Hint />
      {locked ? (
        <div className="crosshair" />
      ) : (
        <div className="overlay">
          <h1>La maison</h1>
          <p>Cliquer pour jouer</p>
          <p className="keys">ZQSD / flèches : marcher · Maj : courir · Espace : sauter · A : pointe des pieds · C : s'accroupir · souris : regarder · E / clic : porte, attraper · Échap : pause</p>
        </div>
      )}
    </div>
  );
}
