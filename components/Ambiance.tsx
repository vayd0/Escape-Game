"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { LightProbeGenerator } from "three/examples/jsm/lights/LightProbeGenerator.js";
import { planX, planZ } from "@/lib/buildHouse";
import { CELLAR, ROOMS, roomAt } from "./House";
import { game } from "@/lib/game";

const SUN0 = new THREE.Color(0xffe2b8), SUN1 = new THREE.Color(0xffa95a), SUN2 = new THREE.Color(0xff7d6e);
const SKY0 = new THREE.Color(0xe8eefc), SKY1 = new THREE.Color(0xd8c4e8);
const WIN0 = new THREE.Color(0xffb27a), WIN1 = new THREE.Color(0xff8a4c);
const BEAM0 = new THREE.Color(1, 0.55, 0.22), BEAM1 = new THREE.Color(1, 0.42, 0.2);
const BULB = new THREE.Vector3(planX(300), -0.42, planZ(440));
const DUST = 70;

function glowTex() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,240,210,1)");
  gr.addColorStop(0.25, "rgba(255,200,130,0.45)");
  gr.addColorStop(1, "rgba(255,170,90,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function dotTex() {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

function toys() {
  const g = new THREE.Group();
  const cols = [0xe2553f, 0xf2b63c, 0x3f8fd6, 0x5cb83a, 0x8c5ac8];
  const spots: [number, number, number, number][] = [[1150, 262, 0, 0.3], [1158, 266, 1, 0.9], [1153, 258, 2, 0.1], [1154, 262, 3, 0.5], [1142, 270, 4, 1.4], [1166, 252, 0, 2.2]];
  spots.forEach(([px, pz, ci, ry], i) => {
    const s = i === 3 ? 0.05 : 0.055;
    const b = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), new THREE.MeshStandardMaterial({ color: cols[ci], roughness: 0.5 }));
    b.position.set(planX(px), 0.06 + s / 2 + (i === 3 ? 0.055 : 0), planZ(pz));
    b.rotation.y = ry;
    b.castShadow = true;
    g.add(b);
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.07, 24, 16), new THREE.MeshStandardMaterial({ color: 0x3f8fd6, roughness: 0.4 }));
  ball.position.set(planX(1235), 0.13, planZ(275));
  ball.castShadow = true;
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 8, 32), new THREE.MeshStandardMaterial({ color: 0xf2b63c, roughness: 0.4 }));
  stripe.position.copy(ball.position);
  stripe.rotation.set(0.4, 0, 0.3);
  const book = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 0.15), new THREE.MeshStandardMaterial({ color: 0xe2553f, roughness: 0.7 }));
  book.position.set(planX(1110), 0.07, planZ(282));
  book.rotation.y = 0.6;
  book.castShadow = true;
  g.add(ball, stripe, book);
  return g;
}

type Beam = { a: THREE.Vector3; b: THREE.Vector3; d: THREE.Vector3; off: THREE.Vector3 };

const FOG_DAY = new THREE.Color(0xc98f6a), FOG_DUSK = new THREE.Color(0x9a5a48), FOG_CEL = new THREE.Color(0x1c1712);

