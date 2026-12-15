"use client";

import { useEffect, useState } from "react";
import { game } from "@/lib/game";

export default function LegoGame() {
  const [state, setState] = useState<"" | "build" | "done">("");
  const [kind, setKind] = useState("lego");

  useEffect(() => {
    const open = () => { setKind(game.mini); setState("build"); };
    const done = () => setState("done");
    window.addEventListener("lego-open", open);
    window.addEventListener("lego-done", done);
    return () => { window.removeEventListener("lego-open", open); window.removeEventListener("lego-done", done); };
  }, []);

  const close = () => {
    game.mini = "";
    setState("");
    game.lock();
  };

  if (!state) return null;
  return (
    <div className="lego">
      <h2>{kind === "fish" ? (state === "done" ? "Morceau pêché !" : "Attrape le morceau avec l'hameçon") : state === "done" ? "Un os tout neuf !" : "Construis un os pour le chien"}</h2>
      {state === "done" ? (
        <button className="toggle back" onClick={close}><span>Terminer</span></button>
      ) : (
        <button className="lego-x" onClick={close} aria-label="Fermer">✕</button>
      )}
    </div>
  );
}
