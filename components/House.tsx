"use client";

import { useLayoutEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { buildHouse, K, planX, planZ } from "@/lib/buildHouse";
import { CHILD, game } from "@/lib/game";

type Door = {
  group: THREE.Group;
  open: number;
  closed: number;
  target: number;
  len: number;
  mid: THREE.Vector3;
  openedAt: number;
  levers: THREE.Group[];
  lever?: THREE.Group;
  pending?: number;
  openAt?: number;
  idx: number[];
};

type Drawer = { knob: THREE.Object3D; ang?: number; at?: number; group: THREE.Group; out?: THREE.Vector3; t: number; target: number; mid: THREE.Vector3; closed: number; idx: number[] };

type HouseCtx = { doors: Door[]; drawers: Drawer[]; stool: THREE.Group; hemi: THREE.HemisphereLight; mobile: THREE.Group; kennel: { eyes: THREE.Sprite[]; grr: THREE.Sprite[]; root: THREE.Group; near: number }; fridge: { low: THREE.Object3D; high: THREE.Object3D }; vase: { mesh: THREE.Mesh; shards: THREE.Mesh[]; label: THREE.Mesh; bowl: THREE.Object3D }; dispose: () => void };

function mergeStatic(roots: THREE.Object3D[], skip: Set<THREE.Object3D>) {
  const buckets = new Map<string, { mat: THREE.Material; mesh: THREE.Mesh; geos: THREE.BufferGeometry[] }>();
  roots.forEach((root) =>
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      const mat = m.material as THREE.Material;
      if (!m.isMesh || !m.visible || skip.has(m) || Array.isArray(mat) || mat instanceof THREE.ShaderMaterial) return;
      if ((m as THREE.InstancedMesh).isInstancedMesh || Object.keys(m.geometry.morphAttributes).length || mat.vertexColors) return;
      let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      const n = g.attributes.position.count;
      const out = new THREE.BufferGeometry();
      out.setAttribute("position", g.attributes.position);
      if (!g.attributes.normal) g.computeVertexNormals();
      out.setAttribute("normal", g.attributes.normal);
      out.setAttribute("uv", g.attributes.uv ?? new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      out.applyMatrix4(m.matrixWorld);
      g = out;
      const key = `${mat.uuid}|${m.layers.mask}|${m.castShadow}|${m.receiveShadow}`;
      const b = buckets.get(key) ?? { mat, mesh: m, geos: [] };
      b.geos.push(g);
      buckets.set(key, b);
      m.visible = false;
    }),
  );
  const group = new THREE.Group();
  buckets.forEach(({ mat, mesh, geos }) => {
    const merged = new THREE.Mesh(mergeGeometries(geos), mat);
    merged.castShadow = mesh.castShadow;
    merged.receiveShadow = mesh.receiveShadow;
    merged.layers.mask = mesh.layers.mask;
    merged.matrixAutoUpdate = false;
    group.add(merged);
    geos.forEach((g) => g.dispose());
  });
  return group;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const REACH = 1.4;
const ARM = 0.55;
const SEATS = [
  { x: planX(598), z: planZ(321), L: 0.85, D: 0.38, sit: 0.05 },
  { x: planX(1224), z: planZ(162), L: 0.8, D: 0.6, sit: -0.35 },
  { x: planX(1218), z: planZ(405), L: 0.85, D: 0.66, sit: -0.4 },
  { x: planX(300), z: planZ(282) + 0.08, L: 0.22, D: 0.2, sit: 0, wc: true },
].map((q) => ({ ...q, box: new THREE.Box3(new THREE.Vector3(q.x - q.D, 0.06, q.z - q.L), new THREE.Vector3(q.x + q.D, 0.85, q.z + q.L)) }));
let seatI = 0;
const vaseBox = new THREE.Box3();
const floorRay = new THREE.Raycaster();
const hud = new THREE.Scene();
const flatQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0.7, 0));
const dirL = new THREE.DirectionalLight(0xffffff, 2.2);
let dot: THREE.Texture | null = null;
const dotTex = () => {
  if (dot) return dot;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const g = cv.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.5, "rgba(255,255,255,0.8)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  dot = new THREE.CanvasTexture(cv);
  return dot;
};
const sofaMid = new THREE.Vector3();
const DOWN = new THREE.Vector3(0, -1, 0);
const tmpV = new THREE.Vector3();

