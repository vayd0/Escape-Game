"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { game } from "@/lib/game";
import { loop, saveVols, sfx, vols } from "@/lib/sfx";
import { binds, keyLabel, saveBinds } from "@/lib/keys";

const ROOMS: [string, number[][]][] = [
  ["Salon", [[392, 78, 991, 506], [392, 506, 779, 604]]],
  ["Ma chambre", [[991, 78, 1281, 306]]],
  ["Chambre parents", [[991, 306, 1281, 511]]],
  ["Salle de bain", [[88, 251, 392, 511]]],
  ["Couloir", [[78, 78, 392, 251]]],
];
const K = 0.0172;
const roomOf = (p: THREE.Vector3) => {
  if (p.y < -0.3) return "Cave";
  const x = p.x / K + 690, z = p.z / K + 300;
  return ROOMS.find(([, rs]) => rs.some(([a, b, c, d]) => x >= a && x <= c && z >= b && z <= d))?.[0] ?? "Dehors";
};

type Task = { k: string; t: string; seen: () => boolean; done: () => boolean };
const has = (id: string) => game.keys.includes(id);
const TASKS: Task[] = [
  { k: "shards", t: "Retrouver les 15 morceaux du vase", seen: () => true, done: () => game.shards >= 15 },
  { k: "kids", t: "Trouver la clé de ma chambre", seen: () => game.seen.has("door:kids"), done: () => game.done.has("door:kids") || has("kids") },
  { k: "parents", t: "Trouver la clé de la chambre des parents", seen: () => game.seen.has("door:parents"), done: () => game.done.has("door:parents") || has("parents") },
  { k: "bath", t: "Trouver la clé de la salle de bain", seen: () => game.seen.has("door:bath"), done: () => game.done.has("door:bath") || has("bath") },
  { k: "dog", t: "Donner un os au chien", seen: () => game.seen.has("dog"), done: () => game.done.has("dog") },
  { k: "mice", t: "Donner du fromage aux souris", seen: () => game.seen.has("mice"), done: () => game.done.has("mice") },
  { k: "fish", t: "Pêcher le morceau dans le bain", seen: () => game.seen.has("fish"), done: () => game.done.has("fish") },
  { k: "ash", t: "Aspirer les cendres", seen: () => game.seen.has("ash"), done: () => game.vaseShards.some((o) => o.userData.ash && o.userData.found) },
  { k: "space", t: "Aller chercher le morceau sur le mobile", seen: () => game.seen.has("space"), done: () => game.spaceDone },
  { k: "fight", t: "Battre Cyber-Nath pour la colle", seen: () => game.seen.has("fight"), done: () => game.won },
  { k: "glue", t: "Recoller le vase", seen: () => game.shards >= 15 || has("glue"), done: () => game.end === "win" },
];

const view = { tasks: [] as { k: string; t: string; d: boolean }[], rooms: [] as [string, number, number][], sig: "", flip: false, wait: "", menu: false, hx: 0.5, hy: 0.2, readyAt: 0, auto: false };
export const openSettings = () => {
  view.menu = true;
  view.flip = true;
  view.wait = "";
  game.sheet = true;
  game.mini = "sheet";
  game.settings = true;
  sfx("objet/ramasser", 0.35, 0.8);
};
const closeMenu = () => {
  view.menu = false;
  view.flip = false;
  view.wait = "";
  game.sheet = false;
  if (game.mini === "sheet") game.mini = "";
  game.settings = false;
};
const written = new Map<string, number>(), struck = new Map<string, number>();
const pending = () => view.tasks.some((q) => (written.get(q.k) ?? 0) < q.t.length || (q.d && (struck.get(q.k) ?? 0) < 1));
const setFlip = (f: boolean) => {
  if (view.flip === f) return;
  view.flip = f;
  view.wait = "";
  sfx("objet/ramasser", 0.35, 0.8);
  if (f) { game.mini = "sheet"; document.exitPointerLock(); }
  else if (game.mini === "sheet") { game.mini = ""; game.lock(); }
};

