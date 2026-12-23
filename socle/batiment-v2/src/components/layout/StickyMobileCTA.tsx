/*
 * SOCLE BATIMENT V2 : la barre collante du bas, sur mobile.
 *
 * Celle de la v1.6.7, dans une region nommee : un lecteur d'ecran la trouve et la
 * saute. Les couleurs de WhatsApp viennent des jetons du site.
 *
 * Meme regle que l'en-tete : tout tient a `SITE_CONFIG.phone`. Vide, le
 * bouton « Appeler » n'existe pas et « Demande gratuite » prend toute la
 * largeur : AUCUN TROU, aucune moitie vide. Renseigne, les deux boutons se
 * partagent la rangee.
 *
 * Elle est cachee a partir de `lg`, la ou la barre d'en-tete porte deja le
 * numero ou le bouton « Appeler ».
 *
 * Regle du telephone du batiment (le proprietaire, 05.11.2026) : des que le numero
 * est renseigne, il est ECRIT en clair au-dessus des boutons, avec sa mention
 * (les horaires d'appel, « Lun-ven 10 h - 19 h »). Vide, ou `ligne: false`,
 * rien de telephonique n'est rendu.
 */
import { FileText, Phone } from "lucide-react";
import { CanalWhatsapp } from "@/components/socle/CanalWhatsapp";
import { Lien } from "@/components/socle/Lien";
import { TEXTES_V2 } from "@/components/socle/textes";
import { SITE_CONFIG, phoneMention } from "@/data/config";
import { CHEMIN_CONTACT, TEXTES, telephone } from "@/data/navigation";

export function StickyMobileCTA() {
  const tel = telephone();
  const mention = phoneMention();

  return (
    <div
      role="region"
      aria-label={TEXTES_V2.barre}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur lg:hidden"
    >
      {tel ? (
        <p className="mb-2 text-center text-xs leading-tight">
          <a href={tel} className="font-semibold hover:underline">
            {SITE_CONFIG.phone}
          </a>
          {mention ? <span className="text-muted-foreground"> · {mention}</span> : null}
        </p>
      ) : null}
      <div className="flex gap-2">
        {tel ? (
          <a
            href={tel}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-border py-3 text-sm font-semibold"
          >
            <Phone className="h-4 w-4" aria-hidden="true" /> {TEXTES.appeler}
          </a>
        ) : null}
        <CanalWhatsapp
          variante="icone"
          className="inline-flex h-[2.9rem] w-[2.9rem] shrink-0 items-center justify-center rounded-xl bg-[var(--socle-whatsapp)] text-[var(--socle-whatsapp-texte)]"
        />
        <Lien
          href={CHEMIN_CONTACT}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent py-3 text-sm font-semibold text-accent-foreground"
        >
          <FileText className="h-4 w-4" aria-hidden="true" /> {TEXTES.devis}
        </Lien>
      </div>
      <span className="sr-only">{SITE_CONFIG.responseText}</span>
    </div>
  );
}
