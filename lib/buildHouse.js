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
var k = hex + ':' + JSON.stringify(opts, function (kk, v) { return (v && v.isTexture) ? v.uuid : v; });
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
var box = function (x1, y1, x2, y2, h1, h2, mat, r) {
var w = (x2 - x1) * K, d = (y2 - y1) * K, h = (h2 - h1) / 100;
var rad = Math.max(0.001, Math.min(r == null ? 0.006 : Math.min(r, 0.008), w / 2 - 0.001, d / 2 - 0.001, h / 2 - 0.001));
var m = new T.Mesh(new T.RoundedBoxGeometry(w, h, d, 6, rad), M(mat));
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
var m = new T.Mesh(new T.RoundedBoxGeometry(w / 100, (h2 - h1) / 100, d / 100, 6, Math.max(0.001, Math.min(r == null ? 0.006 : Math.min(r, 0.008), w / 200 - 0.001, d / 200 - 0.001, (h2 - h1) / 200 - 0.001))), M(mat));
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

var GRASS = 0x5f8a3e, EARTH = 0xb8612e, EARTH2 = 0x8f4522, WALL = 0xe6ddcf, WALLIN = 0xf2efe9;
var WOOD = 0xd58e4e, KIDS = 0x9aaab4, PARENTS = 0xb3aab8, KITCHEN = 0xe4dccb, STONE = 0xa29a90;
var DOOR = 0xc0693a, DOORIN = 0xf3e3c6, SOFA = 0x6e2a33, SOFA2 = 0x5a222a, TVUNIT = 0x5c2222, TABLE = 0x6e4226;
var ROOF = 0xa9452f, ROOF2 = 0x8c3424, SHUT = 0x4f9a8c, WHITE = 0xfaf3e6;
var wallMat = clay(WALL, { rough: 0.75, spec: 0.3, rim: 0.07, lump: 0.02, fine: 0.012, tint: 0.07 });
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
[[40, 0, 1330, 159], [40, 159, 93, 650], [93, 159, 280, 256], [378, 159, 1330, 650], [93, 501, 378, 650]].forEach(function (r) { slab(r); });
group = roof;
group = scene;
box(93, 159, 378, 501, GB, -280, earth2, 0.02);

var caveStone = clay(STONE, { rough: 0.8, lump: 0.06, fine: 0.012, tint: 0.25, spec: 0.2 });
box(93, 256, 378, 501, -280, -268, clay(0x8f8780, { rough: 0.8, pat: 2, lump: 0.03 }), 0.02);
box(93, 256, 103, 501, -268, -3, caveStone, 0.02);
box(368, 256, 378, 501, -268, -3, caveStone, 0.02);
box(103, 491, 368, 501, -268, -3, caveStone, 0.02);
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
[[200, 455], [250, 460]].forEach(function (p) {
var br = cyl(p[0], p[1], 26, 26, -268, -195, clay(0x9a5b2e, { rough: 0.6, lump: 0.04 }), 28);
br.scale.set(1, 1, 1);
cyl(p[0], p[1], 29, 29, -258, -252, 0x5b5b60); cyl(p[0], p[1], 29, 29, -212, -206, 0x5b5b60);
cyl(p[0], p[1], 31, 31, -235, -228, clay(0x9a5b2e, { rough: 0.6 }));
});
cb(320, 440, 50, 40, -268, -228, 0xc99a5c, 0.02, 0.2);
cb(318, 438, 40, 34, -228, -196, 0xd8ad70, 0.02, -0.15);
cb(160, 300, 60, 40, -268, -238, 0xc99a5c, 0.02);
ball(230, 380, -52, 6, clay(0xfff2c0, { rough: 0.4 }));
cyl(230, 380, 0.5, 0.5, -46, -20, 0x333333, 6);

box(280, 102, 392, 159, -2, 6, clay(0xffffff, { rough: 0.7, spec: 0.35, pat: 1 }), 0.02);
box(270, 102, 280, 256, -268, 240, wallMat, 0.02);
box(376, 159, 380, 256, -268, 6, matte(WALLIN), 0.004);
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
box(318, si ? 162 + si * STR : 159, 375, 162 + (si + 1) * STR + 1.5, stop - 4.5, stop, stairM, 0.01);
box(318, 162 + si * STR + 0.5, 375, 162 + si * STR + 1.5, stop, stop + SRISE * 100 - 4.5, matte(0xeeebe6), 0.004);
}
var runM = (SN - 1) * STR * K, dropM = (SN - 1) * SRISE, sAng = Math.atan2(dropM, runM), sLen = Math.hypot(runM, dropM) + 0.3;
[318.6, 374.9].forEach(function (sx) {
var str = new T.Mesh(new T.BoxGeometry(0.035, 0.28, sLen), stairM);
str.position.set(X(sx), 0.06 - dropM / 2 - 0.12, Z(162) + runM / 2); str.rotation.x = sAng; put(str);
});
var railM = clay(0x2b2b2b, { rough: 0.35, spec: 0.8 });
var hr = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, sLen - 0.2, 12), oak);
hr.rotation.x = Math.PI / 2 + sAng; hr.position.set(X(372.5), 0.06 - dropM / 2 + 0.78, Z(162) + runM / 2); put(hr);
for (var bi = 1; bi < SN - 1; bi += 4) {
var by = 162 + (bi + 0.5) * STR, bt = 6 - (bi + 1) * SRISE * 100 + 78 + STR * K * 100 * Math.tan(sAng) * 0.5;
cb(374.2, by, 2.4, 1.2, bt - 7, bt - 1.5, railM, 0.004);
}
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
transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
vertexShader: 'attribute float aT; varying float vT; varying vec3 vN; varying vec3 vV; void main() { vT = aT; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }',
fragmentShader: 'varying float vT; varying vec3 vN; varying vec3 vV; void main() { float f = abs(dot(normalize(vN), normalize(vV))); float a = 0.14 * pow(1.0 - vT, 1.8) * smoothstep(0.0, 0.15, vT) * f * f; gl_FragColor = vec4(1.0, 0.55, 0.22, a); }'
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
var bm = new T.Mesh(g, beamMat); bm.renderOrder = 10; bm.frustumCulled = false; scene.add(bm);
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
B(o[0] - 3, o[0] + 0.6, c1 - 1.5, c2 + 1.5, o[2], o[3] + 3, frameMat, 0.01);
B(o[1] - 0.6, o[1] + 3, c1 - 1.5, c2 + 1.5, o[2], o[3] + 3, frameMat, 0.01);
B(o[0] - 3, o[1] + 3, c1 - 1.7, c2 + 1.7, o[3] - 0.6, o[3] + 5, frameMat, 0.01);
if (o[2] > 0) {
var inS = ext < 0 ? 1 : -1, face = ext < 0 ? c2 : c1;
var wl = new T.SpotLight(0xffb27a, 5, 8, 1.15, 1, 1.4);
var wy = (o[2] + o[3]) / 200, wm = (o[0] + o[1]) / 2;
if (axis === 'x') { wl.position.set(X(wm), wy + 0.3, Z(face) - inS * 0.4); wl.target.position.set(X(wm), 0, Z(face) + inS * 2.2); }
else { wl.position.set(X(face) - inS * 0.4, wy + 0.3, Z(wm)); wl.target.position.set(X(face) + inS * 2.2, 0, Z(wm)); }
if (o[1] - o[0] >= 90) { group.add(wl); group.add(wl.target); }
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
wall('x', 78, 88, 387, 996, H, [[440, 520, 90, 205], [571, 619, 0, 200], [680, 790, 90, 205], [1050, 1150, 90, 205], [1180, 1240, 90, 205]], -1, true);
wall('y', 1271, 1281, 78, 511, H, [[140, 240, 90, 205], [370, 460, 90, 205]], 1);
wall('x', 501, 511, 774, 1281, H, [[840, 930, 90, 205], [1060, 1180, 90, 205]], 1);
wall('y', 387, 397, 506, 604, KH, [], 0);
wall('x', 594, 604, 387, 779, KH, [[505, 565, 115, 200]], 1);
wall('y', 769, 779, 506, 604, KH, [], 0);
wall('y', 387, 397, 78, 511, H, [[106, 155, 0, 200], [395, 445, 0, 200]], 0, true);
wall('y', 986, 996, 78, 511, H, [[171, 220, 0, 200], [361, 409, 0, 200]], 0);
wall('x', 301, 311, 996, 1276, H, [], 0);
var SK = matte(0xfaf0dc);
box(397, 88, 986, 91, 6, 16, SK, 0.005); box(397, 88, 400, 501, 6, 16, SK, 0.005);
box(983, 88, 986, 501, 6, 16, SK, 0.005); box(779, 498, 986, 501, 6, 16, SK, 0.005);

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
var tub = pbox(108, 432, 262, 492, 6, 58, clay(0xfbfbf8, { rough: 0.15, coat: 1, sss: 0.4 }), 0.12, 0.0, 0.04);
var water = new T.Mesh(new T.RoundedBoxGeometry(140 * K, 0.01, 48 * K, 4, 0.004), new T.MeshPhysicalMaterial({ color: 0x8fd3e8, roughness: 0.02, transmission: 0, transparent: true, opacity: 0.75, clearcoat: 1 }));
water.position.set(X(185), 0.55, Z(462)); bathG.add(water);
box(118, 438, 252, 486, 30, 56.5, clay(0xe8f2f4, { rough: 0.15, coat: 1 }), 0.1);
cyl(114, 462, 1.5, 1.5, 58, 75, clay(0x2b2b2b, { rough: 0.35, spec: 0.8 }), 16);
cb(119, 462, 12, 3, 72, 75, clay(0x2b2b2b, { rough: 0.35, spec: 0.8 }), 0.01);
var mat2 = new T.Mesh(puffGeo(70 * K, 0.02, 28 * K, 0.008, 0.6, 0.02), clay(0xe4e0d8, { rough: 0.95, bump: rugBump, bs: 3 })); mat2.position.set(X(185), 0.075, Z(418)); bathG.add(mat2);
box(140, 264, 232, 298, 48, 82, oak, 0.01);
[[141, 185.6], [186.4, 231]].forEach(function (d) { box(d[0], 298, d[1], 299.2, 49, 81, matte(0xeeebe6), 0.006); cb((d[0] + d[1]) / 2, 300, 14, 1.4, 76, 77.5, clay(0x2b2b2b, { rough: 0.35, spec: 0.8 }), 0.004); });
box(138, 263, 234, 301, 82, 85, clay(0xf4f3f0, { rough: 0.3 }), 0.01);
var basin = new T.Mesh(new T.SphereGeometry(0.2, 48, 24, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), clay(0xffffff, { rough: 0.1, coat: 1 })); basin.material.side = T.DoubleSide; basin.scale.set(1, 0.6, 0.8); basin.position.set(X(186), 0.98, Z(283)); bathG.add(basin);
cyl(186, 266, 1.6, 1.6, 86, 112, clay(0x2b2b2b, { rough: 0.35, spec: 0.8 }), 16); cb(186, 271, 3, 12, 108, 111, clay(0x2b2b2b, { rough: 0.35, spec: 0.8 }), 0.008);
var mirror = new T.Mesh(new T.CircleGeometry(0.34, 64), new T.MeshPhysicalMaterial({ color: 0xcfe6f0, roughness: 0.08, metalness: 0.35, clearcoat: 1, emissive: 0x9cc4d6, emissiveIntensity: 0.25 })); mirror.position.set(X(186), 1.6, Z(264.6)); bathG.add(mirror);
var mfr = new T.Mesh(new T.TorusGeometry(0.34, 0.015, 12, 64), clay(0x2b2b2b, { rough: 0.35, spec: 0.8 })); mfr.position.set(X(186), 1.6, Z(264.8)); bathG.add(mfr);
cyl(150, 285, 3, 2.6, 86, 96, clay(0x7cc3e6, { rough: 0.3, coat: 0.6 })); cyl(149, 285, 0.4, 0.4, 92, 106, 0xff7aa8, 6); cyl(151.5, 286, 0.4, 0.4, 92, 105, 0x5cb83a, 6);
cb(222, 288, 8, 6, 86, 89, clay(0xffe0f0, { rough: 0.4, sss: 0.9 }), 0.012);
[[110, 0xff8a3a], [118, 0x4f9a8c], [126, 0xfaf3e6]].forEach(function (b2) { cyl(b2[0], 268, 2.8, 2.8, 120, 136, clay(b2[1], { rough: 0.25, coat: 0.8 })); cyl(b2[0], 268, 1, 1, 136, 140, 0x2b2b30, 10); });
box(104, 263, 134, 274, 117, 120, clay(0xffffff, { rough: 0.3, coat: 0.6 }), 0.01);
var wc = new T.Group();
var wcM = clay(0xffffff, { rough: 0.12, coat: 1 });
var bowl = new T.Mesh(new T.CylinderGeometry(0.19, 0.14, 0.38, 48), wcM); bowl.scale.set(1, 1, 1.3); bowl.position.set(0, 0.25, 0.08); wc.add(bowl);
var seat = new T.Mesh(new T.TorusGeometry(0.15, 0.035, 16, 48), wcM); seat.rotation.x = Math.PI / 2; seat.scale.set(1, 1.3, 1); seat.position.set(0, 0.45, 0.08); wc.add(seat);
var lid = new T.Mesh(new T.CylinderGeometry(0.19, 0.19, 0.03, 48), clay(0xf6f6f2, { rough: 0.15, coat: 1 })); lid.scale.set(1, 1, 1.3); lid.position.set(0, 0.48, 0.08); wc.add(lid);
var cistern = new T.Mesh(new T.RoundedBoxGeometry(0.42, 0.42, 0.17, 6, 0.05), wcM); cistern.position.set(0, 0.6, -0.16); wc.add(cistern);
var btn = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.01, 24), clay(0x2b2b2b, { rough: 0.35, spec: 0.8 })); btn.position.set(0, 0.815, -0.16); wc.add(btn);
wc.traverse(function (o) { o.castShadow = true; o.receiveShadow = true; });
wc.position.set(X(300), 0.06, Z(282)); bathG.add(wc);
var tr = new T.Mesh(new T.CylinderGeometry(0.055, 0.055, 0.1, 32), clay(0xffffff, { rough: 0.8, sss: 1 })); tr.rotation.z = Math.PI / 2; tr.position.set(X(330), 0.7, Z(266)); bathG.add(tr);
for (var tbar = 0; tbar < 6; tbar++) { var rb = new T.Mesh(new T.CapsuleGeometry(0.012, 0.5, 6, 12), clay(0x2b2b2b, { rough: 0.35, spec: 0.8 })); rb.rotation.x = Math.PI / 2; rb.position.set(X(102), 0.35 + tbar * 0.12, Z(352)); bathG.add(rb); }
[[0.62, 0xff9ec2], [0.86, 0xfaf3e6]].forEach(function (tw) { var twl = new T.Mesh(puffGeo(0.05, 0.42, 0.46, 0.02, 0.0, 0.4), clay(tw[1], { rough: 0.95, bump: fabricBump, bs: 2.5, sss: 0.8 })); twl.position.set(X(102) + 0.04, tw[0], Z(352)); bathG.add(twl); });
cyl(372, 480, 10, 8, 6, 30, clay(0xfaf3e6, { rough: 0.3, coat: 0.6 }), 48);
for (var fn = 0; fn < 14; fn++) {
var fa = fn / 14 * Math.PI * 2;
var fleaf = new T.Mesh(new T.CapsuleGeometry(0.025, 0.36, 6, 12), clay(0x4fae3f, { rough: 0.5, sss: 0.8 }));
fleaf.scale.set(1, 1, 0.3); fleaf.position.set(X(372) + Math.cos(fa) * 0.14, 0.52, Z(480) + Math.sin(fa) * 0.14);
fleaf.rotation.set(Math.sin(fa) * 0.9, 0, -Math.cos(fa) * 0.9); fleaf.castShadow = true; bathG.add(fleaf);
}
group = scene;
doorLeaf(387, 445, 50, '-x', DOORIN, '-y');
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
postIt.position.set(X(407), 0.55 + 0.3, Z(272)); scene.add(postIt);
[[397, 262], [397, 380], [416, 262], [416, 380]].forEach(function (p) { cyl(p[0], p[1], 1.4, 1, 6, 12, 0x3a1a1a, 8); });
var tvG = new T.Group();
var tvBody = new T.Mesh(new T.RoundedBoxGeometry(0.06, 0.72, 1.24, 3, 0.02), clay(0x22232b, { rough: 0.3, coat: 0.8 }));
tvBody.castShadow = true; tvG.add(tvBody);
var scr = new T.Mesh(new T.PlaneGeometry(1.16, 0.65), new T.MeshPhysicalMaterial({ color: 0x0b0b0d, roughness: 0.15, clearcoat: 1 }));
scr.rotation.y = Math.PI / 2; scr.position.x = 0.031; tvG.add(scr);
tvG.position.set(X(406), 0.55 + 0.04 + 0.36, Z(321)); scene.add(tvG);
cb(406, 321, 10, 24, 55, 59, 0x22232b, 0.01);
cb(413, 321, 7, 70, 55, 61, clay(0x2b2b30, { rough: 0.4 }), 0.02);
cb(405, 270, 16, 12, 55, 62, clay(0xf1f1ee, { rough: 0.3, coat: 0.6 }), 0.02);
cyl(406, 373, 4.5, 3.5, 55, 64, clay(0xe9d9c2, { rough: 0.5 }));
[[0, 0, 74], [3, 2, 78], [-3, 1, 77], [1, -3, 80]].forEach(function (lf) { ball(406 + lf[0], 373 + lf[1], lf[2], 4, clay(0x4fae3f, { rough: 0.6 })); });
box(397, 268, 409, 374, 160, 163, 0x7a4a2a, 0.01);
var bookCols = [0xd9473a, 0x2f6fb0, 0xf2b63c, 0x4f9a8c, 0x8c3a8c, 0xf5e9d6, 0xe07a3a];
for (var bk = 0; bk < 9; bk++) cb(403, 276 + bk * 3.2, 14, 3.8, 163, 163 + 16 + (bk % 3) * 3, bookCols[bk % 7], 0.005);
cb(403, 330, 3, 20, 163, 185, 0x2b2b30, 0.01); cb(404.5, 330, 1, 15, 166, 182, clay(0xf3c25e, { rough: 0.6 }), 0.003);
cb(403, 360, 10, 10, 163, 170, clay(0xd9774a, { rough: 0.5 })); ball(403, 360, 176, 6, 0x5cb83a);

