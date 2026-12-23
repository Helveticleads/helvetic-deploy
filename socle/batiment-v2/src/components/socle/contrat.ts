/*
 * SOCLE BATIMENT V2 : le contrat des donnees.
 *
 * Le socle possede les composants, le site possede les donnees. Ce fichier dit
 * la forme des trois fichiers de donnees du site :
 *   src/data/menu.ts        -> Menu        (lu par layout/Header.tsx)
 *   src/data/pied.ts        -> DonneesPied (lu par layout/Pied.tsx)
 *   src/data/formulaire.ts  -> Formulaire  (lu par Formulaire.tsx, lot L0-2)
 *
 * `preparerMenu` et `preparerPied` retirent ce qui est vide et REFUSENT ce qui
 * depasse les limites : l'erreur part au chargement du module, donc le
 * prerendu echoue et le site ne se construit pas. Meme methode que la limite
 * de six de `src/data/navigation.ts`.
 *
 * Documentation : docs/SOCLE-BATIMENT-V2.md du depot helvetic-deploy.
 */
import type { NomIcone } from "@/components/identite/Icone";

export const LIMITES = { familles: 6, groupes: 6, liens: 8, colonnesPied: 4 } as const;

/** Une entree conditionnelle : `cantons.length > 0 && { ... }` est accepte. */
type Peut<T> = T | false | null | undefined;

export type Photo = {
  src: string;
  /** Vide si la photo ne dit rien de plus que le titre de la carte. */
  alt: string;
  largeur: number;
  hauteur: number;
  srcSet?: string;
};

/* ------------------------------------------------------------------ */
/* Le menu                                                              */
/* ------------------------------------------------------------------ */

export type LienMenu = {
  libelle: string;
  /** Une route du site, ecrite sans « / » final : le socle pose la forme `slashFinal`. */
  href: string;
  icone: NomIcone;
  /** Disposition « liste-apercu » : ce que montre l'apercu au survol et au clavier. */
  apercu?: { texte: string; photo?: Photo };
};

export type GroupeMenu = {
  titre: string;
  /** Le groupe « Urgences » : une colonne a part, mise en avant. Un par panneau au plus. */
  urgence?: boolean;
  liens: Peut<LienMenu>[];
};

/** La carte qui mene au formulaire. Rendue a la premiere ouverture seulement. */
export type CarteMenu = {
  titre: string;
  texte: string;
  bouton: string;
  photo: Photo;
  /** Par defaut, la page contact du site. */
  href?: string;
};

/** Trois compositions de panneau : deux metiers n'ont pas le meme menu. */
export type DispositionPanneau = "colonnes" | "photo-gauche" | "liste-apercu";

export type FamilleMenu = {
  /** Identifiant court et stable : « services », « zones ». Sert aux attributs id. */
  id: string;
  /** Les autres debuts d'adresse de la famille : `href: "/kantone", debuts: ["/staedte"]` pour souligner chaque ville. */
  debuts?: string[];
  libelle: string;
  /** De 1024 a 1279 px, si `libelle` est long. */
  libelleCourt?: string;
  /** La rubrique : le titre de la famille reste un lien. */
  href: string;
  disposition?: DispositionPanneau;
  /** Absent ou vide : la famille est un lien simple (Tarifs). */
  groupes?: Peut<GroupeMenu>[];
  /** La ligne d'explication au bas du panneau. */
  aide?: string;
  carte?: CarteMenu;
};

export type Menu = {
  /** La barre fine : la zone servie, « Suisse romande ». */
  zone: string;
  familles: Peut<FamilleMenu>[];
};

export type GroupePret = Omit<GroupeMenu, "liens"> & { liens: LienMenu[] };
export type FamillePrete = Omit<FamilleMenu, "groupes"> & { groupes: GroupePret[]; urgence?: GroupePret };

const present = <T,>(x: Peut<T>): x is T => Boolean(x);
const sansSlash = (href: string) => href.replace(/(.)\/+$/, "$1");

function refuser(ou: string, quoi: string): never {
  throw new Error(`socle v2, ${ou} : ${quoi}`);
}

export function preparerMenu(menu: Menu): FamillePrete[] {
  const vus = new Set<string>();
  const unique = (ou: string, href: string) => {
    const cle = sansSlash(href);
    if (vus.has(cle)) refuser(ou, `${href} est deja dans le menu`);
    vus.add(cle);
  };
  const familles = menu.familles.filter(present).map((f) => {
    const ou = `menu, famille « ${f.libelle} »`;
    unique(ou, f.href);
    const groupes = (f.groupes ?? [])
      .filter(present)
      .map((g) => ({ ...g, liens: g.liens.filter(present) }))
      .filter((g) => g.liens.length > 0);
    if (groupes.length > LIMITES.groupes) refuser(ou, `${groupes.length} groupes, ${LIMITES.groupes} au plus`);
    if (groupes.filter((g) => g.urgence).length > 1) refuser(ou, "deux groupes marques urgence");
    const libelles = new Set<string>();
    for (const g of groupes) {
      if (g.liens.length > LIMITES.liens) refuser(ou, `« ${g.titre} » a ${g.liens.length} liens, ${LIMITES.liens} au plus`);
      for (const l of g.liens) {
        unique(ou, l.href);
        if (libelles.has(l.libelle)) refuser(ou, `libelle en double : ${l.libelle}`);
        libelles.add(l.libelle);
      }
    }
    return { ...f, groupes: groupes.filter((g) => !g.urgence), urgence: groupes.find((g) => g.urgence) };
  });
  if (familles.length > LIMITES.familles) refuser("menu", `${familles.length} familles, ${LIMITES.familles} au plus`);
  const debuts = familles.flatMap((f) => [f.href, ...(f.debuts ?? [])].map(sansSlash));
  const double = debuts.find((d, i) => debuts.indexOf(d) !== i);
  if (double !== undefined) refuser("menu", `le debut d'adresse ${double} est declare deux fois`);
  if (new Set(familles.map((f) => f.id)).size !== familles.length) refuser("menu", "deux familles ont le meme id");
  return familles;
}

