"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { game } from "@/lib/game";

const COLORS: Record<string, [string, string]> = {
  or: ["#D3773E", "#9C5222"],
  bl: ["#3B8ED6", "#1F5E98"],
  ja: ["#EFB64E", "#B07F22"],
  ma: ["#2E2880", "#17134F"],
  ro: ["#D0302E", "#8E1A18"],
  ve: ["#42944A", "#25632B"],
};
const WORDS: { id: string; size: number; letters: [string, string, number, number][] }[] = [
  { id: "play", size: 0.09, letters: [["J", "or", -4.2, 1], ["O", "bl", -2.1, 1], ["U", "ja", 2, -5], ["E", "ma", -7.8, 4], ["R", "ro", -3.9, -3]] },
  { id: "settings", size: 0.09, letters: [["P", "ro", 3.5, 5], ["A", "ve", 3.4, 5], ["R", "or", -1.7, 4], ["A", "bl", -0.9, 5], ["M", "ja", 6.1, -5], ["È", "ma", -5.8, -3], ["T", "ro", 7.4, -1], ["R", "ve", 2, -2], ["E", "or", 0.1, -1], ["S", "bl", -2.4, 1]] },
];
const LAYERS = 9;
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
  const cur = useRef<{ pos: THREE.Vector3; quat: THREE.Quaternion } | null>(null);
  const focus = useRef({ pos: new THREE.Vector3(), quat: new THREE.Quaternion(), wp: new THREE.Vector3(), m: new THREE.Matrix4() });
  const saved = useRef(new THREE.Quaternion());
  const built = useRef(false);
  const tmp = useRef({ pos: new THREE.Vector3(), quat: new THREE.Quaternion(), ray: new THREE.Raycaster(), ndc: new THREE.Vector2(-9, -9) });

  useEffect(() => {
    const el = gl.domElement;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      tmp.current.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    };
    const click = () => {
      if (game.locked || game.mini || game.resume || game.settings || blend.current < 0.9) return;
      const h = hover.current;
      if (h === "play") game.lock();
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
    const tops = [lb.max.y - 0.39, lb.max.y - 0.53];
    const offs = [-0.11, -0.01];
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
      group.position.set(cx + offs[wi], tops[wi], fz - 0.001);
      group.rotation.set(0, Math.PI, tilt[wi]);
      words.current.push({ id: w.id, group, letters, since: 0 });
      f.low.attach(group);
    });
    const st = await stickerTextures();
    const logo = magnet(st.top, st.side, 0.2, new THREE.Color("#d9d4ca"));
    logo.position.set(cx + 0.13, lb.max.y - 0.34, fz - 0.002);
    logo.rotation.set(0, Math.PI, 0.05);
    f.low.attach(logo);
    logoRef.current = logo;
    saved.current.copy(camera.quaternion);
    const mid = new THREE.Vector3(cx + 0.01, lb.max.y - 0.41, fz);
    view.current = {
      pos: new THREE.Vector3(cx + 0.01, mid.y + 0.02, fz - 0.36),
      quat: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(cx + 0.01, mid.y + 0.02, fz - 0.36), mid, new THREE.Vector3(0, 1, 0))),
    };
  };

  useFrame((state, dt) => {
    if (!built.current && game.fridge) {
      built.current = true;
      build();
    }
    const v0 = view.current;
    if (!v0) return;
    if (!cur.current) cur.current = { pos: v0.pos.clone(), quat: v0.quat.clone() };
    const fo = focus.current, hw = words.current.find((w) => w.id === hover.current);
    if (hw) {
      hw.group.getWorldPosition(fo.wp);
      fo.pos.copy(v0.pos).lerp(fo.wp, 0.1);
      fo.quat.setFromRotationMatrix(fo.m.lookAt(fo.pos, fo.wp, THREE.Object3D.DEFAULT_UP)).slerp(v0.quat, 0.7);
    } else {
      fo.pos.copy(v0.pos);
      fo.quat.copy(v0.quat);
    }
    const kf = 1 - Math.exp(-dt * 2.5);
    cur.current.pos.lerp(fo.pos, kf);
    cur.current.quat.slerp(fo.quat, kf);
    const v = cur.current;
    const target = game.locked || game.mini || game.resume ? 0 : 1;
    blend.current += (target - blend.current) * (1 - Math.exp(-dt * (target ? 3 : 4)));
    const b = blend.current, e = b * b * (3 - 2 * b);
    if (b <= 0.001) saved.current.copy(camera.quaternion);
    else {
      const t = tmp.current;
      t.pos.copy(camera.position).lerp(v.pos, e);
      t.quat.copy(saved.current).slerp(v.quat, e);
      camera.position.copy(t.pos);
      camera.quaternion.copy(t.quat);
      camera.updateMatrixWorld();
    }
    game.menu = b;
    let hit: string | null = null;
    if (!game.locked && !game.mini && !game.resume && !game.settings && b > 0.9) {
      const t = tmp.current;
      t.ray.setFromCamera(t.ndc, camera);
      for (const w of words.current) if (t.ray.intersectObject(w.group, true).length) hit = w.id;
    }
    hover.current = hit;
    gl.domElement.style.cursor = hit ? "pointer" : "";
    const now = state.clock.elapsedTime;
    const h = Math.min(dt, 1 / 30);
    words.current.forEach((w) => {
      const on = w.id === hit;
      if (on && !w.since) w.since = now;
      if (!on) w.since = 0;
      w.letters.forEach((l, i) => {
        const u = l.userData as { base: THREE.Vector3; rot: number; size: number; lift: number; v: number };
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
    const items = [logo, ...words.current.map((w) => w.group)];
    if (game.menu < 0.5) {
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
