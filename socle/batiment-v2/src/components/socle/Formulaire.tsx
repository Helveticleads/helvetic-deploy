/*
 * SOCLE BATIMENT V2 : le FORMULAIRE en etapes.
 *
 * Les questions, les choix et le reglage des cles viennent de
 * `src/data/formulaire.ts`. L'envoi reste celui de la v1.6.7, inchange :
 * `construireCharge` puis `submitLead` (src/lib/api.ts), la case et le piege de
 * `BlocConsentement`. Aucune cle ajoutee, retiree ni renommee (`champs.ts`).
 *
 * === TOUT EST DANS LE HTML SERVI ===
 *
 * Chaque etape est rendue, avec ses textes. La feuille `formulaire.css` ne
 * montre que l'etape courante ; le HTML servi et le premier rendu du
 * navigateur sont identiques, donc rien ne saute a l'ecran.
 *
 * === SANS JAVASCRIPT ===
 *
 * Decision R1 du 23.12.2026 : le formulaire se lit en entier, n'envoie rien, et
 * une phrase demande d'activer JavaScript (avec le numero et ses horaires si le
 * site en a un). Le bouton d'envoi est servi `disabled` : sans lui, la touche
 * Entree enverrait les coordonnees dans l'adresse de la page.
 *
 * === UN CHOIX DEJA FAIT ===
 *
 * `choix`, ou `ouvrirFormulaire()` : voir `ouvrir-formulaire.ts`.
 */
import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useLocation } from "wouter";
import { ArrowLeft } from "lucide-react";
import { Icone } from "@/components/identite/Icone";
import { BlocConsentement, messageConsentManquant } from "@/components/socle/BlocConsentement";
import { ChampVille } from "@/components/socle/ChampVille";
import { Lien } from "@/components/socle/Lien";
import { CONTACT_VIDE, champsEnvoyes, lieuEnvoye } from "@/components/socle/champs";
import type { Contact, Lieu } from "@/components/socle/champs";
import { preparerFormulaire } from "@/components/socle/contrat";
import type { ReponsesFormulaire } from "@/components/socle/contrat";
import { ANCRE_FORMULAIRE, EVENEMENT_FORMULAIRE, reponsesEnAttente } from "@/components/socle/ouvrir-formulaire";
import { LANGUE, TEXTES_V2 as T } from "@/components/socle/textes";
import { SITE_CONFIG, phoneMention } from "@/data/config";
import { FORMULAIRE } from "@/data/formulaire";
import { telephone } from "@/data/navigation";
import { construireCharge, submitLead } from "@/lib/api";
import "@/styles/jetons.css";
import "@/components/socle/formulaire.css";

const F = preparerFormulaire(FORMULAIRE);
const { cles, etapes } = F;
const TOTAL = etapes.length;
/** Un double clic ne repond pas a deux questions. */
const DELAI_ETAPE = 300;
/** Largeur d'un mot, estimee en lettres : i, l, t comptent pour une demie, m et w pour une et demie. */
const largeur = (mot: string) => [...mot].reduce((n, l) => n + (/[iljtfrîïI]/.test(l) ? 0.5 : /[mw]/i.test(l) ? 1.5 : 1), 0);
/** Au-dela de neuf, le mot ne tient pas dans deux colonnes au telephone (mesure a 360 px sur 669 choix). */
const motLong = (texte: string) => texte.replace(/\u00ad/g, "").split(/[^\p{L}]+/u).some((mot) => largeur(mot) >= 9);

/** Le reglage des cles, lu par la garde v2 dans le HTML servi. */
export const signatureCles = () =>
  [cles.identite, cles.stepAnswers.join(","), cles.sansReponse, cles.rappel, cles.ville, cles.message, cles.messageVide, cles.messageNettoye ? "nettoye" : "brut"].join("|");

type Reponses = ReponsesFormulaire & { ville?: string };

/** Ne garde que les reponses que ce formulaire propose vraiment. */
function connues(r: ReponsesFormulaire): ReponsesFormulaire {
  const out: ReponsesFormulaire = {};
  for (const e of etapes) {
    if (e.type !== "choix") continue;
    const v = r[e.role];
    if (v && e.choix.some((c) => c.valeur === v)) out[e.role] = v;
  }
  return out;
}

function premiereSansReponse(r: Reponses): number {
  return etapes.findIndex((e) => (e.type === "choix" ? !r[e.role] : e.type === "ville" ? !r.ville : true));
}

/** Le lien « Rappelez-moi » du site laisse cette marque ; elle ne sert qu'une fois. */
function lireRappel(): boolean {
  try {
    if (sessionStorage.getItem("cta_rappel") !== "1") return false;
    sessionStorage.removeItem("cta_rappel");
    return true;
  } catch {
    return false;
  }
}

