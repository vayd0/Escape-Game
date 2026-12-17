"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { planX, planZ } from "@/lib/buildHouse";
import { game } from "@/lib/game";
import { binds, keyIcon, keyLabel } from "@/lib/keys";
import { loop, mouseSqueak, sfx, squeak } from "@/lib/sfx";

const UPV = new THREE.Vector3(0, 1, 0);
const RUG = new THREE.Vector3(planX(1078), 0.072, planZ(214));
const BED = new THREE.Vector3(planX(1224), 0.06, planZ(162)), MONSTER = new THREE.Vector3(planX(1224) + 0.4, 0.06, planZ(162) - 0.58);
const ROCKET0 = new THREE.Vector3(planX(1113), 0.06, planZ(321));
const BEER = new THREE.Vector3(planX(670), 0.44, planZ(574));
const OVEN = new THREE.Vector3(planX(418.75), 0.47, planZ(574.75));
const BOARD = new THREE.Vector3(planX(256), -2.68, planZ(474));
const BOARD_H = 0.55, WHACK_TIME = 30, DRUNK = 60;
const HIT_X = Math.PI / 2 - 1.3, HAMMER_OFF = new THREE.Vector3(0, Math.cos(1.3), Math.sin(1.3)).multiplyScalar(-0.24).applyEuler(new THREE.Euler(HIT_X, 0.45, 0, "YXZ"));
const WHACK_HELP = [{ icons: ["/ui/souris-gauche.svg"], text: "Taper" }];
type Aim = "" | "car" | "rocket" | "beer" | "duck" | "whack" | "tablet";
const TABLET = new THREE.Vector3(planX(1224) + 0.25, 0.56, planZ(162) + 0.62), LAPSE = 7;
const PLAY_CAM = new THREE.Vector3(0, 0.21, 0.1), SCREEN_C = new THREE.Vector3(0, 0.0158, 0);
const TABLET_HELP = [{ icons: ["/ui/souris-gauche.svg"], text: "Voler" }, { icons: ["cap:Espace"], text: "Voler" }];
const ease = (x: number) => { const c = THREE.MathUtils.clamp(x, 0, 1); return c * c * (3 - 2 * c); };
const std = (color: number, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });

function track() {
  const hx = 0.6, hz = 0.34, r = 0.15, pts: THREE.Vector3[] = [];
  const corner = (cx: number, cz: number, a0: number) => { for (let i = 0; i <= 10; i++) { const a = a0 + (i / 10) * (Math.PI / 2); pts.push(new THREE.Vector3(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r)); } };
  corner(hx - r, hz - r, 0);
  corner(-hx + r, hz - r, Math.PI / 2);
  corner(-hx + r, -hz + r, Math.PI);
  corner(hx - r, -hz + r, Math.PI * 1.5);
  return new THREE.CatmullRomCurve3(pts.map((p) => p.add(RUG)), true, "centripetal");
}

function toyCar() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.035, 0.065), std(0xe2382f, { roughness: 0.3 }));
  body.position.y = 0.032;
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.058), std(0x9fd3ee, { roughness: 0.15 }));
  cab.position.set(-0.01, 0.063, 0);
  g.add(body, cab);
  const wg = new THREE.CylinderGeometry(0.016, 0.016, 0.012, 12).rotateX(Math.PI / 2), wm = std(0x222226);
  const wheels = [[-0.04, -0.034], [0.04, -0.034], [-0.04, 0.034], [0.04, 0.034]].map(([x, z]) => { const w = new THREE.Mesh(wg, wm); w.position.set(x, 0.016, z); g.add(w); return w; });
  return { g, wheels };
}

function rocket() {
  const g = new THREE.Group();
  const skin = canvasTex(512, 256, (c) => {
    c.fillStyle = "#d3ab72"; c.fillRect(0, 0, 512, 256);
    for (let k = 0; k < 900; k++) { c.fillStyle = `rgba(${120 + Math.random() * 60},${80 + Math.random() * 40},40,${Math.random() * 0.12})`; c.fillRect(Math.random() * 512, Math.random() * 256, 2 + Math.random() * 6, 1); }
    c.strokeStyle = "rgba(110,72,36,0.35)"; c.lineWidth = 2;
    for (let x = 0; x < 512; x += 9) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 256); c.stroke(); }
    c.fillStyle = "#e2553f"; c.fillRect(0, 196, 512, 22);
    c.fillStyle = "#f2f2ea"; c.fillRect(0, 222, 512, 8);
    c.fillStyle = "#3f8fd6"; c.fillRect(0, 26, 512, 12);
    c.fillStyle = "rgba(240,232,200,0.85)"; c.fillRect(300, 60, 26, 150); c.fillRect(60, 120, 120, 18);
    c.font = "bold 46px 'Comic Sans MS', cursive"; c.fillStyle = "#2e2880"; c.save(); c.translate(400, 150); c.rotate(-Math.PI / 2); c.fillText("FUSÉE 1", -80, 16); c.restore();
    const star = (x: number, y: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 - Math.PI / 2, rr = k % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.fill(); };
    star(70, 70, 22, "#f2b63c"); star(200, 170, 16, "#f2b63c"); star(460, 80, 14, "#ff7aa8");
  });
  skin.wrapS = THREE.RepeatWrapping;
  const card = new THREE.MeshStandardMaterial({ map: skin, roughness: 0.95 }), red = std(0xd9473a, { roughness: 0.75 }), white = std(0xf2f0e8, { roughness: 0.8 }), metal = std(0x9aa0a8, { roughness: 0.35, metalness: 0.7 });
  const prof = [[0, 0.06], [0.1, 0.06], [0.118, 0.1], [0.125, 0.2], [0.126, 0.42], [0.12, 0.6], [0.105, 0.68]].map(([r, y]) => new THREE.Vector2(r, y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), card);
  const noseP = [[0.107, 0], [0.1, 0.06], [0.08, 0.13], [0.05, 0.19], [0.02, 0.23], [0, 0.245]].map(([r, y]) => new THREE.Vector2(r, y));
  const nose = new THREE.Mesh(new THREE.LatheGeometry(noseP, 28), red);
  nose.position.y = 0.675;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), std(0xf2b63c, { roughness: 0.4 }));
  tip.position.y = 0.92;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.008, 6, 28), white);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.678;
  g.add(body, nose, tip, collar);
  const win = new THREE.Mesh(new THREE.SphereGeometry(0.046, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x7cc3e6, roughness: 0.1, metalness: 0.2, emissive: 0x16384a }));
  win.rotation.x = Math.PI / 2;
  win.scale.z = 0.35;
  win.position.set(0, 0.5, 0.122);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.01, 8, 24), metal);
  rim.position.set(0, 0.5, 0.124);
  const glint = new THREE.Mesh(new THREE.CircleGeometry(0.012, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  glint.position.set(-0.015, 0.515, 0.14);
  g.add(win, rim, glint);
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2, rv = new THREE.Mesh(new THREE.SphereGeometry(0.004, 6, 4), metal); rv.position.set(Math.sin(a) * 0.126, 0.32, Math.cos(a) * 0.126); g.add(rv); }
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0); finShape.lineTo(0.1, -0.06); finShape.quadraticCurveTo(0.12, -0.08, 0.11, -0.03); finShape.lineTo(0.03, 0.2); finShape.quadraticCurveTo(0, 0.22, 0, 0.18); finShape.closePath();
  const finG = new THREE.ExtrudeGeometry(finShape, { depth: 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }).translate(0, 0, -0.006);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4, fin = new THREE.Mesh(finG, i % 2 ? red : std(0x3f8fd6, { roughness: 0.75 }));
    fin.scale.set(1.3, 1.2, 1);
    fin.position.set(Math.sin(a) * 0.115, 0.1, Math.cos(a) * 0.115);
    fin.rotation.y = a - Math.PI / 2;
    g.add(fin);
  }
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 0.07, 20, 1, true), metal);
  nozzle.material.side = THREE.DoubleSide;
  nozzle.position.y = 0.03;
  const nozIn = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20), std(0x2a2a30));
  nozIn.rotation.x = Math.PI / 2;
  nozIn.position.y = 0.062;
  g.add(nozzle, nozIn);
  const flame = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.3, 16).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
  const inner = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.18, 12).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xfff0a0, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
  inner.position.y = 0.05;
  flame.add(outer, inner);
  flame.position.y = -0.13;
  flame.visible = false;
  g.add(flame);
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.parent !== flame) o.castShadow = true; });
  g.scale.setScalar(0.65);
  return { g, flame };
}

