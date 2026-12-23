/*
 * LA SIGNATURE DU METIER (fiche, § 3). Decor pur : le socle l'enveloppe dans un
 * element `aria-hidden` qui ne prend aucun clic. Rendre `null` la ou elle n'a
 * rien a faire.
 *   entete     : sous l'en-tete, hors flux, sur toute la largeur ;
 *   panneau    : coin bas droit du panneau ouvert, sur ordinateur ;
 *   pied       : tete du pied, dans le flux, sur toute la largeur ;
 *   separateur : entre deux sections, pose par les pages du site.
 */
export type PlaceSignature = "entete" | "panneau" | "separateur" | "pied";

export function Signature({ place }: { place: PlaceSignature }) {
  void place;
  return null;
}
