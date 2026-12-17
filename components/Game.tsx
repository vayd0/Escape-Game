"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { EffectComposer, N8AO } from "@react-three/postprocessing";
import { useProgress } from "@react-three/drei";
import { SOUNDS } from "@/lib/soundList";
import { VOICES } from "@/lib/voices";
import House from "./House";
import Space from "./Space";
import Fight from "./Fight";
import Glue from "./Glue";
import Watch from "./Watch";
import Lose from "./Lose";
import Sheet, { Sheet3D, openSettings } from "./Sheet";
import { loop, preloadAll, sfx, sfxPause } from "@/lib/sfx";
import Player from "./Player";
import Hands from "./Hands";
import Furniture from "./Furniture";
import Outside from "./Outside";
import Cartoon from "./Cartoon";
import LegoGame from "./LegoGame";
import Menu from "./Menu";
import { CHILD, game } from "@/lib/game";
import { binds, keyIcon, keyLabel } from "@/lib/keys";
import { voice } from "@/lib/voice";
import { planX, planZ } from "@/lib/buildHouse";
import Extras from "./Extras";
import Ambiance from "./Ambiance";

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
        if (game.mini) {
          s.left = "28px";
          s.top = "calc(100% - 60px)";
          s.transform = "translate(0, -50%) rotate(-1.5deg) scale(0.45)";
          s.transformOrigin = "left center";
        } else {
          s.left = `${(game.hintPos.x + 1) * 50}%`;
          s.top = `${(1 - game.hintPos.y) * 50}%`;
          s.transform = `translate(-50%, -50%) perspective(400px) rotateY(${game.hintTilt[0]}rad) rotateX(${game.hintTilt[1]}rad) rotate(-1.5deg) scale(0.45)`;
          s.transformOrigin = "";
        }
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
      if (t - last < step - 4) return;
      if (t - last > step * 3) clock.elapsedTime = (t - step) / 1000;
      last = t - last > step * 3 ? t : Math.max(last + step, t - 4);
      advance(t / 1000);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [advance, clock]);
  return null;
}

let mus: null | Record<"menu" | "calm" | "tense" | "fight" | "space", ReturnType<typeof loop>> = null;

function Subtitle() {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id = 0, last = "", alienAt = 0;
    const tick = () => {
      const pz = game.started && !game.locked && !game.mini && !game.end && !game.cine;
      voice.pause(pz);
      sfxPause(pz);
      mus ??= { menu: loop("musique/musique_du_menu"), calm: loop("musique/ambiance_calme"), tense: loop("musique/ambiance_tension"), fight: loop("musique/combat"), space: loop("musique/espace") };
      const duck = voice.current ? 0.3 : 1, play = game.started && !game.end && (!game.mini || ["sheet", "lego", "fish", "whack", "tablet", "lapse"].includes(game.mini)), tense = game.timeLeft < 120;
      mus.menu.set(!game.started ? 0.2 : 0);
      mus.calm.set(play && !tense ? 0.09 * duck : 0);
      mus.tense.set(play && tense ? 0.12 * duck : 0);
      mus.fight.set((game.fight || game.mini === "fight") && !game.won && !game.end ? 0.22 * (voice.current ? 0.5 : 1) : 0, 0.9);
      const inSpace = game.mini === "space" && !game.end;
      mus.space.set(inSpace ? 0.35 * duck : 0);
      if (inSpace && performance.now() > alienAt) { if (alienAt) sfx("ambiance/alien", 0.12 + Math.random() * 0.1, 0.45 + Math.random() * 0.9, 900 + Math.random() * 2500); alienAt = performance.now() + 4000 + Math.random() * 7000; }
      if (!inSpace) alienAt = 0;
      const c = voice.current, txt = c ? c.text : "";
      if (txt !== last) { last = txt; el.current!.textContent = txt; el.current!.style.opacity = txt ? "1" : "0"; }
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, []);
  return <div ref={el} className="subtitle" />;
}

