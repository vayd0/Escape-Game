"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { EffectComposer, N8AO } from "@react-three/postprocessing";
import { Stats } from "@react-three/drei";
import House from "./House";
import Space from "./Space";
import Fight from "./Fight";
import Player from "./Player";
import Hands from "./Hands";
import Furniture from "./Furniture";
import Outside from "./Outside";
import Cartoon from "./Cartoon";
import LegoGame from "./LegoGame";
import Menu from "./Menu";
import { CHILD, game } from "@/lib/game";
import { binds, keyIcon, keyLabel } from "@/lib/keys";

function Hint() {
  const el = useRef<HTMLDivElement>(null);
  const txt = useRef<HTMLSpanElement>(null);
  const icon = useRef<HTMLImageElement>(null);
  const cap = useRef<HTMLSpanElement>(null);
  const ring = useRef<SVGCircleElement>(null);
  useEffect(() => {
    let id = 0;
    const tick = () => {
      const s = el.current!.style;
      s.opacity = game.hint ? "1" : "0";
      if (game.hint) {
        txt.current!.textContent = game.hintText;
        el.current!.classList.toggle("off", game.hintOff);
        el.current!.classList.toggle("locked", game.hintLocked);
      }
      el.current!.classList.toggle("hold", game.hintHold);
      const src = keyIcon(binds.interact, game.interactDown && game.hint);
      if (src && icon.current!.getAttribute("src") !== src) icon.current!.src = src;
      icon.current!.style.display = src ? "" : "none";
      cap.current!.style.display = src ? "none" : "";
      cap.current!.textContent = keyLabel(binds.interact);
      ring.current!.style.strokeDashoffset = `${100 - game.hold * 100}`;
      if (game.hint) {
        s.left = `${(game.hintPos.x + 1) * 50}%`;
        s.top = `${(1 - game.hintPos.y) * 50}%`;
        s.transform = `translate(-50%, -50%) perspective(400px) rotateY(${game.hintTilt[0]}rad) rotateX(${game.hintTilt[1]}rad) rotate(-1.5deg) scale(0.45)`;
      }
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div ref={el} className="hint">
      <span className="key">
        <svg viewBox="0 0 100 100"><circle className="track" cx="50" cy="50" r="44" /><circle ref={ring} className="fill" cx="50" cy="50" r="44" pathLength={100} /></svg>
        <img ref={icon} alt="" />
        <span ref={cap} className="cap" />
      </span>
      <span ref={txt} className="lbl">Ouvrir</span>
      <em>Trop haut</em>
    </div>
  );
}

function FpsCap() {
  const advance = useThree((s) => s.advance);
  const clock = useThree((s) => s.clock);
  useEffect(() => {
    const step = 1000 / 60;
    let id = 0, last = 0;
    const tick = (t: number) => {
      id = requestAnimationFrame(tick);
      if (t - last < step - 1) return;
      if (t - last > step * 3) clock.elapsedTime = (t - step) / 1000;
      last = t - last > step * 3 ? t : last + step;
      advance(t / 1000);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [advance, clock]);
  return null;
}

function Resume() {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id = 0;
    const tick = () => {
      el.current!.style.display = game.resume && !game.locked ? "flex" : "none";
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div ref={el} className="resume" onClick={() => game.lock()}>
      <span>Cliquer pour reprendre</span>
    </div>
  );
}

function Blink() {
  const box = useRef<HTMLDivElement>(null);
  const a = useRef<HTMLElement>(null);
  const b = useRef<HTMLElement>(null);
  useEffect(() => {
    let id = 0;
    const tick = () => {
      const t = `scaleY(${game.blink})`;
      a.current!.style.transform = b.current!.style.transform = t;
      box.current!.style.background = game.flash > 0 ? `rgba(255,255,255,${game.flash})` : `rgba(13,11,18,${game.blink ** 8})`;
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div ref={box} className="blink">
      <i ref={a} />
      <i ref={b} />
    </div>
  );
}

function TorchHint() {
  const el = useRef<HTMLDivElement>(null);
  const txt = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let id = 0;
    const tick = () => {
      const torch = game.hand >= 0 && game.keys[game.hand] === "torch" && !game.cine && game.menu < 0.5;
      const on = torch || game.fishing || (game.vacHeld && game.menu < 0.5);
      el.current!.style.opacity = on ? "1" : "0";
      if (on) txt.current!.textContent = game.fishing ? "Cliquer pour pêcher" : game.vacHeld ? "Maintenir clic pour aspirer" : game.torchOn ? "Éteindre" : "Allumer";
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div ref={el} className="torch-hint">
      <img src="/ui/souris-gauche.svg" alt="" />
      <span ref={txt}>Allumer</span>
    </div>
  );
}

function FightHud() {
  const el = useRef<HTMLDivElement>(null);
  const me = useRef<HTMLDivElement>(null);
  const meT = useRef<HTMLDivElement>(null);
  const foe = useRef<HTMLDivElement>(null);
  const foeT = useRef<HTMLDivElement>(null);
  const msg = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id = 0;
    const tr = { me: 1, foe: 1 };
    const tick = () => {
      el.current!.style.opacity = game.fight ? "1" : "0";
      tr.me = game.fhp > tr.me ? game.fhp : tr.me + (game.fhp - tr.me) * 0.04;
      tr.foe = game.ehp > tr.foe ? game.ehp : tr.foe + (game.ehp - tr.foe) * 0.04;
      me.current!.style.width = `${game.fhp * 100}%`;
      meT.current!.style.width = `${tr.me * 100}%`;
      foe.current!.style.width = `${game.ehp * 100}%`;
      foeT.current!.style.width = `${tr.foe * 100}%`;
      el.current!.classList.toggle("low", game.fhp < 0.25);
      el.current!.classList.toggle("heal", game.fheal);
      if (msg.current!.textContent !== game.fightMsg) { msg.current!.textContent = game.fightMsg; if (game.fightMsg) msg.current!.animate([{ transform: "scale(2.4) rotate(-8deg)", opacity: 0 }, { transform: "scale(0.9) rotate(-4deg)", opacity: 1, offset: 0.7 }, { transform: "scale(1) rotate(-4deg)", opacity: 1 }], { duration: 420, easing: "ease-out" }); }
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div ref={el} className="fight">
      <div className="fbar fme"><span className="fname">Toi</span><div className="ftrack"><i ref={meT} className="ftrail" /><i ref={me} className="ffill" /></div></div>
      <div className="fvs">VS</div>
      <div className="fbar ffoe"><span className="fname">Cyber-Nath</span><div className="ftrack"><i ref={foeT} className="ftrail" /><i ref={foe} className="ffill" /></div></div>
      <div className="fheal">+ VIE</div>
      <div className="fkeys"><span><img src={keyIcon(binds.interact) ?? ""} alt="" />Attaquer</span><span><img src={keyIcon(binds.jump) ?? ""} alt="" />Sauter</span></div>
      <div ref={msg} className="fmsg" />
    </div>
  );
}

function Shards() {
  const el = useRef<HTMLDivElement>(null);
  const fade = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id = 0;
    const tick = () => {
      if (el.current!.textContent !== `${game.shards}/15`) { if (el.current!.textContent) el.current!.animate([{ transform: "scale(1.6)" }, { transform: "scale(1)" }], { duration: 450, easing: "ease-out" }); el.current!.textContent = `${game.shards}/15`; }
      fade.current!.style.opacity = `${game.fade}`;
      el.current!.style.opacity = game.started && !game.cine && game.menu < 0.5 ? "1" : "0";
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <>
      <div ref={fade} className="fade" />
      <div ref={el} className="shards" />
    </>
  );
}

export default function Game() {
  const [locked, setLocked] = useState(false);
  const [sketch, setSketch] = useState(true);
  const [contrast, setContrast] = useState(0.5);
  const [settings, setSettings] = useState(false);

  useEffect(() => {
    const open = () => setSettings(true);
    window.addEventListener("menu-settings", open);
    return () => window.removeEventListener("menu-settings", open);
  }, []);

  const closeSettings = () => {
    game.settings = false;
    setSettings(false);
  };

  useEffect(() => {
    const v = localStorage.getItem("sketch") !== "0";
    game.sketch = v;
    setSketch(v);
    const c = Number(localStorage.getItem("contrast") ?? 0.5);
    game.contrast = c;
    setContrast(c);
  }, []);

  const changeContrast = (e: React.ChangeEvent<HTMLInputElement>) => {
    const c = Number(e.target.value);
    game.contrast = c;
    setContrast(c);
    localStorage.setItem("contrast", String(c));
  };

  const toggleSketch = (e: React.MouseEvent) => {
    e.stopPropagation();
    const v = !sketch;
    game.sketch = v;
    setSketch(v);
    localStorage.setItem("sketch", v ? "1" : "0");
  };

  useEffect(() => {
    const onChange = () => setLocked(!!document.pointerLockElement);
    document.addEventListener("pointerlockchange", onChange);
    return () => document.removeEventListener("pointerlockchange", onChange);
  }, []);

  return (
    <div className={locked ? "game" : "game in-menu"}>
      <Canvas
        shadows="soft"
        dpr={1}
        frameloop="never"
        camera={{ fov: 70, near: 0.03, far: 60, position: [0, CHILD.eye, 0] }}
      >
        <FpsCap />
        <Player spawn={[4.5, 0.06, 0]} yaw={Math.PI / 2} />
        <Menu />
        <Stats />
        <House />
        <Space />
        <Fight />
        <Outside />
        <Suspense fallback={null}>
          <Furniture />
        </Suspense>
        <Hands />
        <EffectComposer multisampling={0}>
          <N8AO halfRes aoRadius={0.6} distanceFalloff={1} intensity={2.6} color="#3a2416" />
          <Cartoon />
        </EffectComposer>
      </Canvas>
      <Hint />
      <Shards />
      <FightHud />
      <LegoGame />
      <TorchHint />
      <Blink />
      <Resume />
      <svg className="inv" viewBox="0 0 1401 438" aria-hidden>
        <path d="M0 324.534V100.638C0 61.3707 30.2873 28.7511 69.4464 25.8435L330.505 6.4595C376.282 3.06052 414.344 41.2113 410.84 86.9798L389.984 359.347C386.723 401.941 348.596 433.213 306.187 428.077L65.9838 398.99C28.3247 394.43 0 362.468 0 324.534Z" />
        <path d="M913.966 339.551L887.445 82.5513C883.499 44.3138 851.282 15.25 812.841 15.25H588.159C549.718 15.25 517.501 44.3138 513.555 82.5514L487.034 339.551C482.47 383.783 517.172 422.25 561.638 422.25H839.362C883.828 422.25 918.53 383.783 913.966 339.551Z" />
        <path d="M1401 324.534V100.638C1401 61.3707 1370.71 28.7511 1331.55 25.8435L1070.49 6.4595C1024.72 3.06052 986.656 41.2113 990.16 86.9798L1011.02 359.347C1014.28 401.941 1052.4 433.213 1094.81 428.077L1335.02 398.99C1372.68 394.43 1401 362.468 1401 324.534Z" />
      </svg>
      {locked && <div className="crosshair" />}
      {!locked && settings && (
        <div className="overlay settings" onClick={closeSettings}>
          <div className="menu" onClick={(e) => e.stopPropagation()}>
            <button className={sketch ? "toggle on" : "toggle"} onClick={toggleSketch}>
              <span>Filtre dessin</span>
              <i />
            </button>
            <label className="slider">
              <span>Contraste</span>
              <input type="range" min={0} max={1} step={0.01} value={contrast} onChange={changeContrast} />
            </label>
            <button className="toggle back" onClick={closeSettings}>
              <span>Retour</span>
            </button>
          </div>
          <p className="keys">ZQSD / flèches : marcher · Maj : courir · Espace : sauter · A : pointe des pieds · C : s'accroupir · souris : regarder · E / clic : porte, attraper · Échap : pause</p>
        </div>
      )}
    </div>
  );
}