var rug = new T.Mesh(new T.RoundedBoxGeometry(115 * K, 0.03, 160 * K, 6, 0.012), clay(0xf1eee8, { rough: 0.98, spec: 0.15, bump: rugBump, bs: 2.5 }));
rug.position.set(X(505), 0.075, Z(321)); rug.receiveShadow = true; scene.add(rug);
for (var fr2 = 0; fr2 < 34; fr2++) { [264, 378].forEach(function (fy) { var t3 = cb(450 + fr2 * 3.3, fy + (fy > 300 ? 2.5 : -2.5), 0.9, 6, 6.4, 7.2, clay(0xe6e1d8, { rough: 0.95 }), 0.003); t3.rotation.y = (rndT() - 0.5) * 0.4; }); }


cyl(640, 240, 14, 16, 6, 9, clay(0x2b2b30, { rough: 0.35 }));
var arc = new T.Mesh(new T.TorusGeometry(0.8, 0.012, 10, 64, Math.PI * 0.56), clay(0xd8b040, { rough: 0.25, coat: 1, spec: 1 }));
arc.scale.set(1, 1.55, 1);
arc.rotation.set(0, Math.PI * 0.25, 0); arc.position.set(X(640) - 0.8 * Math.cos(Math.PI * 0.25), 0.09, Z(240) + 0.8 * Math.sin(Math.PI * 0.25)); put(arc);
var shade = new T.Mesh(new T.CylinderGeometry(0.1, 0.22, 0.2, 32, 1, true), clay(0xfaf0dc, { rough: 0.8, sss: 1 }));
shade.material.side = T.DoubleSide;
var lampTip = new T.Vector3(); arc.updateMatrixWorld(); lampTip.set(0.8 * Math.cos(Math.PI * 0.56), 0.8 * Math.sin(Math.PI * 0.56), 0).applyMatrix4(arc.matrixWorld);
shade.position.copy(lampTip).add(new T.Vector3(0, -0.12, 0)); put(shade);
cyl(440, 470, 16, 13, 6, 36, clay(0xc9955a, { rough: 0.8, lump: 0.04, fine: 0.04 }));

