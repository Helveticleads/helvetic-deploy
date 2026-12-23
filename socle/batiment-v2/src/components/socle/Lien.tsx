/*
 * SOCLE BATIMENT V2 : le lien interne, a la forme `slashFinal` du site.
 *
 * Le serveur sert une seule des deux formes et redirige l'autre en 301. En v1,
 * le HTML servi est corrige apres coup (`socle-liens.mjs`) et la page affichee
 * l'est par un observateur (`installerLiensCanoniques`). Avec ce composant, le
 * lien est ecrit juste des le rendu ; les deux filets restent en place.
 *
 * S'emploie comme le `Link` de wouter :
 *   import { Lien as Link } from "@/components/socle/Lien";
 *
 * D'apres `Lien.tsx` de helvetique-piscine.ch.
 */
import type { ComponentProps, ComponentType } from "react";
import { Link } from "wouter";
import { lienCanonique } from "@/data/navigation";

type Props = ComponentProps<"a"> & { href: string; replace?: boolean; asChild?: boolean };
const LienWouter = Link as ComponentType<Props>;

export function Lien({ href, ...reste }: Props) {
  return <LienWouter {...reste} href={lienCanonique(href)} />;
}
