export const binds = { interact: "KeyE", crouch: "KeyC", tip: "KeyQ", jump: "Space", run: "ShiftLeft", sheet: "Tab", flip: "KeyF" };
if (typeof window !== "undefined") Object.assign(binds, JSON.parse(localStorage.getItem("binds") ?? "{}"));
export const saveBinds = () => localStorage.setItem("binds", JSON.stringify(binds));

const NAMED: Record<string, string> = { Space: "espace", Escape: "echap", Enter: "entree", Tab: "tab", ShiftLeft: "maj", ShiftRight: "maj", ArrowUp: "fleche-haut", ArrowDown: "fleche-bas", ArrowLeft: "fleche-gauche", ArrowRight: "fleche-droite" };
const DRAWN = new Set(["1", "2", "3", "A", "D", "E", "F", "I", "Q", "R", "S", "W", "Z"]);

const AZERTY: Record<string, string> = { KeyQ: "A", KeyA: "Q", KeyW: "Z", KeyZ: "W", Semicolon: "M" };

export function keyLabel(code: string) {
  return AZERTY[code] ?? code.replace(/^(Key|Digit)/, "");
}

export function keyIcon(code: string, down = false) {
  const k = NAMED[code] ?? keyLabel(code);
  if (!NAMED[code] && !DRAWN.has(k)) return null;
  return `/ui/touche-${k}${down && !code.startsWith("Arrow") ? "-appuyee" : ""}.svg`;
}
