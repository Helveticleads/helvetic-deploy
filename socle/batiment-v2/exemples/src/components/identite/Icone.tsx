/*
 * LES ICONES DU SITE. Une planche SVG, un <use> par lien : le dessin n'est
 * telecharge qu'une fois, et un lien du menu ne pese qu'une centaine d'octets.
 * Un SVG complet par lien couterait plus de 20 Ko a chaque page servie.
 *
 * `?no-inline` : Chrome refuse <use> vers une adresse data:.
 */
import planche from "@/components/identite/icones.svg?no-inline";

export type NomIcone = "outil" | "alerte" | "piece" | "guide" | "lieu" | "maison";

export function Icone({ nom, className }: { nom: NomIcone; className?: string }) {
  return (
    <svg className={className} aria-hidden="true">
      <use href={`${planche}#${nom}`} />
    </svg>
  );
}