export function Formulaire({ choix, className }: { choix?: ReponsesFormulaire; className?: string }) {
  const [, aller] = useLocation();
  const racine = useRef<HTMLDivElement>(null);
  const id = useId();
  const [reponses, setReponses] = useState<Reponses>(() => connues(choix ?? {}));
  const [etape, setEtape] = useState(() => premiereSansReponse(connues(choix ?? {})));
  const [saisieVille, setSaisieVille] = useState("");
  const [lieu, setLieu] = useState<Lieu | null>(null);
  const [contact, setContact] = useState<Contact>(CONTACT_VIDE);
  const [consent, setConsent] = useState(false);
  const [piege, setPiege] = useState("");
  const [pret, setPret] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const derniere = useRef(0);
  const venuDuRappel = useRef(false);
  const courantes = useRef(reponses);
  courantes.current = reponses;

  const tel = telephone();
  const mention = phoneMention();

  /** Change d'etape a la demande du visiteur : la question prend la main. */
  const montrer = (n: number) => {
    derniere.current = Date.now();
    setErreur(null);
    setEtape(n);
    window.requestAnimationFrame(() => {
      racine.current?.querySelector<HTMLElement>(`[data-etape="${n}"] .f2-question`)?.focus({ preventScroll: true });
      racine.current?.scrollIntoView({ block: "nearest" });
    });
  };
  const tropTot = () => Date.now() - derniere.current < DELAI_ETAPE;

  const repondre = (r: Reponses) => {
    if (tropTot()) return;
    setReponses((avant) => ({ ...avant, ...r }));
    montrer(Math.min(etape + 1, TOTAL - 1));
  };

  useEffect(() => {
    setPret(true);
    const ouvrir = (r: ReponsesFormulaire) => {
      const gardees = connues(r);
      if (Object.keys(gardees).length === 0) return;
      const toutes = { ...courantes.current, ...gardees };
      setReponses(toutes);
      montrer(premiereSansReponse(toutes));
    };
    const surEvenement = (e: Event) => ouvrir((e as CustomEvent<ReponsesFormulaire>).detail ?? {});
    window.addEventListener(EVENEMENT_FORMULAIRE, surEvenement);
    const attente = reponsesEnAttente();
    if (attente) ouvrir(attente);
    return () => window.removeEventListener(EVENEMENT_FORMULAIRE, surEvenement);
  }, []);

  const validerVille = () => {
    if (!saisieVille.trim()) setErreur(T.erreurVille);
    else repondre({ ville: saisieVille });
  };

  const envoyer = async (e: FormEvent) => {
    e.preventDefault();
    /* Entree dans une etape cachee ou un envoi deja parti : rien ne part. */
    if (envoi || etape !== TOTAL - 1) return;
    setErreur(null);
    const nomComplet = cles.identite === "prenom-nom" ? `${contact.prenom.trim()} ${contact.nom.trim()}` : contact.nom;
    const incomplet = cles.identite === "prenom-nom" && (!contact.prenom.trim() || !contact.nom.trim());
    if (incomplet || nomComplet.trim().length < 2) return setErreur(T.erreurNom);
    if (contact.telephone.trim().length < (cles.telephoneMin ?? 1)) return setErreur(T.erreurTelephone);
    if (!consent) return setErreur(messageConsentManquant(LANGUE));
    if (cles.rappel === "lien-de-rappel") venuDuRappel.current ||= lireRappel();
    setEnvoi(true);
    try {
      await submitLead({
        ...construireCharge({
          formType: "hero",
          langue: LANGUE,
          ...champsEnvoyes(cles, reponses, contact, venuDuRappel.current),
          consent,
          piege,
        }),
        ...lieuEnvoye(lieu),
      });
      aller(F.pageMerci);
    } catch (err) {
      setErreur(err instanceof Error ? err.message : String(err));
      setEnvoi(false);
    }
  };

  const champ = (nom: keyof Contact, libelle: string, plus: { type?: string; requis?: boolean; auto?: string } = {}) => (
    <label className={nom === "prenom" || nom === "nom" ? "f2-libelle f2-moitie" : "f2-libelle"}>
      <span>
        {libelle}
        {plus.requis ? null : <small> ({T.facultatif})</small>}
      </span>
      {nom === "message" ? (
        <textarea
          className="f2-champ"
          rows={3}
          aria-describedby={`${id}-message-aide`}
          value={contact.message}
          onChange={(e) => setContact((c) => ({ ...c, message: e.target.value }))}
        />
      ) : (
        <input
          className="f2-champ"
          type={plus.type ?? "text"}
          autoComplete={plus.auto}
          required={plus.requis}
          value={contact[nom]}
          onChange={(e) => setContact((c) => ({ ...c, [nom]: e.target.value }))}
        />
      )}
    </label>
  );

  return (
    <div ref={racine} id={ANCRE_FORMULAIRE} className={className ? `f2 ${className}` : "f2"} data-cles={signatureCles()}>
      <div className="f2-tete">
        <p>{F.titre}</p>
        <p className="f2-compte">{T.etape(etape + 1, TOTAL)}</p>
      </div>
      <div className="f2-barre" aria-hidden="true">
        <span style={{ width: `${Math.round(((etape + 1) / TOTAL) * 100)}%` }} />
      </div>

      <noscript>
        <style>{".f2-etape{display:block!important}.f2-compte,.f2-barre,.f2-retour,.f2-suite,.f2 .f2-envoyer{display:none!important}"}</style>
        <p className="f2-sans-js">
          {T.sansJs}
          {tel ? (
            <>
              {" "}
              {T.sansJsAppel} <a href={tel}>{SITE_CONFIG.phone}</a>
              {mention ? ` (${mention})` : null}.
            </>
          ) : null}
        </p>
      </noscript>

      <form onSubmit={envoyer} noValidate>
        {etapes.map((e, n) => (
          <fieldset key={n} className="f2-etape" data-etape={n} data-courante={n === etape || undefined} aria-describedby={`${id}-${n}`}>
            <legend className="f2-question" tabIndex={-1}>
              {e.question}
            </legend>
            <p className="f2-aide" id={`${id}-${n}`}>
              {e.aide}
            </p>

            {e.type === "choix" ? (
              <div className="f2-choix" data-long={e.choix.some((c) => motLong(c.libelle)) || undefined}>
                {e.choix.map((c) => (
                  <button
                    key={c.valeur}
                    type="button"
                    value={c.valeur}
                    aria-pressed={reponses[e.role] === c.valeur}
                    onClick={() => repondre({ [e.role]: c.valeur })}
                  >
                    <Icone nom={c.icone} />
                    <span>
                      {c.libelle}
                      {c.detail ? <small>{c.detail}</small> : null}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}

            {e.type === "ville" ? (
              <>
                <ChampVille
                  libelle={e.question}
                  exemple={e.exemple}
                  valeur={saisieVille}
                  onValeur={(v, l) => {
                    setSaisieVille(v);
                    setLieu(l ?? null);
                  }}
                  onEntree={validerVille}
                />
                {/* Garder le curseur dans le champ : la liste se refermerait, et le bouton bougerait sous le clic. */}
                <button type="button" className="f2-bouton f2-suite" onMouseDown={(ev) => ev.preventDefault()} onClick={validerVille}>
                  {T.continuer}
                </button>
              </>
            ) : null}

            {e.type === "contact" ? (
              <div className="f2-contact">
                {cles.identite === "prenom-nom" ? (
                  <>
                    {champ("prenom", T.prenom, { requis: true, auto: "given-name" })}
                    {champ("nom", T.nom, { requis: true, auto: "family-name" })}
                  </>
                ) : (
                  <label className="f2-libelle">
                    <span>{T.nomComplet}</span>
                    <input
                      className="f2-champ"
                      type="text"
                      autoComplete="name"
                      required
                      value={contact.nom}
                      onChange={(ev) => setContact((c) => ({ ...c, nom: ev.target.value }))}
                    />
                  </label>
                )}
                {champ("telephone", T.telephone, { type: "tel", requis: true, auto: "tel" })}
                {champ("email", T.email, { type: "email", auto: "email" })}
                {cles.stepAnswers.includes("adresse") ? champ("adresse", T.adresse, { auto: "street-address" }) : null}
                {cles.message === "installation" ? null : (
                  <div>
                    {champ("message", T.message)}
                    {/* Hors du <label> : lue apres le nom du champ, pas dedans. Toujours la : rien ne bouge. */}
                    <p id={`${id}-message-aide`} className="f2-aide f2-aide-champ">
                      {T.messageAide}
                    </p>
                  </div>
                )}
                <div className="f2-consent">
                  <BlocConsentement
                    consent={consent}
                    onConsent={setConsent}
                    piege={piege}
                    onPiege={setPiege}
                    langue={LANGUE}
                    idSuffixe="-accueil"
                    lienConfidentialite={<Lien href={F.pageConfidentialite}>{T.confidentialite}</Lien>}
                  />
                </div>
                <button type="submit" className="f2-bouton f2-envoyer" disabled={!pret || envoi}>
                  {envoi ? T.envoi : T.envoyer}
                </button>
              </div>
            ) : null}
          </fieldset>
        ))}
        <p className="f2-erreur" role="alert">
          {erreur}
        </p>
        {etape > 0 ? (
          <button type="button" className="f2-retour" onClick={() => !tropTot() && montrer(etape - 1)}>
            <ArrowLeft aria-hidden="true" /> {T.retour}
          </button>
        ) : null}
      </form>
    </div>
  );
}
