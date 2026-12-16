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

export function sfx(name: string, vol = 1, rate = 1, lp = 0) {
  const c = ac();
  if (!c || paused) return;
  load(name).then((b) => {
    if (!b || paused) return;
    const s = c.createBufferSource(), g = c.createGain();
    s.buffer = b;
    s.playbackRate.value = rate;
    g.gain.value = vol * vols.sfx;
    if (lp) {
      const f = c.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = lp;
      s.connect(f).connect(g).connect(master!);
    } else s.connect(g).connect(master!);
    s.start();
  });
}

export function sfxPick(names: string[], vol = 1, spread = 0.08) {
  sfx(names[Math.floor(Math.random() * names.length)], vol, 1 + (Math.random() * 2 - 1) * spread);
}

type Loop = { set(v: number): void };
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
    set(v: number) {
      cur = v;
      const m = v * mul();
      if (m === last) return;
      last = m;
      if (g && c) g.gain.setTargetAtTime(m, c.currentTime, 0.25);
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

export function preload(names: string[]) {
  if (ac()) names.forEach(load);
}
