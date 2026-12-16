"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { game } from "@/lib/game";
import { sfx } from "@/lib/sfx";
import { binds, keyIcon } from "@/lib/keys";
import { planX, planZ } from "@/lib/buildHouse";

const COLORS: Record<string, [string, string]> = {
  or: ["#D3773E", "#9C5222"],
  bl: ["#3B8ED6", "#1F5E98"],
  ja: ["#EFB64E", "#B07F22"],
  ma: ["#2E2880", "#17134F"],
  ro: ["#D0302E", "#8E1A18"],
  ve: ["#42944A", "#25632B"],
};
const WORDS: { id: string; size: number; letters: [string, string, number, number][] }[] = [
  { id: "play", size: 0.12, letters: [["J", "or", -4.2, 1], ["O", "bl", -2.1, 1], ["U", "ja", 2, -5], ["E", "ma", -7.8, 4], ["R", "ro", -3.9, -3]] },
];
const LAYERS = 9;
const MCAM = { x: 0.17, y: -0.075, d: 0.62, tx: -0.25, ty: 0.005, fov: 83 };
const DEPTH = 0.008;

const fontFamily = () => getComputedStyle(document.documentElement).getPropertyValue("--font-fredoka").trim() || "sans-serif";

function glyph(ch: string, color: string, fam: string, rim: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.font = `700 190px ${fam}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = color;
  g.fillText(ch, 128, 140);
  const w = g.measureText(ch).width / 256;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return { t, w };
}

function magnet(tex: THREE.Texture, side: THREE.Texture, size: number, edge?: THREE.Color) {
  const g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(size, size);
  const sideM = new THREE.MeshBasicMaterial({ map: side, alphaTest: 0.5, color: edge, toneMapped: false });
  const topM = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, toneMapped: false });
  for (let i = 0; i < LAYERS; i++) {
    const m = new THREE.Mesh(geo, i === LAYERS - 1 ? topM : sideM);
    m.position.z = (i / (LAYERS - 1)) * DEPTH;
    m.castShadow = i === 0;
    g.add(m);
  }
  return g;
}

const loadImg = async (src: string) => { const i = new Image(); i.src = src; await i.decode().catch(() => undefined); return i; };

function tape(g: CanvasRenderingContext2D, x: number, y: number, w: number, a: number) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = "rgba(236, 228, 205, 0.78)";
  g.beginPath();
  g.moveTo(-w / 2, -22);
  for (let i = 0; i <= 6; i++) g.lineTo(-w / 2 + (i % 2 ? 5 : 0), -22 + (i * 44) / 6);
  g.lineTo(w / 2, 22);
  for (let i = 6; i >= 0; i--) g.lineTo(w / 2 - (i % 2 ? 5 : 0), -22 + (i * 44) / 6);
  g.closePath();
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.25)";
  g.fillRect(-w / 2 + 8, -16, w - 16, 7);
  g.restore();
}

async function postit(fill: (g: CanvasRenderingContext2D, S: number) => Promise<void> | void, color: string, size: number) {
  const S = 640, c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.shadowColor = "rgba(0,0,0,0.28)";
  g.shadowBlur = 18;
  g.shadowOffsetY = 8;
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(60, 70);
  g.lineTo(S - 62, 64);
  g.lineTo(S - 58, S - 90);
  g.quadraticCurveTo(S - 70, S - 62, S - 110, S - 58);
  g.lineTo(64, S - 66);
  g.closePath();
  g.fill();
  g.shadowColor = "transparent";
  const gr = g.createLinearGradient(0, 64, 0, S - 60);
  gr.addColorStop(0, "rgba(255,255,255,0.18)");
  gr.addColorStop(0.15, "rgba(255,255,255,0)");
  gr.addColorStop(1, "rgba(0,0,0,0.07)");
  g.fillStyle = gr;
  g.fill();
  await fill(g, S);
  tape(g, 110, 78, 150, -0.6);
  tape(g, S - 108, 74, 150, 0.55);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.02, toneMapped: false, depthWrite: false }));
  const hit = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
  hit.name = "hit";
  m.add(hit);
  return m;
}

function matcap(col: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const base = new THREE.Color(col);
  const hi = base.clone().lerp(new THREE.Color("#ffffff"), 0.55).getStyle(), lo = base.clone().multiplyScalar(0.45).getStyle();
  const gr = g.createRadialGradient(95, 80, 10, 128, 128, 135);
  gr.addColorStop(0, hi);
  gr.addColorStop(0.45, base.getStyle());
  gr.addColorStop(1, lo);
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = "rgba(255,255,255,0.85)";
  g.beginPath();
  g.ellipse(88, 72, 22, 14, -0.6, 0, 7);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function gearMagnet(size: number) {
  const sh = new THREE.Shape(), n = 8, R = 0.5, r = 0.38;
  for (let i = 0; i < n * 4; i++) {
    const a = (i / (n * 4)) * Math.PI * 2, rr = i % 4 < 2 ? R : r;
    if (i) sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.15, 0, Math.PI * 2, true);
  sh.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.04, bevelSegments: 4, curveSegments: 24 });
  const m = new THREE.Mesh(geo, new THREE.MeshMatcapMaterial({ matcap: matcap("#3B8ED6") }));
  m.scale.setScalar(size);
  const g = new THREE.Group();
  g.add(m);
  return g;
}

async function stickerTextures() {
  const img = new Image();
  img.src = "/menu/logo.png";
  await img.decode();
  const S = 768, pad = 70, inner = S - pad * 2;
  const key = document.createElement("canvas");
  key.width = key.height = S;
  const kg = key.getContext("2d")!;
  kg.drawImage(img, pad, pad, inner, inner * (img.height / img.width));
  const d = kg.getImageData(0, 0, S, S);
  for (let i = 0; i < d.data.length; i += 4) {
    const r = d.data[i], gg = d.data[i + 1], b = d.data[i + 2];
    if (r > 235 && gg > 235 && b > 235) d.data[i + 3] = 0;
  }
  kg.putImageData(d, 0, 0);
  const sil = document.createElement("canvas");
  sil.width = sil.height = S;
  const sg = sil.getContext("2d")!;
  for (let a = 0; a < 32; a++) for (const r of [14, 28, 42]) sg.drawImage(key, Math.cos((a / 32) * Math.PI * 2) * r, Math.sin((a / 32) * Math.PI * 2) * r);
  sg.globalCompositeOperation = "source-in";
  sg.fillStyle = "#ffffff";
  sg.fillRect(0, 0, S, S);
  const top = document.createElement("canvas");
  top.width = top.height = S;
  const tg = top.getContext("2d")!;
  tg.drawImage(sil, 0, 0);
  tg.drawImage(key, 0, 0);
  const mk = (c: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return { top: mk(top), side: mk(sil) };
}

export default function Menu() {
  const { camera, gl } = useThree();
  const words = useRef<{ id: string; group: THREE.Group; letters: THREE.Group[]; since: number }[]>([]);
  const hover = useRef<string | null>(null);
  const view = useRef<{ pos: THREE.Vector3; quat: THREE.Quaternion } | null>(null);
  const blend = useRef(1);
  const logoRef = useRef<THREE.Group | null>(null);
  const notes = useRef<THREE.Object3D[]>([]);
  const noteHit = useRef<THREE.Object3D | null>(null);
  const cur = useRef<{ pos: THREE.Vector3; quat: THREE.Quaternion } | null>(null);
  const focus = useRef({ off: new THREE.Vector3(), pos: new THREE.Vector3(), quat: new THREE.Quaternion(), wp: new THREE.Vector3(), m: new THREE.Matrix4() });
  const saved = useRef(new THREE.Quaternion());
  const built = useRef(false);
  const go = useRef(0);
  const pend = useRef(0);
  const intro = useRef({ t: 0, path: null as THREE.CatmullRomCurve3 | null, ahead: new THREE.Vector3() });
  const anchor = useRef<{ cx: number; fz: number; mid: THREE.Vector3 } | null>(null);
  const placeView = () => {
    const a = anchor.current, v = view.current;
    if (!a || !v) return;
    const vt = a.mid.clone().add(new THREE.Vector3(MCAM.tx, MCAM.ty, 0));
    v.pos.set(a.cx + MCAM.x, a.mid.y + MCAM.y, a.fz - MCAM.d);
    v.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(v.pos, vt, new THREE.Vector3(0, 1, 0)));
  };

  useEffect(() => {
    if (new URLSearchParams(location.search).get("gui") !== "true") return;
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;top:10px;right:10px;z-index:100;background:rgba(20,20,30,.85);color:#fff;font:12px monospace;padding:10px;border-radius:8px;display:flex;flex-direction:column;gap:6px;width:260px";
    const ranges: Record<keyof typeof MCAM, [number, number, number]> = { x: [-1, 1, 0.005], y: [-0.5, 0.8, 0.005], d: [0.1, 3, 0.005], tx: [-1, 1, 0.005], ty: [-0.5, 0.5, 0.005], fov: [10, 100, 1] };
    const out = document.createElement("pre");
    out.style.cssText = "margin:0;white-space:pre-wrap;user-select:all";
    const dump = () => { out.textContent = JSON.stringify(MCAM); };
    (Object.keys(ranges) as (keyof typeof MCAM)[]).forEach((k) => {
      const row = document.createElement("label");
      row.style.cssText = "display:flex;gap:6px;align-items:center";
      const inp = document.createElement("input");
      const [mn, mx, st] = ranges[k];
      Object.assign(inp, { type: "range", min: mn, max: mx, step: st, value: MCAM[k] });
      inp.style.flex = "1";
      const val = document.createElement("span");
      val.textContent = `${MCAM[k]}`;
      inp.oninput = () => { MCAM[k] = +inp.value; val.textContent = inp.value; placeView(); dump(); };
      row.append(`${k} `, inp, val);
      box.append(row);
    });
    box.append(out);
    dump();
    document.body.append(box);
    return () => box.remove();
  }, []);
  const tmp = useRef({ pos: new THREE.Vector3(), quat: new THREE.Quaternion(), ray: new THREE.Raycaster(), ndc: new THREE.Vector2(-9, -9) });

  useEffect(() => {
    const el = gl.domElement;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      tmp.current.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    };
    const click = () => {
      if (game.locked || game.mini || game.resume || game.settings || blend.current < 0.9 || intro.current.t < 1 || go.current) return;
      const h = hover.current;
      if (h) sfx("ui/clic", 0.6);
      if (h === "play") {
        if (game.started) game.lock();
        else if (!go.current) { go.current = 0.0001; game.lockPending = true; game.lock(); }
      }
      if (h === "settings") {
        game.settings = true;
        window.dispatchEvent(new Event("menu-settings"));
      }
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("click", click);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("click", click);
    };
  }, [gl]);

  const build = async () => {
    const f = game.fridge!;
    const fam = fontFamily();
    const gri = getComputedStyle(document.documentElement).getPropertyValue("--font-pen").trim() || "cursive";
    await document.fonts.load(`600 80px ${gri}`).catch(() => undefined);
    await document.fonts.load(`700 100px ${fam}`).catch(() => undefined);
    const box = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o);
    const lb = box(f.low), hb = box(f.high);
    const ray = new THREE.Raycaster();
    ray.layers.enableAll();
    const front = (o: THREE.Object3D, y: number, x: number) => {
      ray.set(new THREE.Vector3(x, y, lb.min.z - 0.3), new THREE.Vector3(0, 0, 1));
      return ray.intersectObject(o, true)[0]?.point.z ?? lb.min.z;
    };
    const cx = (lb.min.x + lb.max.x) / 2 - 0.03;
    const fz = front(f.low, (lb.min.y + lb.max.y) / 2, cx);
    const hz = front(f.high, (hb.min.y + hb.max.y) / 2, cx);
    const cache = new Map<string, ReturnType<typeof glyph>>();
    const get = (ch: string, col: string, rim = "#ffffff") => {
      const k = ch + col + rim;
      if (!cache.has(k)) cache.set(k, glyph(ch, col, fam, rim));
      return cache.get(k)!;
    };
    const tops = [lb.max.y - 0.48, lb.max.y - 0.53];
    const offs = [-0.05, -0.01];
    const tilt = [0.02, -0.015];
    WORDS.forEach((w, wi) => {
      const group = new THREE.Group();
      const letters: THREE.Group[] = [];
      const ws = w.letters.map(([ch, col]) => get(ch, COLORS[col][0]).w * w.size * 1.12);
      const total = ws.reduce((a, b) => a + b, 0);
      let x = -total / 2;
      w.letters.forEach(([ch, col, rot, dy], i) => {
        const m = magnet(get(ch, COLORS[col][0]).t, get(ch, COLORS[col][1], COLORS[col][1]).t, w.size);
        x += ws[i] / 2;
        m.position.set(x, -dy * w.size * 0.009, 0);
        m.rotation.z = (-rot * 1.6 * Math.PI) / 180;
        m.userData = { base: m.position.clone(), rot: m.rotation.z, id: w.id, size: w.size, lift: 0, v: 0 };
        x += ws[i] / 2;
        group.add(m);
        letters.push(m);
      });
      const hb = new THREE.Mesh(new THREE.PlaneGeometry(total * 1.1, w.size * 1.3), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
      hb.name = "hit";
      group.add(hb);
      group.position.set(cx + offs[wi], tops[wi], fz - 0.001);
      group.rotation.set(0, Math.PI, tilt[wi]);
      words.current.push({ id: w.id, group, letters, since: 0 });
      f.low.attach(group);
    });
    const gear = gearMagnet(0.1);
    gear.userData = { base: new THREE.Vector3(), rot: 0, id: "settings", size: 0.1, lift: 0, v: 0, spin: true };
    const gg = new THREE.Group();
    gg.add(gear);
    const ghb = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.13), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
    ghb.name = "hit";
    gg.add(ghb);
    gg.position.set(cx - 0.19, lb.max.y - 0.64, fz - 0.001);
    gg.rotation.set(0, Math.PI, 0);
    words.current.push({ id: "settings", group: gg, letters: [gear], since: 0 });
    f.low.attach(gg);
    const blue = "#1f4fb8";
    const memo = await postit((g, S) => {
      g.fillStyle = blue;
      g.textAlign = "left";
      g.font = `86px ${gri}`;
      ["Je suis aux courses,", "je rentre à 17h15 !", "- Maman"].forEach((l, i) => {
        g.save();
        g.translate(i === 2 ? 230 : 100, 220 + i * 90 + (i === 2 ? 30 : 0));
        g.rotate(-0.025 + (i % 2) * 0.015);
        g.font = `600 ${i === 2 ? 66 : 62}px ${gri}`;
        const mw = g.measureText(l).width, lim = i === 2 ? 240 : 460;
        if (mw > lim) g.scale(lim / mw, 1);
        g.fillText(l, 0, 0);
        if (i === 2) {
          const hx = Math.min(mw, lim) + 50, hy = -16, k = 1.6;
          g.strokeStyle = blue;
          g.lineCap = g.lineJoin = "round";
          [[0, 0, 5], [2.5, -1.5, 2.5]].forEach(([ox, oy, lw]) => {
            g.lineWidth = lw;
            g.beginPath();
            g.moveTo(hx + ox - 1, hy + oy + 15 * k);
            g.bezierCurveTo(hx + ox - 27 * k, hy + oy - 1 * k, hx + ox - 17 * k, hy + oy - 23 * k, hx + ox + 0.5, hy + oy - 9 * k);
            g.bezierCurveTo(hx + ox + 15 * k, hy + oy - 24 * k, hx + ox + 28 * k, hy + oy - 3 * k, hx + ox + 3, hy + oy + 13 * k);
            g.stroke();
          });
        }
        g.restore();
      });
    }, "#ffe66d", 0.15);
    memo.position.set(cx - 0.12, lb.max.y - 0.255, fz - 0.0015);
    memo.rotation.set(0, Math.PI, -0.07);
    f.low.attach(memo);
    const keyCap = (ch: string) => {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const g = c.getContext("2d")!;
      g.fillStyle = "#1c1c1c";
      g.beginPath();
      g.roundRect(8, 10, 112, 112, 22);
      g.fill();
      g.fillStyle = "#fafafa";
      g.beginPath();
      g.roundRect(12, 8, 104, 100, 18);
      g.fill();
      g.fillStyle = "#1c1c1c";
      g.font = `700 64px ${fam}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(ch, 64, 62);
      return c;
    };
    const ctrlNote = (rows: [(string | HTMLCanvasElement)[], string][], color: string) => postit(async (g) => {
      g.fillStyle = "#2a2a3a";
      g.font = `600 70px ${gri}`;
      g.textBaseline = "middle";
      for (let i = 0; i < rows.length; i++) {
        const [icons, label] = rows[i], y = 128 + i * 96;
        let x = 100;
        for (const src of icons) {
          const im = typeof src === "string" ? await loadImg(src) : src;
          const h = 72, w = im.width && im.height ? (im.width / im.height) * h : h;
          if (im.width) g.drawImage(im, x, y - h / 2, w, h);
          x += w + 6;
        }
        const lx = x + 18, mw = g.measureText(label).width, lim = 575 - lx;
        g.save();
        g.translate(lx, y + 4);
        if (mw > lim) g.scale(lim / mw, 1);
        g.fillText(label, 0, 0);
        g.restore();
      }
    }, color, 0.14);
    const ctrl = await ctrlNote([[["/ui/touches-zqsd.svg"], "Bouger"], [[keyIcon(binds.run)!], "Courir"], [[keyIcon(binds.jump)!], "Sauter"], [[keyIcon(binds.crouch) ?? keyCap("C")], "S'accroupir"], [[keyIcon(binds.tip) ?? keyCap("Q")], "Pointe des pieds"]], "#9fe3f0");
    ctrl.position.set(cx + 0.25, lb.max.y - 0.6, fz - 0.0015);
    ctrl.rotation.set(0, Math.PI, 0.05);
    f.low.attach(ctrl);
    const ctrl2 = await ctrlNote([[[keyIcon(binds.interact)!], "Interagir"], [["/ui/touche-1.svg", "/ui/touche-2.svg", "/ui/touche-3.svg"], "Objets"], [["/ui/touche-echap.svg"], "Pause"]], "#ffb3c7");
    ctrl2.position.set(cx + 0.135, lb.max.y - 0.66, fz - 0.0018);
    ctrl2.rotation.set(0, Math.PI, -0.06);
    f.low.attach(ctrl2);
    notes.current = [memo, ctrl, ctrl2];
    const st = await stickerTextures();
    const logo = magnet(st.top, st.side, 0.2, new THREE.Color("#d9d4ca"));
    logo.position.set(cx + 0.13, lb.max.y - 0.34, fz - 0.002);
    logo.rotation.set(0, Math.PI, 0.05);
    f.low.attach(logo);
    logoRef.current = logo;
    saved.current.copy(camera.quaternion);
    const mid = new THREE.Vector3(cx + 0.01, lb.max.y - 0.41, fz);
    anchor.current = { cx, fz, mid };
    view.current = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
    placeView();
    game.menuReady = true;
  };

  useFrame((state, dt) => {
    if (!built.current && game.fridge) {
      built.current = true;
      build();
    }
    const v0 = view.current;
    if (!v0) return;
    if (go.current) {
      go.current = Math.min(1, go.current + dt / 0.8);
      game.fade = go.current;
      if (go.current >= 1) {
        go.current = 0;
        game.lockPending = false;
        game.started = true;
        if (document.pointerLockElement) { game.locked = true; game.resume = false; } else game.lock();
        pend.current = performance.now();
      }
    }
    if (pend.current && (game.locked || performance.now() - pend.current > 1200)) {
      if (!game.locked) { game.fade = 0; game.resume = false; }
      pend.current = 0;
    }
    if (!cur.current) cur.current = { pos: v0.pos.clone(), quat: v0.quat.clone() };
    const fo = focus.current, hw = words.current.find((w) => w.id === hover.current)?.group ?? noteHit.current;
    if (hw) {
      hw.getWorldPosition(fo.wp);
      fo.pos.copy(fo.wp).add(fo.off.set(0, 0, hw === noteHit.current ? (hw === notes.current[0] ? -0.28 : -0.4) : -0.46));
      fo.quat.setFromRotationMatrix(fo.m.lookAt(fo.pos, fo.wp, THREE.Object3D.DEFAULT_UP));
    } else {
      fo.pos.copy(v0.pos);
      fo.quat.copy(v0.quat);
    }
    const kf = 1 - Math.exp(-dt * 2.5);
    const io = intro.current;
    if (io.t < 1 && !game.started) {
      if (!io.path) io.path = new THREE.CatmullRomCurve3([[900, 300], [790, 380], [720, 445]].map(([x, z]) => new THREE.Vector3(planX(x), 0, planZ(z))).concat([v0.pos.clone().setY(0)]), false, "centripetal");
      io.t = game.loaded ? Math.min(1, io.t + dt / 3.5) : 0;
      const e = io.t * io.t * (3 - 2 * io.t);
      const hy = (u: number) => 1.1 + (v0.pos.y - 1.1) * u;
      io.path.getPointAt(e, cur.current.pos).setY(hy(e));
      const ea = Math.min(1, e + 0.06);
      io.path.getPointAt(ea, io.ahead).setY(hy(ea));
      cur.current.quat.setFromRotationMatrix(fo.m.lookAt(cur.current.pos, io.ahead, THREE.Object3D.DEFAULT_UP)).slerp(v0.quat, THREE.MathUtils.smoothstep(io.t, 0.55, 0.97));
    } else {
      io.t = 1;
      cur.current.pos.lerp(fo.pos, kf);
      cur.current.quat.slerp(fo.quat, kf);
    }
    const v = cur.current;
    const target = game.started || game.locked || (game.mini && game.mini !== "sheet") || game.resume ? 0 : 1;
    if (game.cine && !game.ready) blend.current = 0;
    blend.current += (target - blend.current) * (1 - Math.exp(-dt * (target ? 3 : 4)));
    const b = blend.current, e = b * b * (3 - 2 * b);
    if (b <= 0.001) saved.current.copy(camera.quaternion);
    else {
      const t = tmp.current;
      t.pos.copy(camera.position).lerp(v.pos, e);
      t.quat.copy(saved.current).slerp(v.quat, e);
      camera.position.copy(t.pos);
      camera.quaternion.copy(t.quat);
      const pc = camera as THREE.PerspectiveCamera, fv = 70 + (MCAM.fov - 70) * e;
      if (pc.fov !== fv) { pc.fov = fv; pc.updateProjectionMatrix(); }
      camera.updateMatrixWorld();
    }
    game.menu = b;
    let hit: string | null = null;
    if (!game.locked && !game.mini && !game.resume && !game.settings && b > 0.9 && intro.current.t >= 1) {
      const t = tmp.current;
      t.ray.setFromCamera(t.ndc, camera);
      for (const w of words.current) {
        const h = w.group.getObjectByName("hit")!;
        h.scale.setScalar(w.id === hover.current ? 1.8 : 1);
        h.updateMatrixWorld();
        if (t.ray.intersectObject(h, false).length) hit = w.id;
      }
      notes.current.forEach((n) => { const h = n.getObjectByName("hit")!; h.scale.setScalar(n === noteHit.current ? 2.1 : 1.35); h.updateMatrixWorld(); });
      noteHit.current = hit ? null : notes.current.map((n) => ({ n, d: t.ray.intersectObject(n.getObjectByName("hit")!, false)[0]?.distance ?? Infinity })).sort((a, b) => a.d - b.d).find((q) => q.d < Infinity)?.n ?? null;
    } else noteHit.current = null;
    if (hit && hit !== hover.current) sfx("ui/hover", 0.35);
    hover.current = hit;
    gl.domElement.style.cursor = hit ? "pointer" : "";
    const now = state.clock.elapsedTime;
    const h = Math.min(dt, 1 / 30);
    words.current.forEach((w) => {
      const on = w.id === hit;
      if (on && !w.since) w.since = now;
      if (!on) w.since = 0;
      w.letters.forEach((l, i) => {
        const u = l.userData as { base: THREE.Vector3; rot: number; size: number; lift: number; v: number; spin?: boolean };
        if (u.spin) { l.position.z = u.lift * 0.02; u.v += ((on ? 1 : 0) - u.lift) * 12 * h; u.lift = THREE.MathUtils.clamp(u.lift + u.v * h, 0, 1); u.v *= 0.85; return; }
        const target = on && now - w.since > i * 0.035 ? 1 : 0;
        u.v += ((target - u.lift) * (target ? 160 : 260) - u.v * (target ? 18 : 9)) * h;
        u.lift += u.v * h;
        if (u.lift < 0) {
          u.lift = 0;
          u.v = Math.abs(u.v) > 0.6 ? -u.v * 0.25 : 0;
        }
        const a = u.lift * 0.18, r = u.size / 2;
        l.rotation.set(a, 0, u.rot * (1 - u.lift * 0.5));
        l.position.set(u.base.x, u.base.y - r + r * Math.cos(a), u.base.z + r * Math.sin(a) + u.lift * 0.03);
      });
    });
  });

  useFrame(() => {
    const logo = logoRef.current;
    if (!logo) return;
    const items = [logo, ...notes.current, ...words.current.map((w) => w.group)];
    if (game.menu < 0.5 || intro.current.t < 0.97) {
      items.forEach((o) => (o.visible = true));
      return;
    }
    gl.autoClear = false;
    gl.clearDepth();
    items.forEach((o) => {
      o.visible = true;
      gl.render(o, camera);
      o.visible = false;
    });
    gl.autoClear = true;
  }, 2);

  return null;
}