export default function House() {
  const { gl, scene, camera } = useThree();
  const ctx = useRef<HouseCtx | null>(null);
  const active = useRef<Door | null>(null);
  const activeDrawer = useRef<Drawer | null>(null);
  const stool = useRef({ pending: 0, heldAt: 0, sv: 0, box: new THREE.Box3(), held: false, idx: [] as number[], meshes: [] as THREE.Object3D[], dist: 0.5, ang: 0, mid: new THREE.Vector3(), closed: 0 });
  const waiting = useRef<{ d: Door; since: number } | null>(null);
  const pendDrawer = useRef<{ d: Drawer; since: number } | null>(null);
  const floorAt = (x: number, z: number) => {
    floorRay.set(tmpV.set(x, 0.5, z), DOWN);
    const h = floorRay.intersectObjects(scene.children, true).find((i) => { const mt = (i.object as THREE.Mesh).material as THREE.Material; return i.object.visible && (i.object as THREE.Mesh).isMesh && !i.object.userData.noCollide && !Array.isArray(mt) && mt.visible && !(mt as THREE.ShaderMaterial).isShaderMaterial; });
    return h ? h.point.y + 0.002 : 0.062;
  };
  const hudIcon = useRef<THREE.Mesh | null>(null);
  useFrame((state, delta) => {
    const ic = hudIcon.current;
    if (!ic || game.menu > 0.5 || !game.started) return;
    const { width: w, height: h } = state.size;
    ic.position.set(1 - (2 * 42) / w, -1 + (2 * 144) / h, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(0.25).add(camera.position);
    ic.quaternion.copy(camera.quaternion);
    const tt = state.clock.elapsedTime;
    ic.rotateZ(-0.38);
    ic.rotateY(-1.62 + Math.sin(tt * 0.8) * 0.15);
    ic.scale.setScalar(((36 / h) * 0.35 * 0.5) / ic.geometry.boundingSphere!.radius);
    dirL.position.copy(camera.position).add(tmpV.set(0.3, 1, 0.5));
    dirL.target.position.copy(ic.position);
    dirL.target.updateMatrixWorld();
    gl.autoClear = false;
    gl.clearDepth();
    gl.render(hud, camera);
    gl.autoClear = true;
  }, 3);
  const vaseSim = useRef({ state: 0, t: 0, spin: 0, dir: new THREE.Vector3(), axis: new THREE.Vector3(), vel: new THREE.Vector3(), lab: null as null | { v: THREE.Vector3; w: THREE.Vector3; q: THREE.Quaternion; rest: number }, ash: null as null | { grains: { pts: THREE.Points; vel: Float32Array }; dust: { pts: THREE.Points; vel: Float32Array }; pile: THREE.Mesh; t: number; y: number } });
  const tools = useRef({ ray: new THREE.Raycaster(), dir: new THREE.Vector3(), doorMeshes: [] as THREE.Object3D[], hitMeshes: [] as THREE.Object3D[] });

  useLayoutEffect(() => {
    const before = new Set(scene.children);
    const c = buildHouse(gl, scene, camera) as HouseCtx;
    ctx.current = c;
    const added = scene.children.filter((o) => !before.has(o));
    game.colliders = [];
    scene.updateMatrixWorld(true);
    added.forEach((root) =>
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && !m.userData.noCollide && !(m.material instanceof THREE.ShaderMaterial)) game.colliders.push(m);
      }),
    );
    game.boxes = game.colliders.map((o) => new THREE.Box3().setFromObject(o));
    game.fridge = c.fridge;
    tools.current.doorMeshes = [];
    c.doors.forEach((d) => {
      d.openedAt = 0;
      d.idx = [];
      d.group.traverse((o) => {
        const i = game.colliders.indexOf(o);
        if (i >= 0) d.idx.push(i);
        if ((o as THREE.Mesh).isMesh) {
          o.userData.door = d;
          tools.current.doorMeshes.push(o);
        }
      });
    });
    const drawerMeshes: THREE.Object3D[] = [];
    c.drawers.forEach((d) => {
      d.idx = [];
      d.group.traverse((o) => {
        const i = game.colliders.indexOf(o);
        if (i >= 0) d.idx.push(i);
        if ((o as THREE.Mesh).isMesh) {
          o.userData.drawer = d;
          drawerMeshes.push(o);
        }
      });
    });
    const st = stool.current;
    st.idx = [];
    st.meshes = [];
    c.stool.traverse((o) => {
      const i = game.colliders.indexOf(o);
      if (i >= 0) st.idx.push(i);
      if ((o as THREE.Mesh).isMesh) {
        o.userData.stool = true;
        st.meshes.push(o);
      }
    });
    c.vase.mesh.userData.vase = true;
    tools.current.hitMeshes = [...tools.current.doorMeshes, ...drawerMeshes, ...st.meshes, c.vase.mesh];
    const skip = new Set(tools.current.hitMeshes);
    c.vase.shards.forEach((o) => { skip.add(o); o.geometry.computeBoundingSphere(); });
    const icon = new THREE.Mesh(c.vase.shards[4].geometry, c.vase.mesh.material);
    icon.geometry.computeBoundingSphere();
    hud.add(icon, new THREE.AmbientLight(0xffffff, 1.4), dirL);
    hudIcon.current = icon;
    skip.add(c.vase.label);
    c.mobile.traverse((o) => skip.add(o));
    const merged = mergeStatic(added, skip);
    scene.add(merged);
    added.push(merged);
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    return () => {
      gl.shadowMap.autoUpdate = true;
      c.dispose();
      added.forEach((o) => scene.remove(o));
      scene.environment = null;
      game.colliders = [];
      game.boxes = [];
    };
  }, [gl, scene, camera]);

  useFrame((state, delta) => {
    const c = ctx.current;
    if (!c) return;
    const now = state.clock.elapsedTime;
    c.mobile.rotation.y = now * 0.12;
    const kn = c.kennel, cam = kn.root.worldToLocal(tmpV.copy(state.camera.position));
    kn.near += ((Math.hypot(cam.x, cam.z) < 2.6 ? 1 : 0) - kn.near) * Math.min(1, delta * 3);
    const blink = now % 3.4 < 0.13 ? 0.08 : 1, squint = 0.7 + 0.3 * Math.abs(Math.sin(now * 1.3));
    const lx = THREE.MathUtils.clamp(cam.x * 0.04, -0.035, 0.035), ly = THREE.MathUtils.clamp((cam.y - 0.3) * 0.03, -0.02, 0.03);
    kn.eyes.forEach((e) => {
      e.position.x += (e.userData.sd * 0.05 + lx - e.position.x) * Math.min(1, delta * 4);
      e.position.y += (0.21 + ly - e.position.y) * Math.min(1, delta * 4);
      e.scale.y = 0.09 * blink * squint;
      (e.material as THREE.SpriteMaterial).opacity = kn.near;
    });
    kn.grr.forEach((g, i) => {
      const t = now / 2.6 + i / 4, p = t % 1, sd = Math.floor(t) * 4 + i, a = -0.9 + ((sd * 0.618) % 1) * 1.8;
      const out = 1 - (1 - p) ** 3, k = Math.min(p * 5, 1), pop = 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
      const sh = Math.sin(now * 38 + i * 2) * 0.004 * (1 - p);
      g.position.set(Math.sin(a) * 0.38 * out + sh, 0.5 + p * 0.4, -0.36 - Math.cos(a) * 0.3 * out);
      g.scale.set(0.2 * pop, 0.1 * pop, 1);
      const m = g.material as THREE.SpriteMaterial;
      m.opacity = (p < 0.65 ? 1 : 1 - (p - 0.65) / 0.35) * kn.near;
      m.rotation = Math.sin(now * 7 + i) * 0.15;
    });
    const { ray, dir, hitMeshes } = tools.current;
    const feet = game.feet;
    const px = feet.x / K + 690, pz = feet.z / K + 300;
    const dark = feet.y < -0.3 ? 1 : px > 270 && px < 392 && pz > 84 && pz < 262 ? THREE.MathUtils.smoothstep(392 - px, 0, 40) : 0;
    game.dark += (dark - game.dark) * (1 - Math.exp(-delta * 3));
    c.hemi.intensity = 0.6 - 0.4 * game.dark;
    scene.environmentIntensity = 0.3 * (1 - game.dark);
    const flat = (v: THREE.Vector3) => Math.hypot(v.x - feet.x, v.z - feet.z);

    camera.getWorldDirection(dir);
    ray.set(camera.position, dir);
    ray.far = REACH;
    let hit: THREE.Intersection | undefined = ray.intersectObjects(hitMeshes, false)[0];
    if (hit) {
      const d0 = hit.distance;
      const blockers = game.colliders.filter((m, i) => !m.userData.door && !m.userData.drawer && !m.userData.stool && game.boxes[i].distanceToPoint(camera.position) < d0 && ray.ray.intersectsBox(game.boxes[i]));
      if (ray.intersectObjects(blockers, false).some((b) => b.distance < d0 - (hit!.object.userData.shard ? 0.1 : 0.02))) hit = undefined;
    }
    const hd = hit?.object.userData.drawer as Drawer | undefined;
    if (hd && (camera.position.x - hd.mid.x) * Math.sin(hd.closed) + (camera.position.z - hd.mid.z) * Math.cos(hd.closed) < 0) hit = undefined;
    const door = hit?.object.userData.door as Door | undefined;
    const drw = hit?.object.userData.drawer as Drawer | undefined;
    const st = stool.current;
    const onStool = !!hit?.object.userData.stool;
    const vs = vaseSim.current;
    const onVase = !!hit?.object.userData.vase && !vs.state;
    let shardHit = null as THREE.Object3D | null;
    if (vs.state >= 2) {
      let best = REACH;
      for (const sh of c.vase.shards) {
        if (!sh.visible || !sh.userData.rest) continue;
        const r = Math.max(sh.geometry.boundingSphere!.radius, 0.04);
        const d = camera.position.distanceTo(sh.position);
        if (d < best && ray.ray.distanceSqToPoint(sh.position) < r * r) { best = d; shardHit = sh; }
      }
      if (shardHit && hit && hit.distance < best) shardHit = null;
    }
    st.mid.copy(c.stool.position).setY(0.55);
    let sofaHit = false;
    if (!hit && !st.held && !game.crouch && !game.sit) {
      SEATS.forEach((q, i) => { if (!sofaHit && ray.ray.intersectBox(q.box, tmpV) && tmpV.distanceTo(camera.position) < 1.8) { sofaHit = true; seatI = i; } });
    }
    let peekHit = false;
    if (!hit && !st.held && game.crouch && !game.sit && !game.peek) {
      SEATS.forEach((q, i) => { if (!peekHit && !q.wc && ray.ray.intersectBox(q.box, tmpV) && tmpV.distanceTo(camera.position) < 1.6) { peekHit = true; seatI = i; } });
    }
    const SQ = SEATS[seatI];
    if (sofaHit) { if (SQ.wc) sofaMid.set(SQ.x, 0.62, SQ.z); else sofaMid.set(SQ.x + SQ.sit - 0.05, 0.62, THREE.MathUtils.clamp(tmpV.z, SQ.z - SQ.L + 0.3, SQ.z + SQ.L - 0.3)); }
    const looked = st.held || onStool ? st : door ?? drw;
    const free = game.locked && !game.approach && performance.now() > game.busy;
    game.hint = free && (drw ? true : !!door && door.pending === undefined && active.current !== door && waiting.current?.d !== door);
    if (st.held || onStool) game.hint = game.locked;
    if (onVase || shardHit) game.hint = free;
    if ((sofaHit && free) || (peekHit && free) || game.sit || game.peek) game.hint = game.locked;
    game.hintText = game.peek ? "Se relever" : peekHit && !looked ? "Regarder dessous" : game.sit ? "Se lever" : sofaHit && !looked ? "S'asseoir" : onVase ? "Pousser" : shardHit ? "Ramasser" : st.held ? "Lâcher" : onStool ? "Attraper" : (drw && drw.target) || (door && !drw && door.target !== door.closed) ? "Fermer" : "Ouvrir";
    game.hintOff = !!drw && drw.knob.getWorldPosition(tmpV).y - feet.y > (game.tip ? 1.25 : 1.1);
    if (game.hint && !looked && (sofaHit || game.sit || peekHit || game.peek)) {
      if (game.sit || game.peek) game.hintPos.set(0, -0.7, 0); else if (peekHit) game.hintPos.copy(tmpV).setY(Math.max(tmpV.y, 0.3)).project(camera); else game.hintPos.copy(sofaMid).project(camera);
      game.hintTilt[0] = game.hintTilt[1] = 0;
    }
    if (game.hint && (onVase || shardHit)) {
      if (shardHit) game.hintPos.copy(shardHit.position).setY(shardHit.position.y + 0.12).project(camera); else game.hintPos.copy(c.vase.mesh.position).setY(c.vase.mesh.position.y + 0.3).project(camera);
      game.hintTilt[0] = game.hintTilt[1] = 0;
    }
    if (game.hint && looked) {
      if (looked === door) { const a = door.group.rotation.y, h = door.group.position; door.mid.set(h.x + Math.cos(a) * door.len * 0.5, 1, h.z - Math.sin(a) * door.len * 0.5); }
      game.hintPos.copy(looked.mid).project(camera);
      const ca = looked === door ? door.group.rotation.y : looked.closed;
      const nx = Math.sin(ca), nz = Math.cos(ca);
      const s = Math.sign((feet.x - looked.mid.x) * nx + (feet.z - looked.mid.z) * nz) || 1;
      game.hintTilt[0] = Math.atan2(dir.x * nz - dir.z * nx, -(dir.x * nx + dir.z * nz)) * s * 0.05;
      game.hintTilt[1] = dir.y * 0.05;
    }
    const doorReady = !!door && looked === door && game.hint && !game.sit && !game.peek;
    game.hintHold = doorReady;
    if (!game.interactDown) game.holdLock = false;
    if (doorReady && game.interactDown && !game.holdLock) game.hold = Math.min(1, game.hold + delta / 0.5);
    else game.hold = Math.max(0, game.hold - delta * 4);
    if (doorReady) {
      game.interact = false;
      if (game.hold >= 1) { game.hold = 0; game.holdLock = true; game.interact = true; }
    }
    if (game.interact) {
      game.interact = false;
      if (game.peek) {
        if (performance.now() - game.peekStart > 1300) {
          game.peek = false;
          game.peekEnd = performance.now();
        }
      } else if (peekHit && free) {
        const dx = feet.x - SQ.x, dz = feet.z - SQ.z;
        const sideX = Math.abs(dx) - SQ.D > Math.abs(dz) - SQ.L;
        const nx = sideX ? Math.sign(dx) || 1 : 0, nz = sideX ? 0 : Math.sign(dz) || 1;
        game.peekFrom.copy(feet);
        game.peekPos.set(
          sideX ? SQ.x + nx * (SQ.D + 0.42) : THREE.MathUtils.clamp(feet.x, SQ.x - SQ.D + 0.2, SQ.x + SQ.D - 0.2),
          feet.y,
          sideX ? THREE.MathUtils.clamp(feet.z, SQ.z - SQ.L + 0.25, SQ.z + SQ.L - 0.25) : SQ.z + nz * (SQ.L + 0.42),
        );
        game.peekYaw = Math.atan2(nx, nz);
        game.peek = true;
        game.peekStart = performance.now();
      } else if (game.sit) {
        if (performance.now() - game.sitStart > (game.sitApproach + 1.15) * 1000) {
          game.sit = false;
          game.standStart = performance.now();
          game.sitFrom.copy(game.feet);
          game.standTo.copy(game.sitPos).addScaledVector(game.sitDir, 0.67).setY(0.06);
        }
      } else if (sofaHit && free) {
        game.sit = true;
        game.sitStart = performance.now();
        game.sitFrom.copy(game.feet);
        game.sitPos.set(SQ.x + SQ.sit, 0.42, sofaMid.z);
        game.sitDir.set(SQ.wc ? 0 : -1, 0, SQ.wc ? 1 : 0);
        game.sitYaw = Math.atan2(-game.sitDir.x, -game.sitDir.z);
        if (SQ.wc) {
          game.seatY = 0.545;
          game.sitPos.y = game.seatY - 0.09;
          game.sitPath = [game.feet.clone(), game.sitPos.clone().addScaledVector(game.sitDir, 0.42).setY(0.06)];
        } else {
          ray.set(tmpV.set(game.sitPos.x - 0.12, 1.2, game.sitPos.z), DOWN);
          ray.far = 1.2;
          const seat = ray.intersectObjects(scene.children, true).find((h) => {
            const m = (h.object as THREE.Mesh).material as THREE.Material;
            return (h.object as THREE.Mesh).isMesh && m.visible && !(m instanceof THREE.ShaderMaterial);
          });
          game.seatY = seat ? seat.point.y : 0.45;
          game.sitPos.y = game.seatY - 0.09;
          const front = new THREE.Vector3(game.sitPos.x - 0.42, 0.06, sofaMid.z);
          const path = [game.feet.clone()];
          if (game.feet.x > SQ.x - SQ.D - 0.05) {
            const ze = SQ.z + (Math.sign(game.feet.z - SQ.z) || 1) * (SQ.L + 0.3);
            if (Math.abs(game.feet.z - SQ.z) < SQ.L + 0.25) path.push(new THREE.Vector3(Math.max(game.feet.x, SQ.x + SQ.D + 0.1), 0.06, ze));
            path.push(new THREE.Vector3(SQ.x - SQ.D - 0.3, 0.06, ze));
          }
          path.push(front);
          game.sitPath = path;
        }
        const path = game.sitPath;
        let len = 0;
        for (let i = 1; i < path.length; i++) len += path[i].distanceTo(path[i - 1]);
        game.sitApproach = Math.max(0.45, len / 1.3);
      } else if (st.held) {
        st.held = false;
        game.press = false;
        c.stool.rotation.x = c.stool.rotation.z = 0;
        c.stool.position.y = 0;
        game.holding = false;
        st.meshes.forEach((o) => { o.userData.held = false; o.castShadow = true; });
        gl.shadowMap.needsUpdate = true;
      } else if (shardHit && free) {
        shardHit.visible = false;
        shardHit.position.y = -10;
        game.shards++;
        game.poke = performance.now();
        gl.shadowMap.needsUpdate = true;
      } else if (onVase && free) {
        const m = c.vase.mesh;
        const dx = camera.position.x - m.position.x, dz = camera.position.z - m.position.z, dl = Math.hypot(dx, dz) || 1;
        vs.dir.set(dx / dl, 0, dz / dl);
        vs.axis.set(vs.dir.z, 0, -vs.dir.x);
        vs.state = 1;
        m.attach(c.vase.label);
        vs.vel.copy(vs.dir).multiplyScalar(0.7);
        vs.spin = 0;
        vs.t = 0;
        game.poke = performance.now();
      } else if (onStool && free && !st.pending) {
        const sp = c.stool.position, r = c.stool.rotation.y;
        const side = Math.round(wrap(Math.atan2(feet.x - sp.x, feet.z - sp.z) - r) / (Math.PI / 2)) * (Math.PI / 2);
        st.ang = -side;
        game.stand.set(sp.x + Math.sin(r + side) * 0.4, feet.y, sp.z + Math.cos(r + side) * 0.4);
        game.handle.set(sp.x, 0.4, sp.z);
        game.approach = true;
        st.pending = now;
      } else if (drw && free && !game.hintOff) {
        drw.knob.getWorldPosition(tmpV);
        const far = flat(tmpV) - ARM;
        if (far > 0) {
          const dx = tmpV.x - feet.x, dz = tmpV.z - feet.z, dl = Math.hypot(dx, dz);
          game.stand.set(feet.x + (dx / dl) * far, feet.y, feet.z + (dz / dl) * far);
          game.approach = true;
        }
        pendDrawer.current = { d: drw, since: now };
      }
      const d = door;
      if (d) {
        if (d.target === d.closed) {
          const h = d.group.position;
          d.pending = d.open;
          d.openAt = Infinity;
          d.openedAt = Infinity;
          const nx = Math.sin(d.closed), nz = Math.cos(d.closed);
          const side = Math.sign((feet.x - h.x) * nx + (feet.z - h.z) * nz) || 1;
          const swing = Math.sign(Math.cos(d.open) * nx - Math.sin(d.open) * nz);
          game.pull = swing === side;
          game.push.set(-nx * side, 0, -nz * side).multiplyScalar(game.pull ? -1 : 1);
          d.lever = d.levers[side > 0 ? 1 : 0];
          d.lever.localToWorld(game.handle.set(-0.07, 0, (side > 0 ? 1 : -1) * 0.052));
          game.stand.set(game.handle.x + nx * side * 0.3 - Math.cos(d.closed) * 0.12, feet.y, game.handle.z + nz * side * 0.3 + Math.sin(d.closed) * 0.12);
          game.approach = true;
          waiting.current = { d, since: now };
        } else {
          d.target = d.closed;
        }
      }
    }

    const pd = pendDrawer.current;
    if (pd && (!game.approach || flat(game.stand) < 0.05 || now - pd.since > 2)) {
      game.approach = false;
      game.pull = false;
      game.push.set(0, 0, 0);
      game.busyDur = 1500;
      game.rel = 0.72;
      game.busyStart = performance.now();
      game.busy = game.busyStart + game.busyDur;
      pd.d.at = now + 0.3;
      pd.d.knob.getWorldPosition(game.handle);
      activeDrawer.current = pd.d;
      pendDrawer.current = null;
    }
    const w = waiting.current;
    if (w && (flat(game.stand) < 0.05 || now - w.since > 2.5)) {
      game.approach = false;
      game.busyStart = performance.now();
      game.busy = game.busyStart + 3000;
      game.busyDur = 3000;
      game.rel = game.pull ? 0.36 : 0.82;
      w.d.openAt = now + (game.pull ? 0.75 : 0.85);
      w.d.openedAt = w.d.openAt;
      active.current = w.d;
      waiting.current = null;
    }
    if (active.current) {
      const a = active.current, lv = a.lever!;
      const dp = (performance.now() - game.busyStart) / 3000;
      const S = THREE.MathUtils.smoothstep;
      const push = S(dp, 0.19, 0.27) * (1 - S(dp, 0.4, 0.48)) * 0.6;
      a.levers.forEach((l) => (l.rotation.z = push));
      a.group.updateMatrixWorld(true);
      lv.localToWorld(game.handle.set(-0.07, 0, Math.sign(lv.position.z) * 0.052));
      if (performance.now() > game.busy) { a.levers.forEach((l) => (l.rotation.z = 0)); active.current = null; }
    }

    if (st.pending && (flat(game.stand) < 0.05 || now - st.pending > 2)) {
      st.pending = 0;
      game.approach = false;
      st.held = true;
      st.heldAt = now;
      st.dist = 0.4;
      game.holding = true;
      st.meshes.forEach((o) => { o.userData.held = true; o.castShadow = false; });
      gl.shadowMap.needsUpdate = true;
    }
    if (vs.state === 1) {
      const m = c.vase.mesh;
      vs.t += delta;
      vs.spin = Math.min(vs.spin + delta * 9, 5);
      m.rotateOnWorldAxis(vs.axis, vs.spin * delta);
      m.position.addScaledVector(vs.vel, delta);
      if (vs.t > 0.18) vs.vel.y -= 9.8 * delta;
      gl.shadowMap.needsUpdate = true;
      if (m.position.y < 0.1) {
        vs.state = 2;
        m.visible = false;
        m.updateMatrixWorld();
        c.vase.shards.forEach((sh, i) => {
          const cc = sh.userData.c as THREE.Vector3;
          sh.position.copy(cc).applyMatrix4(m.matrixWorld);
          sh.quaternion.copy(m.quaternion);
          sh.visible = true;
          const rx = sh.position.x - m.position.x, rz = sh.position.z - m.position.z, rl = Math.hypot(rx, rz) || 1;
          const sp = 0.35 + ((i * 7) % 5) * 0.12;
          sh.userData.v = new THREE.Vector3((rx / rl) * sp + vs.dir.x * 0.3, 0.5 + ((i * 3) % 4) * 0.2, (rz / rl) * sp + vs.dir.z * 0.3);
          sh.userData.w = new THREE.Vector3(Math.sin(i * 2.1) * 9, Math.cos(i * 1.7) * 9, Math.sin(i * 3.3) * 9);
          sh.userData.rest = false;
          sh.userData.fy = undefined;
        });
        const vol = (o: THREE.Mesh) => o.geometry.boundingBox!.getSize(tmpV).toArray().reduce((a, b) => a * b, 1);
        const tiny = c.vase.shards.reduce((a, b) => (vol(b) < vol(a) ? b : a));
        const bw = c.vase.bowl.getWorldPosition(new THREE.Vector3());
        const T = 0.6;
        bw.y += 0.022;
        tiny.userData.v = new THREE.Vector3((bw.x - tiny.position.x) / T, (bw.y - tiny.position.y + 4.9 * T * T) / T, (bw.z - tiny.position.z) / T);
        tiny.userData.fy = bw.y;
        tiny.userData.bowl = true;
        tiny.userData.tb = T;
        tiny.userData.to = bw;
        const sofa = c.vase.shards.filter((o) => o !== tiny).reduce((a, b) => (vol(b) < vol(a) ? b : a));
        const sf = new THREE.Vector3(planX(566), 0.08, planZ(334)), Ts = 0.9;
        sofa.userData.v = new THREE.Vector3((sf.x - sofa.position.x) / Ts, (sf.y - sofa.position.y + 4.9 * Ts * Ts) / Ts, (sf.z - sofa.position.z) / Ts);
        sofa.userData.tb = Ts;
        sofa.userData.to = sf;
        sofa.userData.bowl = true;
        sofa.userData.slide = new THREE.Vector3(planX(600), 0.062 + sofa.geometry.boundingBox!.getSize(tmpV).z / 2, planZ(330));
        const lb = c.vase.label;
        scene.attach(lb);
        vs.lab = { v: new THREE.Vector3(vs.dir.x * 1.1, 1.2, vs.dir.z * 1.1), w: new THREE.Vector3(2, 5, 3), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.random() * 6.28, Math.PI / 2, "YXZ")), rest: 0 };
        const at = m.position.clone();
        at.y = floorAt(at.x, at.z) + 0.01;
        const mk = (n: number, col: number, size: number, op: number) => {
          const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3);
          for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2, r = Math.random() * 0.06;
            pos.set([at.x + Math.cos(a) * r, at.y + Math.random() * 0.08, at.z + Math.sin(a) * r], i * 3);
            const sp = 0.2 + Math.random() * (op < 1 ? 0.5 : 1.1);
            vel.set([Math.cos(a) * sp + vs.dir.x * 0.3, 0.2 + Math.random() * (op < 1 ? 0.7 : 1.3), Math.sin(a) * sp + vs.dir.z * 0.3], i * 3);
          }
          const g = new THREE.BufferGeometry();
          g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
          const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: col, size, map: dotTex(), alphaTest: op < 1 ? 0.01 : 0.4, transparent: op < 1, opacity: op, depthWrite: op >= 1 }));
          pts.frustumCulled = false;
          scene.add(pts);
          return { pts, vel };
        };
        const pileShape = new THREE.Shape();
        for (let i = 0; i <= 28; i++) {
          const a = (i / 28) * Math.PI * 2, r = 0.13 * (0.75 + 0.25 * Math.sin(a * 3 + 1) * Math.cos(a * 5));
          if (i) pileShape.lineTo(Math.cos(a) * r, Math.sin(a) * r); else pileShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        const pile = new THREE.Mesh(new THREE.ShapeGeometry(pileShape), new THREE.MeshStandardMaterial({ color: 0x625e5a, roughness: 1 }));
        pile.rotation.x = -Math.PI / 2;
        pile.position.set(at.x + vs.dir.x * 0.08, at.y - 0.008, at.z + vs.dir.z * 0.08);
        pile.scale.setScalar(0.01);
        pile.receiveShadow = true;
        scene.add(pile);
        vs.ash = { grains: mk(70, 0x5a5652, 0.01, 1), dust: mk(50, 0xa29c94, 0.05, 0.5), pile, t: 0, y: at.y - 0.006 };
      }
    } else if (vs.state === 2) {
      let moving = false;
      c.vase.shards.forEach((sh) => {
        if (sh.userData.rest) return;
        moving = true;
        const v = sh.userData.v as THREE.Vector3, w = sh.userData.w as THREE.Vector3;
        v.y -= 9.8 * delta;
        sh.position.addScaledVector(v, delta);
        const wl = w.length();
        if (wl > 0.01) sh.rotateOnWorldAxis(tmpV.copy(w).divideScalar(wl), wl * delta);
        if (!sh.userData.bowl && sh.position.x < planX(400)) { sh.position.x = planX(400); v.x = Math.abs(v.x) * 0.3; }
        sh.updateMatrixWorld();
        vaseBox.setFromObject(sh, true);
        if (sh.userData.bowl) {
          sh.userData.tb -= delta;
          if (sh.userData.tb <= 0) {
            const sl = sh.userData.slide as THREE.Vector3 | undefined;
            if (!sl) { sh.position.copy(sh.userData.to); sh.userData.rest = true; return; }
            w.set(0, 0, 0);
            v.set(0, 0, 0);
            sh.quaternion.slerp(flatQ, Math.min(1, delta * 12));
            sh.position.lerp(sl, Math.min(1, delta * 4));
            if (sh.position.distanceTo(sl) < 0.01) { sh.position.copy(sl); sh.quaternion.copy(flatQ); sh.userData.rest = true; }
            return;
          }
          return;
        }
        if (sh.userData.fy === undefined && vaseBox.min.y < 0.3) sh.userData.fy = floorAt(sh.position.x, sh.position.z);
        const fy = (sh.userData.fy as number | undefined) ?? 0.062;
        if (vaseBox.min.y < fy) {
          sh.position.y += fy - vaseBox.min.y;
          if (sh.userData.bowl) { v.set(0, 0, 0); w.set(0, 0, 0); sh.userData.rest = true; return; }
          v.y = Math.abs(v.y) * 0.28;
          v.x *= 0.55;
          v.z *= 0.55;
          w.multiplyScalar(0.45);
          if (v.y < 0.25 && Math.hypot(v.x, v.z) < 0.08) sh.userData.rest = true;
        }
      });
      gl.shadowMap.needsUpdate = true;
      if (!moving) vs.state = 3;
    }
    const lab = vs.lab;
    if (lab && lab.rest < 1) {
      const lb = c.vase.label;
      if (!lab.rest && lb.position.y > 0.12) {
        lab.v.y -= 9.8 * delta;
        lab.v.multiplyScalar(Math.exp(-delta * 1.5));
        lb.position.addScaledVector(lab.v, delta);
        lb.rotateOnWorldAxis(tmpV.copy(lab.w).normalize(), lab.w.length() * delta);
        if (lb.position.x < planX(402)) lb.position.x = planX(402);
      } else {
        lab.rest = Math.min(1, lab.rest + delta * 3.5);
        lb.position.y += (-0.06 - lb.position.y) * Math.min(1, delta * 10);
        lb.quaternion.slerp(lab.q, Math.min(1, delta * 10));
        if (lab.rest >= 1) { lb.position.y = -0.06; lb.quaternion.copy(lab.q); }
      }
    }
    const ash = vs.ash;
    if (ash && ash.t < 6) {
      ash.t += delta;
      ash.pile.scale.setScalar(Math.min(1, 0.01 + ash.t * 1.6));
      ([[ash.grains, 9.8, 0.4], [ash.dust, 0.5, 2.2]] as const).forEach(([sys, grav, drag]) => {
        const pa = sys.pts.geometry.attributes.position as THREE.BufferAttribute, p = pa.array as Float32Array, v = sys.vel;
        const k = Math.exp(-drag * delta);
        for (let i = 0; i < p.length; i += 3) {
          if (p[i + 1] <= ash.y && v[i + 1] === 0) continue;
          v[i] *= k;
          v[i + 2] *= k;
          v[i + 1] = v[i + 1] * k - grav * delta;
          p[i] += v[i] * delta;
          p[i + 1] += v[i + 1] * delta;
          p[i + 2] += v[i + 2] * delta;
          if (p[i] < planX(399)) { p[i] = planX(399); v[i] = 0; }
          if (p[i + 1] < ash.y) { p[i + 1] = ash.y; v[i] = v[i + 1] = v[i + 2] = 0; }
        }
        pa.needsUpdate = true;
      });
      (ash.dust.pts.material as THREE.PointsMaterial).opacity = 0.55 * Math.max(0, 1 - ash.t / 3.5);
      if (ash.t >= 3.5) ash.dust.pts.visible = false;
    }
    if (st.held) {
      const ox = c.stool.position.x, oz = c.stool.position.z, oy = c.stool.rotation.y;
      const yaw = Math.atan2(-dir.x, -dir.z);
      const ramp = THREE.MathUtils.smoothstep(now - st.heldAt, 0.1, 0.45);
      const k = (1 - Math.exp(-delta * 7)) * ramp, kr = (1 - Math.exp(-delta * 3.5)) * ramp;
      const tx = feet.x - Math.sin(yaw) * st.dist, tz = feet.z - Math.cos(yaw) * st.dist;
      c.stool.position.x += (tx - ox) * k;
      c.stool.position.z += (tz - oz) * k;
      const lag = Math.hypot(c.stool.position.x - tx, c.stool.position.z - tz), ml = 0.1 + 0.5 * (1 - ramp);
      if (lag > ml) { c.stool.position.x = tx + (c.stool.position.x - tx) * ml / lag; c.stool.position.z = tz + (c.stool.position.z - tz) * ml / lag; }
      c.stool.rotation.y += wrap(yaw + st.ang - oy) * kr;
      const sv = Math.min(1, Math.hypot(c.stool.position.x - ox, c.stool.position.z - oz) / Math.max(delta, 1e-3) / 0.8);
      st.sv += (sv - st.sv) * (1 - Math.exp(-delta * 8));
      c.stool.rotation.z = Math.sin(now * 17) * 0.012 * st.sv;
      c.stool.rotation.x = Math.sin(now * 11 + 1) * 0.008 * st.sv;
      c.stool.position.y = Math.abs(Math.sin(now * 17)) * 0.004 * st.sv;
      c.stool.updateMatrixWorld(true);
      st.box.setFromObject(c.stool);
      st.box.min.y = 0.12;
      st.box.expandByScalar(-0.01);
      const hitIdx = game.boxes.findIndex((b, i) => b.max.y > 0.12 && !st.idx.includes(i) && b.intersectsBox(st.box));
      const blockedStool = hitIdx >= 0;
      if (blockedStool) {
        c.stool.position.x = ox;
        c.stool.position.z = oz;
        c.stool.rotation.y = oy;
        c.stool.updateMatrixWorld(true);
      }
      st.meshes.forEach((o) => (o.userData.held = !blockedStool));
      c.stool.worldToLocal(tmpV.copy(feet));
      const pl = Math.hypot(tmpV.x, tmpV.z - 0.1) || 1, ux = tmpV.x / pl, uz = (tmpV.z - 0.1) / pl;
      const ex = Math.abs(ux) > 1e-3 ? 0.17 / Math.abs(ux) : 1e9, ezz = Math.abs(uz) > 1e-3 ? 0.08 / Math.abs(uz) : 1e9, e = Math.min(ex, ezz);
      const hx = ux * e, hz = 0.1 + uz * e;
      const sx = Math.abs(ux) > Math.abs(uz) ? 0 : 0.13, sz = Math.abs(ux) > Math.abs(uz) ? 0.07 : 0;
      st.dist += (Math.max(0.28, 0.34 + hx * ux + hz * uz) - st.dist) * (1 - Math.exp(-delta * 4));
      game.handle.set(hx + sx, 0.54, hz + sz);
      game.gripL.set(hx - sx, 0.54, hz - sz);
      c.stool.localToWorld(game.handle);
      c.stool.localToWorld(game.gripL);
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      if ((game.handle.x - game.gripL.x) * rx + (game.handle.z - game.gripL.z) * rz < 0) { tmpV.copy(game.handle); game.handle.copy(game.gripL); game.gripL.copy(tmpV); }
      game.press = true;
      st.idx.forEach((i) => game.boxes[i].setFromObject(game.colliders[i]));
    }
    const ad = activeDrawer.current;
    if (ad) {
      if (ad.at !== undefined && now >= ad.at) { ad.target = ad.target ? 0 : 1; ad.at = undefined; }
      ad.knob.getWorldPosition(game.handle);
      if (performance.now() > game.busy) activeDrawer.current = null;
    }
    const pinned = game.shoveBlocked;
    game.shove.set(0, 0, 0);
    const pushOut = (idx: number[], fx: number, fz: number) => {
      let hitAny = false;
      idx.forEach((i) => {
        const b = game.boxes[i];
        if (b.max.y < feet.y + 0.1 || b.min.y > feet.y + 1.0) return;
        const cx = THREE.MathUtils.clamp(feet.x, b.min.x, b.max.x), cz = THREE.MathUtils.clamp(feet.z, b.min.z, b.max.z);
        let dx = feet.x - cx, dz = feet.z - cz;
        const dd = Math.hypot(dx, dz), r = CHILD.radius + 0.02;
        if (dd >= r) return;
        hitAny = true;
        if (dd > 1e-4) { dx /= dd; dz /= dd; } else { const fl = Math.hypot(fx, fz) || 1; dx = fx / fl; dz = fz / fl; }
        game.shove.x += dx * (r - dd);
        game.shove.z += dz * (r - dd);
      });
      return hitAny;
    };
    c.drawers.forEach((d) => {
      if (Math.abs(d.target - d.t) < 0.001) return;
      const pt = d.t;
      d.t += (d.target - d.t) * (1 - Math.exp(-delta * 4));
      const apply = () => {
        if (d.ang !== undefined) d.group.rotation.y = d.ang * d.t;
        else d.group.position.copy(d.out!).multiplyScalar(d.t);
        d.group.updateMatrixWorld(true);
        d.idx.forEach((i) => game.boxes[i].setFromObject(game.colliders[i]));
      };
      apply();
      d.group.getWorldPosition(tmpV);
      const ox = d.out ? d.out.x : feet.x - tmpV.x, oz = d.out ? d.out.z : feet.z - tmpV.z;
      if (pushOut(d.idx, ox, oz) && pinned && d.t > pt) { d.t = pt; apply(); }
      gl.shadowMap.needsUpdate = true;
    });

    c.doors.forEach((d) => {
      if (d.pending !== undefined && now >= (d.openAt ?? 0)) { d.target = d.pending; d.pending = undefined; }
      const diff = wrap(d.target - d.group.rotation.y);
      if (Math.abs(diff) < 0.0005) return;
      const pr = d.group.rotation.y;
      d.group.rotation.y += diff * (1 - Math.exp(-delta * (d.target === d.closed ? 3 : 2.2)));
      gl.shadowMap.needsUpdate = true;
      d.group.updateMatrixWorld(true);
      const h = d.group.position, a = d.group.rotation.y;
      const ux = Math.cos(a), uz = -Math.sin(a);
      const rx = feet.x - h.x, rz = feet.z - h.z;
      const along = THREE.MathUtils.clamp(rx * ux + rz * uz, 0, d.len);
      const px = rx - ux * along, pz = rz - uz * along, pd = Math.hypot(px, pz), r = CHILD.radius + 0.05;
      if (pd < r && feet.y < 1.5) {
        const side = Math.sign(rx * Math.sin(pr) + rz * Math.cos(pr)) || 1;
        const nx = Math.sin(a) * side, nz = Math.cos(a) * side;
        game.shove.x += nx * (r - pd);
        game.shove.z += nz * (r - pd);
        if (pinned) { d.group.rotation.y = pr; d.group.updateMatrixWorld(true); }
      }
      d.idx.forEach((i) => game.boxes[i].setFromObject(game.colliders[i]));
    });
  });

  return null;
}
