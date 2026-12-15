"use client";

import { useEffect, useState } from "react";
import { game } from "@/lib/game";

export default function LegoGame() {
  const [state, setState] = useState<"" | "build" | "done">("");

  useEffect(() => {
    const open = () => setState("build");
    const done = () => setState("done");
    window.addEventListener("lego-open", open);
    window.addEventListener("lego-done", done);
    return () => { window.removeEventListener("lego-open", open); window.removeEventListener("lego-done", done); };
  }, []);

  const close = (built: boolean) => {
    if (built) game.bone = true;
    game.mini = "";
    setState("");
    game.lock();
  };

  if (!state) return null;
  return (
    <div className="lego">
      <h2>{state === "done" ? "Un os tout neuf !" : "Construis un os pour le chien"}</h2>
      {state === "done" ? (
        <button className="toggle back" onClick={() => close(true)}><span>Prendre l&apos;os</span></button>
      ) : (
        <button className="lego-x" onClick={() => close(false)} aria-label="Fermer">✕</button>
      )}
    </div>
  );
}
