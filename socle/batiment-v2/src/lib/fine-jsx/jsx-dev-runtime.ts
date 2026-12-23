// Pendant de jsx-runtime.ts pour le mode développement (vite dev).
import * as D from "react/jsx-dev-runtime";
import { creer } from "./jsx-runtime";

export { Fragment } from "react/jsx-dev-runtime";
export type { JSX } from "react/jsx-dev-runtime";

type P = Parameters<typeof D.jsxDEV>;

export function jsxDEV(type: P[0], props: P[1], key: P[2], statique: P[3], source?: P[4], self?: P[5]) {
  return creer(D.jsxDEV, type, props as Parameters<typeof creer>[2], key, statique, source, self);
}
