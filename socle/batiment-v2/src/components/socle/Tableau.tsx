/*
 * SOCLE BATIMENT V2 : un vrai tableau. Au telephone, chaque ligne devient une
 * carte et l'en-tete de colonne revient devant chaque valeur : rien n'est coupe,
 * rien ne defile de cote. Repris de vitrerie, demande du proprietaire du 23.12.2026.
 *
 * Les `role` sont ecrits : un tableau affiche en blocs les perd dans certains
 * navigateurs. L'en-tete repete est masque aux lecteurs d'ecran, qui lisent
 * deja celui du tableau.
 */
import type { ReactNode } from "react";
import { LANGUE } from "@/components/socle/textes";
import "@/styles/jetons.css";
import "@/components/socle/tableau.css";

const CRITERE = LANGUE === "de" ? "Kriterium" : "Critère";

export function Tableau({ titre, entetes, lignes, className }: { titre: string; entetes: string[]; lignes: ReactNode[][]; className?: string }) {
  return (
    <table className={className ? `s2-tableau ${className}` : "s2-tableau"} role="table" data-large={entetes.length > 4 || undefined}>
      <caption className="s2-tableau-cache">{titre}</caption>
      <thead role="rowgroup">
        <tr role="row">
          {entetes.map((e, i) => (
            <th key={i} scope="col" role="columnheader">
              {e || <span className="s2-tableau-cache">{CRITERE}</span>}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {lignes.map((l, n) => (
          <tr key={n} role="row">
            <th scope="row" role="rowheader">{l[0]}</th>
            {l.slice(1).map((c, i) => (
              <td key={i} role="cell">
                {entetes[i + 1] ? <span className="s2-tableau-tete" aria-hidden="true">{entetes[i + 1]}</span> : null}
                <span>{c}</span>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