export default function Ambiance() {
  const { scene, gl, camera } = useThree();
  const w = useMemo(() => {
    const root = new THREE.Group();
    const glow = glowTex();
    const haloM = new THREE.SpriteMaterial({ map: glow, color: 0xffc888, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    const bulbHalo = new THREE.Sprite(haloM.clone());
    bulbHalo.scale.setScalar(0.7);
    bulbHalo.position.copy(BULB);
    const bulbM = new THREE.MeshStandardMaterial({ color: 0xfff4d6, emissive: new THREE.Color(0xffd58a), emissiveIntensity: 2, roughness: 0.3 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), bulbM);
    bulb.scale.y = 1.3;
    bulb.position.copy(BULB);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.04, 12), new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: 0.5 }));
    cap.position.copy(BULB).setY(BULB.y + 0.055);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.34, 6), new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.8 }));
    cord.position.copy(BULB).setY(BULB.y + 0.245);
    const dustG = new THREE.BufferGeometry();
    dustG.setAttribute("position", new THREE.BufferAttribute(new Float32Array(DUST * 3 * 8), 3));
    const dustM = new THREE.PointsMaterial({ map: dotTex(), color: 0xffd9a0, size: 0.012, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending });
    const dust = new THREE.Points(dustG, dustM);
    dust.frustumCulled = false;
    root.add(bulbHalo, bulb, cap, cord, dust, toys());
    return { root, haloM, bulbHalo, bulbM, dust, dustG, halos: [] as THREE.Sprite[] };
  }, []);
  const st = useRef({
    ready: false, sun: null as THREE.DirectionalLight | null, sunP: new THREE.Vector3(), hemi: null as THREE.HemisphereLight | null,
    wins: [] as THREE.SpotLight[], beamM: null as THREE.ShaderMaterial | null, lamps: [] as THREE.MeshStandardMaterial[],
    beams: [] as Beam[], seeds: new Float32Array(0), lastSun: -1, flick: 1, flickT: 0,
    env: null as THREE.Texture | null, shInit: false, fog: null as THREE.FogExp2 | null, fogC: new THREE.Color(),
    probe: null as THREE.LightProbe | null, rooms: new Map<number, { sh: THREE.SphericalHarmonics3; env: THREE.Texture }>(), room: -1,
  });

  useEffect(() => {
    scene.add(w.root);
    return () => { scene.remove(w.root); };
  }, [scene, w]);

  useFrame((state, delta) => {
    const r = st.current, t = state.clock.elapsedTime;
    if (!r.ready) {
      if (!game.fridge) return;
      r.ready = true;
      scene.traverse((o) => {
        const l = o as THREE.DirectionalLight;
        if (l.isDirectionalLight && l.castShadow && !r.sun) { r.sun = l; r.sunP.copy(l.position); }
        if ((o as THREE.HemisphereLight).isHemisphereLight && !r.hemi) r.hemi = o as THREE.HemisphereLight;
        if ((o as THREE.SpotLight).isSpotLight && o.userData.win) r.wins.push(o as THREE.SpotLight);
        const m = o as THREE.Mesh;
        if (m.isMesh && o.userData.beam) {
          r.beamM = m.material as THREE.ShaderMaterial;
          const p = m.geometry.attributes.position as THREE.BufferAttribute;
          const pt = (i: number) => new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i));
          const a = pt(0), b = pt(1), d = pt(18), a2 = pt(5);
          r.beams.push({ a, b: b.sub(a), d: d.sub(a), off: a2.sub(a) });
        }
        if (m.isMesh && o.userData.lamp) {
          const lm = m.material as THREE.MeshStandardMaterial;
          r.lamps.push(lm);
          const h = new THREE.Sprite(w.haloM.clone());
          m.getWorldPosition(h.position);
          h.scale.setScalar(0.9);
          w.root.add(h);
          w.halos.push(h);
        }
      });
      const n = Math.min(8, r.beams.length) * DUST;
      w.dustG.setDrawRange(0, n);
      r.seeds = new Float32Array(n * 4).map(() => Math.random());
      const pm = new THREE.PMREMGenerator(gl);
      const spots: [number, THREE.Vector3][] = ROOMS.map(([id, rs]) => {
        const q = rs[0];
        return [id, new THREE.Vector3(planX((q[0] + q[2]) / 2), 1.25, planZ((q[1] + q[3]) / 2))];
      });
      spots.push([CELLAR, new THREE.Vector3(planX(230), -1.6, planZ(380))]);
      const hid = [w.root, ...w.halos];
      hid.forEach((o) => { o.visible = false; });
      const envs = new Map<number, THREE.Texture>(), start = r.rooms.size ? -1 : (roomAt(camera.position) || 3);
      for (const [id, p] of spots) {
        const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
        const cc = new THREE.CubeCamera(0.05, 40, rt);
        cc.layers.enableAll();
        cc.position.copy(p);
        cc.update(gl, scene);
        const env = pm.fromCubemap(rt.texture).texture;
        envs.set(id, env);
        if (id === start) r.env = env;
        LightProbeGenerator.fromCubeRenderTarget(gl, rt).then((lp) => { r.rooms.set(id, { sh: lp.sh, env }); rt.dispose(); });
      }
      hid.forEach((o) => { o.visible = true; });
      pm.dispose();
      if (r.env) { scene.environment = r.env; r.room = start; }
      r.probe = new THREE.LightProbe(new THREE.SphericalHarmonics3(), 0);
      scene.add(r.probe);
      r.fog = new THREE.FogExp2(0xc98f6a, 0.02);
      scene.fog = r.fog;
      gl.compile(scene, camera);
      gl.compile(w.root, camera, scene);
    }
    const here = roomAt(camera.position), rm = r.rooms.get(here) ?? r.rooms.get(r.room);
    if (r.fog) {
      if (scene.fog !== r.fog) scene.fog = r.fog;
      const cel = here === CELLAR;
      r.fogC.copy(cel ? FOG_CEL : FOG_DAY).lerp(cel ? FOG_CEL : FOG_DUSK, game.dusk);
      r.fog.color.lerp(r.fogC, 1 - Math.exp(-delta * 2));
      r.fog.density += ((cel ? 0.06 : 0.02) - r.fog.density) * (1 - Math.exp(-delta * 2));
    }
    if (rm && r.probe) {
      if (!r.shInit) { r.shInit = true; r.probe.sh.copy(rm.sh); }
      else for (let i = 0; i < 9; i++) r.probe.sh.coefficients[i].lerp(rm.sh.coefficients[i], 1 - Math.exp(-delta * 2.5));
      if (here && here !== r.room && r.rooms.has(here) && r.env) {
        r.room = here;
        r.env = rm.env;
        scene.environment = rm.env;
      }
      r.probe.intensity = 2.4 * (1 - 0.5 * game.dark);
    }
    const d = game.started ? THREE.MathUtils.clamp((900 - game.timeLeft) / 900, 0, 1) : 0;
    game.dusk = d;
    const sunC = d < 0.6 ? SUN0.clone().lerp(SUN1, d / 0.6) : SUN1.clone().lerp(SUN2, (d - 0.6) / 0.4);
    if (r.sun) {
      r.sun.color.copy(sunC);
      r.sun.intensity = 2.8 * (1 - 0.4 * d);
      const step = Math.round(d * 12);
      if (step !== r.lastSun) {
        r.lastSun = step;
        const k = step / 12;
        r.sun.position.set(r.sunP.x - 4 * k, r.sunP.y - 5 * k, r.sunP.z + 1.2 * k);
        r.sun.updateMatrixWorld();
        gl.shadowMap.needsUpdate = true;
      }
    }
    if (r.hemi) {
      r.hemi.color.copy(SKY0).lerp(SKY1, d);
      r.hemi.intensity *= (1 - 0.35 * d) * (r.probe ? 0.75 : 1);
    }
    scene.environmentIntensity *= 1 - 0.3 * d;
    r.wins.forEach((l) => { l.color.copy(WIN0).lerp(WIN1, d); l.intensity = 5 * (1 + 0.25 * d) * (1 - game.dark); });
    if (r.beamM) {
      r.beamM.uniforms.uK.value = (1 + 1.4 * d) * (1 - game.dark);
      (r.beamM.uniforms.uCol.value as THREE.Color).copy(BEAM0).lerp(BEAM1, d);
    }
    const lampK = THREE.MathUtils.smoothstep(d, 0.3, 0.7);
    r.lamps.forEach((m) => { m.emissiveIntensity = lampK * 1.4; });
    w.halos.forEach((h) => { (h.material as THREE.SpriteMaterial).opacity = lampK * 0.55; });

    r.flickT -= delta;
    if (r.flickT <= 0) {
      const off = Math.random() < 0.18;
      r.flick = off ? 0.15 + Math.random() * 0.3 : 0.85 + Math.random() * 0.15;
      r.flickT = off ? 0.04 + Math.random() * 0.12 : 0.08 + Math.random() * 1.2;
    }
    const cellar = game.feet.y < -1;
    w.bulbM.emissiveIntensity = 2.2 * r.flick;
    (w.bulbHalo.material as THREE.SpriteMaterial).opacity = cellar ? 0.6 * r.flick : 0;

    const pa = w.dustG.attributes.position as THREE.BufferAttribute, nb = Math.min(8, r.beams.length);
    if (nb && !cellar) {
      const v = new THREE.Vector3();
      for (let i = 0; i < nb * DUST; i++) {
        const bm = r.beams[Math.floor(i / DUST)], s = r.seeds;
        const u = (s[i * 4] + Math.sin(t * 0.05 + i) * 0.02 + 1) % 1, vv = (s[i * 4 + 1] + t * 0.004 * (0.5 + s[i * 4 + 3])) % 1, z = (s[i * 4 + 2] + t * 0.01 * s[i * 4 + 3]) % 1;
        v.copy(bm.a).addScaledVector(bm.b, u).addScaledVector(bm.d, 1 - vv).addScaledVector(bm.off, 0.1 + z * 0.7);
        v.x += Math.sin(t * 0.7 + i * 1.3) * 0.02;
        v.y += Math.sin(t * 0.5 + i) * 0.015;
        pa.setXYZ(i, v.x, v.y, v.z);
      }
      pa.needsUpdate = true;
      w.dust.visible = true;
      (w.dust.material as THREE.PointsMaterial).opacity = 0.45 * (1 + 0.6 * d) * (1 - game.dark);
    } else w.dust.visible = false;
  });

  return null;
}