function beerBottle() {
  const g = new THREE.Group();
  const prof: [number, number][] = [[0, 0], [0.027, 0], [0.03, 0.004], [0.031, 0.012], [0.031, 0.118], [0.029, 0.132], [0.022, 0.148], [0.0135, 0.165], [0.0115, 0.18], [0.0115, 0.208], [0.0135, 0.211], [0.0135, 0.216], [0.01, 0.217], [0, 0.217]];
  const glass = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 28), new THREE.MeshPhysicalMaterial({ color: 0x5a2a08, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.88 }));
  const beer = new THREE.Mesh(new THREE.CylinderGeometry(0.0285, 0.0285, 0.11, 24), new THREE.MeshBasicMaterial({ color: 0x8a4a0c, transparent: true, opacity: 0.55 }));
  beer.position.y = 0.065;
  const lc = document.createElement("canvas");
  lc.width = 256;
  lc.height = 128;
  const lg = lc.getContext("2d")!;
  lg.fillStyle = "#f3e6c4";
  lg.fillRect(0, 0, 256, 128);
  lg.fillStyle = "#c8312a";
  lg.fillRect(0, 10, 256, 14);
  lg.fillRect(0, 104, 256, 14);
  lg.fillStyle = "#1f3f8a";
  lg.font = "bold 44px Georgia, serif";
  lg.textAlign = "center";
  lg.textBaseline = "middle";
  lg.fillText("BRASSE", 64, 66);
  lg.fillText("BRASSE", 192, 66);
  const lt = new THREE.CanvasTexture(lc);
  lt.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.0315, 0.0315, 0.06, 28, 1, true), new THREE.MeshStandardMaterial({ map: lt, roughness: 0.7 }));
  label.position.y = 0.065;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0138, 0.02, 20, 1, true), std(0xd8b04a, { roughness: 0.35, metalness: 0.6 }));
  neck.position.y = 0.19;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0142, 0.0142, 0.007, 16), std(0xc9a030, { roughness: 0.3, metalness: 0.8 }));
  cap.position.y = 0.219;
  g.add(glass, beer, label, neck, cap);
  return g;
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function ovenScene() {
  const g = new THREE.Group();
  const liner = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.66, 0.58), new THREE.MeshBasicMaterial({ color: 0x3b1670, side: THREE.BackSide }));
  g.add(liner);
  const tubeM = new THREE.MeshBasicMaterial({ color: 0xe0c2ff });
  [-0.12, 0.12].forEach((z) => { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 8).rotateZ(Math.PI / 2), tubeM); t.position.set(0, 0.29, z); g.add(t); });
  const uv = new THREE.Color(0x5a2a9a);
  const base = new THREE.Group();
  base.position.y = -0.045;
  g.add(base);
  const towel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.004, 0.24), new THREE.MeshStandardMaterial({ roughness: 1, emissive: uv, emissiveIntensity: 0.25, map: canvasTex(128, 64, (c) => { for (let k = 0; k < 8; k++) { c.fillStyle = k % 2 ? "#fff6e4" : "#e2553f"; c.fillRect(k * 16, 0, 16, 64); } }) }));
  towel.position.y = 0.002;
  base.add(towel);
  const chair = new THREE.Group();
  chair.rotation.y = 0.35;
  base.add(chair);
  const wood = std(0xc98a4a, { roughness: 0.7, emissive: uv, emissiveIntensity: 0.15 });
  const rail = (len: number, x: number, y: number, z: number, rz: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.008, 0.008), wood); m.position.set(x, y, z); m.rotation.z = rz; chair.add(m); };
  [-1, 1].forEach((sd) => {
    rail(0.2, 0.05, 0.03, sd * 0.07, 0);
    rail(0.16, -0.115, 0.07, sd * 0.07, -0.55);
    rail(0.03, 0.14, 0.015, sd * 0.07, Math.PI / 2);
    rail(0.03, -0.04, 0.015, sd * 0.07, Math.PI / 2);
  });
  const fabM = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide, emissive: uv, emissiveIntensity: 0.2, map: canvasTex(64, 128, (c) => { for (let k = 0; k < 6; k++) { c.fillStyle = k % 2 ? "#ffffff" : "#3f8fd6"; c.fillRect(k * 11, 0, 11, 128); } }) });
  const seat = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.14).rotateX(-Math.PI / 2), fabM);
  seat.position.set(0.05, 0.034, 0);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.14).rotateX(-Math.PI / 2), fabM);
  back.rotation.z = -0.55;
  back.position.set(-0.115, 0.074, 0);
  chair.add(seat, back);
  const skinMap = canvasTex(256, 256, (c) => {
    const gr = c.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, "#8a3f10");
    gr.addColorStop(0.3, "#c4691f");
    gr.addColorStop(0.55, "#e39a42");
    gr.addColorStop(1, "#f0c27a");
    c.fillStyle = gr;
    c.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 900; k++) {
      const x = (k * 89.7) % 256, y = (k * 37.3 + (k % 7) * 11) % 256, r = 0.6 + (k % 5) * 0.7;
      c.fillStyle = k % 4 === 0 ? "rgba(255,230,170,0.35)" : k % 4 === 1 ? "rgba(90,30,5,0.35)" : "rgba(150,70,20,0.2)";
      c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    }
    c.strokeStyle = "rgba(90,35,8,0.25)";
    c.lineWidth = 2;
    for (let k = 0; k < 40; k++) { c.beginPath(); const x = (k * 53) % 256, y = (k * 29) % 256; c.moveTo(x, y); c.quadraticCurveTo(x + 8, y + 4, x + 14, y - 2); c.stroke(); }
  });
  const skin = new THREE.MeshPhysicalMaterial({ map: skinMap, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.25, emissive: uv, emissiveIntensity: 0.3 });
  const chick = new THREE.Group();
  chick.position.set(-0.005, 0.085, 0);
  chick.rotation.z = -0.28;
  chair.add(chick);
  const bodyG = new THREE.SphereGeometry(1, 48, 32);
  const pa = bodyG.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pa.count; i++) {
    let x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
    const front = Math.max(0, -x);
    const taper = 1 - 0.32 * front * front;
    y *= taper;
    z *= taper;
    if (y > 0) y *= 1 + 0.22 * Math.exp(-z * z * 9) * (1 - front * 0.5);
    else y *= 0.55;
    z *= 1 + 0.12 * Math.max(0, x);
    pa.setXYZ(i, x * 0.092, y * 0.058, z * 0.07);
  }
  bodyG.computeVertexNormals();
  const body = new THREE.Mesh(bodyG, skin);
  body.castShadow = true;
  chick.add(body);
  const cavity = new THREE.Mesh(new THREE.SphereGeometry(0.018, 16, 10), std(0x6b2a0c, { roughness: 0.8 }));
  cavity.scale.set(0.5, 0.8, 1);
  cavity.position.set(-0.088, 0.004, 0);
  chick.add(cavity);
  const boneM = std(0xf6efe0, { roughness: 0.5 }), frillM = std(0xffffff, { roughness: 0.8, side: THREE.DoubleSide });
  const drumG = new THREE.LatheGeometry([[0, 0], [0.022, 0.004], [0.034, 0.02], [0.036, 0.04], [0.03, 0.06], [0.018, 0.075], [0.01, 0.085], [0.0075, 0.09]].map(([a, b]) => new THREE.Vector2(a, b)), 20);
  [-1, 1].forEach((sd) => {
    const leg = new THREE.Group();
    leg.position.set(0.045, 0.01, sd * 0.042);
    leg.rotation.set(sd * 0.3, 0, -1.05);
    chick.add(leg);
    const drum = new THREE.Mesh(drumG, skin);
    drum.scale.set(1, 1, 0.85);
    leg.add(drum);
    const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0075, 0.03, 10), boneM);
    shank.position.y = 0.1;
    const frill = new THREE.Group();
    for (let k = 0; k < 10; k++) { const fr = new THREE.Mesh(new THREE.PlaneGeometry(0.004, 0.016), frillM); const a = (k / 10) * Math.PI * 2; fr.position.set(Math.cos(a) * 0.009, 0.124, Math.sin(a) * 0.009); fr.rotation.set(Math.sin(a) * 0.4, -a, -Math.cos(a) * 0.4); frill.add(fr); }
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.008, 0.012, 12, 1, true), frillM);
    cup.position.y = 0.114;
    leg.add(shank, cup, frill);
    const wing = new THREE.Group();
    wing.position.set(-0.03, 0.005, sd * 0.062);
    wing.rotation.set(sd * 0.35, sd * 0.2, 0.25);
    chick.add(wing);
    const w1 = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), skin);
    w1.scale.set(0.038, 0.016, 0.02);
    const w2 = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), std(0x8a3f10, { roughness: 0.5, emissive: uv, emissiveIntensity: 0.25 }));
    w2.scale.set(0.02, 0.011, 0.014);
    w2.position.set(0.03, -0.006, sd * 0.004);
    wing.add(w1, w2);
  });
  const twineM = std(0xf3e6c4, { roughness: 1 });
  const twine = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0018, 6, 24), twineM);
  twine.position.set(0.105, 0.075, 0);
  twine.rotation.set(0, Math.PI / 2, 0);
  twine.scale.set(1, 0.6, 1);
  chick.add(twine);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.0016, 6, 40), twineM);
  belt.rotation.y = Math.PI / 2;
  belt.scale.set(1, 0.95, 1);
  belt.position.x = 0.02;
  chick.add(belt);
  const hat = new THREE.Group();
  hat.position.set(-0.07, 0.05, 0);
  hat.rotation.z = 0.35;
  chick.add(hat);
  const straw = std(0xf2d38a, { roughness: 0.9, emissive: uv, emissiveIntensity: 0.2 });
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.052, 0.003, 28), straw);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.024, 20), straw);
  crown.position.y = 0.013;
  const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.0262, 0.0262, 0.006, 20, 1, true), std(0xe2553f, { roughness: 0.6, side: THREE.DoubleSide }));
  ribbon.position.y = 0.006;
  hat.add(brim, crown, ribbon);
  const parsley = std(0x3e8f2a, { roughness: 0.8, emissive: uv, emissiveIntensity: 0.2 });
  for (let k = 0; k < 7; k++) { const pl = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), parsley); pl.position.set(0.14 + (k % 3) * 0.008, 0.008, 0.07 + Math.floor(k / 3) * 0.008); pl.scale.y = 0.5; base.add(pl); }
  const lemon = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.004, 20), std(0xf5e04a, { roughness: 0.4, emissive: uv, emissiveIntensity: 0.25 }));
  lemon.position.set(0.12, 0.007, 0.095);
  base.add(lemon);
  const glassM = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, roughness: 0.05 });
  const cocktail = new THREE.Group();
  cocktail.position.set(-0.14, 0.004, -0.09);
  base.add(cocktail);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.035, 8), glassM);
  stem.position.y = 0.0175;
  const bowl = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.03, 16, 1, true).rotateX(Math.PI), glassM);
  bowl.position.y = 0.05;
  const drink = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.024, 16).rotateX(Math.PI), std(0xff7aa8, { roughness: 0.2, emissive: uv, emissiveIntensity: 0.4 }));
  drink.position.y = 0.047;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.002, 16), glassM);
  const umb = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.01, 8, 1, true), std(0x3f8fd6, { roughness: 0.6, side: THREE.DoubleSide }));
  umb.position.set(0.008, 0.088, 0);
  umb.rotation.z = -0.4;
  const pick = new THREE.Mesh(new THREE.CylinderGeometry(0.0008, 0.0008, 0.05, 4), std(0xc98a4a));
  pick.position.set(0.003, 0.068, 0);
  pick.rotation.z = -0.4;
  cocktail.add(stem, bowl, drink, foot, umb, pick);
  const frame = std(0x111114, { roughness: 0.15 });
  const lens = new THREE.MeshStandardMaterial({ color: 0x1a1030, roughness: 0.05, metalness: 0.6, emissive: new THREE.Color(0xc060ff), emissiveIntensity: 0.25 });
  const glasses = new THREE.Group();
  glasses.position.set(-0.094, 0.026, 0);
  glasses.rotation.y = -Math.PI / 2;
  chick.add(glasses);
  [-1, 1].forEach((sd) => {
    const l = new THREE.Mesh(new THREE.CircleGeometry(0.016, 18), lens);
    l.position.set(sd * 0.02, 0, 0.002);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0025, 6, 20), frame);
    rim.position.set(sd * 0.02, 0, 0.002);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.003, 0.05), frame);
    arm.position.set(sd * 0.036, 0.002, -0.024);
    glasses.add(l, rim, arm);
  });
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.003, 0.003), frame);
  bridge.position.set(0, 0.004, 0.002);
  glasses.add(bridge);
  const lotion = new THREE.Group();
  lotion.position.set(0.13, 0.004, -0.08);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.06, 14), std(0xf5c518, { roughness: 0.4, emissive: uv, emissiveIntensity: 0.2 }));
  tube.position.y = 0.03;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 12), std(0xe2553f, { roughness: 0.4 }));
  lid.position.y = 0.066;
  lotion.add(tube, lid);
  base.add(lotion);
  return { g, spin: chick };
}

