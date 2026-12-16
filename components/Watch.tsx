"use client";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { game } from "@/lib/game";
import { sfx, uiSfx } from "@/lib/sfx";

const CW = 512, CH = 432;
const SHOW = { p: new THREE.Vector3(-0.012, -0.004, -0.13), e: new THREE.Euler(0.12, 0.18, -0.32) };
const HIDE = { p: new THREE.Vector3(-0.05, -0.2, -0.12), e: new THREE.Euler(-0.5, 0.25, -0.55) };
const RESUME = { x0: 0.5, x1: 0.97, y0: 0.04, y1: 0.27 };
const GEAR = { x0: 0.03, x1: 0.25, y0: 0.73, y1: 0.97 };
const RESPAWN = { x0: 0.03, x1: 0.48, y0: 0.04, y1: 0.27 };
const SEGS: Record<string, string> = { "0": "abcdef", "1": "bc", "2": "abdeg", "3": "abcdg", "4": "bcfg", "5": "acdfg", "6": "acdefg", "7": "abc", "8": "abcdefg", "9": "abcdfg" };
function seg(g: CanvasRenderingContext2D, txt: string, cx: number, cy: number, h: number, on: string, off: string) {
  const w = h * 0.52, t = h * 0.12, gap = h * 0.16, colon = h * 0.22;
  const width = [...txt].reduce((a, ch) => a + (ch === ":" || ch === " " ? colon : w) + gap, -gap);
  let x = cx - width / 2;
  const bar = (x0: number, y0: number, horiz: boolean, len: number) => {
    g.beginPath();
    if (horiz) { g.moveTo(x0, y0); g.lineTo(x0 + t / 2, y0 - t / 2); g.lineTo(x0 + len - t / 2, y0 - t / 2); g.lineTo(x0 + len, y0); g.lineTo(x0 + len - t / 2, y0 + t / 2); g.lineTo(x0 + t / 2, y0 + t / 2); }
    else { g.moveTo(x0, y0); g.lineTo(x0 - t / 2, y0 + t / 2); g.lineTo(x0 - t / 2, y0 + len - t / 2); g.lineTo(x0, y0 + len); g.lineTo(x0 + t / 2, y0 + len - t / 2); g.lineTo(x0 + t / 2, y0 + t / 2); }
    g.closePath();
    g.fill();
  };
  const top = cy - h / 2, mid = cy, bot = cy + h / 2, hl = h / 2 - t * 0.3;
  for (const ch of txt) {
    if (ch === ":" || ch === " ") {
      g.fillStyle = ch === ":" ? on : off;
      g.fillRect(x + colon / 2 - t / 2, cy - h * 0.22, t, t);
      g.fillRect(x + colon / 2 - t / 2, cy + h * 0.16, t, t);
      x += colon + gap;
      continue;
    }
    const lit = SEGS[ch] ?? "";
    const d: [string, number, number, boolean, number][] = [["a", x + t * 0.3, top, true, w - t * 0.6], ["g", x + t * 0.3, mid, true, w - t * 0.6], ["d", x + t * 0.3, bot, true, w - t * 0.6], ["f", x, top + t * 0.3, false, hl], ["b", x + w, top + t * 0.3, false, hl], ["e", x, mid, false, hl], ["c", x + w, mid, false, hl]];
    for (const [k, x0, y0, hz, len] of d) { g.fillStyle = lit.includes(k) ? on : off; bar(x0, y0, hz, len); }
    x += w + gap;
  }
}
const inR = (u: THREE.Vector2, b: typeof RESUME) => u.x > b.x0 && u.x < b.x1 && u.y > b.y0 && u.y < b.y1;

