"use client";
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { game } from "@/lib/game";
import { planX, planZ } from "@/lib/buildHouse";
import { voice } from "@/lib/voice";
import { loop, sfx } from "@/lib/sfx";
import { binds } from "@/lib/keys";

const SEP = 1.05, SMALL = 0.55, YA = new THREE.Vector3(0, 1, 0);
const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const angOf = (p: { m: THREE.Mesh }) => { const c = p.m.userData.c as THREE.Vector3; return Math.atan2(c.z, c.x); };
const PROFILE = [[0, 0], [8.5, 0], [9, 1.5], [8.3, 4], [9.5, 8], [12.5, 15], [14, 22], [13.5, 30], [11, 38], [7.2, 46], [6, 51], [6.8, 55], [9, 58.5], [9.6, 60]].map(([r, y]) => [r / 100, y / 100]);
const CUTS = [0, 1.15, 2.45, 3.7, 4.95];
const BANDS = [[0, 0.2], [0.17, 0.43], [0.4, 0.6]];
const radiusAt = (y: number) => {
  for (let i = 1; i < PROFILE.length; i++) if (y <= PROFILE[i][1]) { const [r0, y0] = PROFILE[i - 1], [r1, y1] = PROFILE[i]; return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0 || 1); }
  return PROFILE[PROFILE.length - 1][0];
};
const lathe = (phi: number, y: number, out: THREE.Vector3) => { const r = radiusAt(y) * 1.03; return out.set(Math.sin(phi) * r, y, Math.cos(phi) * r); };

function seams() {
  const list: THREE.Vector3[][] = [];
  for (const y of [0.185, 0.415]) for (let q = 0; q < 4; q++) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) pts.push(lathe((q + 0.06 + (i / 16) * 0.88) * (Math.PI / 2), y, new THREE.Vector3()));
    list.push(pts);
  }
  BANDS.forEach(([y0, y1], bi) => CUTS.forEach((c) => {
    const phi = c + bi * 0.7 + 0.2;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) pts.push(lathe(phi, y0 + ((y1 - y0) * i) / 10, new THREE.Vector3()));
    list.push(pts);
  }));
  return list;
}

function label(text: string) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, toneMapped: false }));
  s.renderOrder = 10;
  s.scale.set(0.16, 0.08, 1);
  const set = (txt: string, ok: boolean) => {
    const g = c.getContext("2d")!;
    g.clearRect(0, 0, 256, 128);
    g.font = `700 76px ${getComputedStyle(document.documentElement).getPropertyValue("--font-fredoka").trim() || "sans-serif"}`;
    g.textAlign = "left";
    g.textBaseline = "middle";
    g.lineWidth = 12;
    g.lineJoin = "round";
    g.strokeStyle = "#1a1530";
    g.strokeText(txt, 8, 66);
    g.fillStyle = ok ? "#8dff9a" : "#ffffff";
    g.fillText(txt, 8, 66);
    t.needsUpdate = true;
  };
  set(text, false);
  return { s, set };
}

function cloneBase(src: THREE.Object3D) {
  const c = src.clone(true), a: THREE.Object3D[] = [];
  src.traverse((o) => a.push(o));
  let i = 0;
  c.traverse((o) => {
    const from = a[i++] as THREE.Mesh, m = o as THREE.Mesh;
    o.userData = {};
    o.layers.set(0);
    if (m.isMesh) m.material = (from.userData.baseMat as THREE.Material) ?? from.material;
  });
  c.visible = true;
  return c;
}

type Piece = { out: THREE.LineSegments; m: THREE.Mesh; slot: THREE.Vector3; rest: THREE.Vector3; restQ: THREE.Quaternion; placed: boolean; snap: number };

