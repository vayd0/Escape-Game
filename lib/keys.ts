export const binds = { interact: "KeyE", crouch: "KeyC", tip: "KeyQ", jump: "Space", run: "ShiftLeft" };

const NAMED: Record<string, string> = { Space: "espace", Escape: "echap", Enter: "entree", Tab: "tab", ShiftLeft: "maj", ShiftRight: "maj", ArrowUp: "fleche-haut", ArrowDown: "fleche-bas", ArrowLeft: "fleche-gauche", ArrowRight: "fleche-droite" };
const DRAWN = new Set(["1", "2", "3", "A", "D", "E", "F", "I", "Q", "R", "S", "W", "Z"]);

export function keyLabel(code: string) {
  return code.replace(/^(Key|Digit)/, "");
}

export function keyIcon(code: string, down = false) {
  const k = NAMED[code] ?? keyLabel(code);
  if (!NAMED[code] && !DRAWN.has(k)) return null;
  return `/ui/touche-${k}${down && !code.startsWith("Arrow") ? "-appuyee" : ""}.svg`;
}
