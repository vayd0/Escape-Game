const bufs = new Map<string, Promise<AudioBuffer | null>>();
let ctx: AudioContext | null = null;
let master: GainNode | null = null;

const ac = () => {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.ratio.value = 8;
    master.connect(comp).connect(ctx.destination);
    ctx.addEventListener("statechange", () => {
      if (ctx!.state !== "running") return;
      master!.gain.cancelScheduledValues(ctx!.currentTime);
      master!.gain.setValueAtTime(0, ctx!.currentTime);
      master!.gain.linearRampToValueAtTime(0.8, ctx!.currentTime + 1.5);
    });
    const wake = () => ctx!.state === "suspended" && !paused && ctx!.resume();
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
  }
  return ctx;
};

const load = (name: string) => {
  let p = bufs.get(name);
  if (!p) {
    p = fetch(`/sons/${name}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())).then((b) => ac()!.decodeAudioData(b)).catch(() => null);
    bufs.set(name, p);
  }
  return p;
};

let paused = false;

export const vols = { music: 1, sfx: 1, voice: 1 };
if (typeof window !== "undefined") Object.assign(vols, JSON.parse(localStorage.getItem("vols") ?? "{}"));
export const saveVols = () => localStorage.setItem("vols", JSON.stringify(vols));

export function sfx(name: string, vol = 1, rate = 1, lp = 0, dur = 0) {
  const c = ac();
  if (!c || paused) return;
  load(name).then((b) => {
    if (!b || paused) return;
    const s = c.createBufferSource(), g = c.createGain();
    s.buffer = b;
    s.playbackRate.value = rate;
    g.gain.value = vol * vols.sfx;
    const end = () => {
      if (!dur) return;
      const t = c.currentTime, f = Math.min(0.25, dur * 0.3);
      g.gain.setValueAtTime(vol * vols.sfx, t + dur - f);
      g.gain.linearRampToValueAtTime(0, t + dur);
      s.stop(t + dur + 0.05);
    };
    if (lp) {
      const f = c.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = lp;
      s.connect(f).connect(g).connect(master!);
    } else s.connect(g).connect(master!);
    s.start();
    end();
  });
}

const uiAudio = new Map<string, HTMLAudioElement>();
export function uiSfx(name: string, vol = 1) {
  if (typeof window === "undefined") return;
  let a = uiAudio.get(name);
  if (!a) { a = new Audio(`/sons/${name}.mp3`); a.preload = "auto"; uiAudio.set(name, a); }
  const c = a.cloneNode() as HTMLAudioElement;
  c.volume = Math.min(1, vol * vols.sfx);
  c.play().catch(() => undefined);
}

let noiseBuf: AudioBuffer | null = null;
function burst(c: AudioContext, at: number, len: number, type: BiquadFilterType, freq: number, q: number, vol: number) {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at;
  n.buffer = noiseBuf;
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol * vols.sfx, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  n.connect(f).connect(g).connect(master!);
  n.start(t, Math.random() * 0.5);
  n.stop(t + len + 0.02);
}
function ping(c: AudioContext, at: number, freq: number, len: number, vol: number) {
  const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
  o.type = "triangle";
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol * vols.sfx, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + len + 0.02);
}
export function doorSfx(kind: "ferme" | "verrouillee" | "deverrouille", vol = 1) {
  const c = ac();
  if (!c || paused) return;
  if (kind === "ferme") {
    burst(c, 0, 0.22, "lowpass", 220, 0.7, 1.2 * vol);
    burst(c, 0, 0.08, "bandpass", 900, 1.5, 0.35 * vol);
    burst(c, 0.045, 0.03, "bandpass", 3200, 6, 0.5 * vol);
    ping(c, 0.045, 1900, 0.05, 0.08 * vol);
  } else if (kind === "verrouillee") {
    [0, 0.07, 0.15, 0.24].forEach((d, i) => {
      burst(c, d, 0.05, "bandpass", 2400 + (i % 2) * 500, 7, 0.55 * vol);
      burst(c, d, 0.06, "lowpass", 400, 1, 0.4 * vol);
    });
  } else {
    burst(c, 0, 0.04, "bandpass", 2800, 6, 0.6 * vol);
    ping(c, 0, 2300, 0.08, 0.1 * vol);
    burst(c, 0.16, 0.05, "bandpass", 1700, 5, 0.75 * vol);
    burst(c, 0.16, 0.08, "lowpass", 500, 1, 0.5 * vol);
    ping(c, 0.16, 1500, 0.12, 0.12 * vol);
  }
}

export function mouseSqueak(vol = 1) {
  const c = ac();
  if (!c || paused) return;
  const base = 2600 + Math.random() * 900;
  [0, 0.09 + Math.random() * 0.04].forEach((d, i) => {
    const t = c.currentTime + d, o = c.createOscillator(), v = c.createOscillator(), vg = c.createGain(), g = c.createGain();
    o.type = "triangle";
    v.frequency.value = 38;
    vg.gain.value = 180;
    v.connect(vg).connect(o.frequency);
    const p = i ? 1.12 : 1, len = i ? 0.16 : 0.1;
    o.frequency.setValueAtTime(base * p, t);
    o.frequency.exponentialRampToValueAtTime(base * 1.45 * p, t + len * 0.4);
    o.frequency.exponentialRampToValueAtTime(base * 0.8 * p, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35 * vol * vols.sfx, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(master!);
    o.start(t);
    v.start(t);
    o.stop(t + len + 0.02);
    v.stop(t + len + 0.02);
  });
}

export function squeak(vol = 1) {
  const c = ac();
  if (!c || paused) return;
  [0, 0.22].forEach((d, i) => {
    const t = c.currentTime + d, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = "sawtooth";
    f.type = "bandpass";
    f.frequency.value = 1700;
    f.Q.value = 3;
    const p = i ? 0.9 : 1;
    o.frequency.setValueAtTime(650 * p, t);
    o.frequency.exponentialRampToValueAtTime(1500 * p, t + 0.05);
    o.frequency.exponentialRampToValueAtTime(1050 * p, t + 0.15);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5 * vol * vols.sfx, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
    o.connect(f).connect(g).connect(master!);
    o.start(t);
    o.stop(t + 0.2);
  });
}

export function sfxPick(names: string[], vol = 1, spread = 0.08) {
  sfx(names[Math.floor(Math.random() * names.length)], vol, 1 + (Math.random() * 2 - 1) * spread);
}

type Loop = { set(v: number, tau?: number): void };
const loops = new Map<string, Loop>();

export function loop(name: string): Loop {
  const had = loops.get(name);
  if (had) return had;
  const c = ac();
  let g: GainNode | null = null, cur = 0, last = -1;
  const mul = () => (name.startsWith("musique/") ? vols.music : vols.sfx);
  if (c) load(name).then((b) => {
    if (!b) return;
    const s = c.createBufferSource();
    g = c.createGain();
    g.gain.value = 0;
    g.gain.setTargetAtTime(cur * mul(), c.currentTime, 0.6);
    s.buffer = b;
    s.loop = true;
    s.loopStart = Math.min(0.06, b.duration * 0.1);
    s.loopEnd = b.duration - Math.min(0.06, b.duration * 0.1);
    s.connect(g).connect(master!);
    s.start();
  });
  const ctl = {
    set(v: number, tau = 0.25) {
      cur = v;
      const m = v * mul();
      if (m === last) return;
      last = m;
      if (g && c) g.gain.setTargetAtTime(m, c.currentTime, tau);
    },
  };
  loops.set(name, ctl);
  return ctl;
}

export function sfxPause(p: boolean) {
  if (p === paused) return;
  paused = p;
  const c = ac();
  if (!c) return;
  if (p) c.suspend(); else c.resume();
}

export function preloadAll(names: string[], onStep: () => void) {
  if (!ac()) return Promise.resolve();
  return Promise.all(names.map((n) => load(n).then(onStep)));
}

export function preload(names: string[]) {
  if (ac()) names.forEach(load);
}
