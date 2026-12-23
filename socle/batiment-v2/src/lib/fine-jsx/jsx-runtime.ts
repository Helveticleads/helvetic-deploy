// Runtime JSX du site (jsxImportSource, voir vite.config.ts et tsconfig.json) :
// celui de React, plus fine() sur le texte des enfants. Les attributs ne sont jamais
// touchés. Exclus : <script> (JSON-LD compris), <style>, <code>, <pre>, <textarea>,
// <option> sans value (son texte est sa valeur), et tout élément data-sans-fine.
import { cloneElement, Fragment, isValidElement } from "react";
import * as R from "react/jsx-runtime";
import { AVEC_FINE, fine } from "@/lib/fine";

export { Fragment } from "react/jsx-runtime";
export type { JSX } from "react/jsx-runtime";

type Props = { children?: unknown; value?: unknown; "data-sans-fine"?: unknown } | null | undefined;

const EXCLUS = new Set(["script", "style", "code", "pre", "textarea"]);
// Enfants d'origine des éléments retouchés, pour data-sans-fine.
const originaux = new WeakMap<object, unknown>();

function finir(c: unknown): unknown {
  if (typeof c === "string") return fine(c);
  if (!Array.isArray(c)) return c;
  // Un texte qui commence par ? ! : ; après un élément (lien, gras) reçoit aussi l'espace fine,
  // qu'il soit une chaîne ou un Fragment ne contenant qu'une chaîne.
  const signe = /^[?!:;]/;
  const out = c.map((x, i) => {
    const apresElement = i > 0 && typeof c[i - 1] === "object" && c[i - 1] !== null;
    if (apresElement && typeof x === "string" && signe.test(x)) return "\u202F" + fine(x);
    if (apresElement && isValidElement(x) && x.type === Fragment) {
      const t = (x.props as { children?: unknown }).children;
      if (typeof t === "string" && signe.test(t)) return cloneElement(x, { children: "\u202F" + t } as object);
    }
    return finir(x);
  });
  return out.some((x, i) => x !== c[i]) ? out : c;
}

function restaurer(c: unknown): unknown {
  if (Array.isArray(c)) return c.map(restaurer);
  if (!isValidElement(c)) return c;
  const enfants = originaux.has(c) ? originaux.get(c) : (c.props as { children?: unknown }).children;
  return enfants === undefined ? c : cloneElement(c, { children: restaurer(enfants) } as object);
}

export function transformer(type: unknown, props: Props): Props {
  if (!AVEC_FINE || !props || props.children === undefined) return props;
  if (typeof type === "string" && (EXCLUS.has(type) || (type === "option" && props.value === undefined))) return props;
  if (props["data-sans-fine"] !== undefined && props["data-sans-fine"] !== false) {
    return { ...props, children: restaurer(props.children) };
  }
  const children = finir(props.children);
  return children === props.children ? props : { ...props, children };
}

export function creer<A extends unknown[]>(f: (type: never, props: never, ...r: A) => R.JSX.Element, type: unknown, props: Props, ...r: A) {
  const t = transformer(type, props);
  const el = f(type as never, t as never, ...r);
  if (t !== props && props) originaux.set(el, props.children);
  return el;
}

export function jsx(type: Parameters<typeof R.jsx>[0], props: Parameters<typeof R.jsx>[1], key?: Parameters<typeof R.jsx>[2]) {
  return creer(R.jsx, type, props as Props, key);
}

export function jsxs(type: Parameters<typeof R.jsxs>[0], props: Parameters<typeof R.jsxs>[1], key?: Parameters<typeof R.jsxs>[2]) {
  return creer(R.jsxs, type, props as Props, key);
}