ctx.drawers = [];
var trayM = matte(0xe2d6c2);
var drawer = function (face, f0, f1, z0, z1, p0, depth, fm, knob) {
var g = new T.Group(); scene.add(g); var prev = group; group = g;
var alongX = face === 'S' || face === 'N', sgn = face === 'S' || face === 'E' ? 1 : -1;
var bx = function (a0, a1, b0, b1, h0, h1) { return alongX ? box(a0, b0, a1, b1, h0, h1, trayM, 0.003) : box(b0, a0, b1, a1, h0, h1, trayM, 0.003); };
if (alongX) box(f0, p0, f1, p0 + 1, z0, z1, fm, 0.006); else box(p0, f0, p0 + 1, f1, z0, z1, fm, 0.006);
var kn = knob();
var b0 = sgn > 0 ? p0 - depth : p0 + 1, b1 = sgn > 0 ? p0 : p0 + 1 + depth, t0 = z0 + 1, t1 = z1 - 2;
bx(f0 + 1, f1 - 1, b0, b1, t0, t0 + 0.8);
bx(f0 + 1, f0 + 1.8, b0, b1, t0, t1); bx(f1 - 1.8, f1 - 1, b0, b1, t0, t1);
if (sgn > 0) bx(f0 + 1, f1 - 1, b0, b0 + 0.8, t0, t1); else bx(f0 + 1, f1 - 1, b1 - 0.8, b1, t0, t1);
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
var chest = function (x1, y1, x2, y2, h, rows, cols, face, fronts) {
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
(function (hm, zm, hl) { drawer(face, f0, f1, z0, z1, p0, (alongX ? y2 - y1 : x2 - x1) - 3, fm, function () { if (alongX) return cb(hm, kp, hl, 1.2, zm - 0.8, zm + 0.8, knobM, 0.004); return cb(kp, hm, 1.2, hl, zm - 0.8, zm + 0.8, knobM, 0.004); }); })(hm, zm, hl);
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
drawer('S', d[0], d[1], z[0], z[1], 124, 30, white, function () { return cb((d[0] + d[1]) / 2, 126.4, 14, 1.6, z[1] - 6, z[1] - 4.5, handleM, 0.004); });
});
});
chest(700, 86, 830, 108, 78, 2, 3, 'S', white);
shell(394, 258, 420, 384, 12, 55, 'E');
var tvKnob = clay(0xe0b040, { rough: 0.3, coat: 1 }), tvFront = matte(0xeeebe6);
[[262, 300], [302, 342], [342, 380]].forEach(function (d) { drawer('E', d[0], d[1], 16, 51, 420, 23, tvFront, function () { return ball(422, (d[0] + d[1]) / 2, 34, 1.6, tvKnob); }); });
chest(994, 236, 1016, 290, 92, 4, 1, 'E', function (r) { return matte([0xa9c1cf, 0xf2c9c4, 0xf3e0a8, 0xb9d3c0][r]); });
chest(1045, 309, 1135, 334, 86, 3, 2, 'S', white);
cyl(1065, 321, 5, 5, 86, 110, clay(0xe9e4dc, { rough: 0.4, coat: 0.5 }), 24); ball(1065, 321, 118, 9, clay(0xf6efe3, { rough: 0.8, sss: 1 }));
[[1100, 0xd9c6a8], [1112, 0x8aa6b6], [1120, 0xc9a37c]].forEach(function (bk, i) { box(bk[0], 312, bk[0] + 6 + i, 330, 86, 89 + i * 1.5, clay(bk[1], { rough: 0.6 }), 0.004); });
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
var a = n * 2.39996, L = 0.55 + (n % 4) * 0.13, sc = 0.75 + (n % 3) * 0.18;
var out = new T.Vector3(Math.cos(a), 0, Math.sin(a));
var p0 = new T.Vector3(out.x * 0.03, 0.37, out.z * 0.03);
var p2 = new T.Vector3(out.x * L * 0.55, 0.37 + L * 0.95, out.z * L * 0.55);
var p1 = new T.Vector3(out.x * L * 0.1, 0.37 + L * 0.8, out.z * L * 0.1);
var curve = new T.QuadraticBezierCurve3(p0, p1, p2);
add(new T.Mesh(new T.TubeGeometry(curve, 16, 0.009, 6, false), stemM));
var dir = curve.getTangent(1).clone().multiplyScalar(0.3).add(out).add(new T.Vector3(0, -0.35, 0)).normalize();
var zN = up.clone().sub(dir.clone().multiplyScalar(up.dot(dir))).normalize(), xN = new T.Vector3().crossVectors(dir, zN);
var leaf = add(new T.Mesh(lg, leafM));
leaf.matrixAutoUpdate = false;
leaf.matrix.makeBasis(xN, dir, zN).scale(new T.Vector3(sc, sc, sc));
leaf.matrix.setPosition(p2.clone().sub(dir.clone().multiplyScalar(0.03 * sc)));
}
};
monstera(805, 478);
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
var spr = function (draw, w, h) { var cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d')); var tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; var sp = new T.Sprite(new T.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, fog: false })); sp.raycast = function () {}; kgp.add(sp); return sp; };
var eyeDraw = function (sd) { return function (g) {
var h = g.createRadialGradient(64, 68, 10, 64, 68, 62); h.addColorStop(0, 'rgba(255,240,170,0.35)'); h.addColorStop(1, 'rgba(255,240,170,0)');
g.fillStyle = h; g.fillRect(0, 0, 128, 128);
g.save(); g.beginPath(); g.moveTo(0, 46 - sd * 16); g.lineTo(128, 46 + sd * 16); g.lineTo(128, 128); g.lineTo(0, 128); g.closePath(); g.clip();
g.shadowColor = 'rgba(255,235,150,0.9)'; g.shadowBlur = 10; g.fillStyle = '#fffbe8';
g.beginPath(); g.ellipse(64, 68, 42, 30, 0, 0, Math.PI * 2); g.fill(); g.restore();
}; };
var eyes = [-1, 1].map(function (sd) { var e = spr(eyeDraw(sd), 128, 128); e.position.set(sd * 0.05, 0.21, -0.29); e.scale.set(0.09, 0.09, 1); e.material.opacity = 0; e.userData.sd = sd; return e; });
var grr = [0, 1, 2, 3].map(function (n) { return spr(function (g) {
g.font = '700 46px "Marker Felt", "Chalkboard SE", "Comic Sans MS", cursive'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
['g', 'r', 'r'].forEach(function (ch, k) { g.save(); g.translate(36 + k * 28, 34 + (k === 1 ? -3 : 2)); g.rotate((k - 1) * 0.12 + (n % 2 ? 0.05 : -0.05)); g.lineWidth = 7; g.strokeStyle = 'rgba(30,20,15,0.55)'; g.strokeText(ch, 0, 0); g.fillStyle = '#fff'; g.fillText(ch, 0, 0); g.restore(); });
}, 128, 64); });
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
[[962, 252, 0xd9473a], [962, 258, 0x2f6fb0], [962, 264, 0xf2b63c]].forEach(function (b5, i) { box(958, b5[1] - 2.6, 978, b5[1] + 2.6, 40, 40 + 22 - i * 2, b5[2], 0.005); });
cyl(970, 300, 6, 6, 40, 56, clay(0xbfe6ef, { rough: 0.05, coat: 1 }), 32); ball(970, 300, 48, 4, clay(0xf2b63c, { rough: 0.4 }));
cyl(968, 325, 5, 4, 85, 95, clay(0xf3e3c6, { rough: 0.4 }), 32); ball(968, 325, 101, 5.5, clay(0x5cb83a, { rough: 0.5, lump: 0.08 }));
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
box(725, 228, 845, 388, 6, 8, clay(0xf1eee8, { rough: 0.98, spec: 0.15, bump: rugBump, bs: 2.5 }), 0.02);



box(392, 457, 637, 501, 6, 100, clay(0xfdf6dc, { rough: 0.5 }), 0.03);
box(390, 453, 639, 503, 100, 106, clay(0xd9a86a, { rough: 0.35, coat: 0.6 }), 0.02);

cb(410, 478, 22, 26, 106, 140, clay(0xd9473a, { rough: 0.3, coat: 0.8 }), 0.03);
cyl(414, 470, 3.5, 3, 106, 114, clay(0xfaf3e6, { rough: 0.3 }));
box(600, 465, 630, 492, 106, 108, oak, 0.01);
ball(612, 478, 112, 4, clay(0x9ccf3a, { rough: 0.4 })); ball(620, 474, 112, 3.5, clay(0xf2d13a, { rough: 0.4 }));

shell(397, 558, 625, 594, 6, 86, 'N');
box(398.2, 559.2, 623.8, 592.8, 44, 45.2, matte(0xa7b2a2), 0.004);
var kitM = matte(0xa7b2a2), kitH = clay(0x2b2b2b, { rough: 0.35, spec: 0.8 });
box(397, 558, 625, 559.2, 6, 12, kitM, 0.003); box(397, 558, 625, 559.2, 82, 86, kitM, 0.003);
box(397, 558, 399, 559.2, 12, 82, kitM, 0.003); box(622.5, 558, 625, 559.2, 12, 82, kitM, 0.003);
for (var ks = 1; ks < 6; ks++) box(399 + ks * 37.5 - 2, 558, 399 + ks * 37.5, 559.2, 12, 82, kitM, 0.003);
for (var dk = 0; dk < 6; dk++) (function (dx2, dk) {
var mk = function () { box(dx2, 556.5, dx2 + 35.5, 558, 12, 82, kitM, 0.01); return dk === 0 ? cb(dx2 + 17.75, 556, 10, 1.5, 74, 76, kitH, 0.005) : cb(dk % 2 ? dx2 + 33 : dx2 + 2.5, 556, 1.5, 1.5, 56, 76, kitH, 0.005); };
if (dk === 0) mk(); else cabDoor(dk % 2 ? dx2 : dx2 + 35.5, 557, dk % 2 ? 1 : -1, 'N', mk, dx2 + 17.75, 0.5, 1.55);
})(399 + dk * 37.5, dk);
box(395, 555, 627, 596, 86, 92, clay(0xf3ead8, { rough: 0.3, coat: 0.6 }), 0.015);
box(404, 565, 434, 592, 92, 93, clay(0x1d1d22, { rough: 0.15, coat: 1 }), 0.01);
box(400, 554, 438, 557, 14, 84, clay(0x2a2a30, { rough: 0.3, coat: 0.8 }), 0.01);
box(404, 553, 434, 554.5, 22, 62, clay(0x1a1d26, { rough: 0.05, coat: 1 }), 0.006);
cb(419, 552, 30, 2, 64, 66.5, clay(0xcfd6dd, { rough: 0.15, spec: 1 }), 0.008);
var ovenTex = tex(256, 96, function (g, w, h) { g.fillStyle = '#07120c'; g.fillRect(0, 0, w, h); g.fillStyle = '#5dff9a'; g.font = 'bold 68px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('15:00', w / 2, h / 2 + 4); });
var ovenClock = new T.Mesh(new T.PlaneGeometry(0.11, 0.04), new T.MeshBasicMaterial({ map: ovenTex, toneMapped: false }));
ovenClock.rotation.y = Math.PI; ovenClock.position.set(X(419), 0.76, Z(553.8)); scene.add(ovenClock);
[408, 430].forEach(function (kx) { var kn = cyl(kx, 553, 1.4, 1.4, 74, 78, clay(0xcfd6dd, { rough: 0.2, spec: 1 }), 24); kn.rotation.x = Math.PI / 2; kn.position.set(X(kx), 0.76, Z(552.5)); });
[[412, 572], [426, 572], [412, 585], [426, 585]].forEach(function (b4) { var r4 = new T.Mesh(new T.TorusGeometry(0.035, 0.004, 6, 24), M(0x55555c)); r4.rotation.x = Math.PI / 2; r4.position.set(X(b4[0]), 0.935, Z(b4[1])); scene.add(r4); });
cyl(412, 572, 9, 8.5, 93, 106, clay(0xe8553e, { rough: 0.3, coat: 0.8 })); cyl(412, 572, 9.5, 9.5, 106, 108, clay(0xe8553e, { rough: 0.3 })); ball(412, 572, 109, 2, 0x2b2b30);
box(518, 562, 552, 592, 89, 92.5, clay(0xcfd6dd, { rough: 0.2, spec: 1 }), 0.02);
box(522, 566, 548, 588, 86, 92.6, clay(0x9fb7c8, { rough: 0.15, spec: 1 }), 0.02);
cyl(535, 591, 1.6, 1.6, 92, 122, clay(0xcfd6dd, { rough: 0.15, spec: 1 }), 12);
cb(535, 586, 3, 12, 118, 122, clay(0xcfd6dd, { rough: 0.15, spec: 1 }), 0.01);
box(626, 548, 690, 598, 6, 190, clay(0xfdfcf7, { rough: 0.35, coat: 0.7 }), 0.07);
box(625, 546.5, 691, 548, 132, 133.5, clay(0xdedad0, { rough: 0.4 }), 0.003);
cb(684, 546, 2.5, 2.5, 140, 175, clay(0xb9bcc2, { rough: 0.2, spec: 1 }), 0.01); cb(684, 546, 2.5, 2.5, 80, 120, clay(0xb9bcc2, { rough: 0.2, spec: 1 }), 0.01);
[[640, 0xe8553e], [652, 0xf2b63c], [662, 0x2f6fb0]].forEach(function (mg, i) { cb(mg[0], 546.5, 6, 1, 150 + i * 6, 156 + i * 6, mg[1], 0.004); });
box(397, 582, 500, 594, 150, 215, clay(0xf3ead8, { rough: 0.45 }), 0.02);
box(570, 582, 625, 594, 150, 215, clay(0xf3ead8, { rough: 0.45 }), 0.02);
var pine = oak;
var stPv = new T.Group(); stPv.position.set(X(705), 0, Z(584)); scene.add(stPv);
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
pa.setY(i, pa.getY(i) * (1 + 3.2 * puff));
var pinch = 1 - 0.07 * (1 - puff);
pa.setX(i, pa.getX(i) * pinch); pa.setZ(i, pa.getZ(i) * pinch);
}
g.computeVertexNormals();
return g;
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
var base = add(new T.Mesh(puffGeo(W + 0.05, 0.2, L + 0.05, 0.05, 0.0, 0.03), linen(o.frame)));
base.position.y = 0.06 + 0.06 + 0.1;
[[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) { var lg = add(new T.Mesh(new T.CylinderGeometry(0.025, 0.018, 0.08, 24), oak)); lg.position.set(c[0] * (W / 2 - 0.05), 0.1, c[1] * (L / 2 - 0.05)); });
var mt = add(new T.Mesh(puffGeo(W, 0.18, L, 0.07, 0.12, 0.05), clay(0xfffaf0, { rough: 0.75, sss: 0.6, bump: fabricBump, bs: 0.8 })));
mt.position.y = 0.32 + 0.09;
var top = 0.32 + 0.18 + 0.025;
var duv = add(new T.Mesh(drapeGeo(W + 0.02, L, o.drop, top, o.headGap, 0.008), clay(0xffffff, { rough: 0.85, sss: 0.7, map: o.duvetTex, bump: fabricBump, bs: 1.2, lump: 0.02 })));
duv.material.side = T.DoubleSide;
var fold = add(new T.Mesh(new T.CapsuleGeometry(0.035, W - 0.02, 8, 24), clay(o.fold, { rough: 0.8, sss: 0.7, bump: fabricBump, bs: 1.2 })));
fold.rotation.z = Math.PI / 2; fold.position.set(0, top + 0.02, -L / 2 + o.headGap + 0.02);
o.pillows.forEach(function (pp) {
var pl = add(new T.Mesh(bedPillow(pp[1], 0.36), clay(pp[2], { rough: 0.8, sss: 0.7, bump: fabricBump, bs: 1.0 })));
pl.position.set(pp[0], top + 0.07, -L / 2 + 0.22); pl.rotation.set(-0.35, 0, pp[3] || 0);
});
if (o.cushion) { var cu = add(new T.Mesh(bedPillow(0.32, 0.26), clay(o.cushion, { rough: 0.75, bump: fabricBump, bs: 1.4 }))); cu.position.set(0.05, top + 0.12, -L / 2 + 0.36); cu.rotation.set(-0.9, 0.2, 0.1); }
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
pillows: [[0, 0.62, 0xffffff, 0.05]], cushion: 0xff9a3c, throwTex: stripes('#2f6fb0', '#ffffff', 10) });
bed({ cx: 1218, cy: 405, W: 1.85, L: 1.32, head: 'E', frame: 0xd8d2c8, hb: 0xd8d2c8, hbDark: 0xa89f92, hbH: 1.15, style: 'arch', duvetTex: null, fold: 0xfaf3e6, drop: 0.26, headGap: 0.44,
pillows: [[-0.42, 0.66, 0xffffff, 0.04], [0.42, 0.66, 0xffffff, -0.04]], cushion: 0xf2b63c, throwTex: stripes('#f3e2c4', '#e8d0a8', 14) });

