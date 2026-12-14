import { Vector3, type Box3, type Object3D } from "three";

export const CHILD = {
  height: 0.95,
  eye: 0.84,
  radius: 0.16,
  walk: 1.4,
  run: 2.6,
  step: 0.3,
  stride: 0.36,
};

export const game = {
  colliders: [] as Object3D[],
  boxes: [] as Box3[],
  speed: 0,
  bob: 0,
  look: [0, 0] as [number, number],
  grab: false,
  interact: false,
  poke: 0,
  feet: new Vector3(),
  locked: false,
  dark: 0,
  busy: 0,
  busyStart: 0,
  handle: new Vector3(),
  stand: new Vector3(),
  approach: false,
  push: new Vector3(),
  pull: false,
  hint: false,
  hintText: "Ouvrir",
  hintPos: new Vector3(),
  hintTilt: [0, 0],
};