function monster() {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const fur = std(0x5b3a8e, { roughness: 1, flatShading: true }), belly = std(0x8a6abf, { roughness: 1 }), horn = std(0xf3e6c4, { roughness: 0.5 }), claw = std(0xf6efe0, { roughness: 0.4 });
  const core = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), fur);
  core.scale.set(0.15, 0.12, 0.13);
  core.position.y = 0.11;
  body.add(core);
  const tufts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 90; k++) {
    const a = k * 2.39996, y = 1 - ((k + 0.5) / 90) * 1.5;
    const r = Math.sqrt(Math.max(0, 1 - y * y)), n = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    if (n.z > 0.55 && n.y < 0.5) continue;
    const c = new THREE.ConeGeometry(0.018, 0.05 + (k % 3) * 0.012, 5).translate(0, 0.025, 0);
    c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UPV, n));
    c.translate(n.x * 0.14, 0.11 + n.y * 0.115, n.z * 0.12);
    tufts.push(c);
  }
  body.add(new THREE.Mesh(mergeGeometries(tufts), fur));
  const tummy = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), belly);
  tummy.scale.set(0.09, 0.075, 0.04);
  tummy.position.set(0, 0.07, 0.1);
  body.add(tummy);
  [-1, 1].forEach((sd) => {
    const h = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.09, 10), horn);
    h.position.set(sd * 0.075, 0.24, 0.01);
    h.rotation.set(0.2, 0, -sd * 0.55);
    body.add(h);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.07, 4, 10), fur);
    arm.position.set(sd * 0.1, 0.06, 0.1);
    arm.rotation.set(1.2, 0, sd * 0.6);
    body.add(arm);
    for (let k = -1; k <= 1; k++) {
      const cl = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.025, 6), claw);
      cl.position.set(sd * 0.055 + k * 0.01, 0.035, 0.16);
      cl.rotation.x = Math.PI / 2;
      body.add(cl);
    }
    const foot = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), fur);
    foot.scale.set(0.04, 0.022, 0.05);
    foot.position.set(sd * 0.08, 0.015, 0.09);
    body.add(foot);
  });
  const sock = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.06, 4, 10), std(0xd9473a, { roughness: 0.9 }));
  sock.position.set(0, 0.045, 0.15);
  sock.rotation.z = Math.PI / 2;
  body.add(sock);
  const tail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.05, -0.1), new THREE.Vector3(0.08, 0.03, -0.18), new THREE.Vector3(0.16, 0.06, -0.14), new THREE.Vector3(0.18, 0.1, -0.06)]), 20, 0.012, 6), fur);
  body.add(tail);
  const glow = new THREE.MeshBasicMaterial({ color: 0xfff6c8 }), iris = new THREE.MeshBasicMaterial({ color: 0x9dff3a }), dark = new THREE.MeshBasicMaterial({ color: 0x0a0a0a }), lid = std(0x4a2d78, { roughness: 1 });
  const eyes = [-1, 1].map((sd) => {
    const e = new THREE.Group();
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.038, 18, 12), glow);
    const ir = new THREE.Mesh(new THREE.CircleGeometry(0.022, 20), iris);
    ir.position.z = 0.036;
    const pu = new THREE.Mesh(new THREE.PlaneGeometry(0.008, 0.03), dark);
    pu.position.z = 0.037;
    const hi = new THREE.Mesh(new THREE.CircleGeometry(0.006, 10), glow);
    hi.position.set(0.01, 0.01, 0.038);
    const brow = new THREE.Mesh(new THREE.SphereGeometry(0.041, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), lid);
    brow.rotation.x = 0.3;
    e.add(white, ir, pu, hi, brow);
    e.position.set(sd * 0.055, 0.16, 0.1);
    e.rotation.z = sd * 0.15;
    body.add(e);
    return e;
  });
  const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.06, 24, Math.PI, Math.PI), dark);
  mouth.position.set(0, 0.11, 0.128);
  mouth.scale.set(1, 0.55, 1);
  body.add(mouth);
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), std(0xe2557a, { roughness: 0.6 }));
  tongue.scale.set(0.022, 0.008, 0.015);
  tongue.position.set(0.01, 0.088, 0.128);
  body.add(tongue);
  const tooth = new THREE.MeshBasicMaterial({ color: 0xffffff });
  [-0.045, -0.025, -0.005, 0.015, 0.035].forEach((x, k) => { const t = new THREE.Mesh(new THREE.ConeGeometry(0.0065, 0.018, 5).rotateX(Math.PI), tooth); t.position.set(x + 0.005, 0.104, 0.132); t.scale.y = k % 2 ? 0.7 : 1; body.add(t); });
  [-0.03, 0.03].forEach((x) => { const t = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.014, 5), tooth); t.position.set(x, 0.082, 0.13); body.add(t); });
  g.visible = false;
  return { g, eyes, body };
}

function panel(w: number, h: number, draw: (g: CanvasRenderingContext2D, W: number, H: number) => void) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  const paint = (f = draw) => { f(c.getContext("2d")!, c.width, c.height); tex.needsUpdate = true; };
  paint();
  return { mesh, paint };
}

const SCREEN = (txt: string, sub: string) => (g: CanvasRenderingContext2D, W: number, H: number) => {
  g.fillStyle = "#08131f";
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#5dff9a";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = 'bold 84px "Courier New", monospace';
  g.fillText(txt, W / 2, H * 0.4);
  g.font = 'bold 44px "Courier New", monospace';
  g.fillStyle = "#ffd23f";
  g.fillText(sub, W / 2, H * 0.78);
};

