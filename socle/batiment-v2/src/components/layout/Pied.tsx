/*
 * SOCLE BATIMENT V2 : le PIED DE PAGE.
 *
 * Bande de contact, quatre colonnes, FAQ, journal, A propos et Contact toujours
 * la, ligne legale. Les liens viennent de `src/data/pied.ts`, les couleurs de
 * `src/styles/jetons.css`. Aucun lien vers un autre site du parc.
 *
 * Le numero suit la regle de l'en-tete : `telephone()` nul, rien de
 * telephonique n'est rendu ; un site DE montre ses horaires d'intervention.
 *
 * `rappel` : le lien « Rappelez-moi » du site, s'il en a un. Il reste au site
 * parce qu'il marque la demande (`callback_requested`) et ouvre le formulaire.
 */
import type { CSSProperties, ReactNode } from "react";
import { Link } from "wouter";
import { Logo } from "@/components/identite/Logo";
import { Signature } from "@/components/identite/Signature";
import { HorairesIntervention } from "@/components/socle/HorairesIntervention";
import { preparerPied } from "@/components/socle/contrat";
import { TEXTES_V2 } from "@/components/socle/textes";
import { SITE_CONFIG, phoneMention } from "@/data/config";
import { CHEMIN_CONTACT, TEXTES, lienCanonique, telephone } from "@/data/navigation";
import { PIED } from "@/data/pied";

const COLONNES = preparerPied(PIED);
const { faq, journal, aPropos, contact } = PIED.toujours;

export function Pied({ rappel }: { rappel?: ReactNode }) {
  const tel = telephone();
  const mention = phoneMention();

  return (
    <footer className="s2-pied" data-forme={PIED.disposition ?? "colonnes"}>
      <span className="s2-signature" aria-hidden="true">
        <Signature place="pied" />
      </span>

      <div className="s2-bande">
        <div className="s2-cadre" data-hc-reserve>
          <div>
            <p className="s2-bande-titre">{PIED.bande.titre}</p>
            <p>{PIED.bande.texte}</p>
          </div>
          {tel ? (
            <p className="s2-bande-tel">
              <a href={tel}>{SITE_CONFIG.phone}</a>
              {mention ? <span>{mention}</span> : null}
            </p>
          ) : (
            <HorairesIntervention />
          )}
          <Link href={lienCanonique(CHEMIN_CONTACT)} className="s2-bouton">
            {TEXTES.devis}
          </Link>
          {rappel}
        </div>
      </div>

      <div className="s2-cadre s2-pied-corps" data-hc-reserve>
        <div className="s2-pied-marque">
          <Link href="/" aria-label={`${TEXTES.accueil} ${SITE_CONFIG.name}`}>
            <Logo />
          </Link>
          <p>{PIED.presentation}</p>
          {PIED.courriel ? <a href={`mailto:${SITE_CONFIG.email}`}>{SITE_CONFIG.email}</a> : null}
        </div>
        <nav
          className="s2-pied-colonnes"
          aria-label={TEXTES_V2.pied}
          style={{ "--s2-colonnes": COLONNES.length } as CSSProperties}
        >
          {COLONNES.map((c, i) => (
            <div key={c.titre}>
              <p id={`pied-${i}`}>{c.titre}</p>
              <ul aria-labelledby={`pied-${i}`}>
                {c.liens.map((l) => (
                  <li key={l.href}>
                    <Link href={lienCanonique(l.href)}>{l.libelle}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <ul className="s2-pied-toujours">
            {[faq, journal, aPropos, contact].map((l) => (
              <li key={l.href}>
                <Link href={lienCanonique(l.href)}>{l.libelle}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="s2-cadre s2-legal" data-hc-reserve>
        <p>
          © {new Date().getFullYear()} {SITE_CONFIG.name}. {TEXTES_V2.droits}
        </p>
        <ul>
          {PIED.legal.map((l) => (
            <li key={l.libelle}>
              {"href" in l ? (
                <Link href={lienCanonique(l.href)}>{l.libelle}</Link>
              ) : (
                <button type="button" onClick={l.action}>
                  {l.libelle}
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