function End() {
  const [end, setEnd] = useState("");
  useEffect(() => {
    let id = 0;
    const tick = () => {
      if (game.end) setEnd(game.end);
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, []);
  if (!end || end === "lose" || end === "win") return null;
  return (
    <div className={`end ${end}`}>
      <h1>{end === "win" ? "Le vase est réparé !" : "17:15… Mamie est rentrée !"}</h1>
      <p>{end === "win" ? `Tous les morceaux en ${Math.floor((900 - game.timeLeft) / 60)} min ${String(Math.floor(900 - game.timeLeft) % 60).padStart(2, "0")} s` : `Tu n'as retrouvé que ${game.shards} morceaux sur 15`}</p>
      <button onClick={() => location.reload()}>Rejouer</button>
    </div>
  );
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

function Loading() {
  const { active, progress, total } = useProgress();
  const box = useRef<HTMLDivElement>(null);
  const obj = useRef<HTMLObjectElement>(null);
  const percent = useRef<HTMLSpanElement>(null);
  const st = useRef({ active, progress, total });
  st.current = { active, progress, total };
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const t0 = performance.now();
    let id = 0, readyAt = 0, done = 0, shown = 0, last = t0, positioned = false;
    const ids = Object.values(VOICES).map((v) => v.f).filter((f) => f !== "MANQUANTE"), N = SOUNDS.length + ids.length;
    preloadAll(SOUNDS, () => { done++; });
    ids.forEach((f) => fetch(`/voix/${f}`, { cache: "force-cache" }).then((r) => r.blob()).catch(() => null).finally(() => { done++; }));
    const tick = () => {
      const now = performance.now(), fdt = Math.min(0.1, (now - last) / 1000), t = (now - t0) / 1000, { active: a, progress: pr, total: n } = st.current;
      const files = n === 0 ? 0 : pr / 100;
      const audio = Math.min(1, done / N);
      const p = files * 0.45 + audio * 0.4 + (game.fridge ? 0.1 : 0) + (game.menuReady ? 0.05 : 0);
      const target = t > 30 ? 1 : Math.min(1, p);
      const root = obj.current?.contentDocument?.documentElement as unknown as SVGSVGElement | undefined;
      shown = Math.min(target, shown + Math.min(fdt / 2, Math.max(0.004, (target - shown) * 0.08)));
      percent.current!.textContent = `${Math.floor(shown * 100)}%`;
      if (root) {
        const vacuum = root.getElementById("aspirateur");
        const vacuumRect = vacuum?.getBoundingClientRect();
        const svgRect = root.getBoundingClientRect();
        const artRect = obj.current!.getBoundingClientRect();
        if (vacuumRect && svgRect.width && svgRect.height) {
          percent.current!.style.left = `${(vacuumRect.left + vacuumRect.width / 2 - svgRect.left) * artRect.width / svgRect.width}px`;
          percent.current!.style.top = `${(vacuumRect.top - 55 - svgRect.top) * artRect.height / svgRect.height}px`;
          if (!positioned) {
            percent.current!.style.opacity = "1";
            positioned = true;
          }
        }
      }
      const ready = shown >= 0.999 && (t > 30 || (!a && !!game.fridge && game.menuReady && done >= N));
      if (ready && !readyAt) readyAt = now;
      if (readyAt && now - readyAt > 400) {
        box.current!.classList.add("hidden");
        setTimeout(() => { game.loaded = true; setGone(true); }, 550);
        return;
      }
      last = now;
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);
  if (gone) return null;
  return (
    <div ref={box} className="loading-screen">
      <div className="loading-art">
        <object ref={obj} type="image/svg+xml" data="/ui/chargement.svg" aria-label="Chargement" />
        <span ref={percent} className="loading-progress">0%</span>
      </div>
    </div>
  );
}

function ExtraHelp() {
  const el = useRef<HTMLDivElement>(null);
  const esc = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id = 0, last: unknown = null;
    const tick = () => {
      const help = game.cine || game.end ? [] : game.help;
      if (help !== last) {
        last = help;
        el.current!.style.opacity = help.length ? "1" : "0";
        if (help.length) el.current!.replaceChildren(...help.map((h) => {
          const d = document.createElement("div");
          h.icons.forEach((ic) => {
            if (ic.startsWith("cap:")) { const c = document.createElement("span"); c.className = "help-cap"; c.textContent = ic.slice(4); d.append(c); }
            else { const im = document.createElement("img"); im.src = ic; im.alt = ""; d.append(im); }
          });
          const t = document.createElement("span");
          t.textContent = h.text;
          d.append(t);
          return d;
        }));
      }
      esc.current!.style.display = game.mini === "whack" || game.mini === "tablet" ? "" : "none";
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <>
      <div ref={el} className="torch-hint glue-help" />
      <div ref={esc} className="lego" style={{ display: "none" }}>
        <button className="lego-x" onClick={() => window.dispatchEvent(new Event("whack-exit"))} aria-label="Quitter"><img src="/ui/touche-echap.svg" alt="" /></button>
      </div>
    </>
  );
}

const SEG: Record<string, string> = { "0": "abcdef", "1": "bc", "2": "abdeg", "3": "abcdg", "4": "bcfg", "5": "acdfg", "6": "acdefg", "7": "abc", "8": "abcdefg", "9": "abcdfg" };
const SEGP: Record<string, string> = { a: "4,2 20,2 17,6 7,6", b: "21,3 21,19 17,17 17,7", c: "21,21 21,37 17,33 17,23", d: "4,38 20,38 17,34 7,34", e: "3,21 7,23 7,33 3,37", f: "3,3 7,7 7,17 3,19", g: "4,20 7,18 17,18 20,20 17,22 7,22" };
function Digits({ text }: { text: string }) {
  let x = 0;
  const parts = text.split("").map((ch, i) => {
    if (ch === ":") { const g = <g key={i} transform={`translate(${x},0)`}><rect x="2" y="11" width="4" height="4" /><rect x="2" y="25" width="4" height="4" /></g>; x += 9; return g; }
    const on = SEG[ch] ?? "";
    const g = <g key={i} transform={`translate(${x},0) skewX(-6)`}>{Object.entries(SEGP).map(([k, p]) => <polygon key={k} points={p} className={on.includes(k) ? "on" : "off"} />)}</g>;
    x += 26;
    return g;
  });
  return <svg viewBox={`0 0 ${x} 40`} height="36">{parts}</svg>;
}

function DrunkHud() {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id = 0;
    const tick = () => {
      const on = game.drunkLeft > 0 && !game.cine && !game.end && game.menu < 0.5;
      el.current!.style.opacity = on ? "1" : "0";
      el.current!.style.top = `${(game.headlamp ? 150 : 60) - 27}px`;
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, []);
  const [txt, setTxt] = useState("1:00");
  useEffect(() => {
    const iv = setInterval(() => setTxt(`${Math.floor(Math.ceil(game.drunkLeft) / 60)}:${String(Math.ceil(game.drunkLeft) % 60).padStart(2, "0")}`), 200);
    return () => clearInterval(iv);
  }, []);
  return <div ref={el} className="drunk-timer"><Digits text={txt} /></div>;
}

function GlueHelp() {
  const el = useRef<HTMLDivElement>(null);
  const act = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let id = 0;
    const tick = () => {
      el.current!.style.opacity = game.gluePh ? "1" : "0";
      if (game.gluePh) act.current!.textContent = game.gluePh === "build" ? "Glisser un morceau à sa place" : "Maintenir pour coller";
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div ref={el} className="torch-hint glue-help">
      <div><img src="/ui/souris-gauche.svg" alt="" /><span ref={act} /></div>
      <div><img src="/ui/souris-droit.svg" alt="" /><span>Maintenir et glisser pour tourner</span></div>
      <div><img src="/ui/touche-Q.svg" alt="" /><img src="/ui/touche-D.svg" alt="" /><span>Tourner le vase</span></div>
    </div>
  );
}

function Headlamp() {
  const el = useRef<HTMLDivElement>(null);
  const txt = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let id = 0, t0 = 0;
    const full = "Lampe frontale équipée...";
    const tick = () => {
      const now = performance.now();
      if (game.headlamp && !t0) t0 = now;
      el.current!.style.opacity = game.headlamp && !game.cine && game.menu < 0.5 ? "1" : "0";
      if (t0) {
        const u = (now - t0) / 1000;
        txt.current!.textContent = full.slice(0, Math.floor(u * 22));
        txt.current!.style.opacity = u > full.length / 22 + 2 ? "0" : "1";
      }
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div ref={el} className="headlamp">
      <i style={{ width: 96 }} />
      <span ref={txt} />
    </div>
  );
}

function CrouchHint() {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id = 0, t0 = 0, done = false;
    const sx = planX(598), sz = planZ(321);
    const tick = () => {
      const now = performance.now();
      if (!done && !t0 && game.locked && !game.mini && !game.cine && Math.hypot(game.feet.x - sx, game.feet.z - sz) < 1.8) t0 = now;
      if (t0 && !done && (game.crouch || now - t0 > 6000)) done = true;
      el.current!.style.opacity = t0 && !done && game.locked ? "1" : "0";
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div ref={el} className="hint" style={{ position: "fixed", left: 28, top: "calc(100% - 60px)", transform: "translate(0, -50%) rotate(-1.5deg) scale(0.45)", transformOrigin: "left center", transition: "opacity 0.3s" }}>
      <span className="key">
        <span className="cap">{keyLabel(binds.crouch)}</span>
      </span>
      <span className="lbl">S&apos;accroupir</span>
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
      if (msg.current!.textContent !== game.fightMsg) { msg.current!.textContent = game.fightMsg; if (game.fightMsg) msg.current!.animate([{ transform: "scale(2.4)", opacity: 0 }, { transform: "scale(0.9)", opacity: 1, offset: 0.7 }, { transform: "scale(1)", opacity: 1 }], { duration: 420, easing: "ease-out" }); }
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
  const fade = useRef<HTMLCanvasElement>(null);
  const lastFade = useRef(-1);
  useEffect(() => {
    let id = 0;
    let popped = false;
    const tick = () => {
      if (!popped && game.shardsPlaced && game.started && game.locked && !game.cine && game.menu < 0.5) {
        popped = true;
        const targets = [
          [".inv", 0],
          [".shards", 60],
          [".slot-keys", 120],
          [".slot-keys .k1", 180],
          [".slot-keys .k2", 240],
          [".slot-keys .k3", 300],
          [".sheet-icon", 360],
          [".sheet-icon .tab", 420],
        ] as const;
        targets.forEach(([selector, delay]) => {
          document.querySelector(selector)?.animate(
            [
              { transform: "scale(0.15)", opacity: 0 },
              { transform: "scale(1.32)", opacity: 1, offset: 0.58 },
              { transform: "scale(0.88)", opacity: 1, offset: 0.78 },
              { transform: "scale(1.08)", opacity: 1, offset: 0.91 },
              { transform: "scale(1)", opacity: 1 },
            ],
            { duration: 460, delay, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
          );
        });
      }
      if (el.current!.textContent !== `${game.shards}/15`) { if (el.current!.textContent) el.current!.animate([{ transform: "scale(1.6)" }, { transform: "scale(1)" }], { duration: 450, easing: "ease-out" }); el.current!.textContent = `${game.shards}/15`; }
      if (game.fade !== lastFade.current) {
        lastFade.current = game.fade;
        const cv = fade.current!, w = innerWidth, h = innerHeight;
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        const g = cv.getContext("2d")!, T = 64, cols = Math.ceil(w / T), rows = Math.ceil(h / T);
        g.clearRect(0, 0, w, h);
        g.fillStyle = "#000";
        if (game.fade >= 0.999) g.fillRect(0, 0, w, h);
        else if (game.fade > 0.001)
          for (let y = 0; y < rows; y++)
            for (let x = 0; x < cols; x++) {
              const d = (x + y) / (cols + rows - 2 || 1);
              const u = Math.min(1, Math.max(0, (game.fade - d * 0.55) / 0.45));
              if (u <= 0) continue;
              const k = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
              const sz = T * k * 1.03;
              g.fillRect(x * T + (T - sz) / 2, y * T + (T - sz) / 2, sz, sz);
            }
      }
      el.current!.style.opacity = game.started && game.shardsPlaced && !game.cine && game.menu < 0.5 ? "1" : "0";
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <>
      <canvas ref={fade} className="fade" />
      <div ref={el} className="shards" />
    </>
  );
}

export default function Game() {
  const [locked, setLocked] = useState(false);
  const [micePlaced, setMicePlaced] = useState(game.shardsPlaced);
  const [sketch, setSketch] = useState(true);
  const [contrast, setContrast] = useState(0.5);
  const [settings, setSettings] = useState(false);

  useEffect(() => {
    const open = () => openSettings();
    window.addEventListener("menu-settings", open);
    return () => window.removeEventListener("menu-settings", open);
  }, []);

  useEffect(() => {
    const placed = () => setMicePlaced(true);
    window.addEventListener("mice-placed", placed);
    if (game.shardsPlaced) setMicePlaced(true);
    return () => window.removeEventListener("mice-placed", placed);
  }, []);

  const closeSettings = () => {
    game.settings = false;
    setSettings(false);
  };

  useEffect(() => {
    const v = localStorage.getItem("sketch") !== "0";
    game.sketch = v;
    setSketch(v);
    game.musophobia = localStorage.getItem("musophobia") === "1";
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
    <div className={`${locked ? "game" : "game in-menu"}${micePlaced ? " mice-placed" : ""}`}>
      <Canvas
        shadows="soft"
        dpr={1}
        frameloop="never"
        camera={{ fov: 70, near: 0.03, far: 60, position: [0, CHILD.eye, 0] }}
      >
        <FpsCap />
        <Player spawn={[4.5, 0.06, 0]} yaw={Math.PI / 2} />
        <Menu />
        <House />
        <Space />
        <Fight />
        <Glue />
        <Watch />
        <Lose />
        <Sheet3D />
        <Extras />
        <Ambiance />
        <Outside />
        <Suspense fallback={null}>
          <Furniture />
        </Suspense>
        <Hands />
        <EffectComposer multisampling={0}>
          <N8AO ref={(p) => { if (p) { (p as unknown as { autoDetectTransparency: boolean }).autoDetectTransparency = false; p.configuration.transparencyAware = false; } }} halfRes aoRadius={0.6} distanceFalloff={1} intensity={2.6} color="#3a2416" />
          <Cartoon />
        </EffectComposer>
      </Canvas>
      <Loading />
      <Hint />
      <Shards />
      <FightHud />
      <LegoGame />
      <TorchHint />
      <GlueHelp />
      <ExtraHelp />
      <DrunkHud />
      <CrouchHint />
      <Headlamp />
      <Sheet />
      <Blink />
      <Resume />
      <End />
      <Subtitle />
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