function whackBoard() {
  const g = new THREE.Group(), BH = BOARD_H;
  const blue = std(0x2f6fd6, { roughness: 0.35 }), dark = std(0x1d3f8a, { roughness: 0.4 }), yellow = std(0xf5c518, { roughness: 0.35 }), black = std(0x15161c, { roughness: 0.5 });
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
  const side = new THREE.Shape([[-0.28, 0], [0.28, 0], [0.28, BH + 0.05], [0.1, BH + 0.09], [-0.12, BH + 0.92], [-0.28, BH + 0.92]].map(([u, v]) => new THREE.Vector2(u, v)));
  const sideG = new THREE.ExtrudeGeometry(side, { depth: 0.024, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.006, bevelSegments: 2 });
  const art = panel(0.34, 0.5, (c, W, H) => {
    c.clearRect(0, 0, W, H);
    c.fillStyle = "#f5c518";
    for (let k = 0; k < 7; k++) { c.beginPath(); const x = (k * 97) % W, y = (k * 151) % H, r = 10 + (k % 3) * 6; for (let a = 0; a < 10; a++) { const rr = a % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos((a * Math.PI) / 5) * rr, y + Math.sin((a * Math.PI) / 5) * rr); } c.fill(); }
    c.fillStyle = "#b9b4ac";
    c.beginPath(); c.ellipse(W * 0.5, H * 0.62, W * 0.28, H * 0.16, 0, 0, 7); c.fill();
    c.beginPath(); c.arc(W * 0.33, H * 0.46, W * 0.11, 0, 7); c.arc(W * 0.67, H * 0.46, W * 0.11, 0, 7); c.fill();
    c.fillStyle = "#f2a5b0";
    c.beginPath(); c.arc(W * 0.33, H * 0.46, W * 0.065, 0, 7); c.arc(W * 0.67, H * 0.46, W * 0.065, 0, 7); c.fill();
    c.fillStyle = "#111";
    c.beginPath(); c.arc(W * 0.42, H * 0.6, 9, 0, 7); c.arc(W * 0.58, H * 0.6, 9, 0, 7); c.fill();
    c.fillStyle = "#f2a5b0";
    c.beginPath(); c.arc(W * 0.5, H * 0.67, 11, 0, 7); c.fill();
    c.fillStyle = "#fff";
    c.font = "900 64px system-ui, sans-serif";
    c.textAlign = "center";
    c.fillText("TAPE!", W / 2, H * 0.9);
  });
  (art.mesh.material as THREE.MeshBasicMaterial).transparent = true;
  [-1, 1].forEach((sd) => {
    const m = new THREE.Mesh(sideG, blue);
    m.rotation.y = -Math.PI / 2;
    m.position.x = sd > 0 ? 0.36 : -0.336;
    g.add(m);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.58), yellow);
    trim.position.set(sd * 0.348, BH + 0.06, 0.0);
    g.add(trim);
    const a = art.mesh.clone();
    a.position.set(sd * 0.367, BH * 0.55, 0.02);
    a.rotation.y = sd * Math.PI / 2;
    g.add(a);
  });
  box(0.66, BH - 0.02, 0.54, blue, 0, (BH - 0.02) / 2, 0);
  const play = panel(0.66, 0.44, (c, W, H) => {
    c.fillStyle = "#16213a";
    c.fillRect(0, 0, W, H);
    c.fillStyle = "rgba(245,197,24,0.25)";
    for (let k = 0; k < 40; k++) { c.beginPath(); c.arc((k * 73) % W, (k * 47) % H, 2 + (k % 3), 0, 7); c.fill(); }
  });
  play.mesh.rotation.x = -Math.PI / 2;
  play.mesh.position.set(0, BH, 0.055);
  g.add(play.mesh);
  box(0.68, 0.03, 0.03, yellow, 0, BH - 0.005, 0.275);
  box(0.66, 0.07, 0.01, black, 0, 0.035, 0.273);
  const door = box(0.2, 0.2, 0.012, black, 0, 0.27, 0.272);
  [-0.045, 0.045].forEach((x) => { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.006), new THREE.MeshBasicMaterial({ color: 0xff5a3a })); sl.position.set(x, 0.03, 0.008); door.add(sl); });
  const prize = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.006), new THREE.MeshBasicMaterial({ color: 0x05070c }));
  prize.position.set(0, -0.06, 0.008);
  door.add(prize);
  box(0.66, 0.86, 0.12, blue, 0, BH + 0.43, -0.22);
  box(0.54, 0.34, 0.02, black, 0, BH + 0.42, -0.155);
  const screen = panel(0.46, 0.26, SCREEN("INSERER", "APPUIE SUR E"));
  screen.mesh.position.set(0, BH + 0.42, -0.144);
  g.add(screen.mesh);
  [-0.17, 0.17].forEach((x) => {
    const sp = new THREE.Mesh(new THREE.CircleGeometry(0.035, 20), black);
    sp.position.set(x, BH + 0.17, -0.159);
    g.add(sp);
    for (let k = 0; k < 3; k++) { const rg = new THREE.Mesh(new THREE.TorusGeometry(0.01 + k * 0.009, 0.002, 4, 18), dark); rg.position.copy(sp.position).setZ(-0.158); g.add(rg); }
  });
  const marquee = panel(0.6, 0.16, (c, W, H) => {
    const gr = c.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, "#ffde5a");
    gr.addColorStop(1, "#f29a1c");
    c.fillStyle = gr;
    c.fillRect(0, 0, W, H);
    c.fillStyle = "#1d3f8a";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "900 92px system-ui, sans-serif";
    c.fillText("TAPE-SOURIS", W / 2, H / 2 + 4);
  });
  marquee.mesh.position.set(0, BH + 0.76, -0.152);
  g.add(marquee.mesh);
  box(0.68, 0.03, 0.14, yellow, 0, BH + 0.875, -0.22);
  const bulbOn = new THREE.MeshBasicMaterial({ color: 0xfff3b0 }), bulbOff = new THREE.MeshBasicMaterial({ color: 0xd9473a });
  const bulbs: THREE.Mesh[] = [];
  for (let k = 0; k < 14; k++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), bulbOn);
    const u = k / 14, top = k < 7;
    b.position.set(-0.28 + ((top ? u : u - 0.5) * 2) * 0.56, BH + (top ? 0.855 : 0.665), -0.148);
    g.add(b);
    bulbs.push(b);
  }
  const holeM = new THREE.MeshBasicMaterial({ color: 0x05070c });
  const holes: THREE.Vector3[] = [];
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Vector3(-0.2 + (i % 3) * 0.2, BH + 0.002, -0.05 + Math.floor(i / 3) * 0.17);
    const h = new THREE.Mesh(new THREE.CircleGeometry(0.052, 24).rotateX(-Math.PI / 2), holeM);
    h.position.copy(p);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.008, 6, 28).rotateX(Math.PI / 2), yellow);
    rim.position.copy(p);
    g.add(h, rim);
    holes.push(p);
  }
  const mice = holes.map((p) => {
    const m = new THREE.Group();
    m.position.copy(p).setY(BH - 0.14);
    g.add(m);
    return { m, p, up: 0, want: 0, until: 0, hit: 0 };
  });
  const hammer = new THREE.Group();
  hammer.rotation.order = "YXZ";
  const A = 1.3, d = new THREE.Vector3(0, Math.cos(A), Math.sin(A));
  const mallet = new THREE.Group();
  mallet.position.copy(d).multiplyScalar(-0.24);
  hammer.add(mallet);
  const headG = new THREE.Group();
  headG.rotation.x = A - Math.PI / 2;
  mallet.add(headG);
  headG.add(new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.1, 16), std(0xd9473a, { roughness: 0.4 })));
  [-1, 1].forEach((sd) => { const cp = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.014, 16), yellow); cp.position.y = sd * 0.052; headG.add(cp); });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.26, 10), std(0xc98a4a));
  handle.position.copy(d).multiplyScalar(0.13);
  handle.rotation.x = A;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.08, 10), black);
  grip.position.copy(d).multiplyScalar(0.22);
  grip.rotation.x = A;
  mallet.add(handle, grip);
  hammer.visible = false;
  g.add(hammer);
  return { g, mice, hammer, screen, bulbs, bulbOn, bulbOff, filled: false };
}