export default function Watch() {
  const { camera, scene, gl } = useThree();
  const st = useRef({ r: 0, open: 0, hover: "", last: "", was: false, colon: true, ndc: new THREE.Vector2(), ray: new THREE.Raycaster(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3() });

  const w = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = CW;
    canvas.height = CH;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const root = new THREE.Group();
    const all: THREE.Mesh[] = [];
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = root) => {
      const me = new THREE.Mesh(g, m);
      me.position.set(x, y, z);
      me.frustumCulled = false;
      me.renderOrder = 20;
      parent.add(me);
      all.push(me);
      return me;
    };
    const sleeve = new THREE.MeshStandardMaterial({ color: 0xf2b63c, roughness: 0.85 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xf6c9a6, roughness: 0.7 });
    const caseM = new THREE.MeshStandardMaterial({ color: 0x3a7bd5, roughness: 0.35, metalness: 0.05 });
    const strapM = new THREE.MeshStandardMaterial({ color: 0xff5a4e, roughness: 0.6, side: THREE.DoubleSide });
    const btnM = new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.4 });
    const arm = new THREE.Group();
    root.add(arm);
    arm.rotation.z = -Math.PI / 2;
    add(new THREE.CylinderGeometry(0.03, 0.036, 0.22, 24), sleeve, 0, -0.15, 0.005, arm);
    add(new THREE.CylinderGeometry(0.024, 0.027, 0.1, 24), skin, 0, -0.01, 0.005, arm);
    add(new RoundedBoxGeometry(0.06, 0.05, 0.034, 4, 0.016), skin, 0, 0.065, 0.004, arm);
    add(new THREE.CylinderGeometry(0.0285, 0.0285, 0.026, 32, 1, true), strapM, 0, -0.005, 0.005, arm);
    add(new RoundedBoxGeometry(0.074, 0.064, 0.016, 4, 0.008), caseM, 0, 0, 0.031);
    add(new RoundedBoxGeometry(0.012, 0.008, 0.008, 2, 0.003), btnM, 0.04, 0.012, 0.031);
    add(new RoundedBoxGeometry(0.012, 0.008, 0.008, 2, 0.003), btnM, 0.04, -0.012, 0.031);
    const screen = add(new THREE.PlaneGeometry(0.062, 0.0523), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), 0, 0, 0.0395);
    root.traverse((o) => { o.layers.set(0); });
    return { root, screen, canvas, tex };
  }, []);

  useEffect(() => {
    scene.add(w.root);
    return () => { scene.remove(w.root); };
  }, [scene, w]);

  const draw = (open: number, hover: string) => {
    const g = w.canvas.getContext("2d")!;
    g.fillStyle = "#0b1e2d";
    g.fillRect(0, 0, CW, CH);
    const grd = g.createRadialGradient(CW / 2, CH / 2, 40, CW / 2, CH / 2, CW * 0.7);
    grd.addColorStop(0, "rgba(80,200,255,0.18)");
    grd.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, CW, CH);
    const m = Math.min(15, Math.floor((900 - game.timeLeft) / 60));
    const blink = Math.floor(performance.now() / 500) % 2 === 0;
    seg(g, `17${blink ? ":" : " "}${String(m).padStart(2, "0")}`, CW / 2, CH * 0.47, 150, "#7cffb2", "rgba(124,255,178,0.07)");
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `700 34px "Courier New", monospace`;
    g.fillStyle = "rgba(124,255,178,0.6)";
    g.fillText("PAUSE", CW / 2, CH * 0.18);
    const rx = RESUME.x0 * CW, ry = (1 - RESUME.y1) * CH, rw = (RESUME.x1 - RESUME.x0) * CW, rh = (RESUME.y1 - RESUME.y0) * CH;
    g.fillStyle = hover === "resume" ? "#ffd23f" : "#7cffb2";
    g.font = `700 44px "Courier New", monospace`;
    g.fillText("REPRENDRE", rx + rw / 2, ry + rh / 2 + 3);
    g.fillStyle = hover === "respawn" ? "#ffd23f" : "rgba(124,255,178,0.75)";
    g.font = `700 38px "Courier New", monospace`;
    g.fillText("RESPAWN", ((RESPAWN.x0 + RESPAWN.x1) / 2) * CW, (1 - (RESPAWN.y0 + RESPAWN.y1) / 2) * CH + 3);
    const gx = ((GEAR.x0 + GEAR.x1) / 2) * CW, gy = (1 - (GEAR.y0 + GEAR.y1) / 2) * CH;
    g.save();
    g.translate(gx, gy);
    g.scale(0.65, 0.65);
    g.rotate(hover === "gear" ? performance.now() / 600 : 0);
    g.fillStyle = hover === "gear" ? "#ffd23f" : "#7cffb2";
    for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.fillRect(-9, -44, 18, 16); }
    g.beginPath();
    g.arc(0, 0, 32, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#0b1e2d";
    g.beginPath();
    g.arc(0, 0, 13, 0, Math.PI * 2);
    g.fill();
    g.restore();
    const half = (CW / 2) * (1 - open);
    g.fillStyle = "#000";
    g.fillRect(0, 0, half, CH);
    g.fillRect(CW - half, 0, half, CH);
    w.tex.needsUpdate = true;
  };

  const paused = () => game.started && !game.locked && !game.mini && !game.end && !game.resume && !game.cine;

  const pick = (e: PointerEvent) => {
    const r = st.current, b = gl.domElement.getBoundingClientRect();
    r.ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    r.ray.setFromCamera(r.ndc, camera);
    const uv = r.ray.intersectObject(w.screen, false)[0]?.uv;
    if (!uv || r.open < 0.9) return "";
    return inR(uv, RESUME) ? "resume" : inR(uv, GEAR) ? "gear" : inR(uv, RESPAWN) ? "respawn" : "";
  };

  useEffect(() => {
    const el = gl.domElement;
    const move = (e: PointerEvent) => {
      if (!paused() || game.settings) { st.current.hover = ""; return; }
      st.current.hover = pick(e);
      el.style.cursor = st.current.hover ? "pointer" : "";
    };
    const down = (e: PointerEvent) => {
      if (!paused() || game.settings) return;
      const h = pick(e);
      if (h) uiSfx("objet/bip_montre", 0.6);
      if (h === "resume") { el.style.cursor = ""; game.lock(); }
      if (h === "respawn") { el.style.cursor = ""; game.feet.copy(game.spawn); game.lock(); }
      if (h === "gear") { game.settings = true; window.dispatchEvent(new Event("menu-settings")); }
    };
    window.addEventListener("pointermove", move);
    el.addEventListener("pointerdown", down);
    return () => { window.removeEventListener("pointermove", move); el.removeEventListener("pointerdown", down); };
  }, [camera, gl]);

  useFrame((_, dt) => {
    const r = st.current, on = paused();
    if (on && !r.was) sfx("combat/whoosh", 0.4, 0.9);
    r.was = on;
    r.r = THREE.MathUtils.clamp(r.r + (on ? dt / 0.45 : -dt / 0.55), 0, 1);
    r.open = on && r.r > 0.85 ? Math.min(1, r.open + dt / 0.35) : Math.max(0, r.open - dt / 0.18);
    const k = r.r * r.r * (3 - 2 * r.r);
    r.p.lerpVectors(HIDE.p, SHOW.p, k);
    r.e.set(THREE.MathUtils.lerp(HIDE.e.x, SHOW.e.x, k), THREE.MathUtils.lerp(HIDE.e.y, SHOW.e.y, k), THREE.MathUtils.lerp(HIDE.e.z, SHOW.e.z, k));
    w.root.visible = r.r > 0.002 || !r.last;
    w.root.position.copy(r.p).applyMatrix4(camera.matrixWorld);
    w.root.quaternion.copy(camera.quaternion).multiply(r.q.setFromEuler(r.e));
    const ease = r.open * r.open * (3 - 2 * r.open);
    const key = r.r > 0.5 ? `${Math.floor((900 - game.timeLeft) / 60)}|${Math.floor(performance.now() / 500) % 2}|${r.hover}|${ease.toFixed(2)}|${r.hover === "gear" ? Math.floor(performance.now() / 50) : 0}` : "off";
    if (key !== r.last) {
      const colon = Math.floor(performance.now() / 500) % 2 === 0;
      if (on && r.r > 0.5 && colon && r.colon === false) uiSfx("objet/bip_montre", 0.35);
      r.colon = colon;
      r.last = key;
      draw(ease, r.hover);
    }
  });

  return null;
}
