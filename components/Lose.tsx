"use client";
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { game } from "@/lib/game";
import { sfx } from "@/lib/sfx";
import { voice } from "@/lib/voice";

const RUN = 2.6, EYE = 0.9, S = THREE.MathUtils.smoothstep;
const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const yawTo = (dx: number, dz: number) => Math.atan2(-dx, -dz);

export default function Lose() {
  const { camera } = useThree();
  const r = useRef({ t: -1, yaw: 0, pitch: 0, len: 0, segs: [] as number[], said: 0, shut: -1, wake: -1, runD: false, closeD: false, doorD: false, voD: false, crash: false, car: false, vo2: false, panic: -1, fin: null as HTMLDivElement | null, e: new THREE.Euler(0, 0, 0, "YXZ"), p: new THREE.Vector3(), o: new THREE.Vector3() });

  useEffect(() => {
    if (sessionStorage.getItem("wake")) {
      sessionStorage.removeItem("wake");
      game.blink = 1;
      r.current.wake = 0;
    }
    const fin = document.createElement("div");
    fin.textContent = "FIN";
    Object.assign(fin.style, { position: "fixed", inset: "0", display: "flex", alignItems: "center", justifyContent: "center", zIndex: "60", color: "#fff", font: "400 120px/1 var(--font-gribouille), 'Comic Sans MS', sans-serif", letterSpacing: "6px", opacity: "0", pointerEvents: "none", transition: "none" });
    document.body.appendChild(fin);
    r.current.fin = fin;
    return () => { fin.remove(); };
  }, []);

  useFrame((_, delta) => {
    const s = r.current, dt = Math.min(delta, 0.05);
    if (s.wake >= 0) {
      s.wake += dt;
      game.blink = 1 - S(s.wake, 0.6, 1.8);
      if (s.wake > 1.8) { s.wake = -1; game.blink = 0; }
    }
    const L = game.lose;
    if (!L) return;
    if (s.t < 0) {
      s.t = 0;
      s.o.copy(camera.position);
      s.e.setFromQuaternion(camera.quaternion, "YXZ");
      s.yaw = s.e.y;
      s.pitch = s.e.x;
      s.segs = [];
      s.len = 0;
      for (let i = 1; i < L.path.length; i++) { s.len += L.path[i].distanceTo(L.path[i - 1]); s.segs.push(s.len); }
      game.mini = "";
      game.holding = game.press = game.ball = false;
    }
    s.t += dt;
    const t = s.t, LOOK0 = 0.75, T0 = 3.4, runT = s.len / RUN, T1 = T0 + runT;
    const TURN = T1 + 0.7, CLOSE = TURN + 0.55, BACK = CLOSE + 0.75, FACE = BACK + 0.7, LEAN = FACE + 0.4 + L.path[L.path.length - 1].distanceTo(L.lean) * 0.6;
    if (t > 0.6 && !s.car) { s.car = true; sfx("ambiance/voiture", 1.6); }
    let yawT = s.yaw, pitchT = 0, bob = 0, slide = 0;
    const P = s.p, end = L.path[L.path.length - 1];
    if (t < T0) {
      P.copy(L.path[0]);
      if (t > LOOK0) {
        yawT = yawTo(L.front.x - P.x, L.front.z - P.z);
        pitchT = Math.atan2(L.front.y - EYE, Math.hypot(L.front.x - P.x, L.front.z - P.z));
      }
    } else if (t < T1) {
      if (!s.runD) { s.runD = true; L.open(2, true); }
      const d = (t - T0) * RUN;
      let i = s.segs.findIndex((x) => x >= d);
      if (i < 0) i = s.segs.length - 1;
      const a = L.path[i], b = L.path[i + 1], d0 = i ? s.segs[i - 1] : 0;
      P.lerpVectors(a, b, Math.min(1, (d - d0) / Math.max(1e-4, s.segs[i] - d0)));
      yawT = yawTo(b.x - a.x, b.z - a.z);
      bob = Math.sin(t * 15);
    } else if (t < BACK) {
      P.copy(end);
      yawT = yawTo(L.door.x - P.x, L.door.z - P.z);
      if (t > CLOSE && !s.closeD) { s.closeD = true; L.open(2, false); }
    } else if (t < FACE) {
      P.copy(end);
      yawT = yawTo(L.look.x - L.lean.x, L.look.z - L.lean.z);
    } else {
      const u = S(t, FACE, LEAN);
      P.lerpVectors(end, L.lean, u);
      yawT = yawTo(L.look.x - L.lean.x, L.look.z - L.lean.z);
      pitchT = -0.1;
      slide = S(t, LEAN - 0.2, LEAN + 0.6) * 0.18;
      if (t > LEAN + 0.6 && !s.doorD) { s.doorD = true; s.said = t; L.open(0, true); sfx("porte/entree_ouvre", 0.7); }
      if (s.doorD && !s.voD && t > s.said + 0.9) { s.voD = true; voice.play("VO-130a", "high"); s.said = t; }
      if (s.voD && !s.crash && t > s.said + 0.8 && !voice.current) { s.crash = true; s.said = t; sfx("objet/vase_casse", 1.6, 1, 5000); }
      if (s.crash && !s.vo2 && t > s.said + 1.0) { s.vo2 = true; s.said = t; voice.seq(["VO-132a", "VO-132b"], "high"); }
      if (s.vo2 && s.panic < 0 && t > s.said + 1 && !voice.current) s.panic = t;
      if (s.panic >= 0) {
        const pu = t - s.panic;
        yawT += Math.sin(pu * 7) * 0.45 * (1 - S(pu, 1.2, 1.6));
        pitchT += Math.sin(pu * 11) * 0.06;
        if (pu > 1.6 && s.shut < 0) s.shut = t;
      }
    }
    const k = 1 - Math.exp(-dt * (s.panic >= 0 ? 12 : t < T1 && t > T0 ? 10 : 5));
    s.yaw += wrapA(yawT - s.yaw) * k;
    s.pitch += (pitchT - s.pitch) * k;
    game.feet.copy(P);
    s.e.set(s.pitch, s.yaw, bob * 0.01, "YXZ");
    camera.quaternion.setFromEuler(s.e);
    camera.position.set(P.x, EYE - slide + Math.abs(bob) * 0.035, P.z);
    if (t < 0.6) {
      game.blink = S(t, 0, 0.22) * (1 - S(t, 0.32, 0.6));
      if (t < 0.22) camera.position.copy(s.o);
      else if (t < 0.3) { s.yaw = yawT; s.pitch = pitchT; }
    }
    if (s.shut >= 0) {
      const u = t - s.shut;
      game.blink = S(u, 0, 0.35);
      const o = S(u, 0.7, 1.5) * (1 - S(u, 3.0, 3.8));
      s.fin!.style.opacity = String(o);
      if (u > 4.2) { sessionStorage.setItem("wake", "1"); location.reload(); s.shut = Infinity; }
    }
  });

  return null;
}