const TW = 640, TH = 420, BAR = 30, GROUND = 382;
type Pipe = { x: number; gap: number; col: string; scored: boolean };
type Flap = { phase: "ready" | "play" | "dead" | "lapse"; y: number; vy: number; pipes: Pipe[]; score: number; best: number; spawn: number; deadAt: number; scroll: number; wing: number };
const CRAYONS = ["#e2553f", "#3f8fd6", "#5cb83a", "#f2b63c", "#8c5ac8", "#ff7aa8"];
function newFlap(best = 0): Flap {
  return { phase: "ready", y: 200, vy: 0, pipes: [], score: 0, best, spawn: 0.6, deadAt: 0, scroll: 0, wing: 0 };
}
function flapStep(f: Flap, dt: number, bot: boolean) {
  f.wing += dt * 14;
  if (f.phase === "ready") { f.y = 200 + Math.sin(f.wing * 0.35) * 8; f.scroll += dt * 70; return ""; }
  if (f.phase === "dead") { f.vy += 1400 * dt; f.y = Math.min(GROUND - 14, f.y + f.vy * dt); return ""; }
  let ev = "";
  if (bot) {
    const nx = f.pipes.find((p) => p.x + 54 > 120);
    const target = nx ? nx.gap + 22 : 210;
    if (f.y > target && f.vy > -60) f.vy = -330;
  }
  f.vy += 1100 * dt;
  f.y += f.vy * dt;
  f.scroll += dt * 160;
  f.spawn -= dt;
  if (f.spawn <= 0) {
    f.spawn = 1.45;
    f.pipes.push({ x: TW + 10, gap: BAR + 70 + Math.random() * (GROUND - BAR - 140 - 135), col: CRAYONS[Math.floor(Math.random() * CRAYONS.length)], scored: false });
  }
  for (const p of f.pipes) {
    p.x -= 160 * dt;
    if (!p.scored && p.x + 54 < 150) { p.scored = true; f.score++; ev = "score"; }
  }
  f.pipes = f.pipes.filter((p) => p.x > -70);
  const hitPipe = f.pipes.some((p) => p.x < 150 + 13 && p.x + 54 > 150 - 13 && (f.y - 12 < p.gap || f.y + 12 > p.gap + 135));
  if (!bot && (hitPipe || f.y > GROUND - 14 || f.y < BAR + 8)) {
    f.phase = "dead";
    f.vy = -200;
    f.best = Math.max(f.best, f.score);
    return "dead";
  }
  if (bot) f.y = Math.min(GROUND - 16, Math.max(BAR + 12, f.y));
  return ev;
}
const U = 0.01, X3 = (px: number) => (px - TW / 2) * U, Y3 = (py: number) => (TH / 2 - py) * U;
function lam(color: number, o: THREE.MeshLambertMaterialParameters = {}) { return new THREE.MeshLambertMaterial({ color, ...o }); }
type Crayon = { g: THREE.Group; body: THREE.Mesh; wood: THREE.Mesh; lead: THREE.Mesh; b1: THREE.Mesh; b2: THREE.Mesh };
function flapWorld() {
  const s = new THREE.Scene();
  const sky = canvasTex(4, 256, (g) => { const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, "#5cbcff"); gr.addColorStop(1, "#d8f4ff"); g.fillStyle = gr; g.fillRect(0, 0, 4, 256); });
  s.background = sky;
  s.add(new THREE.HemisphereLight(0xffffff, 0x8ab070, 1.6));
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.2);
  sun.position.set(-2, 4, 5);
  s.add(sun);
  const cam = new THREE.PerspectiveCamera(40, TW / TH, 0.1, 50);
  cam.position.set(-1.1, 0.8, 6);
  cam.lookAt(-0.15, 0.05, 0);
  const cols = CRAYONS.map((c) => lam(new THREE.Color(c).getHex()));
  const woodM = lam(0xf2d3a2), bandM = lam(0x1d1d1d);
  const bodyG = new THREE.CylinderGeometry(0.27, 0.27, 1, 6), tipG = new THREE.ConeGeometry(0.27, 1, 6), leadG = new THREE.ConeGeometry(0.08, 0.1, 6), bandG = new THREE.CylinderGeometry(0.275, 0.275, 0.04, 6);
  const crayons: Crayon[] = [];
  for (let i = 0; i < 12; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(bodyG, cols[0]), wood = new THREE.Mesh(tipG, woodM), lead = new THREE.Mesh(leadG, cols[0]), b1 = new THREE.Mesh(bandG, bandM), b2 = new THREE.Mesh(bandG, bandM);
    wood.scale.y = 0.26;
    g.add(body, wood, lead, b1, b2);
    g.visible = false;
    s.add(g);
    crayons.push({ g, body, wood, lead, b1, b2 });
  }
  const ground = new THREE.Mesh(new THREE.BoxGeometry(14, (TH - GROUND) * U + 0.6, 9), lam(0xc98a4a));
  ground.position.set(0, Y3(GROUND) - ((TH - GROUND) * U + 0.6) / 2 - 0.1, -1.5);
  const grass = new THREE.Mesh(new THREE.BoxGeometry(14, 0.1, 9.02), lam(0x5cb83a));
  grass.position.set(0, Y3(GROUND) - 0.05, -1.5);
  s.add(ground, grass);
  const hillM = lam(0x8fcf62), hills: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const h = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), i % 2 ? hillM : lam(0x7cc052));
    h.scale.set(1.1 + (i % 3) * 0.3, 0.7 + (i % 2) * 0.3, 0.6);
    h.userData.x = i * 1.9;
    hills.push(h);
    s.add(h);
  }
  const cloudM = lam(0xffffff, { emissive: 0x6a7a90 }), clouds: THREE.Group[] = [];
  for (let i = 0; i < 5; i++) {
    const c = new THREE.Group();
    [[0, 0, 0.3], [0.32, 0.1, 0.36], [0.66, 0, 0.26], [0.33, -0.08, 0.3]].forEach(([x, y, r]) => { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), cloudM); b.position.set(x, y, 0); c.add(b); });
    c.userData.x = i * 2.3;
    c.userData.y = 1.2 + (i % 3) * 0.45;
    clouds.push(c);
    s.add(c);
  }
  const bird = new THREE.Group(), yel = lam(0xffd23f), ora = lam(0xffb43a), blue = lam(0x3f8fd6);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), yel);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), lam(0xfff3b0));
  belly.position.set(0.04, -0.06, 0.07);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.13, 10), lam(0xff8a2a));
  beak.rotation.z = -Math.PI / 2;
  beak.position.set(0.2, -0.02, 0);
  const eyes: THREE.Mesh[] = [];
  [0.075, -0.075].forEach((z) => {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 10), lam(0xffffff));
    e.position.set(0.1, 0.06, z);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), lam(0x111111));
    p.position.set(0.045, 0, z > 0 ? 0.015 : -0.015);
    e.add(p);
    eyes.push(p);
    bird.add(e);
  });
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), blue);
  cap.position.set(-0.01, 0.06, 0);
  cap.rotation.z = 0.25;
  const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 16, 1, false, 0, Math.PI), blue);
  visor.position.set(0.1, 0.1, 0);
  visor.rotation.y = Math.PI / 2;
  const wings: THREE.Group[] = [];
  [1, -1].forEach((sd) => {
    const pv = new THREE.Group();
    pv.position.set(-0.03, 0.02, 0.15 * sd);
    const wg = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), ora);
    wg.scale.set(1, 0.35, 0.7);
    wg.position.set(-0.04, 0, 0.05 * sd);
    pv.add(wg);
    pv.userData.sd = sd;
    wings.push(pv);
    bird.add(pv);
  });
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.12, 8), ora);
  tail.rotation.z = Math.PI / 2 + 0.4;
  tail.position.set(-0.19, 0.03, 0);
  bird.add(body, belly, beak, cap, visor, tail);
  bird.position.set(X3(150), 0, 0);
  bird.scale.setScalar(1.6);
  s.add(bird);
  const rt = new THREE.WebGLRenderTarget(TW, TH, { samples: 4 });
  return { s, cam, rt, crayons, cols, hills, clouds, bird, wings, eyes };
}
type FlapWorld = ReturnType<typeof flapWorld>;
function setCrayon(c: Crayon, px: number, y0: number, y1: number, tipDown: boolean, mat: THREE.Material) {
  const tip = 26 * U, top = Y3(y0), bot = Y3(y1), len = top - bot, x = X3(px + 27);
  c.g.visible = true;
  c.body.material = mat;
  c.lead.material = mat;
  const bl = len - tip;
  if (tipDown) {
    c.body.scale.y = bl; c.body.position.set(x, top - bl / 2, 0);
    c.wood.rotation.z = Math.PI; c.wood.position.set(x, bot + tip / 2, 0);
    c.lead.rotation.z = Math.PI; c.lead.position.set(x, bot + 0.05, 0);
    c.b1.position.set(x, bot + tip + 0.14, 0); c.b2.position.set(x, bot + tip + 0.22, 0);
  } else {
    c.body.scale.y = bl; c.body.position.set(x, bot + bl / 2, 0);
    c.wood.rotation.z = 0; c.wood.position.set(x, top - tip / 2, 0);
    c.lead.rotation.z = 0; c.lead.position.set(x, top - 0.05, 0);
    c.b1.position.set(x, top - tip - 0.14, 0); c.b2.position.set(x, top - tip - 0.22, 0);
  }
}
function renderFlap(gl: THREE.WebGLRenderer, wd: FlapWorld, f: Flap) {
  let i = 0;
  for (const p of f.pipes) {
    if (i + 1 >= wd.crayons.length) break;
    const m = wd.cols[CRAYONS.indexOf(p.col)] ?? wd.cols[0];
    setCrayon(wd.crayons[i++], p.x, BAR - 40, p.gap, true, m);
    setCrayon(wd.crayons[i++], p.x, p.gap + 135, GROUND + 30, false, m);
  }
  for (; i < wd.crayons.length; i++) wd.crayons[i].g.visible = false;
  const wrap = (v: number, span: number) => ((v % span) + span) % span - span / 2;
  wd.hills.forEach((h) => h.position.set(wrap(h.userData.x - f.scroll * U * 0.5, 13.3), Y3(GROUND) - 0.1, -2.6));
  wd.clouds.forEach((c) => c.position.set(wrap(c.userData.x - f.scroll * U * 0.25, 11.5), c.userData.y, -4));
  wd.bird.position.y = Y3(f.y);
  wd.bird.rotation.z = -Math.max(-0.5, Math.min(1.2, f.vy / 600));
  wd.wings.forEach((wg) => { wg.rotation.x = Math.sin(f.wing) * 0.7 * wg.userData.sd; });
  wd.eyes.forEach((e) => e.scale.setScalar(f.phase === "dead" ? 0.5 : 1));
  const prev = gl.getRenderTarget();
  gl.setRenderTarget(wd.rt);
  gl.clear(true, true, false);
  gl.render(wd.s, wd.cam);
  gl.setRenderTarget(prev);
}
function drawFlap(c: CanvasRenderingContext2D, f: Flap, clock: string, lapse: number) {
  c.clearRect(0, 0, TW, TH);
  c.textAlign = "center";
  c.lineJoin = "round";
  const big = (txt: string, y: number, size: number, x = TW / 2) => { c.font = `900 ${size}px system-ui, sans-serif`; c.lineWidth = size / 6; c.strokeStyle = "#2e2880"; c.strokeText(txt, x, y); c.fillStyle = "#fff"; c.fillText(txt, x, y); };
  if (lapse < 0) {
    if (f.phase !== "ready") big(String(f.score), BAR + 62, 52);
    if (f.phase === "ready") { big("PIOU-PIOU", 150, 64); big("CLIQUE POUR VOLER", 300, 30); }
    if (f.phase === "dead") { big("PERDU !", 180, 64); big(`RECORD ${f.best}`, 240, 28); }
  } else big(String(f.score), BAR + 62, 52);
  c.fillStyle = "#0d0d12";
  c.fillRect(0, 0, TW, BAR);
  c.fillStyle = "#fff";
  c.font = "700 22px system-ui, sans-serif";
  c.textBaseline = "middle";
  c.fillText(clock, TW / 2, BAR / 2 + 1);
  c.textAlign = "left";
  c.fillText("Wi-Fi", 14, BAR / 2 + 1);
  c.strokeStyle = "#fff";
  c.lineWidth = 2;
  c.strokeRect(TW - 56, 9, 34, 14);
  c.fillRect(TW - 21, 13, 3, 6);
  c.fillStyle = "#5dff9a";
  c.fillRect(TW - 53, 12, 22, 8);
  c.textBaseline = "alphabetic";
}
function tabletModel() {
  const g = new THREE.Group();
  const bump = new THREE.Mesh(new RoundedBoxGeometry(0.262, 0.014, 0.182, 3, 0.012), std(0xf29a1c, { roughness: 0.75 }));
  bump.position.y = 0.007;
  const glass = new THREE.Mesh(new RoundedBoxGeometry(0.246, 0.004, 0.166, 2, 0.006), std(0x101015, { roughness: 0.15 }));
  glass.position.y = 0.0135;
  const cv = document.createElement("canvas");
  cv.width = TW;
  cv.height = TH;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const wd = flapWorld();
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.232, 0.152).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: wd.rt.texture, toneMapped: false }));
  screen.position.y = 0.0158;
  const hud = new THREE.Mesh(new THREE.PlaneGeometry(0.232, 0.152).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, transparent: true }));
  hud.position.y = 0.0162;
  const cam = new THREE.Mesh(new THREE.CircleGeometry(0.0025, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2a2a35 }));
  cam.position.set(0, 0.0157, -0.0795);
  g.add(bump, glass, screen, hud, cam);
  return { g, ctx: cv.getContext("2d")!, tex, wd, f: newFlap() };
}