/* ------------------------------------------------------------------ */
/* Le pied de page                                                      */
/* ------------------------------------------------------------------ */

export type LienPied = { libelle: string; href: string };
/** Un bouton de la ligne legale qui n'est pas une page : « Gerer les cookies ». */
export type ActionPied = { libelle: string; action: () => void };
export type ColonnePied = { titre: string; liens: Peut<LienPied>[] };

export type DonneesPied = {
  /** « colonnes » : marque au-dessus de quatre colonnes. « marge » : marque a gauche, colonnes a droite. */
  disposition?: "colonnes" | "marge";
  bande: { titre: string; texte: string };
  presentation: string;
  /** Montre `SITE_CONFIG.email`. */
  courriel?: boolean;
  /** Services, Problemes, Guides, Zones. Une colonne vide disparait. */
  colonnes: Peut<ColonnePied>[];
  /** Toujours la, sur chaque page : le type n'en laisse oublier aucune. */
  toujours: { faq: LienPied; journal: LienPied; aPropos: LienPied; contact: LienPied };
  legal: (LienPied | ActionPied)[];
};

export type ColonnePrete = { titre: string; liens: LienPied[] };

export function preparerPied(pied: DonneesPied): ColonnePrete[] {
  const colonnes = pied.colonnes
    .filter(present)
    .map((c) => ({ titre: c.titre, liens: c.liens.filter(present) }))
    .filter((c) => c.liens.length > 0);
  if (colonnes.length > LIMITES.colonnesPied) refuser("pied", `${colonnes.length} colonnes, ${LIMITES.colonnesPied} au plus`);
  for (const c of colonnes) {
    if (c.liens.length > LIMITES.liens) refuser("pied", `« ${c.titre} » a ${c.liens.length} liens, ${LIMITES.liens} au plus`);
  }
  return colonnes;
}

/* ------------------------------------------------------------------ */
/* Le formulaire                                                        */
/* ------------------------------------------------------------------ */

export type ChoixFormulaire = {
  /** La valeur ENVOYEE. Elle ne change pas a la refonte. */
  valeur: string;
  libelle: string;
  icone: NomIcone;
  detail?: string;
};

/** Les roles que le contrat d'envoi connait (`construireCharge` de src/lib/api.ts). */
export type RoleEtape = "service" | "installation" | "profil" | "echeance";

export type EtapeFormulaire =
  | { type: "choix"; role: RoleEtape; question: string; aide: string; choix: ChoixFormulaire[] }
  | { type: "ville"; question: string; aide: string; exemple: string }
  | { type: "contact"; question: string; aide: string };

/** Des reponses deja connues, par role : l'outil interactif, une page de service. */
export type ReponsesFormulaire = Partial<Record<RoleEtape, string>>;

/*
 * Le reglage des cles, site par site. Il decrit ce que le formulaire du site
 * envoie AUJOURD'HUI ; le composant n'en retire et n'en renomme aucune, et n'y
 * ajoute que `npa` et `canton`, d'une suggestion choisie (champs.ts). La garde v2 le compare a sa table (`CLES_SITES`).
 */
export type ReglageCles = {
  /** « prenom-nom » : deux champs. « un-champ » : le nom complet, pas de prenom. */
  identite: "prenom-nom" | "un-champ";
  /** Les cles de `step_answers`, dans l'ordre d'envoi. */
  stepAnswers: ("installation" | "profil" | "adresse")[];
  /** Sans reponse : la cle manque, ou part avec une chaine vide. */
  sansReponse: "absente" | "vide";
  /** `callback_requested`. */
  rappel: "toujours" | "absent" | "lien-de-rappel";
  /** `city` : la saisie sans ses espaces de bord, ou telle quelle. */
  ville: "nettoyee" | "telle-quelle";
  /** `message` : le texte libre ; « [Installation: x] » seul ; ou les deux a la suite. */
  message: "libre" | "installation" | "installation-et-libre";
  /** Un message libre vide manque, ou part vide. */
  messageVide: "absent" | "vide";
  /** Le message libre part sans ses espaces de bord. */
  messageNettoye?: boolean;
  /** Longueur minimale du telephone saisi, la ou le site en exige une. */
  telephoneMin?: number;
};

export type Formulaire = {
  titre: string;
  /** Un choix, un clic. La premiere etape porte 6 a 8 choix. */
  etapes: EtapeFormulaire[];
  cles: ReglageCles;
  pageMerci: string;
  pageConfidentialite: string;
  /** La page qui porte le formulaire, pour l'ouvrir depuis une autre. Par defaut l'accueil. */
  page?: string;
};

export function preparerFormulaire(f: Formulaire): Formulaire {
  const types = f.etapes.map((e) => (e.type === "choix" ? e.role : e.type));
  if (new Set(types).size !== types.length) refuser("formulaire", "deux etapes ont le meme role");
  if (f.etapes[f.etapes.length - 1]?.type !== "contact") refuser("formulaire", "la derniere etape doit etre « contact »");
  for (const e of f.etapes) {
    if (!e.aide) refuser("formulaire", `« ${e.question} » n'a pas de phrase d'aide`);
    if (e.type === "choix" && new Set(e.choix.map((c) => c.valeur)).size !== e.choix.length) {
      refuser("formulaire", `« ${e.question} » a deux fois la meme valeur`);
    }
  }
  return f;
}
