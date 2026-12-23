/*
 * LE LOGO DU SITE. Le socle reserve la place, le site dessine.
 * Sert dans l'en-tete ET dans le pied : la couleur suit `currentColor`.
 * Largeur : 190 px au plus (un nom long passe sur deux lignes, voulues).
 */
import { SITE_CONFIG } from "@/data/config";

export function Logo() {
  return <strong className="text-lg leading-tight">{SITE_CONFIG.name}</strong>;
}