export default function Extras() {
  const { scene, camera, gl } = useThree();
  const w = useMemo(() => {
    const path = track(), car = toyCar(), rk = rocket(), beer = beerBottle(), ov = ovenScene(), mo = monster(), wb = whackBoard(), tab = tabletModel();
    tab.g.position.copy(TABLET);
    tab.g.rotation.y = 0.18;
    path.getPointAt(0.5, car.g.position);
    car.g.rotation.y = Math.atan2(-path.getTangentAt(0.5).z, path.getTangentAt(0.5).x);
    rk.g.position.copy(ROCKET0);
    beer.position.copy(BEER);
    const hudBeer = beerBottle(), hud = new THREE.Scene(), hudCam = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
    hud.add(hudBeer, new THREE.AmbientLight(0xffffff, 1.6));
    const hl = new THREE.DirectionalLight(0xffffff, 2.5);
    hl.position.set(0.3, 1, 0.6);
    hud.add(hl);
    ov.g.position.copy(OVEN);
    mo.g.position.copy(MONSTER);
    wb.g.position.copy(BOARD);
    wb.g.rotation.y = Math.PI;
    const root = new THREE.Group();
    root.add(car.g, rk.g, beer, ov.g, mo.g, wb.g, tab.g);
    return { root, path, car, rk, beer, hudBeer, hud, hudCam, ov, mo, wb, tab, proxy: null as THREE.Object3D | null, ray: new THREE.Raycaster(), ndc: new THREE.Vector2(), v: new THREE.Vector3(), v2: new THREE.Vector3(), e: new THREE.Euler(0, 0, 0, "YXZ"), q: new THREE.Quaternion() };
  }, []);
  const st = useRef({
    aim: "" as Aim,
    carT: -1, carU: 0.5, carD: 0, rkVy: 0, drankAt: -1, duckAt: -1, duck: null as THREE.Object3D | null, duckS: new THREE.Vector3(1, 1, 1),
    peekGrowl: false, fridge0: NaN,
    tb: { on: false, lapsed: false, lapse: -1, t: 0, placed: false, min: -1, alarm: false, draw: 0, fov: 70, camP: new THREE.Vector3(), camQ: new THREE.Quaternion(), a: new THREE.Vector3(), b: new THREE.Vector3() },
    drip: 4,
    wk: { on: false, scr: "", t: 0, score: 0, next: 0, end: -1, swing: -1, shake: 0, fov: 70, camP: new THREE.Vector3(), camQ: new THREE.Quaternion(), aim: new THREE.Vector3() },
  });
  const wbHighlighted = useRef(false);
  const fillWhackMice = () => {
    if (w.wb.filled || !game.miceModel) return;
    w.wb.filled = true;
    w.wb.mice.forEach((m) => { const c = game.miceModel!.clone(true), form = game.musophobia ? "cursor" : "mouse"; c.visible = true; c.position.set(0, 0, 0); c.rotation.set(game.musophobia ? -0.04 : -0.25, 0, 0); c.scale.setScalar(1.35); c.userData.musophobiaWhack = true; c.traverse((o) => { if (o.userData.musophobiaForm) { o.visible = o.userData.musophobiaForm === form; if (o.userData.musophobiaForm === "cursor") o.rotation.x = Math.PI / 2; } o.castShadow = false; }); if (wbHighlighted.current) c.traverse((o) => { if (o.userData.musophobiaForm === "mouse") game.highlight?.(o); }); m.m.add(c); });
  };

  useEffect(() => {
    scene.add(w.root);
    fillWhackMice();
    [w.car.g, w.rk.g, w.beer, w.tab.g].forEach((o) => game.highlight?.(o));
    const mice = new Set<THREE.Object3D>(w.wb.mice.map((m) => m.m));
    w.wb.g.children.forEach((o) => {
      if (mice.has(o)) o.traverse((child) => { if (child.userData.musophobiaForm === "mouse") game.highlight?.(child); });
      else game.highlight?.(o);
    });
    wbHighlighted.current = true;
    w.root.traverse((o) => { o.userData.wasVisible = o.visible; o.visible = true; });
    if (game.miceModel) {
      w.wb.filled = true;
      w.wb.mice.forEach((m) => { const c = game.miceModel!.clone(true), form = game.musophobia ? "cursor" : "mouse"; c.visible = true; c.position.set(0, 0, 0); c.rotation.set(game.musophobia ? -0.04 : -0.25, 0, 0); c.scale.setScalar(1.35); c.traverse((o) => { if (o.userData.musophobiaForm) { o.visible = o.userData.musophobiaForm === form; if (o.userData.musophobiaForm === "cursor") o.rotation.x = Math.PI / 2; } o.castShadow = false; }); game.highlight?.(c); m.m.add(c); });
    }
    gl.compile(w.root, camera, scene);
    w.tab.wd.crayons.forEach((c) => { c.g.visible = true; });
    gl.compile(w.tab.wd.s, w.tab.wd.cam);
    renderFlap(gl, w.tab.wd, w.tab.f);
    w.root.traverse((o) => { o.visible = o.userData.wasVisible; });
    w.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(w.wb.g);
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(...box.getSize(new THREE.Vector3()).toArray()), new THREE.MeshBasicMaterial({ visible: false }));
    box.getCenter(proxy.position);
    proxy.updateMatrixWorld(true);
    scene.add(proxy);
    game.colliders.push(proxy);
    w.proxy = proxy;
    game.boxes.push(box);
    return () => {
      scene.remove(w.root, proxy);
      const i = game.colliders.indexOf(proxy);
      if (i >= 0) { game.colliders.splice(i, 1); game.boxes.splice(i, 1); }
    };
  }, [scene, camera, gl, w]);

  useEffect(() => {
    const r = st.current, el = gl.domElement;
    const stopWhack = () => {
      const k = r.wk;
      if (!k.on) return;
      k.on = false;
      w.wb.hammer.visible = false;
      w.wb.mice.forEach((m) => { m.want = 0; });
      w.wb.screen.paint(SCREEN("INSERER", "APPUIE SUR E"));
      camera.position.copy(k.camP);
      camera.quaternion.copy(k.camQ);
      (camera as THREE.PerspectiveCamera).fov = k.fov;
      (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
      el.style.cursor = "";
      game.mini = "";
      game.help = [];
      game.resume = true;
      game.lock();
    };
    const stopTablet = () => {
      const tb = r.tb;
      if (!tb.on || game.mini === "lapse") return;
      tb.on = false;
      tb.lapse = -1;
      camera.position.copy(tb.camP);
      camera.quaternion.copy(tb.camQ);
      const pc = camera as THREE.PerspectiveCamera;
      pc.fov = tb.fov;
      pc.updateProjectionMatrix();
      w.tab.f = newFlap(w.tab.f.best);
      el.style.cursor = "";
      game.mini = "";
      game.help = [];
      game.resume = true;
      game.lock();
    };
    const flapIn = () => {
      if (game.mini !== "tablet") return;
      const f = w.tab.f;
      if (f.phase === "ready") f.phase = "play";
      if (f.phase !== "play") return;
      f.vy = -330;
      sfx("combat/whoosh", 0.15, 2.2);
    };
    const act = () => {
      if (game.fly) {
        game.fly = false;
        sfx("pas/atterrissage", 0.5);
        loop("objet/fusee_decollage").set(0);
        return;
      }
      const a = r.aim, now = performance.now() / 1000;
      if (a === "car" && r.carT === -1) { r.carT = -0.45; r.carD = 0; game.squat = performance.now() + 1700; }
      if (a === "rocket") { game.fly = true; r.rkVy = 0; sfx("objet/fusee_decollage", 0.5, 1.2, 0, 2.5); }
      if (a === "beer") { w.beer.visible = false; r.drankAt = now; sfx("objet/boire_gorgees", 0.8); }
      if (a === "duck") { r.duckAt = now; squeak(0.9); }
      if (a === "tablet") {
        const tb = r.tb;
        Object.assign(tb, { on: true, t: 0, lapse: -1, alarm: false, fov: (camera as THREE.PerspectiveCamera).fov });
        tb.camP.copy(camera.position);
        tb.camQ.copy(camera.quaternion);
        w.tab.f = newFlap(w.tab.f.best);
        game.mini = "tablet";
        document.exitPointerLock();
        el.style.cursor = "none";
        sfx("objet/bip_montre", 0.4, 1.3);
      }
      if (a === "whack") {
        const k = r.wk;
        Object.assign(k, { on: true, scr: "", t: 0, score: 0, next: 0.6, end: -1, swing: -1 });
        k.camP.copy(camera.position);
        k.camQ.copy(camera.quaternion);
        k.fov = (camera as THREE.PerspectiveCamera).fov;
        game.mini = "whack";
        document.exitPointerLock();
        el.style.cursor = "none";
        w.wb.hammer.visible = true;
      }
    };
    const kd = (e: KeyboardEvent) => {
      if (r.wk.on && e.code === "Escape") { e.preventDefault(); stopWhack(); return; }
      if (r.tb.on) {
        if (e.code === "Escape") { e.preventDefault(); stopTablet(); }
        if (e.code === "Space" && !e.repeat) { e.preventDefault(); flapIn(); }
        return;
      }
      if (e.code !== binds.interact || e.repeat || !game.locked || game.mini || game.cine) return;
      if (game.fly || r.aim) act();
    };
    const md = (e: MouseEvent) => {
      if (e.button !== 0) return;
      if (r.tb.on) { flapIn(); return; }
      const k = r.wk;
      if (k.on && k.end < 0) {
        k.swing = 0;
        const b = el.getBoundingClientRect();
        w.ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
        w.ray.setFromCamera(w.ndc, camera);
        const hit = w.ray.intersectObjects(w.wb.mice.filter((m) => m.up > 0.45 && !m.hit).map((m) => m.m), true)[0];
        const m = hit && w.wb.mice.find((q) => { let o: THREE.Object3D | null = hit.object; while (o && o !== q.m) o = o.parent; return !!o; });
        if (m) { m.hit = k.t; m.want = 0; k.score++; k.shake = 1; sfx("objet/marteau_coup", 1, 0.85 + Math.random() * 0.1); sfx("objet/marteau_coup", 0.8, 0.55, 900); mouseSqueak(1); }
        else { k.shake = 0.6; sfx("objet/marteau_coup", 0.8, 0.7); sfx("objet/marteau_coup", 0.6, 0.5, 700); }
        return;
      }
      if (game.locked && !game.mini && !game.cine && r.aim) act();
    };
    const mv = (e: PointerEvent) => {
      if (!r.wk.on) return;
      const b = el.getBoundingClientRect();
      w.ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    };
    window.addEventListener("keydown", kd, true);
    window.addEventListener("whack-exit", stopWhack);
    window.addEventListener("whack-exit", stopTablet);
    el.addEventListener("mousedown", md);
    window.addEventListener("pointermove", mv);
    return () => { window.removeEventListener("keydown", kd, true); window.removeEventListener("whack-exit", stopWhack); window.removeEventListener("whack-exit", stopTablet); el.removeEventListener("mousedown", md); window.removeEventListener("pointermove", mv); };
  }, [camera, gl, w]);

  useFrame((state, delta) => {
    const r = st.current, dt = Math.min(delta, 0.05), now = performance.now() / 1000, t = state.clock.elapsedTime;
    if (!r.duck) {
      r.duck = scene.getObjectByName("rubber_duck_toy") ?? null;
      if (r.duck) game.highlight?.(r.duck);
    }
    if (Number.isNaN(r.fridge0) && game.fridge) { r.fridge0 = game.fridge.low.rotation.y; }
    const wb = w.wb;
    const blink = Math.floor(t * (r.wk.on ? 6 : 2)) % 2;
    wb.bulbs.forEach((b, i) => { b.material = (i + blink) % 2 ? wb.bulbOn : wb.bulbOff; });

    w.ov.spin.position.y = 0.085 + Math.sin(t * 1.3) * 0.002;
    (w.ov.g.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.color.setHSL(0.76, 0.65, 0.24 + Math.sin(t * 2.2) * 0.03);

    if (r.carT !== -1) {
      const t0 = r.carT;
      r.carT += dt;
      if (t0 < 0 && r.carT >= 0) sfx("objet/petite_voiture_roues", 0.6, 1.1, 0, 2.1);
      const L = w.path.getLength(), tc = Math.max(0, r.carT), sp = r.carT < 0 ? 0 : 0.85 * (1 - THREE.MathUtils.smoothstep(tc, 1.3, 2));
      r.carD += sp * dt;
      const u = (r.carU + r.carD / L) % 1;
      w.path.getPointAt(u, w.car.g.position);
      const tan = w.path.getTangentAt(u, w.v);
      w.car.g.rotation.y = Math.atan2(-tan.z, tan.x);
      w.car.wheels.forEach((wh) => { wh.rotation.z -= dt * sp / 0.016; });
      if (r.carT >= 2) { r.carT = -1; r.carU = u; }
    }

    if (r.drankAt >= 0) {
      const k = now - r.drankAt;
      game.drunk = k < 3 ? k / 3 : k < 50 ? 1 : Math.max(0, 1 - (k - 50) / 10);
      game.drunkLeft = Math.max(0, DRUNK - k);
      if (k > DRUNK) { r.drankAt = -1; game.drunk = 0; game.drunkLeft = 0; }
    }

    if (r.duck) {
      const k = now - r.duckAt;
      if (r.duckAt >= 0 && k < 0.5) { const sq = Math.sin(Math.min(1, k / 0.18) * Math.PI) * 0.3 + (k > 0.22 ? Math.sin(Math.min(1, (k - 0.22) / 0.18) * Math.PI) * 0.3 : 0); r.duck.scale.set(r.duckS.x * (1 + sq * 0.5), r.duckS.y * (1 - sq), r.duckS.z * (1 + sq * 0.5)); }
      else if (r.duckAt >= 0) { r.duck.scale.copy(r.duckS); r.duckAt = -1; }
      else r.duckS.copy(r.duck.scale);
    }

    const peeking = game.peek && game.peekPos.distanceTo(BED) < 1.4;
    const pt = now - game.peekStart / 1000;
    w.mo.g.visible = peeking && pt > 0.7;
    if (w.mo.g.visible) {
      w.mo.g.rotation.y = Math.atan2(camera.position.x - MONSTER.x, camera.position.z - MONSTER.z);
      w.mo.body.position.y = Math.sin(t * 3) * 0.004;
      w.mo.body.scale.set(1, 1 + Math.sin(t * 3) * 0.02, 1);
      const s = ease((pt - 0.7) / 0.3);
      w.mo.g.scale.setScalar(0.6 + s * 0.4);
      const blink = t % 2.6 < 0.12 ? 0.1 : 1;
      w.mo.eyes.forEach((e, i) => { e.scale.set(1, blink, 1); e.rotation.y = Math.sin(t * 1.7 + i) * 0.25; });
      if (!r.peekGrowl) { r.peekGrowl = true; sfx("ambiance/alien", 0.6, 0.35, 700); }
    }
    if (!game.peek) r.peekGrowl = false;

    const rk = w.rk;
    if (game.fly) {
      w.e.setFromQuaternion(camera.quaternion, "YXZ");
      const fx = -Math.sin(w.e.y), fz = -Math.cos(w.e.y);
      r.rkVy += ((game.feet.y - (rk.g.userData.ly ?? game.feet.y)) / Math.max(dt, 1e-3) - r.rkVy) * Math.min(1, dt * 6);
      rk.g.userData.ly = game.feet.y;
      rk.g.position.set(game.feet.x + fx * 0.12, game.feet.y + 0.36, game.feet.z + fz * 0.12).addScaledVector(w.v.set(-fx, 0, -fz), 0.3);
      w.v2.set(fx, THREE.MathUtils.clamp(r.rkVy * 0.25, -0.4, 0.4) + 0.05, fz).normalize();
      w.q.setFromUnitVectors(UPV, w.v2);
      rk.g.quaternion.slerp(w.q, Math.min(1, dt * 8));
      rk.flame.visible = true;
      rk.flame.scale.set(1, 0.8 + Math.random() * 0.5, 1);
      loop("objet/fusee_decollage").set(0.5);
      if (!game.help.length) game.help = [
        { icons: ["/ui/souris-neutre.svg"], text: "Diriger" },
        { icons: [keyIcon("KeyW") ?? "cap:Z", keyIcon("KeyS") ?? "cap:S"], text: "Accélérer / freiner" },
        { icons: [keyIcon(binds.jump) ?? `cap:${keyLabel(binds.jump)}`], text: "Monter" },
        { icons: [keyIcon(binds.crouch) ?? `cap:${keyLabel(binds.crouch)}`], text: "Descendre" },
        { icons: [keyIcon(binds.interact) ?? `cap:${keyLabel(binds.interact)}`], text: "Atterrir" },
      ];
    } else if (rk.flame.visible) {
      rk.flame.visible = false;
      rk.g.userData.ly = undefined;
      w.e.setFromQuaternion(camera.quaternion, "YXZ");
      const p = w.v.set(game.feet.x - Math.sin(w.e.y) * 0.45, game.feet.y + 1, game.feet.z - Math.cos(w.e.y) * 0.45);
      w.ray.set(p, w.v2.set(0, -1, 0));
      w.ray.far = 5;
      const floor = w.ray.intersectObjects(game.colliders, false)[0];
      rk.g.position.set(p.x, floor ? floor.point.y : game.feet.y, p.z);
      rk.g.quaternion.identity();
      loop("objet/fusee_decollage").set(0);
      if (!r.wk.on) game.help = [];
    }

    const tb = r.tb, tab = w.tab;
    if (!tb.placed && game.started) {
      tb.placed = true;
      w.ray.set(w.v.set(TABLET.x, 1.6, TABLET.z), w.v2.set(0, -1, 0));
      w.ray.far = 2;
      w.ray.camera = camera;
      w.ray.layers.enableAll();
      const hit = w.ray.intersectObjects(scene.children, true).find((h) => {
        for (let o: THREE.Object3D | null = h.object; o; o = o.parent) if (o === w.root || !o.visible) return false;
        const m = (h.object as THREE.Mesh).material as THREE.Material;
        return !!m && m.visible !== false;
      });
      if (hit) tab.g.position.y = hit.point.y + 0.002;
    }
    const clock = () => `17:${String(Math.min(15, Math.floor((900 - game.timeLeft) / 60))).padStart(2, "0")}`;
    if (tb.on) {
      tb.t += dt;
      const f = tab.f;
      if (tb.lapse < 0) {
        const ev = flapStep(f, dt, false);
        if (ev === "score") sfx("objet/bip_montre", 0.25, 1.6);
        if (ev === "dead") { sfx("objet/marteau_coup", 0.45, 1.5); f.deadAt = tb.t; }
        if (f.phase === "dead" && tb.t - f.deadAt > 1.1) {
          if (!tb.lapsed) {
            tb.lapsed = true;
            tb.lapse = 0;
            tb.min = -1;
            tab.f = newFlap(f.best);
            tab.f.phase = "play";
            game.mini = "lapse";
          } else tab.f = newFlap(f.best);
        }
        game.help = game.mini === "tablet" ? TABLET_HELP : [];
      } else {
        tb.lapse += dt;
        const x = Math.min(1, tb.lapse / LAPSE), sp = tb.lapse < LAPSE ? 1 + 23 * x * x : 1;
        for (let k2 = 0; k2 < Math.floor(sp); k2++) flapStep(tab.f, dt, true);
        flapStep(tab.f, dt * (sp % 1), true);
        if (tb.lapse < LAPSE) game.timeLeft = Math.max(1, game.timeLeft - (120 / (LAPSE * 8.67)) * sp * dt);
        const mm = Math.floor((900 - game.timeLeft) / 60);
        if (mm !== tb.min) { if (tb.min >= 0) sfx("objet/bip_montre", 0.35, 1.1); tb.min = mm; }
        if (tb.lapse > LAPSE && !tb.alarm) { tb.alarm = true; sfx("objet/alarme_montre", 0.5, 1, 0, 1.6); }
        game.help = [];
        if (tb.lapse > LAPSE + 1.8) { game.mini = "tablet"; window.dispatchEvent(new Event("whack-exit")); }
      }
      tab.g.updateMatrixWorld();
      tab.g.localToWorld(camera.position.copy(PLAY_CAM));
      camera.lookAt(tab.g.localToWorld(tb.a.copy(SCREEN_C)));
      const pc = camera as THREE.PerspectiveCamera;
      pc.fov = tb.fov;
      pc.updateProjectionMatrix();
      camera.updateMatrixWorld();
      renderFlap(gl, tab.wd, tab.f);
      drawFlap(tab.ctx, tab.f, clock(), tb.lapse);
      tab.tex.needsUpdate = true;
      return;
    }
    tb.draw -= dt;
    if (tb.draw <= 0) {
      tb.draw = 1;
      flapStep(tab.f, 0.016, false);
      renderFlap(gl, tab.wd, tab.f);
      drawFlap(tab.ctx, tab.f, clock(), -1);
      tab.tex.needsUpdate = true;
    }
    r.drip -= dt;
    if (r.drip <= 0) {
      r.drip = 3 + Math.random() * 7;
      if (game.feet.y < -1.2 && game.started && !game.mini && !game.cine) {
        const v = 0.18 + Math.random() * 0.25, rate = 0.85 + Math.random() * 0.4;
        sfx("objet/goutte_eau", v, rate, 2500, 0.8);
        if (Math.random() < 0.4) setTimeout(() => sfx("objet/goutte_eau", v * 0.6, rate * 1.1, 2500, 0.6), 250 + Math.random() * 400);
      }
    }

    const k = r.wk;
    if (k.on) {
      k.t += dt;
      w.wb.g.position.copy(BOARD);
      w.wb.g.rotation.set(0, Math.PI, 0);
      w.wb.g.updateMatrixWorld();
      w.wb.g.localToWorld(camera.position.set(0, BOARD_H + 0.62, 0.78));
      { const pc = camera as THREE.PerspectiveCamera; if (pc.fov !== 42) { pc.fov = 42; pc.updateProjectionMatrix(); } }
      const top = w.wb.g.localToWorld(w.v.set(0, BOARD_H + 0.05, 0.02));
      camera.lookAt(top);
      if (k.shake > 0.01) {
        const a = k.shake * k.shake, n = k.t * 90;
        camera.position.x += Math.sin(n) * 0.012 * a;
        camera.position.y += Math.sin(n * 1.3 + 1) * 0.016 * a;
        camera.rotateZ(Math.sin(n * 0.8) * 0.02 * a);
        w.wb.g.position.x += Math.sin(n * 1.1) * 0.008 * a;
        w.wb.g.position.y += Math.abs(Math.sin(n * 0.9)) * 0.01 * a;
        w.wb.g.rotation.z = Math.sin(n * 0.7) * 0.012 * a;
        w.wb.g.rotation.x = Math.sin(n * 0.6 + 2) * 0.008 * a;
        w.wb.g.updateMatrixWorld();
        k.shake = Math.max(0, k.shake - dt * 3.2);
      }
      camera.updateMatrixWorld();
      const tl = game.torchLight;
      if (tl && game.headlamp) {
        tl.intensity = 25;
        tl.position.copy(camera.position);
        tl.target.position.copy(top);
        tl.target.updateMatrixWorld();
      }
      const left = Math.max(0, WHACK_TIME - k.t);
      if (k.end < 0 && left <= 0) { k.end = k.t; sfx("objet/victoire", 0.6); }
      if (k.end < 0 && k.t > k.next) {
        const free = w.wb.mice.filter((m) => m.want === 0 && m.up < 0.05);
        if (free.length) { const m = free[Math.floor(Math.random() * free.length)]; m.want = 1; m.hit = 0; m.until = k.t + Math.max(0.55, 1.1 - k.t * 0.015); }
        k.next = k.t + Math.max(0.35, 0.85 - k.t * 0.015) * (0.6 + Math.random() * 0.8);
      }
      w.wb.mice.forEach((m) => {
        if (m.want && k.t > m.until) m.want = 0;
        m.up += (m.want - m.up) * Math.min(1, dt * (m.want ? 14 : 10));
        m.m.position.y = BOARD_H - 0.14 + m.up * (game.musophobia ? 0.2 : 0.12);
        const sq = m.hit && k.t - m.hit < 0.35;
        m.m.scale.set(sq ? 1.35 : 1, sq ? 0.3 : 1, sq ? 1.35 : 1);
      });
      w.ray.setFromCamera(w.ndc, camera);
      const plane = new THREE.Plane(UPV, -(BOARD.y + BOARD_H + 0.06));
      if (w.ray.ray.intersectPlane(plane, k.aim)) {
        w.wb.g.worldToLocal(w.wb.hammer.position.copy(k.aim));
        const sw = k.swing;
        const hitP = sw < 0 ? 0 : sw < 0.06 ? (sw / 0.06) ** 2 : sw < 0.12 ? 1 : Math.max(0, 1 - (sw - 0.12) / 0.2);
        w.wb.hammer.position.y += 0.06;
        w.wb.hammer.position.sub(HAMMER_OFF);
        w.wb.hammer.rotation.set(HIT_X + 1.35 * (1 - hitP), 0.45, 0);
        if (k.swing >= 0) { k.swing += dt; if (k.swing > 0.32) k.swing = -1; }
      }
      game.help = k.end < 0 ? WHACK_HELP : [];
      const scr = k.end < 0 ? `${k.score}|${Math.ceil(left)}` : `END|${k.score}`;
      if (scr !== k.scr) { k.scr = scr; w.wb.screen.paint(k.end < 0 ? SCREEN(`SCORE ${k.score}`, `TEMPS ${Math.ceil(left)}`) : SCREEN("BRAVO !", `${k.score} SOURIS`)); }
      if (k.end >= 0 && k.t - k.end > 4) window.dispatchEvent(new Event("whack-exit"));
      return;
    }

    r.aim = "";
    const seated = game.sit && performance.now() - game.sitStart > (game.sitApproach + 1.15) * 1000;
    const free = game.locked && game.ready && !game.mini && !game.cine && !game.end && (!game.sit || seated) && !game.peek && !game.approach && performance.now() > game.busy;
    if (!free || (game.hint && !seated)) return;
    if (game.fly) { game.hint = true; game.hintText = "Atterrir"; game.hintPos.set(0, -0.7, 0); game.hintTilt[0] = game.hintTilt[1] = 0; game.hintOff = game.hintLocked = game.hintHold = false; return; }
    const fridgeOpen = !!game.fridge && Math.abs(game.fridge.low.rotation.y - r.fridge0) > 0.6;
    const targets: [Aim, THREE.Object3D, number, string][] = seated ? [["tablet", w.tab.g, 1.8, "Jouer"]] : [
      ["car", w.car.g, 1.6, "Jouer"],
      ["rocket", rk.g, 1.8, "Piloter"],
      ["whack", w.proxy ?? w.wb.g, 2.2, "Jouer"],
      ["tablet", w.tab.g, 1.8, "Jouer"],
    ];
    if (!seated && w.beer.visible && fridgeOpen) targets.push(["beer", w.beer, 1.4, "Boire"]);
    if (!seated && r.duck) targets.push(["duck", r.duck, 1.6, "Presser"]);
    w.ray.setFromCamera(w.ndc.set(0, 0), camera);
    w.ray.far = 2;
    let best: (typeof targets)[number] | null = null, bd = Infinity;
    for (const tg of targets) {
      const h = w.ray.intersectObject(tg[1], true)[0];
      if (h && h.distance < tg[2] && h.distance < bd) { bd = h.distance; best = tg; }
    }
    if (best) {
      const wall = w.ray.intersectObjects(game.colliders, false).find((h) => h.object !== w.proxy);
      if (wall && wall.distance < bd - 0.08) best = null;
    }
    if (!best) return;
    r.aim = best[0];
    game.hint = true;
    game.hintText = best[3];
    game.hintOff = game.hintLocked = game.hintHold = false;
    game.hintTilt[0] = game.hintTilt[1] = 0;
    best[1].getWorldPosition(game.hintPos);
    game.hintPos.y += best[0] === "whack" ? 0.95 : best[0] === "rocket" ? 0.65 : 0.15;
    game.hintPos.project(camera);
  });

  useFrame((state) => {
    if (game.drunkLeft <= 0 || game.cine || game.end || game.menu > 0.5) return;
    const { width: W, height: H } = state.size, cam = w.hudCam, b = w.hudBeer, t = state.clock.elapsedTime;
    cam.aspect = W / H;
    cam.updateProjectionMatrix();
    const y = game.headlamp ? 150 : 60;
    b.position.set((2 * 64) / W - 1, 1 - (2 * y) / H, 0.5).unproject(cam).normalize().multiplyScalar(0.25);
    b.quaternion.identity();
    b.rotateZ(0.35);
    b.rotateY(t * 0.9);
    b.scale.setScalar(((86 / H) * 2 * 0.25 * Math.tan((15 * Math.PI) / 180)) / 0.217);
    b.translateY(-0.108 * b.scale.x);
    gl.autoClear = false;
    gl.clearDepth();
    gl.render(w.hud, cam);
    gl.autoClear = true;
  }, 4);

  return null;
}
