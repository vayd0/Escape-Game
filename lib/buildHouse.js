import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const T = { ...THREE, RoundedBoxGeometry, RoomEnvironment };

export const K = 0.0172;
export const planX = (p) => (p - 690) * K;
export const planZ = (p) => (p - 300) * K;

export function buildHouse(renderer, scene, camera) {
const ctx = {};
var pmrem = new T.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new T.RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;


var hemi = new T.HemisphereLight(0xe8eefc, 0xc9a07a, 0.7);
scene.add(hemi);
var sun = new T.DirectionalLight(0xffe2b8, 2.8);
sun.position.set(-8, 13, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -15; sun.shadow.camera.right = 15;
sun.shadow.camera.top = 12; sun.shadow.camera.bottom = -12;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 50;
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 10; sun.shadow.blurSamples = 16;
scene.add(sun);

var NOISE = [
'varying vec3 vClayPos;',
'float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }',
'float vn(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);',
' return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),',
'  mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }',
'float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p *= 2.03; a *= 0.5; } return s; }'
].join('\n');
var X = function (p) { return (p - 690) * K; };
var Z = function (p) { return (p - 300) * K; };
var mats = {};
var OAK, LINEN;
var texLoader = new T.TextureLoader();
var pbr0 = function (id) {
var o = {};
[['map', 'diff'], ['nmap', 'nor'], ['rmap', 'rough']].forEach(function (e) {
var t = texLoader.load('/textures/' + id + '/' + e[1] + '.jpg');
t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8;
if (e[0] === 'map') t.colorSpace = T.SRGBColorSpace;
o[e[0]] = t;
});
return o;
};
OAK = pbr0('oak_veneer_01'); LINEN = pbr0('rough_linen');

var clayShader = function (m, o) {
if (!o.pat) return m;
m.onBeforeCompile = function (sh) {
sh.uniforms.uPat = { value: o.pat };
sh.uniforms.uOak = { value: OAK.map };
sh.vertexShader = 'varying vec3 vClayPos;\n' + sh.vertexShader.replace('#include <begin_vertex>',
'#include <begin_vertex>\nvClayPos = (modelMatrix * vec4(position, 1.0)).xyz;');
sh.fragmentShader = NOISE + '\nuniform float uPat;\nuniform sampler2D uOak;\n' + sh.fragmentShader
.replace('#include <color_fragment>', [
'#include <color_fragment>',
'float patRough = -1.0; float patH = 0.0; float patFar = 1.0;',
'if (uPat < 1.5) {',
'  float pw = 0.19; float pl = 1.7;',
'  float r = floor(vClayPos.z / pw); float fv = fract(vClayPos.z / pw);',
'  float ux = (vClayPos.x + h3(vec3(r, 1.0, 9.0)) * pl) / pl; float c = floor(ux); float fu = fract(ux);',
'  float fw = clamp(fwidth(vClayPos.z / pw) * 1.5, 0.01, 0.5); float fx = clamp(fwidth(ux) * 1.5, 0.002, 0.2);',
'  float seam = smoothstep(0.0, fw, fv) * smoothstep(1.0, 1.0 - fw, fv) * smoothstep(0.0, fx, fu) * smoothstep(1.0, 1.0 - fx, fu);',
'  float far = smoothstep(0.06, 0.35, fw); seam = mix(seam, 0.9, far); patFar = far;',
'  float id = h3(vec3(c, r, 7.0)); float id2 = h3(vec3(r, c, 3.0));',
'  vec2 puv = vec2(fv * pw * 0.8 + id * 0.73, fu * pl * 0.55 + id2 * 0.61);',
'  vec3 wood = texture2D(uOak, puv).rgb;',
'  float wl = dot(wood, vec3(0.333));',
'  vec3 tint = mix(vec3(1.12, 0.98, 0.82), vec3(0.9, 0.76, 0.6), id) * mix(1.05, 0.93, id2);',
'  diffuseColor.rgb *= wood * tint * (0.5 + 0.5 * seam);',
'  float bv = smoothstep(0.0, 0.03, fv) * smoothstep(1.0, 0.97, fv) * smoothstep(0.0, 0.004, fu) * smoothstep(1.0, 0.996, fu);',
'  patH = 0.0015 * bv + 0.0006 * wl + 0.0003 * sin(fv * 40.0 + id * 20.0);',
'  patRough = mix(0.78, 0.66, id2) + wl * 0.1;',
'} else {',
'  vec2 q = vClayPos.xz / 0.3; vec2 t = fract(q); vec2 w = clamp(fwidth(q) * 1.5, 0.015, 0.5);',
'  vec2 gg = smoothstep(vec2(0.0), w, t) * smoothstep(vec2(1.0), 1.0 - w, t); float g = mix(gg.x * gg.y, 0.9, smoothstep(0.1, 0.45, max(w.x, w.y)));',
'  diffuseColor.rgb *= 0.7 + 0.3 * g;',
'}'].join('\n'))
.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (patRough > 0.0) roughnessFactor = patRough;')
.replace('#include <normal_fragment_maps>', ['#include <normal_fragment_maps>',
'if (uPat < 1.5 && patFar < 0.99) {',
'  vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);',
'  float hx = dFdx(patH), hy = dFdy(patH);',
'  vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);',
'  vec3 grad = sign(det) * (hx * r1 + hy * r2) * (1.0 - patFar);',
'  normal = normalize(abs(det) * normal - grad);',
'}'].join('\n'));
};
m.customProgramCacheKey = function () { return 'pat' + o.pat; };
return m;
};
var clay = function (hex, opts) {
opts = opts || {};
var k = hex + ':' + JSON.stringify(Object.keys(opts).map(function (kk) { var v = opts[kk]; return [kk, v && v.isTexture ? v.uuid : v]; }));
if (!mats[k]) {
var m = new T.MeshPhysicalMaterial({ color: hex, roughness: opts.rough || 0.5, specularIntensity: opts.spec == null ? 0.5 : opts.spec, clearcoat: opts.coat || 0, clearcoatRoughness: 0.08 });
if (opts.map) m.map = opts.map;
if (opts.nmap) m.normalMap = opts.nmap;
if (opts.rmap) { m.roughnessMap = opts.rmap; m.roughness = 1; }
if (opts.bump) { m.bumpMap = opts.bump; m.bumpScale = opts.bs || 1.2; }
if (opts.emissive) { m.emissive = new T.Color(opts.emissive); m.emissiveIntensity = opts.ei || 1; if (opts.emap) m.emissiveMap = opts.emap; }
mats[k] = clayShader(m, { pat: opts.pat || 0 });
}
return mats[k];
};
var M = function (hex) { return typeof hex === 'object' ? hex : clay(hex); };
var matte = function (hex) { return clay(hex, { rough: 0.7, spec: 0.3, rim: 0.07 }); };
var oak = clay(0xffffff, { spec: 0.4, map: OAK.map, nmap: OAK.nmap, rmap: OAK.rmap });
var linen = function (hex) { return clay(hex, { spec: 0.2, nmap: LINEN.nmap, rmap: LINEN.rmap }); };
var group = scene;
var put = function (m) { m.castShadow = true; m.receiveShadow = true; group.add(m); return m; };
var hardM = function (m) { return group === roof || m === wallMat || m === caveStone || m === floorM || m === capMat || m === matte(WALLIN) || m.transparent || !!m.clippingPlanes || m.visible === false; };
var softR = function (w, h, d, r, m) {
var lim = Math.min(w, h, d) / 2 - 0.001;
var soft = Math.max(w, h, d) < 1.25 && !hardM(m);
return Math.max(0.001, Math.min(soft ? Math.min(Math.max(r == null ? 0.012 : r, 0.012), 0.03) : (r == null ? 0.006 : Math.min(r, 0.008)), lim));
};
var box = function (x1, y1, x2, y2, h1, h2, mat, r) {
var w = (x2 - x1) * K, d = (y2 - y1) * K, h = (h2 - h1) / 100;
var mm = M(mat);
var m = new T.Mesh(new T.RoundedBoxGeometry(w, h, d, 2, softR(w, h, d, r, mm)), mm);
m.position.set(X((x1 + x2) / 2), (h1 + h2) / 200, Z((y1 + y2) / 2));
return put(m);
};
var puffGeo = function (w, h, d, r, puff, side) {
var g = new T.RoundedBoxGeometry(w, h, d, 10, r);
var pa = g.attributes.position;
for (var i = 0; i < pa.count; i++) {
var x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
var nx = x / (w / 2), ny = y / (h / 2), nz = z / (d / 2);
var inner = Math.max(0, 1 - nx * nx) * Math.max(0, 1 - nz * nz);
if (y > 0) y += puff * h * inner * Math.min(1, ny + 0.2);
var sb = (side == null ? 0.05 : side) * Math.max(0, 1 - ny * ny);
x *= 1 + sb * Math.max(0, 1 - nz * nz); z *= 1 + sb * Math.max(0, 1 - nx * nx);
pa.setXYZ(i, x, y, z);
}
g.computeVertexNormals();
return g;
};
var pbox = function (x1, y1, x2, y2, h1, h2, mat, r, puff, side) {
var w = (x2 - x1) * K, d = (y2 - y1) * K, h = (h2 - h1) / 100;
var m = new T.Mesh(puffGeo(w, h, d, Math.min(r, w / 2 - 0.001, d / 2 - 0.001, h / 2 - 0.001), puff, side), M(mat));
m.position.set(X((x1 + x2) / 2), (h1 + h2) / 200, Z((y1 + y2) / 2));
return put(m);
};
var cb = function (px, py, w, d, h1, h2, mat, r, ry) {
var mm = M(mat);
var m = new T.Mesh(new T.RoundedBoxGeometry(w / 100, (h2 - h1) / 100, d / 100, 2, softR(w / 100, (h2 - h1) / 100, d / 100, r, mm)), mm);
m.position.set(X(px), (h1 + h2) / 200, Z(py)); if (ry) m.rotation.y = ry;
return put(m);
};
var cyl = function (px, py, rt, rb, h1, h2, mat, seg) {
var m = new T.Mesh(new T.CylinderGeometry(rt / 100, rb / 100, (h2 - h1) / 100, seg ? Math.max(seg, 24) : 64), M(mat));
m.position.set(X(px), (h1 + h2) / 200, Z(py));
return put(m);
};
var ball = function (px, py, h, rad, mat) {
var m = new T.Mesh(new T.SphereGeometry(rad / 100, 48, 32), M(mat));
m.position.set(X(px), h / 100, Z(py));
return put(m);
};
var tex = function (w, h, draw, linear) {
var c = document.createElement('canvas'); c.width = w; c.height = h;
draw(c.getContext('2d'), w, h);
var t = new T.CanvasTexture(c); if (!linear) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { var g = c.getContext('2d'); g.clearRect(0, 0, w, h); draw(g, w, h); t.needsUpdate = true; });
return t;
};
var rndT = (function () { var sd = 11; return function () { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }; })();
var weave = function (rep) {
var t = tex(256, 256, function (g, w, h) {
g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
for (var y = 0; y < h; y += 8) for (var x = 0; x < w; x += 8) {
var o = ((x + y) / 8) % 2;
g.fillStyle = o ? '#b4b4b4' : '#5a5a5a'; g.fillRect(x + 1, y + (o ? 0 : 2), 6, 4);
g.fillStyle = o ? '#6a6a6a' : '#a8a8a8'; g.fillRect(x + (o ? 2 : 0), y + 1, 4, 6);
}
for (var i = 0; i < 1500; i++) { g.fillStyle = 'rgba(' + (rndT() > 0.5 ? '255,255,255' : '0,0,0') + ',0.12)'; g.fillRect(rndT() * w, rndT() * h, 2, 2); }
}, true);
t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep);
return t;
};
var fabricBump = weave(18), rugBump = weave(26);
var grainBump = tex(512, 512, function (g, w, h) {
g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
for (var i = 0; i < 220; i++) { var y = rndT() * h; g.strokeStyle = 'rgba(' + (rndT() > 0.5 ? '255,255,255' : '0,0,0') + ',' + (0.08 + rndT() * 0.18) + ')'; g.lineWidth = 1 + rndT() * 2; g.beginPath(); g.moveTo(0, y); for (var x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + i) * 3); g.stroke(); }
}, true);
grainBump.wrapS = grainBump.wrapT = T.RepeatWrapping; grainBump.repeat.set(6, 6);
var woodTex = tex(512, 512, function (g, w, h) {
var s = 21, q = function () { s = (s * 16807) % 2147483647; return s / 2147483647; };
g.fillStyle = '#f6f0e6'; g.fillRect(0, 0, w, h);
for (var i = 0; i < 140; i++) { var y = q() * h, a = 0.04 + q() * 0.14, f = 0.004 + q() * 0.01, ph = q() * 6; g.strokeStyle = 'rgba(' + (q() > 0.3 ? '120,78,40,' : '255,250,235,') + a + ')'; g.lineWidth = 1 + q() * 3; g.beginPath(); for (var x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * f + ph) * 6 + Math.sin(x * f * 3.1) * 2); g.stroke(); }
for (var kn = 0; kn < 3; kn++) { var kx = q() * w, ky = q() * h; for (var r = 4; r < 26; r += 5) { g.strokeStyle = 'rgba(110,70,35,' + (0.22 - r * 0.006) + ')'; g.lineWidth = 2; g.beginPath(); g.ellipse(kx, ky, r * 2.6, r * 0.8, 0, 0, 6.3); g.stroke(); } }
});
woodTex.wrapS = woodTex.wrapT = T.RepeatWrapping;
var woodTexR = woodTex.clone(); woodTexR.center.set(0.5, 0.5); woodTexR.rotation = Math.PI / 2;
var rugTex = tex(512, 512, function (g, w, h) {
g.fillStyle = '#f7f3ec'; g.fillRect(0, 0, w, h);
g.save(); g.beginPath(); g.rect(60, 60, w - 120, h - 120); g.clip();
g.strokeStyle = 'rgba(176,150,112,0.32)'; g.lineWidth = 3;
for (var i = -h; i < w + h; i += 48) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke(); }
g.restore();
g.strokeStyle = '#c4ad86'; g.lineWidth = 12; g.strokeRect(24, 24, w - 48, h - 48);
g.strokeStyle = '#d8c6a6'; g.lineWidth = 4; g.strokeRect(46, 46, w - 92, h - 92);
for (var n = 0; n < 2500; n++) { g.fillStyle = n % 2 ? 'rgba(120,100,70,0.05)' : 'rgba(255,255,255,0.08)'; g.fillRect((n * 7919) % w, (n * 104729) % h, 2, 2); }
});
var bookBase = new T.BoxGeometry(1, 1, 1).toNonIndexed();
var bookM = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
var BOOKC = ['#b8483a', '#2f5f8f', '#d9a441', '#3f7f6f', '#7a3f6f', '#e9dfc8', '#c86a3a', '#4a4f5a', '#8a9f5a', '#d7c3a0', '#5a3a2a', '#a7c4d4', '#e8553e', '#f2b63c', '#1f3a5f', '#6b8e5a'];
var shelfBooks = function (px, py, ry, lenCm, depCm, h0, hMaxCm) {
var len = lenCm / 100, dep = depCm / 100, hMax = hMaxCm / 100;
var pos = [], nor = [], col = [], mx = new T.Matrix4(), qt = new T.Quaternion(), eu = new T.Euler(), sv = new T.Vector3(), pv = new T.Vector3(), nm = new T.Matrix3(), cc = new T.Color(), pc = new T.Color('#efe5cf'), v = new T.Vector3();
var bp = bookBase.attributes.position, bn = bookBase.attributes.normal;
var piece = function (cx, cy, cz, sx, sy, sz, rz, ryy, hex, kind) {
pv.set(cx - len / 2, cy, cz); eu.set(0, ryy || 0, rz || 0); qt.setFromEuler(eu); sv.set(sx, sy, sz); mx.compose(pv, qt, sv); nm.getNormalMatrix(mx);
cc.set(hex); if (kind < 2) cc.offsetHSL((rndT() - 0.5) * 0.02, (rndT() - 0.5) * 0.1, (rndT() - 0.5) * 0.08);
for (var i = 0; i < bp.count; i++) {
v.fromBufferAttribute(bp, i).applyMatrix4(mx); pos.push(v.x, v.y, v.z);
v.fromBufferAttribute(bn, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z);
var pg = kind < 2 && ((kind ? bn.getX(i) !== 0 : bn.getY(i) !== 0) || bn.getZ(i) < 0), c = pg ? pc : cc;
col.push(c.r, c.g, c.b);
}
};
var pick = function () { return BOOKC[Math.floor(rndT() * BOOKC.length)]; };
var u = 0.006;
while (u < len - 0.025) {
var r = rndT(), room = len - u;
if (r < 0.1 && room > 0.22) {
var L = 0.15 + rndT() * 0.06, y = 0, n = 2 + Math.floor(rndT() * 3);
for (var k = 0; k < n && y < hMax - 0.07; k++) { var th = 0.018 + rndT() * 0.022; piece(u + L / 2 + (rndT() - 0.5) * 0.012, y + th / 2, dep / 2 - Math.min(dep, 0.24) / 2, L * (0.84 + rndT() * 0.16), th, Math.min(dep, 0.24) * (0.8 + rndT() * 0.2), 0, (rndT() - 0.5) * 0.14, pick(), 1); y += th; }
if (rndT() < 0.5 && y < hMax - 0.08) { var ob = 0.045 + rndT() * 0.03; piece(u + L / 2, y + ob / 2, dep / 2 - 0.08, ob, ob, ob, 0, rndT() * 1.5, ['#e9d9c2', '#d8b040', '#7cc3e6', '#ff7aa8'][Math.floor(rndT() * 4)], 2); }
u += L + 0.012;
} else if (r < 0.15 && room > 0.1) {
var bh = Math.min(0.16, hMax * 0.65), bd = Math.min(dep * 0.6, 0.12), bc = rndT() > 0.5 ? '#2b2b30' : '#c9a24a';
piece(u + 0.003, bh / 2, dep / 2 - bd / 2 - 0.01, 0.006, bh, bd, 0, 0, bc, 2);
piece(u + 0.04, 0.002, dep / 2 - bd / 2 - 0.01, 0.07, 0.004, bd, 0, 0, bc, 2);
u += 0.008;
} else if (r < 0.22 && room > 0.14) {
var a = 0.16 + rndT() * 0.24, hb = hMax * (0.6 + rndT() * 0.28), t = 0.018 + rndT() * 0.022, sp = hb * Math.sin(a) + t * Math.cos(a), db = Math.min(dep * 0.95, hb * 0.72);
piece(u + sp / 2, (hb * Math.cos(a) + t * Math.sin(a)) / 2, dep / 2 - db / 2 - 0.004, t, hb, db, a, 0, pick(), 0);
u += sp + 0.025 + rndT() * 0.05;
} else {
var nr = 3 + Math.floor(rndT() * 8), base = hMax * (0.62 + rndT() * 0.3), series = rndT() < 0.3 ? pick() : null;
for (var j = 0; j < nr && u < len - 0.025; j++) {
var hb2 = Math.min(hMax - 0.006, base * (0.9 + rndT() * 0.16)), t2 = rndT() < 0.12 ? 0.04 + rndT() * 0.02 : 0.013 + rndT() * 0.026, db2 = Math.min(dep * 0.95, hb2 * (0.62 + rndT() * 0.14)), fz = dep / 2 - 0.004, col2 = series || pick();
if (u + t2 > len - 0.006) break;
piece(u + t2 / 2, hb2 / 2, fz - db2 / 2, t2, hb2, db2, 0, 0, col2, 0);
if (rndT() < 0.5) { var bc2 = rndT() < 0.5 ? '#f3e6c4' : '#c9a24a'; piece(u + t2 / 2, hb2 * (0.74 + rndT() * 0.1), fz + 0.0008, t2 * 0.8, hb2 * 0.06, 0.0016, 0, 0, bc2, 2); if (rndT() < 0.5) piece(u + t2 / 2, hb2 * 0.16, fz + 0.0008, t2 * 0.8, hb2 * 0.035, 0.0016, 0, 0, bc2, 2); }
u += t2 + 0.0008;
}
u += rndT() < 0.3 ? 0.01 + rndT() * 0.03 : 0.002;
}
}
var geo = new T.BufferGeometry();
geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
var me = new T.Mesh(geo, bookM); me.position.set(X(px), h0 / 100, Z(py)); me.rotation.y = ry;
return put(me);
};
var clockFace = function (bg, ink) {
return tex(256, 256, function (g, w, h) {
g.fillStyle = bg; g.beginPath(); g.arc(128, 128, 126, 0, 6.3); g.fill();
g.fillStyle = ink; g.strokeStyle = ink;
for (var i = 0; i < 12; i++) { var a = i / 12 * Math.PI * 2; g.lineWidth = i % 3 ? 4 : 9; g.beginPath(); g.moveTo(128 + Math.sin(a) * 100, 128 - Math.cos(a) * 100); g.lineTo(128 + Math.sin(a) * 116, 128 - Math.cos(a) * 116); g.stroke(); }
g.lineCap = 'round'; g.lineWidth = 12; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + 62, 128); g.stroke();
g.lineWidth = 8; g.beginPath(); g.moveTo(128, 128); g.lineTo(128, 128 - 92); g.stroke();
g.strokeStyle = '#d9473a'; g.lineWidth = 3; g.beginPath(); g.moveTo(128, 150); g.lineTo(128 + 40, 128 - 86); g.stroke();
g.fillStyle = ink; g.beginPath(); g.arc(128, 128, 10, 0, 6.3); g.fill();
});
};

var GRASS = 0x5f8a3e, EARTH = 0xb8612e, EARTH2 = 0x8f4522, WALL = 0xf6f2ea, WALLIN = 0xf2efe9;
var WOOD = 0xd58e4e, KIDS = 0x9aaab4, PARENTS = 0xb3aab8, KITCHEN = 0xe4dccb, STONE = 0xa29a90;
var DOOR = 0xc0693a, DOORIN = 0xf3e3c6, SOFA = 0x6e2a33, SOFA2 = 0x5a222a, TVUNIT = 0x5c2222, TABLE = 0x6e4226;
var ROOF = 0xa9452f, ROOF2 = 0x8c3424, SHUT = 0x4f9a8c, WHITE = 0xfaf3e6;
var wallMat = clay(WALL, { rough: 0.75, spec: 0.3, rim: 0.07, lump: 0.02, fine: 0.012, tint: 0.03 });
var grassTop = clay(GRASS, { rough: 0.65, lump: 0.03, tint: 0.18 });
var earthMat = clay(EARTH, { rough: 0.7, lump: 0.05, fine: 0.01, tint: 0.2 });
var earth2 = clay(EARTH2, { rough: 0.7, lump: 0.05, tint: 0.2 });

var roof = new T.Group(); ctx.roof = roof; scene.add(roof); ctx.hemi = hemi;

var GB = -300;
var slab = function (r, g) {
var old = group; group = g || scene;
box(r[0], r[1], r[2], r[3], GB, -240, earth2, 0.03);
box(r[0], r[1], r[2], r[3], -242, -14, earthMat, 0.03);
box(r[0], r[1], r[2], r[3], -16, 0, grassTop, 0.05);
group = old;
};
[[40, 0, 1330, 159], [40, 159, 93, 650], [93, 159, 280, 256], [378, 159, 1330, 650], [93, 501, 331, 650], [369, 501, 378, 650], [331, 526, 369, 650]].forEach(function (r) { slab(r); });
box(331, 501, 369, 526, -242, -14, earthMat, 0.03); box(331, 501, 369, 526, -16, 0, grassTop, 0.05);
group = roof;
group = scene;
box(93, 159, 378, 501, GB, -280, earth2, 0.02);

var caveStone = clay(STONE, { rough: 0.8, lump: 0.06, fine: 0.012, tint: 0.25, spec: 0.2 });
box(93, 256, 378, 501, -280, -268, clay(0x8f8780, { rough: 0.8, pat: 2, lump: 0.03 }), 0.02);
box(93, 256, 103, 501, -268, -3, caveStone, 0.02);
box(368, 256, 378, 501, -268, -3, caveStone, 0.02);
box(103, 491, 368, 501, -248, -3, caveStone, 0.02);
box(103, 491, 345, 501, -268, -248, caveStone, 0.02);
box(355, 491, 368, 501, -268, -248, caveStone, 0.02);
var mhK = clay(0x1c130e, { rough: 0.95, spec: 0.1 }), mhR0 = 0.065, mhS = new T.Shape();
mhS.moveTo(-0.086, 0); mhS.lineTo(-mhR0, 0); mhS.lineTo(-mhR0, 0.12); mhS.absarc(0, 0.12, mhR0, Math.PI, 0, true); mhS.lineTo(mhR0, 0); mhS.lineTo(0.086, 0); mhS.lineTo(0.086, 0.2); mhS.lineTo(-0.086, 0.2); mhS.closePath();
var mhA = new T.Mesh(new T.ExtrudeGeometry(mhS, { depth: 10 * K, bevelEnabled: false, curveSegments: 20 }), [caveStone, mhK]); mhA.position.set(X(350), -2.68, Z(491)); put(mhA);
box(345, 491, 355, 501, -268, -267.8, mhK, 0.001);
box(103, 256, 280, 266, -268, -20, caveStone, 0.02);
[[108, 300, 118, 470]].forEach(function (s) {
[-230, -185, -140, -95].forEach(function (hh) { box(s[0], s[1], s[2] + 12, s[3], hh, hh + 3, 0x8a5a34, 0.01); });
box(s[0], s[1], s[2] + 12, s[1] + 4, -268, -92, 0x6e4426, 0.01);
box(s[0], s[3] - 4, s[2] + 12, s[3], -268, -92, 0x6e4426, 0.01);
});
for (var j = 0; j < 9; j++) {
var jy = 312 + j * 17;
cyl(116, jy, 5, 5, -227, -212, clay([0xe8a33c, 0xc4453a, 0x7fb04a][j % 3], { rough: 0.25, coat: 0.6 }));
cyl(116, jy, 5.3, 5.3, -212, -209, 0xd8cfc4);
var b = cyl(116, jy + 6, 3, 3.5, -182, -160, clay(0x3c6b3a, { rough: 0.2, coat: 0.8 }));
cyl(116, jy + 6, 1.2, 1.2, -160, -152, clay(0x3c6b3a, { rough: 0.2, coat: 0.8 }));
}
[[200, 455]].forEach(function (p) {
var br = cyl(p[0], p[1], 26, 26, -268, -195, clay(0x9a5b2e, { rough: 0.6, lump: 0.04 }), 28);
br.scale.set(1, 1, 1);
cyl(p[0], p[1], 29, 29, -258, -252, 0x5b5b60); cyl(p[0], p[1], 29, 29, -212, -206, 0x5b5b60);
cyl(p[0], p[1], 31, 31, -235, -228, clay(0x9a5b2e, { rough: 0.6 }));
});
cb(225, 302, 50, 40, -268, -228, 0xc99a5c, 0.02, 0.2);
cb(223, 300, 40, 34, -228, -196, 0xd8ad70, 0.02, -0.15);
cb(160, 300, 60, 40, -268, -238, 0xc99a5c, 0.02);
ball(230, 380, -52, 6, clay(0xfff2c0, { rough: 0.4 }));
cyl(230, 380, 0.5, 0.5, -46, -20, 0x333333, 6);

box(280, 102, 392, 159, -2, 6, clay(0xffffff, { rough: 0.7, spec: 0.35, pat: 1 }), 0.02);
box(270, 102, 280, 256, -268, 240, wallMat, 0.02);
box(376, 159, 380, 256, -268, -2, matte(WALLIN), 0.004);
box(280, 159, 318, 256, -268, -2, matte(WALLIN), 0.004);
box(270, 92, 392, 102, 0, 240, wallMat, 0.02);
var stairM = oak;
var metalM = clay(0x3a3a3e, { rough: 0.35, spec: 0.8 });
var scx = X(328), scz = Z(207.5), SR = 0.8, SN = 15, SD = Math.PI * 3 / 16, SRISE = 2.74 / 16, S0 = -Math.PI / 2 - SD / 2;
box(93, 256, 378, 501, -9, -3, matte(WALLIN), 0.004);
box(283, 254, 378, 256.5, -12, 6, matte(WALLIN), 0.004);
box(280, 159, 283, 256, -268, -2, matte(WALLIN), 0.004);
box(280, 159, 378, 162, -268, -2, matte(WALLIN), 0.004);
box(315.5, 162, 318, 256, -268, -2, matte(WALLIN), 0.004);
box(378, 159, 392, 256, -2, 6, clay(0xffffff, { rough: 0.7, spec: 0.35, pat: 1 }), 0.02);
box(280, 159, 378, 256, -280, -268, clay(0x8f8780, { rough: 0.8, pat: 2 }), 0.02);
var floorM = clay(0xffffff, { rough: 0.7, spec: 0.35, pat: 1 });
box(280, 159, 318, 256, -2, 6, floorM, 0.02);
var SN = 15, SRISE = 2.74 / SN, STR = 11.63;
for (var si = 0; si < SN - 1; si++) {
var stop = (6 - (si + 1) * SRISE * 100);
box(318, si ? 162 + si * STR : 159, 375, 162 + (si + 1) * STR + 1.5, stop - 4.5, stop, stairM, 0.01).userData.stair = true;
box(318, 162 + si * STR + 0.5, 375, 162 + si * STR + 1.5, stop, stop + SRISE * 100 - 4.5, matte(0xeeebe6), 0.004).userData.stair = true;
}
var runM = (SN - 1) * STR * K, dropM = (SN - 1) * SRISE, sAng = Math.atan2(dropM, runM), sLen = Math.hypot(runM, dropM) + 0.3;
[318.6, 374.9].forEach(function (sx) {
var str = new T.Mesh(new T.BoxGeometry(0.035, 0.28, sLen), stairM);
str.position.set(X(sx), 0.06 - dropM / 2 - 0.12, Z(162) + runM / 2); str.rotation.x = sAng; str.userData.noCollide = true; put(str);
});
var railM = clay(0x2b2b2b, { rough: 0.35, spec: 0.8 });
box(316, 159, 320, 256, 92, 96, railM, 0.01);
for (var gb = 162; gb <= 254; gb += 7) cyl(318, gb, 0.6, 0.6, 6, 92, railM, 8);
var guardM = new T.MeshBasicMaterial({ visible: false });
var guard = new T.Mesh(new T.BoxGeometry(0.04, 1.6, 97 * K), guardM); guard.position.set(X(318), 0.8, Z(207.5)); scene.add(guard);
group = roof; box(262, 84, 400, 264, 240, 254, matte(ROOF), 0.04); group = scene;

box(392, 83, 991, 506, -2, 6, clay(0xffffff, { rough: 0.7, spec: 0.35, pat: 1 }), 0.02);
box(991, 83, 1276, 306, -2, 6, clay(0xffffff, { rough: 0.7, spec: 0.35, pat: 1 }), 0.02);
box(991, 306, 1276, 506, -2, 6, clay(0xffffff, { rough: 0.7, spec: 0.35, pat: 1 }), 0.02);
box(392, 506, 774, 599, -2, 6, clay(0xffffff, { rough: 0.7, spec: 0.35, pat: 1 }), 0.02);

var H = 260, KH = 240;
var glassMat = new T.MeshPhysicalMaterial({ color: 0xcfeaf7, roughness: 0.05, transparent: true, opacity: 0.45, clearcoat: 1 });
var frameMat = matte(WHITE);
var doors = [];
var cutPlane = new T.Plane(new T.Vector3(0, -1, 0), 100);
var CUT = 120;
var caps = new T.Group(); caps.visible = false; scene.add(caps);
var cutCache = {};
var cutify = function (m) {
if (!m || !m.isMaterial) return m;
if (!cutCache[m.uuid]) { var c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.clippingPlanes = [cutPlane]; c.side = T.DoubleSide; cutCache[m.uuid] = c; }
return cutCache[m.uuid];
};
var capMat = clay(0xfbe6c2, { rough: 0.7, spec: 0.3 });
var SUNDIR = new T.Vector3(1, -2.6, 8).normalize();
var beamMat = new T.ShaderMaterial({
uniforms: { uK: { value: 1 }, uCol: { value: new T.Color(1, 0.55, 0.22) } },
transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
vertexShader: 'attribute float aT; varying float vT; varying vec3 vN; varying vec3 vV; void main() { vT = aT; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }',
fragmentShader: 'uniform float uK; uniform vec3 uCol; varying float vT; varying vec3 vN; varying vec3 vV; void main() { float f = abs(dot(normalize(vN), normalize(vV))); float a = 0.14 * uK * pow(1.0 - vT, 1.8) * smoothstep(0.0, 0.15, vT) * f * f; gl_FragColor = vec4(uCol, a); }'
});
var beam = function (pts, len) {
var pos = [], tt = [], off = SUNDIR.clone().multiplyScalar(len);
for (var i = 0; i < 4; i++) {
var a = pts[i], b = pts[(i + 1) % 4], a2 = a.clone().add(off), b2 = b.clone().add(off);
[a, b, b2, a, b2, a2].forEach(function (v) { pos.push(v.x, v.y, v.z); });
tt.push(0, 0, 1, 0, 1, 1);
}
var g = new T.BufferGeometry();
g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
g.setAttribute('aT', new T.Float32BufferAttribute(tt, 1));
g.computeVertexNormals();
var bm = new T.Mesh(g, beamMat); bm.renderOrder = 10; bm.frustumCulled = false; bm.userData.beam = true; scene.add(bm);
};
var wall = function (axis, c1, c2, a, b, h, holes, ext, keep) {
var cut = !keep;
var seg = function (s1, s2, h1, h2) {
if (s2 - s1 < 0.3 || h2 - h1 < 0.5) return;
var wm = cut ? cutify(wallMat) : wallMat;
if (axis === 'x') box(s1, c1, s2, c2, h1, h2, wm, 0.015); else box(c1, s1, c2, s2, h1, h2, wm, 0.015);
if (cut && h1 < CUT && h2 > CUT) { var old = group; group = caps; if (axis === 'x') box(s1, c1 - 0.5, s2, c2 + 0.5, CUT - 3, CUT + 1, capMat, 0.01); else box(c1 - 0.5, s1, c2 + 0.5, s2, CUT - 3, CUT + 1, capMat, 0.01); group = old; }
};
var B = function (s1, s2, d1, d2, h1, h2, mat, r) { mat = cut ? cutify(M(mat)) : mat; if (axis === 'x') box(s1, d1, s2, d2, h1, h2, mat, r); else box(d1, s1, d2, s2, h1, h2, mat, r); };
var cur = a;
(holes || []).forEach(function (o) {
seg(cur, o[0], 0, h);
seg(o[0], o[1], 0, o[2]);
seg(o[0], o[1], o[3], h);
var mid = (c1 + c2) / 2;
var pr = o[2] > 0 ? 1.5 : 2.6;
B(o[0] - 3, o[0] + 0.6, c1 - pr, c2 + pr, o[2], o[3] - 0.6, frameMat, 0.01);
B(o[1] - 0.6, o[1] + 3, c1 - pr, c2 + pr, o[2], o[3] - 0.6, frameMat, 0.01);
B(o[0] - 3.5, o[1] + 3.5, c1 - pr - 0.4, c2 + pr + 0.4, o[3] - 0.6, o[3] + 5, frameMat, 0.01);
if (o[2] > 0) {
var inS = ext < 0 ? 1 : -1, face = ext < 0 ? c2 : c1;
var wl = new T.SpotLight(0xffb27a, 5, 8, 1.15, 1, 1.4);
var wy = (o[2] + o[3]) / 200, wm = (o[0] + o[1]) / 2;
if (axis === 'x') { wl.position.set(X(wm), wy + 0.3, Z(face) - inS * 0.4); wl.target.position.set(X(wm), 0, Z(face) + inS * 2.2); }
else { wl.position.set(X(face) - inS * 0.4, wy + 0.3, Z(wm)); wl.target.position.set(X(face) + inS * 2.2, 0, Z(wm)); }
wl.userData.win = true; if (o[1] - o[0] >= 90) { group.add(wl); group.add(wl.target); }
var wn = axis === 'x' ? new T.Vector3(0, 0, inS) : new T.Vector3(inS, 0, 0);
if (wn.dot(SUNDIR) > 0.15) {
var y0 = o[2] / 100, y1 = o[3] / 100, s0 = o[0] + 2, s1 = o[1] - 2;
var P = axis === 'x' ? function (sv, yv) { return new T.Vector3(X(sv), yv, Z(mid)); } : function (sv, yv) { return new T.Vector3(X(mid), yv, Z(sv)); };
beam([P(s0, y0), P(s1, y0), P(s1, y1), P(s0, y1)], y1 / -SUNDIR.y);
}
B(o[0] - 5, o[1] + 5, c1 - 4, c2 + 4, o[2] - 5, o[2], frameMat, 0.015);
B(o[0], o[1], mid - 1, mid + 1, o[2], o[3], glassMat, 0.003);
B((o[0] + o[1]) / 2 - 1.5, (o[0] + o[1]) / 2 + 1.5, mid - 2, mid + 2, o[2], o[3], frameMat, 0.005);
B(o[0], o[1], mid - 2, mid + 2, (o[2] + o[3]) / 2 - 1.5, (o[2] + o[3]) / 2 + 1.5, frameMat, 0.005);
if (ext) {
var sw2 = (o[1] - o[0]) / 2, f1 = ext > 0 ? c2 + 1 : c1 - 5, f2 = f1 + 4;
[[o[0] - sw2 - 4, o[0] - 4], [o[1] + 4, o[1] + sw2 + 4]].forEach(function (sh) {
B(sh[0], sh[1], f1, f2, o[2] - 2, o[3] + 2, matte(SHUT), 0.015);
for (var sl = 1; sl < 7; sl++) { var hh = o[2] + (o[3] - o[2]) * sl / 7; B(sh[0] + 2, sh[1] - 2, ext > 0 ? f2 - 1 : f1 - 1.5, ext > 0 ? f2 + 1.5 : f1 + 1, hh - 1.5, hh + 1.5, matte(0x3f8476), 0.008); }
});
B(o[0] + 4, o[1] - 4, ext > 0 ? c2 + 2 : c1 - 16, ext > 0 ? c2 + 16 : c1 - 2, o[2] - 20, o[2] - 6, matte(0xb5653d), 0.02);
var nF = Math.max(3, Math.round((o[1] - o[0]) / 14));
for (var fl = 0; fl < nF; fl++) {
var fp = o[0] + 9 + (o[1] - o[0] - 18) * fl / (nF - 1), fo = ext > 0 ? c2 + 9 : c1 - 9;
var fc = [0xff7aa8, 0xffd23f, 0xffffff, 0xff8a4c][fl % 4];
if (axis === 'x') { ball(fp, fo, o[2] - 3, 7, 0x4f9e3e); ball(fp + 2, fo - 1, o[2] + 4, 4.5, fc); }
else { ball(fo, fp, o[2] - 3, 7, 0x4f9e3e); ball(fo - 1, fp + 2, o[2] + 4, 4.5, fc); }
}
}
{
var cIn = c1 - 4, cIn2 = c1 - 1, side = -1;
if (ext < 0) { cIn = c2 + 1; cIn2 = c2 + 4; }
[[o[0] - 16, o[0] + 2], [o[1] - 2, o[1] + 16]].forEach(function (cu) {
for (var fo2 = 0; fo2 < 3; fo2++) {
var s1 = cu[0] + fo2 * (cu[1] - cu[0]) / 3, s2 = s1 + (cu[1] - cu[0]) / 3 + 1;
B(s1, s2, cIn - (fo2 % 2) * 1.5, cIn2 + (fo2 % 2) * 1.5, o[2] - 30, o[3] + 18, clay(0xf6efe2, { rough: 0.85, sss: 0.7 }), 0.025);
}
});
B(o[0] - 22, o[1] + 22, cIn, cIn2, o[3] + 18, o[3] + 21, 0x7a4a2a, 0.01);
}
} else {
doors.push({ axis: axis, a: o[0], b: o[1], c1: c1, c2: c2, top: o[3] });
}
cur = o[1];
});
seg(cur, b, 0, h);
};
wall('x', 78, 88, 387, 1281, H, [[440, 520, 90, 205], [571, 619, 0, 200], [680, 790, 90, 205], [1050, 1150, 90, 205], [1180, 1240, 90, 205]], -1, true);
wall('y', 1271, 1281, 78, 511, H, [[140, 240, 90, 205], [370, 460, 90, 205]], 1);
wall('x', 501, 511, 774, 1281, H, [[840, 930, 90, 205], [1060, 1180, 90, 205]], 1);
wall('y', 387, 397, 506, 604, KH, [], 0);
wall('x', 594, 604, 387, 779, KH, [[505, 565, 115, 200]], 1);
wall('y', 769, 779, 506, 604, KH, [], 0);
wall('y', 387, 397, 78, 511, H, [[106, 155, 0, 200], [395, 445, 0, 200]], 0, true);
wall('y', 986, 996, 78, 511, H, [[171, 220, 0, 200], [361, 409, 0, 200]], 0);
wall('x', 301, 311, 996, 1276, H, [], 0);
var SK = matte(0xfaf0dc);
var skirt = function (axis, c1, c2, a, b, gaps) {
var cur = a;
gaps.concat([[b, b]]).sort(function (p, q) { return p[0] - q[0]; }).forEach(function (g) {
if (g[0] - cur > 0.5) { if (axis === 'x') box(cur, c1, g[0], c2, 6, 16, SK, 0.005); else box(c1, cur, c2, g[0], 6, 16, SK, 0.005); }
cur = Math.max(cur, g[1]);
});
};
skirt('x', 88, 90, 397, 986, [[568, 622]]);
skirt('y', 397, 399, 88, 501, [[103, 158], [392, 448], [164, 176], [454, 466]]);
skirt('y', 984, 986, 88, 501, [[168, 223], [358, 412], [229, 241], [418, 430]]);
box(779, 499, 986, 501, 6, 16, SK, 0.005);
box(387, 395.6, 392, 444.4, -2, 6, floorM, 0.004);

ctx.doors = [];
var DIRS = { '+x': 0, '-x': Math.PI, '+y': -Math.PI / 2, '-y': Math.PI / 2 };
var leverM = clay(0x2b2b2b, { rough: 0.35, spec: 0.8 });
var doorLeaf = function (hx, hy, len, dir, color, shut) {
var g = new T.Group();
var L = len * K, Hh = 1.93, t = 0.045;
var core = new T.Mesh(new T.RoundedBoxGeometry(L, Hh, t, 3, 0.012), M(color));
core.position.set(L / 2, Hh / 2, 0); core.castShadow = true; core.receiveShadow = true; g.add(core);
[[0.52, 0.6], [1.35, 0.9]].forEach(function (pn) {
[-1, 1].forEach(function (sd) {
var p = new T.Mesh(new T.RoundedBoxGeometry(L * 0.66, pn[1] * 0.75, 0.012, 2, 0.005), M(color));
p.position.set(L / 2, pn[0] + (pn[1] - 0.62) * 0.2, sd * (t / 2 + 0.004)); p.castShadow = true; g.add(p);
});
});
var levers = [-1, 1].map(function (sd) {
var lv = new T.Group(); lv.position.set(L - 0.07, 0.95, sd * (t / 2)); g.add(lv);
var rose = new T.Mesh(new T.CylinderGeometry(0.026, 0.026, 0.012, 24), leverM); rose.rotation.x = Math.PI / 2; rose.position.z = sd * 0.006; lv.add(rose);
var stem = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.05, 12), leverM); stem.rotation.x = Math.PI / 2; stem.position.z = sd * 0.03; lv.add(stem);
var bar = new T.Mesh(new T.CapsuleGeometry(0.009, 0.1, 4, 12), leverM); bar.rotation.z = Math.PI / 2; bar.position.set(-0.055, 0, sd * 0.052); lv.add(bar);
return lv;
});
g.position.set(X(hx), 0.06, Z(hy));
g.rotation.y = DIRS[shut];
g.traverse(function (o) { o.castShadow = o === core; });
scene.add(g);
var sx = shut === '+x' ? 1 : shut === '-x' ? -1 : 0, sz = shut === '+y' ? 1 : shut === '-y' ? -1 : 0;
ctx.doors.push({ levers: levers, group: g, open: DIRS[dir], closed: DIRS[shut], target: DIRS[shut], len: len * K, mid: new T.Vector3(X(hx) + sx * len * K / 2, 1, Z(hy) + sz * len * K / 2) });
};
doorLeaf(571, 83, 48, '+y', DOOR, '+x');
doorLeaf(392, 106, 49, '-x', DOORIN, '+y');
doorLeaf(991, 220, 49, '+x', DOORIN, '-y');
doorLeaf(991, 409, 48, '+x', DOORIN, '-y');
box(565, 52, 625, 74, 0, 2, clay(0x8a5a30, { rough: 0.95, lump: 0.05, fine: 0.03 }), 0.01);
cb(635, 75, 10, 6, 200, 222, 0x333338, 0.02);
ball(635, 70, 210, 4.5, clay(0xfff0c0, { rough: 0.4 }));

group = roof;
var x0 = X(387), x1 = X(1281), zN = Z(78), zS = Z(511), zR = (zN + zS) / 2;
var half = (zS - zN) / 2, over = 0.45, rise = 1.55;
var run = half + over, ang = Math.atan(rise / half), len = run / Math.cos(ang);
var top = H / 100 + rise, roofW = (x1 - x0) + 2 * over;
[-1, 1].forEach(function (side) {
var slope = new T.Group();
var sl = new T.Mesh(new T.RoundedBoxGeometry(roofW, 0.16, len, 4, 0.06), matte(ROOF));
sl.castShadow = true; sl.receiveShadow = true; slope.add(sl);
for (var i = 0; i < 7; i++) {
var row = new T.Mesh(new T.RoundedBoxGeometry(roofW - 0.06, 0.09, 0.22, 3, 0.04), matte(i % 2 ? ROOF : ROOF2));
row.position.set(0, 0.1, -len / 2 + 0.25 + i * (len - 0.4) / 6.5); row.castShadow = true; slope.add(row);
}
slope.position.set((x0 + x1) / 2, top - (rise + over * Math.tan(ang)) / 2 + 0.06, zR + side * run / 2);
slope.rotation.set(side * ang, 0, 0);
roof.add(slope);
});
var ridge = new T.Mesh(new T.CapsuleGeometry(0.13, roofW - 0.2, 6, 16), matte(ROOF2));
ridge.rotation.z = Math.PI / 2; ridge.position.set((x0 + x1) / 2, top + 0.1, zR); ridge.castShadow = true; roof.add(ridge);
var tri = new T.Shape(); tri.moveTo(-half, 0); tri.lineTo(half, 0); tri.lineTo(0, rise); tri.lineTo(-half, 0);
[x0, x1 - 0.14].forEach(function (gx) {
var gm = new T.Mesh(new T.ExtrudeGeometry(tri, { depth: 0.14, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }), wallMat);
gm.rotation.y = Math.PI / 2; gm.position.set(gx, H / 100, zR); gm.castShadow = true; roof.add(gm);
});
box(880, 140, 924, 184, 300, 470, matte(0xd7c7b0), 0.04);
box(875, 135, 929, 189, 460, 480, matte(0xbfae96), 0.04);
box(372, 498, 794, 619, KH, KH + 14, matte(ROOF), 0.05);
group = scene;


var bathG = new T.Group(); scene.add(bathG); ctx.bathG = bathG;
var capsBefore = caps.children.length;
group = bathG;
var BH = 240;
box(98, 261, 387, 496, -2, 6, clay(0xd8d4cc, { rough: 0.5, spec: 0.5, pat: 2 }), 0.02);
wall('y', 88, 98, 251, 506, BH, [[330, 410, 110, 200]], -1);
wall('x', 496, 506, 88, 392, BH, [], 1);
wall('x', 251, 261, 88, 392, BH, [], 0, true);
var tileTex = tex(512, 512, function (g, w, h) { g.fillStyle = '#c9c4bb'; g.fillRect(0, 0, w, h); for (var ty = 0; ty < 8; ty++) for (var tx = -1; tx < 4; tx++) { var ox = tx * 128 + (ty % 2) * 64; g.fillStyle = ty % 3 ? '#f6f4f0' : '#f1efea'; g.fillRect(ox + 2, ty * 64 + 2, 124, 60); } });
tileTex.wrapS = tileTex.wrapT = T.RepeatWrapping; tileTex.repeat.set(12, 2.75);
var tileM = clay(0xffffff, { rough: 0.3, spec: 0.6, map: tileTex });
box(98, 261, 387, 264, 6, 120, tileM, 0.005);
box(98, 264, 101, 493, 6, 120, cutify(tileM), 0.005);
box(101, 493, 387, 496, 6, 115, cutify(tileM), 0.005);
var tubM = clay(0xfbfbf8, { rough: 0.15, coat: 1, sss: 0.4 });
var rrect = function (sh, w, d, r) { sh.moveTo(-w + r, -d); sh.lineTo(w - r, -d); sh.quadraticCurveTo(w, -d, w, -d + r); sh.lineTo(w, d - r); sh.quadraticCurveTo(w, d, w - r, d); sh.lineTo(-w + r, d); sh.quadraticCurveTo(-w, d, -w, d - r); sh.lineTo(-w, -d + r); sh.quadraticCurveTo(-w, -d, -w + r, -d); return sh; };
var tW = 154 * K / 2, tD = 60 * K / 2, tIn = 0.075;
var tubSh = rrect(new T.Shape(), tW, tD, 0.16); tubSh.holes.push(rrect(new T.Path(), tW - tIn, tD - tIn, 0.11));
var tub = new T.Mesh(new T.ExtrudeGeometry(tubSh, { depth: 0.5, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 5, curveSegments: 28 }), tubM);
tub.rotation.x = -Math.PI / 2; tub.position.set(X(185), 0.082, Z(462)); tub.castShadow = true; tub.receiveShadow = true; tub.userData.climb = true; bathG.add(tub);
var tubFl = new T.Mesh(new T.ExtrudeGeometry(rrect(new T.Shape(), tW - tIn + 0.01, tD - tIn + 0.01, 0.11), { depth: 0.1, bevelEnabled: false, curveSegments: 28 }), tubM);
tubFl.rotation.x = -Math.PI / 2; tubFl.position.set(X(185), 0.06, Z(462)); tubFl.receiveShadow = true; bathG.add(tubFl);
var water = new T.Mesh(new T.ExtrudeGeometry(rrect(new T.Shape(), tW - tIn - 0.004, tD - tIn - 0.004, 0.105), { depth: 0.39, bevelEnabled: false, curveSegments: 28 }), new T.MeshPhysicalMaterial({ color: 0x5fbcd8, roughness: 0.03, transparent: true, opacity: 0.55, clearcoat: 1, depthWrite: false }));
water.rotation.x = -Math.PI / 2; water.position.set(X(185), 0.16, Z(462)); water.userData.noCollide = true; bathG.add(water);
var tapM = clay(0x2b2b2b, { rough: 0.35, spec: 0.8 });
cyl(114, 462, 2.4, 2.6, 60, 61.5, tapM, 24);
cyl(114, 462, 1.5, 1.5, 61.5, 74, tapM, 16);
ball(114, 462, 74, 1.55, tapM);
var spout = cyl(120, 462, 1.4, 1.4, 0, 1, tapM, 16); spout.scale.y = 12 * K * 100; spout.rotation.z = Math.PI / 2; spout.position.set(X(114) + 6 * K, 0.74, Z(462));
var spoutTip = cyl(125, 462, 1.6, 1.4, 70.5, 73.5, tapM, 16); spoutTip.position.x = X(114) + 12 * K;
var bathMatTex = tex(512, 256, function (g, w, h) {
g.fillStyle = '#f7a8b8'; g.fillRect(0, 0, w, h);
g.strokeStyle = '#fff3f0'; g.lineWidth = 14; g.strokeRect(22, 22, w - 44, h - 44);
for (var bi2 = 0; bi2 < 22; bi2++) { var bx2 = 60 + (bi2 * 97) % 400, by2 = 55 + (bi2 * 61) % 150, br2 = 8 + (bi2 % 4) * 6; g.beginPath(); g.arc(bx2, by2, br2, 0, Math.PI * 2); g.lineWidth = 5; g.stroke(); }
});
var mat2 = new T.Mesh(puffGeo(80 * K, 0.025, 34 * K, 0.06, 0.5, 0.02), clay(0xffffff, { rough: 0.95, bump: rugBump, bs: 3, map: bathMatTex })); mat2.position.set(X(185), 0.072, Z(416)); mat2.rotation.y = 0.04; mat2.receiveShadow = true; bathG.add(mat2);
box(138, 263, 234, 301, 82, 85, clay(0xf4f3f0, { rough: 0.3 }), 0.01);
var basin = new T.Mesh(new T.SphereGeometry(0.2, 48, 24, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), clay(0xffffff, { rough: 0.1, coat: 1 })); basin.material.side = T.DoubleSide; basin.scale.set(1, 0.6, 0.8); basin.position.set(X(186), 0.98, Z(283)); bathG.add(basin);
cyl(186, 266, 1.6, 1.6, 86, 112, clay(0x2b2b2b, { rough: 0.35, spec: 0.8 }), 16); cb(186, 271, 3, 12, 108, 111, clay(0x2b2b2b, { rough: 0.35, spec: 0.8 }), 0.008);
var mirror = new T.Mesh(new T.CircleGeometry(0.34, 64), new T.MeshPhysicalMaterial({ color: 0xcfe6f0, roughness: 0.08, metalness: 0.35, clearcoat: 1, emissive: 0x9cc4d6, emissiveIntensity: 0.25 })); mirror.position.set(X(186), 1.6, Z(264.6)); bathG.add(mirror);
var mfr = new T.Mesh(new T.TorusGeometry(0.34, 0.015, 12, 64), clay(0x2b2b2b, { rough: 0.35, spec: 0.8 })); mfr.position.set(X(186), 1.6, Z(264.8)); bathG.add(mfr);
cyl(150, 285, 3, 2.6, 86, 96, clay(0x7cc3e6, { rough: 0.3, coat: 0.6 })); cyl(149, 285, 0.4, 0.4, 92, 106, 0xff7aa8, 6); cyl(151.5, 286, 0.4, 0.4, 92, 105, 0x5cb83a, 6);
cb(222, 288, 8, 6, 86, 89, clay(0xffe0f0, { rough: 0.4, sss: 0.9 }), 0.012);
[[110, 0xff8a3a], [118, 0x4f9a8c], [126, 0xfaf3e6]].forEach(function (b2) { cyl(b2[0], 268, 2.8, 2.8, 120, 136, clay(b2[1], { rough: 0.25, coat: 0.8 })); cyl(b2[0], 268, 1, 1, 136, 140, 0x2b2b30, 10); });
box(104, 263, 134, 274, 117, 120, clay(0xffffff, { rough: 0.3, coat: 0.6 }), 0.01);
var wmW = clay(0xfbfbf8, { rough: 0.3, coat: 0.7 }), wmCh = clay(0xcfd6dd, { rough: 0.15, spec: 1 }), wmX = 262, wmF = 299.5;
var wmBody = new T.Mesh(new T.RoundedBoxGeometry(35 * K, 0.84, 35 * K, 6, 0.03), wmW); wmBody.position.set(X(wmX), 0.06 + 0.42, Z(wmF - 17.5)); put(wmBody);
box(wmX - 17, wmF - 0.2, wmX + 17, wmF + 1, 74, 88, clay(0xeef0f2, { rough: 0.3 }), 0.004);
box(wmX + 4, wmF + 0.6, wmX + 15, wmF + 1.4, 79, 85, wmW, 0.003);
var wmKnob = cyl(wmX - 9, wmF, 2.2, 2.2, 0, 1, wmCh, 24); wmKnob.rotation.x = Math.PI / 2; wmKnob.position.set(X(wmX - 9), 0.06 + 0.81, Z(wmF) + 0.02);
box(wmX - 5, wmF + 0.7, wmX, wmF + 1.4, 79.5, 84.5, clay(0x1d2a22, { rough: 0.2, emissive: 0x5dff9a, ei: 0.35 }), 0.002);
var wmRing = new T.Mesh(new T.TorusGeometry(0.15, 0.025, 14, 48), wmCh); wmRing.position.set(X(wmX), 0.06 + 0.4, Z(wmF) + 0.012); wmRing.castShadow = true; put(wmRing);
var wmGlass = new T.Mesh(new T.CircleGeometry(0.135, 40), new T.MeshPhysicalMaterial({ color: 0x2c4a66, roughness: 0.05, metalness: 0.2, clearcoat: 1, transparent: true, opacity: 0.85 })); wmGlass.position.set(X(wmX), 0.06 + 0.4, Z(wmF) + 0.008); bathG.add(wmGlass);
var wmClothes = new T.Mesh(new T.SphereGeometry(0.11, 16, 12), clay(0xff9ec2, { rough: 0.9 })); wmClothes.scale.set(1, 0.5, 0.4); wmClothes.position.set(X(wmX), 0.06 + 0.33, Z(wmF) - 0.03); bathG.add(wmClothes);
cb(wmX, wmF - 17.5, 30, 30, 90, 91.5, clay(0xf4f3f0, { rough: 0.3 }), 0.01);
cyl(wmX + 7, wmF - 21, 4, 4, 91.5, 104, clay(0x4f9a8c, { rough: 0.3, coat: 0.6 }), 24); cyl(wmX + 7, wmF - 21, 2, 2, 104, 107, clay(0x2b2b30, { rough: 0.4 }), 12);
var wc = new T.Group();
var wcM = clay(0xffffff, { rough: 0.12, coat: 1 });
var bowl = new T.Mesh(new T.CylinderGeometry(0.19, 0.14, 0.38, 48), wcM); bowl.scale.set(1, 1, 1.3); bowl.position.set(0, 0.25, 0.08); wc.add(bowl);
var seat = new T.Mesh(new T.TorusGeometry(0.15, 0.035, 16, 48), wcM); seat.rotation.x = Math.PI / 2; seat.scale.set(1, 1.3, 1); seat.position.set(0, 0.45, 0.08); wc.add(seat);
var lid = new T.Mesh(new T.CylinderGeometry(0.19, 0.19, 0.03, 48), clay(0xf6f6f2, { rough: 0.15, coat: 1 })); lid.scale.set(1, 1, 1.3); lid.rotation.x = -1.42; lid.position.set(0, 0.47 + 0.24, -0.05); wc.add(lid);
var wcIn = new T.Mesh(new T.CircleGeometry(0.135, 40), clay(0xeef2f4, { rough: 0.1, coat: 1 })); wcIn.rotation.x = -Math.PI / 2; wcIn.scale.set(1, 1.3, 1); wcIn.position.set(0, 0.442, 0.08); wc.add(wcIn);
var wcWat = new T.Mesh(new T.CircleGeometry(0.075, 32), new T.MeshPhysicalMaterial({ color: 0x8fd0e6, roughness: 0.05, clearcoat: 1 })); wcWat.rotation.x = -Math.PI / 2; wcWat.scale.set(1, 1.3, 1); wcWat.position.set(0, 0.444, 0.1); wc.add(wcWat);
var cistern = new T.Mesh(new T.RoundedBoxGeometry(0.42, 0.42, 0.17, 6, 0.05), wcM); cistern.position.set(0, 0.6, -0.16); wc.add(cistern);
var btn = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.01, 24), clay(0x2b2b2b, { rough: 0.35, spec: 0.8 })); btn.position.set(0, 0.815, -0.16); wc.add(btn);
wc.traverse(function (o) { o.castShadow = true; o.receiveShadow = true; });
wc.position.set(X(300), 0.06, Z(282)); bathG.add(wc);
var tr = new T.Mesh(new T.CylinderGeometry(0.055, 0.055, 0.1, 32), clay(0xffffff, { rough: 0.8, sss: 1 })); tr.rotation.z = Math.PI / 2; tr.position.set(X(330), 0.7, Z(266)); bathG.add(tr);
for (var tbar = 0; tbar < 6; tbar++) { var rb = new T.Mesh(new T.CapsuleGeometry(0.012, 0.5, 6, 12), clay(0x2b2b2b, { rough: 0.35, spec: 0.8 })); rb.rotation.x = Math.PI / 2; rb.position.set(X(102), 0.35 + tbar * 0.12, Z(352)); bathG.add(rb); }
[[0.7, 0xff9ec2, -0.13, 0.045], [0.76, 0xfaf3e6, 0.13, 0.045]].forEach(function (tw) { var twl = new T.Mesh(puffGeo(0.045, 0.46, 0.22, 0.02, 0.0, 0.08), clay(tw[1], { rough: 0.95, bump: fabricBump, bs: 2.5, sss: 0.8 })); twl.position.set(X(102) + tw[3], tw[0], Z(352) + tw[2]); bathG.add(twl); });
var wickM = clay(0xc9a36a, { rough: 0.9, lump: 0.06, fine: 0.04 });
var bsk = cyl(318, 476, 19, 16, 6, 52, wickM, 32);
var bskRim = new T.Mesh(new T.TorusGeometry(0.19, 0.014, 10, 40), clay(0xb08a52, { rough: 0.8 })); bskRim.rotation.x = Math.PI / 2; bskRim.position.set(X(318), 0.52, Z(476)); bskRim.castShadow = true; bathG.add(bskRim);
cyl(318, 476, 19.5, 19.5, 52, 54, clay(0xb08a52, { rough: 0.85, lump: 0.05 }), 32);
cyl(318, 476, 3, 3, 54, 56.5, clay(0xb08a52, { rough: 0.7 }), 16);
group = scene;
doorLeaf(387, 445, 50, '-x', DOORIN, '-y');
var lockCols = { kids: 0xf2b63c, parents: 0x8c5ac8, bath: 0x2f8fd6, front: 0xd9473a }, lockHole = matte(0x1a1a1a);
[[0, 'front'], [2, 'kids'], [3, 'parents'], [4, 'bath']].forEach(function (lk) {
var d = ctx.doors[lk[0]], lm = clay(lockCols[lk[1]], { rough: 0.3, coat: 0.8 });
d.lock = lk[1];
if (lk[1] !== 'front') [-1, 1].forEach(function (sd) {
var pl = new T.Mesh(new T.RoundedBoxGeometry(0.034, 0.06, 0.008, 2, 0.004), lm); pl.position.set(d.len - 0.07, 0.86, sd * 0.0265); d.group.add(pl);
var kh = new T.Mesh(new T.CylinderGeometry(0.0045, 0.0045, 0.002, 12), lockHole); kh.rotation.x = Math.PI / 2; kh.position.set(d.len - 0.07, 0.869, sd * 0.031); d.group.add(kh);
var ks = new T.Mesh(new T.BoxGeometry(0.003, 0.011, 0.002), lockHole); ks.position.set(d.len - 0.07, 0.861, sd * 0.031); d.group.add(ks);
});
});
var keyMesh = function (col) {
var kg = new T.Group(), km = clay(col, { rough: 0.3, coat: 0.8 }), kmt = km;
kg.add(new T.Mesh(new T.TorusGeometry(0.016, 0.006, 8, 20), km));
var kbl = new T.Mesh(new T.BoxGeometry(0.006, 0.05, 0.003), kmt); kbl.position.y = -0.04; kg.add(kbl);
[[-0.052, 0.008], [-0.061, 0.006]].forEach(function (tq) { var kt2 = new T.Mesh(new T.BoxGeometry(tq[1], 0.005, 0.003), kmt); kt2.position.set(0.005, tq[0], 0); kg.add(kt2); });
kg.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.userData.noCollide = true; } });
kg.scale.setScalar(1.8); kg.userData.size = 0.09; kg.userData.hy = 0.02; scene.add(kg); return kg;
};
var kKids = keyMesh(lockCols.kids); kKids.rotation.set(-Math.PI / 2, 0, 0.7); kKids.position.set(X(976), 0.104, Z(197));
var cbM = clay(0xc98f55, { rough: 0.6 });
var cutB = new T.Mesh(new T.RoundedBoxGeometry(0.46, 0.02, 0.36, 3, 0.008), cbM); cutB.position.set(X(615), 1.07, Z(478.5)); cutB.rotation.y = 0.06; cutB.castShadow = cutB.receiveShadow = true; scene.add(cutB);
var cutH = new T.Mesh(new T.TorusGeometry(0.012, 0.004, 8, 20), clay(0x2b1d12, { rough: 0.8 })); cutH.rotation.x = Math.PI / 2; cutH.position.set(-0.19, 0.0102, 0); cutB.add(cutH);
var kPar = keyMesh(lockCols.parents); kPar.rotation.set(-Math.PI / 2, 0, 0.5); kPar.position.set(X(605), 1.084, Z(486));
var rackM = clay(0x8a5a34, { rough: 0.5 }), hookM = clay(0xd8d2c0, { rough: 0.25, spec: 1 });
var rack = new T.Mesh(new T.RoundedBoxGeometry(0.2, 0.07, 0.015, 2, 0.006), rackM); rack.position.set(X(640), 1.3, Z(88) + 0.008); rack.castShadow = true; scene.add(rack);
[-0.06, 0, 0.06].forEach(function (hx2) { var hk = new T.Mesh(new T.CylinderGeometry(0.003, 0.003, 0.025, 8), hookM); hk.rotation.x = Math.PI / 2; hk.position.set(X(640) + hx2, 1.29, Z(88) + 0.028); scene.add(hk); });
var kBath = keyMesh(lockCols.bath); kBath.position.set(X(640), 1.29 - 0.026, Z(88) + 0.04);
ctx.keys = [{ id: 'kids', g: kKids }, { id: 'parents', g: kPar }, { id: 'bath', g: kBath }];
group = roof; box(78, 240, 404, 516, BH, BH + 14, matte(ROOF), 0.05); group = scene;
caps.children.slice(capsBefore).forEach(function (c) { bathG.add(c); c.visible = false; c.userData.bathCap = true; });
ctx.bathCaps = bathG.children.filter(function (c) { return c.userData.bathCap; });
bathG.traverse(function (o) { o.layers.set(2); });

[[590, 40], [604, 18]].forEach(function (p) { cb(p[0], p[1], 60, 26, -2, 3, clay(0xd9cbb5, { rough: 0.8 }), 0.03); });
[[180, 590, 34, 0x5bb04a], [230, 610, 26, 0x4fa33f], [1000, 600, 34, 0x56ab45], [1040, 612, 24, 0x4b9e3c], [1300, 300, 30, 0x5bb04a], [470, 40, 30, 0x5bb04a], [820, 40, 26, 0x56ab45]]
.forEach(function (b2) { ball(b2[0], b2[1], b2[2] * 0.8, b2[2], clay(b2[3], { rough: 0.7, lump: 0.08, fine: 0.02 })); });
cyl(660, 20, 3, 3, 0, 100, 0x6e4226, 10); cb(660, 20, 34, 22, 100, 124, 0x2f6fb0, 0.06);

var vaseTex = tex(1024, 512, function (g, w, h) {
g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, w, h);
var blue = '#1f3f9a', blue2 = '#5a78c8';
g.fillStyle = blue; g.fillRect(0, h * 0.93, w, h * 0.05); g.fillRect(0, h * 0.05, w, h * 0.012); g.fillRect(0, h * 0.115, w, h * 0.012);
g.strokeStyle = blue; g.lineWidth = 5;
for (var x = 0; x < w; x += 40) { g.beginPath(); g.moveTo(x + 4, h * 0.105); g.lineTo(x + 4, h * 0.07); g.lineTo(x + 30, h * 0.07); g.lineTo(x + 30, h * 0.095); g.lineTo(x + 14, h * 0.095); g.lineTo(x + 14, h * 0.085); g.stroke(); }
var rr = (function () { var sd = 3; return function () { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }; })();
for (var m2 = 0; m2 < 5; m2++) {
var mx = m2 * 230 + rr() * 60, mw = 160 + rr() * 120, my = h * (0.42 + rr() * 0.08);
var gr = g.createLinearGradient(0, my - 120, 0, my + 30); gr.addColorStop(0, blue); gr.addColorStop(1, 'rgba(90,120,200,0)');
g.fillStyle = gr; g.beginPath(); g.moveTo(mx, my + 30); g.quadraticCurveTo(mx + mw * 0.3, my - 90 - rr() * 40, mx + mw * 0.5, my - 120 - rr() * 30); g.quadraticCurveTo(mx + mw * 0.7, my - 60, mx + mw, my + 30); g.fill();
}
for (var t2 = 0; t2 < 7; t2++) {
var tx = 60 + t2 * 140 + rr() * 50, ty = h * 0.66;
g.fillStyle = blue; for (var c2 = 0; c2 < 9; c2++) { g.beginPath(); g.arc(tx + (rr() - 0.5) * 60, ty - 30 - rr() * 70, 10 + rr() * 16, 0, 6.3); g.fill(); }
g.fillStyle = blue2; g.fillRect(tx - 3, ty - 40, 6, 50);
}
g.fillStyle = blue2; g.globalAlpha = 0.7; g.fillRect(0, h * 0.7, w, 6); g.globalAlpha = 1;
for (var b3 = 0; b3 < 10; b3++) { g.strokeStyle = blue2; g.lineWidth = 4; g.beginPath(); var bx = b3 * 100 + rr() * 40; g.moveTo(bx, h * 0.82); g.quadraticCurveTo(bx + 30, h * 0.78, bx + 70, h * 0.82); g.stroke(); }
});
var vProfile = [[0, 0], [8.5, 0], [9, 1.5], [8.3, 4], [9.5, 8], [12.5, 15], [14, 22], [13.5, 30], [11, 38], [7.2, 46], [6, 51], [6.8, 55], [9, 58.5], [9.6, 60], [8.6, 60.4], [5.8, 57]];
var vase = new T.Mesh(new T.LatheGeometry(vProfile.map(function (p) { return new T.Vector2(p[0] / 100, p[1] / 100); }), 64),
new T.MeshPhysicalMaterial({ map: vaseTex, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05, side: T.DoubleSide }));
vase.position.set(X(407), 0.55, Z(272)); vase.castShadow = true; vase.receiveShadow = true; scene.add(vase);
vase.userData.noCollide = true; vaseTex.wrapS = T.RepeatWrapping;
var vN = vProfile.length, vBands = [[0, 6], [5, 10], [9, vN - 1]], vCuts = [0, 1.15, 2.45, 3.7, 4.95, Math.PI * 2], shards = [];
vBands.forEach(function (bd, bi) {
for (var sk = 0; sk < 5; sk++) {
var p0 = vCuts[sk] + bi * 0.7 + 0.2, pl = vCuts[sk + 1] - vCuts[sk], seg = Math.max(4, Math.round(pl / (Math.PI * 2) * 64));
var pts = vProfile.slice(bd[0], bd[1] + 1).map(function (q) { return new T.Vector2(q[0] / 100, q[1] / 100); });
var gq = new T.LatheGeometry(pts, seg, p0, pl), uvq = gq.attributes.uv, P = pts.length;
for (var si = 0; si <= seg; si++) for (var sj = 0; sj < P; sj++) uvq.setXY(si * P + sj, (p0 + (si / seg) * pl) / (Math.PI * 2), (bd[0] + sj) / (vN - 1));
gq.computeBoundingBox(); var sc = new T.Vector3(); gq.boundingBox.getCenter(sc); gq.translate(-sc.x, -sc.y, -sc.z);
var sm = new T.Mesh(gq, vase.material); sm.position.y = -10; sm.frustumCulled = false; sm.castShadow = true; sm.userData.noCollide = true; sm.userData.c = sc; sm.userData.mid = p0 + pl / 2; scene.add(sm); shards.push(sm);
}
});
var postTex = tex(512, 512, function (g, w, h) {
g.clearRect(0, 0, w, h);
g.save(); g.translate(w / 2, h / 2); g.rotate(-0.04);
g.shadowColor = 'rgba(0,0,0,0.25)'; g.shadowBlur = 10; g.shadowOffsetY = 4;
g.fillStyle = '#ffe766'; g.fillRect(-200, -200, 400, 400); g.shadowColor = 'transparent';
var gg = g.createLinearGradient(0, -200, 0, 200); gg.addColorStop(0, 'rgba(255,255,255,0.18)'); gg.addColorStop(1, 'rgba(200,150,0,0.12)'); g.fillStyle = gg; g.fillRect(-200, -200, 400, 400);
g.fillStyle = '#2b3a8c'; g.font = '150px Caveat, "Comic Sans MS", cursive'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('mamie', 0, 10);
[[-200, -200, -0.75], [200, -200, 0.75], [-200, 200, 0.75], [200, 200, -0.75]].forEach(function (tp) {
g.save(); g.translate(tp[0], tp[1]); g.rotate(tp[2]); g.fillStyle = 'rgba(245,240,225,0.78)'; g.fillRect(-60, -20, 120, 40);
g.strokeStyle = 'rgba(200,190,170,0.6)'; g.lineWidth = 2; g.beginPath(); for (var z = -20; z <= 20; z += 8) { g.lineTo(-60 + (z % 16 ? 4 : 0), z); } g.stroke(); g.restore();
});
g.restore();
});
var postIt = new T.Mesh(new T.CylinderGeometry(0.138, 0.138, 0.13, 48, 1, true, Math.PI / 2 - 0.48, 0.96), new T.MeshStandardMaterial({ map: postTex, transparent: true, roughness: 0.7, alphaTest: 0.02 }));
postIt.position.set(X(407), 0.55 + 0.3, Z(272)); scene.add(postIt); postIt.userData.noCollide = true;
[[397, 262], [397, 380], [416, 262], [416, 380]].forEach(function (p) { cyl(p[0], p[1], 1.4, 1, 6, 12, 0x3a1a1a, 8); });
var dogBowlM = new T.MeshStandardMaterial({ color: 0xc9ced6, metalness: 1, roughness: 0.28, side: T.DoubleSide });
var dogBowlGeo = new T.LatheGeometry([[0, 0.002], [0.07, 0.002], [0.074, 0.004], [0.08, 0.02], [0.088, 0.045], [0.094, 0.05], [0.095, 0.054], [0.09, 0.052], [0.082, 0.046], [0.074, 0.02], [0.066, 0.008], [0, 0.008]].map(function (p) { return new T.Vector2(p[0], p[1]); }), 48);
var dogBowlAt = function (pz) { var g = new T.Group(); g.position.set(X(406), 0.06, Z(pz)); scene.add(g); var bm = new T.Mesh(dogBowlGeo, dogBowlM); bm.castShadow = true; bm.receiveShadow = true; g.add(bm); return g; };
var dogG = dogBowlAt(249);
var kibM = clay(0x8a5a2e, { rough: 0.8 }), kibM2 = clay(0x6e4422, { rough: 0.8 }), kibG = new T.SphereGeometry(0.0075, 8, 6);
for (var kb = 0; kb < 110; kb++) { var ka = kb * 2.39996, kf = Math.sqrt((kb + 0.5) / 110), kr = 0.072 * kf, km = new T.Mesh(kibG, kb % 3 ? kibM : kibM2); km.position.set(Math.cos(ka) * kr, 0.016 + (1 - kf) * 0.028 + (kb % 4) * 0.002, Math.sin(ka) * kr); km.scale.set(1, 0.6, 1.15); km.rotation.set(kb * 0.7, ka, kb * 1.3); dogG.add(km); }
var dogW = dogBowlAt(234); ctx.vase = { mesh: vase, shards: shards, label: postIt, bowl: dogW };
var dogWater = new T.Mesh(new T.CircleGeometry(0.083, 40), new T.MeshPhysicalMaterial({ color: 0x8fd3e8, roughness: 0.02, transparent: true, opacity: 0.7, clearcoat: 1 })); dogWater.rotation.x = -Math.PI / 2; dogWater.position.y = 0.04; dogWater.userData.noCollide = true; dogW.add(dogWater);
var tvG = new T.Group();
var tvBody = new T.Mesh(new T.RoundedBoxGeometry(0.06, 0.72, 1.24, 3, 0.02), clay(0x22232b, { rough: 0.3, coat: 0.8 }));
tvBody.castShadow = true; tvG.add(tvBody);
var scr = new T.Mesh(new T.PlaneGeometry(1.16, 0.65), new T.MeshPhysicalMaterial({ color: 0x0b0b0d, roughness: 0.15, clearcoat: 1 }));
scr.rotation.y = Math.PI / 2; scr.position.x = 0.031; tvG.add(scr);
tvG.position.set(X(406), 0.55 + 0.04 + 0.36, Z(321)); scene.add(tvG);
cb(406, 321, 10, 24, 55, 59, 0x22232b, 0.01);
cb(413, 321, 7, 70, 55, 61, clay(0x2b2b30, { rough: 0.4 }), 0.02);
var fillU = new T.RoundedBoxGeometry(1, 1, 1, 2, 0.16), fillS = new T.SphereGeometry(1, 12, 8), fillC = new T.CylinderGeometry(1, 1, 1, 14);
var leafGrid = function (wf, cup, droop, segs) { var g = new T.PlaneGeometry(1, 1, 4, segs), p = g.attributes.position; for (var i = 0; i < p.count; i++) { var u = p.getX(i) * 2, v = p.getY(i) + 0.5, x = u * wf(v); p.setXYZ(i, x, v, -cup * x * x + droop * v * v); } g.computeVertexNormals(); return g; };
var plantLeafG = leafGrid(function (v) { return 0.4 * Math.pow(Math.sin(Math.PI * v), 0.85) * (1 - 0.25 * v); }, 1.8, 0.3, 6);
var plantRoundG = leafGrid(function (v) { return 0.5 * Math.sqrt(Math.max(0, 1 - (2 * v - 1) * (2 * v - 1))); }, 1.1, 0.06, 6);
var plantBladeG = leafGrid(function (v) { return 0.075 * Math.pow(Math.max(0, 1 - v), 0.55) * (0.8 + 0.8 * v * (1 - v)); }, 5, 0.1, 8);
var leafPal = [0x3f7f3a, 0x5a9e3c, 0x6fb54a, 0x35663a, 0x7a9a3a].map(function (c) { var lm = clay(c, { rough: 0.48, spec: 0.45 }); lm.side = T.DoubleSide; return lm; });
var plantStemM = clay(0x5f8a3e, { rough: 0.6 }), plantSoilM = clay(0x3b2a1e, { rough: 1, lump: 0.05, fine: 0.06 });
var pottedPlant = function (px, py, hcm, kind, potCol, potR, potH, ry) {
var pg = new T.Group(); pg.position.set(X(px), hcm / 100, Z(py)); pg.rotation.y = ry || 0; scene.add(pg);
var R = potR / 100, Hh = potH / 100, ys = Hh * 0.88, i;
var prof = [[0, 0], [0.82, 0], [0.88, 0.05], [1, 0.84], [1.08, 0.85], [1.11, 0.92], [1.1, 1], [1.0, 1], [0.97, 0.95]].map(function (q) { return new T.Vector2(q[0] * R, q[1] * Hh); });
var potMesh = new T.Mesh(new T.LatheGeometry(prof, 20), clay(potCol, { rough: 0.35, coat: 0.5 })); potMesh.castShadow = potMesh.receiveShadow = true; pg.add(potMesh);
var soilMesh = new T.Mesh(new T.CircleGeometry(R * 0.98, 16), plantSoilM); soilMesh.rotation.x = -Math.PI / 2; soilMesh.position.y = ys; soilMesh.receiveShadow = true; pg.add(soilMesh);
var leaf = function (geo, m, len, az, tilt, x, y, z, roll) { var me = new T.Mesh(geo, m); me.rotation.order = 'YXZ'; me.rotation.set(tilt, az, roll || 0); me.position.set(x, y, z); me.scale.setScalar(len); me.castShadow = me.receiveShadow = true; pg.add(me); return me; };
var rod = function (a, b, r) { var d = new T.Vector3().subVectors(b, a), me = new T.Mesh(fillC, plantStemM); me.scale.set(r, d.length(), r); me.position.copy(a).addScaledVector(d, 0.5); me.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); pg.add(me); };
if (kind === 'bush') {
for (i = 0; i < 12; i++) { var ba = i * 2.39996, bl = (0.065 + (i % 3) * 0.018) * (potR / 5); leaf(plantLeafG, leafPal[i % 2], bl, ba, 0.3 + (i % 4) * 0.24, Math.sin(ba) * 0.008, ys + 0.004 + (i % 3) * 0.006, Math.cos(ba) * 0.008, (i % 2 ? 0.2 : -0.2)); }
} else if (kind === 'snake') {
var sk = Math.max(1, potR / 6), sn = potR > 8 ? 14 : 8; for (i = 0; i < sn; i++) { var sa = i * 2.39996, sl = (0.15 + ((i * 5) % 7) * 0.016) * sk; leaf(plantBladeG, leafPal[i % 2 ? 3 : 4], sl, sa, 0.05 + (i % 3) * 0.1, Math.sin(sa) * 0.014 * sk, ys, Math.cos(sa) * 0.014 * sk, (i % 2 ? 0.4 : -0.3)); }
} else if (kind === 'pilea') {
for (i = 0; i < 10; i++) { var pa2 = i * 2.39996, pr = 0.02 + (i % 3) * 0.015, ph = 0.03 + (i % 4) * 0.022, pe = new T.Vector3(Math.sin(pa2) * pr, ys + ph, Math.cos(pa2) * pr); rod(new T.Vector3(0, ys, 0), pe, 0.0018); leaf(plantRoundG, leafPal[2], 0.042 + (i % 3) * 0.008, pa2, 1.15 - (i % 3) * 0.15, pe.x, pe.y, pe.z); }
} else {
for (i = 0; i < 5; i++) { var ta = i * 2.39996; leaf(plantLeafG, leafPal[i % 2], 0.05, ta, 0.5 + (i % 3) * 0.25, Math.sin(ta) * 0.008, ys + 0.004, Math.cos(ta) * 0.008); }
[-0.9, -0.3, 0.35, 0.95].forEach(function (va, vi) {
var prev = new T.Vector3(Math.sin(va) * R * 0.6, ys + 0.005, Math.cos(va) * R * 0.6), n = 5 + (vi % 2) * 2;
for (var k = 0; k < n; k++) {
var vr = R * 1.15 + k * 0.009, cur = new T.Vector3(Math.sin(va + Math.sin(k * 1.3) * 0.12) * vr, Hh + 0.01 - k * k * 0.006 - k * 0.012, Math.cos(va + Math.sin(k * 1.3) * 0.12) * vr);
rod(prev, cur, 0.0015); leaf(plantLeafG, leafPal[(k + vi) % 2], 0.042 - k * 0.002, va + (k % 2 ? 0.7 : -0.7), 1.9 + k * 0.08, cur.x, cur.y, cur.z, k % 2 ? 0.3 : -0.3); prev = cur;
}
});
}
return pg;
};
pottedPlant(406, 373, 55, 'bush', 0xe9d9c2, 5, 9);
box(397, 268, 409, 374, 160, 163, clay(0x7a4a2a, { rough: 0.45, map: woodTexR }), 0.01);
shelfBooks(403, 295.5, Math.PI / 2, 90, 20, 163, 25);
shelfBooks(403, 346.5, Math.PI / 2, 24, 20, 163, 22);
cb(403, 330, 3, 20, 163, 185, 0x2b2b30, 0.01); cb(404.5, 330, 1, 15, 166, 182, clay(0xf3c25e, { rough: 0.6 }), 0.003);
pottedPlant(403, 360, 163, 'trail', 0xd9774a, 4.8, 8, Math.PI / 2);

var rug = new T.Mesh(new T.RoundedBoxGeometry(115 * K, 0.03, 160 * K, 2, 0.012), clay(0xf1eee8, { rough: 0.98, spec: 0.15, map: rugTex, bump: rugBump, bs: 2.5 }));
rug.position.set(X(505), 0.075, Z(321)); rug.receiveShadow = true; scene.add(rug);
for (var fr2 = 0; fr2 < 34; fr2++) { [264, 378].forEach(function (fy) { var t3 = cb(450 + fr2 * 3.3, fy + (fy > 300 ? 2.5 : -2.5), 0.9, 6, 6.4, 7.2, clay(0xe6e1d8, { rough: 0.95 }), 0.003); t3.rotation.y = (rndT() - 0.5) * 0.4; }); }


cyl(640, 240, 14, 16, 6, 9, clay(0x2b2b30, { rough: 0.35 }));
var arc = new T.Mesh(new T.TorusGeometry(0.8, 0.012, 10, 64, Math.PI * 0.56), clay(0xd8b040, { rough: 0.25, coat: 1, spec: 1 }));
arc.scale.set(1, 1.55, 1);
arc.rotation.set(0, Math.PI * 0.25, 0); arc.position.set(X(640) - 0.8 * Math.cos(Math.PI * 0.25), 0.09, Z(240) + 0.8 * Math.sin(Math.PI * 0.25)); put(arc);
var shade = new T.Mesh(new T.CylinderGeometry(0.1, 0.22, 0.2, 32, 1, true), clay(0xfaf0dc, { rough: 0.8, sss: 1 }));
shade.material.side = T.DoubleSide;
var lampTip = new T.Vector3(); arc.updateMatrixWorld(); lampTip.set(0.8 * Math.cos(Math.PI * 0.56), 0.8 * Math.sin(Math.PI * 0.56), 0).applyMatrix4(arc.matrixWorld);
shade.position.copy(lampTip).add(new T.Vector3(0, -0.12, 0)); shade.material = shade.material.clone(); shade.material.emissive = new T.Color(0xffc27a); shade.material.emissiveIntensity = 0; shade.userData.lamp = true; put(shade);
cyl(440, 470, 16, 13, 6, 36, clay(0xc9955a, { rough: 0.8, lump: 0.04, fine: 0.04 }));

var fillCols = [0x2f6fb0, 0xd9473a, 0xf2b63c, 0x4f9a8c, 0xf5e9d6, 0x8aa6b6, 0xff9ec2, 0x5a5560, 0xffffff, 0x9c7e72];
var fillCloth = function (c) { return clay(c, { rough: 0.95, spec: 0.2, bump: fabricBump, bs: 1.4 }); };
var steelM = clay(0xd4d8de, { rough: 0.22, spec: 1, coat: 0.4 });
var fillPart = function (geo, mat, px, py, y, sx, sy, sz, ry) { var me = new T.Mesh(geo, M(mat)); me.position.set(X(px), y, Z(py)); me.scale.set(sx, sy, sz); if (ry) me.rotation.y = ry; return put(me); };
var mcBody = new T.RoundedBoxGeometry(0.1, 0.03, 0.05, 2, 0.012), mcTop = new T.RoundedBoxGeometry(0.05, 0.025, 0.044, 2, 0.01), mcWheel = new T.CylinderGeometry(0.012, 0.012, 0.01, 12); mcWheel.rotateX(Math.PI / 2);
var miniCar = function (px, py, y, ry, col, s) {
var g = new T.Group(); g.position.set(X(px), y, Z(py)); g.rotation.y = ry; g.scale.setScalar(s || 1); group.add(g);
var pm = function (geo, mat, x, yy, z) { var me = new T.Mesh(geo, M(mat)); me.position.set(x, yy, z); me.castShadow = me.receiveShadow = true; g.add(me); };
pm(mcBody, clay(col, { rough: 0.3, coat: 0.8 }), 0, 0.027, 0); pm(mcTop, clay(0x9fd3ee, { rough: 0.15, coat: 1 }), -0.008, 0.052, 0);
[[-0.03, -0.024], [0.03, -0.024], [-0.03, 0.024], [0.03, 0.024]].forEach(function (w) { pm(mcWheel, 0x2b2b30, w[0], 0.012, w[1]); });
return g;
};
var fillTorus = new T.TorusGeometry(1, 0.08, 6, 24);
var fillDrawer = function (kind, alongX, a0, a1, c0, c1, h0, h1) {
var P = function (geo, mat, a, c, y, sa, sy, sc, rr) { return fillPart(geo, mat, alongX ? a : c, alongX ? c : a, y, alongX ? sa : sc, sy, alongX ? sc : sa, rr); };
var PL = function (geo, mat, a, c, y, r, len, onA) { var me = fillPart(geo, mat, alongX ? a : c, alongX ? c : a, y, r, len, r); if (onA === alongX) me.rotation.z = Math.PI / 2; else me.rotation.x = Math.PI / 2; return me; };
var PR = function (mat, a, c, y, r) { var me = fillPart(fillTorus, mat, alongX ? a : c, alongX ? c : a, y, r, r, r); me.rotation.x = Math.PI / 2; return me; };
var W = a1 - a0, D = c1 - c0, y0 = h0 / 100, room = (h1 - h0) / 100, i, j, l;
var plast = function (c) { return clay(c, { rough: 0.35, coat: 0.6 }); }, dark = clay(0x1d1e24, { rough: 0.4, coat: 0.3 }), ivory = clay(0xfbf8f0, { rough: 0.95, spec: 0.2 });
if (kind === 'clothes') {
var nA = Math.max(1, Math.floor(W / 15)), nC = D > 26 ? 2 : 1, lay = Math.max(1, Math.min(4, Math.floor(room / 0.026)));
for (i = 0; i < nA; i++) for (j = 0; j < nC; j++) {
var base = Math.floor(rndT() * fillCols.length), ga = a0 + (i + 0.5) * W / nA, gc = c0 + (j + 0.5) * D / nC, gw = (W / nA - 1.6) * K, gd = (D / nC - 1.6) * K;
for (l = 0; l < lay - ((i + j) % 2); l++) {
var gm = fillCloth(fillCols[(base + (l % 2) * 3) % fillCols.length]), oa2 = (rndT() - 0.5) * 0.8, oc2 = (rndT() - 0.5) * 0.8, gy = y0 + 0.012 + l * 0.025, sw = gw * (0.92 + rndT() * 0.06);
P(fillU, gm, ga + oa2, gc + oc2, gy, sw, 0.022, gd * (0.9 + rndT() * 0.06), (rndT() - 0.5) * 0.05);
PL(fillC, gm, ga + oa2, gc + oc2 + gd * 0.44 / K, gy + 0.001, 0.0115, sw * 0.97, true);
if (l % 2) P(fillU, gm, ga + oa2, gc + oc2 - gd * 0.28 / K, gy + 0.0115, sw * 0.42, 0.004, gd * 0.3);
}
}
} else if (kind === 'socks') {
var sn = Math.max(1, Math.floor(W / 5.5)), sr = Math.max(1, Math.floor(D / 6));
for (i = 0; i < sn; i++) for (j = 0; j < sr; j++) {
if (rndT() < 0.1) continue;
var sa2 = a0 + (i + 0.5) * W / sn, sc2 = c0 + (j + 0.5) * D / sr, scol = fillCols[(i * 3 + j * 5) % fillCols.length], srr = rndT() * 3;
P(fillS, fillCloth(scol), sa2, sc2, y0 + 0.022, 0.034, 0.023, 0.04, srr);
P(fillS, fillCloth(j % 2 ? 0xffffff : fillCols[(i * 3 + j * 5 + 4) % fillCols.length]), sa2 + 0.4, sc2 + 0.6, y0 + 0.034, 0.022, 0.014, 0.024, srr);
}
} else if (kind === 'toys') {
for (i = 0; i < Math.floor(W / 7); i++) {
var ta = a0 + 3 + i * 7, tc = c0 + 3 + rndT() * Math.max(0.1, D - 6), tk = i % 6;
if (tk === 0) { P(fillU, plast(fillCols[i % 4]), ta, tc, y0 + 0.022, 0.044, 0.044, 0.044, 0.3); P(fillU, plast(0xffffff), ta, tc, y0 + 0.0445, 0.026, 0.002, 0.026, 0.3); }
else if (tk === 1) { P(fillS, plast(0xff8a1f), ta, tc, y0 + 0.03, 0.03, 0.03, 0.03); P(fillS, plast(0xffffff), ta, tc, y0 + 0.03, 0.031, 0.008, 0.031); }
else if (tk === 2) miniCar(alongX ? ta : tc, alongX ? tc : ta, y0, rndT() * 6, fillCols[i % 3], 0.9);
else if (tk === 3) { P(fillU, plast(0xffffff), ta, tc, y0 + 0.016, 0.12, 0.03, 0.09, 0.2); P(fillU, plast(0x7cc3e6), ta, tc, y0 + 0.028, 0.122, 0.01, 0.092, 0.2); P(fillC, plast(0xffd23f), ta, tc, y0 + 0.0335, 0.025, 0.002, 0.025); }
else if (tk === 4) { P(fillC, plast(0xd9473a), ta, tc, y0 + 0.03, 0.026, 0.022, 0.026); P(fillS, plast(0xd9473a), ta, tc, y0 + 0.016, 0.026, 0.02, 0.026); P(fillC, plast(0xf2b63c), ta, tc, y0 + 0.05, 0.004, 0.025, 0.004); }
else { [0, 1, 2].forEach(function (k) { P(fillU, plast([0x5cb83a, 0xff7aa8, 0x2f6fb0][k]), ta + (k - 1) * 1.6, tc, y0 + 0.016 + (k === 1 ? 0.03 : 0), 0.028, 0.03, 0.028, k * 0.4); }); }
}
} else if (kind === 'art') {
var bxa = a0 + W * 0.22, bxc = (c0 + c1) / 2;
P(fillU, plast(0xf2d13a), bxa, bxc, y0 + 0.012, 0.13, 0.024, 0.1); P(fillU, plast(0x2f9e44), bxa, bxc - 0.052 / K, y0 + 0.03, 0.13, 0.04, 0.004);
for (i = 0; i < 9; i++) { var cc = [0xd9473a, 0xff8a1f, 0xf2d13a, 0x5cb83a, 0x2f6fb0, 0x8c3a8c, 0x6b4423, 0xff7aa8, 0x1d1e24][i]; PL(fillC, plast(cc), bxa, bxc - 0.04 / K + i * 0.01 / K, y0 + 0.029, 0.0045, 0.1, true); P(fillS, plast(cc), bxa + 0.052 / K, bxc - 0.04 / K + i * 0.01 / K, y0 + 0.029, 0.007, 0.0042, 0.0042); }
for (i = 0; i < 5; i++) PL(fillC, plast([0x2f6fb0, 0xd9473a, 0x5cb83a, 0xf2b63c, 0x8c3a8c][i]), a0 + W * 0.45 + i * 0.9, c0 + D * 0.3 + (i % 2) * 1.5, y0 + 0.005, 0.0045, 0.09, false);
[[0xd9473a, 0.05], [0x2f6fb0, -0.12], [0xf2b63c, 0.2], [0x5cb83a, -0.02]].forEach(function (cm, k) {
var ma = a0 + W * 0.74 + (k - 1.5) * 0.8, mc = (c0 + c1) / 2 + (k - 1.5) * 0.4, my = y0 + 0.002 + k * 0.004, mw = Math.min(0.17, W * K * 0.4), md = Math.min(0.25, D * K * 0.85);
P(fillU, clay(cm[0], { rough: 0.6, coat: 0.3 }), ma, mc, my, mw, 0.003, md, cm[1]);
P(fillU, clay(0xfbf8f0, { rough: 0.6 }), ma, mc - md * 0.36 / K, my + 0.0018, mw * 0.85, 0.0012, md * 0.14, cm[1]);
});
} else if (kind === 'media') {
var caseCols = [0x1d1e24, 0x2f6fb0, 0x1d1e24, 0xd9473a, 0x1d1e24, 0x4f9a8c, 0x5a5560, 0x1d1e24];
var dvdH = Math.min(0.19, room - 0.02);
for (i = 0; i < 8; i++) { P(fillU, clay(caseCols[i], { rough: 0.3, coat: 0.6 }), a0 + 1 + i * 0.95, c0 + 4.4, y0 + dvdH / 2, 0.014, dvdH, 0.135); P(fillU, clay(fillCols[(i * 3) % fillCols.length], { rough: 0.5 }), a0 + 1 + i * 0.95, c0 + 8.35, y0 + dvdH * 0.55, 0.0145, dvdH * 0.6, 0.001); }
var rlen = Math.min(0.17, D * K * 0.8);
[[0.48, dark, 0x8a8f96], [0.6, clay(0xd4d8de, { rough: 0.3, coat: 0.6 }), 0x5a5560]].forEach(function (rm) {
var ra = a0 + W * rm[0], rc = (c0 + c1) / 2;
P(fillU, rm[1], ra, rc, y0 + 0.009, 0.046, 0.018, rlen);
for (var bi = 0; bi < 6; bi++) P(fillS, clay(rm[2], { rough: 0.4 }), ra + ((bi % 2) - 0.5) * 1.2, rc + (Math.floor(bi / 2) - 1) * 1.6, y0 + 0.0185, 0.006, 0.003, 0.006);
P(fillS, clay(0xd9473a, { rough: 0.3 }), ra, rc - rlen * 0.38 / K, y0 + 0.0185, 0.007, 0.003, 0.007);
P(fillS, clay(0x9a9aa0, { rough: 0.3 }), ra, rc + rlen * 0.2 / K, y0 + 0.0185, 0.012, 0.003, 0.012);
});
for (i = 0; i < 4; i++) { var ba2 = a0 + W * 0.74 + i * 0.85, bc2 = c0 + D * 0.25; PL(fillC, dark, ba2, bc2 - 0.01 / K, y0 + 0.007, 0.007, 0.03, false); PL(fillC, clay(0xc87533, { rough: 0.3, spec: 1 }), ba2, bc2 + 0.015 / K, y0 + 0.007, 0.007, 0.02, false); PL(fillC, steelM, ba2, bc2 + 0.0265 / K, y0 + 0.007, 0.0025, 0.003, false); }
P(fillU, plast(0xf4f4f0), a0 + W * 0.92, c0 + D * 0.75, y0 + 0.015, 0.035, 0.03, 0.035); P(fillU, steelM, a0 + W * 0.92, c0 + D * 0.75 - 0.022 / K, y0 + 0.015, 0.012, 0.004, 0.012);
PR(dark, a0 + W * 0.78, c0 + D * 0.75, y0 + 0.004, 0.042); PR(dark, a0 + W * 0.78 + 0.3, c0 + D * 0.75, y0 + 0.009, 0.036); PR(plast(0xf4f4f0), a0 + W * 0.66, c0 + D * 0.8, y0 + 0.004, 0.03);
} else if (kind === 'games') {
var gs = Math.min(0.3, D * K * 0.9, W * K * 0.5), gx = a0 + W * 0.3, gcc = (c0 + c1) / 2, gy2 = y0;
[[0xd9473a, 0.055, 0.02], [0x2f6fb0, 0.045, -0.06], [0xf2b63c, 0.06, 0.08]].forEach(function (gb, k) {
if (gy2 + gb[1] > y0 + room) return;
var s2 = gs * (1 - k * 0.08);
P(fillU, ivory, gx, gcc, gy2 + gb[1] / 2, s2 * 0.97, gb[1] - 0.004, s2 * 0.97, gb[2]);
P(fillU, clay(gb[0], { rough: 0.5, coat: 0.4 }), gx, gcc, gy2 + gb[1] * 0.72, s2, gb[1] * 0.56, s2, gb[2]);
P(fillC, clay(k === 2 ? 0x2f6fb0 : 0xffd23f, { rough: 0.5 }), gx, gcc, gy2 + gb[1] + 0.001, s2 * 0.22, 0.0015, s2 * 0.22);
gy2 += gb[1];
});
P(fillU, clay(0xd9473a, { rough: 0.5 }), a0 + W * 0.68, c0 + D * 0.3, y0 + 0.01, 0.065, 0.02, 0.09, 0.15); P(fillU, ivory, a0 + W * 0.68, c0 + D * 0.3, y0 + 0.0205, 0.05, 0.001, 0.075, 0.15);
[0, 1].forEach(function (k) { var da = a0 + W * 0.62 + k * 1.6, dc = c0 + D * 0.72; P(fillU, plast(0xffffff), da, dc, y0 + 0.009, 0.017, 0.017, 0.017, k * 0.5); for (var pp = 0; pp <= k * 2; pp++) P(fillS, dark, da + (pp - k) * 0.25, dc + (pp - k) * 0.25, y0 + 0.0178, 0.0022, 0.001, 0.0022); });
P(fillU, clay(0x8a5a34, { rough: 0.6 }), a0 + W * 0.85, c0 + D * 0.55, y0 + 0.018, 0.06, 0.035, 0.17); P(fillU, clay(0xa8744a, { rough: 0.6 }), a0 + W * 0.85, c0 + D * 0.55, y0 + 0.036, 0.062, 0.004, 0.172);
} else if (kind === 'candles') {
var aa = a0 + W * 0.27, ac = (c0 + c1) / 2, aw = Math.min(0.28, W * K * 0.42), ad = Math.min(0.26, D * K * 0.85), albM = clay(0x7a2a33, { rough: 0.6 });
P(fillU, albM, aa, ac, y0 + 0.003, aw, 0.006, ad); P(fillU, ivory, aa + 0.3, ac, y0 + 0.025, aw * 0.95, 0.04, ad * 0.96); P(fillU, albM, aa, ac, y0 + 0.047, aw, 0.006, ad); P(fillU, albM, aa - aw * 0.49 / K, ac, y0 + 0.025, 0.008, 0.05, ad);
P(fillU, clay(0xf4f4f0, { rough: 0.4 }), aa + aw * 0.45 / K, ac + 1.5, y0 + 0.03, 0.09, 0.0015, 0.06, 0.25);
[[0.03, 0.1, 0.55], [0.035, 0.07, 0.64], [0.028, 0.13, 0.72]].forEach(function (cd) { var ch = Math.min(cd[1], room - 0.03), ca = a0 + W * cd[2], cc2 = c0 + D * (cd[2] > 0.6 ? 0.7 : 0.35); P(fillC, clay(0xf6efe0, { rough: 0.6, sss: 0.8 }), ca, cc2, y0 + ch / 2, cd[0], ch, cd[0]); P(fillC, dark, ca, cc2, y0 + ch + 0.005, 0.0015, 0.01, 0.0015); });
for (i = 0; i < 6; i++) { var tla = a0 + W * 0.84 + (i % 2) * 2.4, tlc = c0 + D * 0.2 + Math.floor(i / 2) * 2.4; P(fillC, steelM, tla, tlc, y0 + 0.006, 0.019, 0.012, 0.019); P(fillC, clay(0xfbf8f0, { rough: 0.5 }), tla, tlc, y0 + 0.0115, 0.017, 0.002, 0.017); }
P(fillU, plast(0xf2d13a), a0 + W * 0.62, c0 + D * 0.15, y0 + 0.008, 0.05, 0.016, 0.035, 0.3); P(fillU, clay(0x6b4423, { rough: 0.9 }), a0 + W * 0.62, c0 + D * 0.15, y0 + 0.0162, 0.04, 0.001, 0.008, 0.3);
} else if (kind === 'cutlery') {
var orgM = clay(0xe8e2d6, { rough: 0.6 }), ow = Math.min(W - 2, 30), oa = (a0 + a1) / 2, oc = (c0 + c1) / 2, od = Math.min(D - 1, 22), uL = Math.min(od * K * 0.9, 0.2), handM = clay(0x1d1e24, { rough: 0.35, coat: 0.5 });
P(fillU, orgM, oa, oc, y0 + 0.003, ow * K, 0.006, od * K);
for (i = 0; i <= 4; i++) P(fillU, orgM, oa - ow / 2 + i * ow / 4, oc, y0 + 0.02, 0.005, 0.04, od * K);
[-1, 1].forEach(function (sd) { P(fillU, orgM, oa, oc + sd * od / 2, y0 + 0.02, ow * K, 0.04, 0.005); });
for (i = 0; i < 4; i++) for (j = 0; j < 4; j++) {
var ua = oa - ow / 2 + (i + 0.5) * ow / 4 + (j - 1.5) * 0.35, uy = y0 + 0.008 + j * 0.004, hc = oc + uL * 0.2 / K;
P(fillU, i === 1 ? handM : steelM, ua, hc, uy, i === 1 ? 0.014 : 0.01, i === 1 ? 0.008 : 0.0035, uL * 0.55);
if (i === 0) { P(fillU, steelM, ua, oc - uL * 0.14 / K, uy, 0.02, 0.003, uL * 0.12); for (var tn = 0; tn < 4; tn++) P(fillU, steelM, ua + (tn - 1.5) * 0.3, oc - uL * 0.32 / K, uy, 0.0035, 0.0025, uL * 0.26); }
else if (i === 1) P(fillU, steelM, ua, oc - uL * 0.27 / K, uy, 0.017, 0.0025, uL * 0.46);
else { var sbig = i === 2; P(fillS, steelM, ua, oc - uL * (sbig ? 0.3 : 0.26) / K, uy + 0.002, sbig ? 0.019 : 0.014, 0.005, sbig ? 0.028 : 0.02); }
}
} else if (kind === 'utensils') {
var woodM = clay(0xd6a46a, { rough: 0.6 }), uc = c0 + D * 0.42;
PL(fillC, woodM, a0 + W * 0.1, uc + 0.03 / K, y0 + 0.006, 0.006, 0.2, false); P(fillS, woodM, a0 + W * 0.1, uc - 0.08 / K, y0 + 0.006, 0.022, 0.006, 0.032);
PL(fillC, dark, a0 + W * 0.24, uc + 0.04 / K, y0 + 0.007, 0.007, 0.14, false); P(fillU, dark, a0 + W * 0.24, uc - 0.07 / K, y0 + 0.003, 0.06, 0.004, 0.08);
PL(fillC, steelM, a0 + W * 0.38, uc + 0.03 / K, y0 + 0.005, 0.004, 0.2, false); P(fillS, steelM, a0 + W * 0.38, uc - 0.1 / K, y0 + 0.018, 0.035, 0.018, 0.035);
[-0.5, 0.5].forEach(function (sd) { P(fillU, steelM, a0 + W * 0.52 + sd * 0.8, uc, y0 + 0.004 + (sd > 0 ? 0.004 : 0), 0.012, 0.003, 0.22, sd * 0.06); });
PL(fillC, woodM, (a0 + a1) / 2 - W * 0.12, c0 + D * 0.88, y0 + 0.025, 0.025, Math.min(0.26, W * K * 0.45), true);
[0, 1].forEach(function (k) { var tw = a0 + W * 0.8, tc2 = c0 + D * (0.25 + k * 0.4); for (var tl = 0; tl < 2; tl++) { var ty = y0 + 0.008 + tl * 0.016; P(fillU, fillCloth(0xf6f3ec), tw, tc2, ty, 0.15, 0.015, 0.16, 0.03); P(fillU, fillCloth(k ? 0x2f6fb0 : 0xd9473a), tw, tc2 - 0.05 / K, ty + 0.001, 0.152, 0.015, 0.02, 0.03); } });
} else if (kind === 'office') {
for (i = 0; i < 5; i++) { var pcol = [0xf2b63c, 0xd9473a, 0x2f6fb0, 0x5cb83a, 0xff7aa8][i]; PL(fillC, plast(pcol), a0 + 3 + i * 1.8, (c0 + c1) / 2, y0 + 0.004, 0.0038, 0.16, false); P(fillS, clay(0xe9c9a0, { rough: 0.7 }), a0 + 3 + i * 1.8, (c0 + c1) / 2 - 0.085 / K, y0 + 0.004, 0.0038, 0.0038, 0.009); }
P(fillU, clay(0xff9ec2, { rough: 0.8 }), a0 + 14, c0 + 3, y0 + 0.008, 0.04, 0.014, 0.022, 0.4);
P(fillU, clay(0x4f9a8c, { rough: 0.7 }), a1 - 7, (c0 + c1) / 2, y0 + 0.006, 0.15, 0.012, 0.21, 0.1);
P(fillU, ivory, a1 - 7, (c0 + c1) / 2, y0 + 0.0125, 0.14, 0.001, 0.2, 0.1);
}
};
ctx.drawers = [];
var trayM = matte(0xe2d6c2);
var drawer = function (face, f0, f1, z0, z1, p0, depth, fm, knob, kind) {
var g = new T.Group(); scene.add(g); var prev = group; group = g;
var alongX = face === 'S' || face === 'N', sgn = face === 'S' || face === 'E' ? 1 : -1;
var bx = function (a0, a1, b0, b1, h0, h1) { return alongX ? box(a0, b0, a1, b1, h0, h1, trayM, 0.003) : box(b0, a0, b1, a1, h0, h1, trayM, 0.003); };
if (alongX) box(f0, p0, f1, p0 + 1, z0, z1, fm, 0.006); else box(p0, f0, p0 + 1, f1, z0, z1, fm, 0.006);
var kn = knob();
var b0 = sgn > 0 ? p0 - depth : p0 + 1, b1 = sgn > 0 ? p0 : p0 + 1 + depth, t0 = z0 + 1, t1 = z1 - 2;
bx(f0 + 1, f1 - 1, b0, b1, t0, t0 + 0.8);
bx(f0 + 1, f0 + 1.8, b0, b1, t0, t1); bx(f1 - 1.8, f1 - 1, b0, b1, t0, t1);
if (sgn > 0) bx(f0 + 1, f1 - 1, b0, b0 + 0.8, t0, t1); else bx(f0 + 1, f1 - 1, b1 - 0.8, b1, t0, t1);
if (kind) fillDrawer(kind, alongX, f0 + 2, f1 - 2, sgn > 0 ? b0 + 1.4 : b0 + 0.6, sgn > 0 ? b1 - 0.6 : b1 - 1.4, t0 + 0.8, t1);
group = prev;
var dist = depth * K * 0.7, fc = (f0 + f1) / 2, pc = sgn > 0 ? p0 + 2 : p0 - 1;
ctx.drawers.push({ knob: kn, group: g, out: new T.Vector3(alongX ? 0 : sgn * dist, 0, alongX ? sgn * dist : 0), t: 0, target: 0,
mid: new T.Vector3(alongX ? X(fc) : X(pc), (z0 + z1) / 200, alongX ? Z(pc) : Z(fc)), closed: face === 'S' ? 0 : face === 'N' ? Math.PI : face === 'E' ? Math.PI / 2 : -Math.PI / 2 });
};
var shell = function (x1, y1, x2, y2, h1, h2, face) {
var t = 1.2;
box(x1, y1, x2, y2, h2 - 2, h2, oak, 0.01);
box(x1, y1, x2, y2, h1, h1 + t, oak, 0.004);
if (face === 'S' || face === 'N') { box(x1, y1, x1 + t, y2, h1, h2, oak, 0.004); box(x2 - t, y1, x2, y2, h1, h2, oak, 0.004); if (face === 'S') box(x1, y1, x2, y1 + t, h1, h2, oak, 0.004); else box(x1, y2 - t, x2, y2, h1, h2, oak, 0.004); }
else { box(x1, y1, x2, y1 + t, h1, h2, oak, 0.004); box(x1, y2 - t, x2, y2, h1, h2, oak, 0.004); if (face === 'E') box(x1, y1, x1 + t, y2, h1, h2, oak, 0.004); else box(x2 - t, y1, x2, y2, h1, h2, oak, 0.004); }
};
var cabDoor = function (hx, hy, side, face, build, cx, cy, amax) {
var pv = new T.Group(); pv.position.set(X(hx), 0, Z(hy)); scene.add(pv);
var g = new T.Group(); g.position.set(-X(hx), 0, -Z(hy)); pv.add(g);
var prev = group; group = g; var kn = build(); group = prev;
var sg = face === 'S' ? 1 : -1;
ctx.drawers.push({ knob: kn, group: pv, ang: -(amax || 1.9) * side * sg, t: 0, target: 0, mid: new T.Vector3(X(cx), cy, Z(hy + sg * 2)), closed: face === 'S' ? 0 : Math.PI });
};
var vanG = new T.Group(); scene.add(vanG); var vanPrev = group; group = vanG; shell(140, 264, 232, 298, 48, 82, 'S'); group = vanPrev;
[[141, 185.6, 'candles'], [186.4, 231, 0]].forEach(function (d) { drawer('S', d[0], d[1], 49, 81, 298, 31, matte(0xeeebe6), function () { return cb((d[0] + d[1]) / 2, 300, 14, 1.4, 76, 77.5, clay(0x2b2b2b, { rough: 0.35, spec: 0.8 }), 0.004); }, d[2]); });
var chest = function (x1, y1, x2, y2, h, rows, cols, face, fronts, kinds) {
var plinth = matte(0x2b2b2b), knobM = clay(0x2b2b2b, { rough: 0.35, spec: 0.8 });
shell(x1, y1, x2, y2, 10, h, face);
box(x1 + 1.5, y1 + 1.5, x2 - 1.5, y2 - 1.5, 6, 10, plinth, 0.004);
var alongX = face === 'S' || face === 'N', a0 = alongX ? x1 : y1, a1 = alongX ? x2 : y2;
var p0 = face === 'S' ? y2 : face === 'N' ? y1 - 1 : face === 'E' ? x2 : x1 - 1, kp = face === 'S' || face === 'E' ? p0 + 1.6 : p0 - 0.6;
var cw = (a1 - a0) / cols, rh = (h - 12) / rows;
for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
var f0 = a0 + c * cw + 0.4, f1 = a0 + (c + 1) * cw - 0.4, z0 = 11 + r * rh + 0.5, z1 = 11 + (r + 1) * rh - 0.5;
var fm = typeof fronts === 'function' ? fronts(r, c) : fronts;
var hm = (f0 + f1) / 2, zm = z1 - Math.min(6, rh * 0.3), hl = Math.min(12, cw * 0.4);
(function (hm, zm, hl) { drawer(face, f0, f1, z0, z1, p0, (alongX ? y2 - y1 : x2 - x1) - 3, fm, function () { if (alongX) return cb(hm, kp, hl, 1.2, zm - 0.8, zm + 0.8, knobM, 0.004); return cb(kp, hm, 1.2, hl, zm - 0.8, zm + 0.8, knobM, 0.004); }, typeof kinds === "function" ? kinds(r, c) : kinds); })(hm, zm, hl);
}
};
var white = matte(0xeeebe6), handleM = clay(0x2b2b2b, { rough: 0.35, spec: 0.8 });
shell(880, 90, 965, 124, 10, 52, 'S');
shell(880, 90, 965, 124, 52, 212, 'S');
box(881.2, 91.2, 963.8, 122, 140, 141.5, oak, 0.004);
box(881.2, 108, 963.8, 110, 186, 188, handleM, 0.004);
box(882, 92, 963, 122, 6, 10, matte(0x2b2b2b), 0.004);
[[881, 922.3], [922.7, 964]].forEach(function (d, i) {
cabDoor(i ? d[1] : d[0], 124, i ? -1 : 1, 'S', function () { box(d[0], 124, d[1], 125.2, 52, 210, white, 0.006); return cb(i ? d[0] + 3 : d[1] - 3, 126.4, 1.2, 1.6, 105, 150, handleM, 0.004); }, (d[0] + d[1]) / 2, 1.3);
[[11, 30.5], [31.5, 51]].forEach(function (z) {
drawer('S', d[0], d[1], z[0], z[1], 124, 30, white, function () { return cb((d[0] + d[1]) / 2, 126.4, 14, 1.6, z[1] - 6, z[1] - 4.5, handleM, 0.004); }, z[0] < 20 ? "socks" : "clothes");
});
});
var wardHang = new T.RoundedBoxGeometry(0.03, 0.38, 0.4, 2, 0.012), wardBar = new T.RoundedBoxGeometry(0.008, 0.012, 0.38, 1, 0.003), wardHook = new T.TorusGeometry(0.012, 0.0018, 4, 10, Math.PI * 1.4);
for (var wh = 0; wh < 9; wh++) {
var whx = 887 + wh * 8.6, wgm = put(new T.Mesh(wardHang, fillCloth(fillCols[(wh * 3 + 1) % fillCols.length]))); wgm.position.set(X(whx), 1.65, Z(108)); wgm.rotation.z = (rndT() - 0.5) * 0.06;
put(new T.Mesh(wardBar, M(0x8a5a34))).position.set(X(whx), 1.845, Z(109));
var whk = put(new T.Mesh(wardHook, steelM)); whk.position.set(X(whx), 1.87, Z(109)); whk.rotation.y = Math.PI / 2;
}
[[894, 0], [915, 3]].forEach(function (ws) { for (var wl = 0; wl < 4; wl++) fillPart(fillU, fillCloth(fillCols[(ws[1] + wl * 2) % fillCols.length]), ws[0] + (rndT() - 0.5), 106, 0.547 + wl * 0.03, 0.3, 0.028, 0.32, (rndT() - 0.5) * 0.06); });
fillPart(fillU, clay(0xe9d8b4, { rough: 0.8 }), 945, 104, 0.6, 0.3, 0.13, 0.2, 0.05); fillPart(fillU, clay(0xd9c6a8, { rough: 0.8 }), 945, 104, 0.67, 0.31, 0.012, 0.21, 0.05);
[927.8, 932.3].forEach(function (shx) { fillPart(fillU, clay(0xf4f4f0, { rough: 0.6 }), shx, 106, 0.541, 0.072, 0.017, 0.25); fillPart(fillS, clay(0x2f6fb0, { rough: 0.7 }), shx, 108.5, 0.575, 0.034, 0.04, 0.1); fillPart(fillS, clay(0x2f6fb0, { rough: 0.7 }), shx, 101.5, 0.558, 0.033, 0.024, 0.07); fillPart(fillC, M(0x1d1e24), shx, 109.5, 0.61, 0.024, 0.004, 0.034); });
fillPart(fillU, fillCloth(0xd9473a), 900, 106, 1.43, 0.26, 0.03, 0.3, 0.04); fillPart(fillU, fillCloth(0x8aa6b6), 950, 106, 1.43, 0.24, 0.03, 0.3, -0.05);
var rodG = new T.Group(); rodG.rotation.set(-0.09, 0, -0.035); rodG.position.set(X(960.5), 0.545, Z(103)).add(new T.Vector3(0, 0.5, 0).applyEuler(rodG.rotation)); scene.add(rodG);
var rodP = function (geo, mat, y) { var m = new T.Mesh(geo, mat); m.position.y = y - 0.5; m.castShadow = m.receiveShadow = true; rodG.add(m); return m; };
var rodY = clay(0xffd23c, { rough: 0.35, coat: 1 }), rodR = clay(0xe8423a, { rough: 0.35, coat: 1 });
rodP(new T.SphereGeometry(0.021, 16, 12), rodY, 0.012);
rodP(new T.CylinderGeometry(0.017, 0.019, 0.2, 20), clay(0x2f9e44, { rough: 0.45, coat: 0.6 }), 0.11);
rodP(new T.TorusGeometry(0.019, 0.005, 8, 20), rodY, 0.21).rotation.x = Math.PI / 2;
rodP(new T.CylinderGeometry(0.006, 0.011, 0.8, 14), clay(0x6fdc5a, { rough: 0.35, coat: 1 }), 0.61);
rodP(new T.SphereGeometry(0.011, 12, 10), rodY, 1.01);
rodG.updateMatrixWorld();
var rodTip = rodG.localToWorld(new T.Vector3(0, 0.51, 0));
var rodL = new T.Mesh(new T.CylinderGeometry(0.0012, 0.0012, 0.32, 5), matte(0xf4f1ea)); rodL.position.set(rodTip.x, rodTip.y - 0.16, rodTip.z); scene.add(rodL); rodG.attach(rodL);
var rodH = new T.Mesh(new T.TorusGeometry(0.016, 0.005, 8, 20), rodR); rodH.position.set(rodTip.x, rodTip.y - 0.335, rodTip.z); rodH.castShadow = true; scene.add(rodH); rodG.attach(rodH);
rodG.userData.size = 0.9; rodG.userData.hy = 0; rodG.userData.pickR = 0.25; rodG.userData.hold = 0.7; rodG.userData.line = [rodL, rodH]; ctx.keys.push({ id: 'rod', g: rodG });
chest(700, 86, 830, 108, 78, 2, 3, 'S', white, function (r, c) { return (r ? ['candles', 'media', 'games'] : ['media', 'games', 'candles'])[c]; });
shell(399.5, 258, 420, 384, 12, 55, 'E');
var tvKnob = clay(0xe0b040, { rough: 0.3, coat: 1 }), tvFront = matte(0xeeebe6), tvLeg = clay(0x2b2b30, { rough: 0.4, spec: 0.6 });
[[401.5, 260.5], [418, 260.5], [401.5, 381.5], [418, 381.5]].forEach(function (l) { cyl(l[0], l[1], 1.3, 0.8, 6, 12, tvLeg, 16); });
[[259.5, 300.1], [300.7, 341.3], [341.9, 382.5]].forEach(function (d, di) { drawer('E', d[0], d[1], 13.6, 52.6, 420, 19, tvFront, function () { return ball(422, (d[0] + d[1]) / 2, 33, 1.6, tvKnob); }, ['media', 'games', 'candles'][di]); });
chest(994, 236, 1016, 290, 92, 4, 1, 'E', function (r) { return matte([0xa9c1cf, 0xf2c9c4, 0xf3e0a8, 0xb9d3c0][r]); }, function (r) { return ['toys', 'art', 'socks', 'clothes'][r]; });
chest(1015, 309, 1105, 334, 86, 3, 2, 'S', white, function (r) { return r === 2 ? 'socks' : 'clothes'; });
cyl(1035, 321, 5, 5, 86, 110, clay(0xe9e4dc, { rough: 0.4, coat: 0.5 }), 24);
[[1070, 0xd9c6a8], [1082, 0x8aa6b6], [1090, 0xc9a37c]].forEach(function (bk, i) { box(bk[0], 312, bk[0] + 6 + i, 330, 86, 89 + i * 1.5, clay(bk[1], { rough: 0.6 }), 0.004); });
var monstera = function (px, py) {
var g = new T.Group(); g.position.set(X(px), 0.06, Z(py)); scene.add(g);
var add = function (m) { m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
var potM = clay(0xe9e4dc, { rough: 0.45, coat: 0.3 }); potM.side = T.DoubleSide;
add(new T.Mesh(new T.CylinderGeometry(0.2, 0.16, 0.4, 40, 1, true), potM)).position.y = 0.2;
add(new T.Mesh(new T.CircleGeometry(0.192, 32), clay(0x3b2a1e, { rough: 1, lump: 0.05, fine: 0.06 }))).rotation.x = -Math.PI / 2;
g.children[1].position.y = 0.36;
var leafM = clay(0x2f5f2c, { rough: 0.45, spec: 0.5 }); leafM.side = T.DoubleSide;
var stemM = clay(0x4f7a35, { rough: 0.5 });
var sh = new T.Shape();
sh.moveTo(0, 0.03);
sh.bezierCurveTo(-0.05, -0.04, -0.2, -0.04, -0.25, 0.1);
sh.bezierCurveTo(-0.29, 0.24, -0.2, 0.4, 0, 0.48);
sh.bezierCurveTo(0.2, 0.4, 0.29, 0.24, 0.25, 0.1);
sh.bezierCurveTo(0.2, -0.04, 0.05, -0.04, 0, 0.03);
[-1, 1].forEach(function (sd) { for (var k = 0; k < 4; k++) { var hp = new T.Path(); hp.absellipse(sd * (0.13 + k * 0.012), 0.06 + k * 0.085, 0.05 - k * 0.006, 0.011, 0, Math.PI * 2, true, sd * (0.35 + k * 0.15)); sh.holes.push(hp); } });
var lg = new T.ShapeGeometry(sh, 20), lp = lg.attributes.position;
for (var i = 0; i < lp.count; i++) { var lx = lp.getX(i), ly = lp.getY(i); lp.setZ(i, -1.1 * lx * lx - 0.25 * ly * ly); }
lg.computeVertexNormals();
var up = new T.Vector3(0, 1, 0);
for (var n = 0; n < 9; n++) {
var a = Math.PI / 2 + 1.15 + ((n * 0.618034) % 1) * (Math.PI * 2 - 2.3), L = (0.55 + (n % 4) * 0.13) * (1 - 0.5 * Math.max(0, Math.sin(a))), sc = (0.75 + (n % 3) * 0.18) * (1 - 0.3 * Math.max(0, Math.sin(a)));
var out = new T.Vector3(Math.cos(a), 0, Math.sin(a));
var p0 = new T.Vector3(out.x * 0.03, 0.37, out.z * 0.03);
var p2 = new T.Vector3(out.x * L * 0.55, 0.37 + L * 0.95, out.z * L * 0.55);
var p1 = new T.Vector3(out.x * L * 0.1, 0.37 + L * 0.8, out.z * L * 0.1);
var curve = new T.QuadraticBezierCurve3(p0, p1, p2);
add(new T.Mesh(new T.TubeGeometry(curve, 16, 0.009, 6, false), stemM)).userData.noCollide = true;
var dir = curve.getTangent(1).clone().multiplyScalar(0.3).add(out).add(new T.Vector3(0, -0.35, 0)).normalize();
var zN = up.clone().sub(dir.clone().multiplyScalar(up.dot(dir))).normalize(), xN = new T.Vector3().crossVectors(dir, zN);
var leaf = add(new T.Mesh(lg, leafM)); leaf.userData.noCollide = true;
leaf.matrixAutoUpdate = false;
leaf.matrix.makeBasis(xN, dir, zN).scale(new T.Vector3(sc, sc, sc));
leaf.matrix.setPosition(p2.clone().sub(dir.clone().multiplyScalar(0.03 * sc)));
}
};
monstera(805, 470);
var kenM = clay(0xa4553a, { rough: 0.8, fine: 0.02 }), kenR = clay(0x3e5f4a, { rough: 0.7, fine: 0.02 }), boneM = clay(0xf3ead8, { rough: 0.6 });
var kgp = new T.Group(); kgp.position.set(X(950), 0.06, Z(470)); kgp.rotation.y = 0.4; scene.add(kgp);
var kb = function (geo, mat, x, y, z, rz) { var me = new T.Mesh(geo, mat); me.position.set(x, y, z); if (rz) me.rotation.z = rz; me.castShadow = me.receiveShadow = mat !== kenIn; kgp.add(me); return me; };
var krb = function (w, h, d, r) { return new T.RoundedBoxGeometry(w, h, d, 2, r); };
var kenIn = new T.MeshBasicMaterial({ color: 0x000000, fog: false, toneMapped: false });
var rugM = clay(0x7f9bb0, { rough: 1, fine: 0.05, lump: 0.02 }), rugE = clay(0xe8dcc4, { rough: 1, fine: 0.04 });
var rug = kb(new T.CylinderGeometry(0.55, 0.55, 0.012, 64), rugM, 0.07, 0.006, -0.26); rug.scale.z = 0.92; rug.castShadow = false;
var rugR = kb(new T.TorusGeometry(0.54, 0.014, 8, 64), rugE, 0.07, 0.012, -0.26); rugR.rotation.x = Math.PI / 2; rugR.scale.y = 0.92; rugR.castShadow = false;
kb(krb(0.6, 0.04, 0.7, 0.01), kenM, 0, 0.02, 0);
kb(krb(0.6, 0.42, 0.03, 0.008), kenM, 0, 0.25, 0.335);
[-0.285, 0.285].forEach(function (x) { kb(krb(0.03, 0.42, 0.7, 0.008), kenM, x, 0.25, 0); });
[-0.215, 0.215].forEach(function (x) { kb(krb(0.17, 0.42, 0.03, 0.008), kenM, x, 0.25, -0.335); });
kb(krb(0.26, 0.1, 0.03, 0.008), kenM, 0, 0.41, -0.335);
kb(new T.BoxGeometry(0.52, 0.4, 0.6), kenIn, 0, 0.24, 0.02);
var kt = new T.Shape(); kt.moveTo(-0.3, 0); kt.lineTo(0.3, 0); kt.lineTo(0, 0.18); kt.lineTo(-0.3, 0);
[-0.35, 0.32].forEach(function (z) { kb(new T.ExtrudeGeometry(kt, { depth: 0.03, bevelEnabled: false }), kenM, 0, 0.46, z); });
var kAng = Math.atan2(0.18, 0.3), kLen = Math.hypot(0.34, 0.204);
[-1, 1].forEach(function (sd) { kb(krb(kLen, 0.03, 0.8, 0.01), kenR, sd * 0.16, 0.555, 0, -sd * kAng); });
kb(krb(0.04, 0.03, 0.8, 0.01), kenR, 0, 0.645, 0);
var bone = new T.Group(); bone.position.set(0, 0.53, -0.368); bone.rotation.z = Math.PI / 2; kgp.add(bone);
var bs = new T.Mesh(new T.CylinderGeometry(0.011, 0.011, 0.12, 12), boneM); bs.castShadow = true; bone.add(bs);
[[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (q) { var bb = new T.Mesh(new T.SphereGeometry(0.018, 14, 10), boneM); bb.position.set(q[0] * 0.014, q[1] * 0.062, 0); bb.castShadow = true; bone.add(bb); });
var plqTex = tex(512, 180, function (g, w, h) { var gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#f4f6f8'); gr.addColorStop(0.5, '#cfd5db'); gr.addColorStop(1, '#eef1f4'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.font = '800 132px "Helvetica Neue", Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillText('ETHAN', w / 2 + 3, h / 2 + 5); g.fillStyle = '#1f2328'; g.fillText('ETHAN', w / 2, h / 2 + 2); });
var plq = kb(krb(0.17, 0.06, 0.006, 0.004), new T.MeshPhysicalMaterial({ color: 0xffffff, map: plqTex, metalness: 0.5, roughness: 0.3, clearcoat: 1 }), 0, 0.41, -0.353);
[-1, 1].forEach(function (sd) { kb(new T.SphereGeometry(0.004, 8, 6), clay(0x9aa0a8, { spec: 1, rough: 0.2 }), sd * 0.077, 0.41, -0.357); });
var spr = function (draw, w, h) { var cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d')); var tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; var sp = new T.Sprite(new T.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, fog: false })); sp.raycast = function () {}; kgp.add(sp); return sp; };
var eyeDraw = function (sd) { return function (g) {
var h = g.createRadialGradient(64, 68, 10, 64, 68, 62); h.addColorStop(0, 'rgba(255,240,170,0.35)'); h.addColorStop(1, 'rgba(255,240,170,0)');
g.fillStyle = h; g.fillRect(0, 0, 128, 128);
g.save(); g.beginPath(); g.moveTo(0, 46 - sd * 16); g.lineTo(128, 46 + sd * 16); g.lineTo(128, 128); g.lineTo(0, 128); g.closePath(); g.clip();
g.shadowColor = 'rgba(255,235,150,0.9)'; g.shadowBlur = 10; g.fillStyle = '#fffbe8';
g.beginPath(); g.ellipse(64, 68, 42, 30, 0, 0, Math.PI * 2); g.fill(); g.restore();
}; };
var eyes = [-1, 1].map(function (sd) { var e = spr(eyeDraw(sd), 128, 128); e.position.set(sd * 0.05, 0.21, -0.29); e.scale.set(0.09, 0.09, 1); e.material.opacity = 0; e.userData.sd = sd; return e; });
var grrF = '400 46px ' + (getComputedStyle(document.documentElement).getPropertyValue('--font-gribouille') || '"Comic Sans MS"') + ', cursive';
var grrDraw = function (n) { return function (g) {
g.font = grrF; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
['g', 'r', 'r'].forEach(function (ch, k) { g.save(); g.translate(36 + k * 28, 34 + (k === 1 ? -3 : 2)); g.rotate((k - 1) * 0.12 + (n % 2 ? 0.05 : -0.05)); g.lineWidth = 7; g.strokeStyle = 'rgba(30,20,15,0.55)'; g.strokeText(ch, 0, 0); g.fillStyle = '#fff'; g.fillText(ch, 0, 0); g.restore(); });
}; };
var grr = [0, 1, 2, 3].map(function (n) { return spr(grrDraw(n), 128, 64); });
document.fonts.load(grrF).then(function () { grr.forEach(function (sp, n) { var g = sp.material.map.image.getContext('2d'); g.clearRect(0, 0, 128, 64); grrDraw(n)(g); sp.material.map.needsUpdate = true; }); });
grr.forEach(function (g) { g.scale.set(0.001, 0.001, 1); g.material.opacity = 0; });
ctx.kennel = { eyes: eyes, grr: grr, root: kgp, near: 0 };
var rb = function (w, h, d, r) { return new T.RoundedBoxGeometry(w, h, d, 2, r); };
var group3 = function (px, py, ry, parts) {
var g = new T.Group(); g.position.set(X(px), 0.06, Z(py)); g.rotation.y = ry;
parts.forEach(function (p) { var me = new T.Mesh(p[0], p[1]); me.position.set(p[2], p[3], p[4]); me.castShadow = me.receiveShadow = true; g.add(me); });
scene.add(g);
};
var sofaM = clay(0x8a7260, { rough: 0.85, fine: 0.02 }), sofaLeg = oak, throwM = clay(0x6f8a6a, { rough: 0.95, fine: 0.03 });
var puff = function (g, ax, amt) {
g.computeBoundingBox(); var bb = g.boundingBox, pa = g.attributes.position, ks = ['x', 'y', 'z'], o = ks.filter(function (k) { return k !== ax; });
for (var i = 0; i < pa.count; i++) {
var v = { x: pa.getX(i), y: pa.getY(i), z: pa.getZ(i) };
var u = v[o[0]] / ((bb.max[o[0]] - bb.min[o[0]]) / 2), w = v[o[1]] / ((bb.max[o[1]] - bb.min[o[1]]) / 2);
v[ax] += Math.sign(v[ax]) * amt * Math.max(0, 1 - u * u) * Math.max(0, 1 - w * w);
pa.setXYZ(i, v.x, v.y, v.z);
}
g.computeVertexNormals(); return g;
};
var rb4 = function (w, h, d, r) { return new T.RoundedBoxGeometry(w, h, d, 4, r); };
var seatC = puff(rb4(0.6, 0.15, 0.68, 0.06), 'y', 0.025);
var backC = puff(rb4(0.6, 0.44, 0.18, 0.08), 'z', 0.035); backC.rotateX(-0.16);
var pill = function (ry, rz) { var g = puff(rb4(0.4, 0.4, 0.1, 0.05), 'z', 0.05); g.rotateX(-0.25); g.rotateZ(rz); g.rotateY(ry); return g; };
var sLeg = new T.CylinderGeometry(0.024, 0.014, 0.12, 10);
var pillA = clay(0xc9923e, { rough: 0.95, fine: 0.03 }), pillB = clay(0xb8644a, { rough: 0.95, fine: 0.03 });
var seatM = clay(0xd9d1c4, { rough: 0.9, fine: 0.02 }), legGeo = new T.CylinderGeometry(0.02, 0.013, 0.43, 12);
var cSeat = puff(rb4(0.42, 0.07, 0.42, 0.03), 'y', 0.018), cFrame = rb4(0.44, 0.045, 0.44, 0.01);
var cBack = puff(rb4(0.36, 0.3, 0.05, 0.022), 'z', 0.012);
(function () { var pa = cBack.attributes.position; for (var i = 0; i < pa.count; i++) { var x = pa.getX(i); pa.setZ(i, pa.getZ(i) + 0.5 * x * x); } cBack.rotateX(-0.1); cBack.computeVertexNormals(); })();
var cRail = rb4(0.42, 0.04, 0.03, 0.012); cRail.rotateX(-0.1);
var cPost = rb4(0.03, 0.5, 0.03, 0.01); cPost.rotateX(-0.1);
var cStr = rb4(0.36, 0.018, 0.018, 0.006);
var chairHit = new T.BoxGeometry(0.44, 0.52, 0.46), chairHitM = new T.MeshBasicMaterial({ visible: false });
[[727, 267, Math.PI / 2], [727, 308, Math.PI / 2], [727, 349, Math.PI / 2], [843, 267, -Math.PI / 2], [843, 308, -Math.PI / 2], [843, 349, -Math.PI / 2], [785, 225, 0], [785, 391, Math.PI]].forEach(function (c) {
group3(c[0], c[1], c[2], [[chairHit, chairHitM, 0, 0.32, -0.02], [cFrame, oak, 0, 0.445, 0], [cSeat, seatM, 0, 0.495, 0.01], [cBack, seatM, 0, 0.73, -0.2], [cRail, oak, 0, 0.95, -0.225],
[cPost, oak, -0.19, 0.71, -0.21], [cPost, oak, 0.19, 0.71, -0.21],
[legGeo, oak, -0.19, 0.215, -0.19], [legGeo, oak, 0.19, 0.215, -0.19], [legGeo, oak, -0.19, 0.215, 0.19], [legGeo, oak, 0.19, 0.215, 0.19],
[cStr, oak, 0, 0.14, 0.19], [cStr, oak, 0, 0.14, -0.19]]);
});
var shelfW = oak;
[[958, 238], [981, 238], [958, 342], [981, 342]].forEach(function (l) { cyl(l[0], l[1], 1.6, 1.6, 6, 158, shelfW, 16); });
[40, 85, 130, 156].forEach(function (hs) { box(955, 236, 984, 344, hs - 3, hs, shelfW, 0.012); });
[[267, 93, 40, 36], [322.5, 60, 40, 36], [248, 27, 85, 36], [292, 92, 85, 36], [264.5, 84, 130, 21], [320.5, 67, 130, 21], [257.5, 60, 156, 26]].forEach(function (sb) { shelfBooks(969.5, sb[0], -Math.PI / 2, sb[1], 46, sb[2], sb[3]); });
cyl(970, 300, 6, 6, 40, 56, clay(0xbfe6ef, { rough: 0.05, coat: 1 }), 32); ball(970, 300, 48, 4, clay(0xf2b63c, { rough: 0.4 }));
pottedPlant(968, 325, 85, 'snake', 0xf3e3c6, 5, 10);
pottedPlant(368, 474, 6, 'snake', 0x4f9a8c, 13, 34);
cyl(972, 260, 4, 4, 85, 98, clay(0xfaf3e6, { rough: 0.6, sss: 1 }), 24); ball(972, 260, 100, 1, clay(0xffd27a, { rough: 0.4 }));
cb(968, 295, 16, 12, 130, 140, clay(0x8c3a8c, { rough: 0.4, coat: 0.6 }), 0.03);
var artTex = function (seed) {
return tex(256, 320, function (g, w, h) {
var cols = [['#ffd8a8', '#e8553e', '#2f6fb0', '#f2b63c'], ['#d6efe6', '#4f9a8c', '#e9a23b', '#b5482f'], ['#f9e3ef', '#8c3a8c', '#f2b63c', '#2f6fb0']][seed];
g.fillStyle = cols[0]; g.fillRect(0, 0, w, h);
g.fillStyle = cols[1]; g.beginPath(); g.arc(w * 0.38, h * 0.4, 70, 0, 6.3); g.fill();
g.fillStyle = cols[2]; g.fillRect(w * 0.45, h * 0.52, 110, 120);
g.fillStyle = cols[3]; g.beginPath(); g.moveTo(30, h - 30); g.lineTo(w * 0.5, h * 0.62); g.lineTo(w - 30, h - 30); g.fill();
});
};


box(756, 253, 814, 363, 72, 76, oak, 0.01);
box(756, 253, 814, 363, 6, 76, new T.MeshBasicMaterial({ visible: false }), 0);
[[759, 256], [811, 256], [759, 360], [811, 360]].forEach(function (l) { cb(l[0], l[1], 3.4, 3.4, 6, 72, oak, 0.006); });
box(725, 228, 845, 388, 6, 8, clay(0xf1eee8, { rough: 0.98, spec: 0.15, map: rugTex, bump: rugBump, bs: 2.5 }), 0.02);



box(392, 457, 637, 501, 6, 100, clay(0xfdf6dc, { rough: 0.5 }), 0.03);
box(390, 453, 639, 503, 100, 106, clay(0xd9a86a, { rough: 0.35, coat: 0.6, map: woodTex }), 0.02);

cb(410, 478, 22, 26, 106, 140, clay(0xd9473a, { rough: 0.3, coat: 0.8 }), 0.03);
cyl(414, 470, 3.5, 3, 106, 114, clay(0xfaf3e6, { rough: 0.3 }));
ball(612, 478, 112, 4, clay(0x9ccf3a, { rough: 0.4 })); ball(620, 474, 112, 3.5, clay(0xf2d13a, { rough: 0.4 }));

box(397, 559.2, 625, 594, 6, 7.2, oak, 0.004);
box(397, 592.8, 625, 594, 7.2, 84, oak, 0.004);
box(397, 559.2, 398.2, 592.8, 7.2, 84, oak, 0.004); box(623.8, 559.2, 625, 592.8, 7.2, 84, oak, 0.004);
[[397, 520.5, 559.2, 594], [549.5, 625, 559.2, 594], [520.5, 549.5, 559.2, 564.5], [520.5, 549.5, 589.5, 594]].forEach(function (tp) { box(tp[0], tp[2], tp[1], tp[3], 84, 86, oak, 0.004); });
box(438, 560.4, 623.8, 592.8, 44, 45.2, matte(0xa7b2a2), 0.004);
var kitM = matte(0xa7b2a2), kitH = clay(0x2b2b2b, { rough: 0.35, spec: 0.8 });
box(397, 558, 625, 559.2, 6, 12, kitM, 0.003); box(397, 558, 625, 559.2, 82, 86, kitM, 0.003);
box(397, 558, 399, 559.2, 12, 82, kitM, 0.003); box(622.5, 558, 625, 559.2, 12, 82, kitM, 0.003);
for (var ks = 1; ks < 6; ks++) box(399 + ks * 37.5 - 2, 558, 399 + ks * 37.5, 559.2, 12, 82, kitM, 0.003);
[436.5, 474].forEach(function (rx) { box(rx, 558, rx + 35.5, 559.2, 64, 65.5, kitM, 0.003); });
for (var dk = 0; dk < 6; dk++) (function (dx2, dk) {
var kdr = dk === 1 || dk === 2;
var l0 = dk === 1 ? dx2 : dx2 - 0.85, l1 = dx2 + 35.5 + 0.85;
var mk = function () { box(l0, 556.5, l1, 558, 12, kdr ? 64 : 82, kitM, 0.01); return dk === 0 ? cb(dx2 + 17.75, 556, 10, 1.5, 74, 76, kitH, 0.005) : cb(dk % 2 ? dx2 + 33 : dx2 + 2.5, 556, 1.5, 1.5, kdr ? 44 : 56, kdr ? 60 : 76, kitH, 0.005); };
if (kdr) drawer('N', l0, l1, 65.5, 82, 556.5, 33, kitM, function () { return cb(dx2 + 17.75, 556, 10, 1.5, 76.5, 78, kitH, 0.005); }, dk === 1 ? 'cutlery' : 'utensils');
if (dk !== 0) cabDoor(dk % 2 ? l0 : l1, 557, dk % 2 ? 1 : -1, 'N', mk, dx2 + 17.75, 0.5, 1.55);
})(399 + dk * 37.5, dk);
var mugHandleG = new T.TorusGeometry(0.022, 0.006, 6, 12, Math.PI);
var kitPlateM = clay(0xf6f3ec, { rough: 0.25, coat: 0.6 }), kitPotM = clay(0x8a8f96, { rough: 0.3, spec: 1 }), kitGlassM = clay(0xdcecf0, { rough: 0.08, coat: 1, spec: 1 });
for (var kc = 1; kc < 6; kc++) {
var kcx = 399 + kc * 37.5 + 17.75;
if (kc === 3) { [0xf2b63c, 0x4f9a8c, 0xe8553e, 0x7cc3e6].forEach(function (bc, bi) { fillPart(fillC, clay(bc, { rough: 0.35, coat: 0.5 }), kcx - 10 + bi * 6.5, 572 + (bi % 2) * 8, 0.072 + 0.09 + bi * 0.01, 0.03, 0.18 + bi * 0.02, 0.03); fillPart(fillC, 0xfaf3e6, kcx - 10 + bi * 6.5, 572 + (bi % 2) * 8, 0.072 + 0.19 + bi * 0.02, 0.012, 0.02, 0.012); }); }
else if (kc % 2) { for (var kp = 0; kp < 7; kp++) fillPart(fillC, kitPlateM, kcx - 7, 576, 0.077 + kp * 0.012, 0.11, 0.01, 0.11); fillPart(fillC, kitPotM, kcx + 9, 578, 0.142, 0.09, 0.14, 0.09); fillPart(fillC, 0x2b2b30, kcx + 9, 578, 0.216, 0.092, 0.008, 0.092); }
else { for (var kbw = 0; kbw < 4; kbw++) fillPart(fillS, kitPlateM, kcx - 6, 576, 0.1 + kbw * 0.018, 0.08, 0.035, 0.08); fillPart(fillU, kitPotM, kcx + 9, 576, 0.1, 0.16, 0.055, 0.3); }
if (kc % 2) [-8, 6].forEach(function (mo, mi) { var mugM = clay([0xe8553e, 0x4f9a8c, 0xf2b63c, 0x2f6fb0][(kc + mi) % 4], { rough: 0.3, coat: 0.7 }); fillPart(fillC, mugM, kcx + mo, 587, 0.452 + 0.045, 0.038, 0.09, 0.038); var mh = put(new T.Mesh(mugHandleG, mugM)); mh.rotation.z = -Math.PI / 2; mh.position.set(X(kcx + mo) + 0.038, 0.452 + 0.05, Z(587)); });
if (kc % 2) { for (var kg = 0; kg < 4; kg++) fillPart(fillC, kitGlassM, kcx - 10 + kg * 6.5, 570 + (kg % 2) * 9, 0.452 + 0.05, 0.032, 0.1, 0.032); }
else { fillPart(fillU, clay([0xf2b63c, 0xd9473a][kc / 2 - 1], { rough: 0.6 }), kcx - 7, 578, 0.452 + 0.095, 0.2, 0.19, 0.07, 0.05); [0, 1].forEach(function (jr) { fillPart(fillC, kitGlassM, kcx + 7 + jr * 7, 574, 0.452 + 0.07, 0.04, 0.14, 0.04); fillPart(fillC, clay([0xe8553e, 0xf2d13a][jr], { rough: 0.5 }), kcx + 7 + jr * 7, 574, 0.452 + 0.1, 0.037, 0.06, 0.037); fillPart(fillC, 0xd8b040, kcx + 7 + jr * 7, 574, 0.452 + 0.148, 0.041, 0.016, 0.041); }); }
}
var slabXZ = function (outer, holes, y0, th, mat, bv) {
var rect = function (p, r, ins) { var x0 = X(r[0]) + ins, x1 = X(r[1]) - ins, z0 = Z(r[2]) + ins, z1 = Z(r[3]) - ins; p.moveTo(x0, -z0); p.lineTo(x1, -z0); p.lineTo(x1, -z1); p.lineTo(x0, -z1); p.lineTo(x0, -z0); return p; };
var sh = rect(new T.Shape(), outer, bv);
holes.forEach(function (h) { sh.holes.push(rect(new T.Path(), h, -bv)); });
var m = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: th / 100 - 2 * bv, bevelEnabled: true, bevelSize: bv, bevelThickness: bv, bevelSegments: 2, curveSegments: 1 }), M(mat));
m.rotation.x = -Math.PI / 2; m.position.y = y0 / 100 + bv; return put(m);
};
var sinkM = clay(0xcfd6dd, { rough: 0.2, spec: 1 }), sinkIn = clay(0xb4bcc4, { rough: 0.25, spec: 1 });
slabXZ([395, 627, 555, 596], [[521, 549, 565, 589]], 86, 6, clay(0xf3ead8, { rough: 0.3, coat: 0.6 }), 0.004);
slabXZ([518, 552, 562, 592], [[521, 549, 565, 589]], 92, 0.5, sinkM, 0.001);
box(521, 565, 549, 565.8, 72, 92.5, sinkIn, 0.003); box(521, 588.2, 549, 589, 72, 92.5, sinkIn, 0.003);
box(521, 565.8, 521.8, 588.2, 72, 92.5, sinkIn, 0.003); box(548.2, 565.8, 549, 588.2, 72, 92.5, sinkIn, 0.003);
box(521.8, 565.8, 548.2, 588.2, 72, 73, sinkIn, 0.003);
cyl(535, 579, 2, 2, 73, 73.3, clay(0x55555c, { rough: 0.4, spec: 1 }), 24);
box(404, 565, 434, 592, 92, 93, clay(0x1d1d22, { rough: 0.15, coat: 1 }), 0.01);
var ovenM = clay(0x2a2a30, { rough: 0.3, coat: 0.8 });
box(400, 554, 403.5, 588, 12, 84, ovenM, 0.004); box(431, 554, 434.5, 588, 12, 84, ovenM, 0.004);
box(403.5, 554, 431, 588, 12, 22, ovenM, 0.004); box(403.5, 554, 431, 588, 62, 84, ovenM, 0.004);
box(403.5, 586, 431, 588, 22, 62, clay(0x15151a, { rough: 0.6 }), 0.004);
box(403.5, 556, 431, 586, 39.4, 40, clay(0x9a9ea6, { rough: 0.3, spec: 1 }), 0.002);
box(403.5, 553, 431, 554.5, 22, 62, new T.MeshPhysicalMaterial({ color: 0x8a5ad8, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.28 }), 0.006);
cb(417.25, 552, 28, 2, 64, 66.5, clay(0xcfd6dd, { rough: 0.15, spec: 1 }), 0.008);
var ovenDraw = function (g, w, h, t) { g.fillStyle = '#07120c'; g.fillRect(0, 0, w, h); g.fillStyle = '#5dff9a'; g.font = 'bold 68px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h / 2 + 4); };
var ovenTex = tex(256, 96, function (g, w, h) { ovenDraw(g, w, h, '17:00'); });
var ovenClock = new T.Mesh(new T.PlaneGeometry(0.11, 0.04), new T.MeshBasicMaterial({ map: ovenTex, toneMapped: false }));
ovenClock.rotation.y = Math.PI; ovenClock.position.set(X(417.25), 0.76, Z(553.8)); scene.add(ovenClock);
var dc = new T.Group(); dc.position.set(X(397.6) + 0.018, 1.42, Z(230)); dc.rotation.y = Math.PI / 2; scene.add(dc);
var dcB = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 0.034, 64), clay(0x17171b, { rough: 0.3, coat: 0.8 })); dcB.rotation.x = Math.PI / 2; dcB.castShadow = true; dc.add(dcB);
var dcR = new T.Mesh(new T.TorusGeometry(0.16, 0.007, 12, 96), clay(0xf6f4f0, { rough: 0.3, coat: 0.8 })); dcR.position.z = 0.012; dc.add(dcR);
var dcDraw = function (g, w, h, txt) {
  g.clearRect(0, 0, w, h); g.lineCap = 'round'; g.lineWidth = 9; g.strokeStyle = '#ffffff'; g.shadowColor = 'rgba(255,255,255,0.9)'; g.shadowBlur = 14;
  var S = [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 1, 2], [0, 2, 1, 2], [0, 1, 0, 2], [0, 0, 0, 1], [0, 1, 1, 1]];
  var D = { '0': [0, 1, 2, 3, 4, 5], '1': [1, 2], '2': [0, 1, 6, 4, 3], '3': [0, 1, 6, 2, 3], '4': [5, 6, 1, 2], '5': [0, 5, 6, 2, 3], '6': [0, 5, 6, 4, 2, 3], '7': [0, 1, 2], '8': [0, 1, 2, 3, 4, 5, 6], '9': [0, 1, 2, 3, 5, 6] };
  var dw = 62, dh = 62, y0 = 66;
  var digit = function (ch, x) { D[ch].forEach(function (k) { var q = S[k], sk = 0.08; g.beginPath(); g.moveTo(x + q[0] * dw - q[1] * dh * sk + (q[0] === q[2] ? 0 : 8), y0 + q[1] * dh + (q[1] === q[3] ? 0 : 8)); g.lineTo(x + q[2] * dw - q[3] * dh * sk - (q[0] === q[2] ? 0 : 8), y0 + q[3] * dh - (q[1] === q[3] ? 0 : 8)); g.stroke(); }); };
  digit(txt[0], 70); digit(txt[1], 160); digit(txt[2], 300); digit(txt[3], 390);
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(264, 101, 7, 0, 7); g.fill(); g.beginPath(); g.arc(259, 156, 7, 0, 7); g.fill();
};
var dcTex = tex(512, 256, function (g, w, h) { dcDraw(g, w, h, '1700'); });
ctx.wallClock = function (txt) { var t2 = txt.slice(0, 2) + ':' + txt.slice(2); [[dcTex, dcDraw, txt], [ovenTex, ovenDraw, t2], [acTex, acDraw, t2]].forEach(function (q) { var cv = q[0].image; q[1](cv.getContext('2d'), cv.width, cv.height, q[2]); q[0].needsUpdate = true; }); };
var dcS = new T.Mesh(new T.PlaneGeometry(0.24, 0.12), new T.MeshBasicMaterial({ map: dcTex, transparent: true, toneMapped: false, depthWrite: false })); dcS.position.z = 0.0175; dc.add(dcS);
[406.5, 428].forEach(function (kx) { var kn = cyl(kx, 553, 1.4, 1.4, 74, 78, clay(0xcfd6dd, { rough: 0.2, spec: 1 }), 24); kn.rotation.x = Math.PI / 2; kn.position.set(X(kx), 0.76, Z(552.5)); });
[[412, 572], [426, 572], [412, 585], [426, 585]].forEach(function (b4) { var r4 = new T.Mesh(new T.TorusGeometry(0.035, 0.004, 6, 24), M(0x55555c)); r4.rotation.x = Math.PI / 2; r4.position.set(X(b4[0]), 0.935, Z(b4[1])); scene.add(r4); });
cyl(412, 572, 9, 8.5, 93, 106, clay(0xe8553e, { rough: 0.3, coat: 0.8 })); cyl(412, 572, 9.5, 9.5, 106, 108, clay(0xe8553e, { rough: 0.3 })); ball(412, 572, 109, 2, 0x2b2b30);
cyl(535, 591, 1.6, 1.6, 92, 122, clay(0xcfd6dd, { rough: 0.15, spec: 1 }), 12);
cb(535, 586, 3, 12, 118, 122, clay(0xcfd6dd, { rough: 0.15, spec: 1 }), 0.01);
var frW = clay(0xffffff, { rough: 0.3, coat: 0.7, emissive: 0xffffff, ei: 0.45 }), frIn = clay(0xeef2f5, { rough: 0.45 }), frGl = clay(0xdcecf0, { rough: 0.05, coat: 1, spec: 1 }), frSt = clay(0xb9bcc2, { rough: 0.2, spec: 1 });
var frS = new T.Group(); frS.position.set(X(690), 0.06, Z(598)); frS.scale.set(0.6, 0.88, 0.9); scene.add(frS); var frG = new T.Group(); frG.position.set(-X(690), -0.06, -Z(598)); frS.add(frG); var frPrev = group; group = frG;
box(626, 548, 630, 598, 6, 186, frW, 0.03); box(686, 548, 690, 598, 6, 186, frW, 0.03); box(630, 593, 686, 598, 6, 186, frW, 0.02); box(630, 548, 686, 598, 6, 15, frW, 0.02);
var frTop = new T.Mesh(new T.RoundedBoxGeometry(64 * K, 0.12, 50 * K, 6, 0.05), frW); frTop.position.set(X(658), 1.82, Z(573)); put(frTop);
box(630, 591, 686, 593, 15, 180, frIn, 0.004); box(630, 549, 686, 593, 131, 137, frW, 0.006);
box(630.5, 552, 631.5, 592, 15, 176, frIn, 0.003); box(684.5, 552, 685.5, 592, 15, 176, frIn, 0.003);
[52, 92].forEach(function (sh) { box(632, 558, 684, 591, sh - 1, sh, frGl, 0.004); });
box(633, 558, 683, 590, 15, 31, clay(0xd6eaf0, { rough: 0.1, coat: 1 }), 0.01);
box(648, 582, 668, 590, 127, 130, clay(0xfff6dc, { rough: 0.3, emissive: 0xfff2c0, ei: 1.3 }), 0.004);
cb(641, 576, 7, 7, 52, 74, clay(0xfaf6ee, { rough: 0.5 }), 0.008); cb(641, 576, 7.2, 7.2, 70, 74, clay(0x2f6fb0, { rough: 0.5 }), 0.006); cyl(641, 574, 1, 1, 74, 76, clay(0xf2b63c, { rough: 0.4 }), 12);
cb(664, 578, 16, 10, 52, 57, clay(0xb8b2a6, { rough: 0.9 }), 0.006);
[[-5, -2.5], [0, -2.5], [5, -2.5], [-5, 2.5], [0, 2.5], [5, 2.5]].forEach(function (eg) { var em = ball(664 + eg[0] * 0.7, 578 + eg[1], 58.5, 2, clay(0xf6e6cf, { rough: 0.5 })); em.scale.set(1, 1.25, 1); });
cb(677, 572, 8, 6, 52, 56, clay(0xf6d76a, { rough: 0.4 }), 0.01);
[[640, 0xd9473a], [649, 0x7a3a8c], [658, 0xf2b63c]].forEach(function (jr) { cyl(jr[0], 580, 2.6, 2.6, 92, 102, clay(0xf2e6d4, { rough: 0.1, coat: 1 }), 24); cyl(jr[0], 580, 2.4, 2.4, 93, 99, clay(jr[1], { rough: 0.3 }), 24); cyl(jr[0], 580, 2.8, 2.8, 102, 104, clay(jr[1], { rough: 0.3, coat: 0.6 }), 24); });
[0, 1, 2, 3].forEach(function (yi) { cyl(668 + (yi % 2) * 6, 568 + Math.floor(yi / 2) * 7, 2.2, 1.9, 92, 99, clay(0xfaf6ee, { rough: 0.4 }), 16); cyl(668 + (yi % 2) * 6, 568 + Math.floor(yi / 2) * 7, 2.3, 2.3, 99, 99.6, clay([0xff7aa8, 0x7cc3e6, 0xf2b63c, 0x5cb83a][yi], { rough: 0.3 }), 16); });
cb(650, 568, 14, 10, 92, 98, clay(0xe6eef2, { rough: 0.1, coat: 1 }), 0.012); cb(650, 568, 12, 8, 92.5, 96, clay(0xe8823a, { rough: 0.6 }), 0.008);
cyl(678, 583, 2.4, 2.8, 92, 110, clay(0xd9473a, { rough: 0.25, coat: 0.8 }), 16); cyl(678, 583, 1, 1.4, 110, 113, clay(0xfaf6ee, { rough: 0.3 }), 12);
[[642, 572], [650, 578], [646, 584]].forEach(function (ap, ai) { ball(ap[0], ap[1], 35, 3.4, clay([0xd9473a, 0x9ccf3a, 0xd9473a][ai], { rough: 0.35, coat: 0.5 })); });
for (var cr = 0; cr < 3; cr++) { var crm = cyl(664 + cr * 4, 575, 1.4, 0.3, 32, 46, clay(0xe8823a, { rough: 0.5 }), 12); crm.rotation.set(Math.PI / 2, 0, 0.3 - cr * 0.2); crm.position.y = 0.33; }
var lettuce = ball(676, 580, 38, 6, clay(0x7cbf4a, { rough: 0.7, lump: 0.08 })); lettuce.scale.set(1, 0.8, 1);
cb(645, 575, 16, 12, 137, 141, clay(0x9fd8f0, { rough: 0.2, coat: 0.8 }), 0.006);
cb(667, 572, 13, 16, 137, 152, clay(0x5cb83a, { rough: 0.7 }), 0.02);
cyl(649, 582, 6, 6, 141, 153, clay(0xff9ec2, { rough: 0.4, coat: 0.5 }), 24); cyl(649, 582, 6.2, 6.2, 153, 155, clay(0xfaf6ee, { rough: 0.4 }), 24);
cb(637, 586, 6.5, 6.5, 52, 74, clay(0xf2a13a, { rough: 0.5 }), 0.006); cb(637, 586, 6.7, 6.7, 70, 74, clay(0x5cb83a, { rough: 0.5 }), 0.006);
cb(650, 586, 8, 5, 52, 54, clay(0xf3a5a5, { rough: 0.4, coat: 0.6 }), 0.006);
var wbt = cyl(658, 562, 3.2, 3.2, 0, 1, clay(0x9fd8f0, { rough: 0.05, coat: 1 }), 16); wbt.scale.y = 24; wbt.rotation.z = Math.PI / 2; wbt.position.set(X(660), 0.52 + 0.032, Z(562));
cyl(666, 585, 5, 4, 92, 96, clay(0xfaf6ee, { rough: 0.2, coat: 1 }), 24);
for (var sb = 0; sb < 7; sb++) { var sbm = ball(666 + Math.sin(sb * 2.4) * 2.5, 585 + Math.cos(sb * 2.4) * 2.5, 96.5 + (sb % 2), 1.4, clay(0xe0303a, { rough: 0.4, coat: 0.6 })); sbm.scale.set(1, 1.2, 1); }
cyl(645, 562, 7, 7, 92, 94, clay(0xfaf6ee, { rough: 0.2, coat: 1 }), 32); cyl(645, 562, 5.5, 5.5, 94, 99, clay(0xe8b86a, { rough: 0.6, lump: 0.04 }), 32); cyl(645, 562, 5.6, 5.6, 99, 100, clay(0xffffff, { rough: 0.5 }), 32);
[[674, 0xc84a3a], [680, 0x7a3a8c]].forEach(function (sd) { cyl(sd[0], 562, 2.4, 2.4, 92, 106, clay(sd[1], { rough: 0.1, coat: 1 }), 16); cyl(sd[0], 562, 1, 1, 106, 110, clay(0x2b2b30, { rough: 0.4 }), 10); });
cb(660, 575, 18, 12, 106, 112, clay(0xe6eef2, { rough: 0.1, coat: 1 }), 0.012); cb(660, 575, 16, 10, 106.5, 110, clay(0x5cb83a, { rough: 0.7 }), 0.008);
cb(674, 586, 10, 6, 137, 145, clay(0xfaf6ee, { rough: 0.4 }), 0.01); cb(658, 586, 6, 6, 137, 141, clay(0xd6eaf0, { rough: 0.1, coat: 1 }), 0.004);
var frDoor = function (z0, z1, hy0, hy1, bins, mags) {
cabDoor(626, 545.5, 1, 'N', function () {
var dm = new T.Mesh(new T.RoundedBoxGeometry(63.6 * K, (z1 - z0) / 100, 5.4 * K, 6, 0.035), frW); dm.position.set(X(658), (z0 + z1) / 200, Z(545.3)); put(dm);
box(631, 548, 685, 549, z0 + 3, z1 - 3, frIn, 0.004);
(bins || []).forEach(function (bh) {
box(633, 548.5, 683, 556, bh, bh + 1.2, frIn, 0.004); box(633, 555, 683, 556.5, bh, bh + 7, frGl, 0.004);
[[638, 0x9fd8f0, 22], [646, 0xf2b63c, 18], [654, 0x5cb83a, 20], [662, 0xfaf6ee, 16], [672, 0x9fd8f0, 22]].forEach(function (bt, bi) { if ((bi + bh) % 3 === 0) return; cyl(bt[0], 552, 2.6, 2.6, bh + 1.2, bh + 1.2 + bt[2], clay(bt[1], { rough: 0.15, coat: 0.8 }), 16); cyl(bt[0], 552, 1, 1.2, bh + 1.2 + bt[2], bh + 4 + bt[2], clay(0x2b2b30, { rough: 0.4 }), 10); });
});
(mags || []).forEach(function (mg) { cb(mg[0], 542.2, 6, 1, mg[2], mg[2] + 6, mg[1], 0.004); });
cb(684, 542.5, 2.2, 3, hy0 + 1, hy0 + 3, frSt, 0.004); cb(684, 542.5, 2.2, 3, hy1 - 3, hy1 - 1, frSt, 0.004);
return cb(684, 541, 2.6, 2.6, hy0, hy1, frSt, 0.01);
}, 658, (z0 + z1) / 200, 1.55);
};
frDoor(7, 133, 85, 120, [30, 70, 104]);
frDoor(135, 186, 140, 172);
ctx.fridge = { low: ctx.drawers[ctx.drawers.length - 2].group, high: ctx.drawers[ctx.drawers.length - 1].group };
[ctx.drawers[ctx.drawers.length - 2], ctx.drawers[ctx.drawers.length - 1]].forEach(function (fd) { fd.group.position.sub(new T.Vector3(X(690), 0.06, Z(598))).multiply(frS.scale).add(new T.Vector3(X(690), 0.06, Z(598))); fd.group.scale.copy(frS.scale); fd.mid.sub(new T.Vector3(X(690), 0.06, Z(598))).multiply(frS.scale).add(new T.Vector3(X(690), 0.06, Z(598))); });
group = frPrev;
var chzM = clay(0xf6c94a, { rough: 0.5, coat: 0.3 }), chzD = clay(0xd99a2a, { rough: 0.7 }), chzS = new T.Shape(), chzC = new T.CircleGeometry(0.075, 18);
chzS.moveTo(0, 0); chzS.lineTo(1, -0.5); chzS.lineTo(1, 0.5); chzS.closePath();
[[0.58, 0.1, 0.11], [0.78, -0.2, 0.12], [0.84, 0.27, 0.09]].forEach(function (c) { var hp = new T.Path(); hp.absarc(c[0], c[1], c[2], 0, Math.PI * 2, true); chzS.holes.push(hp); });
var chzG = new T.ExtrudeGeometry(chzS, { depth: 0.45, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 3, curveSegments: 16 }); chzG.rotateX(-Math.PI / 2); chzG.translate(-0.55, 0.04, 0);
var cheese = function (s) {
var g = new T.Group(), cm = new T.Mesh(chzG, chzM); cm.castShadow = cm.receiveShadow = true; g.add(cm);
[[0.4, 0.3, 1], [0.75, 0.16, 1], [0.35, 0.18, -1], [0.7, 0.32, -1]].forEach(function (d) { var dm = new T.Mesh(chzC, chzD); dm.position.set(d[0] - 0.55 - 0.447 * 0.048, d[1], d[2] * (0.5 * d[0] + 0.894 * 0.048)); dm.rotation.y = d[2] > 0 ? -0.4636 : -2.678; dm.scale.y = 0.8; g.add(dm); });
[[0.22, 0.2, 0.07], [0.3, -0.22, 0.055]].forEach(function (d) { var dm = new T.Mesh(chzC, chzD); dm.position.set(0.49 + 0.008, d[0], d[1]); dm.rotation.y = Math.PI / 2; dm.scale.setScalar(d[2] / 0.075); g.add(dm); });
g.scale.setScalar(s);
var outer = new T.Group(); outer.add(g);
outer.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.userData.noCollide = true; o.userData.noDrawer = true; } });
return outer;
};
var chzK = cheese(0.11); chzK.position.set(X(690) + (X(674) - X(690)) * 0.6, 0.06 + 0.46 * 0.88 + 0.002, Z(598) + (Z(566) - Z(598)) * 0.9); chzK.rotation.y = -Math.PI / 2 + 0.35; scene.add(chzK);
var chzBB = new T.Box3().setFromObject(chzK.children[0]), chzC0 = chzBB.getCenter(new T.Vector3()); chzK.children[0].position.x -= chzC0.x; chzK.children[0].position.z -= chzC0.z;
Object.assign(chzK.userData, { size: 0.13, hy: -chzC0.y, hold: 1.05, pickR: 0.08 }); ctx.keys.push({ id: 'cheese', g: chzK });
var upM = clay(0xf3ead8, { rough: 0.45 }), upLed = clay(0xfff2d6, { rough: 0.4, emissive: 0xffe2b0, ei: 0.9 });
[[397, 486, 2], [584, 625, 1]].forEach(function (u) {
box(u[0], 582, u[1], 594, 150, 215, upM, 0.01);
box(u[0] + 2, 584, u[1] - 2, 586, 149.4, 150, upLed, 0.002);
var uw = (u[1] - u[0]) / u[2];
for (var ud = 0; ud < u[2]; ud++) { var ua = u[0] + ud * uw + 0.3, ub = u[0] + (ud + 1) * uw - 0.3, hr = u[2] === 1 || ud === 0; box(ua, 580.8, ub, 582, 150.3, 214.7, kitM, 0.006); cb(hr ? ub - 2.5 : ua + 2.5, 580.35, 1.5, 1.5, 152.5, 166, kitH, 0.005); }
});
var pine = oak;
var stPv = new T.Group(); stPv.position.set(X(716), 0, Z(576)); scene.add(stPv);
var stG = new T.Group(); stG.position.set(-X(535), 0, -Z(543.5)); stPv.add(stG);
var stPrev = group; group = stG;
ctx.stool = stPv;
box(523.5, 543, 546.5, 556, 46, 49.5, pine, 0.008);
box(523.5, 531, 546.5, 544, 22, 25.5, pine, 0.008);
[[522.3, 523.5], [546.5, 547.7]].forEach(function (lx) {
box(lx[0], 531, lx[1], 556, 6, 25.5, pine, 0.004);
box(lx[0], 543, lx[1], 556, 25.5, 49.5, pine, 0.004);
});
box(523.5, 555, 546.5, 556.4, 6, 46, pine, 0.004);
box(523.5, 543.6, 546.5, 544.6, 6, 22, pine, 0.004);
group = stPrev;
var towelTex = tex(128, 256, function (g, w, h) { g.fillStyle = '#f6f3ec'; g.fillRect(0, 0, w, h); g.fillStyle = '#4a5a8c'; [14, 22, w - 26, w - 18].forEach(function (x) { g.fillRect(x, 0, 3, h); }); for (var i = 0; i < 900; i++) { g.fillStyle = 'rgba(0,0,0,0.04)'; g.fillRect(rndT() * w, rndT() * h, 2, 1); } });
var towel = new T.Mesh(puffGeo(0.2, 0.36, 0.012, 0.004, 0.0, 0.6), clay(0xffffff, { rough: 0.95, map: towelTex, bump: fabricBump, bs: 2, sss: 0.8 }));
towel.position.set(X(426), 0.47, Z(551.2)); towel.rotation.set(0.06, 0, 0.03); put(towel);
var fold2 = new T.Mesh(new T.CapsuleGeometry(0.012, 0.18, 6, 16), clay(0xf6f3ec, { rough: 0.95, bump: fabricBump, bs: 2 })); fold2.rotation.z = Math.PI / 2; fold2.position.set(X(426), 0.655, Z(551.5)); put(fold2);

box(445, 592, 495, 594, 115, 117, clay(0xb9bcc2, { rough: 0.2 }), 0.003);
[452, 462, 472, 482].forEach(function (ux, i) { cb(ux, 591, 2, 1, 100, 115, [0xe8553e, 0x4f9a8c, 0xf2b63c, 0x2b2b30][i], 0.004); });


var drapeGeo = function (W, L, D, top, headGap, wr) {
var segW = 60, segL = 70;
var g = new T.PlaneGeometry(W + 2 * D, L - headGap + D, segW, segL);
g.rotateX(-Math.PI / 2);
g.translate(0, 0, (headGap + D) / 2);
var pa = g.attributes.position;
for (var i = 0; i < pa.count; i++) {
var x = pa.getX(i), z = pa.getZ(i);
var ox = Math.max(0, Math.abs(x) - W / 2), oz = Math.max(0, z - L / 2);
var o = Math.max(ox, oz);
var dome = 0.03 * Math.max(0, 1 - Math.pow(x / (W / 2), 2));
var wrinkle = wr * (Math.sin(x * 13 + z * 4) * 0.6 + Math.sin(z * 17 - x * 6) * 0.4) * (0.4 + 0.6 * Math.min(1, o * 8 + 0.3));
var y = top + dome + wrinkle;
if (o > 0) {
var bend = Math.min(o, 0.06);
y = top + dome * (1 - o * 10) - bend * 0.6 - Math.max(0, o - 0.06) + wrinkle;
if (ox >= oz) x = Math.sign(x) * (W / 2 + bend * 0.5 + 0.01); else z = L / 2 + bend * 0.5 + 0.01;
if (ox > 0 && oz > 0) { x = Math.sign(x) * (W / 2 + 0.03); z = L / 2 + 0.03; }
}
pa.setXYZ(i, x, y, z);
}
g.computeVertexNormals();
return g;
};
var bedPillow = function (w, d) {
var g = new T.RoundedBoxGeometry(w, 0.05, d, 10, 0.022);
var pa = g.attributes.position;
for (var i = 0; i < pa.count; i++) {
var x = pa.getX(i) / (w / 2), z = pa.getZ(i) / (d / 2);
var puff = Math.max(0, 1 - x * x) * Math.max(0, 1 - z * z);
pa.setY(i, pa.getY(i) * (1 + 3.2 * puff) + 0.005 * Math.sin(x * 4.1 + z * 2.3) * puff);
var pinch = 1 - 0.07 * (1 - puff) + 0.03 * Math.pow(Math.abs(x * z), 3);
pa.setX(i, pa.getX(i) * pinch); pa.setZ(i, pa.getZ(i) * pinch);
}
g.computeVertexNormals();
return g;
};
var pillowPipe = function (w, d) {
var hw = w / 2 * 0.93, hd = d / 2 * 0.93, cr = 0.03, s = new T.Shape();
s.moveTo(-hw + cr, -hd); s.lineTo(hw - cr, -hd); s.quadraticCurveTo(hw, -hd, hw, -hd + cr); s.lineTo(hw, hd - cr); s.quadraticCurveTo(hw, hd, hw - cr, hd); s.lineTo(-hw + cr, hd); s.quadraticCurveTo(-hw, hd, -hw, hd - cr); s.lineTo(-hw, -hd + cr); s.quadraticCurveTo(-hw, -hd, -hw + cr, -hd);
var pts = s.getSpacedPoints(72).slice(0, 72).map(function (p) { return new T.Vector3(p.x, 0, p.y); });
return new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 96, 0.0055, 6, true);
};
var headShape = function (W, Hh, style) {
var s2 = new T.Shape(), hw = W / 2;
s2.moveTo(-hw, 0); s2.lineTo(-hw, Hh * 0.62);
if (style === 'cloud') {
var n = 4, step = W / n;
for (var i = 0; i < n; i++) { var cx = -hw + step * (i + 0.5); s2.absarc(cx, Hh * 0.62 + (i % 2 ? 0.05 : 0.11), step / 2, Math.PI, 0, true); }
} else {
s2.bezierCurveTo(-hw, Hh * 1.02, -hw * 0.45, Hh, 0, Hh);
s2.bezierCurveTo(hw * 0.45, Hh, hw, Hh * 1.02, hw, Hh * 0.62);
}
s2.lineTo(hw, 0); s2.lineTo(-hw, 0);
return new T.ExtrudeGeometry(s2, { depth: 0.07, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 6, curveSegments: 32 });
};
var bed = function (o) {
var g = new T.Group();
var add = function (m) { m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
var W = o.W, L = o.L;
var frameM = clay(o.frame, { rough: 0.55, spec: 0.35 });
var slatG = new T.RoundedBoxGeometry(W, 0.018, 0.075, 1, 0.005), slatN = Math.floor(L / 0.13);
for (var sl = 0; sl < slatN; sl++) add(new T.Mesh(slatG, frameM)).position.set(0, 0.311, -L / 2 + (sl + 0.5) * L / slatN);
add(new T.Mesh(new T.RoundedBoxGeometry(0.05, 0.03, L, 1, 0.006), frameM)).position.set(0, 0.29, 0);
[-1, 1].forEach(function (sd) { add(new T.Mesh(new T.RoundedBoxGeometry(0.03, 0.05, L + 0.04, 2, 0.01), frameM)).position.set(sd * (W / 2 + 0.02), 0.305, 0); });
add(new T.Mesh(new T.RoundedBoxGeometry(W + 0.07, 0.05, 0.03, 2, 0.01), frameM)).position.set(0, 0.305, L / 2 + 0.02);
var bedLeg = new T.CylinderGeometry(0.026, 0.019, 0.22, 16);
[[-1, -1], [1, -1], [-1, 1], [1, 1], [-1, 0], [1, 0]].forEach(function (c) { add(new T.Mesh(bedLeg, oak)).position.set(c[0] * (W / 2 + 0.012), 0.17, c[1] * (L / 2 - 0.01)); });
var mt = add(new T.Mesh(puffGeo(W, 0.18, L, 0.07, 0.12, 0.05), clay(0xfffaf0, { rough: 0.75, sss: 0.6, bump: fabricBump, bs: 0.8 })));
mt.position.y = 0.32 + 0.09;
var top = 0.32 + 0.18 + 0.025;
var duv = add(new T.Mesh(drapeGeo(W + 0.02, L, o.drop, top, o.headGap, 0.008), clay(0xffffff, { rough: 0.85, sss: 0.7, map: o.duvetTex, bump: fabricBump, bs: 1.2, lump: 0.02 })));
duv.material.side = T.DoubleSide;
var fold = add(new T.Mesh(new T.CapsuleGeometry(0.035, W - 0.02, 8, 24), clay(o.fold, { rough: 0.8, sss: 0.7, bump: fabricBump, bs: 1.2 })));
fold.rotation.z = Math.PI / 2; fold.position.set(0, top + 0.02, -L / 2 + o.headGap + 0.02);
o.pillows.forEach(function (pp) {
var pl = add(new T.Mesh(bedPillow(pp[1], 0.36), clay(pp[2], { rough: 0.8, sss: 0.7, bump: fabricBump, bs: 1.0 })));
pl.position.set(pp[0], top + 0.045, -L / 2 + 0.26); pl.rotation.set(-0.14, pp[3] || 0, 0);
pl.add(new T.Mesh(pillowPipe(pp[1], 0.36), clay(o.hbDark, { rough: 0.7, sss: 0.5 })));
});
if (o.cushion) {
var cu = add(new T.Mesh(bedPillow(0.32, 0.26), clay(o.cushion, { rough: 0.75, bump: fabricBump, bs: 1.4 }))); cu.position.set(o.cushionX || 0.05, top + 0.16, -L / 2 + 0.3); cu.rotation.set(-1.05, 0.15, 0.06);
cu.add(new T.Mesh(pillowPipe(0.32, 0.26), clay(0xfaf3e6, { rough: 0.7 })));
[-1, 1].forEach(function (sd) { var tuft = new T.Mesh(fillS, clay(0xfaf3e6, { rough: 0.5 })); tuft.scale.set(0.012, 0.006, 0.012); tuft.position.y = sd * 0.104; cu.add(tuft); });
}
var hb = add(new T.Mesh(headShape(W + 0.1, o.hbH, o.style), linen(o.hb)));
hb.position.set(0, 0.06, -L / 2 - 0.075);
if (o.style === 'arch') {
for (var r = 0; r < 3; r++) for (var c = 0; c < 5 + (r % 2); c++) {
var bx = -W / 2 + 0.15 + c * (W - 0.3) / (4 + (r % 2)), by = 0.06 + 0.55 + r * 0.17;
var bt = new T.Mesh(new T.SphereGeometry(0.014, 16, 10), clay(o.hbDark, { rough: 0.5 })); bt.position.set(bx, by, -L / 2 + 0.003); g.add(bt);
}
}
var thr = add(new T.Mesh(drapeGeo(W + 0.04, 0.5, o.drop * 0.9, top + 0.025, 0, 0.012), clay(0xffffff, { rough: 0.9, map: o.throwTex, bump: fabricBump, bs: 1.6, sss: 0.6 })));
thr.material.side = T.DoubleSide; thr.position.z = L / 2 - 0.5;
g.position.set(X(o.cx), 0, Z(o.cy));
g.rotation.y = o.head === 'E' ? -Math.PI / 2 : 0;
scene.add(g);
};
var stripes = function (a, b, n) { return tex(256, 256, function (g, w, h) { for (var i = 0; i < n; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(0, i * h / n, w, h / n + 1); } }); };
var kidsDuvet = tex(512, 512, function (g, w, h) {
g.fillStyle = '#4f8fd6'; g.fillRect(0, 0, w, h);
for (var i = 0; i < 70; i++) { var x = rndT() * w, y = rndT() * h, r = 8 + rndT() * 10; g.fillStyle = ['#ffffff', '#ffd23f', '#ff9a3c'][i % 3]; g.beginPath(); for (var k = 0; k < 10; k++) { var a = k / 10 * Math.PI * 2 - Math.PI / 2, rr = k % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.fill(); }
});
bed({ cx: 1224, cy: 162, W: 1.2, L: 1.75, head: 'N', frame: 0xffffff, hb: 0xa9c1cf, hbDark: 0x8aa6b6, hbH: 0.95, style: 'cloud', duvetTex: kidsDuvet, fold: 0xffffff, drop: 0.24, headGap: 0.42,
pillows: [[-0.06, 0.62, 0xffffff, 0.04]], throwTex: stripes('#2f6fb0', '#ffffff', 10) });
bed({ cx: 1218, cy: 405, W: 1.85, L: 1.32, head: 'E', frame: 0xd8d2c8, hb: 0xd8d2c8, hbDark: 0xa89f92, hbH: 1.15, style: 'arch', duvetTex: null, fold: 0xfaf3e6, drop: 0.26, headGap: 0.44,
pillows: [[-0.42, 0.66, 0xffffff, 0.04], [0.42, 0.66, 0xffffff, -0.04]], throwTex: stripes('#f3e2c4', '#e8d0a8', 14) });
var nsFront = matte(0xd8d2c8), nsKnob = clay(0x2b2b2b, { rough: 0.35, spec: 0.8 }), torchG = null;
[[312, 338], [472, 498]].forEach(function (ns, ni) {
shell(1242, ns[0], 1268, ns[1], 6, 50, 'W');
box(1242, ns[0] + 1.2, 1243, ns[1] - 1.2, 7.2, 29, nsFront, 0.006);
drawer('W', ns[0] + 1.2, ns[1] - 1.2, 30, 48, 1242, 23, nsFront, function () { return cb(1240.8, (ns[0] + ns[1]) / 2, 1.4, 12, 38.5, 40, nsKnob, 0.004); });
if (ni === 0) {
var dg = ctx.drawers[ctx.drawers.length - 1].group;
torchG = new T.Group();
var tBody = clay(0x2f6fb0, { rough: 0.35, coat: 0.6 }), tDark = clay(0x2b2b2b, { rough: 0.4 });
var band = clay(0x2b2b2b, { rough: 0.8 }), bandC = clay(0xe2553f, { rough: 0.7 });
var hbd = new T.Mesh(new T.TorusGeometry(0.055, 0.008, 8, 40), band); hbd.rotation.x = Math.PI / 2; torchG.add(hbd);
var hst = new T.Mesh(new T.TorusGeometry(0.055, 0.0035, 6, 40), bandC); hst.rotation.x = Math.PI / 2; hst.position.y = 0.002; torchG.add(hst);
var th = new T.Mesh(new T.BoxGeometry(0.05, 0.034, 0.028), tBody); th.position.set(0, 0, 0.068); torchG.add(th);
var tr = new T.Mesh(new T.TorusGeometry(0.013, 0.003, 8, 24), tDark); tr.position.set(0, 0, 0.083); torchG.add(tr);
var tl = new T.Mesh(new T.CircleGeometry(0.012, 24), clay(0xfff6dc, { rough: 0.1, emissive: 0xfff2c0, ei: 0.3 })); tl.position.set(0, 0, 0.0825); torchG.add(tl);
var tbtn = new T.Mesh(new T.BoxGeometry(0.01, 0.006, 0.01), tDark); tbtn.position.set(0.012, 0.019, 0.068); torchG.add(tbtn);
torchG.userData.lens = tl;
torchG.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.userData.noCollide = true; o.userData.noDrawer = true; } });
torchG.userData.size = 0.18; torchG.userData.hy = 0;
torchG.rotation.set(0, 0.3, 0);
torchG.position.set(X(1255), 0.318 + 0.017, Z((ns[0] + ns[1]) / 2));
scene.add(torchG); dg.attach(torchG); ctx.keys.push({ id: 'torch', g: torchG });
var vacG = new T.Group(), vacM = clay(0xd9473a, { rough: 0.3, coat: 0.8 }), vacD = clay(0x2b2b2e, { rough: 0.5 }), vacS = clay(0xcfd2d6, { rough: 0.2, spec: 1 }), vacR = clay(0x18181a, { rough: 0.85 }), vacY = clay(0xf2b63c, { rough: 0.35, coat: 0.6 });
var vacGl = new T.MeshPhysicalMaterial({ color: 0xbfe6f2, roughness: 0.05, transparent: true, opacity: 0.38, clearcoat: 1, depthWrite: false });
var vacLed = clay(0x9ff6ff, { rough: 0.2, emissive: 0x5fe8ff, ei: 1.6 });
var vHead = new T.Mesh(new T.RoundedBoxGeometry(0.3, 0.055, 0.13, 3, 0.022), vacD); vHead.position.set(0, 0.032, -0.02); vacG.add(vHead);
var vTop = new T.Mesh(new T.RoundedBoxGeometry(0.26, 0.018, 0.09, 2, 0.008), vacM); vTop.position.set(0, 0.062, -0.025); vacG.add(vTop);
var vBump = new T.Mesh(new T.RoundedBoxGeometry(0.31, 0.03, 0.02, 2, 0.009), vacR); vBump.position.set(0, 0.024, -0.087); vacG.add(vBump);
var vWin = new T.Mesh(new T.BoxGeometry(0.2, 0.004, 0.035), vacGl); vWin.position.set(0, 0.0605, -0.055); vacG.add(vWin);
var vBrush = new T.Mesh(new T.CylinderGeometry(0.014, 0.014, 0.24, 12), vacY); vBrush.rotation.z = Math.PI / 2; vBrush.position.set(0, 0.03, -0.055); vacG.add(vBrush);
for (var vbi = 0; vbi < 8; vbi++) { var vbs = new T.Mesh(new T.TorusGeometry(0.0145, 0.002, 4, 12), vacR); vbs.rotation.y = Math.PI / 2; vbs.position.set(-0.105 + vbi * 0.03, 0.03, -0.055); vacG.add(vbs); }
var vLedS = new T.Mesh(new T.BoxGeometry(0.2, 0.006, 0.004), vacLed); vLedS.position.set(0, 0.04, -0.0975); vacG.add(vLedS);
[-0.13, 0.13].forEach(function (wx) {
var vw = new T.Mesh(new T.CylinderGeometry(0.032, 0.032, 0.026, 18), vacR); vw.rotation.z = Math.PI / 2; vw.position.set(wx, 0.032, 0.05); vacG.add(vw);
var vh = new T.Mesh(new T.CylinderGeometry(0.016, 0.016, 0.028, 12), vacS); vh.rotation.z = Math.PI / 2; vh.position.set(wx, 0.032, 0.05); vacG.add(vh);
});
var vNeck = new T.Mesh(new T.SphereGeometry(0.03, 16, 12), vacD); vNeck.position.set(0, 0.06, 0.04); vacG.add(vNeck);
var vStick = new T.Group(); vStick.position.set(0, 0.05, 0.04); vacG.add(vStick);
var vBody = new T.Mesh(new T.CapsuleGeometry(0.075, 0.2, 6, 20), vacM); vBody.scale.set(1, 1, 0.75); vBody.position.set(0, 0.2, 0.01); vStick.add(vBody);
for (var vv = 0; vv < 5; vv++) { var vent = new T.Mesh(new T.BoxGeometry(0.06, 0.006, 0.004), vacD); vent.position.set(0, 0.13 + vv * 0.014, 0.068); vStick.add(vent); }
var vBin = new T.Mesh(new T.CylinderGeometry(0.052, 0.052, 0.19, 24), vacGl); vBin.position.set(0, 0.21, -0.06); vStick.add(vBin);
var vCone = new T.Mesh(new T.ConeGeometry(0.03, 0.12, 16, 1, true), vacS); vCone.rotation.x = Math.PI; vCone.position.set(0, 0.25, -0.06); vStick.add(vCone);
var vDust = new T.Mesh(new T.CylinderGeometry(0.048, 0.049, 0.05, 20), clay(0x8a7f72, { rough: 1, lump: 0.08 })); vDust.position.set(0, 0.14, -0.06); vStick.add(vDust);
[0.115, 0.305].forEach(function (ry) { var vr = new T.Mesh(new T.TorusGeometry(0.052, 0.007, 8, 28), vacD); vr.rotation.x = Math.PI / 2; vr.position.set(0, ry, -0.06); vStick.add(vr); });
var vRel = new T.Mesh(new T.BoxGeometry(0.02, 0.03, 0.012), vacY); vRel.position.set(0, 0.32, -0.11); vStick.add(vRel);
var vCap = new T.Mesh(new T.SphereGeometry(0.06, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), vacD); vCap.scale.set(1, 0.5, 0.85); vCap.position.set(0, 0.335, 0); vStick.add(vCap);
var vJoint = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.04, 14), vacM); vJoint.position.y = 0.37; vStick.add(vJoint);
var vPole = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.4, 12), vacS); vPole.position.y = 0.58; vStick.add(vPole);
[0.5, 0.66].forEach(function (hy) { var hk = new T.Mesh(new T.BoxGeometry(0.03, 0.012, 0.03), vacD); hk.position.set(0, hy, 0.02); vStick.add(hk); });
var vCord = new T.Mesh(new T.CapsuleGeometry(0.009, 0.15, 4, 8), vacY); vCord.position.set(0, 0.58, 0.036); vStick.add(vCord);
var vCordB = new T.Mesh(new T.CapsuleGeometry(0.009, 0.15, 4, 8), vacY); vCordB.position.set(0.012, 0.58, 0.03); vStick.add(vCordB);
var vGrip = new T.Mesh(new T.CylinderGeometry(0.019, 0.017, 0.11, 14), vacD); vGrip.position.y = 0.83; vStick.add(vGrip); vacG.userData.grip = vGrip;
var vLoop = new T.Mesh(new T.TorusGeometry(0.045, 0.009, 8, 20, Math.PI), vacR); vLoop.position.set(0, 0.885, 0); vLoop.rotation.y = Math.PI / 2; vStick.add(vLoop);
var vBtn = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.006, 12), vacM); vBtn.rotation.x = Math.PI / 2; vBtn.position.set(0, 0.86, -0.02); vStick.add(vBtn);
var vLed2 = new T.Mesh(new T.SphereGeometry(0.004, 8, 6), vacLed); vLed2.position.set(0, 0.84, -0.019); vStick.add(vLed2);
vacG.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.userData.noCollide = true; o.userData.vac = true; } });
vacG.userData.stick = vStick; vacG.position.set(X(292), 0.06, Z(244)); vacG.rotation.y = -Math.PI / 2; scene.add(vacG); ctx.vac = vacG;
}
});

var bookAt = function (px, py, y, ry, col) {
var co = Math.cos(ry), si = Math.sin(ry), at = function (lx) { return [px + lx * co / K, py - lx * si / K]; }, cm = clay(col, { rough: 0.6 }), p1 = at(0.003), p2 = at(-0.073);
fillPart(fillU, cm, px, py, y + 0.0015, 0.15, 0.003, 0.21, ry); fillPart(fillU, cm, px, py, y + 0.0235, 0.15, 0.003, 0.21, ry);
fillPart(fillU, clay(0xfbf8f0, { rough: 0.95 }), p1[0], p1[1], y + 0.0125, 0.142, 0.019, 0.2, ry); fillPart(fillU, cm, p2[0], p2[1], y + 0.0125, 0.006, 0.025, 0.21, ry);
};
var sockAt = function (px, py, ry, col) {
var sm = fillCloth(col), lx2 = px + 0.07 * Math.sin(ry) / K, lz2 = py + 0.07 * Math.cos(ry) / K, fr2 = ry + 1.2;
fillPart(fillU, sm, px, py, 0.069, 0.06, 0.016, 0.14, ry); fillPart(fillU, fillCloth(0xffffff), px - 0.065 * Math.sin(ry) / K, py - 0.065 * Math.cos(ry) / K, 0.07, 0.062, 0.017, 0.02, ry);
fillPart(fillU, sm, lx2 + 0.045 * Math.sin(fr2) / K, lz2 + 0.045 * Math.cos(fr2) / K, 0.069, 0.055, 0.016, 0.1, fr2);
};
var dustM = clay(0xb9b4ac, { rough: 1, spec: 0.1, lump: 0.3, fine: 0.1 });
var dustAt = function (px, py, s) { fillPart(fillS, dustM, px, py, 0.064, 0.024 * s, 0.011 * s, 0.019 * s, rndT() * 6); fillPart(fillS, dustM, px + 1.2 * s, py + 0.6 * s, 0.063, 0.012 * s, 0.007 * s, 0.01 * s, rndT() * 6); };
fillPart(fillU, clay(0x7cc3e6, { rough: 0.3, coat: 0.5 }), 1240, 180, 0.135, 0.42, 0.15, 0.32, 0.08); fillPart(fillU, clay(0x2f6fb0, { rough: 0.35, coat: 0.5 }), 1240, 180, 0.215, 0.44, 0.016, 0.34, 0.08);
sockAt(1205, 140, 0.7, 0xd9473a); miniCar(1215, 197, 0.06, 2.2, 0xf2b63c, 1.1); bookAt(1226, 127, 0.06, -0.3, 0x8c3a8c);
[[1198, 120, 1], [1252, 132, 0.8], [1200, 175, 1.2], [1232, 206, 0.7], [1220, 160, 0.9]].forEach(function (db) { dustAt(db[0], db[1], db[2]); });
fillPart(fillU, clay(0x4f9a8c, { rough: 0.4, coat: 0.4 }), 1225, 380, 0.14, 0.55, 0.16, 0.38, 0.05); fillPart(fillU, M(0x2b2b30), 1225, 368.6, 0.14, 0.12, 0.025, 0.03, 0.05);
fillPart(fillU, clay(0xe8e2d6, { rough: 0.5 }), 1205, 435, 0.13, 0.36, 0.14, 0.28, -0.1); fillPart(fillU, clay(0xd9c6a8, { rough: 0.5 }), 1205, 435, 0.205, 0.38, 0.014, 0.3, -0.1);
sockAt(1243, 442, 2.4, 0x2f6fb0); miniCar(1192, 368, 0.06, 0.9, 0xd9473a, 1); bookAt(1246, 412, 0.06, 0.5, 0x2f6fb0);
[[1188, 400, 1], [1250, 365, 0.8], [1235, 455, 1.1], [1215, 410, 0.9], [1190, 450, 0.7]].forEach(function (db) { dustAt(db[0], db[1], db[2]); });
box(1010, 100, 1060, 130, 6, 45, clay(0xe8553e, { rough: 0.5 }), 0.04);
var tabTex = tex(512, 360, function (g, w, h) {
var sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#5ec8ff'); sky.addColorStop(1, '#c8f0ff'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
g.fillStyle = '#ffffff'; [[90, 70, 1], [330, 50, 0.8], [440, 110, 0.6]].forEach(function (cl) { g.beginPath(); g.arc(cl[0], cl[1], 22 * cl[2], 0, 6.3); g.arc(cl[0] + 26 * cl[2], cl[1] - 10 * cl[2], 28 * cl[2], 0, 6.3); g.arc(cl[0] + 54 * cl[2], cl[1], 20 * cl[2], 0, 6.3); g.fill(); });
g.fillStyle = '#7fd36a'; g.beginPath(); g.ellipse(120, h - 60, 200, 90, 0, Math.PI, 0); g.fill(); g.fillStyle = '#5cb83a'; g.beginPath(); g.ellipse(400, h - 50, 220, 110, 0, Math.PI, 0); g.fill();
g.fillStyle = '#8b5a2b'; g.fillRect(0, h - 48, w, 48); g.fillStyle = '#5cb83a'; g.fillRect(0, h - 56, w, 12);
[[150, 210, 110], [330, 160, 100]].forEach(function (pf) { g.fillStyle = '#c9773a'; g.fillRect(pf[0], pf[1], pf[2], 22); g.strokeStyle = '#8b4a1f'; g.lineWidth = 3; for (var bx2 = pf[0]; bx2 < pf[0] + pf[2]; bx2 += 22) g.strokeRect(bx2, pf[1], 22, 22); });
g.fillStyle = '#ffd23f'; g.strokeStyle = '#e8a10f'; g.lineWidth = 3; [[175, 185], [205, 185], [235, 185], [355, 135], [385, 135], [415, 135], [470, 270]].forEach(function (cn) { g.beginPath(); g.ellipse(cn[0], cn[1], 9, 12, 0, 0, 6.3); g.fill(); g.stroke(); });
g.fillStyle = '#ff7a3c'; g.beginPath(); g.arc(90, h - 82, 26, 0, 6.3); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(98, h - 90, 8, 0, 6.3); g.arc(112, h - 90, 8, 0, 6.3); g.fill(); g.fillStyle = '#1d1e24'; g.beginPath(); g.arc(101, h - 89, 4, 0, 6.3); g.arc(115, h - 89, 4, 0, 6.3); g.fill();
g.fillStyle = '#d9473a'; g.beginPath(); g.arc(270, h - 70, 16, Math.PI, 0); g.fill(); g.fillStyle = '#ffffff'; g.fillRect(262, h - 72, 4, 4); g.fillRect(274, h - 72, 4, 4);
g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(12, 12, 150, 38); g.fillStyle = '#ffd23f'; g.font = 'bold 28px system-ui, sans-serif'; g.textBaseline = 'middle'; g.fillText('★ 1250', 24, 32);
g.fillStyle = '#ff4d6d'; [0, 1, 2].forEach(function (hh) { var hx = w - 40 - hh * 34, hy = 30; g.beginPath(); g.arc(hx - 7, hy - 4, 8, 0, 6.3); g.arc(hx + 7, hy - 4, 8, 0, 6.3); g.moveTo(hx - 15, hy); g.lineTo(hx, hy + 16); g.lineTo(hx + 15, hy); g.fill(); });
g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(42, h - 118, 18, 54); g.fillRect(24, h - 100, 54, 18); g.beginPath(); g.arc(w - 50, h - 100, 22, 0, 6.3); g.arc(w - 100, h - 76, 22, 0, 6.3); g.fill();
});
var tabG = new T.Group(); tabG.position.set(X(1222), 0.562, Z(178)); tabG.rotation.set(0.03, 0.35, -0.02); scene.add(tabG);
var tabBump = new T.Mesh(new T.RoundedBoxGeometry(0.262, 0.014, 0.19, 3, 0.0065), clay(0x2f6fb0, { rough: 0.65, spec: 0.3 })); tabBump.castShadow = tabBump.receiveShadow = true; tabG.add(tabBump);
var tabGlass = new T.Mesh(new T.RoundedBoxGeometry(0.238, 0.004, 0.168, 2, 0.0018), clay(0x15161b, { rough: 0.08, coat: 1, spec: 1 })); tabGlass.position.y = 0.0055; tabG.add(tabGlass);
var tabletS = new T.Mesh(new T.PlaneGeometry(0.218, 0.153), new T.MeshBasicMaterial({ map: tabTex, toneMapped: false, color: 0xe8e8e8 })); tabletS.rotation.x = -Math.PI / 2; tabletS.position.y = 0.0077; tabG.add(tabletS);
var tabCam = new T.Mesh(fillS, M(0x2b2b30)); tabCam.scale.set(0.0022, 0.0006, 0.0022); tabCam.position.set(0, 0.0077, -0.0775); tabG.add(tabCam);
var bearM = clay(0xb5793e, { rough: 0.9, bump: fabricBump, bs: 2, lump: 0.05 }), bearPad = clay(0xf0d2a8, { rough: 0.9, bump: fabricBump, bs: 1.5 }), bearDark = clay(0x1d1a18, { rough: 0.12, coat: 1, spec: 1 });
var bearIn = clay(0xf2bfa8, { rough: 0.9 }), bearThread = clay(0x5a3a22, { rough: 0.8 }), bearBow = clay(0xd9473a, { rough: 0.45, coat: 0.5 }), bearHi = M(0xffffff);
var bearS = new T.SphereGeometry(1, 20, 14), bowCone = new T.ConeGeometry(0.02, 0.032, 10), smileG = new T.TorusGeometry(0.007, 0.0013, 4, 10, Math.PI);
var bearG = new T.Group(); bearG.position.set(X(1250), 0.505, Z(121)); bearG.rotation.y = -0.3; scene.add(bearG);
var bpart = function (par, geo, mat, x, y, z, sx, sy, sz, rx, ry, rz) { var me = new T.Mesh(geo, mat); me.position.set(x, y, z); me.scale.set(sx, sy, sz); me.rotation.set(rx || 0, ry || 0, rz || 0); me.castShadow = me.receiveShadow = true; par.add(me); return me; };
[-1, 1].forEach(function (sd) {
var legG = new T.Group(); legG.position.set(sd * 0.045, 0, 0); legG.rotation.y = sd * 0.22; bearG.add(legG);
bpart(legG, bearS, bearM, 0, 0.032, 0.045, 0.033, 0.03, 0.055); bpart(legG, bearS, bearM, 0, 0.036, 0.1, 0.031, 0.036, 0.024);
bpart(legG, bearS, bearPad, 0, 0.034, 0.121, 0.021, 0.025, 0.006);
[-1, 0, 1].forEach(function (tb) { bpart(legG, bearS, bearPad, tb * 0.011, 0.062 - Math.abs(tb) * 0.004, 0.118, 0.0055, 0.0055, 0.004); });
});
var bearT = new T.Group(); bearT.rotation.x = -0.12; bearG.add(bearT);
bpart(bearT, bearS, bearM, 0, 0.1, 0, 0.082, 0.095, 0.072);
bpart(bearT, bearS, bearPad, 0, 0.09, 0.052, 0.05, 0.06, 0.025);
for (var bst = 0; bst < 14; bst++) { var bsa = bst / 14 * Math.PI * 2; bpart(bearT, fillU, bearThread, Math.cos(bsa) * 0.047, 0.09 + Math.sin(bsa) * 0.057, 0.066 - Math.abs(Math.cos(bsa)) * 0.004, 0.007, 0.0018, 0.0022, 0, 0, bsa + Math.PI / 2); }
[-1, 1].forEach(function (sd) {
var armG = new T.Group(); armG.position.set(sd * 0.07, 0.155, 0.01); armG.rotation.set(-0.75, 0, sd * 0.38); bearT.add(armG);
bpart(armG, bearS, bearM, 0, -0.045, 0, 0.026, 0.05, 0.026); bpart(armG, bearS, bearPad, 0, -0.089, 0.004, 0.016, 0.006, 0.016);
bpart(bearT, bowCone, bearBow, sd * 0.019, 0.176, 0.052, 1, 1, 0.6, 0, 0, sd * Math.PI / 2);
});
bpart(bearT, bearS, bearBow, 0, 0.176, 0.056, 0.009, 0.01, 0.007);
var bearH = new T.Group(); bearH.position.set(0, 0.2, 0.005); bearH.rotation.set(0.12, 0, 0.14); bearT.add(bearH);
bpart(bearH, bearS, bearM, 0, 0.055, 0, 0.07, 0.064, 0.064);
bpart(bearH, bearS, bearPad, 0, 0.035, 0.05, 0.034, 0.026, 0.026);
bpart(bearH, bearS, bearDark, 0, 0.048, 0.074, 0.012, 0.008, 0.007);
bpart(bearH, fillU, bearThread, 0, 0.037, 0.0745, 0.0013, 0.008, 0.0013);
[-1, 1].forEach(function (sd) {
bpart(bearH, smileG, bearThread, sd * 0.007, 0.033, 0.0735, 1, 1, 1, 0, 0, Math.PI);
bpart(bearH, bearS, bearDark, sd * 0.026, 0.07, 0.056, 0.009, 0.01, 0.006);
bpart(bearH, bearS, bearHi, sd * 0.026 + 0.003, 0.074, 0.0615, 0.0025, 0.0025, 0.0015);
bpart(bearH, bearS, bearM, sd * 0.048, 0.1, -0.005, 0.026, 0.026, 0.014);
bpart(bearH, bearS, bearIn, sd * 0.048, 0.099, 0.006, 0.016, 0.016, 0.006);
});
var msFur = clay(0xf7f4ef, { rough: 0.92, spec: 0.3 }), msBelly = clay(0xfffcf6, { rough: 0.95, spec: 0.25 }), msPink = clay(0xf3a5b3, { rough: 0.6 }), msNose = clay(0xe8708c, { rough: 0.25, coat: 0.8 });
var msLens = clay(0x070b24, { rough: 0.04, coat: 1, spec: 1 }), msWire = clay(0xc9ccd3, { rough: 0.18, spec: 1 }), msCane = clay(0xfafafa, { rough: 0.35, coat: 0.4 }), msRed = clay(0xd9302c, { rough: 0.35, coat: 0.5 });
var msS = new T.SphereGeometry(1, 18, 12), msCyl = new T.CylinderGeometry(1, 1, 1, 8), msRim = new T.TorusGeometry(0.0075, 0.00055, 6, 28);
var msStick = function (par, a, b, r, mat) { var d = new T.Vector3().subVectors(b, a); var me = new T.Mesh(msCyl, mat); me.scale.set(r, d.length(), r); me.position.copy(a).addScaledVector(d, 0.5); me.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); me.castShadow = true; par.add(me); return me; };
var cursorShape = new T.Shape();
cursorShape.moveTo(0, -0.07); cursorShape.lineTo(0, 0.055); cursorShape.lineTo(0.07, 0.005); cursorShape.lineTo(0.04, 0); cursorShape.lineTo(0.06, -0.04); cursorShape.lineTo(0.043, -0.05); cursorShape.lineTo(0.022, -0.01); cursorShape.closePath();
var cursorGeo = new T.ExtrudeGeometry(cursorShape, { depth: 0.012, bevelEnabled: false });
var cursorFaceGeo = new T.ShapeGeometry(cursorShape);
cursorGeo.rotateX(-Math.PI / 2); cursorFaceGeo.rotateX(-Math.PI / 2);
var cursorBaseM = clay(0x202534, { rough: 0.55, spec: 0.3 }), cursorFaceM = clay(0xfafafa, { rough: 0.55, spec: 0.2 });
var cursor3D = function () {
var g = new T.Group(), base = new T.Mesh(cursorGeo, cursorBaseM), face = new T.Mesh(cursorFaceGeo, cursorFaceM);
base.position.y = 0.004;
face.scale.setScalar(0.78); face.position.y = 0.017;
g.add(base, face); g.userData.musophobiaForm = 'cursor'; g.visible = false;
return g;
};
var mouseForms = function (root) {
var body = new T.Group();
root.children.slice().forEach(function (o) { body.add(o); });
body.userData.musophobiaForm = 'mouse';
root.add(body, cursor3D());
};
ctx.mice = [];
var mouse = function (mc) {
var mg = new T.Group(); mg.position.set(X(mc[0]), 0.06, Z(97)); mg.rotation.y = mc[1]; scene.add(mg);
bpart(mg, msS, msFur, 0, 0.038, -0.002, 0.031, 0.04, 0.029, -0.12);
bpart(mg, msS, msFur, 0, 0.044, -0.012, 0.027, 0.032, 0.024, -0.35);
bpart(mg, msS, msBelly, 0, 0.034, 0.016, 0.022, 0.03, 0.014, -0.15);
[-1, 1].forEach(function (sd) {
bpart(mg, msS, msFur, sd * 0.02, 0.017, 0.004, 0.016, 0.016, 0.022);
bpart(mg, msS, msPink, sd * 0.016, 0.004, 0.032, 0.0065, 0.004, 0.014, 0, sd * 0.2);
[-1, 0, 1].forEach(function (tt) { bpart(mg, msS, msPink, sd * 0.016 + tt * 0.004, 0.003, 0.046, 0.002, 0.002, 0.003); });
var hold = mc[3] && sd === 1;
bpart(mg, msS, msFur, sd * 0.015, hold ? 0.054 : 0.05, 0.022, 0.006, 0.013, 0.006, hold ? -0.9 : -0.5, 0, sd * 0.25);
bpart(mg, msS, msPink, sd * (hold ? 0.022 : 0.014), hold ? 0.05 : 0.04, hold ? 0.037 : 0.03, 0.0045, 0.004, 0.005);
});
var tc = new T.CatmullRomCurve3([new T.Vector3(0, 0.012, -0.03), new T.Vector3(0.01, 0.003, -0.055), new T.Vector3(0.04, 0.003, -0.06), new T.Vector3(0.07, 0.003, -0.035), new T.Vector3(0.08, 0.006, -0.005)]);
var tail = new T.Mesh(new T.TubeGeometry(tc, 28, 0.0024, 6, false), msPink); tail.castShadow = true; mg.add(tail);
bpart(mg, msS, msPink, 0.08, 0.006, -0.005, 0.0022, 0.0022, 0.0022);
var mh = new T.Group(); mh.position.set(0, 0.074, 0.012); mh.rotation.set(0.08, -mc[1] * 0.35, mc[2]); mg.add(mh);
bpart(mh, msS, msFur, 0, 0, 0, 0.022, 0.02, 0.024);
bpart(mh, msS, msFur, 0, -0.004, 0.022, 0.011, 0.01, 0.018);
bpart(mh, msS, msNose, 0, -0.002, 0.04, 0.0042, 0.0036, 0.0036);
[-1, 1].forEach(function (sd) {
bpart(mh, msS, msFur, sd * 0.018, 0.019, -0.004, 0.017, 0.017, 0.004, 0, sd * 0.35, -sd * 0.35);
bpart(mh, msS, msPink, sd * 0.0185, 0.019, -0.001, 0.012, 0.012, 0.002, 0, sd * 0.35, -sd * 0.35);
if (mc[4]) bpart(mh, msS, msLens, sd * 0.009, 0.006, 0.026, 0.004, 0.005, 0.002);
else {
bpart(mh, msS, msLens, sd * 0.009, 0.004, 0.024, 0.0072, 0.0072, 0.002);
var rim = new T.Mesh(msRim, msWire); rim.position.set(sd * 0.009, 0.004, 0.0245); rim.castShadow = true; mh.add(rim);
msStick(mh, new T.Vector3(sd * 0.0165, 0.005, 0.0245), new T.Vector3(sd * 0.0225, 0.007, -0.002), 0.0005, msWire);
}
[-0.004, 0, 0.004].forEach(function (wy) { msStick(mh, new T.Vector3(sd * 0.006, -0.006 + wy * 0.3, 0.034), new T.Vector3(sd * 0.032, -0.004 + wy, 0.028 - Math.abs(wy)), 0.00022, msWire); });
});
if (!mc[4]) msStick(mh, new T.Vector3(-0.0018, 0.0065, 0.026), new T.Vector3(0.0018, 0.0065, 0.026), 0.0005, msWire);
mg.userData.head = mh;
if (mc[3]) {
var ca = new T.Vector3(0.012, 0.088, 0.016), cb2 = new T.Vector3(0.042, 0.002, 0.075), cm = ca.clone().lerp(cb2, 0.86);
msStick(mg, ca, cm, 0.0013, msCane); msStick(mg, cm, cb2, 0.0013, msRed);
}
mouseForms(mg);
mg.traverse(function (o) { if (o.isMesh) { o.userData.noCollide = true; o.castShadow = true; } });
return mg;
};
[[438, 0.28, 0.17, false], [455, 0.02, -0.07, true], [472, -0.3, -0.2, false]].forEach(function (mc) { ctx.mice.push(mouse(mc)); });
var holeS = new T.Shape(); holeS.moveTo(-0.05, 0); holeS.lineTo(-0.05, 0.07); holeS.absarc(0, 0.07, 0.05, Math.PI, 0, true); holeS.lineTo(0.05, 0); holeS.lineTo(-0.05, 0);
var holeG = new T.ShapeGeometry(holeS, 16), holeM = clay(0x120c09, { rough: 0.95, spec: 0.05 });
ctx.holes = [[397, 170, Math.PI / 2, 0.007], [986, 235, -Math.PI / 2, -0.007], [986, 424, -Math.PI / 2, -0.007], [397, 460, Math.PI / 2, 0.007]].map(function (hp) {
var hm = new T.Mesh(holeG, holeM); hm.position.set(X(hp[0]) + (hp[2] ? hp[3] : 0), 0.06, Z(hp[1]) + (hp[2] ? 0 : hp[3])); hm.rotation.y = hp[2]; hm.userData.noCollide = true; scene.add(hm);
return { p: hm.position.clone(), out: hm.position.clone().add(new T.Vector3(Math.sin(hp[2]), 0, Math.cos(hp[2])).multiplyScalar(0.15)) };
});
var mhL = function (hex, ei) { return clay(hex, { rough: 0.75, emissive: hex, ei: ei || 0.45 }); };
var mhGlow = function (g, ei) { g.traverse(function (o) { if (o.isMesh) { var hx = o.material.color.getHex(); o.material = clay(hx, { rough: 0.75, emissive: hx, ei: ei }); } }); };
var mhW = mhL(0xf2b866), mhF = mhL(0xa8683a), mhT = mhL(0x8a5230), mhC = mhL(0xfff1d6), mhRug = mhL(0xc4453a);
box(331, 501, 369, 526, -272, -268, mhF, 0.004);
box(331, 524, 369, 526, -268, -242, mhW, 0.004);
box(331, 501, 333, 524, -268, -242, mhW, 0.004);
box(367, 501, 369, 524, -268, -242, mhW, 0.004);
box(331, 501, 369, 526, -244, -242, mhL(0xe9c48e, 0.3), 0.004);
box(333, 523.4, 367, 524, -268, -262, mhT, 0.002);
[[341, 0x5cb83a], [359, 0x2f6fb0]].forEach(function (fr) { cb(fr[0], 523.8, 6, 0.6, -257, -251, mhT, 0.002); cb(fr[0], 523.6, 4.6, 0.4, -256.3, -251.7, mhL(fr[1], 0.5), 0.001); });
var mhTx = X(350), mhTz = Z(510);
cyl(350, 510, 13, 13, -268, -267.8, mhRug, 32);
cyl(350, 510, 3.5, 4, -268, -267, mhT, 24); cyl(350, 510, 1.1, 1.1, -267, -262, mhT, 12);
cyl(350, 510, 7, 7, -262, -261.2, mhT, 32); cyl(350, 510, 7.6, 7.6, -261.2, -260.9, mhC, 32);
cyl(350, 510, 0.5, 0.5, -260.9, -258, mhC, 10); ball(350, 510, -257.6, 0.45, clay(0xffd36a, { rough: 0.3, emissive: 0xffb83a, ei: 3 }));
cyl(350, 510, 0.15, 0.15, -250, -242, 0x333333, 6); ball(350, 510, -250, 1.3, clay(0xfff2c0, { rough: 0.3, emissive: 0xfff2c0, ei: 2.5 }));
var food = new T.Group(); scene.add(food); food.visible = false;
var big = cheese(0.13); big.position.set(mhTx, -2.68, mhTz + 0.17); big.rotation.y = 0.12; food.add(big);
var fam = [[0.75, 0.85, 0.06, 0.025, false], [-0.75, 0.8, -0.06, 0.025, true], [1.55, 0.55, 0.1, 0.04, true], [-1.6, 0.52, -0.1, 0.04, true], [2.45, 0.5, 0.05, 0.04, true]].map(function (f) {
var sx = Math.sin(f[0]), sz = Math.cos(f[0]);
cyl(350 + sx * 0.1 / K, 510 + sz * 0.1 / K, 1.4, 1.6, -268, -268 + f[3] * 100, mhT, 12);
cyl(350 + sx * 0.045 / K, 510 + sz * 0.045 / K, 1.6, 1.4, -260.9, -260.5, mhL(0xffffff, 0.4), 20);
var mini = cheese(0.022); mini.position.set(mhTx + sx * 0.045, -2.605, mhTz + sz * 0.045); mini.rotation.y = f[0] + 1.2; food.add(mini);
var mg = mouse([0, 0, f[2], false, f[4]]); mg.position.set(mhTx + sx * 0.1, -2.68 + f[3], mhTz + sz * 0.1); mg.rotation.y = f[0] + Math.PI; mg.scale.setScalar(f[1]); mhGlow(mg, 0.5);
return mg;
});
mhGlow(food, 0.45);
var runner = new T.Group(), rnLegs = []; scene.add(runner); runner.visible = false;
bpart(runner, msS, msFur, 0, 0.034, -0.004, 0.026, 0.024, 0.046);
bpart(runner, msS, msBelly, 0, 0.025, 0.006, 0.019, 0.016, 0.03);
var rnH = new T.Group(); rnH.position.set(0, 0.042, 0.044); runner.add(rnH);
bpart(rnH, msS, msFur, 0, 0, 0, 0.02, 0.018, 0.022);
bpart(rnH, msS, msFur, 0, -0.003, 0.02, 0.01, 0.009, 0.016);
bpart(rnH, msS, msNose, 0, -0.002, 0.036, 0.0042, 0.0036, 0.0036);
[-1, 1].forEach(function (sd) {
bpart(rnH, msS, msFur, sd * 0.016, 0.017, -0.006, 0.015, 0.015, 0.004, 0, sd * 0.35, -sd * 0.35);
bpart(rnH, msS, msPink, sd * 0.0165, 0.017, -0.003, 0.0105, 0.0105, 0.002, 0, sd * 0.35, -sd * 0.35);
bpart(rnH, msS, msLens, sd * 0.009, 0.006, 0.019, 0.004, 0.005, 0.003);
[-1, 1].forEach(function (fz) {
var lg = new T.Group(); lg.position.set(sd * 0.017, 0.022, fz * 0.028); runner.add(lg); rnLegs.push(lg);
bpart(lg, msS, msFur, 0, -0.006, 0, 0.007, 0.011, 0.008);
bpart(lg, msS, msPink, 0, -0.019, 0.004, 0.0055, 0.003, 0.009);
});
});
var rnT = new T.CatmullRomCurve3([new T.Vector3(0, 0.03, -0.046), new T.Vector3(0.006, 0.02, -0.07), new T.Vector3(-0.008, 0.01, -0.095), new T.Vector3(0.004, 0.006, -0.125)]);
var rnTail = new T.Mesh(new T.TubeGeometry(rnT, 20, 0.0024, 6, false), msPink); rnTail.castShadow = true; runner.add(rnTail);
mouseForms(runner);
runner.traverse(function (o) { if (o.isMesh) { o.userData.noCollide = true; o.castShadow = true; } });
runner.userData.head = rnH; runner.userData.legs = rnLegs;
var mhSpot = new T.SpotLight(0xffe2a8, 4, 0.5, 0.48, 0.55, 1); mhSpot.position.set(mhTx + 0.03, -2.46, mhTz - 0.02); mhSpot.target.position.set(mhTx, -2.62, mhTz); scene.add(mhSpot, mhSpot.target);
var beamC = document.createElement('canvas'); beamC.width = 4; beamC.height = 64; var bcx = beamC.getContext('2d'), bgr = bcx.createLinearGradient(0, 0, 0, 64); bgr.addColorStop(0, 'rgba(255,255,255,0)'); bgr.addColorStop(0.25, 'rgba(255,255,255,0.9)'); bgr.addColorStop(1, 'rgba(255,255,255,0.15)'); bcx.fillStyle = bgr; bcx.fillRect(0, 0, 4, 64);
var beamM = new T.MeshBasicMaterial({ color: 0xffd890, map: new T.CanvasTexture(beamC), transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
var beam = new T.Mesh(new T.CylinderGeometry(0.004, 0.085, 0.16, 32, 1, true), beamM); beam.position.copy(mhSpot.position).lerp(mhSpot.target.position, 0.5); beam.lookAt(mhSpot.target.position); beam.rotateX(-Math.PI / 2); beam.renderOrder = 5; scene.add(beam);
var beam2 = new T.Mesh(beam.geometry, beamM.clone()); beam2.material.opacity = 0.22; beam2.scale.set(0.55, 1, 0.55); beam.add(beam2);
var spotHead = new T.Mesh(new T.CylinderGeometry(0.006, 0.012, 0.014, 16), clay(0x2b2b2b, { rough: 0.4 })); spotHead.position.copy(mhSpot.position); spotHead.lookAt(mhSpot.target.position); spotHead.rotateX(-Math.PI / 2); scene.add(spotHead);
ctx.mouseHole = { p: new T.Vector3(X(350), -2.68, Z(491)), fam: fam, food: food, runner: runner, beam: beam, spotHead: spotHead };
var deskW = matte(0xf4f1ea), deskFront = matte(0xa9c1cf);
box(1185, 268, 1262, 298, 59, 62, oak, 0.008);
[[1188, 271], [1259, 271], [1188, 295], [1259, 295]].forEach(function (l) { cb(l[0], l[1], 3.2, 3.2, 6, 59, deskW, 0.008); });
box(1190, 270, 1229, 271.2, 53, 59, deskW, 0.004);
box(1190, 295.2, 1257, 296.4, 53, 59, deskW, 0.004);
[1187.4, 1258.6].forEach(function (dsx) { box(dsx - 0.6, 273, dsx + 0.6, 293, 53, 59, deskW, 0.004); });
box(1229.6, 269, 1230.8, 296, 47, 59, deskW, 0.004);
box(1230.8, 269, 1257.4, 296, 46.8, 48, deskW, 0.004);
drawer('N', 1231, 1257, 48.3, 58.6, 268, 26, deskFront, function () { return ball(1244, 267.2, 53.4, 1.3, clay(0xf2b63c, { rough: 0.3, coat: 0.8 })); }, 'office');
var pcupM = clay(0xff7aa8, { rough: 0.42, coat: 0.6 }); pcupM.side = T.DoubleSide;
var pcup = put(new T.Mesh(new T.CylinderGeometry(0.032, 0.029, 0.085, 18, 1, true), pcupM)); pcup.position.set(X(1251), 0.6625, Z(290));
fillPart(fillC, pcupM, 1251, 290, 0.623, 0.029, 0.004, 0.029);
var pcupRim = put(new T.Mesh(new T.TorusGeometry(0.032, 0.0028, 6, 18), pcupM)); pcupRim.rotation.x = Math.PI / 2; pcupRim.position.set(X(1251), 0.705, Z(290));
var pencilG = new T.CylinderGeometry(0.0038, 0.0038, 0.15, 6), pencilTip = new T.ConeGeometry(0.0038, 0.014, 6), pencilWood = clay(0xe9c9a0, { rough: 0.7 });
[[0xd9473a, 0.01, 0.008], [0xf2b63c, -0.01, 0.006], [0x2f6fb0, 0.004, -0.012], [0x5cb83a, -0.008, -0.008], [0x8c3a8c, 0.012, -0.004], [0xff8a1f, -0.002, 0.013]].forEach(function (pn) {
var pg = new T.Group(); pg.position.set(X(1251) + pn[1], 0.625, Z(290) + pn[2]); pg.rotation.set(pn[2] * 14, 0, -pn[1] * 14); scene.add(pg);
var pb = new T.Mesh(pencilG, clay(pn[0], { rough: 0.45 })); pb.position.y = 0.075; pb.castShadow = true; pg.add(pb);
var pt = new T.Mesh(pencilTip, pencilWood); pt.position.y = 0.157; pg.add(pt);
});
fillPart(fillU, clay(0x5cb83a, { rough: 0.6 }), 1236, 280, 0.6208, 0.155, 0.0016, 0.21, 0.12);
fillPart(fillU, clay(0xfbf8f0, { rough: 0.95 }), 1236.1, 280, 0.6253, 0.149, 0.0075, 0.204, 0.12);
fillPart(fillU, clay(0x5cb83a, { rough: 0.6 }), 1236, 280, 0.6299, 0.155, 0.0016, 0.21, 0.12);
fillPart(fillU, clay(0x1d1e24, { rough: 0.6 }), 1239.46, 279.58, 0.6255, 0.006, 0.0118, 0.213, 0.12);
var lampG = new T.Group(); lampG.position.set(X(1191), 0.62, Z(291)); lampG.rotation.y = 0.5; scene.add(lampG);
var lampM = clay(0x2f6fb0, { rough: 0.3, coat: 0.8 });
var lampRod = function (a, b, r) { var d = new T.Vector3().subVectors(b, a), me = new T.Mesh(fillC, lampM); me.scale.set(r, d.length(), r); me.position.copy(a).addScaledVector(d, 0.5); me.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); me.castShadow = true; lampG.add(me); return me; };
var lj1 = new T.Vector3(0, 0.02, 0), lj2 = new T.Vector3(-0.05, 0.24, 0), lj3 = new T.Vector3(0.17, 0.3, 0), lDir = new T.Vector3(0.55, -0.83, 0).normalize();
var lBase = new T.Mesh(fillC, lampM); lBase.scale.set(0.055, 0.014, 0.055); lBase.position.y = 0.007; lBase.castShadow = lBase.receiveShadow = true; lampG.add(lBase);
lampRod(lj1, lj2, 0.0065); lampRod(lj2, lj3, 0.0065);
[lj1, lj2, lj3].forEach(function (lj) { var lb = new T.Mesh(fillS, lampM); lb.scale.setScalar(0.011); lb.position.copy(lj); lampG.add(lb); });
var lHeadM = clay(0x2f6fb0, { rough: 0.32, coat: 0.8 }); lHeadM.side = T.DoubleSide;
var lHead = new T.Mesh(new T.CylinderGeometry(0.016, 0.048, 0.07, 20, 1, true), lHeadM); lHead.position.copy(lj3).addScaledVector(lDir, 0.035); lHead.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), lDir.clone().negate()); lHead.castShadow = true; lampG.add(lHead);
var lBulb = new T.Mesh(fillS, clay(0xfff6dc, { rough: 0.3, emissive: 0xfff2c0, ei: 1.4 })); lBulb.scale.setScalar(0.017); lBulb.position.copy(lj3).addScaledVector(lDir, 0.045); lampG.add(lBulb);
var drawTex = tex(256, 180, function (g, w, h) { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(200, 40, 24, 0, 6.3); g.fill(); g.fillStyle = '#d9473a'; g.fillRect(60, 90, 70, 60); g.fillStyle = '#8c3a8c'; g.beginPath(); g.moveTo(50, 92); g.lineTo(95, 50); g.lineTo(140, 92); g.fill(); g.strokeStyle = '#5cb83a'; g.lineWidth = 8; g.beginPath(); g.moveTo(0, 160); g.lineTo(w, 160); g.stroke(); });
var drw = new T.Mesh(new T.PlaneGeometry(0.21, 0.15), new T.MeshStandardMaterial({ map: drawTex, roughness: 0.9 })); drw.rotation.set(-Math.PI / 2, 0, 0.15); drw.position.set(X(1212), 0.625, Z(283)); scene.add(drw);
var chairY = clay(0xffd23f, { rough: 0.45, coat: 0.3 }), chairCu = clay(0x7cc3e6, { rough: 0.9, bump: fabricBump, bs: 1.4 });
var chairG = new T.Group(); chairG.position.set(X(1214), 0, Z(254));
var chp = function (geo, mat, x, y, z, rx, rz) { var me = new T.Mesh(geo, mat); me.position.set(x, y, z); me.rotation.set(rx || 0, 0, rz || 0); me.castShadow = me.receiveShadow = true; chairG.add(me); return me; };
var chLeg = new T.CylinderGeometry(0.013, 0.01, 0.25, 10), chRail = new T.RoundedBoxGeometry(0.012, 0.012, 0.2, 1, 0.004), chPost = new T.RoundedBoxGeometry(0.022, 0.3, 0.022, 2, 0.008);
[[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { chp(chLeg, chairY, q[0] * 0.12, 0.185, q[1] * 0.11, -q[1] * 0.06, q[0] * 0.06); });
[-1, 1].forEach(function (sd) { chp(chRail, chairY, sd * 0.124, 0.14, 0); chp(chPost, chairY, sd * 0.125, 0.47, -0.125, -0.1); });
chp(new T.RoundedBoxGeometry(0.22, 0.012, 0.012, 1, 0.004), chairY, 0, 0.2, 0.113);
chp(new T.RoundedBoxGeometry(0.3, 0.03, 0.28, 3, 0.012), chairY, 0, 0.32, 0);
chp(puffGeo(0.26, 0.022, 0.24, 0.009, 0.35, 0.06), chairCu, 0, 0.345, 0.005);
var chBack = new T.RoundedBoxGeometry(0.27, 0.1, 0.022, 3, 0.009), chBp = chBack.attributes.position;
for (var cbi = 0; cbi < chBp.count; cbi++) chBp.setZ(cbi, chBp.getZ(cbi) + 0.5 * chBp.getX(cbi) * chBp.getX(cbi));
chBack.computeVertexNormals();
chp(chBack, chairY, 0, 0.56, -0.136, -0.1);
chp(new T.RoundedBoxGeometry(0.25, 0.03, 0.016, 2, 0.006), chairY, 0, 0.44, -0.122, -0.1);
var figCone = new T.ConeGeometry(1, 1, 8), knightTunic = new T.CylinderGeometry(0.018, 0.026, 0.045, 14);
var figAt = function (kind, px, py, y, ry) {
var fg = new T.Group(); fg.position.set(X(px), y, Z(py)); fg.rotation.y = ry; scene.add(fg);
var fp = function (geo, mat, x, yy, z, sx, sy, sz, rx, rr, rz) { return bpart(fg, geo, M(mat), x, yy, z, sx, sy, sz, rx, rr, rz); };
var dk = bearDark, i;
if (kind === 'dino') {
var dg = clay(0x5cb83a, { rough: 0.35, coat: 0.7 }), dy = clay(0xf2d13a, { rough: 0.4 }), dor = clay(0xff8a1f, { rough: 0.4, coat: 0.5 });
fp(fillS, dg, 0, 0.045, 0, 0.035, 0.03, 0.05); fp(fillS, dy, 0, 0.033, 0.006, 0.027, 0.02, 0.04);
fp(fillC, dg, 0, 0.083, 0.044, 0.011, 0.06, 0.011, 0.5); fp(fillS, dg, 0, 0.113, 0.064, 0.016, 0.014, 0.022);
[-1, 1].forEach(function (sd) { fp(fillS, dk, sd * 0.011, 0.119, 0.071, 0.0035, 0.0035, 0.0035); fp(fillC, dg, sd * 0.022, 0.015, 0.025, 0.01, 0.03, 0.01); fp(fillC, dg, sd * 0.022, 0.015, -0.025, 0.01, 0.03, 0.01); });
fp(figCone, dg, 0, 0.038, -0.075, 0.016, 0.07, 0.016, -Math.PI / 2 - 0.25);
for (i = 0; i < 5; i++) { var dz = -0.04 + i * 0.018; fp(figCone, dor, 0, 0.045 + 0.03 * Math.sqrt(Math.max(0, 1 - dz * dz / 0.0025)) + 0.004, dz, 0.008, 0.016, 0.004); }
} else if (kind === 'robot') {
var rg = clay(0xb9bcc2, { rough: 0.25, spec: 1, coat: 0.5 }), rbl = clay(0x2f6fb0, { rough: 0.3, coat: 0.7 }), rey = clay(0x9ff6ff, { rough: 0.2, emissive: 0x5fe8ff, ei: 1.5 });
[-1, 1].forEach(function (sd) { fp(fillU, rbl, sd * 0.014, 0.017, 0, 0.016, 0.028, 0.018); fp(fillU, rg, sd * 0.014, 0.004, 0.004, 0.02, 0.008, 0.026); fp(fillC, rg, sd * 0.031, 0.055, 0, 0.006, 0.035, 0.006, 0, 0, sd * 0.15); fp(fillS, rbl, sd * 0.034, 0.036, 0, 0.008, 0.008, 0.008); fp(fillS, rey, sd * 0.009, 0.1, 0.016, 0.0055, 0.0055, 0.003); });
fp(fillU, rg, 0, 0.055, 0, 0.05, 0.045, 0.032); fp(fillU, rbl, 0, 0.06, 0.016, 0.026, 0.016, 0.004);
fp(fillS, 0xd9473a, -0.006, 0.047, 0.0165, 0.003, 0.003, 0.002); fp(fillS, 0xf2b63c, 0.006, 0.047, 0.0165, 0.003, 0.003, 0.002);
fp(fillC, rbl, 0, 0.08, 0, 0.007, 0.008, 0.007); fp(fillU, rg, 0, 0.098, 0, 0.04, 0.032, 0.032); fp(fillU, dk, 0, 0.089, 0.0162, 0.016, 0.003, 0.002);
fp(fillC, rg, 0, 0.121, 0, 0.0015, 0.016, 0.0015); fp(fillS, 0xd9473a, 0, 0.131, 0, 0.0045, 0.0045, 0.0045);
} else if (kind === 'evil') {
var wl = clay(0xc8935a, { rough: 0.6, map: woodTex }), wd = clay(0x7a4a26, { rough: 0.6, map: woodTex }), wr = clay(0xff3b2a, { rough: 0.2, emissive: 0xff2a10, ei: 1.6 });
[-1, 1].forEach(function (sd) { fp(fillU, wd, sd * 0.015, 0.018, 0, 0.017, 0.03, 0.019); fp(fillU, wl, sd * 0.015, 0.004, 0.005, 0.022, 0.008, 0.028); fp(fillC, wd, sd * 0.034, 0.06, 0.006, 0.007, 0.036, 0.007, -0.5, 0, sd * 0.35); fp(fillS, wl, sd * 0.034, 0.08, 0, 0.008, 0.008, 0.008); fp(figCone, wd, sd * 0.042, 0.04, 0.02, 0.004, 0.012, 0.004, -1.2, 0, sd * 0.3); fp(figCone, wd, sd * 0.038, 0.038, 0.016, 0.004, 0.012, 0.004, -1.4, 0, sd * 0.6); });
fp(fillU, wl, 0, 0.058, 0, 0.054, 0.046, 0.034); fp(fillU, wd, 0, 0.06, 0.0172, 0.03, 0.02, 0.003);
for (i = 0; i < 3; i++) fp(fillU, wl, -0.009 + i * 0.009, 0.06, 0.0188, 0.005, 0.014, 0.002);
fp(fillC, wd, 0, 0.084, 0, 0.008, 0.008, 0.008); fp(fillU, wl, 0, 0.103, 0, 0.046, 0.034, 0.034);
[-1, 1].forEach(function (sd) { fp(fillS, wr, sd * 0.01, 0.106, 0.0168, 0.005, 0.0035, 0.002); fp(fillU, dk, sd * 0.01, 0.112, 0.0172, 0.014, 0.0035, 0.003, 0, 0, sd * 0.45); fp(figCone, wd, sd * 0.024, 0.122, 0, 0.004, 0.014, 0.004, 0, 0, -sd * 0.5); });
fp(fillU, dk, 0, 0.094, 0.0172, 0.022, 0.005, 0.002);
for (i = 0; i < 4; i++) fp(figCone, 0xf4efe2, -0.0075 + i * 0.005, 0.0935, 0.0182, 0.0018, 0.004, 0.001, Math.PI);
fp(fillC, wd, 0, 0.126, 0, 0.0018, 0.014, 0.0018); fp(fillS, wr, 0, 0.135, 0, 0.004, 0.004, 0.004);
var wm = clay(0x6e6a66, { rough: 0.35, spec: 1, coat: 0.4 }), wk = clay(0x3a2414, { rough: 0.7 });
[[-0.022, 0.04], [0.022, 0.04], [-0.022, 0.076], [0.022, 0.076]].forEach(function (q) { fp(fillS, wm, q[0], q[1], 0.0172, 0.0022, 0.0022, 0.0015); });
fp(fillU, wk, 0, 0.038, 0, 0.057, 0.006, 0.037); fp(fillU, wm, 0, 0.038, 0.0188, 0.01, 0.007, 0.002); fp(fillU, wk, 0, 0.038, 0.0195, 0.005, 0.003, 0.0012);
fp(fillC, wm, 0, 0.069, 0.0175, 0.0075, 0.002, 0.0075, Math.PI / 2); fp(fillS, wr, 0, 0.069, 0.0188, 0.0045, 0.0045, 0.002);
for (i = 0; i < 8; i++) { var ga = i * Math.PI / 4; fp(fillU, wm, Math.cos(ga) * 0.0085, 0.069 + Math.sin(ga) * 0.0085, 0.0175, 0.0028, 0.0028, 0.002, 0, 0, ga); }
[0.045, 0.052].forEach(function (yy) { fp(fillU, wk, 0, yy, 0.0174, 0.04, 0.0012, 0.0012); });
fp(fillC, wm, 0, 0.062, -0.022, 0.0018, 0.012, 0.0018, Math.PI / 2); [-1, 1].forEach(function (sd) { fp(fillS, wm, sd * 0.006, 0.062, -0.029, 0.006, 0.0035, 0.0012); });
[-1, 1].forEach(function (sd) {
fp(figCone, wm, sd * 0.036, 0.088, 0, 0.004, 0.012, 0.004, 0, 0, -sd * 0.9); fp(figCone, wm, sd * 0.034, 0.088, 0.007, 0.0035, 0.01, 0.0035, 0.6, 0, -sd * 0.7);
fp(fillS, wm, sd * 0.015, 0.02, 0.0105, 0.004, 0.004, 0.002); fp(fillU, wm, sd * 0.015, 0.006, 0.013, 0.02, 0.004, 0.006);
fp(fillS, wm, sd * 0.0235, 0.103, 0, 0.003, 0.003, 0.003); fp(fillS, wm, sd * 0.0235, 0.092, 0.012, 0.002, 0.002, 0.002);
});
fp(fillU, dk, 0.012, 0.116, 0.0172, 0.0012, 0.012, 0.0014, 0, 0, 0.5); fp(fillU, dk, 0.016, 0.111, 0.0172, 0.0012, 0.005, 0.0014, 0, 0, -0.4);
[[-0.012, 0.004], [0.005, -0.008], [0.014, 0.006]].forEach(function (q) { fp(fillC, wm, q[0], 0.123, q[1], 0.0009, 0.008, 0.0009, 0.2, 0, q[0] * 20); fp(fillC, wm, q[0], 0.1265, q[1], 0.0022, 0.0008, 0.0022); });
var wTor = new T.TorusGeometry(1, 0.2, 8, 24), wch = clay(0x2c2a2e, { rough: 0.3, spec: 1, coat: 0.6 });
fp(wTor, wm, 0.01, 0.106, 0.0182, 0.0068, 0.0068, 0.0068); fp(fillC, wch, 0.018, 0.112, 0.012, 0.0012, 0.014, 0.0012, 0, 0, -0.9); fp(fillU, wm, 0.0235, 0.106, 0.008, 0.003, 0.014, 0.012);
fp(fillU, wm, 0, 0.0895, 0.0168, 0.032, 0.0065, 0.004); [-1, 1].forEach(function (sd) { fp(fillS, wch, sd * 0.013, 0.0895, 0.019, 0.0016, 0.0016, 0.001); });
fp(fillC, wch, -0.014, 0.128, -0.006, 0.0012, 0.02, 0.0012, -0.35, 0, 0.3); fp(fillS, wr, -0.018, 0.138, -0.01, 0.003, 0.003, 0.003);
fp(fillU, wch, 0, 0.103, -0.0175, 0.03, 0.022, 0.003); for (i = 0; i < 3; i++) fp(fillU, wr, -0.009 + i * 0.009, 0.103, -0.0192, 0.004, 0.012, 0.001);
var cab = function (pts, mat, r) { var cv = new T.CatmullRomCurve3(pts.map(function (q) { return new T.Vector3(q[0], q[1] - 0.07, q[2] + 0.02); })); var m = new T.Mesh(new T.TubeGeometry(cv, 16, r, 6, false), mat); m.position.set(0, 0.07, -0.02); m.castShadow = true; fg.add(m); };
cab([[-0.012, 0.082, -0.016], [-0.016, 0.075, -0.026], [-0.01, 0.066, -0.026], [-0.005, 0.062, -0.019]], wch, 0.0016);
cab([[0.012, 0.082, -0.016], [0.018, 0.074, -0.027], [0.012, 0.064, -0.027], [0.006, 0.062, -0.019]], clay(0xc8322a, { rough: 0.4, coat: 0.6 }), 0.0016);
fp(fillU, wm, -0.012, 0.05, 0.0176, 0.014, 0.011, 0.0012, 0, 0, 0.12); [[-0.017, 0.054], [-0.007, 0.055], [-0.017, 0.045], [-0.007, 0.046]].forEach(function (q) { fp(fillS, wch, q[0], q[1], 0.0184, 0.0011, 0.0011, 0.0008); });
fp(fillU, wm, 0.036, 0.084, 0, 0.012, 0.007, 0.022, 0, 0, 0.35); fp(fillU, wm, -0.036, 0.084, 0, 0.012, 0.007, 0.022, 0, 0, -0.35);
fp(fillC, wm, 0.0385, 0.058, -0.007, 0.0022, 0.03, 0.0022, -0.5, 0, 0.35); fp(fillC, wch, 0.0385, 0.052, -0.004, 0.0032, 0.012, 0.0032, -0.5, 0, 0.35);
for (i = 0; i < 3; i++) fp(fillU, wr, 0.0325 + i * 0.0012, 0.068 - i * 0.008, 0.0105 + i * 0.002, 0.0014, 0.0045, 0.0014, -0.5, 0, 0.35);
[-1, 1].forEach(function (sd) { for (i = 0; i < 3; i++) fp(figCone, wm, sd * 0.015 + (i - 1) * 0.006, 0.004, 0.019, 0.0022, 0.007, 0.0022, Math.PI / 2); });
} else if (kind === 'astro') {
var aw = clay(0xf4f4f0, { rough: 0.55, bump: fabricBump, bs: 0.6 }), ag = clay(0x9a9aa0, { rough: 0.45, spec: 0.6 }), ao = clay(0xff8a1f, { rough: 0.45 }), ab = clay(0x2f6fb0, { rough: 0.35, coat: 0.6 });
var av = clay(0xd8a640, { rough: 0.03, coat: 1, spec: 1 }), ast = clay(0x3a3a40, { rough: 0.4 });
[-1, 1].forEach(function (sd) {
fp(fillC, aw, sd * 0.0105, 0.02, 0, 0.0095, 0.028, 0.0095); fp(fillC, ao, sd * 0.0105, 0.029, 0, 0.0102, 0.004, 0.0102);
fp(fillU, ag, sd * 0.0105, 0.006, 0.003, 0.017, 0.011, 0.022); fp(fillU, ast, sd * 0.0105, 0.0015, 0.003, 0.0175, 0.003, 0.0225);
fp(fillS, aw, sd * 0.0105, 0.036, 0.001, 0.009, 0.007, 0.009);
fp(fillS, aw, sd * 0.026, 0.07, 0, 0.0095, 0.0095, 0.0095);
fp(fillC, aw, sd * 0.03, 0.054, 0.002, 0.0075, 0.026, 0.0075, 0.15, 0, sd * 0.22); fp(fillC, ao, sd * 0.033, 0.045, 0.004, 0.008, 0.004, 0.008, 0.15, 0, sd * 0.22);
fp(fillS, ag, sd * 0.035, 0.037, 0.006, 0.0075, 0.0085, 0.0075); fp(fillC, ag, sd * 0.034, 0.042, 0.005, 0.0082, 0.006, 0.0082, 0.15, 0, sd * 0.22);
});
fp(fillU, aw, 0, 0.058, 0, 0.038, 0.04, 0.026); fp(fillU, ao, 0, 0.04, 0, 0.0385, 0.005, 0.0265);
fp(fillU, ag, 0, 0.061, -0.02, 0.032, 0.038, 0.016); fp(fillC, ag, -0.011, 0.062, -0.029, 0.007, 0.03, 0.007); fp(fillC, ag, 0.011, 0.062, -0.029, 0.007, 0.03, 0.007);
fp(fillC, ast, -0.011, 0.079, -0.029, 0.004, 0.006, 0.004); fp(fillC, ast, 0.011, 0.079, -0.029, 0.004, 0.006, 0.004);
fp(fillU, ag, 0, 0.06, 0.0135, 0.02, 0.013, 0.005); fp(fillS, 0xd9473a, -0.005, 0.062, 0.0165, 0.0022, 0.0022, 0.0015); fp(fillS, 0x5cb83a, 0, 0.062, 0.0165, 0.0022, 0.0022, 0.0015); fp(fillS, 0x2f6fb0, 0.005, 0.062, 0.0165, 0.0022, 0.0022, 0.0015);
fp(fillU, ast, 0, 0.0555, 0.0162, 0.014, 0.003, 0.0015);
fp(fillU, ab, -0.012, 0.072, 0.0132, 0.009, 0.006, 0.002); fp(fillU, 0xd9473a, -0.012, 0.0705, 0.0142, 0.009, 0.0012, 0.0008); fp(fillU, 0xffffff, -0.012, 0.0728, 0.0142, 0.009, 0.0012, 0.0008);
fp(fillC, ag, 0, 0.081, 0, 0.018, 0.006, 0.016);
var helmG = new T.SphereGeometry(1, 40, 28), visG = new T.SphereGeometry(1, 40, 28, -Math.PI * 0.36, Math.PI * 0.72, Math.PI * 0.24, Math.PI * 0.5);
var visM = new T.MeshPhysicalMaterial({ color: 0xe0a83a, metalness: 1, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02, emissive: 0x3a2408, emissiveIntensity: 0.6 });
fp(helmG, aw, 0, 0.1, 0, 0.023, 0.023, 0.023);
fp(visG, visM, 0, 0.1, 0.0004, 0.0236, 0.0236, 0.0236, 0, Math.PI / 2, 0);
fp(new T.TorusGeometry(1, 0.06, 10, 48), ag, 0, 0.1, 0.0128, 0.0196, 0.0166, 0.0196);
fp(fillS, 0xffffff, -0.0075, 0.1065, 0.0222, 0.0028, 0.0042, 0.0008, 0.35, -0.3, 0.45);
[-1, 1].forEach(function (sd) { fp(fillC, ag, sd * 0.0225, 0.1, 0.002, 0.0045, 0.006, 0.0045, 0, 0, Math.PI / 2); });
fp(fillC, ag, 0.016, 0.125, -0.004, 0.0012, 0.016, 0.0012, 0, 0, -0.3); fp(fillS, 0xd9473a, 0.0195, 0.133, -0.004, 0.0025, 0.0025, 0.0025);
} else {
var kr = clay(0xd9473a, { rough: 0.6 }), kb2 = clay(0x2f6fb0, { rough: 0.35, coat: 0.6 }), kgd = clay(0xd8b040, { rough: 0.2, coat: 1, spec: 1 });
[-1, 1].forEach(function (sd) { fp(fillC, steelM, sd * 0.01, 0.017, 0, 0.009, 0.03, 0.009); fp(fillC, steelM, sd * 0.025, 0.075, 0.004, 0.007, 0.03, 0.007, 0, 0, sd * 0.12); });
fp(knightTunic, kr, 0, 0.05, 0, 1, 1, 1); fp(fillU, steelM, 0, 0.078, 0, 0.036, 0.03, 0.026);
fp(fillC, steelM, 0, 0.103, 0, 0.017, 0.03, 0.017); fp(fillS, steelM, 0, 0.118, 0, 0.017, 0.012, 0.017); fp(fillU, dk, 0, 0.105, 0.0165, 0.022, 0.003, 0.004);
fp(figCone, kr, 0, 0.137, -0.004, 0.006, 0.03, 0.012, -0.3);
fp(fillC, kb2, -0.031, 0.07, 0.012, 0.022, 0.004, 0.026, Math.PI / 2); fp(fillU, kgd, -0.031, 0.07, 0.0145, 0.004, 0.034, 0.002); fp(fillU, kgd, -0.031, 0.074, 0.0145, 0.03, 0.004, 0.002);
fp(fillU, steelM, 0.031, 0.08, 0.018, 0.004, 0.06, 0.0015); fp(fillU, kgd, 0.031, 0.049, 0.018, 0.016, 0.003, 0.003); fp(fillC, 0x6b4423, 0.031, 0.04, 0.018, 0.0025, 0.014, 0.0025);
}
return fg;
};
figAt('dino', 1222, 292, 0.62, Math.PI - 0.4);
ctx.robot = figAt('robot', 1093, 489, 0.74, -2.4);
ctx.evil = figAt('evil', 1022, 474, 0.74, Math.PI / 2 + 0.25);
var helmG = new T.Group(); helmG.position.set(X(1122), 0.06 + 0.115, Z(234)); helmG.rotation.set(0, -2.84, 0); scene.add(helmG); ctx.helm = helmG;
var hWhite = clay(0xf6f4ef, { rough: 0.35, coat: 0.6 }).clone(); hWhite.side = T.DoubleSide;
var hGold = clay(0xe2a63a, { rough: 0.12, spec: 1, coat: 1 }), hGrey = clay(0xb9bcc2, { rough: 0.25, spec: 1 }), hDark = clay(0x3a3f47, { rough: 0.5 }), hRed = clay(0xd9443a, { rough: 0.3, coat: 0.6 }), hBlue = clay(0x2f6fd6, { rough: 0.3, coat: 0.6 }), hYel = clay(0xffd23f, { rough: 0.3, coat: 0.6 });
var hZ = new T.Vector3(0, 0, 1), hY = new T.Vector3(0, 1, 0);
var hAt = function (o, x, y, z, r, up) { var d = new T.Vector3(x, y, z).normalize(); o.position.copy(d).multiplyScalar(r); o.quaternion.setFromUnitVectors(up || hZ, d); helmG.add(o); return o; };
var hMesh = function (g, m, sh) { var o = new T.Mesh(g, m); o.castShadow = !!sh; return o; };
var helmS = hMesh(new T.SphereGeometry(0.15, 64, 40, 0, Math.PI * 2, 0, Math.PI * 0.72), hWhite, true); helmG.add(helmS);
var helmV = hMesh(new T.SphereGeometry(0.153, 48, 24, -1.0, 2.0, 0.75, 0.95), hGold); helmV.rotation.y = Math.PI / 2; helmG.add(helmV);
var hGlint = hMesh(new T.SphereGeometry(0.1536, 10, 3, -0.78, 0.32, 0.86, 0.1), clay(0xffffff, { rough: 0.2, emissive: 0xffffff, ei: 0.5 })); hGlint.rotation.y = Math.PI / 2; helmG.add(hGlint);
var hEdge = [], hPt = function (ph, th) { hEdge.push(new T.Vector3(Math.sin(ph) * Math.sin(th), Math.cos(th), Math.cos(ph) * Math.sin(th)).multiplyScalar(0.154)); };
for (var hi = 0; hi < 12; hi++) hPt(-1 + hi / 6, 0.75);
for (hi = 0; hi < 6; hi++) hPt(1, 0.75 + hi * 0.95 / 6);
for (hi = 0; hi < 12; hi++) hPt(1 - hi / 6, 1.7);
for (hi = 0; hi < 6; hi++) hPt(-1, 1.7 - hi * 0.95 / 6);
helmG.add(hMesh(new T.TubeGeometry(new T.CatmullRomCurve3(hEdge, true, 'centripetal'), 160, 0.008, 10, true), hGrey, true));
var hBand = new T.TorusGeometry(0.148, 0.01, 10, 64, 2.86); hBand.rotateZ(-0.69);
var helmB = hMesh(hBand, hRed, true); helmB.rotation.y = Math.PI / 2; helmG.add(helmB);
var helmR = hMesh(new T.CylinderGeometry(0.122, 0.126, 0.04, 48), hGrey, true); helmR.position.y = -0.095; helmG.add(helmR);
[-0.075, -0.115].forEach(function (y) { var t = hMesh(new T.TorusGeometry(0.124, 0.007, 10, 48), hDark, true); t.rotation.x = Math.PI / 2; t.position.y = y; helmG.add(t); });
for (hi = 0; hi < 16; hi++) {
var ha = hi / 16 * Math.PI * 2;
var rib = hMesh(new T.BoxGeometry(0.008, 0.03, 0.006), hGrey); rib.position.set(Math.sin(ha) * 0.126, -0.095, Math.cos(ha) * 0.126); rib.rotation.y = ha; helmG.add(rib);
if (hi % 2) { var bolt = hMesh(new T.CylinderGeometry(0.0045, 0.0045, 0.006, 8), hDark); bolt.position.set(Math.sin(ha) * 0.128, -0.095, Math.cos(ha) * 0.128); bolt.quaternion.setFromUnitVectors(hY, new T.Vector3(Math.sin(ha), 0, Math.cos(ha))); helmG.add(bolt); }
}
[-1, 1].forEach(function (s) {
var lamp = new T.Group(); lamp.position.set(s * 0.138, 0.055, 0.035); helmG.add(lamp);
var lb = hMesh(new T.BoxGeometry(0.014, 0.018, 0.03), hGrey, true); lb.position.set(s * 0.004, 0, -0.01); lamp.add(lb);
var lh = hMesh(new T.CylinderGeometry(0.019, 0.022, 0.04, 24), hDark, true); lh.rotation.x = Math.PI / 2; lh.position.set(s * 0.018, 0, 0.012); lamp.add(lh);
var lr = hMesh(new T.TorusGeometry(0.019, 0.004, 8, 24), hGrey); lr.position.set(s * 0.018, 0, 0.032); lamp.add(lr);
var ll = hMesh(new T.CylinderGeometry(0.016, 0.016, 0.004, 24), clay(0xfff2c0, { rough: 0.2, emissive: 0xffe9a0, ei: 0.6 })); ll.rotation.x = Math.PI / 2; ll.position.set(s * 0.018, 0, 0.031); lamp.add(ll);
var vent = hAt(new T.Group(), s * 0.75, -0.3, -0.58, 0.149);
var vp = hMesh(new T.CylinderGeometry(0.03, 0.03, 0.006, 24), hGrey, true); vp.rotation.x = Math.PI / 2; vent.add(vp);
for (var vi = 0; vi < 3; vi++) { var sl = hMesh(new T.BoxGeometry(0.036, 0.006, 0.006), hDark); sl.position.set(0, (vi - 1) * 0.014, 0.003); vent.add(sl); }
var hose = hAt(new T.Group(), s * 0.32, -0.32, -0.89, 0.148, hY);
hose.add(hMesh(new T.CylinderGeometry(0.018, 0.02, 0.012, 20), hGrey, true));
var hc = hMesh(new T.CylinderGeometry(0.012, 0.012, 0.03, 20), s < 0 ? hBlue : hRed, true); hc.position.y = 0.018; hose.add(hc);
var hn = hMesh(new T.TorusGeometry(0.013, 0.004, 8, 20), hDark); hn.rotation.x = Math.PI / 2; hn.position.y = 0.03; hose.add(hn);
});
var ant = hAt(new T.Group(), 0.35, 0.88, -0.3, 0.147, hY);
ant.add(hMesh(new T.CylinderGeometry(0.012, 0.015, 0.012, 16), hGrey, true));
var ar = hMesh(new T.CylinderGeometry(0.0035, 0.0035, 0.08, 8), hGrey, true); ar.position.y = 0.046; ant.add(ar);
var ab = hMesh(new T.SphereGeometry(0.008, 16, 12), clay(0xff5a4a, { rough: 0.3, emissive: 0xff3020, ei: 0.5 }), true); ab.position.y = 0.088; ant.add(ab);
var badge = hAt(new T.Group(), -0.95, 0.15, -0.25, 0.149);
var hBd = hMesh(new T.CylinderGeometry(0.032, 0.032, 0.006, 32), hBlue, true); hBd.rotation.x = Math.PI / 2; badge.add(hBd);
var hBt = hMesh(new T.TorusGeometry(0.032, 0.003, 8, 32), hYel); hBt.position.z = 0.003; badge.add(hBt);
var star = new T.Shape();
for (hi = 0; hi < 10; hi++) { var hsa = Math.PI / 2 + hi * Math.PI / 5, hsr = hi % 2 ? 0.009 : 0.022; if (hi) star.lineTo(Math.cos(hsa) * hsr, Math.sin(hsa) * hsr); else star.moveTo(Math.cos(hsa) * hsr, Math.sin(hsa) * hsr); }
var hStar = hMesh(new T.ExtrudeGeometry(star, { depth: 0.003, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.001, bevelSegments: 1 }), hYel); hStar.position.z = 0.003; badge.add(hStar);

ctx.astro = figAt('astro', 1006, 268, 0.92, Math.PI / 2 + 0.25);
figAt('knight', 1100, 238, 0.072, 2.6);
pottedPlant(1005, 284, 92, 'pilea', 0xf2c9c4, 4.5, 7);
var floorCu = put(new T.Mesh(bedPillow(0.44, 0.44), clay(0xf2b63c, { rough: 0.85, bump: fabricBump, bs: 1.4, sss: 0.5 }))); floorCu.position.set(X(1152), 0.09, Z(156)); floorCu.rotation.set(0.02, 0.3, -0.02);
floorCu.add(new T.Mesh(pillowPipe(0.44, 0.44), clay(0xfaf3e6, { rough: 0.7 })));
var floorTuft = new T.Mesh(fillS, clay(0xfaf3e6, { rough: 0.5 })); floorTuft.scale.set(0.014, 0.007, 0.014); floorTuft.position.y = 0.104; floorCu.add(floorTuft);
var carG = new T.Group();
var cbd = new T.Mesh(new T.RoundedBoxGeometry(0.22, 0.07, 0.12, 5, 0.03), clay(0xd9473a, { rough: 0.3, coat: 0.8 })); cbd.position.y = 0.06; carG.add(cbd);
var ctop = new T.Mesh(new T.RoundedBoxGeometry(0.11, 0.06, 0.1, 5, 0.025), clay(0x7cc3e6, { rough: 0.2, coat: 1 })); ctop.position.set(-0.01, 0.11, 0); carG.add(ctop);
[[-0.07, -0.06], [0.07, -0.06], [-0.07, 0.06], [0.07, 0.06]].forEach(function (wv) { var wh = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 0.02, 24), M(0x2b2b30)); wh.rotation.x = Math.PI / 2; wh.position.set(wv[0], 0.03, wv[1]); carG.add(wh); });
carG.position.set(X(1060), 0.075, Z(210)); carG.rotation.y = 0.6; carG.traverse(function (o) { o.castShadow = true; }); scene.add(carG);
[[12, 0xd9473a], [10, 0xf2b63c], [8, 0x5cb83a], [6, 0x2f6fb0]].forEach(function (rg2, i) { var ring2 = new T.Mesh(new T.TorusGeometry(rg2[0] / 100 * 0.6, 0.018, 16, 40), clay(rg2[1], { rough: 0.35, coat: 0.8 })); ring2.rotation.x = Math.PI / 2; ring2.position.set(X(1150), 0.09 + i * 0.035, Z(262)); ring2.castShadow = true; scene.add(ring2); });
cyl(1150, 262, 1.2, 1.2, 6, 26, 0x8a5a34, 12);
var starShape = new T.Shape(); for (var si = 0; si < 10; si++) { var ra = si % 2 ? 0.03 : 0.07, aa = si / 10 * Math.PI * 2 - Math.PI / 2; if (si === 0) starShape.moveTo(Math.cos(aa) * ra, Math.sin(aa) * ra); else starShape.lineTo(Math.cos(aa) * ra, Math.sin(aa) * ra); }
var starGeo = new T.ExtrudeGeometry(starShape, { depth: 0.01, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 3 });
[[105, 95, 0.9], [130, 108, 0.6], [150, 80, 0.7], [240, 100, 0.8], [265, 76, 0.55], [285, 104, 0.65]].forEach(function (st3, i) {
var sm = new T.Mesh(starGeo, clay([0xffd23f, 0xffffff, 0xffb21f][i % 3], { rough: 0.3, coat: 0.8 })); sm.scale.setScalar(st3[2]);
if (i < 6) { sm.position.set(X(996.5), st3[1] / 100, Z(st3[0])); sm.rotation.y = Math.PI / 2; } else { sm.position.set(X(st3[0]), st3[1] / 100, Z(88.5)); }
scene.add(sm);
});
[[1045, 285, 1125, 286.5, 6, 9], [1045, 299.5, 1125, 301, 6, 90], [1045, 285, 1047, 301, 6, 90], [1123, 285, 1125, 301, 6, 90], [1045, 285, 1125, 301, 87, 90], [1047, 286, 1123, 300, 6, 9]].forEach(function (bc) { box(bc[0], bc[1], bc[2], bc[3], bc[4], bc[5], clay(0xffffff, { rough: 0.5 }), 0.02); });
[30, 60].forEach(function (hs) { box(1046, 286, 1124, 300, hs - 1.5, hs, clay(0xf2e6d4, { rough: 0.5 }), 0.005); });
[[9, 19], [30, 27], [60, 26]].forEach(function (sh) { shelfBooks(1085, 292.5, Math.PI, 128, 22, sh[0], sh[1]); });
cb(1060, 260, 12, 12, 6, 18, 0xf2b63c, 0.02); cb(1061, 260.5, 12, 12, 18, 30, 0x5cb83a, 0.02, 0.18); cb(1060.5, 259.5, 12, 12, 30, 42, 0xe8553e, 0.02, -0.12);
var paperM = clay(0x8ec8f2, { rough: 0.9 });
var paper = function (axis, c, a0, a1, holes, ry, off, mat, top) {
var TOP = top || H;
var cuts = [a0, a1]; holes.forEach(function (o) { cuts.push(o[0], o[1]); }); cuts.sort(function (p, q) { return p - q; });
for (var ci = 0; ci < cuts.length - 1; ci++) {
var u0 = cuts[ci], u1 = cuts[ci + 1]; if (u1 - u0 < 0.5) continue;
var ho = holes.filter(function (o) { return o[0] <= u0 && o[1] >= u1; })[0];
(ho ? [[6, ho[2]], [ho[3], TOP]] : [[6, TOP]]).forEach(function (hr) {
if (hr[1] - hr[0] < 1) return;
var wM = (u1 - u0) * K, hM = (hr[1] - hr[0]) / 100, geo = new T.PlaneGeometry(wM, hM), uv = geo.attributes.uv;
for (var vi = 0; vi < uv.count; vi++) uv.setXY(vi, ((u0 - a0) * K + uv.getX(vi) * wM) / 1.3 * (ry === Math.PI || ry === -Math.PI / 2 ? -1 : 1), (hr[0] / 100 + uv.getY(vi) * hM) / 1.3);
var pm = new T.Mesh(geo, mat || paperM); pm.rotation.y = ry; pm.receiveShadow = true;
var mid = (u0 + u1) / 2, my = (hr[0] + hr[1]) / 200;
if (axis === 'x') pm.position.set(X(mid), my, Z(c) + off); else pm.position.set(X(c) + off, my, Z(mid));
scene.add(pm);
});
}
};
paper('x', 88, 996, 1271, [[1050, 1150, 90, 205], [1180, 1240, 90, 205]], 0, 0.004);
paper('x', 301, 996, 1271, [], Math.PI, -0.004);
paper('y', 996, 88, 301, [[171, 220, 0, 200]], Math.PI / 2, 0.004);
paper('y', 1271, 88, 301, [[140, 240, 90, 205]], -Math.PI / 2, -0.004);
var salonP = clay(0xa9cfb4, { rough: 0.9 }), parentsP = clay(0xc4b3e0, { rough: 0.9 }), bathP = clay(0x9fd3e0, { rough: 0.9 });
paper('x', 88, 397, 986, [[440, 520, 90, 205], [571, 619, 0, 200], [680, 790, 90, 205]], 0, 0.004, salonP);
paper('y', 397, 88, 501, [[106, 155, 0, 200], [395, 445, 0, 200]], Math.PI / 2, 0.004, salonP);
paper('y', 986, 88, 501, [[171, 220, 0, 200], [361, 409, 0, 200]], -Math.PI / 2, -0.004, salonP);
paper('y', 996, 311, 501, [[361, 409, 0, 200]], Math.PI / 2, 0.004, parentsP);
paper('y', 1271, 311, 501, [[370, 460, 90, 205]], -Math.PI / 2, -0.004, parentsP);
paper('x', 311, 996, 1271, [], 0, 0.004, parentsP);
paper('x', 501, 996, 1271, [[1060, 1180, 90, 205]], Math.PI, -0.004, parentsP);
paper('y', 98, 261, 496, [[330, 410, 110, 200]], Math.PI / 2, 0.004, bathP, BH);
paper('y', 387, 261, 496, [[395, 445, 0, 200]], -Math.PI / 2, -0.004, bathP, BH);
paper('x', 261, 98, 387, [], 0, 0.004, bathP, BH);
paper('x', 496, 98, 387, [], Math.PI, -0.004, bathP, BH);
var cloudM = clay(0xffffff, { rough: 0.85 });
var cloudShape = new T.Shape(), CC = [[0, 0.42, 0.42], [-0.62, 0.26, 0.3], [0.62, 0.28, 0.32], [-0.28, 0.6, 0.3], [0.3, 0.58, 0.28], [-1.0, 0.16, 0.18], [1.0, 0.16, 0.19]];
for (var ca = 0; ca <= 96; ca++) {
var th = ca / 96 * Math.PI * 2, dx = Math.cos(th), dy = Math.sin(th), best = 0;
CC.forEach(function (c) { var ox = -c[0], oy = 0.3 - c[1], b2 = ox * dx + oy * dy, cc = ox * ox + oy * oy - c[2] * c[2], disc = b2 * b2 - cc; if (disc >= 0) best = Math.max(best, -b2 + Math.sqrt(disc)); });
var px2 = dx * best, py2 = Math.max(0.3 + dy * best, 0.02) - 0.3;
if (ca === 0) cloudShape.moveTo(px2, py2); else cloudShape.lineTo(px2, py2);
}
var cloudG = new T.ExtrudeGeometry(cloudShape, { depth: 0.012, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.008, bevelSegments: 3, curveSegments: 4 });
[['x', 88, 1012, 175, 1, 0.42], ['x', 88, 1258, 140, 1, 0.34], ['y', 1271, 112, 180, -1, 0.38], ['y', 1271, 272, 150, -1, 0.34], ['x', 301, 1150, 170, -1, 0.44], ['x', 301, 1245, 190, -1, 0.3], ['y', 996, 265, 175, 1, 0.36]].forEach(function (cl) {
var cg = new T.Mesh(cloudG, cloudM); cg.scale.set(cl[5] * 0.5, cl[5] * 0.5, 1); cg.castShadow = cg.receiveShadow = true;
if (cl[0] === 'x') { cg.position.set(X(cl[2]), cl[3] / 100, Z(cl[1]) + cl[4] * 0.006); cg.rotation.y = cl[4] > 0 ? 0 : Math.PI; } else { cg.position.set(X(cl[1]) + cl[4] * 0.006, cl[3] / 100, Z(cl[2])); cg.rotation.y = cl[4] > 0 ? Math.PI / 2 : -Math.PI / 2; }
scene.add(cg);
});
var bin = function (px, py, w, d, h, col, ry) {
var bm = clay(col, { rough: 0.35, coat: 0.6 }), bg = new T.Group(); bg.position.set(X(px), 0.06, Z(py)); bg.rotation.y = ry || 0; scene.add(bg);
var bp = function (sx, sy, sz, x, y, z) { var me = new T.Mesh(new T.RoundedBoxGeometry(sx, sy, sz, 2, 0.006), bm); me.position.set(x, y, z); me.castShadow = me.receiveShadow = true; bg.add(me); };
var W = w / 100, D = d / 100, Hh = h / 100;
bp(W, 0.015, D, 0, 0.0075, 0); bp(W, Hh, 0.015, 0, Hh / 2, D / 2); bp(W, Hh, 0.015, 0, Hh / 2, -D / 2); bp(0.015, Hh, D, W / 2, Hh / 2, 0); bp(0.015, Hh, D, -W / 2, Hh / 2, 0);
var hd = new T.Mesh(new T.BoxGeometry(0.08, 0.025, 0.02), M(0x1d1d22)); hd.position.set(0, Hh - 0.045, -D / 2 - 0.004); bg.add(hd);
return bg;
};
var legoMs = {}, studG = new T.CylinderGeometry(0.0048, 0.0048, 0.0035, 12), legoG = new T.RoundedBoxGeometry(0.064, 0.023, 0.032, 2, 0.002);
var lego = function (px, py, hcm, col, ry, parent, lx, lz) {
var lm = legoMs[col] || (legoMs[col] = clay(col, { rough: 0.22, coat: 0.9 }));
var lg = new T.Group(); if (parent) { lg.position.set(lx, hcm / 100, lz); parent.add(lg); } else { lg.position.set(X(px), 0.06 + hcm / 100, Z(py)); scene.add(lg); }
lg.rotation.y = ry;
var b = new T.Mesh(legoG, lm); b.position.y = 0.0115; b.castShadow = b.receiveShadow = true; lg.add(b);
for (var sx = 0; sx < 4; sx++) for (var sz = 0; sz < 2; sz++) { var st = new T.Mesh(studG, lm); st.position.set(-0.024 + sx * 0.016, 0.0247, -0.008 + sz * 0.016); lg.add(st); }
return lg;
};
ctx.lego = lego;
var LC = [0xd9302b, 0x2a63c9, 0xf5c518, 0x2f9e44, 0xffffff, 0xff8a1f];
var b1 = bin(1082, 108, 36, 30, 26, 0x2a63c9, 0.05), b2 = bin(1118, 106, 36, 30, 26, 0xd9302b, -0.04), b3 = bin(1154, 108, 36, 30, 26, 0xf5c518, 0.06);
[[b1, 0], [b2, 1], [b3, 2]].forEach(function (bb) { for (var li = 0; li < 9; li++) lego(0, 0, 0.17 + (li % 3) * 0.025, LC[(li + bb[1]) % 6], li * 1.3, bb[0], -0.11 + (li % 3) * 0.11, -0.07 + Math.floor(li / 3) * 0.07); });
var bl = new T.Mesh(new T.SphereGeometry(0.07, 24, 16), clay(0xff8a1f, { rough: 0.4, coat: 0.6 })); bl.position.set(0.05, 0.25, 0.02); b2.add(bl);
[[1160, 215, 0xd9302b, 0.3], [1172, 232, 0x2a63c9, 1.2], [1150, 240, 0xf5c518, 2.1], [1185, 210, 0x2f9e44, 0.8], [1140, 222, 0xffffff, 1.9], [1192, 244, 0xff8a1f, 0.1], [1130, 250, 0x2a63c9, 2.6], [1178, 252, 0xd9302b, 1.5], [1200, 228, 0xf5c518, 0.5], [1146, 205, 0x2f9e44, 2.9]].forEach(function (l) { lego(l[0], l[1], 0, l[2], l[3]); });
for (var tw = 0; tw < 7; tw++) lego(1165, 226, tw * 2.3, LC[tw % 6], (tw % 2) * Math.PI / 2 + 0.2);
for (var tw2 = 0; tw2 < 4; tw2++) lego(1176 + (tw2 % 2) * 3.7, 219, Math.floor(tw2 / 2) * 2.3, LC[(tw2 + 2) % 6], 0.2);
for (var lp = 0; lp < 46; lp++) { var la = rndT() * Math.PI * 2, lr = Math.sqrt(rndT()) * 0.17, lh = Math.max(0, (1 - lr / 0.17) * 9 - 1 + rndT() * 2); var lgp = lego(1046 + Math.cos(la) * lr / K, 150 + Math.sin(la) * lr / K, lh, LC[lp % 6], rndT() * 6.3); lgp.rotation.x = (rndT() - 0.5) * (lh > 1 ? 1.2 : 0.2); lgp.rotation.z = (rndT() - 0.5) * (lh > 1 ? 1.2 : 0.2); }
var cityTex = tex(2048, 1408, function (g, w, h) {
var cs = 5, cr = function () { cs = (cs * 16807) % 2147483647; return cs / 2147483647; };
var rr = function (x, y, rw, rh, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + rw, y, x + rw, y + rh, r); g.arcTo(x + rw, y + rh, x, y + rh, r); g.arcTo(x, y + rh, x, y, r); g.arcTo(x, y, x + rw, y, r); g.closePath(); };
var font = function (px) { return '800 ' + Math.round(px) + 'px "Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif'; };
g.fillStyle = '#7cc64b'; g.fillRect(0, 0, w, h);
for (var i = 0; i < 240; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,190,0.05)' : 'rgba(20,90,20,0.05)'; g.beginPath(); g.arc(cr() * w, cr() * h, 30 + cr() * 90, 0, 6.3); g.fill(); }
for (i = 0; i < 1600; i++) { g.fillStyle = i % 3 ? 'rgba(40,110,30,0.16)' : 'rgba(220,255,170,0.18)'; g.fillRect(cr() * w, cr() * h, 3, 7); }
var RV = [];
var bz = function (p0, p1, p2, p3) { for (var k = 0; k <= 40; k++) { var t = k / 40, a = 1 - t; RV.push([a * a * a * p0[0] + 3 * a * a * t * p1[0] + 3 * a * t * t * p2[0] + t * t * t * p3[0], a * a * a * p0[1] + 3 * a * a * t * p1[1] + 3 * a * t * t * p2[1] + t * t * t * p3[1]]); } };
bz([1560, -40], [1480, 300], [1720, 520], [1610, 760]); bz([1610, 760], [1520, 980], [1700, 1180], [1640, 1450]);
var rx = function (y) { for (var k = 1; k < RV.length; k++) if (RV[k][1] >= y) { var a = RV[k - 1], b = RV[k], t = (y - a[1]) / ((b[1] - a[1]) || 1); return a[0] + (b[0] - a[0]) * t; } return RV[RV.length - 1][0]; };
var river = function (lw, col) { g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'round'; g.beginPath(); RV.forEach(function (p, k) { if (k) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.stroke(); };
river(176, '#f0dca4'); river(140, '#3f94d6'); river(96, '#58aee8');
g.setLineDash([26, 54]); river(5, 'rgba(255,255,255,0.7)'); g.setLineDash([]);
var tree = function (x, y, r, c) { g.fillStyle = 'rgba(20,60,10,0.25)'; g.beginPath(); g.arc(x + r * 0.25, y + r * 0.3, r, 0, 6.3); g.fill(); g.fillStyle = c || '#2f8a34'; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); g.fillStyle = 'rgba(160,230,90,0.55)'; g.beginPath(); g.arc(x - r * 0.28, y - r * 0.3, r * 0.55, 0, 6.3); g.fill(); g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.arc(x - r * 0.4, y - r * 0.42, r * 0.18, 0, 6.3); g.fill(); };
var ry0 = 118;
g.fillStyle = '#a7a39c'; rr(rx(ry0) - 110, ry0 - 44, 220, 88, 10); g.fill(); g.fillStyle = '#8a857e'; g.fillRect(rx(ry0) - 110, ry0 - 44, 220, 8); g.fillRect(rx(ry0) - 110, ry0 + 36, 220, 8);
g.fillStyle = '#8a6a4a'; for (var tx = 0; tx < w; tx += 26) g.fillRect(tx, ry0 - 27, 12, 54);
g.fillStyle = '#c3c7ce'; g.fillRect(0, ry0 - 18, w, 7); g.fillRect(0, ry0 + 11, w, 7);
var wagon = function (x, len, col, top) { g.fillStyle = 'rgba(0,0,0,0.22)'; rr(x + 6, ry0 - 26, len, 60, 12); g.fill(); g.fillStyle = col; rr(x, ry0 - 32, len, 60, 12); g.fill(); g.fillStyle = top; rr(x + 10, ry0 - 22, len - 20, 40, 8); g.fill(); g.fillStyle = '#2b2b30'; g.fillRect(x + len, ry0 - 6, 12, 8); };
wagon(560, 130, '#d9302b', '#ffd23f'); g.fillStyle = '#2b2b30'; g.beginPath(); g.arc(670, ry0 - 2, 12, 0, 6.3); g.fill(); g.fillStyle = '#9fd9f5'; g.fillRect(575, ry0 - 16, 30, 28);
wagon(418, 128, '#2a63c9', '#7cc3e6'); wagon(276, 128, '#2f9e44', '#f5c518');
var loop = function () { rr(230, 250, 1588, 928, 190); };
var vroad = function () { g.beginPath(); g.moveTo(820, 250); g.lineTo(820, 1178); };
var hroad = function () { g.beginPath(); g.moveTo(-20, 700); g.lineTo(w + 20, 700); };
var broad = function () { g.beginPath(); g.moveTo(520, 1178); g.lineTo(520, h + 20); };
var eroad = function () { g.beginPath(); g.moveTo(1818, 430); g.lineTo(w + 20, 430); };
var roads = [loop, vroad, hroad, broad, eroad];
g.lineCap = 'butt'; g.lineJoin = 'round';
roads.forEach(function (p) { p(); g.strokeStyle = '#dfe2e5'; g.lineWidth = 140; g.stroke(); });
roads.forEach(function (p) { p(); g.strokeStyle = '#a9adb3'; g.lineWidth = 124; g.stroke(); });
roads.forEach(function (p) { p(); g.strokeStyle = '#666b73'; g.lineWidth = 112; g.stroke(); });
g.setLineDash([38, 30]); roads.forEach(function (p) { p(); g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.stroke(); }); g.setLineDash([]);
[[820, 250], [820, 1178], [230, 700], [820, 700], [1818, 700], [520, 1178], [1818, 430]].forEach(function (j) { g.fillStyle = '#666b73'; g.fillRect(j[0] - 56, j[1] - 56, 112, 112); });
var bridge = function (y) { var x = rx(y); g.fillStyle = '#a0643a'; g.fillRect(x - 120, y - 76, 240, 14); g.fillRect(x - 120, y + 62, 240, 14); g.fillStyle = '#7a4424'; for (var k = -120; k <= 120; k += 40) { g.fillRect(x + k - 7, y - 80, 14, 22); g.fillRect(x + k - 7, y + 58, 14, 22); } };
bridge(250); bridge(700); bridge(1178);
g.fillStyle = '#dfe2e5'; g.beginPath(); g.arc(1330, 700, 160, 0, 6.3); g.fill();
g.fillStyle = '#666b73'; g.beginPath(); g.arc(1330, 700, 146, 0, 6.3); g.fill();
g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.setLineDash([30, 24]); g.beginPath(); g.arc(1330, 700, 106, 0, 6.3); g.stroke(); g.setLineDash([]);
g.fillStyle = '#dfe2e5'; g.beginPath(); g.arc(1330, 700, 70, 0, 6.3); g.fill(); g.fillStyle = '#5fb83e'; g.beginPath(); g.arc(1330, 700, 62, 0, 6.3); g.fill();
['#ff7aa8', '#ffd23f', '#ffffff', '#ff8a4c'].forEach(function (fc, k) { for (var f = 0; f < 6; f++) { var a = f / 6 * 6.28 + k * 0.4, d = 22 + k * 8; g.fillStyle = fc; g.beginPath(); g.arc(1330 + Math.cos(a) * d, 700 + Math.sin(a) * d, 6, 0, 6.3); g.fill(); } });
tree(1330, 700, 18, '#3a9a3a');
var zebra = function (x, y, vert) { g.fillStyle = '#ffffff'; for (var k = -3; k <= 3; k++) { if (vert) g.fillRect(x - 48, y + k * 20 - 6, 96, 12); else g.fillRect(x + k * 20 - 6, y - 48, 12, 96); } };
zebra(560, 700, false); zebra(1080, 700, false); zebra(820, 960, true); zebra(820, 470, true); zebra(560, 250, false); zebra(1130, 1178, false);
var tint = function (hex, f) { var n = parseInt(hex.slice(1), 16), r = n >> 16, gg = (n >> 8) & 255, bb = n & 255, m = function (v) { return Math.max(0, Math.min(255, Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)))); }; return 'rgb(' + m(r) + ',' + m(gg) + ',' + m(bb) + ')'; };
var bld = function (x, y, bw, bh, wall, roof, sign) {
var rh = bh * 0.56, ov = 12, ink = '#3a2f45', fy = y + rh - 6, fh = bh - rh + 6;
g.fillStyle = 'rgba(10,50,10,0.28)'; rr(x + 14, y + 16, bw + 6, bh + 4, 16); g.fill();
g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = ink;
g.fillStyle = wall; rr(x, fy, bw, fh, 8); g.fill(); g.stroke();
g.fillStyle = tint(wall, -0.12); g.fillRect(x + 2, fy + fh - 12, bw - 4, 10);
g.fillStyle = tint(wall, -0.25); g.fillRect(x + 2, fy + 2, bw - 4, 8);
var rx0 = x - ov, rx1 = x + bw + ov, ry1 = y + rh, inset = Math.min(bw * 0.28, rh * 0.55), ridge = y + rh * 0.42;
g.fillStyle = tint(roof, 0.18); g.beginPath(); g.moveTo(rx0, y); g.lineTo(rx1, y); g.lineTo(rx1 - inset, ridge); g.lineTo(rx0 + inset, ridge); g.closePath(); g.fill();
g.fillStyle = tint(roof, -0.05); g.beginPath(); g.moveTo(rx0, y); g.lineTo(rx0 + inset, ridge); g.lineTo(rx0, ry1); g.closePath(); g.fill();
g.beginPath(); g.moveTo(rx1, y); g.lineTo(rx1 - inset, ridge); g.lineTo(rx1, ry1); g.closePath(); g.fill();
g.fillStyle = roof; g.beginPath(); g.moveTo(rx0, ry1); g.lineTo(rx0 + inset, ridge); g.lineTo(rx1 - inset, ridge); g.lineTo(rx1, ry1); g.closePath(); g.fill();
g.save(); g.beginPath(); g.rect(rx0, y, rx1 - rx0, ry1 - y); g.clip();
g.strokeStyle = tint(roof, -0.28); g.lineWidth = 2.5;
for (var ty = ridge + 14; ty < ry1; ty += 14) { for (var tx2 = rx0 + ((ty / 14) % 2) * 9; tx2 < rx1; tx2 += 18) { g.beginPath(); g.arc(tx2, ty - 7, 9, 0.15, Math.PI - 0.15); g.stroke(); } }
g.strokeStyle = tint(roof, -0.12);
for (ty = y + 12; ty < ridge; ty += 13) { g.beginPath(); g.moveTo(rx0, ty); g.lineTo(rx1, ty); g.stroke(); }
g.restore();
g.strokeStyle = ink; g.lineWidth = 4;
g.beginPath(); g.moveTo(rx0, y); g.lineTo(rx1, y); g.lineTo(rx1, ry1); g.lineTo(rx0, ry1); g.closePath(); g.stroke();
g.beginPath(); g.moveTo(rx0, y); g.lineTo(rx0 + inset, ridge); g.lineTo(rx1 - inset, ridge); g.lineTo(rx1, y); g.moveTo(rx0, ry1); g.lineTo(rx0 + inset, ridge); g.moveTo(rx1, ry1); g.lineTo(rx1 - inset, ridge); g.stroke();
var chx = x + bw * 0.7, chy = y + rh * 0.12;
g.fillStyle = '#b5523a'; rr(chx, chy, 22, 30, 3); g.fill(); g.stroke(); g.fillStyle = '#3a2f45'; g.fillRect(chx + 4, chy + 3, 14, 6);
g.fillStyle = 'rgba(255,255,255,0.75)'; [[8, -14, 9], [18, -30, 12], [32, -50, 15]].forEach(function (sm) { g.beginPath(); g.arc(chx + 11 + sm[0], chy + sm[1], sm[2], 0, 6.3); g.fill(); });
var cols = Math.max(2, Math.round(bw / 70)), ww = Math.min(34, bw / cols * 0.42), wh = Math.min(fh * 0.42, 34), wy = fy + (fh - wh) * 0.42, dc = cols % 2 ? Math.floor(cols / 2) : -1;
var shut = ['#2a63c9', '#2f8a34', '#d9302b', '#e8a01a'][Math.floor(x + y) % 4];
for (var c = 0; c < cols; c++) {
if (c === dc) continue;
var wx = x + bw / cols * (c + 0.5) - ww / 2;
g.fillStyle = shut; rr(wx - 12, wy, 10, wh, 3); g.fill(); rr(wx + ww + 2, wy, 10, wh, 3); g.fill();
g.fillStyle = '#9fdcf7'; rr(wx, wy, ww, wh, 4); g.fill(); g.lineWidth = 3; g.stroke();
g.beginPath(); g.moveTo(wx + ww / 2, wy); g.lineTo(wx + ww / 2, wy + wh); g.moveTo(wx, wy + wh / 2); g.lineTo(wx + ww, wy + wh / 2); g.stroke();
g.fillStyle = '#8a5a34'; g.fillRect(wx - 4, wy + wh + 2, ww + 8, 7);
['#ff7aa8', '#ffd23f', '#ff5a5a'].forEach(function (fc, k) { g.fillStyle = fc; g.beginPath(); g.arc(wx + 4 + k * (ww - 8) / 2, wy + wh + 1, 4, 0, 6.3); g.fill(); });
}
var dw = Math.min(36, bw * 0.18), dh = Math.min(fh * 0.72, 52), dx = dc >= 0 ? x + bw / 2 - dw / 2 : x + bw * 0.82 - dw / 2;
g.fillStyle = tint(roof, -0.15); rr(dx, fy + fh - dh, dw, dh, [dw / 2, dw / 2, 0, 0]); g.fill(); g.lineWidth = 3; g.stroke();
g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(dx + dw * 0.75, fy + fh - dh * 0.45, 3.5, 0, 6.3); g.fill();
g.fillStyle = '#c9c2b8'; rr(dx - 6, fy + fh - 4, dw + 12, 10, 3); g.fill();
if (sign) { var fs = Math.min(fh * 0.24, bw * 0.78 / (sign[1].length * 0.66)); g.fillStyle = sign[0]; rr(x + bw * 0.1, ry1 - fs * 0.9, bw * 0.8, fs * 1.6, 9); g.fill(); g.lineWidth = 3; g.strokeStyle = ink; g.stroke(); g.fillStyle = '#ffffff'; g.font = font(fs); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sign[1], x + bw / 2, ry1 - fs * 0.9 + fs * 0.82); }
g.lineWidth = 4; g.strokeStyle = ink;
};
bld(306, 330, 250, 150, '#f5c518', '#d9302b', ['#2a63c9', 'ÉCOLE']); bld(596, 330, 150, 150, '#ffffff', '#2a63c9');
bld(306, 498, 150, 136, '#ff9e80', '#8b2b1f'); bld(484, 498, 262, 136, '#c49bff', '#5a2d8a', ['#5a2d8a', 'BOULANGERIE']);
bld(306, 774, 250, 168, '#e8553e', '#5a2d1a', ['#b3261e', 'POMPIERS']); bld(586, 774, 160, 168, '#ffffff', '#9aa3ad', ['#d9302b', 'HÔPITAL']);
g.fillStyle = '#d9302b'; g.fillRect(586 + 70, 774 + 135, 20, 4); g.fillRect(586 + 78, 774 + 127, 4, 20);
bld(894, 330, 230, 160, '#ffffff', '#2a63c9', ['#2a63c9', 'POLICE']); bld(1150, 330, 160, 160, '#ffd7a8', '#a05a2c', ['#e8a01a', 'POSTE']);
bld(1290, 868, 200, 150, '#9fd9a0', '#2f7a2a', ['#2f7a2a', 'MARCHÉ']);
g.fillStyle = '#80868e'; rr(894, 520, 420, 112, 14); g.fill();
g.strokeStyle = '#ffffff'; g.lineWidth = 5; for (var pk = 0; pk <= 6; pk++) { g.beginPath(); g.moveTo(1000 + pk * 50, 526); g.lineTo(1000 + pk * 50, 580); g.stroke(); }
g.fillStyle = '#2a63c9'; rr(910, 540, 64, 64, 12); g.fill(); g.fillStyle = '#ffffff'; g.font = font(50); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P', 942, 574);
g.fillStyle = '#8fd65a'; rr(890, 780, 380, 330, 46); g.fill();
g.strokeStyle = '#f0d9a0'; g.lineWidth = 24; g.lineCap = 'round'; g.beginPath(); g.moveTo(900, 1090); g.bezierCurveTo(1000, 980, 960, 860, 1080, 800); g.bezierCurveTo(1160, 770, 1230, 900, 1260, 960); g.stroke(); g.lineCap = 'butt';
g.fillStyle = '#5fb3e6'; g.beginPath(); g.ellipse(1120, 990, 110, 64, -0.15, 0, 6.3); g.fill(); g.strokeStyle = '#b8e4f5'; g.lineWidth = 6; g.beginPath(); g.ellipse(1120, 990, 86, 44, -0.15, 0, 6.3); g.stroke();
[[1090, 975], [1140, 1000], [1160, 970]].forEach(function (dk) { g.fillStyle = '#ffd23f'; g.beginPath(); g.ellipse(dk[0], dk[1], 10, 7, 0, 0, 6.3); g.fill(); g.beginPath(); g.arc(dk[0] + 8, dk[1] - 5, 5, 0, 6.3); g.fill(); g.fillStyle = '#ff8a1f'; g.fillRect(dk[0] + 12, dk[1] - 6, 5, 3); });
g.fillStyle = '#a0643a'; [[960, 880], [1200, 860]].forEach(function (bn) { g.fillRect(bn[0], bn[1], 44, 12); g.fillRect(bn[0], bn[1] - 10, 44, 5); });
g.fillStyle = '#2f7a2a'; rr(900, 790, 110, 40, 10); g.fill(); g.fillStyle = '#ffffff'; g.font = font(26); g.fillText('PARC', 955, 811);
g.fillStyle = '#f3dc9c'; rr(316, 980, 150, 110, 18); g.fill(); g.strokeStyle = '#c99a5c'; g.lineWidth = 8; rr(316, 980, 150, 110, 18); g.stroke();
g.fillStyle = '#e8553e'; g.beginPath(); g.arc(360, 1030, 14, 0, 6.3); g.fill(); g.fillStyle = '#2a63c9'; g.fillRect(400, 1040, 30, 16);
g.fillStyle = '#ff8a1f'; rr(510, 990, 44, 100, 10); g.fill(); g.fillStyle = '#ffd23f'; rr(518, 1000, 28, 80, 8); g.fill();
g.strokeStyle = '#6b6f78'; g.lineWidth = 6; g.beginPath(); g.moveTo(600, 1000); g.lineTo(720, 1000); g.stroke(); [620, 660, 700].forEach(function (sx) { g.beginPath(); g.moveTo(sx, 1000); g.lineTo(sx, 1060); g.stroke(); g.fillStyle = '#d9302b'; g.fillRect(sx - 12, 1060, 24, 10); });
g.fillStyle = '#9b6a3c'; rr(600, 1258, 520, 98, 14); g.fill();
for (var fr = 0; fr < 6; fr++) { g.fillStyle = '#7a5230'; g.fillRect(612, 1268 + fr * 15, 496, 6); for (var fx = 0; fx < 22; fx++) { g.fillStyle = fr % 2 ? '#6cc04a' : '#f5c518'; g.beginPath(); g.arc(624 + fx * 22 + (fr % 2) * 10, 1271 + fr * 15, 5, 0, 6.3); g.fill(); } }
bld(1180, 1250, 130, 108, '#e8553e', '#ffffff');
var car = function (x, y, a, col) { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = 'rgba(0,0,0,0.25)'; rr(-32, -16, 70, 38, 12); g.fill(); g.fillStyle = '#222'; g.fillRect(-24, -21, 14, 6); g.fillRect(12, -21, 14, 6); g.fillRect(-24, 15, 14, 6); g.fillRect(12, 15, 14, 6); g.fillStyle = col; rr(-36, -19, 72, 38, 12); g.fill(); g.fillStyle = '#bfe6f7'; rr(-8, -15, 26, 30, 6); g.fill(); g.fillStyle = 'rgba(255,255,255,0.5)'; rr(-30, -13, 16, 26, 5); g.fill(); g.fillStyle = '#fff6b0'; g.fillRect(31, -14, 4, 8); g.fillRect(31, 6, 4, 8); g.restore(); };
car(420, 672, 0, '#d9302b'); car(1120, 728, Math.PI, '#2a63c9'); car(848, 560, Math.PI / 2, '#f5c518'); car(792, 1040, -Math.PI / 2, '#2f9e44'); car(1010, 278, 0, '#ff8a1f'); car(1500, 1150, Math.PI, '#c49bff'); car(1846, 900, Math.PI / 2, '#ffffff'); car(1960, 402, Math.PI, '#e8553e'); car(492, 1290, -Math.PI / 2, '#7cc3e6');
g.save(); g.translate(rx(950), 950); g.rotate(1.75); g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(-34, -14); g.lineTo(26, -14); g.lineTo(42, 0); g.lineTo(26, 14); g.lineTo(-34, 14); g.closePath(); g.fill(); g.fillStyle = '#d9302b'; g.fillRect(-20, -8, 24, 16); g.restore();
var busy = [[150, 160, 1898, 340], [150, 610, 1898, 790], [730, 160, 910, 1268], [150, 1088, 1898, 1268], [140, 160, 320, 1268], [1728, 160, 1908, 1268], [430, 1088, 610, 1408], [1728, 340, 2048, 520], [1240, 540, 1420, 860], [296, 320, 760, 650], [296, 764, 760, 1104], [884, 320, 1324, 640], [884, 770, 1280, 1120], [1280, 858, 1500, 1028], [590, 1248, 1320, 1366], [0, 0, 2048, 170]];
for (i = 0; i < 420; i++) {
var px = 60 + cr() * (w - 120), py = 60 + cr() * (h - 120), r = 18 + cr() * 14, ok = Math.abs(px - rx(py)) > 120;
busy.forEach(function (b) { if (px > b[0] - r && px < b[2] + r && py > b[1] - r && py < b[3] + r) ok = false; });
if (ok) { tree(px, py, r, ['#2f8a34', '#3a9a3a', '#277a2e'][i % 3]); busy.push([px - r, py - r, px + r, py + r]); }
}
[[960, 960], [1010, 1060], [1240, 1060], [940, 1070], [1250, 800]].forEach(function (t) { tree(t[0], t[1], 22); });
for (i = 0; i < 160; i++) { var fx2 = 60 + cr() * (w - 120), fy2 = 60 + cr() * (h - 120), ok2 = Math.abs(fx2 - rx(fy2)) > 100; busy.forEach(function (b) { if (fx2 > b[0] && fx2 < b[2] && fy2 > b[1] && fy2 < b[3]) ok2 = false; }); if (ok2) { g.fillStyle = ['#ff7aa8', '#ffd23f', '#ffffff', '#ff8a4c'][i % 4]; g.beginPath(); g.arc(fx2, fy2, 5, 0, 6.3); g.fill(); } }
g.strokeStyle = '#2f4f9f'; g.lineWidth = 96; g.strokeRect(0, 0, w, h);
g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.setLineDash([18, 12]); rr(30, 30, w - 60, h - 60, 16); g.stroke(); g.setLineDash([]);
g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 3; g.strokeRect(49, 49, w - 98, h - 98);
});
var cityRug = new T.Mesh(new T.RoundedBoxGeometry(1.6, 0.012, 1.1, 2, 0.005), clay(0xffffff, { rough: 0.92, map: cityTex, bump: fabricBump, bs: 0.5 })); cityRug.position.set(X(1078), 0.066, Z(214)); cityRug.receiveShadow = true; scene.add(cityRug);
var mob = new T.Group(); mob.position.set(X(1110), H / 100, Z(195)); scene.add(mob); ctx.mobile = mob;
var silver = clay(0xd8dce2, { rough: 0.25, spec: 1, coat: 0.6 }), strM = M(0xf4f1ea);
var string = function (x, z, y0, y1) { var sg = new T.Mesh(new T.CylinderGeometry(0.0015, 0.0015, y0 - y1, 4), strM); sg.position.set(x, (y0 + y1) / 2, z); mob.add(sg); };
string(0, 0, 0, -0.04);
var ringM = new T.Mesh(new T.TorusGeometry(0.24, 0.008, 8, 48), silver); ringM.rotation.x = Math.PI / 2; ringM.position.y = -0.3; mob.add(ringM);
[0, 1, 2, 3].forEach(function (k) { var a = k * Math.PI / 2; var sg = new T.Mesh(new T.CylinderGeometry(0.0015, 0.0015, 0.36, 4), strM); sg.position.set(Math.cos(a) * 0.12, -0.17, Math.sin(a) * 0.12); sg.rotation.set(-Math.sin(a) * 0.75, 0, Math.cos(a) * 0.75); mob.add(sg); });
var mSun = new T.Mesh(new T.SphereGeometry(0.07, 24, 16), clay(0xffd21f, { rough: 0.55 })); mSun.position.y = -0.46; mob.add(mSun); string(0, 0, -0.3, -0.39);
for (var sp = 0; sp < 10; sp++) { var ray = new T.Mesh(new T.ConeGeometry(0.018, 0.05, 8), mSun.material); var sa = sp / 10 * Math.PI * 2; ray.position.set(Math.cos(sa) * 0.08, -0.46 + Math.sin(sa) * 0.08, 0); ray.rotation.z = sa - Math.PI / 2; mob.add(ray); }
[[0.4, 0.045, 0x2f6fd6, 0.62], [1.2, 0.05, 0x1f4fc0, 0.58], [2.0, 0.055, 0xe8692a, 0.82], [2.7, 0.04, 0x9c7e72, 0.74], [3.4, 0.022, 0xd9302b, 0.8], [4.1, 0.035, 0x6fb0e8, 0.86], [4.8, 0.028, 0x8a8a90, 0.66], [5.5, 0.025, 0x9a9aa0, 0.76]].forEach(function (pl, k) {
var x = Math.cos(pl[0]) * 0.24, z = Math.sin(pl[0]) * 0.24, py2 = -0.3 - pl[3];
string(x, z, -0.3, py2 + pl[1]);
var pm = new T.Mesh(new T.SphereGeometry(pl[1], 24, 16), clay(pl[2], { rough: 0.6 })); pm.position.set(x, py2, z); mob.add(pm);
if (k === 3) { var sr = new T.Mesh(new T.TorusGeometry(pl[1] * 1.6, pl[1] * 0.35, 4, 32), clay(0x4a3b38, { rough: 0.6 })); sr.scale.z = 0.25; sr.rotation.set(Math.PI / 2 - 0.35, 0, 0.2); sr.position.copy(pm.position); mob.add(sr); }
if (k === 2) { var bnd = new T.Mesh(new T.TorusGeometry(pl[1] * 0.92, pl[1] * 0.12, 6, 32), clay(0xffc93a, { rough: 0.6 })); bnd.rotation.x = Math.PI / 2; bnd.position.copy(pm.position); bnd.position.y += 0.012; mob.add(bnd); }
if (k === 5) { [[0.7, 0.3], [-0.5, 0.6], [0.2, -0.8]].forEach(function (d) { var ct = new T.Mesh(new T.SphereGeometry(pl[1] * 0.35, 10, 8), clay(0x2f9e44, { rough: 0.6 })); ct.position.set(x + d[0] * pl[1] * 0.8, py2 + d[1] * pl[1] * 0.8, z + Math.sqrt(Math.max(0, 1 - d[0] * d[0] - d[1] * d[1])) * pl[1] * 0.8); mob.add(ct); }); }
});
for (var ms = 0; ms < 9; ms++) { var ma = ms / 9 * Math.PI * 2 + 0.2, mr = 0.18 + (ms % 2) * 0.12, ml = 0.18 + (ms % 3) * 0.12; var msx = Math.cos(ma) * mr, msz = Math.sin(ma) * mr; string(msx, msz, -0.3, -0.3 - ml); var stm = new T.Mesh(starGeo, silver); stm.scale.setScalar(0.4); stm.position.set(msx, -0.3 - ml - 0.02, msz); stm.rotation.y = ma; mob.add(stm); }

[[1255, 325], [1255, 485]].forEach(function (n) {
cyl(n[0] + 6, n[1], 4, 5, 50, 64, clay(0x2f6fb0, { rough: 0.3, coat: 0.8 }));
cyl(n[0] + 6, n[1], 8, 11, 64, 78, clay(0xfaf0dc, { rough: 0.8, sss: 1 }));
});
var ac = new T.Group();
var acB = new T.Mesh(new RoundedBoxGeometry(0.14, 0.065, 0.055, 3, 0.012), clay(0x1c1c22, { rough: 0.3, coat: 0.8 })); acB.castShadow = true; ac.add(acB);
var acDraw = function (g, w, h, t) { g.fillStyle = '#060608'; g.fillRect(0, 0, w, h); g.font = 'bold 96px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,60,50,0.1)'; g.fillText('88:88', w / 2, h / 2 + 6); g.shadowColor = '#ff3b30'; g.shadowBlur = 16; g.fillStyle = '#ff4a3a'; g.fillText(t, w / 2, h / 2 + 6); };
var acTex = tex(320, 128, function (g, w, h) { acDraw(g, w, h, '17:00'); });
var acF = new T.Mesh(new T.PlaneGeometry(0.115, 0.045), new T.MeshBasicMaterial({ map: acTex, toneMapped: false })); acF.position.z = 0.0281; ac.add(acF);
ac.position.set(X(1248), 0.5 + 0.0925 - 0.06, Z(325)); ac.rotation.y = -Math.PI * 0.38; scene.add(ac);
var mtLeg = clay(0xf3ece0, { rough: 0.5 }), mtTopY = 74;
box(997, 415, 1033, 500, mtTopY - 3, mtTopY, oak, 0.01);
box(1033, 466, 1100, 500, mtTopY - 3, mtTopY, oak, 0.01);
[[1000, 418], [1030, 418], [1097, 469], [1097, 497], [1000, 497]].forEach(function (lg) { box(lg[0] - 1.2, lg[1] - 1.2, lg[0] + 1.2, lg[1] + 1.2, 6, mtTopY - 3, mtLeg, 0.004); });
box(997.5, 470, 1032, 499, 52, 55, mtLeg, 0.005);
box(1031, 417, 1033, 466, mtTopY - 11, mtTopY - 3, oak, 0.004);
box(1033, 466, 1098, 468, mtTopY - 11, mtTopY - 3, oak, 0.004);
box(1098, 466, 1100, 500, mtTopY - 11, mtTopY - 3, oak, 0.004);
box(997, 415, 1033, 417, mtTopY - 11, mtTopY - 3, oak, 0.004);
box(997, 425, 1011, 495, 112, 114.5, oak, 0.005);
[432, 488].forEach(function (bz) { box(997, bz - 0.8, 1006, bz + 0.8, 104, 112, mtLeg, 0.003); });
var glueG = new T.Group(); glueG.position.set(X(1005), 0.74 + 0.0125, Z(492)); glueG.rotation.set(0, 0.35, Math.PI / 2 - 0.03); scene.add(glueG);
var glueTex = tex(256, 512, function (g, w, h) {
g.fillStyle = '#1f4fa8'; g.fillRect(0, 0, w, h);
var gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.18)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
g.fillStyle = '#d42a2a'; g.fillRect(0, h - 70, w, 70); g.fillRect(0, 0, w, 34);
g.textAlign = 'center'; g.textBaseline = 'middle';
[w * 0.25, w * 0.75].forEach(function (cx) {
g.save(); g.translate(cx, h * 0.47); g.rotate(-0.12);
g.font = 'italic 900 40px "Arial Black", Arial, sans-serif'; g.lineWidth = 6; g.strokeStyle = '#ffffff'; g.fillStyle = '#d42a2a'; g.strokeText('SUPER', 0, -34); g.fillText('SUPER', 0, -34);
g.font = '900 52px "Arial Black", Arial, sans-serif'; g.strokeText('COLLE', 0, 22); g.fillText('COLLE', 0, 22);
g.restore();
g.font = '900 30px Arial, sans-serif'; g.fillStyle = '#ffffff'; g.fillText('LIQUIDE', cx, h - 35);
g.fillStyle = '#d42a2a'; g.font = 'italic 900 24px Arial, sans-serif'; g.fillText('EXTRA FORTE', cx, 17);
});
});
var glueBody = new T.CylinderGeometry(0.012, 0.012, 0.1, 32, 16), gbp = glueBody.attributes.position;
for (var gi = 0; gi < gbp.count; gi++) { var gt = (gbp.getY(gi) + 0.05) / 0.1, fl = Math.pow(Math.max(0, 1 - gt), 1.6); gbp.setX(gi, gbp.getX(gi) * (1 - 0.88 * fl)); gbp.setZ(gi, gbp.getZ(gi) * (1 + 0.55 * fl)); }
glueBody.computeVertexNormals();
var glueP = function (geo, mat, y) { var m = new T.Mesh(geo, mat); m.position.y = y; m.castShadow = true; glueG.add(m); return m; };
glueP(glueBody, clay(0xffffff, { rough: 0.3, coat: 0.8, map: glueTex }), -0.035);
var crimpM = clay(0xd42a2a, { rough: 0.35, coat: 0.6 });
glueP(new T.BoxGeometry(0.0034, 0.012, 0.0375), crimpM, -0.09);
for (var gc = 0; gc < 5; gc++) glueP(new T.BoxGeometry(0.0038, 0.0008, 0.0375), clay(0xa81c1c, { rough: 0.5 }), -0.0945 + gc * 0.0022);
var glueW = clay(0xf6f2ea, { rough: 0.35, coat: 0.4 });
glueP(new T.CylinderGeometry(0.0055, 0.0118, 0.008, 28), glueW, 0.019);
glueP(new T.CylinderGeometry(0.0062, 0.0062, 0.012, 28), glueW, 0.029);
var capG = new T.CylinderGeometry(0.0078, 0.0082, 0.02, 48, 1), cpp = capG.attributes.position;
for (var ci = 0; ci < cpp.count; ci++) { var ca = Math.atan2(cpp.getZ(ci), cpp.getX(ci)), cr = 1 + 0.07 * (Math.cos(ca * 24) > 0 ? 1 : 0); cpp.setX(ci, cpp.getX(ci) * cr); cpp.setZ(ci, cpp.getZ(ci) * cr); }
capG.computeVertexNormals();
var capM = clay(0x18181a, { rough: 0.35, coat: 0.5 });
glueP(capG, capM, 0.045);
glueP(new T.CylinderGeometry(0.0062, 0.0078, 0.004, 28), capM, 0.057);
glueP(new T.CylinderGeometry(0.0018, 0.0042, 0.04, 20), capM, 0.079);
Object.assign(glueG.userData, { size: 0.18, hy: 0, hold: 0.55, pickR: 0.09 }); ctx.keys.push({ id: 'glue', g: glueG });
box(1040, 470, 1090, 497, mtTopY, mtTopY + 0.3, clay(0x3f8f5a, { rough: 0.9 }), 0.002);
var mtWood = clay(0xe8c48a, { rough: 0.8 }), mtRed = clay(0xc8322a, { rough: 0.6 });
var mtStick = new T.BoxGeometry(0.042, 0.0024, 0.0024), mtHeadG = new T.SphereGeometry(0.0021, 8, 6);
var mtSegs = [], mtHeads = [], mtD = new T.Object3D(), mtX = new T.Vector3(1, 0, 0);
var mtSeg = function (a, b) {
var d = new T.Vector3().subVectors(b, a), L = d.length(), n = Math.max(1, Math.ceil(L / 0.044)); d.normalize();
for (var i = 0; i < n; i++) { mtD.position.copy(a).addScaledVector(d, (i + 0.5) * L / n); mtD.quaternion.setFromUnitVectors(mtX, d); mtD.scale.set(L / n / 0.042, 1, 1); mtD.updateMatrix(); mtSegs.push(mtD.matrix.clone()); }
};
var mtV = function (o, x, y, z, ry) { var v = new T.Vector3(x, y, z).applyAxisAngle(new T.Vector3(0, 1, 0), ry || 0); return v.add(o); };
var mtHouse = function (px, py, h, ry, layers, roof, sc) {
var o = new T.Vector3(X(px), h / 100, Z(py)), w = 0.05 * sc, d = 0.036 * sc, t = 0.0024;
for (var k = 0; k < layers; k++) {
var y = t / 2 + k * t;
if (k % 2 === 0) [-d, d].forEach(function (z) { mtSeg(mtV(o, -w - t, y, z, ry), mtV(o, w + t, y, z, ry)); });
else [-w, w].forEach(function (x) { mtSeg(mtV(o, x, y, -d - t, ry), mtV(o, x, y, d + t, ry)); });
}
if (!roof) return;
var top = layers * t, ridge = top + d * 0.85;
for (var xi = 0; xi <= 16; xi++) { var xr = -w - t + xi * (2 * w + 2 * t) / 16; mtSeg(mtV(o, xr, top, -d - 0.008, ry), mtV(o, xr, ridge, 0, ry)); mtSeg(mtV(o, xr, top, d + 0.008, ry), mtV(o, xr, ridge, 0, ry)); }
};
var mtTower = function (px, py, h, ry, levels, sc) {
var o = new T.Vector3(X(px), h / 100, Z(py)), H0 = 0.045 * sc;
var r = function (lv) { return (0.042 - lv * 0.007) * sc; };
for (var lv = 0; lv < levels; lv++) {
var r0 = r(lv), r1 = r(lv + 1), y0 = lv * H0, y1 = (lv + 1) * H0;
[[1, 1], [1, -1], [-1, -1], [-1, 1]].forEach(function (c, ci, arr) {
var nx = arr[(ci + 1) % 4];
mtSeg(mtV(o, c[0] * r0, y0, c[1] * r0, ry), mtV(o, c[0] * r1, y1, c[1] * r1, ry));
mtSeg(mtV(o, c[0] * r1, y1, c[1] * r1, ry), mtV(o, nx[0] * r1, y1, nx[1] * r1, ry));
mtSeg(mtV(o, c[0] * r0, y0, c[1] * r0, ry), mtV(o, nx[0] * r1, y1, nx[1] * r1, ry));
});
}
};
mtHouse(1066, 484, mtTopY + 0.3, 0.25, 12, false, 2);
mtHouse(1013, 432, mtTopY, Math.PI / 2 + 0.15, 16, true, 1.7);
mtTower(1016, 462, mtTopY, 0.4, 3, 1.8);
[[1048, 476, 0.3], [1050, 478, 1.9], [1083, 474, 2.4], [1086, 490, 0.9], [1022, 470, 1.2], [1025, 465, 2.8], [1020, 430, 0.6], [1052, 492, 2.1]].forEach(function (lm) {
var a = new T.Vector3(X(lm[0]), mtTopY / 100 + 0.0042, Z(lm[1])), b = a.clone().add(new T.Vector3(Math.cos(lm[2]) * 0.042, 0, Math.sin(lm[2]) * 0.042));
mtSeg(a, b); mtHeads.push(b.clone());
});
var mtBox = cb(1028, 480, 5.5, 3.6, mtTopY, mtTopY + 1.6, clay(0xf2b63c, { rough: 0.5 }), 0.002, 0.5);
cb(1028, 480, 5.6, 3.7, mtTopY + 1.2, mtTopY + 1.65, clay(0xc8322a, { rough: 0.5 }), 0.001, 0.5);
var mtTw = cb(1046, 488, 9, 0.5, mtTopY, mtTopY + 0.4, clay(0xb8bcc4, { rough: 0.2, coat: 1 }), 0.001, 0.3);
var mtLampG = new T.Group(); mtLampG.position.set(X(1020), mtTopY / 100, Z(492)); scene.add(mtLampG);
var mtLampM = clay(0x2b2b30, { rough: 0.35, coat: 0.6 });
var mtLB = new T.Mesh(new T.CylinderGeometry(0.05, 0.055, 0.02, 24), mtLampM); mtLB.position.y = 0.01; mtLB.castShadow = true; mtLampG.add(mtLB);
var mtLR = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, 0.3, 10), mtLampM); mtLR.position.set(0.04, 0.16, -0.03); mtLR.rotation.set(0.2, 0, -0.35); mtLR.castShadow = true; mtLampG.add(mtLR);
var mtRing = new T.Mesh(new T.TorusGeometry(0.06, 0.008, 10, 32), mtLampM); mtRing.position.set(0.11, 0.3, -0.07); mtRing.rotation.set(-1.0, 0.3, 0); mtLampG.add(mtRing);
var mtGlass = new T.Mesh(new T.CircleGeometry(0.056, 32), new T.MeshStandardMaterial({ color: 0xdff2ff, transparent: true, opacity: 0.25, roughness: 0.05 })); mtGlass.position.copy(mtRing.position); mtGlass.rotation.copy(mtRing.rotation); mtGlass.userData.noCollide = true; mtLampG.add(mtGlass);
var mtIM = new T.InstancedMesh(mtStick, mtWood, mtSegs.length); mtSegs.forEach(function (m, i) { mtIM.setMatrixAt(i, m); }); mtIM.castShadow = true; mtIM.receiveShadow = true; mtIM.userData.noCollide = true; scene.add(mtIM);
var mtHM = new T.InstancedMesh(mtHeadG, mtRed, mtHeads.length); mtHeads.forEach(function (v, i) { mtD.position.copy(v); mtD.quaternion.identity(); mtD.scale.set(1.3, 1, 1); mtD.updateMatrix(); mtHM.setMatrixAt(i, mtD.matrix); }); mtHM.userData.noCollide = true; scene.add(mtHM);
cyl(1100, 400, 50, 50, 6, 7.2, clay(0xd6efe6, { rough: 0.95, fine: 0.03 }), 48);

var blobTex = tex(64, 64, function (g, w, h) {
var im = g.createImageData(w, h);
for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) {
var qx = Math.max(Math.abs((i + 0.5) / w * 2 - 1) - 0.4, 0), qy = Math.max(Math.abs((j + 0.5) / h * 2 - 1) - 0.4, 0), a = Math.max(0, 1 - Math.sqrt(qx * qx + qy * qy) / 0.6), o = (j * w + i) * 4;
im.data[o] = im.data[o + 1] = im.data[o + 2] = 255; im.data[o + 3] = Math.round(a * a * (3 - 2 * a) * 255);
}
g.putImageData(im, 0, 0);
}, true);
var BLOBS = [
[598, 321, 95, 194, 0, 0.55], [500, 321, 88, 88, 0, 0.45, 9.2], [460, 440, 52, 52, 0, 0.45], [520, 440, 52, 52, 0, 0.45], [580, 440, 52, 52, 0, 0.45],
[855, 100, 60, 60, 0, 0.5], [407, 321, 56, 232, 0, 0.5], [785, 308, 116, 206, 0, 0.4, 8.2],
[727, 267, 56, 56, 0, 0.4, 8.2], [727, 308, 56, 56, 0, 0.4, 8.2], [727, 349, 56, 56, 0, 0.4, 8.2], [843, 267, 56, 56, 0, 0.4, 8.2], [843, 308, 56, 56, 0, 0.4, 8.2], [843, 349, 56, 56, 0, 0.4, 8.2], [785, 225, 56, 56, 0, 0.4], [785, 391, 56, 56, 0, 0.4],
[514.5, 479, 436, 92, 0, 0.5], [511, 575, 396, 76, 0, 0.45], [658, 573, 118, 92, 0, 0.5],
[922.5, 108, 158, 68, 0, 0.55], [765, 98, 236, 50, 0, 0.5], [969.5, 290, 58, 196, 0, 0.35], [1005, 263, 46, 102, 0, 0.5], [1090, 322, 165, 52, 0, 0.5],
[1255, 325, 48, 46, 0, 0.5], [1255, 485, 48, 46, 0, 0.5], [1224, 164, 136, 192, 0, 0.5], [1218, 405, 146, 200, 0, 0.5],
[1035, 115, 96, 62, 0, 0.5], [1082, 108, 44, 38, 0.05, 0.5], [1118, 106, 44, 38, -0.04, 0.5], [1154, 108, 44, 38, 0.06, 0.5],
[1223.5, 283, 140, 62, 0, 0.35], [1085, 293, 146, 36, 0, 0.5], [950, 470, 70, 82, 0.4, 0.55, 7.4], [805, 478, 50, 50, 0, 0.5], [640, 240, 40, 40, 0, 0.45], [1015, 457, 72, 156, 0, 0.5], [1066, 483, 125, 68, 0, 0.5], [1052, 444, 50, 50, 0, 0.45]
];
var bPos = [], bUv = [], bCol = [], bIdx = [];
BLOBS.forEach(function (b, i) {
var cx = X(b[0]), cz = Z(b[1]), hw = b[2] / 200, hd = b[3] / 200, c = Math.cos(b[4]), s = Math.sin(b[4]), y = (b[6] || 6.2) / 100;
[[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) { var lx = q[0] * hw, lz = q[1] * hd; bPos.push(cx + lx * c + lz * s, y, cz - lx * s + lz * c); bUv.push((q[0] + 1) / 2, (q[1] + 1) / 2); bCol.push(0.08, 0.05, 0.03, b[5]); });
bIdx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2);
});
var blobGeo = new T.BufferGeometry();
blobGeo.setAttribute('position', new T.Float32BufferAttribute(bPos, 3));
blobGeo.setAttribute('normal', new T.Float32BufferAttribute(bPos.map(function (v, k) { return k % 3 === 1 ? 1 : 0; }), 3));
blobGeo.setAttribute('uv', new T.Float32BufferAttribute(bUv, 2));
blobGeo.setAttribute('color', new T.Float32BufferAttribute(bCol, 4));
blobGeo.setIndex(bIdx);
var blobs = new T.Mesh(blobGeo, new T.MeshBasicMaterial({ map: blobTex, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
blobs.renderOrder = 1; blobs.raycast = function () {}; scene.add(blobs);
sun.position.copy(SUNDIR).multiplyScalar(-14);
sun.color.set(0xffd29a);
sun.intensity = 3.8;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -15; sun.shadow.camera.right = 15;
sun.shadow.camera.top = 13; sun.shadow.camera.bottom = -13;
sun.shadow.camera.far = 45;
sun.shadow.camera.updateProjectionMatrix();
hemi.intensity = 0.55;
roof.traverse(function (o) { o.layers.set(1); });
sun.shadow.camera.layers.enable(1); sun.shadow.camera.layers.enable(2);
camera.layers.enable(2);
camera.layers.disable(1);
ctx.camera = camera;
scene.traverse(function (o) { if (o.material === glassMat) o.castShadow = false; });


renderer.localClippingEnabled = true;
var ceilM = matte(WALLIN);
box(387, 78, 1281, 511, 232, 240, ceilM, 0.01);
box(387, 506, 779, 604, 232, 240, ceilM, 0.01);
box(88, 251, 392, 506, 232, 240, ceilM, 0.01);
box(270, 92, 392, 251, 232, 240, ceilM, 0.01);
cutPlane.constant = 100;
caps.visible = false;
hemi.intensity = 0.85;
scene.environmentIntensity = 0.6;
sun.intensity = 5.2;
sun.color.set(0xff8a42);
hemi.color.set(0xe6c7a6); hemi.groundColor.set(0xa8643c);
sun.shadow.intensity = 1;
sun.shadow.radius = 3;
sun.shadow.mapSize.set(4096, 4096);
ctx.dispose = function () {
scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
Object.keys(mats).forEach(function (k) { mats[k].dispose(); });
};
return ctx;
}