export default function Sheet() {
  const wr = useRef<HTMLSpanElement>(null);
  const hint = useRef<HTMLDivElement>(null);
  const hcap = useRef<HTMLSpanElement>(null);
  const tcap = useRef<HTMLSpanElement>(null);
  const hlbl = useRef<HTMLSpanElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const slots = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (view.wait) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.code !== "Escape") { (binds as Record<string, string>)[view.wait] = e.code; saveBinds(); }
        view.wait = "";
        view.sig += "k";
        return;
      }
      if (view.menu) { if (e.code === "Escape" || e.code === binds.flip || e.code === binds.sheet) { e.preventDefault(); closeMenu(); } return; }
      if (e.code === "Escape" && view.flip) { view.flip = false; game.mini = ""; game.sheet = false; return; }
      if (e.code === binds.flip && game.sheet && !e.repeat) { setFlip(!view.flip); return; }
      if (e.code !== binds.sheet) return;
      e.preventDefault();
      if (e.repeat) return;
      if (view.flip) { setFlip(false); game.sheet = false; return; }
      if (!game.locked || game.mini || game.cine) return;
      if (!game.sheet && !game.shardsPlaced) return;
      game.sheet = !game.sheet;
      if (game.sheet) game.hand = -1;
      sfx("objet/ramasser", 0.4, 1.3);
    };
    window.addEventListener("keydown", key, true);
    const p = new THREE.Vector3();
    let id = 0, last = "";
    const tick = () => {
      if (view.menu) { hint.current!.style.opacity = "1"; hint.current!.style.left = `${view.hx * 100}%`; hint.current!.style.top = `${view.hy * 100}%`; hlbl.current!.textContent = "Fermer"; id = requestAnimationFrame(tick); return; }
      hlbl.current!.textContent = "Retourner";
      if (game.ready && !view.readyAt) view.readyAt = performance.now();
      if (view.readyAt && !view.auto && performance.now() - view.readyAt > 2000 && game.shardsPlaced && game.locked && !game.mini && !game.cine && !game.end) { view.auto = true; game.sheet = true; game.hand = -1; sfx("objet/ramasser", 0.4, 1.3); }
      if (game.cine || game.end) { if (view.flip) { view.flip = false; if (game.mini === "sheet") game.mini = ""; } game.sheet = false; }
      if (!view.flip && (!game.locked || game.mini)) game.sheet = false;
      wr.current!.style.opacity = !game.sheet && pending() ? "1" : "0";
      hint.current!.style.opacity = game.sheet ? "1" : "0";
      ring.current!.classList.toggle("on", game.sheet);
      slots.current!.querySelectorAll(".ring").forEach((r, i) => r.classList.toggle("on", game.locked && !game.sheet && game.hand === i));
      hint.current!.style.left = `${view.hx * 100}%`;
      hint.current!.style.top = `${view.hy * 100}%`;
      hcap.current!.textContent = keyLabel(binds.flip);
      tcap.current!.textContent = keyLabel(binds.sheet);
      if (game.ready && game.shardsPlaced) {
        const per = new Map<string, [number, number]>();
        for (const o of game.vaseShards) {
          if (!o.userData.room) { o.getWorldPosition(p); o.userData.room = roomOf(p); }
          if (!o.userData.found && (o.position.y < -5 || (o.userData.mobile && o.userData.pk && !o.visible))) o.userData.found = true;
          const r = per.get(o.userData.room) ?? [0, 0];
          r[1]++;
          if (o.userData.found) r[0]++;
          per.set(o.userData.room, r);
        }
        const tasks = TASKS.filter((q) => q.seen()).map((q) => ({ k: q.k, t: q.k === "shards" ? `${q.t} (${game.shards}/15)` : q.t, d: q.done() }));
        const rooms = [...per].map(([n, [a, b]]) => [n, a, b] as [string, number, number]);
        const sig = JSON.stringify([tasks, rooms]);
        if (sig !== last) { last = sig; view.tasks = tasks; view.rooms = rooms; view.sig = sig; }
      }
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => { cancelAnimationFrame(id); window.removeEventListener("keydown", key, true); };
  }, []);

  return (
    <>
      <div ref={ring} className="sheet-icon">
        <img src="/ui/feuille.svg" alt="" />
        <span ref={tcap} className="kcap tab">Tab</span>
        <svg className="ring" viewBox="0 0 140 120" aria-hidden><path d="M70 8 C112 6 134 34 132 62 C130 96 100 114 66 112 C28 110 6 88 8 58 C10 28 36 10 74 12 C96 13 112 20 120 30" /></svg>
        <span ref={wr} className="writing">Écrit<i>.</i><i>.</i><i>.</i></span>
      </div>
      <div ref={hint} className="hint" style={{ position: "fixed", left: "50%", top: "20%", transform: "translate(-50%, -100%) rotate(-1.5deg) scale(0.45)", transformOrigin: "center bottom", transition: "opacity 0.3s", opacity: 0, zIndex: 31 }}>
        <span className="key"><span ref={hcap} className="cap">F</span></span>
        <span ref={hlbl} className="lbl">Retourner</span>
      </div>
      <div ref={slots} className="slot-keys">
        {[50, 150, 250].map((x) => (
          <svg key={x} className="ring" style={{ left: x - 72, top: -18 }} viewBox="0 0 140 120" aria-hidden><path d="M70 8 C112 6 134 34 132 62 C130 96 100 114 66 112 C28 110 6 88 8 58 C10 28 36 10 74 12 C96 13 112 20 120 30" /></svg>
        ))}
        <span className="kcap k1">1</span>
        <span className="kcap k2">2</span>
        <span className="kcap k3">3</span>
      </div>
    </>
  );
}

