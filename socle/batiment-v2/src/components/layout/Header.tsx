/*
 * SOCLE BATIMENT V2 : l'EN-TETE et son mega menu.
 *
 * Le socle tient la structure et le comportement. Le site tient ses liens
 * (`src/data/menu.ts`), ses couleurs et ses mesures (`src/styles/jetons.css`),
 * son logo, ses icones et sa signature (`src/components/identite/`).
 *
 * === UN SEUL ARBRE DE LIENS ===
 *
 * `nav#menu-site` porte chaque lien UNE fois. La feuille `socle-v2.css` le
 * presente en panneaux a partir de 1024 px, en accordeon en dessous. Un second
 * menu cache mettrait 60 liens de plus dans chacune des centaines de pages.
 *
 * Les panneaux sont TOUJOURS dans le HTML servi. Fermes, ils portent `hidden` :
 * leurs liens sortent de la tabulation et de l'arbre d'accessibilite.
 * La carte et sa photo ne se rendent qu'a la premiere ouverture : menu ferme,
 * aucune image ne se charge.
 *
 * === LE COMPORTEMENT ===
 *
 *   survol   : ouvre et ferme avec un court delai (souris seulement) ;
 *   clic     : le titre mene a sa rubrique, le chevron ouvre et ferme ;
 *   doigt    : sur ordinateur, le premier toucher du titre ouvre le panneau,
 *              le second mene a la rubrique ; sur mobile, le titre est un lien ;
 *   clavier  : Entree ou Espace sur le chevron, fleche bas pour entrer dans le
 *              panneau, fleches pour s'y deplacer, Debut et Fin, Echap ferme et
 *              rend la main au bouton. Sortir de la famille la ferme.
 *
 * === CE QUI VIENT DE LA V1.6.7, INCHANGE ===
 *
 *   - le numero tient a `SITE_CONFIG.phone` : vide, ni numero, ni icone, ni
 *     invitation a appeler, et aucun trou ;
 *   - une page, un en-tete ; `aria-current="page"` sur la page servie ;
 *   - `data-hc-nav-open` sur <html> menu ouvert : le chat se retire ;
 *   - la place du chat (`reserve-widget.css`) ;
 *   - les liens a la forme `slashFinal` du site (composant `Lien`).
 */
import { useEffect, useRef, useState } from "react";
import type { FocusEvent, KeyboardEvent, MouseEvent, PointerEvent } from "react";
import { flushSync } from "react-dom";
import { useLocation } from "wouter";
import { ChevronDown, Menu as IconeMenu, Phone, X } from "lucide-react";
import { Icone } from "@/components/identite/Icone";
import { Logo } from "@/components/identite/Logo";
import { Signature } from "@/components/identite/Signature";
import { CanalWhatsapp } from "@/components/socle/CanalWhatsapp";
import { HorairesIntervention } from "@/components/socle/HorairesIntervention";
import { Lien } from "@/components/socle/Lien";
import { preparerMenu } from "@/components/socle/contrat";
import type { FamillePrete, GroupePret, LienMenu } from "@/components/socle/contrat";
import { TEXTES_V2 } from "@/components/socle/textes";
import { SITE_CONFIG, phoneMention } from "@/data/config";
import { MENU } from "@/data/menu";
import { CHEMIN_CONTACT, TEXTES, telephone } from "@/data/navigation";
import "@/styles/jetons.css";
import "@/components/socle/socle-v2.css";
import "@/components/socle/reserve-widget.css";

const FAMILLES = preparerMenu(MENU);

const ORDINATEUR = "(min-width: 64rem)";
const DELAI_OUVERTURE = 120;
const DELAI_FERMETURE = 260;
/** Un clic qui suit de pres l'ouverture au survol ne referme pas le panneau. */
const DELAI_REBOND = 500;

const surOrdinateur = () => window.matchMedia(ORDINATEUR).matches;

