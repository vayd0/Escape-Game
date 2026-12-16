"use client";

import { useEffect, useState } from "react";
import { game } from "@/lib/game";

export default function LegoGame() {
  const [state, setState] = useState<"" | "build" | "done">("");

  const close = () => {
    game.mini = "";
    setState("");
    game.resume = true;
    game.lock();
  };

  useEffect(() => {
    const open = () => setState("build");
    const done = () => setState("done");
    window.addEventListener("lego-open", open);
    window.addEventListener("lego-done", done);
    return () => { window.removeEventListener("lego-open", open); window.removeEventListener("lego-done", done); };
  }, []);

  useEffect(() => {
    if (!state) return;
    const kd = (e: KeyboardEvent) => { if (e.code === "Escape") close(); };
    window.addEventListener("keydown", kd);
    return () => window.removeEventListener("keydown", kd);
  }, [state]);

  if (!state) return null;
  return (
    <div className="lego">
      {state === "done" ? (
        <button className="toggle back" onClick={close}><span>Terminer</span></button>
      ) : (
        <button className="lego-x" onClick={close} aria-label="Fermer"><img src="/ui/touche-echap.svg" alt="" /></button>
      )}
    </div>
  );
}