const pencil = (g: CanvasRenderingContext2D, col: string, w: number, pts: [number, number][], close = false) => {
  g.strokeStyle = col;
  g.lineCap = g.lineJoin = "round";
  for (let pass = 0; pass < 3; pass++) {
    g.globalAlpha = 0.55;
    g.lineWidth = w * (1 - pass * 0.25);
    g.beginPath();
    pts.forEach(([x, y], i) => { const jx = x + (Math.random() - 0.5) * 3, jy = y + (Math.random() - 0.5) * 3; if (i) g.lineTo(jx, jy); else g.moveTo(jx, jy); });
    if (close) g.closePath();
    g.stroke();
  }
  g.globalAlpha = 1;
};
const hatch = (g: CanvasRenderingContext2D, col: string, x0: number, y0: number, x1: number, y1: number, clip: () => void) => {
  g.save();
  g.beginPath();
  clip();
  g.clip();
  g.strokeStyle = col;
  g.globalAlpha = 0.35;
  g.lineWidth = 3;
  for (let d = x0 - (y1 - y0); d < x1; d += 7) { g.beginPath(); g.moveTo(d, y1); g.lineTo(d + (y1 - y0), y0); g.stroke(); }
  g.restore();
};
const arc = (cx: number, cy: number, rx: number, ry: number, a0 = 0, a1 = Math.PI * 2, n = 28) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as [number, number]; });
function doodles(g: CanvasRenderingContext2D, W: number, H: number) {
  const sx = W - 130, sy = 110;
  hatch(g, "#f5b800", sx - 50, sy - 50, sx + 50, sy + 50, () => g.arc(sx, sy, 38, 0, Math.PI * 2));
  pencil(g, "#e89b00", 4, arc(sx, sy, 38, 38));
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; pencil(g, "#e89b00", 4, [[sx + Math.cos(a) * 50, sy + Math.sin(a) * 50], [sx + Math.cos(a) * 70, sy + Math.sin(a) * 70]]); }
  pencil(g, "#7a4a1e", 3, [[sx - 13, sy - 6], [sx - 11, sy - 4]]);
  pencil(g, "#7a4a1e", 3, [[sx + 11, sy - 6], [sx + 13, sy - 4]]);
  pencil(g, "#7a4a1e", 3, arc(sx, sy + 4, 16, 12, 0.3, Math.PI - 0.3, 10));
  const dx = 150, dy = H - 230;
  g.save();
  g.translate(dx, dy);
  g.rotate(-0.12);
  g.scale(0.8, 0.8);
  g.translate(-dx, -dy);
  const body: [number, number][] = [[dx - 95, dy + 30], [dx - 60, dy + 5], [dx - 20, dy - 10], [dx + 20, dy - 12], [dx + 40, dy - 40], [dx + 45, dy - 85], [dx + 70, dy - 100], [dx + 95, dy - 92], [dx + 98, dy - 75], [dx + 70, dy - 70], [dx + 66, dy - 30], [dx + 60, dy + 15], [dx + 40, dy + 35], [dx + 42, dy + 70], [dx + 25, dy + 70], [dx + 20, dy + 40], [dx - 15, dy + 40], [dx - 15, dy + 72], [dx - 32, dy + 72], [dx - 32, dy + 38], [dx - 60, dy + 32]];
  hatch(g, "#4caf50", dx - 100, dy - 105, dx + 100, dy + 75, () => body.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))));
  pencil(g, "#2e7d32", 4, body, true);
  [[-5, -14], [12, -24], [28, -40], [36, -62]].forEach(([ox, oy]) => pencil(g, "#e2553f", 4, [[dx + ox - 8, dy + oy], [dx + ox, dy + oy - 16], [dx + ox + 8, dy + oy - 2]]));
  pencil(g, "#1d1d1d", 5, [[dx + 78, dy - 88], [dx + 79, dy - 87]]);
  pencil(g, "#1d1d1d", 3, [[dx + 82, dy - 76], [dx + 96, dy - 78]]);
  g.restore();
  const tx = W - 75, ty = H - 75;
  const star: [number, number][] = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + 0.3 + (i * Math.PI) / 5, r = i % 2 ? 14 : 34; return [tx + Math.cos(a) * r, ty + Math.sin(a) * r] as [number, number]; });
  hatch(g, "#3f8fd6", tx - 45, ty - 45, tx + 45, ty + 45, () => star.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))));
  pencil(g, "#2457a8", 4, star, true);
}