/** `/villes/` et `/villes` sont la meme page. */
function normaliserChemin(chemin: string): string {
  const sansParam = chemin.split(/[?#]/)[0] || "/";
  return sansParam === "/" ? "/" : sansParam.replace(/\/+$/, "");
}

/** La page visee ; rien pour une ancre, qui mene a un endroit d'une page et non a une page. */
const pageVisee = (href: string) => (href.includes("#") ? undefined : normaliserChemin(href));

/* Une seule famille est celle de la page : celle de son adresse (`href` et `debuts`),
 * la plus precise d'abord ; a defaut, celle dont le menu contient son lien. */
function familleActive(courant: string): FamillePrete | undefined {
  const debuts = FAMILLES.flatMap((f) => [f.href, ...(f.debuts ?? [])].map((href) => ({ f, base: pageVisee(href) })));
  const parAdresse = debuts.filter(({ base }) => base && (courant === base || courant.startsWith(`${base}/`)));
  return (
    parAdresse.sort((a, b) => b.base!.length - a.base!.length)[0]?.f ??
    FAMILLES.find((f) => [...f.groupes, ...(f.urgence ? [f.urgence] : [])].some((g) => g.liens.some((l) => pageVisee(l.href) === courant)))
  );
}

export function Header() {
  const [tiroir, setTiroir] = useState(false);
  const [ouverte, setOuverte] = useState<string | null>(null);
  /** Les panneaux deja ouverts une fois : leur carte et leur photo sont rendues. */
  const [vues, setVues] = useState<string[]>([]);
  const [emplacement] = useLocation();
  const courant = normaliserChemin(emplacement);
  const tel = telephone();
  const mention = phoneMention();

  const entete = useRef<HTMLElement>(null);
  const burger = useRef<HTMLButtonElement>(null);
  const delai = useRef<number | undefined>(undefined);
  const ouvertLe = useRef(0);
  const pointeur = useRef("");

  const ouvrir = (id: string) => {
    window.clearTimeout(delai.current);
    ouvertLe.current = Date.now();
    setOuverte(id);
    setVues((v) => (v.includes(id) ? v : [...v, id]));
  };
  const fermer = () => {
    window.clearTimeout(delai.current);
    setOuverte(null);
  };
  const toutFermer = () => {
    fermer();
    setTiroir(false);
  };
  const chevron = (id: string) =>
    entete.current?.querySelector<HTMLButtonElement>(`[aria-controls="menu-${id}"]`) ?? null;

  /** Changer de page referme tout : le menu survivrait a sa propre navigation. */
  useEffect(() => toutFermer(), [emplacement]);
  useEffect(() => () => window.clearTimeout(delai.current), []);

  /* Le contrat du chat : un attribut sur <html>, que son chargeur observe. */
  const menuOuvert = tiroir || ouverte !== null;
  useEffect(() => {
    document.documentElement.toggleAttribute("data-hc-nav-open", menuOuvert);
    return () => document.documentElement.removeAttribute("data-hc-nav-open");
  }, [menuOuvert]);

  /** Echap, toucher en dehors, et passage d'une presentation a l'autre. */
  useEffect(() => {
    if (!menuOuvert) return;
    const surTouche = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const dedans = entete.current?.contains(document.activeElement);
      const retour = tiroir ? burger.current : ouverte ? chevron(ouverte) : null;
      toutFermer();
      /* Un panneau ouvert a la souris ne vole pas le curseur d'un champ. */
      if (dedans) retour?.focus();
    };
    const dehors = (e: globalThis.PointerEvent) => {
      if (!entete.current?.contains(e.target as Node)) toutFermer();
    };
    const presentation = window.matchMedia(ORDINATEUR);
    document.addEventListener("keydown", surTouche);
    document.addEventListener("pointerdown", dehors);
    presentation.addEventListener("change", toutFermer);
    return () => {
      document.removeEventListener("keydown", surTouche);
      document.removeEventListener("pointerdown", dehors);
      presentation.removeEventListener("change", toutFermer);
    };
  }, [menuOuvert, tiroir, ouverte]);

  /** En accordeon, ouvrir une famille referme la precedente : son titre reste en vue. */
  useEffect(() => {
    if (ouverte && !surOrdinateur()) chevron(ouverte)?.scrollIntoView({ block: "nearest" });
  }, [ouverte]);

  const survol = (id: string | null) => (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || !surOrdinateur()) return;
    window.clearTimeout(delai.current);
    if (id === null) delai.current = window.setTimeout(fermer, DELAI_FERMETURE);
    else if (id !== ouverte) delai.current = window.setTimeout(() => ouvrir(id), DELAI_OUVERTURE);
  };

  const surTitre = (f: FamillePrete) => (e: MouseEvent) => {
    const doigt = pointeur.current === "touch";
    pointeur.current = "";
    if (aPanneau(f) && doigt && surOrdinateur() && ouverte !== f.id) {
      e.preventDefault();
      ouvrir(f.id);
      return;
    }
    toutFermer();
  };

  const surChevron = (id: string) => (e: MouseEvent) => {
    /* `detail` vaut 0 au clavier. */
    const rebond = e.detail > 0 && surOrdinateur() && Date.now() - ouvertLe.current < DELAI_REBOND;
    if (ouverte !== id) ouvrir(id);
    else if (!rebond) fermer();
  };

  /** Sortir au clavier : d'une famille sur ordinateur, de l'en-tete entier sur mobile. */
  const surSortie = (portee: "famille" | "entete") => (e: FocusEvent) => {
    const vers = e.relatedTarget as Node | null;
    if (!vers || !menuOuvert || e.currentTarget.contains(vers)) return;
    if (portee === "entete") toutFermer();
    else if (surOrdinateur()) fermer();
  };

  const surFleche = (f: FamillePrete) => (e: KeyboardEvent<HTMLLIElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const li = e.currentTarget;
    const cible = e.target as HTMLElement;
    const panneau = li.querySelector<HTMLElement>(".s2-panneau");
    const dedans = panneau?.contains(cible) ?? false;
    const aller = (el: Element | null | undefined) => {
      if (!el) return;
      e.preventDefault();
      (el as HTMLElement).focus();
    };

    if (!dedans) {
      if (e.key === "ArrowDown" && panneau) {
        e.preventDefault();
        flushSync(() => ouvrir(f.id));
        panneau.querySelector<HTMLElement>("a[href]")?.focus();
      } else if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && surOrdinateur()) {
        const titres = [...(li.parentElement?.querySelectorAll<HTMLElement>(".s2-titre") ?? [])];
        const i = titres.findIndex((t) => li.contains(t)) + (e.key === "ArrowRight" ? 1 : -1);
        aller(titres[(i + titres.length) % titres.length]);
      }
      return;
    }

    const liens = [...panneau!.querySelectorAll<HTMLElement>("a[href]")];
    const i = liens.indexOf(cible);
    if (e.key === "ArrowDown") aller(liens[Math.min(i + 1, liens.length - 1)]);
    else if (e.key === "ArrowUp") aller(i <= 0 ? chevron(f.id) : liens[i - 1]);
    else if (e.key === "Home") aller(liens[0]);
    else if (e.key === "End") aller(liens[liens.length - 1]);
    else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      const groupes = [...panneau!.querySelectorAll(".s2-groupe, .s2-carte")];
      const g = groupes.findIndex((x) => x.contains(cible)) + (e.key === "ArrowRight" ? 1 : -1);
      aller(groupes[g]?.querySelector("a[href]"));
    }
  };

  const active = familleActive(courant);
  const page = (href: string) => (pageVisee(href) === courant ? "page" : undefined);

  return (
    <header ref={entete} className="s2-entete" data-tiroir={tiroir || undefined} onBlur={surSortie("entete")}>
      <div className="s2-fine">
        {/* Ce qui n'entre pas sur une ligne passe a la suivante, masquee : rien n'est coupe. */}
        <div className="s2-cadre">
          <span>{MENU.zone}</span>
          <span>{TEXTES_V2.gratuite}</span>
          {tel ? (
            <span>
              {/* De 1024 a 1279 px, la barre n'a la place que du bouton : le numero s'ecrit ici. */}
              <a href={tel} className="s2-fine-tel">{SITE_CONFIG.phone}</a>
              {mention}
            </span>
          ) : null}
          {tel ? null : <HorairesIntervention />}
        </div>
      </div>

      <div className="s2-cadre s2-barre">
        <Lien href="/" className="s2-logo" aria-label={`${TEXTES.accueil} ${SITE_CONFIG.name}`} onClick={toutFermer}>
          <Logo />
        </Lien>

        <button
          ref={burger}
          type="button"
          className="s2-burger"
          aria-label={tiroir ? TEXTES.fermerMenu : TEXTES.ouvrirMenu}
          aria-expanded={tiroir}
          aria-controls="menu-site"
          onClick={() => (tiroir ? toutFermer() : setTiroir(true))}
        >
          {tiroir ? <X aria-hidden="true" /> : <IconeMenu aria-hidden="true" />}
        </button>

        <nav id="menu-site" className="s2-nav" aria-label={TEXTES.navigation}>
          <ul className="s2-familles">
            {FAMILLES.map((f) => (
              <li
                key={f.id}
                className="s2-famille"
                data-actif={active === f || undefined}
                data-ouverte={ouverte === f.id || undefined}
                onPointerEnter={survol(aPanneau(f) ? f.id : null)}
                onPointerLeave={survol(null)}
                onBlur={surSortie("famille")}
                onKeyDown={surFleche(f)}
              >
                <div className="s2-tete">
                  <Lien
                    href={f.href}
                    className="s2-titre"
                    aria-current={page(f.href)}
                    onPointerDown={(e: PointerEvent) => (pointeur.current = e.pointerType)}
                    onClick={surTitre(f)}
                  >
                    {f.libelleCourt ? (
                      <>
                        <span className="s2-long">{f.libelle}</span>
                        <span className="s2-court" aria-hidden="true">{f.libelleCourt}</span>
                      </>
                    ) : (
                      f.libelle
                    )}
                  </Lien>
                  {aPanneau(f) ? (
                    <button
                      type="button"
                      className="s2-chevron"
                      aria-label={TEXTES_V2.sousMenu(f.libelle)}
                      aria-expanded={ouverte === f.id}
                      aria-controls={`menu-${f.id}`}
                      onClick={surChevron(f.id)}
                    >
                      <ChevronDown aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
                {aPanneau(f) ? (
                  <Panneau famille={f} ouvert={ouverte === f.id} vu={vues.includes(f.id)} page={page} suivre={toutFermer} />
                ) : null}
              </li>
            ))}
          </ul>

          {/* Le numero et ses horaires dans le menu du telephone, comme en v1. */}
          <div className="s2-tiroir-pied">
            {tel ? (
              <p>
                <a href={tel}>{SITE_CONFIG.phone}</a>
                {mention ? <span>{mention}</span> : null}
              </p>
            ) : null}
            <CanalWhatsapp variante="plein" libelle={TEXTES.whatsapp} className="s2-whatsapp" />
          </div>
        </nav>

        <div className="s2-actions">
          {tel ? (
            <div className="s2-tel">
              <a href={tel}>
                <Phone aria-hidden="true" />
                <span className="s2-tel-mot">{TEXTES.appeler}</span>
                <span className="s2-tel-numero">{SITE_CONFIG.phone}</span>
              </a>
              {mention ? <span className="s2-tel-mention">{mention}</span> : null}
            </div>
          ) : null}
          <CanalWhatsapp variante="icone" className="s2-whatsapp-icone" />
          <Lien href={CHEMIN_CONTACT} className="s2-bouton" onClick={toutFermer}>
            {TEXTES.devis}
          </Lien>
        </div>
      </div>
      <span className="s2-signature" aria-hidden="true">
        <Signature place="entete" />
      </span>
    </header>
  );
}

const aPanneau = (f: FamillePrete) => f.groupes.length > 0 || f.urgence !== undefined;

function Panneau({
  famille,
  ouvert,
  vu,
  page,
  suivre,
}: {
  famille: FamillePrete;
  ouvert: boolean;
  vu: boolean;
  page: (href: string) => "page" | undefined;
  suivre: () => void;
}) {
  const forme = famille.disposition ?? "colonnes";
  const [montre, setMontre] = useState<LienMenu | null>(null);
  const montrer = forme === "liste-apercu" ? (l: LienMenu) => () => setMontre(l) : undefined;
  const groupe = (g: GroupePret, i: number | "u") => (
    <div key={i} className={g.urgence ? "s2-groupe s2-urgence" : "s2-groupe"}>
      <p id={`menu-${famille.id}-${i}`}>{g.titre}</p>
      <ul aria-labelledby={`menu-${famille.id}-${i}`}>
        {g.liens.map((l) => (
          <li key={l.href}>
            <Lien
              href={l.href}
              aria-current={page(l.href)}
              onClick={suivre}
              onPointerEnter={montrer?.(l)}
              onFocus={montrer?.(l)}
            >
              <Icone nom={l.icone} />
              {l.libelle}
            </Lien>
          </li>
        ))}
      </ul>
    </div>
  );
  const carte = famille.carte;
  const photo = montre?.apercu?.photo ?? carte?.photo;

  return (
    <div id={`menu-${famille.id}`} className="s2-panneau" data-forme={forme} hidden={!ouvert}>
      <div className="s2-panneau-corps">
        {famille.groupes.length > 0 ? <div className="s2-groupes">{famille.groupes.map(groupe)}</div> : null}
        {famille.urgence ? groupe(famille.urgence, "u") : null}
        {vu && carte && photo ? (
          <div className="s2-carte">
            <img
              key={photo.src}
              src={photo.src}
              srcSet={photo.srcSet}
              sizes="(min-width: 80rem) 28rem, 14rem"
              alt={photo.alt}
              width={photo.largeur}
              height={photo.hauteur}
              loading="lazy"
              decoding="async"
            />
            <div>
              <p className="s2-carte-titre">{montre?.apercu ? montre.libelle : carte.titre}</p>
              <p>{montre?.apercu?.texte ?? carte.texte}</p>
              <Lien href={carte.href ?? CHEMIN_CONTACT} className="s2-bouton" onClick={suivre}>
                {carte.bouton}
              </Lien>
            </div>
          </div>
        ) : null}
      </div>
      {famille.aide ? <p className="s2-aide">{famille.aide}</p> : null}
      {vu ? (
        <span className="s2-signature" aria-hidden="true">
          <Signature place="panneau" />
        </span>
      ) : null}
    </div>
  );
}