box(1010, 100, 1060, 130, 6, 45, clay(0xe8553e, { rough: 0.5 }), 0.04);
ball(1110, 250, 20, 14, clay(0x2f6fb0, { rough: 0.35, coat: 0.8 }));
cb(1222, 178, 25, 18, 55.5, 56.7, clay(0x2b2b33, { rough: 0.25, coat: 1 }), 0.008, 0.35);
var tabTex = tex(256, 180, function (g, w, h) { var gr2 = g.createLinearGradient(0, 0, w, h); gr2.addColorStop(0, '#7fd0ff'); gr2.addColorStop(1, '#c49bff'); g.fillStyle = gr2; g.fillRect(0, 0, w, h); [['#ffd23f', 50, 60], ['#ff7aa8', 128, 60], ['#5cb83a', 206, 60], ['#ff8a4c', 50, 130], ['#ffffff', 128, 130], ['#2f6fb0', 206, 130]].forEach(function (ic) { g.fillStyle = ic[0]; g.beginPath(); g.roundRect ? g.roundRect(ic[1] - 26, ic[2] - 26, 52, 52, 14) : g.rect(ic[1] - 26, ic[2] - 26, 52, 52); g.fill(); }); });
var tabS = new T.Mesh(new T.PlaneGeometry(0.22, 0.155), new T.MeshBasicMaterial({ map: tabTex, toneMapped: false })); tabS.rotation.set(-Math.PI / 2, 0, 0.35); tabS.position.set(X(1222), 0.5675, Z(178)); scene.add(tabS);
var bearM = clay(0xb5793e, { rough: 0.9, bump: fabricBump, bs: 2, lump: 0.05 });
ball(1252, 118, 75, 11, bearM); ball(1252, 118, 93, 8, bearM); ball(1246, 116, 100, 3.2, bearM); ball(1258, 116, 100, 3.2, bearM);
ball(1246, 124, 69, 4, bearM); ball(1258, 124, 69, 4, bearM); ball(1252, 124, 91, 3.2, clay(0xe8c49a, { rough: 0.8 })); ball(1252, 126, 92, 1.2, 0x2b2b30);
ball(1249, 124, 95, 0.9, 0x2b2b30); ball(1255, 124, 95, 0.9, 0x2b2b30);
box(1185, 268, 1262, 298, 58, 62, clay(0xffffff, { rough: 0.5 }), 0.015);
[[1188, 271], [1259, 271], [1188, 295], [1259, 295]].forEach(function (l) { cyl(l[0], l[1], 1.6, 1.6, 6, 58, oak, 12); });
cyl(1245, 282, 3.5, 3.5, 62, 72, clay(0xff7aa8, { rough: 0.4, coat: 0.6 }));
[[0, 0xd9473a], [1.3, 0xf2b63c], [-1.3, 0x2f6fb0], [0.6, 0x5cb83a]].forEach(function (cr) { cyl(1245 + cr[0], 282 + cr[0] * 0.5, 0.5, 0.5, 70, 80, cr[1], 8); });
var drawTex = tex(256, 180, function (g, w, h) { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(200, 40, 24, 0, 6.3); g.fill(); g.fillStyle = '#d9473a'; g.fillRect(60, 90, 70, 60); g.fillStyle = '#8c3a8c'; g.beginPath(); g.moveTo(50, 92); g.lineTo(95, 50); g.lineTo(140, 92); g.fill(); g.strokeStyle = '#5cb83a'; g.lineWidth = 8; g.beginPath(); g.moveTo(0, 160); g.lineTo(w, 160); g.stroke(); });
var drw = new T.Mesh(new T.PlaneGeometry(0.21, 0.15), new T.MeshStandardMaterial({ map: drawTex, roughness: 0.9 })); drw.rotation.set(-Math.PI / 2, 0, 0.15); drw.position.set(X(1212), 0.625, Z(283)); scene.add(drw);
cb(1222, 255, 30, 28, 30, 34, clay(0xffd23f, { rough: 0.5 }), 0.02);
[[1212, 246], [1232, 246], [1212, 264], [1232, 264]].forEach(function (l) { cyl(l[0], l[1], 1.4, 1.4, 6, 30, 0xffd23f, 10); });
cb(1222, 244, 30, 3, 34, 56, clay(0xffd23f, { rough: 0.5 }), 0.015);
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
box(1020, 285, 1100, 301, 6, 90, clay(0xffffff, { rough: 0.5 }), 0.02);
[30, 60].forEach(function (hs) { box(1021, 286, 1099, 300, hs - 1.5, hs, clay(0xf2e6d4, { rough: 0.5 }), 0.005); for (var kb = 0; kb < 10; kb++) box(1024 + kb * 7.4, 287, 1029.5 + kb * 7.4, 299, hs, hs + 18 + (kb % 3) * 3, clay([0xff7aa8, 0xffd23f, 0x7cc3e6, 0x5cb83a, 0xff8a4c][kb % 5], { rough: 0.5 }), 0.004); });
ball(1090, 293, 98, 7, clay(0xffffff, { rough: 0.6 }));
cb(1060, 260, 12, 12, 6, 18, 0xf2b63c, 0.02); cb(1066, 262, 12, 12, 18, 30, 0x5cb83a, 0.02, 0.4); cb(1062, 258, 12, 12, 30, 42, 0xe8553e, 0.02, -0.3);
var paperM = clay(0x8ec8f2, { rough: 0.9 });
var paper = function (axis, c, a0, a1, holes, ry, off) {
var cuts = [a0, a1]; holes.forEach(function (o) { cuts.push(o[0], o[1]); }); cuts.sort(function (p, q) { return p - q; });
for (var ci = 0; ci < cuts.length - 1; ci++) {
var u0 = cuts[ci], u1 = cuts[ci + 1]; if (u1 - u0 < 0.5) continue;
var ho = holes.filter(function (o) { return o[0] <= u0 && o[1] >= u1; })[0];
(ho ? [[6, ho[2]], [ho[3], H]] : [[6, H]]).forEach(function (hr) {
if (hr[1] - hr[0] < 1) return;
var wM = (u1 - u0) * K, hM = (hr[1] - hr[0]) / 100, geo = new T.PlaneGeometry(wM, hM), uv = geo.attributes.uv;
for (var vi = 0; vi < uv.count; vi++) uv.setXY(vi, ((u0 - a0) * K + uv.getX(vi) * wM) / 1.3 * (ry === Math.PI || ry === -Math.PI / 2 ? -1 : 1), (hr[0] / 100 + uv.getY(vi) * hM) / 1.3);
var pm = new T.Mesh(geo, paperM); pm.rotation.y = ry; pm.receiveShadow = true;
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
var LC = [0xd9302b, 0x2a63c9, 0xf5c518, 0x2f9e44, 0xffffff, 0xff8a1f];
var b1 = bin(1082, 108, 36, 30, 26, 0x2a63c9, 0.05), b2 = bin(1118, 106, 36, 30, 26, 0xd9302b, -0.04), b3 = bin(1154, 108, 36, 30, 26, 0xf5c518, 0.06);
[[b1, 0], [b2, 1], [b3, 2]].forEach(function (bb) { for (var li = 0; li < 9; li++) lego(0, 0, 0.17 + (li % 3) * 0.025, LC[(li + bb[1]) % 6], li * 1.3, bb[0], -0.11 + (li % 3) * 0.11, -0.07 + Math.floor(li / 3) * 0.07); });
var bl = new T.Mesh(new T.SphereGeometry(0.07, 24, 16), clay(0xff8a1f, { rough: 0.4, coat: 0.6 })); bl.position.set(0.05, 0.25, 0.02); b2.add(bl);
[[1160, 215, 0xd9302b, 0.3], [1172, 232, 0x2a63c9, 1.2], [1150, 240, 0xf5c518, 2.1], [1185, 210, 0x2f9e44, 0.8], [1140, 222, 0xffffff, 1.9], [1192, 244, 0xff8a1f, 0.1], [1130, 250, 0x2a63c9, 2.6], [1178, 252, 0xd9302b, 1.5], [1200, 228, 0xf5c518, 0.5], [1146, 205, 0x2f9e44, 2.9]].forEach(function (l) { lego(l[0], l[1], 0, l[2], l[3]); });
for (var tw = 0; tw < 7; tw++) lego(1165, 226, tw * 2.3, LC[tw % 6], (tw % 2) * Math.PI / 2 + 0.2);
for (var tw2 = 0; tw2 < 4; tw2++) lego(1176 + (tw2 % 2) * 3.7, 219, Math.floor(tw2 / 2) * 2.3, LC[(tw2 + 2) % 6], 0.2);
for (var lp = 0; lp < 46; lp++) { var la = rndT() * Math.PI * 2, lr = Math.sqrt(rndT()) * 0.17, lh = Math.max(0, (1 - lr / 0.17) * 9 - 1 + rndT() * 2); var lgp = lego(1046 + Math.cos(la) * lr / K, 150 + Math.sin(la) * lr / K, lh, LC[lp % 6], rndT() * 6.3); lgp.rotation.x = (rndT() - 0.5) * (lh > 1 ? 1.2 : 0.2); lgp.rotation.z = (rndT() - 0.5) * (lh > 1 ? 1.2 : 0.2); }
var cityTex = tex(2048, 1408, function (g, w, h) {
g.fillStyle = '#62bd3f'; g.fillRect(0, 0, w, h);
for (var gn = 0; gn < 900; gn++) { g.fillStyle = gn % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,60,0,0.06)'; g.fillRect(rndT() * w, rndT() * h, 4, 4); }
var RW = 112, rd = function (x, y, rw, rh) { g.fillStyle = '#7d8086'; g.fillRect(x, y, rw, rh); g.fillStyle = '#d8d8d8'; if (rw > rh) { g.fillRect(x, y, rw, 6); g.fillRect(x, y + rh - 6, rw, 6); } else { g.fillRect(x, y, 6, rh); g.fillRect(x + rw - 6, y, 6, rh); } };
var dash = function (x0, y0, x1, y1) { g.strokeStyle = '#ffffff'; g.lineWidth = 7; g.setLineDash([34, 26]); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]); };
rd(90, 300, 1868, RW); rd(90, 1000, 1868, RW); rd(300, 90, RW, 1228); rd(1280, 90, RW, 1228); rd(760, 300, RW, 812);
dash(90, 356, 1958, 356); dash(90, 1056, 1958, 1056); dash(356, 90, 356, 1318); dash(1336, 90, 1336, 300); dash(1336, 412, 1336, 560); dash(1336, 860, 1336, 1318); dash(816, 412, 816, 1000);
g.fillStyle = '#7d8086'; g.beginPath(); g.arc(1336, 710, 170, 0, 6.3); g.fill(); g.fillStyle = '#d8d8d8'; g.beginPath(); g.arc(1336, 710, 170, 0, 6.3); g.lineWidth = 6; g.strokeStyle = '#d8d8d8'; g.stroke();
g.fillStyle = '#62bd3f'; g.beginPath(); g.arc(1336, 710, 78, 0, 6.3); g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.setLineDash([24, 20]); g.beginPath(); g.arc(1336, 710, 124, 0, 6.3); g.stroke(); g.setLineDash([]);
g.fillStyle = '#3e8f2e'; g.beginPath(); g.arc(1336, 710, 40, 0, 6.3); g.fill();
var zebra = function (x, y, vert) { g.fillStyle = '#ffffff'; for (var zi = 0; zi < 6; zi++) { if (vert) g.fillRect(x + zi * 18, y, 10, 60); else g.fillRect(x, y + zi * 18, 60, 10); } };
zebra(306, 440, false); zebra(1286, 440, false); zebra(560, 306, true); zebra(1500, 1006, true); zebra(766, 860, false);
var bld = function (x, y, bw, bh, wall, roof, sign) {
g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x + 8, y + 10, bw, bh);
g.fillStyle = wall; g.fillRect(x, y + bh * 0.32, bw, bh * 0.68);
g.fillStyle = roof; g.beginPath(); g.moveTo(x - 12, y + bh * 0.36); g.lineTo(x + bw / 2, y); g.lineTo(x + bw + 12, y + bh * 0.36); g.closePath(); g.fill();
g.fillStyle = '#9fd9f5'; for (var wx = 0; wx < 3; wx++) g.fillRect(x + bw * (0.12 + wx * 0.3), y + bh * 0.46, bw * 0.16, bh * 0.16);
g.strokeStyle = '#ffffff'; g.lineWidth = 3; for (var wy = 0; wy < 3; wy++) g.strokeRect(x + bw * (0.12 + wy * 0.3), y + bh * 0.46, bw * 0.16, bh * 0.16);
g.fillStyle = '#6b3a1f'; g.fillRect(x + bw * 0.42, y + bh * 0.72, bw * 0.16, bh * 0.28);
if (sign) { g.fillStyle = sign[0]; g.fillRect(x + bw * 0.15, y + bh * 0.33, bw * 0.7, bh * 0.1); g.fillStyle = '#ffffff'; g.font = '700 ' + Math.round(bh * 0.08) + 'px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sign[1], x + bw / 2, y + bh * 0.385); }
};
bld(470, 470, 230, 200, '#f5c518', '#d9302b', ['#2a63c9', 'ÉCOLE']); bld(940, 480, 250, 180, '#ffffff', '#2a63c9', ['#2a63c9', 'POLICE']); bld(1480, 120, 260, 160, '#ff8a1f', '#8b2b1f'); bld(470, 1150, 230, 160, '#e8553e', '#5a2d1a', ['#d9302b', 'POMPIERS']);
bld(1500, 1150, 220, 160, '#f5c518', '#d9302b'); bld(940, 1160, 220, 150, '#c49bff', '#2f6fb0', ['#5a2d8a', 'BOULANGERIE']); bld(100, 480, 170, 190, '#ffffff', '#d9302b'); bld(1480, 470, 200, 180, '#ffd7a8', '#a05a2c'); bld(500, 110, 220, 160, '#9fd9a0', '#2f7a2a', ['#2f7a2a', 'PARC']);
g.fillStyle = '#7cc3e6'; g.beginPath(); g.ellipse(1760, 760, 150, 95, 0.2, 0, 6.3); g.fill(); g.strokeStyle = '#b8e4f5'; g.lineWidth = 8; g.beginPath(); g.ellipse(1760, 760, 120, 70, 0.2, 0, 6.3); g.stroke();
for (var pk = 0; pk < 6; pk++) { g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.strokeRect(940 + pk * 52, 740, 52, 90); }
for (var tt = 0; tt < 70; tt++) { var tx2 = 40 + rndT() * (w - 80), ty2 = 40 + rndT() * (h - 80), ok = true;
[[90, 290, 1958, 422], [90, 990, 1958, 1122], [290, 90, 422, 1318], [1270, 90, 1402, 1318], [750, 290, 882, 1122], [1156, 530, 1516, 890], [440, 100, 1760, 690], [440, 1130, 1760, 1330], [1600, 650, 1920, 870]].forEach(function (r) { if (tx2 > r[0] - 20 && tx2 < r[2] + 20 && ty2 > r[1] - 20 && ty2 < r[3] + 20) ok = false; });
if (!ok) continue; g.fillStyle = 'rgba(0,0,0,0.18)'; g.beginPath(); g.arc(tx2 + 6, ty2 + 7, 24, 0, 6.3); g.fill(); g.fillStyle = '#2f7a2a'; g.beginPath(); g.arc(tx2, ty2, 24, 0, 6.3); g.fill(); g.fillStyle = '#45a83a'; g.beginPath(); g.arc(tx2 - 6, ty2 - 6, 14, 0, 6.3); g.fill(); }
g.strokeStyle = '#3d8a2a'; g.lineWidth = 26; g.strokeRect(13, 13, w - 26, h - 26);
});
var cityRug = new T.Mesh(new T.RoundedBoxGeometry(1.6, 0.012, 1.1, 2, 0.005), clay(0xffffff, { rough: 0.95, map: cityTex, bump: fabricBump, bs: 0.6 })); cityRug.position.set(X(1078), 0.066, Z(214)); cityRug.receiveShadow = true; scene.add(cityRug);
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

[[1255, 320], [1255, 490]].forEach(function (n) {
cb(n[0], n[1], 30, 22, 6, 50, oak, 0.03);
cyl(n[0] + 6, n[1], 4, 5, 50, 64, clay(0x2f6fb0, { rough: 0.3, coat: 0.8 }));
cyl(n[0] + 6, n[1], 8, 11, 64, 78, clay(0xfaf0dc, { rough: 0.8, sss: 1 }));
});
var ac = new T.Group();
var acB = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 0.045, 48), clay(0xe8553e, { rough: 0.3, coat: 0.8 })); acB.rotation.x = Math.PI / 2; acB.castShadow = true; ac.add(acB);
var acF = new T.Mesh(new T.CircleGeometry(0.052, 48), new T.MeshStandardMaterial({ map: clockFace('#fffaf0', '#2b2b30'), roughness: 0.4 })); acF.position.z = 0.0231; ac.add(acF);
[-1, 1].forEach(function (sd) { var bell = new T.Mesh(new T.SphereGeometry(0.025, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), clay(0xd8b040, { rough: 0.2, coat: 1 })); bell.position.set(sd * 0.035, 0.055, 0); bell.rotation.z = -sd * 0.5; ac.add(bell); var lg2 = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, 0.03, 8), M(0x2b2b30)); lg2.position.set(sd * 0.035, -0.065, 0); ac.add(lg2); });
ac.position.set(X(1248), 0.5 + 0.085, Z(320)); ac.rotation.y = Math.PI * 0.62; scene.add(ac);
box(1000, 440, 1030, 500, 6, 200, oak, 0.03);
box(1030, 441, 1031.5, 470, 12, 195, clay(0xd9c09a, { rough: 0.5 }), 0.005);
cyl(1100, 400, 50, 50, 6, 7.2, clay(0xd6efe6, { rough: 0.95, fine: 0.03 }), 48);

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