const SHARDS: [number, number][][] = [
  [[2, 24], [8, 4], [22, 0], [34, 10], [30, 28], [16, 24]],
  [[0, 10], [14, 0], [36, 4], [30, 18], [34, 30], [10, 28]],
  [[4, 30], [0, 12], [12, 2], [20, 10], [32, 0], [36, 22]],
  [[6, 2], [30, 0], [36, 14], [24, 20], [28, 32], [2, 26]],
  [[0, 20], [10, 2], [26, 6], [36, 0], [34, 26], [14, 32]],
  [[2, 6], [18, 0], [22, 12], [36, 8], [30, 30], [6, 28]],
];

const CW = 768, CH = 1024, PW = 0.24, PH = 0.32, SQ = 32;
const SHOW = new THREE.Vector3(0, 0.025, -0.3), HIDE = new THREE.Vector3(0, -0.45, -0.25);
const SLIDERS: [keyof typeof vols, string, string][] = [["music", "Musique", "#e8a21c"], ["sfx", "Effets", "#4caf50"], ["voice", "Voix", "#3f8fd6"]];
const KEYS: [string, string][] = [["interact", "Interagir"], ["crouch", "S'accroupir"], ["tip", "Pointe des pieds"], ["jump", "Sauter"], ["run", "Courir"], ["sheet", "Feuille"], ["flip", "Retourner"]];
const SY = (i: number) => 200 + i * 82, KY = (i: number) => 612 + i * 48, TY = 440, MUSO_Y = 490, TOUCHES_Y = 550, TX0 = 330, TX1 = 560;

