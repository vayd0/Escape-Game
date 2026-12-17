import { sfx, vols } from "./sfx";
import { VOICES } from "./voices";

type Pri = "high" | "normal" | "low";

const once = new Set<string>();
const lastPlayed = new Map<string, number>();
const lastOfGroup = new Map<string, string>();
const tries = new Map<string, number>();
const flags = new Set<string>();
let audio: HTMLAudioElement | null = null;
let hinting = false;
let queue: string[] = [];
let lastLow = 0;
let side = false;
let paused = false;

export const voice = {
  current: null as null | { id: string; text: string; left: boolean },
  volume: 1,
  flag(name: string) { flags.add(name); },
  has(name: string) { return flags.has(name); },

  unlock() {
    const player = getAudio();
    player.pause();
    player.src = `/voix/${VOICES["VO-01"].f}`;
    player.muted = true;
    player.volume = 0;
    player.play().then(() => {
      player.pause();
      player.currentTime = 0;
    }).catch((error: unknown) => {
      player.pause();
      console.warn("Impossible de déverrouiller les voix", error);
    });
  },

  play(id: string, pri: Pri = "normal") {
    const v = VOICES[id];
    if (!v) { console.warn(`voix inconnue ${id}`); return false; }
    if (v.f === "MANQUANTE") { console.warn(`voix manquante ${id}`); return false; }
    const now = performance.now();
    const busy = !!audio && !audio.paused && !audio.ended;
    if (pri === "low") {
      if (busy || now - lastLow < 1500 || now - (lastPlayed.get(id) ?? -1e9) < 8000) return false;
      lastLow = now;
    }
    if (pri === "normal" && busy) { if (!queue.includes(id)) queue.push(id); return true; }
    if (pri === "high") queue = [];
    side = pri === "low" || hinting;
    start(id);
    return true;
  },

  seq(ids: string[], pri: Pri = "high") {
    if (!ids.length) return;
    this.play(ids[0], pri);
    queue.push(...ids.slice(1));
  },

  once(id: string, pri: Pri = "normal") {
    if (once.has(id)) return false;
    const ok = this.play(id, pri);
    if (ok) once.add(id);
    return ok;
  },

  random(ids: string[], pri: Pri = "normal") {
    const key = ids.join("|"), prev = lastOfGroup.get(key);
    const pool = ids.length > 1 ? ids.filter((i) => i !== prev) : ids;
    const id = pool[Math.floor(Math.random() * pool.length)];
    lastOfGroup.set(key, id);
    return this.play(id, pri);
  },

  attempt(key: string, first: string, hint: string, pri: Pri = "normal") {
    const n = (tries.get(key) ?? 0) + 1;
    tries.set(key, n);
    hinting = true;
    const r = this.play(n === 1 ? first : hint, pri);
    hinting = false;
    return r;
  },

  pause(p: boolean) {
    if (p === paused) return;
    paused = p;
    if (!audio || !voice.current) return;
    if (p) audio.pause(); else audio.play().catch(() => undefined);
  },

  stop() {
    queue = [];
    if (audio) audio.pause();
    this.current = null;
  },
};

function start(id: string) {
  const v = VOICES[id];
  const player = getAudio();
  player.pause();
  player.src = `/voix/${v.f}`;
  player.muted = false;
  player.volume = Math.min(1, voice.volume * vols.voice);
  player.currentTime = 0;
  if (!paused) player.play().catch((error: unknown) => {
    console.warn(`Impossible de lire la voix ${id}`, error);
    next();
  });
  lastPlayed.set(id, performance.now());
  voice.current = { id, text: v.t, left: side };
}

function getAudio() {
  if (!audio) {
    audio = new Audio();
    audio.addEventListener("ended", next);
    audio.addEventListener("error", () => { console.warn(`voix illisible ${audio?.src}`); next(); });
  }
  return audio;
}

function next() {
  voice.current = null;
  const id = queue.shift();
  if (id) start(id);
}

const BARKS = ["aboiement_01", "aboiement_02", "aboiement_03", "aboiement_04", "aboiement_05", "aboiement_06", "aboiement_07", "aboiement_08", "aboiement_09", "aboiement_10", "aboiement_11", "aboiement_12", "aboiement_18", "aboiement_19", "aboiement_25", "aboiement_27", "aboiement_28", "aboiement_29", "aboiement_31", "aboiement_32", "aboiement_33", "aboiement_34", "aboiement_35", "aboiement_36", "aboiement_37"];
export function bark(vol = 1, lp = 2400) {
  sfx("chien/" + BARKS[Math.floor(Math.random() * BARKS.length)], vol, 0.95 + Math.random() * 0.1, lp);
}
export function barkSerie(vol = 1, lp = 2400) {
  sfx(`chien/aboiement_serie_0${1 + Math.floor(Math.random() * 3)}`, vol, 1, lp);
}
