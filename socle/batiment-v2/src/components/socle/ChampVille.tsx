/*
 * SOCLE BATIMENT V2 : la localite, avec suggestions.
 *
 * La liste (`src/data/swiss-localities.ts`, du site) ne se charge qu'a la
 * premiere saisie. Une localite a plusieurs codes postaux ne parait qu'une
 * fois ; deux localites du meme nom dans deux cantons paraissent toutes deux,
 * avec leur canton. La recherche accepte un code postal. `city` recoit le NOM,
 * ou la saisie du visiteur s'il ne choisit rien, comme dans les huit
 * formulaires ; le code et le canton ne viennent que d'une suggestion choisie.
 */
import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import type { Lieu } from "@/components/socle/champs";
import { LANGUE } from "@/components/socle/textes";

type Localite = { nom: string; canton: string; npa: string[]; langue: string; cle: string };
let liste: Promise<Localite[]> | null = null;

const simplifier = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

function charger(): Promise<Localite[]> {
  liste ??= import("@/data/swiss-localities").then(({ SWISS_LOCALITIES }) => {
    const parLieu = new Map<string, Localite>();
    for (const l of SWISS_LOCALITIES as { name: string; npa: string; cc: string; lang: string }[]) {
      const ou = `${l.name}|${l.cc}`;
      const deja = parLieu.get(ou);
      if (deja) deja.npa.includes(l.npa) || deja.npa.push(l.npa);
      else parLieu.set(ou, { nom: l.name, canton: l.cc, npa: [l.npa], langue: l.lang, cle: simplifier(l.name) });
    }
    return [...parLieu.values()];
  });
  return liste;
}

function chercher(localites: Localite[], saisie: string): Localite[] {
  const q = simplifier(saisie);
  if (q.length < 2) return [];
  const rang = (l: Localite) => (l.npa.some((n) => n.startsWith(q)) || l.cle.startsWith(q) ? 0 : l.cle.includes(q) ? 2 : 9) + (l.langue === LANGUE ? 0 : 1);
  return localites
    .map((l) => [rang(l), l] as const)
    .filter(([r]) => r < 9)
    .sort((a, b) => a[0] - b[0] || a[1].nom.localeCompare(b[1].nom, LANGUE))
    .slice(0, 6)
    .map(([, l]) => l);
}

/** Le code de la localite, s'il n'y en a qu'un ou si le visiteur l'a tape ; sinon aucun. */
function codeDe(l: Localite, saisie: string): string | undefined {
  if (l.npa.length === 1) return l.npa[0];
  return l.npa.find((n) => n === saisie.trim());
}

export function ChampVille({
  valeur,
  onValeur,
  onEntree,
  exemple,
  libelle,
}: {
  valeur: string;
  /** `lieu` : la suggestion choisie ; absent des que le visiteur retape. */
  onValeur: (v: string, lieu?: Lieu) => void;
  onEntree: () => void;
  exemple: string;
  libelle: string;
}) {
  const id = useId();
  const boite = useRef<HTMLDivElement>(null);
  const [ouvert, setOuvert] = useState(false);
  const [propositions, setPropositions] = useState<Localite[]>([]);
  const [actif, setActif] = useState(-1);

  useEffect(() => {
    if (!ouvert || valeur.trim().length < 2) {
      setPropositions([]);
      return;
    }
    let annule = false;
    void charger().then((l) => {
      if (annule) return;
      setPropositions(chercher(l, valeur));
      setActif(-1);
    });
    return () => {
      annule = true;
    };
  }, [valeur, ouvert]);

  const prendre = (l: Localite) => {
    onValeur(l.nom, { npa: codeDe(l, valeur), canton: l.canton });
    setOuvert(false);
  };
  const montre = ouvert && propositions.length > 0;

  const surTouche = (e: KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (montre && actif >= 0) prendre(propositions[actif]);
      else onEntree();
    } else if (e.key === "Escape") setOuvert(false);
    else if (montre && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      const n = propositions.length;
      setActif((a) => (e.key === "ArrowDown" ? (a + 1) % n : a <= 0 ? n - 1 : a - 1));
    }
  };

  return (
    <div ref={boite} className="f2-ville" onBlur={(e) => !boite.current?.contains(e.relatedTarget as Node) && setOuvert(false)}>
      <input
        type="text"
        className="f2-champ"
        role="combobox"
        aria-label={libelle}
        aria-autocomplete="list"
        aria-expanded={montre}
        aria-controls={montre ? id : undefined}
        aria-activedescendant={montre && actif >= 0 ? `${id}-${actif}` : undefined}
        autoComplete="off"
        placeholder={exemple}
        value={valeur}
        onChange={(e) => {
          onValeur(e.target.value);
          setOuvert(true);
        }}
        onKeyDown={surTouche}
      />
      {montre ? (
        <ul id={id} role="listbox" aria-label={libelle}>
          {propositions.map((l, i) => (
            <li
              key={`${l.nom}|${l.canton}`}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === actif}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => prendre(l)}
            >
              <span>{l.nom}</span>
              <span>{[codeDe(l, valeur), l.canton].filter(Boolean).join(" ")}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