const paper = (g: CanvasRenderingContext2D) => {
  g.fillStyle = "#fbfbf7";
  g.fillRect(0, 0, CW, CH);
  g.strokeStyle = "rgba(90,140,210,0.35)";
  g.lineWidth = 1.5;
  g.beginPath();
  for (let x = SQ; x < CW; x += SQ) { g.moveTo(x, 0); g.lineTo(x, CH); }
  for (let y = SQ; y < CH; y += SQ) { g.moveTo(0, y); g.lineTo(CW, y); }
  g.stroke();
  g.strokeStyle = "rgba(220,70,80,0.6)";
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(SQ * 3, 0);
  g.lineTo(SQ * 3, CH);
  g.stroke();
};

const makeGeo = () => {
  const geo = new THREE.PlaneGeometry(PW, PH, 16, 4), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); pos.setZ(i, -((x / (PW / 2)) ** 2) * 0.01); }
  geo.computeVertexNormals();
  return geo;
};

export function Sheet3D() {
  const { camera, scene, gl } = useThree();
  const w = useMemo(() => {
    const mk = () => {
      const canvas = document.createElement("canvas");
      canvas.width = CW;
      canvas.height = CH;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      const mesh = new THREE.Mesh(makeGeo(), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.FrontSide }));
      mesh.frustumCulled = false;
      mesh.renderOrder = 15;
      return { canvas, tex, mesh };
    };
    const front = mk(), back = mk();
    back.mesh.rotation.y = Math.PI;
    const holder = new THREE.Group(), flipper = new THREE.Group();
    holder.add(flipper);
    flipper.add(front.mesh, back.mesh);
    holder.visible = false;
    return { front, back, holder, flipper, pen: false, show: false, k: 0, f: 0, drawn: "-", bdrawn: "-", held: false, drag: "", q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), ray: new THREE.Raycaster(), ndc: new THREE.Vector2() };
  }, []);

  useEffect(() => {
    scene.add(w.holder);
    return () => { scene.remove(w.holder); };
  }, [scene, w]);

  const font = () => getComputedStyle(document.documentElement).getPropertyValue("--font-gribouille").trim() || "cursive";

  const drawFront = () => {
    const g = w.front.canvas.getContext("2d")!, F = font();
    paper(g);
    doodles(g, CW, CH);
    g.save();
    g.translate(SQ * 3 + 24, SQ * 2);
    g.rotate(-0.04);
    g.fillStyle = "#2a2a3a";
    g.textBaseline = "top";
    g.font = `52px ${F}`;
    g.fillText("À faire", 0, 0);
    g.font = `36px ${F}`;
    const sub = "Réparer le vase", sw = g.measureText(sub).width;
    g.fillText(sub, 0, 62);
    pencil(g, "#e2553f", 3, [[0, 104], [sw * 0.5, 101], [sw + 6, 105]]);
    g.font = `28px ${F}`;
    let y = 128;
    const maxW = CW - SQ * 3 - 60;
    for (const q of view.tasks) {
      const words = q.t.split(" "), lines: string[] = [];
      let cur = "";
      for (const wd of words) { const n = cur ? cur + " " + wd : wd; if (g.measureText(n).width > maxW - 24 && cur) { lines.push(cur); cur = wd; } else cur = n; }
      lines.push(cur);
      let left = Math.floor(written.get(q.k) ?? 0);
      if (left <= 0) { y += lines.length * 34 + 6; continue; }
      const sk = q.d ? struck.get(q.k) ?? 0 : 0;
      g.fillStyle = sk > 0.5 ? "#7a7a86" : "#2a2a3a";
      g.fillText("•", 0, y);
      lines.forEach((ln, i) => {
        const part = ln.slice(0, Math.max(0, left));
        left -= ln.length + 1;
        if (part) g.fillText(part, 22, y + i * 34);
        if (sk > 0) {
          const lw = g.measureText(ln).width * Math.min(1, Math.max(0, sk * lines.length - i));
          g.strokeStyle = "#2b3a8c";
          g.lineWidth = 3;
          g.beginPath();
          for (let x = 0; x <= lw + 8; x += 6) g.lineTo(18 + x, y + i * 34 + 16 + Math.sin(x * 0.45 + i) * 4);
          g.stroke();
        }
      });
      y += lines.length * 34 + 6;
    }
    y = CH - SQ * 2 - 80 - view.rooms.length * 44;
    g.strokeStyle = "rgba(43,58,140,0.35)";
    g.setLineDash([8, 6]);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(maxW, y);
    g.stroke();
    g.setLineDash([]);
    g.font = `30px ${F}`;
    y += 14;
    g.translate(90, 0);
    view.rooms.forEach(([n, a, b], ri) => {
      const shard = SHARDS[ri % SHARDS.length].map(([px, py]) => [px, y + py] as [number, number]), off = a === b;
      g.save();
      g.beginPath();
      shard.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
      g.closePath();
      g.fillStyle = off ? "#e4e4ea" : "#f6eedc";
      g.fill();
      g.clip();
      g.fillStyle = off ? "#b9b9c2" : "#2f6fc4";
      g.fillRect(-2, y + 11, 42, 7);
      g.fillStyle = off ? "#cfcfd6" : "#e8a21c";
      g.fillRect(-2, y + 20, 42, 3);
      g.restore();
      pencil(g, off ? "#8a8a96" : "#1e3f7a", 3, shard, true);
      const t = `${n} ${a}/${b}`, tw = g.measureText(t).width;
      g.fillStyle = off ? "#7a7a86" : "#2a2a3a";
      g.fillText(t, 50, y);
      if (off) { g.strokeStyle = "#2b3a8c"; g.lineWidth = 2.5; g.beginPath(); g.moveTo(46, y + 16); g.lineTo(54 + tw, y + 13); g.stroke(); }
      y += 44;
    });
    g.restore();
    w.front.tex.needsUpdate = true;
  };

  const drawBack = () => {
    const g = w.back.canvas.getContext("2d")!, F = font();
    paper(g);
    g.textBaseline = "middle";
    g.fillStyle = "#2a2a3a";
    g.font = `56px ${F}`;
    g.fillText("Paramètres", 120, 80);
    pencil(g, "#3f8fd6", 3, [[120, 116], [300, 112], [410, 117]]);
    g.font = `34px ${F}`;
    SLIDERS.forEach(([k, label, col], i) => {
      const y = SY(i), v = vols[k], kx = TX0 + (TX1 - TX0) * v;
      g.fillStyle = "#2a2a3a";
      g.fillText(label, 120, y);
      g.lineCap = "round";
      g.strokeStyle = "#d8d4cc";
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(TX0, y);
      g.lineTo(TX1, y);
      g.stroke();
      g.strokeStyle = col;
      g.beginPath();
      g.moveTo(TX0, y);
      g.lineTo(kx, y);
      g.stroke();
      g.fillStyle = "#fff";
      g.beginPath();
      g.arc(kx, y, 13, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = col;
      g.lineWidth = 4;
      g.stroke();
      g.fillStyle = "#7a7a86";
      g.font = `20px ${F}`;
      g.fillText(`${Math.round(v * 100)}%`, TX1 + 18, y);
      g.font = `34px ${F}`;
    });
    g.fillStyle = "#2a2a3a";
    g.font = `34px ${F}`;
    g.fillText("Filtre dessin", 120, TY);
    g.fillStyle = game.sketch ? "#4caf50" : "#d8d4cc";
    g.beginPath();
    g.roundRect(500, TY - 17, 72, 34, 17);
    g.fill();
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(game.sketch ? 555 : 517, TY, 13, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#7a7a86";
    g.font = `18px ${F}`;
    g.fillText(game.sketch ? "Activé" : "Désactivé", 584, TY);
    g.fillStyle = "#2a2a3a";
    g.font = `34px ${F}`;
    g.fillText("Mode musophobie", 120, MUSO_Y);
    g.fillStyle = game.musophobia ? "#4caf50" : "#d8d4cc";
    g.beginPath();
    g.roundRect(500, MUSO_Y - 17, 72, 34, 17);
    g.fill();
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(game.musophobia ? 555 : 517, MUSO_Y, 13, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#7a7a86";
    g.font = `18px ${F}`;
    g.fillText(game.musophobia ? "Activé" : "Désactivé", 584, MUSO_Y);
    g.fillStyle = "#2a2a3a";
    g.font = `40px ${F}`;
    g.fillText("Touches", 120, TOUCHES_Y);
    pencil(g, "#e2553f", 3, [[120, 576], [210, 573], [262, 577]]);
    g.font = `30px ${F}`;
    KEYS.forEach(([k, label], i) => {
      const y = KY(i), waiting = view.wait === k;
      g.fillStyle = "#2a2a3a";
      g.fillText(label, 120, y);
      g.fillStyle = waiting ? "#e8a21c" : ["#3f8fd6", "#8a5ac8", "#e2553f", "#4caf50", "#e8a21c", "#2f6fc4", "#c2185b"][i];
      g.beginPath();
      g.roundRect(500, y - 22, 180, 44, 14);
      g.fill();
      g.fillStyle = "#fff";
      g.textAlign = "center";
      g.fillText(waiting ? "..." : keyLabel((binds as Record<string, string>)[k]), 590, y + 2);
      g.textAlign = "left";
    });
    g.fillStyle = "#7a7a86";
    g.font = `24px ${F}`;
    g.fillText("Clique sur une touche pour la changer", 120, KY(KEYS.length) + 10);
    w.back.tex.needsUpdate = true;
  };

  useEffect(() => {
    const el = gl.domElement;
    const hit = (e: PointerEvent) => {
      if (!view.flip || w.f < 0.95) return null;
      const b = el.getBoundingClientRect();
      w.ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
      w.ray.setFromCamera(w.ndc, camera);
      const uv = w.ray.intersectObject(w.back.mesh, false)[0]?.uv;
      return uv ? { x: uv.x * CW, y: (1 - uv.y) * CH } : null;
    };
    const setSlider = (k: string, x: number) => {
      vols[k as keyof typeof vols] = THREE.MathUtils.clamp((x - TX0) / (TX1 - TX0), 0, 1);
      saveVols();
      view.sig += "v";
    };
    const down = (e: PointerEvent) => {
      const h = hit(e);
      if (!h) { if (view.menu && w.f > 0.95) closeMenu(); return; }
      const si = SLIDERS.findIndex((_, i) => Math.abs(h.y - SY(i)) < 32 && h.x > TX0 - 30 && h.x < TX1 + 30);
      if (si >= 0) { w.drag = SLIDERS[si][0]; setSlider(w.drag, h.x); return; }
      if (Math.abs(h.y - TY) < 28 && h.x > 100 && h.x < 720) { game.sketch = !game.sketch; localStorage.setItem("sketch", game.sketch ? "1" : "0"); view.sig += "s"; sfx("ui/clic", 0.6); return; }
      if (Math.abs(h.y - MUSO_Y) < 28 && h.x > 100 && h.x < 720) { game.musophobia = !game.musophobia; localStorage.setItem("musophobia", game.musophobia ? "1" : "0"); view.sig += "m"; sfx("ui/clic", 0.6); return; }
      const ki = KEYS.findIndex((_, i) => Math.abs(h.y - KY(i)) < 26 && h.x > 100 && h.x < 700);
      if (ki >= 0) { view.wait = KEYS[ki][0]; view.sig += "w"; sfx("ui/clic", 0.6); }
    };
    const move = (e: PointerEvent) => {
      if (w.drag) { const h = hit(e); if (h) setSlider(w.drag, h.x); return; }
      const h = hit(e);
      el.style.cursor = h && (SLIDERS.some((_, i) => Math.abs(h.y - SY(i)) < 32) || Math.abs(h.y - TY) < 28 || Math.abs(h.y - MUSO_Y) < 28 || KEYS.some((_, i) => Math.abs(h.y - KY(i)) < 26)) ? "pointer" : "";
    };
    const up = () => { if (w.drag) sfx("ui/clic", 0.5); w.drag = ""; };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => { el.removeEventListener("pointerdown", down); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  }, [camera, gl, w]);

  useFrame((_, dt) => {
    w.k = THREE.MathUtils.clamp(w.k + (game.sheet ? dt / 0.35 : -dt / 0.3), 0, 1);
    w.f = THREE.MathUtils.clamp(w.f + (view.flip ? dt / 0.5 : -dt / 0.5), 0, 1);
    const k = w.k * w.k * (3 - 2 * w.k), f = w.f * w.f * (3 - 2 * w.f);
    w.holder.visible = k > 0.001;
    w.show = false;
    const hold = k > 0.2 && (f < 0.12 || f > 0.88);
    if (w.held && !hold) game.holding = false;
    w.held = hold;
    game.sheetHeld = hold;
    if (!w.holder.visible) { if (w.pen) { w.pen = false; loop("objet/ecriture_crayon").set(0); } return; }
    let anim = false;
    if (k > 0.9 && f < 0.05) {
      let budget = dt * 65;
      for (const q of view.tasks) {
        const n = written.get(q.k) ?? 0;
        if (n < q.t.length) { const m = Math.min(q.t.length, n + budget); budget -= m - n; written.set(q.k, m); anim = true; if (budget <= 0) break; continue; }
        if (q.d && (struck.get(q.k) ?? 0) < 1) { struck.set(q.k, Math.min(1, (struck.get(q.k) ?? 0) + dt * 2)); anim = true; break; }
      }
    }
    if (anim !== w.pen) { w.pen = anim; loop("objet/ecriture_crayon").set(anim ? 0.35 : 0); }
    if (anim || view.sig !== w.drawn) { w.drawn = view.sig; drawFront(); }
    const bs = view.sig + view.wait;
    if (f > 0.01 && bs !== w.bdrawn) { w.bdrawn = bs; drawBack(); }
    w.p.lerpVectors(HIDE, SHOW, k);
    w.p.y += Math.sin(performance.now() / 700) * 0.003;
    w.holder.position.copy(w.p).applyMatrix4(camera.matrixWorld);
    w.holder.quaternion.copy(camera.quaternion).multiply(w.q.setFromEuler(w.e.set(-0.35 + (1 - k) * 0.6 + f * 0.3, 0, -0.04 * (1 - f))));
    const mid = Math.sin(Math.PI * f);
    w.flipper.rotation.set(-mid * 0.25, Math.PI * f, mid * 0.18);
    w.show = true;
    w.flipper.position.set(0, mid * 0.04, mid * 0.05);
    w.holder.updateMatrixWorld(true);
    w.p.set(0, PH / 2 + 0.012, 0).applyMatrix4(w.holder.matrixWorld).project(camera);
    view.hx = (w.p.x + 1) / 2;
    view.hy = (1 - w.p.y) / 2;
    w.holder.visible = false;
    if (hold) {
      game.holding = true;
      game.press = false;
      game.ball = false;
      game.handle.set(PW / 2 + 0.095, -0.03, -0.045).applyMatrix4(w.holder.matrixWorld);
      game.gripL.set(-PW / 2 - 0.095, -0.03, -0.045).applyMatrix4(w.holder.matrixWorld);
    }
  });

  useFrame(() => {
    if (!w.show) return;
    gl.autoClear = false;
    gl.clearDepth();
    w.holder.visible = true;
    gl.render(w.holder, camera);
    w.holder.visible = false;
    gl.autoClear = true;
  }, 3);

  return null;
}
