// Espace fine insécable (U+202F) devant ? ! : ; (règle typographique du réseau, Y-06).
// Appliquée au rendu par src/lib/fine-jsx, et par SEOHead à la meta description.
import { SITE_CONFIG } from "@/data/config";

/** Règle du français. En allemand, « ? ! : ; » se collent au mot. */
export const AVEC_FINE = ((SITE_CONFIG as { langue?: string }).langue ?? "fr") === "fr";
const FINE = "\u202F";
// Jamais touchés : marqueurs de la garde des délais (guard-delais:safety-begin|end),
// URL, e-mails, tel:, heures et rapports chiffrés (10:00, 1:500).
const PROTEGE = /guard-delais:safety-(?:begin|end)|(?:https?:\/\/|www\.|mailto:|tel:)\S+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+|\d:\d/g;
// Signe précédé d'un caractère visible (sauf ouvrant) et d'espaces éventuelles.
const HAUTE = /(^|[^\s(\[«"'])([ \u00A0\u202F]*)([?!:;]+)/g;

function poser(s: string, debut: boolean): string {
  return s.replace(HAUTE, (m, av: string, esp: string, signe: string, i: number) =>
    av === "" && i === 0 && debut && esp === "" ? m : av + FINE + signe,
  );
}

export function fine(s: string): string {
  if (!AVEC_FINE || !/[?!:;]/.test(s)) return s;
  let out = "";
  let fin = 0;
  for (const m of s.matchAll(PROTEGE)) {
    out += poser(s.slice(fin, m.index), fin === 0) + m[0];
    fin = m.index! + m[0].length;
  }
  return out + poser(s.slice(fin), fin === 0);
}