export default function Glue() {
  const { camera, scene, gl } = useThree();
  const s = useRef({
    built: false, ph: "idle" as "idle" | "build" | "glue" | "cine" | "done", t: 0, near: false,
    ring: null as THREE.Points | null, hud: null as THREE.Group | null, sCount: null as ReturnType<typeof label> | null, gCount: null as ReturnType<typeof label> | null, last: "",
    pieces: [] as Piece[], ghost: null as THREE.Mesh | null, drag: null as Piece | null, plane: new THREE.Plane(), hitP: new THREE.Vector3(),
    lines: [] as { pts: THREE.Vector3[]; p: number; line: THREE.Points }[], flow: 0, nzQ: new THREE.Quaternion(), cur: null as null | { pts: THREE.Vector3[]; p: number; line: THREE.Points }, gy: 0.3, gLast: null as null | THREE.Vector3, tipS: new THREE.Vector3(), tipOn: false, beads: null as THREE.InstancedMesh | null, beadN: 0, nozzle: null as THREE.Object3D | null,
    hold: false, mat: null as THREE.Material | null, rot: false, rotX: 0, manual: -1e9, turn: new Set<string>(), ndc: new THREE.Vector2(), px: new THREE.Vector2(), cp: new THREE.Vector3(), ct: new THREE.Vector3(), lp0: new THREE.Vector3(), lq0: new THREE.Quaternion(),
    outs: [] as THREE.LineSegments[], squeeze: null as null | ReturnType<typeof loop>, stuck: false, w: new THREE.Vector3(), home: new THREE.Vector3(), orb: 0, orbT: 0, dv: new THREE.Vector3(), vg: null as THREE.Group | null, dc: new THREE.Vector3(), cpose: new THREE.Vector3(), held: new THREE.Vector3(), p1: new THREE.Vector3(), hd: new THREE.Vector3(), fwd: new THREE.Vector3(), dist: 1, lab: false, ray: new THREE.Raycaster(), a: new THREE.Vector3(), b: new THREE.Vector3(), q: new THREE.Quaternion(), m4: new THREE.Matrix4(), off: 0,
  });

  const build = () => {
    const r = s.current, v = game.vase!;
    const home = r.home;
    const ry = new THREE.Raycaster(new THREE.Vector3(planX(500), 1.5, planZ(321)), new THREE.Vector3(0, -1, 0));
    ry.camera = camera;
    const top = ry.intersectObjects(scene.children, true).find((h) => {
      const m = h.object as THREE.Mesh, mt = m.material as THREE.Material;
      let shown = true;
      m.traverseAncestors((o) => { if (!o.visible) shown = false; });
      return m.isMesh && m.visible && shown && !Array.isArray(mt) && mt.visible && mt.colorWrite !== false && !game.colliders.includes(m) && h.point.y > 0.15 && h.point.y < 0.7;
    });
    home.set(planX(500), top ? top.point.y : 0.42, planZ(321));
    const pts: THREE.Vector3[] = [];
    for (let m = 0; m < 14; m++) {
      const phi = (m / 14) * Math.PI * 2;
      for (let y = 0.004; y <= 0.6; y += 0.016) pts.push(lathe(phi, y, new THREE.Vector3()).add(home));
    }
    for (const y of [0.02, 0.15, 0.3, 0.45, 0.58]) {
      const n = Math.round(radiusAt(y) * 160);
      for (let i = 0; i < n; i++) pts.push(lathe((i / n) * Math.PI * 2, y, new THREE.Vector3()).add(home));
    }
    const dc = document.createElement("canvas");
    dc.width = dc.height = 32;
    const dg = dc.getContext("2d")!;
    dg.fillStyle = "#fff";
    dg.beginPath();
    dg.arc(16, 16, 13, 0, Math.PI * 2);
    dg.fill();
    const ring = new THREE.Points(new THREE.BufferGeometry().setFromPoints(pts), new THREE.PointsMaterial({ map: new THREE.CanvasTexture(dc), size: 0.009, sizeAttenuation: true, transparent: true, opacity: 0.85, alphaTest: 0.3, depthWrite: false }));
    scene.add(ring);
    r.ring = ring;
    const hud = new THREE.Group();
    const fit = (o: THREE.Object3D, size: number) => {
      o.traverse((q) => q.layers.set(0));
      o.position.set(0, 0, 0);
      o.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(o), sz = bb.getSize(new THREE.Vector3());
      o.scale.multiplyScalar(size / Math.max(sz.x, sz.y, sz.z, 1e-4));
      const w = new THREE.Group();
      o.updateMatrixWorld(true);
      bb.setFromObject(o);
      o.position.sub(bb.getCenter(new THREE.Vector3()));
      w.add(o);
      return w;
    };
    const shardIcon = fit(new THREE.Mesh((v.shards[4] as THREE.Mesh).geometry, (v.mesh as THREE.Mesh).material as THREE.Material), 0.1);
    shardIcon.position.set(0.045, 0.06, 0);
    const glueSrc = cloneBase(game.duel!.glue);
    glueSrc.rotation.set(0, 0, 0);
    const glueIcon = fit(glueSrc, 0.13);
    glueIcon.position.set(0.045, -0.065, 0);
    glueIcon.rotation.z = 0.6;
    const sc = label("0/15"), gc = label("0/1");
    sc.s.position.set(-0.04, 0.05, 0);
    gc.s.position.set(-0.04, -0.05, 0);
    hud.add(shardIcon, glueIcon, sc.s, gc.s);
    hud.position.copy(home).setY(home.y + 0.78);
    hud.visible = false;
    scene.add(hud);
    r.hud = hud;
    r.sCount = sc;
    r.gCount = gc;
    const dc2 = document.createElement("canvas");
    dc2.width = dc2.height = 32;
    const d2 = dc2.getContext("2d")!;
    d2.fillStyle = "#1a1530";
    d2.beginPath();
    d2.arc(16, 16, 15, 0, Math.PI * 2);
    d2.fill();
    d2.fillStyle = "#ff8a1f";
    d2.beginPath();
    d2.arc(16, 16, 10, 0, Math.PI * 2);
    d2.fill();
    const lm = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(dc2), size: 0.011, transparent: true, alphaTest: 0.4, opacity: 0, depthWrite: false });
    r.lines = seams().map((pts) => {
      const w = pts.map((p) => new THREE.Vector3(p.x * SEP, p.y, p.z * SEP).add(home));
      const line = new THREE.Points(new THREE.BufferGeometry().setFromPoints(w.filter((_, i) => i % 2 === 0)), lm);
      line.renderOrder = 9;
      line.frustumCulled = false;
      scene.add(line);
      return { pts: w, p: 0, line };
    });
    const n = Math.ceil(r.lines.reduce((a, l) => a + l.pts.reduce((b, q, i) => b + (i ? q.distanceTo(l.pts[i - 1]) : 0), 0), 0) / 0.0035) + r.lines.length * 4 + 16;
    const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0075, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffc93a }), n);
    beads.frustumCulled = false;
    beads.count = 1;
    beads.setMatrixAt(0, new THREE.Matrix4().makeScale(0, 0, 0).setPosition(home));
    scene.add(beads);
    r.beads = beads;
    const om = new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.006, gapSize: 0.005, depthTest: false, transparent: true, opacity: 0 });
    r.outs = v.shards.map((o) => {
      const l = new THREE.LineSegments(new THREE.EdgesGeometry((o as THREE.Mesh).geometry, 40), om);
      l.computeLineDistances();
      l.renderOrder = 9;
      l.frustumCulled = false;
      l.position.copy(home).setY(home.y + 0.3);
      scene.add(l);
      return l;
    });
    const nz = cloneBase(game.duel!.glue);
    nz.scale.setScalar(0.8);
    nz.position.copy(home).setY(home.y - 5);
    nz.frustumCulled = false;
    scene.add(nz);
    r.nozzle = nz;
  };

  const start = () => {
    const r = s.current, v = game.vase!;
    const home = r.w.copy(r.home);
    r.ph = "build";
    r.t = 0;
    r.orb = r.orbT = Math.atan2(camera.position.z - home.z, camera.position.x - home.x);
    game.mini = "glue";
    game.hand = -1;
    document.exitPointerLock();
    gl.domElement.style.cursor = "grab";
    voice.play("VO-122", "high");
    r.cp.copy(camera.position);
    r.ct.copy(camera.position).add(camera.getWorldDirection(r.a));
    const mat = (v.mesh as THREE.Mesh).material as THREE.Material;
    r.mat = mat;
    const ghost = new THREE.Mesh((v.mesh as THREE.Mesh).geometry, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.08, depthWrite: false }));
    ghost.position.copy(home);
    scene.add(ghost);
    r.ghost = ghost;
    r.pieces = v.shards.map((o, i) => {
      const m = o as THREE.Mesh;
      scene.attach(m);
      m.material = mat;
      m.layers.set(0);
      m.visible = true;
      m.userData.pk = true;
      const c = m.userData.c as THREE.Vector3;
      const slot = new THREE.Vector3(c.x * SEP, c.y, c.z * SEP).add(home);
      const rest = new THREE.Vector3(home.x + 0.04, home.y + 0.7 - Math.floor(i / 3) * 0.16, home.z - 0.32 - (i % 3) * 0.17);
      const restQ = new THREE.Quaternion();
      m.position.copy(rest);
      m.quaternion.copy(restQ);
      m.scale.setScalar(SMALL);
      const out = r.outs[i];
      (out.material as THREE.LineDashedMaterial).opacity = 0.95;
      out.position.copy(slot);
      out.visible = false;
      return { out, m, slot, rest, restQ, placed: false, snap: 0 };
    });
    face();
  };

  const face = () => {
    const r = s.current, left = r.pieces.filter((q) => !q.placed);
    if (!left.length || performance.now() - r.manual < 4000 || left.some((q) => Math.cos(angOf(q) - r.orbT) > 0.35)) return;
    let best = left[0], bd = Infinity;
    for (const q of left) { const d = Math.abs(wrapA(angOf(q) - r.orbT)); if (d < bd) { bd = d; best = q; } }
    r.orbT += wrapA(angOf(best) - r.orbT);
  };

  const startGlue = () => {
    const r = s.current, home = r.w;
    r.ph = "glue";
    r.t = 0;
    gl.domElement.style.cursor = "crosshair";
    voice.play("VO-125", "high");
    if (r.ghost) r.ghost.visible = false;
    r.lines.forEach((l) => {
      (l.line.material as THREE.PointsMaterial).opacity = 1;
      l.line.visible = true;
    });
    r.beads!.count = 0;
    r.beadN = 0;
    r.nozzle!.visible = true;
  };

  const startCine = () => {
    const r = s.current;
    r.ph = "cine";
    r.t = 0;
    gl.domElement.style.cursor = "";
    voice.play("VO-127", "high");
    r.lines.forEach((l) => (l.line.visible = false));
    if (r.nozzle) r.nozzle.visible = false;
    const lb = game.vase!.label;
    scene.attach(lb);
    lb.visible = true;
    r.lp0.copy(lb.position);
    r.lq0.copy(lb.quaternion);
    const vg = new THREE.Group();
    vg.position.copy(r.w);
    scene.add(vg);
    r.pieces.forEach((p) => vg.attach(p.m));
    if (r.beads) vg.attach(r.beads);
    r.vg = vg;
    r.dc.set(Math.cos(r.orb), 0, Math.sin(r.orb));
    r.p1.copy(r.w).addScaledVector(r.dc, 0.55);
    r.fwd.copy(game.vase!.home).sub(r.p1).setY(0).normalize();
  };

  useEffect(() => {
    const el = gl.domElement;
    const r = s.current;
    const ndc = (e: PointerEvent) => {
      const b = el.getBoundingClientRect();
      r.px.set(e.clientX - b.left, e.clientY - b.top);
      r.ndc.set((r.px.x / b.width) * 2 - 1, -(r.px.y / b.height) * 2 + 1);
    };
    const down = (e: PointerEvent) => {
      if (game.mini !== "glue") return;
      ndc(e);
      if (e.button === 2 && (r.ph === "build" || r.ph === "glue") && !r.drag && !r.hold) {
        r.rot = true;
        r.rotX = e.clientX;
        r.manual = performance.now();
        el.style.cursor = "ew-resize";
        return;
      }
      if (e.button !== 0) return;
      if (r.ph === "build") {
        r.ray.setFromCamera(r.ndc, camera);
        const hit = r.ray.intersectObjects(r.pieces.filter((p) => !p.placed).map((p) => p.m), false)[0];
        const p = hit && r.pieces.find((q) => q.m === hit.object);
        if (p) {
          sfx("objet/morceau", 0.4, 1.1);
          r.drag = p;
          if (Math.cos(angOf(p) - r.orbT) < 0.35) r.orbT += wrapA(angOf(p) - r.orbT);
          r.plane.setFromNormalAndCoplanarPoint(r.a.set(Math.cos(r.orbT), 0, Math.sin(r.orbT)), p.slot);
          el.style.cursor = "grabbing";
        }
      }
      if (r.ph === "glue") r.hold = true;
    };
    const move = (e: PointerEvent) => {
      if (game.mini !== "glue") return;
      ndc(e);
      if (r.rot) { r.orbT += (e.clientX - r.rotX) * 0.008; r.rotX = e.clientX; r.manual = performance.now(); }
    };
    const up = (e: PointerEvent) => {
      if (r.rot && e.button === 2) {
        r.rot = false;
        el.style.cursor = r.ph === "glue" ? "crosshair" : "grab";
        return;
      }
      if (e.button !== 0) return;
      r.hold = false;
      const p = r.drag;
      if (!p) return;
      r.drag = null;
      el.style.cursor = "grab";
      if (p.m.position.distanceTo(p.slot) < 0.075) {
        p.placed = true;
        p.snap = 0;
        sfx("objet/piece_pose", 0.7, 0.95 + Math.random() * 0.1);
        if (Math.random() < 0.25) voice.random(["VO-124a", "VO-124b"], "low");
        if (r.pieces.every((q) => q.placed)) setTimeout(startGlue, 700);
        else face();
      } else {
        if (r.pieces.some((q) => q !== p && !q.placed && p.m.position.distanceTo(q.slot) < 0.075)) voice.random(["VO-123a", "VO-123b"], "low");
        p.snap = -1;
      }
    };
    const TURN = ["KeyA", "KeyQ", "ArrowLeft", "KeyD", "ArrowRight"];
    const ctx = (e: MouseEvent) => { if (game.mini === "glue") e.preventDefault(); };
    const keyUp = (e: KeyboardEvent) => r.turn.delete(e.code);
    const key = (e: KeyboardEvent) => {
      if (game.mini === "glue" && TURN.includes(e.code)) { r.turn.add(e.code); return; }
      if (e.code !== binds.interact || e.repeat || !r.near || !game.locked || game.mini || !game.ready || r.ph !== "idle") return;
      if (game.shards >= 15 && game.keys.includes("glue")) start();
      else if (game.shards < 15) voice.random(["VO-05", "VO-14b"], "high");
      else voice.play("VO-121", "high");
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", keyUp);
    el.addEventListener("contextmenu", ctx);
    return () => {
      window.removeEventListener("keyup", keyUp);
      el.removeEventListener("contextmenu", ctx);
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("keydown", key);
    };
  }, [camera, gl]);

  useFrame((_, dt) => {
    const r = s.current, v = game.vase;
    game.gluePh = game.mini === "glue" && (r.ph === "build" || r.ph === "glue") ? r.ph : "";
    if (!v || !game.duel) return;
    if (!r.built && !v.mesh.visible) { r.built = true; build(); }
    if (!r.built) return;
    const home = r.home;
    if (r.ph === "idle") {
      const d = camera.position.distanceTo(r.a.copy(home).setY(home.y + 0.3));
      r.near = d < 1.7 && !game.mini && !v.mesh.visible;
      const show = d < 2.4 && !game.mini && !game.end && !v.mesh.visible;
      r.hud!.visible = show;
      const broken = !v.mesh.visible;
      r.ring!.visible = !game.end && broken;
      if (show) {
        const txt = `${game.shards}|${game.keys.includes("glue")}`;
        if (txt !== r.last) {
          r.last = txt;
          r.sCount!.set(`${game.shards}/15`, game.shards >= 15);
          r.gCount!.set(game.keys.includes("glue") ? "1/1" : "0/1", game.keys.includes("glue"));
        }
        r.hud!.quaternion.copy(camera.quaternion);
        r.hud!.children[0].rotation.y += dt * 1.2;
        r.hud!.children[1].rotation.y += dt * 1.2;
      }
      if (r.near) {
        r.ray.setFromCamera(new THREE.Vector2(0, 0), camera);
        if (r.ray.ray.distanceToPoint(r.a) < 0.3) {
          const ok = game.shards >= 15 && game.keys.includes("glue");
          game.hint = game.locked;
          game.hintText = "Recoller";
          game.hintLocked = !ok;
          game.hintOff = !ok;
          game.hintHold = false;
          game.hintPos.copy(home).setY(home.y + 0.42).project(camera);
        } else r.near = false;
      }
      return;
    }
    r.hud!.visible = false;
    r.ring!.visible = false;
    const W = r.w;
    game.hint = false;
    r.t += dt;
    if (r.ph === "build" || r.ph === "cine") gl.shadowMap.needsUpdate = true;
    const k = 1 - Math.exp(-dt * 3);
    if (r.ph === "build" || r.ph === "glue") {
      const dir = (r.turn.has("KeyA") || r.turn.has("KeyQ") || r.turn.has("ArrowLeft") ? 1 : 0) - (r.turn.has("KeyD") || r.turn.has("ArrowRight") ? 1 : 0);
      if (dir) { r.orbT += dir * dt * 1.8; r.manual = performance.now(); }
    } else r.turn.clear();
    r.orb += (r.orbT - r.orb) * Math.min(1, dt * (performance.now() - r.manual < 300 ? 8 : 2.5));
    const dv = r.dv.set(Math.cos(r.orb), 0, Math.sin(r.orb));
    if (r.ph === "build") {
      r.b.copy(W).setY(W.y + 0.45);
      r.a.copy(r.b).addScaledVector(dv, 1.3).setY(W.y + 0.55);
    } else if (r.ph === "glue") {
      r.a.copy(W).addScaledVector(dv, 0.48).setY(W.y + r.gy + 0.06);
      r.b.copy(W).setY(W.y + r.gy);
    } else if (r.t < 1.6) {
      const e = THREE.MathUtils.smoothstep(r.t, 0, 1.6);
      r.a.copy(W).addScaledVector(dv, 0.48 + e * 0.3).setY(W.y + 0.34 + e * 0.1);
      r.b.copy(W).setY(W.y + 0.3);
    } else {
      const S = THREE.MathUtils.smoothstep, t = r.t, F = r.fwd, EYE = 0.9, D = 0.3, lp0 = r.lp0;
      const a0 = Math.atan2(-r.dc.z, -r.dc.x), a1 = Math.atan2(F.z, F.x), ha = a0 + wrapA(a1 - a0) * S(t, 3.4, 4.0);
      const h = r.hd.set(Math.cos(ha), 0, Math.sin(ha)), P = r.cpose;
      if (t < 6.2) {
        const pull = S(t, 2.6, 3.4), walk = S(t, 4.0, 5.6);
        const c0 = r.a.copy(W).addScaledVector(r.dc, D), c1 = r.b.copy(c0).addScaledVector(r.dc, 0.55);
        const c2 = r.hitP.copy(v.home).addScaledVector(F, -D);
        P.lerpVectors(c0, c1, pull).lerp(c2, walk);
        P.y = THREE.MathUtils.lerp(THREE.MathUtils.lerp(W.y + 0.5, EYE, pull), v.home.y + 0.5, walk) + (walk > 0 && walk < 1 ? Math.abs(Math.sin(walk * Math.PI * 5)) * 0.012 : 0);
        r.a.copy(P);
        r.b.copy(P).addScaledVector(h, 1).setY(P.y - 0.35);
      } else {
        h.copy(F);
        const crouch = S(t, 6.2, 7.1), rise = S(t, 7.4, 8.4);
        const cl = r.a.copy(lp0).addScaledVector(F, -D).setY(lp0.y + 0.42);
        const cf = r.b.copy(v.home).addScaledVector(F, -0.42).setY(EYE);
        const c2 = r.hitP.copy(v.home).addScaledVector(F, -D).setY(v.home.y + 0.5);
        P.lerpVectors(c2, cl, crouch).lerp(cf, rise);
        r.a.copy(P);
        r.b.copy(v.label.position).lerp(r.hitP.copy(v.home).setY(v.home.y + 0.3), S(t, 7.6, 8.4));
      }
    }
    if (r.ph === "build" && r.t < 0.05) r.ct.copy(r.b);
    const kk = r.ph === "cine" && r.t > 2.2 ? 1 : r.ph === "cine" && r.t > 1.6 ? 1 - Math.exp(-dt * 6) : k;
    r.cp.lerp(r.a, kk);
    r.ct.lerp(r.b, kk);
    camera.position.copy(r.cp);
    camera.lookAt(r.ct);
    camera.updateMatrixWorld();
    if (r.ph === "build") {
      const left = r.pieces.filter((q) => !q.placed && q !== r.drag), n = left.length;
      const R = 0.46, y0 = W.y + 0.02, yT = W.y + 0.52, L = yT - y0, tot = 2 * L + Math.PI * R;
      const rx = Math.sin(r.orb), rz = -Math.cos(r.orb), now = performance.now() / 1000;
      left.forEach((q, j) => {
        const u = ((j + 0.5) / n) * tot;
        let x: number, y: number;
        if (u < L) { x = -R; y = y0 + u; } else if (u < L + Math.PI * R) { const a = Math.PI - (u - L) / R; x = Math.cos(a) * R; y = yT + Math.sin(a) * R; } else { x = R; y = yT - (u - L - Math.PI * R); }
        const ph = r.pieces.indexOf(q);
        q.rest.set(W.x + rx * x + dv.x * 0.1, y + Math.sin(now * 1.7 + ph * 1.3) * 0.012, W.z + rz * x + dv.z * 0.1);
        q.restQ.setFromAxisAngle(YA, angOf(q) - r.orb).multiply(r.q.setFromAxisAngle(r.a.set(dv.x, 0, dv.z), ((ph * 2.39) % 1.6) - 0.8 + Math.sin(now * 1.3 + ph) * 0.12));
      });
      for (const p of r.pieces) {
        const big = p.placed || p === r.drag;
        p.m.scale.setScalar(THREE.MathUtils.lerp(p.m.scale.x, big ? 1 : SMALL, Math.min(1, dt * 10)));
        p.out.visible = p === r.drag;
        if (p.placed) {
          p.m.position.lerp(p.slot, Math.min(1, dt * 12));
          p.m.quaternion.slerp(r.q.identity(), Math.min(1, dt * 12));
        } else if (p === r.drag) {
          r.ray.setFromCamera(r.ndc, camera);
          if (r.ray.ray.intersectPlane(r.plane, r.hitP)) p.m.position.lerp(r.hitP, Math.min(1, dt * 20));
          const near = THREE.MathUtils.clamp(1 - p.m.position.distanceTo(p.slot) / 0.3, 0, 1);
          p.m.quaternion.slerp(r.q.identity(), near * Math.min(1, dt * 10));
        } else {
          p.m.position.lerp(p.rest, Math.min(1, dt * (p.snap < 0 ? 8 : 4)));
          p.m.quaternion.slerp(p.restQ, Math.min(1, dt * 6));
          if (p.m.position.distanceTo(p.rest) < 0.01) p.snap = 0;
        }
      }
    } else if (r.ph === "glue") {
      for (const p of r.pieces) { p.m.position.copy(p.slot); p.m.quaternion.identity(); }
      const b = gl.domElement.getBoundingClientRect();
      const scr = (w: THREE.Vector3) => { r.a.copy(w).project(camera); return r.px.distanceTo(new THREE.Vector2(((r.a.x + 1) / 2) * b.width, ((1 - r.a.y) / 2) * b.height)); };
      type Ln = (typeof r.lines)[number];
      const deposit = (l: Ln) => {
        const q = l.pts[l.p];
        const from = r.gLast && r.gLast.distanceTo(q) < 0.04 ? r.gLast : q;
        const steps = Math.max(1, Math.ceil(from.distanceTo(q) / 0.0035));
        for (let k = 1; k <= steps && r.beadN < r.beads!.instanceMatrix.count; k++) {
          r.a.lerpVectors(from, q, k / steps);
          r.m4.makeTranslation(r.a.x, r.a.y, r.a.z);
          r.beads!.setMatrixAt(r.beadN++, r.m4);
        }
        r.beads!.count = r.beadN;
        r.beads!.instanceMatrix.needsUpdate = true;
        r.gLast = q;
        l.p++;
        if (l.p >= l.pts.length) l.line.visible = false;
      };
      const facing = (w: THREE.Vector3) => ((w.x - W.x) * dv.x + (w.z - W.z) * dv.z) / (Math.hypot(w.x - W.x, w.z - W.z) || 1);
      const live = r.lines.filter((l) => l.p < l.pts.length);
      if (r.cur && r.cur.p >= r.cur.pts.length) {
        const end = r.gLast!;
        let nx: Ln | null = null, nd = 0.06;
        for (const l of live) {
          if (l.p > 0) { const d = l.pts[l.p].distanceTo(end); if (d < nd) { nd = d; nx = l; } continue; }
          const d0 = l.pts[0].distanceTo(end), d1 = l.pts[l.pts.length - 1].distanceTo(end);
          if (d1 < d0 && d1 < nd) { l.pts.reverse(); nd = d1; nx = l; } else if (d0 < nd) { nd = d0; nx = l; }
        }
        r.cur = r.hold ? nx : null;
      }
      if (live.length && !(r.hold && r.cur) && performance.now() - r.manual > 4000 && !live.some((l) => l.pts.slice(l.p).some((q) => facing(q) > 0.35))) {
        let ba = 0, bd = Infinity;
        for (const l of live) for (const q of l.pts.slice(l.p)) { const a = wrapA(Math.atan2(q.z - W.z, q.x - W.x) - r.orbT); if (Math.abs(a) < bd) { bd = Math.abs(a); ba = a; } }
        r.orbT += ba;
      }
      let head: Ln | null = r.hold && r.cur && r.cur.p < r.cur.pts.length ? r.cur : null, hd = head ? scr(head.pts[head.p]) : Infinity;
      if (!head) for (const l of live) {
        if (facing(l.pts[l.p]) < 0.2 && facing(l.pts[l.pts.length - 1]) < 0.2) continue;
        if (l.p === 0 && scr(l.pts[l.pts.length - 1]) < scr(l.pts[0])) l.pts.reverse();
        const d = scr(l.pts[l.p]);
        if (d < hd) { hd = d; head = l; }
      }
      const toCam = camera.getWorldDirection(r.a).negate().clone();
      r.ray.setFromCamera(r.ndc, camera);
      r.plane.setFromNormalAndCoplanarPoint(toCam, head ? head.pts[head.p] : W.clone().setY(W.y + 0.3).addScaledVector(toCam, 0.15));
      const follow = r.hold && head && (head === r.cur || hd < 70);
      if (!r.hold) { r.cur = null; r.gLast = null; }
      if (follow) {
        if (r.cur !== head) { r.cur = head; r.gLast = null; }
        const hp = head!.pts[Math.min(head!.p, head!.pts.length - 1)];
        r.orbT += wrapA(Math.atan2(hp.z - W.z, hp.x - W.x) - r.orbT) * Math.min(1, dt * 1.2);
        r.gy += (hp.y - W.y - r.gy) * Math.min(1, dt * 1.5);
        r.flow += dt;
        while (r.flow > 0.035 && head!.p < head!.pts.length) { r.flow -= 0.035; deposit(head!); }
      } else r.flow = 0;
      let tip = follow && head!.p < head!.pts.length ? r.hitP.copy(head!.pts[head!.p]) : r.ray.ray.intersectPlane(r.plane, r.hitP);
      if (tip) { if (!r.tipOn) r.tipS.copy(tip); r.tipOn = true; r.tipS.lerp(tip, Math.min(1, dt * (follow ? 14 : 22))); }
      if (r.nozzle && tip) {
        tip = r.tipS;
        const camUp = r.b.set(0, 1, 0).applyQuaternion(camera.quaternion);
        const camR = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
        const base = tip.clone().addScaledVector(camUp, 0.1).addScaledVector(camR, 0.07).addScaledVector(toCam, 0.09);
        const aim = head && head.p < head.pts.length ? head.pts[head.p] : tip;
        const dir = aim.clone().sub(base).normalize();
        r.nzQ.setFromUnitVectors(YA, dir);
        r.nozzle.quaternion.slerp(r.nzQ, Math.min(1, dt * 12));
        r.nozzle.position.copy(tip).addScaledVector(dir, -0.082 - (r.hold ? 0 : 0.01)).addScaledVector(toCam, 0.006);
      }
      r.squeeze ??= loop("objet/colle_presse");
      r.squeeze.set(r.hold ? 0.35 : 0);
      if (r.hold && !follow && hd > 120 && hd < Infinity) voice.random(["VO-126a", "VO-126b"], "low");
      const tot = r.lines.reduce((x, l) => x + l.pts.length, 0), got = r.lines.reduce((x, l) => x + Math.min(l.p, l.pts.length), 0);
      if (got >= tot * 0.9) {
        for (const l of r.lines) { r.gLast = null; while (l.p < l.pts.length) deposit(l); }
        r.squeeze?.set(0);
        startCine();
      }
    } else if (r.ph === "cine") {
      const S = THREE.MathUtils.smoothstep, t = r.t, vg = r.vg!, F = r.fwd;
      const g = S(t, 0.3, 1.5);
      const sep = SEP + (1 - SEP) * g;
      for (const p of r.pieces) {
        if (p.m.parent !== vg) vg.add(p.m);
        p.m.visible = true;
        p.m.frustumCulled = false;
        p.m.layers.set(0);
        p.m.scale.setScalar(1);
        if (p.m.material !== r.mat && r.mat) p.m.material = r.mat;
        const c = p.m.userData.c as THREE.Vector3;
        p.m.position.set(c.x * sep, c.y, c.z * sep);
        p.m.quaternion.identity();
      }
      if (r.beads && t < 1.6) {
        const f = sep / (r.off || SEP);
        for (let i = 0; i < r.beadN; i++) { r.beads.getMatrixAt(i, r.m4); r.a.setFromMatrixPosition(r.m4).sub(W); r.a.x *= f; r.a.z *= f; r.m4.setPosition(r.a.add(W)); r.beads.setMatrixAt(i, r.m4); }
        r.beads.instanceMatrix.needsUpdate = true;
        r.off = sep;
      }
      const h = r.hd, P = r.cpose, right = r.b.set(-h.z, 0, h.x);
      const holdVase = t > 1.9 && t < 6.2;
      if (t >= 1.6 && t < 6.2) {
        const lift = S(t, 2.4, 3.0) * (1 - S(t, 5.6, 6.2)) * 0.05, walk = S(t, 4.0, 5.6);
        vg.position.copy(P).addScaledVector(h, 0.28).setY(P.y - 0.51 + lift);
        vg.rotation.z = walk > 0 && walk < 1 ? Math.sin(t * 9) * 0.02 : 0;
      } else if (t >= 6.2) {
        vg.position.copy(v.home);
        vg.rotation.z = 0;
      }
      const lb = v.label;
      const grabLab = t > 6.8 && t < 9.2;
      game.holding = holdVase;
      game.ball = holdVase;
      game.press = false;
      if (holdVase) {
        game.handle.copy(vg.position).addScaledVector(right, 0.14).addScaledVector(h, -0.05).setY(vg.position.y + 0.22);
        game.gripL.copy(vg.position).addScaledVector(right, -0.14).addScaledVector(h, -0.05).setY(vg.position.y + 0.22);
      }
      if (grabLab) {
        game.rel = 0.95;
        game.busyDur = 1e7;
        game.busyStart = performance.now() - 0.5e7;
      } else if (game.busyDur === 1e7) {
        game.busyDur = 3000;
        game.busyStart = -1e9;
      }
      if (t > 7.1) {
        r.held.copy(P).addScaledVector(h, 0.3).addScaledVector(right, 0.06).setY(P.y - 0.28);
        const take = S(t, 7.1, 7.5), put = S(t, 8.4, 9.0);
        lb.position.lerpVectors(r.lp0, r.held, take).lerp(v.lp, put);
        lb.quaternion.slerpQuaternions(r.lq0, v.lq, Math.max(take * 0.5, put));
        if (put >= 1 && !r.stuck) { r.stuck = true; sfx("objet/sticker", 0.8); }
      }
      if (grabLab) game.handle.copy(lb.position).addScaledVector(right, 0.02);
      if (t > 2.4 && !r.lab) { r.lab = true; sfx("objet/piece_pose", 0.5, 0.8); }
      if (t > 9.15) game.blink = Math.max(game.blink, S(t, 9.15, 9.5));
      if (t > 9.6) {
        game.blink = 1;
        r.ph = "done";
        game.holding = false;
        game.press = false;
        game.ball = false;
        game.finish("win");
      }
    }
  });

  return null;
}
