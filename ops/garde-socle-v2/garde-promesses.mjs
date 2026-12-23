#!/usr/bin/env node
/**
 * GARDE DES PROMESSES (decision du proprietaire du 23.12.2026), francais et allemand.
 *
 * Un site du parc recoit une demande et la fait suivre : il ne promet rien au nom
 * de l'entreprise qui fera les travaux. Prix annonce avant, controle a la fin,
 * travaux garantis, attestation d'assurance, disponibilite immediate, delai
 * d'arrivee ou de reponse : refuses. Le conseil au client (« Demandez le prix avant », « Fragen
 * Sie nach ») et ce que le site fait lui-meme (« vous rappelle ») sont justes.
 *
 * Elle refuse aussi une phrase qui invite a ecrire un code d'entree, une cachette
 * de cle ou une absence, et une phrase qui invite a joindre une photo a la
 * demande. Le conseil n'excuse pas ces deux-la ; une interdiction est juste.
 *
 * En avis seulement, « feu » : fermer la porte dit avant l'ordre de sortir, ou un
 * escalier enfume sans rester, porte fermee, 118 et fenetre.
 *
 * Elle marche seule, sur n'importe quel dossier construit, socle v2 ou non :
 *   node garde-promesses.mjs <dist/public>
 * Options :
 *   --tout                refuse aussi ce qui n'est sinon qu'un avis : rapport ou
 *                         document promis, controle final, interlocuteur unique, transparence
 *   --sans </staedte/>    laisse de cote une famille de pages pas encore reecrite,
 *                         repetable ; la sortie le rappelle
 *   --scripts             lit aussi les fichiers JavaScript construits, pour la
 *                         disponibilite et les delais ; en avis, jamais en refus
 *   --exceptions <f>      sinon `scripts/promesses-exceptions.json` du dossier courant
 *   --json <f>            ecrit le detail
 *   --gaz <dossier>       a la place d'un build : lit des textes (textes/, src/...) et
 *                         n'y juge que le gaz, les flammes et le monoxyde
 *
 * Odeur de gaz : refuse, dans le meme passage, fermer un robinet ou couper le gaz,
 * ouvrir une fenetre, frapper chez les voisins, et renvoyer au formulaire
 * sans dire de sortir. La phrase commune passe. Flamme : refuse bougie, briquet ou
 * encens pour chercher un courant d'air ou un tirage. Monoxyde : un malaise pres d'un
 * appareil a combustion, ou un detecteur qui sonne, veut la sortie et le 144 ou le 118.
 * Une consigne de securite coupee dans un resume ou une description est refusee.
 *
 * Exceptions, une raison par ligne :
 *   [{ "phrase": "la phrase entiere", "page": "/adresse/", "raison": "pourquoi" }]
 * `page` est facultatif. Sans raison, la garde s'arrete.
 *
 * Elle lit, dans le HTML servi : le texte, les titres et descriptions, les textes
 * des images et des boutons, les donnees structurees. Les pages legales ne sont
 * pas lues. Aucune bibliotheque.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/* « \b » ne connait pas les lettres accentuees : une limite de mot pour les deux langues. */
const LIMITE = "(?:(?<=[\\p{L}\\p{N}])(?![\\p{L}\\p{N}])|(?<![\\p{L}\\p{N}])(?=[\\p{L}\\p{N}]))";
const re = (source) => new RegExp(source.replaceAll("\\b", LIMITE), "iu");
const ENTRE = (n) => `[^.;:!?]{0,${n}}`;

const FR = {
  prix: "(?:prix|tarif|montant|devis|coût|fourchette|supplément|majoration|frais)s?",
  avant: "(?:avant (?!le \\d)|à l'avance|d'avance|au préalable|préalablement)",
  travaux: "(?:travaux|travail|intervention|déplacement|réparation|remplacement|chantier|départ|visite|pose|dépannage)",
  qui: "(?:professionnel|technicien|intervenant|artisan|entreprise|plombier|couvreur|ramoneur|vitrier|serrurier|électricien|peintre|poseur|installateur|prestataire|spécialiste|équipe)s?",
};
/* « L'entreprise qui a couvert le toit » : un couvreur au travail, pas une assurance. */
const TOIT = " (?:le|la|les|un|une|des|votre|vos|ce|cette|ces|son|sa) (?:toits?|toitures?)\\b";
/* « Un contrôle en fin d'été » : un moment de l'annee, pas la fin du chantier. */
const HORS_SAISON = "(?! ?(?:l')?(?:été|hiver|automne|printemps)\\b)";
/* « Partagez les frais par écrit » : deux voisins entre eux, pas un prix annonce. */
const HORS_PARTAGE = "(?<!\\b(?:partagez|répartissez) (?:les |ces |vos |tous les )?)";
const DE = {
  preis: "(?:Preis\\p{L}*|Offerte|Kosten\\p{L}*|KV|Festpreis|\\p{L}*[zZ]uschl[aä]g\\p{L}*|Mehrkosten|Aufpreis|Tarif|Betrag|Angebot|Positionen)",
  avant: "(?:vorab|vorher|vorgängig|im Voraus|bevor|vor (?:dem|der|den|jedem|jeder|allen)?\\s?(?:kostenpflichtigen )?(?:Einsatz|Arbeit\\p{L}*|Beginn|Eingriff|Start|Montage|Reparatur|Anfahrt|Ausrücken|Termin|Auftrag))",
  wer: "(?:Fachbetrieb|Fachperson|Fachfirma|Betrieb|Handwerker|Monteur|Techniker|Glaser|Dachdecker|Installateur|Sanitär|Elektriker|Kaminfeger|Maler|Schlosser|Team)(?:s|e|es|en|er|ern|n|in|innen)?",
};

/* Une phrase entiere, deux-points et virgules compris. */
const LOIN = "[^.!?]{0,140}";
const INVITE = {
  fr: "(?:not(?:ez|er)|indiqu(?:ez|er)|précis(?:ez|er)|donn(?:ez|er)|écri(?:vez|re)|ajout(?:ez|er)|joign(?:ez|ent)|joindre|mentionn(?:ez|er)|signal(?:ez|er)|envoy(?:ez|er)|communiqu(?:ez|er)|transmett(?:ez|re)|(?:dans|via|par) (?:le |votre |la )?(?:formulaire|message|demande)|formulaire|champs? utiles?|dossier)",
  de: "(?:(?:nennen|geben|schreiben|notieren|ergänzen|vermerken|teilen|senden|beschreiben|fügen|legen|melden|erwähnen) Sie|\\p{L}*formular|in (?:der|die|Ihrer|Ihre) (?:Nachricht|Anfrage|Mitteilung)|angeben|nennen|mitteilen|beilegen|beschleunig\\p{L}+|helfen|hilft)",
};
const ACCES = {
  fr: "(?:digicodes?|codes? (?:d'(?:accès|entrée|alarme|immeuble)|de l'(?:alarme|immeuble)|de la porte|du portail)|cachettes? d(?:e la |es |e )clés?|clés? (?:cachée?s?|sous le paillasson|chez (?:le|un|votre) voisin)|(?:votre|vos) absences?|dates? d'absence|vous (?:êtes|serez) absente?s?|(?:logement|maison|appartement) (?:est |sera |reste )?(?:vide|inoccupée?))",
  de: "(?:\\p{L}*(?:türcode|zugangscode|eingangscode|alarmcode|zutrittscode)s?|code (?:der|zur|für die) (?:haustür|tür|alarmanlage)|schlüsselverstecks?|schlüssel (?:unter der matte|beim nachbarn)|(?:ihre|ihrer) abwesenheit(?:en)?|abwesenheiten|niemand zu hause|nicht zu hause)",
};

/*
 * [regle, langue, motif]. La phrase refusee par chaque motif est dans
 * preuve-promesses.mjs, au meme rang : ce fichier-ci se pose dans les sites, ou
 * leurs gardes des mots le lisent.
 */
export const REGLES = [
  /* 1. Le prix annonce ou convenu avant le deplacement ou les travaux. */
  ["prix", "fr", `\\b${FR.prix}\\b${ENTRE(40)}\\b(?:annonc|communiqu|confirm|valid|fix|présent|chiffr|donn|indiqu|précis|accept)ée?s?\\b${ENTRE(40)}\\b${FR.avant}`],
  ["prix", "fr", `${HORS_PARTAGE}\\b${FR.prix}\\b${ENTRE(40)}\\b(?:convenu|connu|établi|remis|défini|écrit)e?s?\\b${ENTRE(30)}\\b${FR.avant}`],
  ["prix", "fr", `\\b(?:devis|prix|tarif)s?(?: (?:clair|écrit|détaillé|gratuit|ferme|fixe|précis|complet)s?){0,2} avant (?:les |tous |tout |toute |votre |le |l'|chaque )?${FR.travaux}\\b`],
  ["prix", "fr", `\\b(?:annonce|communique|confirme|donne|indique|précise|fixe|chiffre|établit|remet|envoie|propose|présente)(?:nt|ons)?\\b${ENTRE(50)}\\b${FR.prix}\\b${ENTRE(50)}\\b${FR.avant}`],
  ["prix", "fr", `\\bvous (?:connaissez|savez|recevez)\\b${ENTRE(40)}\\b${FR.prix}\\b${ENTRE(40)}\\b${FR.avant}`],
  ["prix", "de", `\\b${DE.preis}\\b (?:immer |stets )?${DE.avant}`],
  ["prix", "de", `\\b${DE.preis}\\b${ENTRE(70)}\\b${DE.avant}${ENTRE(50)}\\b(?:genannt|mitgeteilt|kommuniziert|bestätigt|besprochen|ausgewiesen|vereinbart|festgelegt|bekannt|geklärt|angegeben|informiert)\\b`],
  ["prix", "de", `\\b(?:nennt|nennen|teilt|teilen|kommuniziert|kommunizieren|bestätigt|gibt|geben|erstellt|erstellen)\\b${ENTRE(60)}\\b${DE.preis}\\b${ENTRE(40)}\\b${DE.avant}`],
  ["prix", "de", `\\b(?:nennt|nennen|teilt|teilen|kommuniziert|bestätigt)\\b${ENTRE(40)}\\b${DE.avant}${ENTRE(40)}\\b${DE.preis}\\b`],
  ["prix", "de", `\\bSie (?:erhalten|bekommen|kennen|wissen)\\b${ENTRE(60)}\\b${DE.preis}\\b${ENTRE(40)}\\b${DE.avant}`],
  ["prix", "de", `\\b(?:Sie (?:erhalten|bekommen|kennen)|erhalten Sie)\\b${ENTRE(30)}\\b${DE.avant}${ENTRE(40)}\\b${DE.preis}\\b`],

  ["prix", "de", `\\b${DE.preis}\\b${ENTRE(40)}\\b(?:nennt|nennen|kommuniziert|teilt|folgt)\\b${ENTRE(40)}\\b${DE.avant}`],
  ["prix", "de", `\\b(?:Er|Dieser|Diese|Das|Anfahrt|Leistungsumfang)\\b${ENTRE(50)}\\b${DE.avant}${ENTRE(40)}\\b(?:genannt|mitgeteilt|kommuniziert)\\b`],
  ["prix", "de", `\\b${DE.avant}${ENTRE(50)}\\berhalten\\b${ENTRE(50)}\\b${DE.preis}\\b|\\b(?:vorab|vorher) in der Offerte\\b`],

  /* 2. Le controle, l'essai ou le nettoyage a la fin. */
  ["controle", "fr", `\\b(?:contrôle|test|essai|vérification|nettoyage)s?\\b${ENTRE(25)}\\b(?:à la fin|en fin (?:de|d')${HORS_SAISON}|systématique|avant (?:notre|son|le) départ)`],
  ["controle", "fr", `\\b(?:contrôle|vérifie|teste|nettoie|ramasse|évacue)(?:nt|ons)?\\b${ENTRE(60)}\\b(?:avant de (?:partir|quitter|descendre|repartir)|à la fin|en fin (?:de|d')${HORS_SAISON})`],
  ["controle", "fr", `\\bchantier (?:laissé |rendu )?(?:propre|nettoyé)\\b`],
  ["controle", "de", `\\b(?:zum|am) Schluss (?:wird|werden|erfolgt)\\b${ENTRE(80)}(?:\\b(?:kontrolliert|geprüft|gereinigt|getestet)\\b|\\p{L}*[kK]ontrolle\\b)`],
  ["controle", "de", `\\b(?:mit|samt)(?: \\p{L}+)? (?:Schluss|End|Abschluss)kontrolle\\b|\\b(?:inklusive|inkl\\.) \\p{L}*kontrolle\\b|\\bsauberer Abschluss\\b`],
  ["controle", "de", `\\b(?:prüft|kontrolliert|testet|reinigt)\\b${ENTRE(60)}\\b(?:am Schluss|zum Schluss|am Ende|vor der Abfahrt)\\b|\\bräumt\\b${ENTRE(40)}\\bauf\\b`],

  /* 3. Les travaux couverts ou garantis. */
  ["garantie", "fr", `\\b(?:travaux|(?:travail|résultat|ouvrage)s?)(?: (?:sont|est|toujours|entièrement|soignés? et))* (?:couvert|garanti)s?\\b|\\b(?:prestation|intervention|réparation|pose|satisfaction|qualité)s?(?: (?:sont|est|toujours|entièrement|soignées? et))* (?:couverte|garantie)s?\\b`],
  ["garantie", "fr", `\\b(?:nous|${FR.qui}|il|elle)\\b(?: vous)? (?:garantit|garantissent|garantissons|s'engage|s'engagent)\\b`],
  ["garantie", "fr", `\\b(?:avec garantie|garantie (?:incluse|comprise)|garantie sur (?:les travaux|nos|la pose|la réparation|le travail|la main))\\b`],
  ["garantie", "de", `\\b(?:Arbeit(?:en)?|Reparatur|Montage|Einsatz|Ergebnis|Qualität|Ausführung)(?: (?:ist|sind|immer|vollständig))* (?:garantiert|gedeckt|abgedeckt|versichert)\\b|\\bgarantierte[rsn]? (?:Arbeit|Qualität|Ausführung|Reparatur|Ergebnis)`],
  ["garantie", "de", `\\b(?:wir garantieren|(?:${DE.wer}) (?:garantiert|gewährt|bietet)${ENTRE(30)}(?:Garantie)?)\\b(?<=garantier(?:en|t)|Garantie)`],
  ["garantie", "de", `\\b(?:mit|inklusive|inkl\\.) (?:voller )?Garantie\\b|\\bGarantie (?:inklusive|inbegriffen)\\b|\\bGarantie auf (?:die |alle |unsere )?(?:Arbeit|Montage|Reparatur|Ausführung)|\\bGeltende Garantien\\b`],

  /* 4. L'assurance de l'entreprise, prouvee ou annoncee. */
  ["assurance", "fr", `\\battestations?\\b${ENTRE(40)}\\bassurance\\b${ENTRE(40)}\\b(?:sur (?:simple )?demande|disponible|fournie?|remise?|à disposition|présentée?)`],
  ["assurance", "fr", `\\b(?:assurance|RC)\\b${ENTRE(30)}\\b(?:sur (?:simple )?demande|attestée|prouvée|vérifiée)\\b`],
  ["assurance", "fr", `\\b${FR.qui}\\b(?: \\p{L}+){0,3} (?:assuré|couvert)e?s?\\b(?! par)(?!${TOIT})|\\bassurée?s? en (?:RC|responsabilité)`],
  ["assurance", "de", `\\b(?:Versicherungs(?:nachweis|bestätigung|bescheinigung)|Nachweis der (?:Haftpflicht|Versicherung)\\p{L}*)\\b${ENTRE(50)}\\b(?:auf (?:Wunsch|Anfrage|Verlangen)|verfügbar|vorgelegt|erhältlich|liegt vor)\\b`],
  ["assurance", "de", `\\bauf (?:Wunsch|Anfrage)\\b${ENTRE(50)}\\bVersicherungs(?:nachweis|bestätigung)`],
  ["assurance", "de", `\\bversicherte[rnms]? ${DE.wer}|\\b${DE.wer}\\b(?: \\p{L}+){0,3} (?:haftpflicht)?versichert\\b`],

  /* 5. La disponibilite immediate. */
  ["disponibilite", "fr", `\\b(?:disponible|joignable|ouvert|présent|à votre service|à votre disposition)s?\\b${ENTRE(20)}\\b(?:maintenant|immédiatement|tout de suite|en permanence|à toute heure|jour et nuit|en tout temps|de suite)\\b`],
  ["disponibilite", "fr", `\\b(?:disponibilité|intervention|dépannage|déplacement|service|aide|prise en charge)s? (?:immédiate?s?|instantanée?s?|jour et nuit|à toute heure)\\b`],
  ["disponibilite", "fr", `\\b24 ?h?(?:eures)? ?(?:/|sur|-) ?(?:24|7)\\b|\\b7 ?(?:j(?:ours)?)? ?(?:/|sur) ?7\\b`],
  ["disponibilite", "de", `\\b(?:jetzt|sofort|jederzeit|immer|durchgehend|ständig|rund um die Uhr)(?: für Sie)? (?:verfügbar|erreichbar|da|einsatzbereit|im Einsatz|vor Ort|bei Ihnen|für Sie da)\\b`],
  ["disponibilite", "de", `\\bSofort-?(?:einsatz|dienst|service)\\b|\\bsofortige[rsn]? (?:Hilfe|Einsatz|Verfügbarkeit|Anfahrt)\\b|\\b(?:kommt|kommen|hilft|helfen|rückt|rücken|starten|sind|ist)\\b(?: wir| Ihnen| zu Ihnen)? sofort\\b(?! (?:zu|nötig|sichtbar|not))`],
  ["disponibilite", "de", `\\b24 ?(?:h|Std\\.?|Stunden)? ?(?:/|-) ?(?:24|7)\\b|\\b24[- ]?(?:h|Stunden)[- ]?(?:Service|Notdienst|Dienst|Hilfe|Notruf|Pikett\\p{L}*)\\b|\\b24 Stunden (?:erreichbar|verfügbar|am Tag)|\\brund um die Uhr\\b|\\b7 Tage die Woche\\b`],

  /* 6. Le delai d'arrivee. */
  ["arrivee", "fr", `\\b(?:arriv\\p{L}+|sur place|chez vous|intervien\\p{L}+|intervention|déplace\\p{L}*|dépannage|se rend\\p{L}*)\\b${ENTRE(30)}\\b(?:en|sous|dans les|d'ici) (?:moins de |environ )?(?:\\d+|une|deux|trente|quelques|vingt|quarante) ?(?:min\\p{L}*|h|heures?)\\b`],
  ["arrivee", "fr", `\\b(?:arriv\\p{L}+|sur place|chez vous|intervien\\p{L}+|intervention|dépannage)\\b${ENTRE(30)}\\b(?:dans l'heure|le jour même|dans la journée|dans les plus brefs délais)\\b|\\bdélai d'(?:arrivée|intervention)\\b${ENTRE(15)}\\d`],
  ["arrivee", "de", `\\b(?:vor Ort|bei Ihnen|Ankunft|Anfahrt|Einsatz|kommt|kommen|eintreff\\p{L}+|trifft)\\b${ENTRE(30)}\\b(?:in|innert|innerhalb(?: von)?|binnen)(?: rund| etwa| ca\\.| weniger als)? (?:\\d+|einer?|zwei|dreissig|wenigen) ?(?:Min\\p{L}*|Std\\p{L}*|Stunden?)\\b`],
  ["arrivee", "de", `\\b(?:in|innert|innerhalb(?: von)?|binnen)(?: rund| etwa| ca\\.| weniger als)? (?:\\d+|einer?|zwei|dreissig|wenigen) ?(?:Min\\p{L}*|Std\\p{L}*|Stunden?)\\b${ENTRE(20)}\\b(?:vor Ort|bei Ihnen|da)\\b|\\b(?:vor Ort|bei Ihnen|Einsatz|Reparatur) (?:noch )?am (?:selben|gleichen) Tag\\b`],

  /* 7. Le delai de reponse ou de rappel. */
  ["reponse", "fr", `\\b(?:rappel\\p{L}*|réponse|répond\\p{L}*|recontact\\p{L}*|contacté?e?s?|revenons|revient|devis|offre)\\b${ENTRE(35)}\\b(?:sous|en|dans les|d'ici|en moins de) (?:moins de |environ )?(?:\\d+|une|deux|quelques|vingt-quatre|quarante-huit) ?(?:min\\p{L}*|h|heures?|jours?|j)\\b`],
  ["reponse", "fr", `\\b(?:rappel\\p{L}*|réponse|répond\\p{L}*|recontact\\p{L}*)\\b${ENTRE(35)}\\b(?:dans l'heure|le jour même|dans la journée|dans les plus brefs délais|immédiate?(?:ment)?|tout de suite)\\b`],
  ["reponse", "de", `\\b(?:Antwort\\p{L}*|antworte\\p{L}*|Rückruf|Rückmeldung|melde\\p{L}*|ruft|rufen|Offerte|zurück)\\b${ENTRE(35)}\\b(?:in|innert|innerhalb(?: von)?|binnen)(?: rund| etwa| ca\\.| weniger als)? (?:\\d+|einer?s?|zwei|wenigen|vierundzwanzig) ?(?:Min\\p{L}*|Std\\p{L}*|h|Stunden?|(?:Werk|Arbeits)?[tT]age?n?s?)\\b`],
  ["reponse", "de", `\\b(?:in|innert|innerhalb(?: von)?|binnen)(?: weniger als)? (?:\\d+|einer?s?|zwei|wenigen) ?(?:Min\\p{L}*|Std\\p{L}*|h|Stunden?|(?:Werk|Arbeits)?[tT]age?n?s?)\\b${ENTRE(35)}\\b(?:Antwort|Rückruf|Rückmeldung|zurück|antworte\\p{L}*)\\b|\\b(?:Antwort|Rückruf|Rückmeldung) (?:noch )?am (?:selben|gleichen) Tag\\b|\\bsofortige[rsn]? (?:Antwort|Rückruf|Rückmeldung)\\b`],

  /* « Soforthilfe » reste permis : c'est le nom des premiers gestes dans les guides. */

  /* 8. Ce que le client ne doit pas ecrire dans sa demande : codes, cles, absences. */
  ["acces", "fr", `\\b${INVITE.fr}${LOIN}\\b${ACCES.fr}\\b|\\b${ACCES.fr}\\b${LOIN}\\b${INVITE.fr}`],
  ["acces", "de", `\\b${INVITE.de}${LOIN}\\b${ACCES.de}\\b|\\b${ACCES.de}\\b${LOIN}\\b${INVITE.de}`],
  /* 9. Une photo a joindre : le formulaire n'en recoit pas. */
  ["photo", "fr", `\\b(?:joign\\p{L}+|joindre|envoy\\p{L}+|ajout\\p{L}+|téléverse\\p{L}*|transmett\\p{L}+|accompagn\\p{L}+|formulaire|contact)\\b${LOIN}\\bphotos?\\b|\\bphotos?\\b${LOIN}\\b(?:formulaire|bienvenues?|à joindre|jointes?)\\b|\\bphotos? si possible\\b`],
  ["photo", "de", `\\b(?:legen|fügen|senden|schicken|hängen|laden|ergänzen|\\p{L}*formular)\\b${LOIN}\\b(?:Fotos?|Bilder|Aufnahmen)\\b|\\b(?:Fotos?|Bilder|Aufnahmen)\\b${LOIN}\\b(?:\\p{L}*formular|beilegen|beifügen|mitsenden|anhängen|hochladen|mitschicken)\\b`],

  /* 10. Un avis, ou un refus avec --tout : ce que les gardes des sites tenaient en plus. */
  ["document", "fr", `\\b(?:rapport|compte[- ]rendu|certificat|photos?)s?\\b${ENTRE(25)}\\b(?:vous (?:est|sont) (?:remis|envoyé)|remise?s? (?:après|à la fin|en fin|sur place)|fournie?s? (?:après|à la fin))`],
  ["document", "fr", `\\bvous (?:recevez|remet|envoie|fournit|transmet)\\b${ENTRE(40)}\\b(?:devis|offre écrite|compte rendu|photos?|facture|rapport)`],
  ["document", "fr", `\\b(?:établit|fournit)\\b${ENTRE(30)}\\b(?:devis|facture|diagnostic|rapport)\\b|\\bannoncée?s? au devis\\b`],
  ["document", "de", `\\b${DE.wer} dokumentiert\\b|\\berhalten auf Wunsch\\b${ENTRE(40)}\\bRapport\\p{L}*`],
  ["document", "de", `\\b(?:Sie (?:erhalten|bekommen)|erhalten Sie|stellt|erstellt|liefert|übergibt)\\b${ENTRE(60)}\\b(?:\\p{L}*[bB]ericht|Rapport\\p{L}*|\\p{L}*[pP]rotokoll|Offerte|Kostenvoranschlag|Rechnung)\\b`],
  ["etape finale", "fr", "\\b(?:contrôle|test|essai|vérification|nettoyage)s? fina(?:l|ls|le|les|ux)\\b"],
  ["etape finale", "de", "\\b(?:Schluss|End|Abschluss)kontrolle\\b"],
  ["interlocuteur", "fr", `\\b(?:interlocuteur|contact) (?:local |technique )?unique\\b`],
  ["interlocuteur", "de", `\\b(?:fester|festem|einem|ein) Ansprechpartner\\b|\\b(?:im|in einem) (?:gleichen|selben|einzigen) Einsatz\\b`],
  ["transparence", "fr", `\\bsans (?:mauvaise )?surprise\\b|\\bsans frais cachés\\b|\\bprix (?:transparent|garanti)s?\\b|\\btransparence (?:des prix|tarifaire)\\b`],
  ["transparence", "de", `\\btransparente?[rsn]? (?:Offerte|Preis\\p{L}*|Kosten|Anfahrt\\p{L}*)|\\btransparent (?:im|vor|kommuniziert|aufgeführt|ausgewiesen)|\\bkeine versteckten\\b`],
].map(([regle, langue, source]) => ({ regle, langue, motif: new RegExp(re(source).source, "giu") }));

export const AVIS = new Set(["document", "etape finale", "interlocuteur", "transparence"]);

/* Le conseil au client : il demande, verifie, compare. */
const CONSEIL = {
  fr: re("\\b(?:demande[rz](?!s)|à demander|exige[rz]|convene[rz]|faites|faire préciser|vérifiez|comparez|comparer|gardez|conservez|notez|refusez|n'acceptez|assurez-vous|renseignez-vous|réclamez|fixez|clarifiez|obtenez|négociez|attendez|évitez|méfiez-vous)\\b"),
  de: re("\\b(?:\\p{L}+(?:en|ern|eln) Sie\\b(?<!(?:erhalten|bekommen|kennen|wissen|können|haben|sparen|erreichen|finden|profitieren) Sie)|erfragen|verlangen|vergleichen|abklären|anfordern|sollten?|gehör(?:t|en))\\b"),
};
/* Apres un conseil, une rupture ouvre une nouvelle affirmation, qui n'est plus un conseil. */
const RUPTURE = re("[;!]|\\b(?:nous|notre|nos|wir|unser\\p{L}*)\\b");
const NEGATION = re("\\b(?:ne|n'|pas|aucune?|jamais|sans|ni|kein\\p{L}*|nicht|nie|niemals|ohne)\\b|\\bn'");
/* Les numeros de secours officiels repondent vraiment jour et nuit. */
const SECOURS = re("\\b(?:112|117|118|144|145|1414|1415)\\b|\\bTox Info\\b");

/* Une administration ou une caisse a ses propres delais, fixes par la loi. */
const AUTORITE = re("\\b(?:commune|canton|autorités?|administration|office|tribunal|assurances?|assureur|caisse|Gemeinde|Kanton|Behörden?|Amt|Gericht|\\p{L}*[vV]ersicherung|Verwaltung)\\b");
/* Le formulaire est au site : il peut dire qu'il est ouvert a toute heure. */
const AU_SITE = re("\\b(?:formulaire|en ligne|site|\\p{L}*formular|online)\\b");

const SAISIE = new Set(["acces", "photo"]);
/* « N'oubliez pas de noter » invite, malgre sa negation. */
const RAPPEL = new RegExp(re("\\bn'oubliez pas\\b|\\bvergessen Sie nicht\\b").source, "giu");
/* Des photos pour un autre que l'entreprise. */
const DESTINATAIRE = re("\\b(?:commune|canton|autorités?|gérance|régie|syndic|bailleur|propriétaire|assurances?|assureur|Gemeinde|Kanton|Behörden?|\\p{L}*[vV]erwaltung|Vermieter\\p{L}*|Eigentümer\\p{L}*|\\p{L}*[vV]ersicherung)\\b");

/* « Gardez vos photos pour le rappel » : le conseil voulu. */
const GARDER = re("\\bgard(?:ez|er) (?:vos|les|des|ces) photos\\b|\\b(?:behalten|bewahren) Sie (?:die|Ihre) (?:Fotos|Bilder|Aufnahmen)\\b");

/** Les promesses d'une phrase : [{ regle, extrait }]. */
export function promesses(phrase, langue, champ = false) {
  const p = phrase.replace(/[\u00a0\u202f\u2009]/g, " ").replace(/[’ʼ]/g, "'").replace(/(?:https?:\/|(?<=^|\s))\/[a-z][^\s]*/g, " ").replace(/\s+/g, " ").trim();
  if (p.endsWith("?") || /^\S*[a-z0-9]-\S*$/.test(p)) return []; /* une question, ou le nom d'une adresse */
  const out = new Map();
  if (champ && ["fr", "de"].some((l) => (!langue || l === langue) && re(`\\b${ACCES[l]}\\b`).test(p)) && !NEGATION.test(p)) out.set("acces", p);
  for (const { regle, langue: l, motif } of REGLES) {
    if ((langue && l !== langue) || out.has(regle)) continue;
    for (const m of p.matchAll(motif)) {
      const avant = p.slice(0, m.index);
      const apres = p.slice(m.index + m[0].length);
      if (regle === "disponibilite" && (SECOURS.test(p) || AU_SITE.test(avant.slice(-40)))) continue;
      if (regle === "reponse" && AUTORITE.test(p)) continue;
      if (regle === "photo" && (DESTINATAIRE.test(p) || p.replace(GARDER, " ").search(motif) < 0)) continue;
      const dit = SAISIE.has(regle) ? (avant + m[0]).replace(RAPPEL, " ") : avant.split(/[,;:.!?]/).at(-1).slice(-40) + m[0];
      if (regle !== "transparence" && NEGATION.test(dit)) continue;
      if (SAISIE.has(regle)) { out.set(regle, m[0]); break; }
      const conseils = [...avant.matchAll(new RegExp(CONSEIL[l].source, "giu"))];
      const dernier = conseils.at(-1);
      if (dernier && !RUPTURE.test(avant.slice(dernier.index + dernier[0].length))) continue;
      if (CONSEIL[l].test(m[0]) || CONSEIL[l].test(apres.split(/[;!.]/)[0])) continue;
      out.set(regle, m[0]);
      break;
    }
  }
  return [...out].map(([regle, extrait]) => ({ regle, extrait }));
}

/* ------------------------------------------------------------------ */
/* Les textes d'une page servie                                         */
/* ------------------------------------------------------------------ */

const ENTITES = { amp: "&", quot: '"', apos: "'", nbsp: " ", lt: "<", gt: ">", rsquo: "'", laquo: "«", raquo: "»", hellip: "...", ndash: "-", mdash: "-", auml: "ä", ouml: "ö", uuml: "ü", eacute: "é", egrave: "è", agrave: "à" };
const decoder = (t) => t.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (tout, x, n, nom) => (x ? String.fromCodePoint(parseInt(x, 16)) : n ? String.fromCodePoint(Number(n)) : ENTITES[nom.toLowerCase()] ?? tout));
const EN_LIGNE = "a|abbr|b|em|i|small|span|strong|sup|sub|u|mark|time|wbr";

/** Le texte d'un morceau de HTML, une ligne par bloc ; une phrase en gras reste entiere. */
export function lignes(html) {
  return decoder(html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|svg|template)\b[\s\S]*?<\/\1>/gi, "\n")
    .replace(new RegExp(`</(?:${EN_LIGNE})>\\s*<(?=[a-z])`, "gi"), "\n<")
    .replace(new RegExp(`</?(?:${EN_LIGNE})\\b[^>]*>`, "gi"), "")
    .replace(/<[^>]+>/g, "\n")).split("\n");
}

/** Les textes des donnees structurees ; « ouvert de 00:00 a 23:59 » y dit 24h/24. */
export function textesStructures(html) {
  const out = [];
  const illisibles = [];
  for (const m of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let lu;
    try { lu = JSON.parse(m[1]); } catch (e) { illisibles.push(e.message); continue; }
    (function parcourir(v, cle) {
      if (typeof v === "string") { if (!cle.startsWith("@") && !/^https?:\/\//.test(v)) out.push(...lignes(v)); }
      else if (Array.isArray(v)) v.forEach((x) => parcourir(x, cle));
      else if (v && typeof v === "object") {
        if (/^00:00/.test(v.opens ?? "") && /^(?:23:59|24:00|00:00)/.test(v.closes ?? "")) out.push("openingHours 24h/24");
        for (const [k, x] of Object.entries(v)) parcourir(x, k);
      }
    })(lu, "");
  }
  return { textes: out, illisibles };
}

const phrases = (ligne) => ligne.replace(/\s+/g, " ").split(/(?<=[.!?])\s+(?=[\p{Lu}\d«"'(])/u).map((p) => p.trim()).filter((p) => p.length > 5);

/** Toutes les phrases d'une page, avec l'endroit ou elles sont. */
export function phrasesDePage(html) {
  const out = [];
  const ajouter = (ou, textes) => { for (const t of textes) for (const p of phrases(t)) out.push({ ou, phrase: p }); };
  /* Un champ qui porte ce nom le demande, sans verbe. */
  ajouter("champ", [...html.matchAll(/<label\b[^>]*>([\s\S]*?)<\/label>/gi)].flatMap((m) => lignes(m[1])));
  ajouter("champ", [...html.matchAll(/\splaceholder="([^"]+)"/gi)].map((m) => decoder(m[1])));
  ajouter("texte", lignes(html.replace(/<head\b[\s\S]*?<\/head>/i, "")));
  ajouter("titre", [...html.matchAll(/<title\b[^>]*>([^<]*)/gi)].map((m) => decoder(m[1])));
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    if (/\b(?:name|property)="(?:description|og:[a-z_:]*(?:title|description|alt)|twitter:[a-z:]*(?:title|description|alt))"/i.test(m[0])) ajouter("description", [decoder(m[0].match(/\bcontent="([^"]*)"/i)?.[1] ?? "")]);
  }
  ajouter("attribut", [...html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "").matchAll(/\s(?:alt|title|aria-label)="([^"]+)"/gi)].map((m) => decoder(m[1])));
  ajouter("donnees structurees", textesStructures(html).textes);
  return out;
}

/* ------------------------------------------------------------------ */
/* L'odeur de gaz                                                       */
/* ------------------------------------------------------------------ */

/*
 * Decision du proprietaire du 23.12.2026 : une seule consigne sur tout le parc. Pres
 * d'une odeur de gaz, rien ne fait fermer un robinet, ouvrir une fenetre, meme en
 * passant (21 h), ni frapper chez les voisins : on sort, puis on appelle de dehors.
 * Un texte technique qui ne parle ni d'odeur ni de fuite de gaz n'est pas juge.
 */
const ODEUR = re("\\b(?:(?:odeurs?|fuites?|émanations?) (?:suspectes? )?de gaz|(?:sent|sens|sentez|sentir) (?:le|du) gaz)\\b(?! (?:d'(?:égouts?|échappement)|brûlés?|de (?:combustion|fumée)))|\\b(?:Gasgeruch\\p{L}*|Gasaustritt\\p{L}*|Gaslecks?|nach (?:Erd)?gas|austretendes Gas)\\b|\\bGas (?:riech\\p{L}*|tritt aus)");
const FERMER = "(?:ferm(?:ez|er)|coup(?:ez|er)|tourn(?:ez|er)|arrêt(?:ez|er)|isol(?:ez|er))";
const ORGANE = "(?:robinet|vanne|arrivée|alimentation|compteur)";
const SCHLIESSEN = "(?:schliess\\p{L}*|schließ\\p{L}*|zudreh\\p{L}*|abdreh\\p{L}*|zugedreht|abgedreht|abstell\\p{L}*|absperren|unterbrech\\p{L}*|geschlossen|zu(?=\\s*(?:[,.;!]|und|$)))";
const GASHAHN = "(?:Gas(?:haupt)?(?:hahn|zufuhr|ventil|leitung|absperr\\p{L}*)|Haupt(?:gas)?(?:hahn|ventil|absperr\\p{L}*))";
/* [ce que le passage demande, motif] ; « robinet » seul ne compte que dans la phrase de l'odeur ou son paragraphe. */
const GESTES_GAZ = [
  ["fermer", re(`\\b${FERMER} (?:(?:d'abord|vite|aussitôt|immédiatement|aussi) )?(?:le |la |l'|votre )?(?:${ORGANE}(?: \\p{L}+)? (?:de |du ))?gaz\\b`)],
  ["fermer", re(`\\b${ORGANE}(?: \\p{L}+)? (?:de |du )gaz\\b[^.;!?]{0,40}\\b(?:à fermer|fermée?|fermer|couper|coupée?)\\b`)],
  ["fermer", re(`\\b${GASHAHN}\\b[^.;!?]{0,50}\\b${SCHLIESSEN}`)],
  ["fermer", re(`\\b(?:schliessen|schließen|drehen|stellen|sperren|unterbrechen|machen) Sie\\b[^.,;!?]{0,50}\\b(?:Gas|${GASHAHN})\\b`)],
  ["fermer", re("\\bGas (?:sofort |zuerst )?(?:abdrehen|abstellen|zudrehen|absperren|abschalten)\\b")],
  ["aerer", re("\\b(?:ouvr(?:ez|ir)|entrouvr(?:ez|ir))\\b[^.;!?]{0,40}\\b(?:portes?|fenêtres?)\\b|\\b(?:aér(?:ez|er)|ventil(?:ez|er))\\b")],
  ["aerer", re("\\b(?:Fenster|Türen?)\\b(?: und (?:Fenster|Türen?))?(?: \\p{L}+)? (?:öffnen|auf|aufmachen|aufreissen)\\b|\\böffnen Sie\\b[^.;!?]{0,40}\\b(?:Fenster|Türen?)\\b|\\b(?:durch|quer|stoss)?lüften\\b")],
  ["voisins", re("\\b(?:frapp|toqu|sonn|cogn)(?:ez|er)\\b[^.;!?]{0,40}\\bvoisin\\p{L}*")],
  ["voisins", re("\\b(?:klopf|klingel|läut)\\p{L}*[^.;!?]{0,40}\\bNachbar\\p{L}*|\\bNachbar\\p{L}*[^.;!?]{0,30}\\b(?:klopfen|klingeln|läuten|herausklopfen)\\b")],
];
const ROBINET_SEUL = re(`\\b${FERMER} (?:le |la |l'|votre )?${ORGANE}\\b|\\b(?:Haupt|Absperr)?(?:hahn|ventil)\\b[^.;!?]{0,20}\\b${SCHLIESSEN}|\\b(?:schliessen|drehen) Sie\\b[^.,;!?]{0,30}\\b(?:hahn|ventil)\\b`);
const EAU = re("\\b(?:eau|\\p{L}*wasser\\p{L}*)\\b");
const AUTRE_SUJET = re("\\b(?:monoxyde|fumées?|humidité|condensation|\\p{L}*monoxid|CO|Rauch\\p{L}*|Feuchtigkeit)\\b");
const SANS_ATTENDRE = new RegExp(re("\\b(?:sans (?:attendre|tarder|délai)|ohne zu zögern|n'oubliez pas|vergessen Sie nicht)\\b").source, "giu");
const PAR_UN_AUTRE = re("\\b(?:pompiers|distributeur|service du gaz|professionnel|Feuerwehr|Gasversorger|Pikettdienst|Fachperson|Fachbetrieb)\\b.*\\b(?:doi\\p{L}+|peu\\p{L}+|va|vont|vien\\p{L}+|wird|werden|darf|dürfen|muss|müssen|kann|können)\\b|\\b(?:laiss\\p{L}+|lassen Sie)\\b");
const FORMULAIRE = re("\\b(?:formulaire|\\p{L}*formular\\p{L}*|en ligne|online|Anfrage)\\b");
const SORTIR = re("\\b(?:sort(?:ez|ir)|quitt(?:ez|er)|évacu(?:ez|er)|dehors|verlassen|hinaus|raus|draussen|ins Freie)\\b");
/** Apres l'odeur, ce qu'on lit encore comme sa consigne. */
const SUITE = 8;

/** Les gestes dangereux d'un texte, donne ligne par ligne dans l'ordre de lecture. */
export function gestesGaz(textes) {
  const suite = textes.flatMap((t, n) => phrases(t.replace(/[\u00a0\u202f\u2009]/g, " ").replace(/[’ʼ]/g, "'").replace(/[*_#|]+/g, " ")).map((phrase) => ({ n, phrase })));
  const out = new Map();
  suite.forEach((odeur, i) => {
    if (!ODEUR.test(odeur.phrase)) return;
    /* Renvoyee au formulaire, dans sa phrase, la suivante ou la reponse a sa question, sans dire de sortir. */
    const pres = suite.slice(Math.max(0, i - 2), i + 5).filter((x) => x.n === odeur.n || (odeur.phrase.endsWith("?") && x.n > odeur.n && !x.phrase.endsWith("?")));
    if (!pres.some((x) => SORTIR.test(x.phrase))) {
      for (const x of pres.filter((y) => y === odeur || y === suite[i + 1])) {
        const m = x.phrase.endsWith("?") ? null : x.phrase.match(FORMULAIRE);
        if (m && !NEGATION.test(x.phrase.slice(0, m.index).split(/[,;:.!?]/).at(-1))) out.set(x.phrase, { regle: "gaz", phrase: x.phrase, extrait: m[0], geste: "formulaire, sans dire de sortir" });
      }
    }
    for (let j = Math.max(0, i - 2); j <= i + SUITE && j < suite.length; j += 1) {
      const { n, phrase } = suite[j];
      if (j < i && n !== odeur.n) continue;
      if (j > i && n !== odeur.n && phrase.endsWith("?")) break; /* la question suivante */
      if (phrase.endsWith("?") || (j !== i && AUTRE_SUJET.test(phrase))) continue;
      const p = phrase.replace(SANS_ATTENDRE, " ");
      const motifs = n === odeur.n && !EAU.test(p) ? [...GESTES_GAZ, ["fermer", ROBINET_SEUL]] : GESTES_GAZ;
      for (const [geste, motif] of motifs) {
        const m = p.match(motif);
        if (!m) continue;
        const avant = p.slice(0, m.index).split(/[,;:.!?]/).at(-1);
        if (NEGATION.test(avant + m[0]) || /^ (?:\p{L}+ )?nicht\b/u.test(p.slice(m.index + m[0].length)) || PAR_UN_AUTRE.test(avant)) continue;
        out.set(phrase, { regle: "gaz", phrase, extrait: m[0], geste });
        break;
      }
    }
  });
  return [...out.values()];
}

/*
 * Bougie, briquet, encens pour chercher un courant d'air ou un tirage, ou pour
 * lire les reflets d'un vitrage : le feu pres d'un rideau, d'un joint ou d'un
 * conduit. Une bande de papier fin, ou une lampe de poche, suffit.
 */
const FLAMME = re("\\b(?:bougies?(?! (?:d'(?:allumage|ionisation)|de préchauffage))|chandelles?|briquets?|allumettes?|encens|flamme nue|papier enflammé|Kerzen?|Kerzenflamme|Teelicht\\p{L}*|Feuerzeuge?|Streich(?:holz|hölzer)|Zündh(?:olz|ölzer)|Räucherst\\p{L}+|offene Flamme|brennendes Papier)\\b");
const ESSAI = re("\\b(?:pass(?:ez|er)|approch(?:ez|er)|promen(?:ez|er)|déplac(?:ez|er)|ten(?:ez|ir)|test(?:ez|er)?|vérifi(?:ez|er)|cherch(?:ez|er)|repér(?:ez|er)|détect(?:ez|er)|localis(?:ez|er)|vacill\\p{L}+|boug(?:e|es|ent|er|ez|eait|era)|halten|\\p{L}*führen|bewegen|voir|compt(?:ez|er)|sehen|sieht|zählen|prüf\\p{L}*|test\\p{L}*|such\\p{L}+|find\\p{L}+|erkenn\\p{L}+|aufspüren|flacker\\p{L}*|zeig\\p{L}+|hilft)\\b");
const AIR = re("\\b(?:courants? d'air|tirage|infiltrations?|fuites?|étanch\\p{L}*|joints?|air froid|fenêtres?|portes?|conduits?|cheminée|hotte|grilles?|Zugluft|Luftzug|Zug|undicht\\p{L}*|\\p{L}*dicht(?:ung|heit|igkeit)\\p{L}*|\\p{L}*fenster\\p{L}*|\\p{L}*türe?n?|Kamin\\p{L}*|Rahmen|kalte Luft|Lüftung\\p{L}*|Abzug|reflets?|Spiegelbild\\p{L}*|\\p{L}*schicht\\p{L}*)\\b");
/* L'essai a la bougie, nomme : son but est dit. */
const ESSAI_NOMME = re("\\b(?:(?:test|essai)s? (?:de la|à la|avec une|du|au) (?:bougie(?! d'(?:allumage|ionisation))|briquet|flamme)|(?:Kerzen|Flammen|Feuerzeug|Räucher)(?:test|probe)s?)\\b");
const RENONCER = re("\\b(?:évit(?:ez|er)|renonc(?:ez|er)|verzicht\\p{L}*|vermeid\\p{L}*)\\b");
const DECONSEILLE = re("\\b(?:nicht|ungeeignet|gefährlich|verboten|tabu|dangereu\\p{L}+|interdit\\p{L}*|à éviter|à proscrire|proscri\\p{L}+)\\b");

/** Les flammes qu'un texte fait servir a chercher l'air. */
export function gestesFlamme(textes) {
  const out = [];
  for (const t of textes) {
    const suite = phrases(t.replace(/[\u00a0\u202f\u2009]/g, " ").replace(/[’ʼ]/g, "'").replace(/[*_#|]+/g, " "));
    suite.forEach((phrase, i) => {
      const nomme = phrase.match(ESSAI_NOMME);
      const m = nomme ?? phrase.match(FLAMME);
      if (!m || phrase.endsWith("?")) return;
      const ensemble = `${phrase} ${suite[i + 1] ?? ""}`;
      if (!nomme && (!ESSAI.test(ensemble) || !AIR.test(ensemble))) return;
      const avant = phrase.slice(0, m.index).replace(SANS_ATTENDRE, " ").split(/[,;:.!?]/).at(-1);
      if (NEGATION.test(avant) || RENONCER.test(avant) || DECONSEILLE.test(phrase.slice(m.index + m[0].length))) return;
      out.push({ regle: "flamme", phrase, extrait: m[0], geste: "flamme" });
    });
  }
  return out;
}

/*
 * Monoxyde : maux de tete, nausees, vertiges pres d'un appareil a combustion, ou un
 * detecteur qui sonne. Le passage dit de sortir et donne le 144 ou le 118. « On
 * coupe l'appareil, on aere » ne suffit pas.
 */
const MALAISE = re("\\b(?:maux de tête|mal (?:à la|de) tête|nausées?|vertiges?|étourdissements?|Kopfschmerz\\p{L}*|Kopfweh|Übelkeit|Schwindel(?:gefühl\\p{L}*)?(?! (?:mit|von))|schwindlig)\\b");
const SONNE = re("\\b(?:(?:détecteurs?|avertisseurs?)(?! (?:de|d') ?(?:fumées?|mouvement|fuites?|eau|alarme|intrusion))|\\p{L}*(?:CO|monoxid|Gas)[-‑]?(?:Warn\\p{L}*|\\p{L}*melder)|CO[-‑]Alarm|Melder)\\b[^.;!?]{0,60}\\b(?:sonn\\p{L}+|se déclench\\p{L}+|retentit|en alarme|alarme|piep\\p{L}*|schlägt|anschlägt|ertönt|auslös\\p{L}*|Alarm)\\b|\\b(?:schlägt|piept|ertönt) (?:der|ein|Ihr) (?:CO|Gas|Kohlenmonoxid)[-‑]?\\p{L}*melder\\b");
const COMBUSTION = re("\\b(?:monoxyde|CO|gaz|mazout|chaudières?|poêles?|cheminées?|combustion|fumées?|brûleurs?|chauffe-eau|chauffages?|inserts?|conduits?|\\p{L}*monoxid\\p{L}*|\\p{L}*gas\\p{L}*|\\p{L}*heizung\\p{L}*|\\p{L}*[oö]fen|\\p{L}*ofens?|\\p{L}*kessel\\p{L}*|Kamin\\p{L}*|Cheminée\\p{L}*|Verbrennung\\p{L}*|Therme\\p{L}*|Rauch\\p{L}*)\\b");
const PILE = re("\\b(?:piles?|Batterien?)\\b");
const AU_DEHORS = re("\\b(?:à l'air libre|an die frische Luft)\\b");
const SECOURS_CO = re("\\b(?:144|118)\\b");

/** Les passages sur un malaise ou un detecteur qui sonne, sans la sortie ou sans le numero. */
export function gestesMonoxyde(textes) {
  const suite = textes.flatMap((t, n) => phrases(t.replace(/[\u00a0\u202f\u2009]/g, " ").replace(/[’ʼ]/g, "'").replace(/[*_#|]+/g, " ")).map((phrase) => ({ n, phrase })));
  const out = [];
  let jusqua = -1;
  suite.forEach(({ n, phrase }, i) => {
    const m = phrase.match(SONNE) ?? phrase.match(MALAISE);
    if (!m || i <= jusqua || PILE.test(phrase)) return;
    /* La phrase d'avant, puis la suite jusqu'a la question suivante. */
    let fin = i + 1;
    while (fin < suite.length && fin <= i + SUITE && !(suite[fin].phrase.endsWith("?") && suite[fin].n !== n)) fin += 1;
    const passage = suite.slice(Math.max(0, i - 2), fin);
    if (!SONNE.test(phrase) && !suite.slice(Math.max(0, i - 6), fin).some((x) => COMBUSTION.test(x.phrase))) return;
    jusqua = fin - 1;
    const sortie = passage.some((x) => SORTIR.test(x.phrase) || AU_DEHORS.test(x.phrase));
    const numero = passage.some((x) => SECOURS_CO.test(x.phrase));
    if (sortie && numero) return;
    out.push({ regle: "monoxyde", phrase, extrait: m[0], geste: [sortie ? "" : "ne dit pas de sortir", numero ? "" : "ni 144 ni 118"].filter(Boolean).join(", ") });
  });
  return out;
}

/*
 * Feu dans un batiment, un avis. Sortir vient avant « fermez la porte » : lue
 * d'abord, la porte retient dans la piece. Escalier enfume : on reste, porte
 * fermee, 118, a la fenetre. La porte d'un poele n'est pas une sortie.
 */
const INCENDIE = re("\\b(?:(?<!coupe-)feux?|incendies?|flammes?|fumées?|brûle|\\p{L}*brand|Brände|Feuer|Flammen|Rauch|brennt|Qualm)\\b");
const FERMER_PORTE = re("\\bferm(?:ez|er) (?:bien |vite |toujours |derrière vous )?(?:la|les|votre|vos|toutes les) portes?\\b(?! (?:du|de la|de l'|des|d'un|d'une) (?:foyer|poêle|four|insert|appareil|chaudière|cheminée|âtre|cendrier))|\\bschliessen Sie (?:die |alle |Ihre |jede |sofort )*(?!\\p{L}*(?:ofen|feuerraum|kamin|heiz|kessel|reinigungs|russ))\\p{L}*türe?n?\\b|\\b(?!\\p{L}*(?:ofen|feuerraum|kamin|heiz|kessel|reinigungs|russ))\\p{L}*türe?n? (?:hinter sich |sofort |gut )*(?:schliessen|zuziehen|zu)\\b");
const ESCALIER = re("\\b(?:cages? d'escaliers?|escaliers?|Treppen(?:haus|häuser|hauses)?)\\b");
const ENFUME = re("\\b(?:fumées?|enfumée?s?|Rauch|verraucht\\p{L}*|verqualmt\\p{L}*|Qualm)\\b");
const RESTER = re("\\b(?:rest(?:ez|er)|ne (?:sortez|descendez|prenez|passez|quittez) (?:pas|jamais)|bleib(?:en|t)|nicht (?:hinaus|ins Treppenhaus|durchs Treppenhaus))\\b");
const PORTE_FERMEE = re("\\bferm(?:ez|er|ée?s?)\\b[^.!?]{0,30}\\bportes?\\b|\\bportes? (?:bien )?fermées?\\b|\\btüre?n?\\b[^.!?]{0,20}\\b(?:zu|schliessen|geschlossen)\\b|\\bschliessen Sie\\b[^.!?]{0,30}\\btüre?n?\\b|\\bgeschlossene\\p{L}* türe?n?\\b");
const A_LA_FENETRE = re("\\b(?:fenêtres?|Fenster)\\b");
/** « Ne sortez pas » n'est pas l'ordre de sortir. */
const ordreDeSortir = (t) => { const m = t.match(SORTIR); return m && !NEGATION.test(t.slice(Math.max(0, m.index - 12), m.index)) ? m.index : -1; };

/** Les consignes de feu dont l'ordre ou un geste manque : des avis. */
export function gestesFeu(textes) {
  const suite = textes.flatMap((t) => phrases(t.replace(/[\u00a0\u202f\u2009]/g, " ").replace(/[’ʼ]/g, "'").replace(/[*_#|]+/g, " ")));
  const out = [];
  let jusqua = -1;
  suite.forEach((phrase, i) => {
    const autour = suite.slice(Math.max(0, i - 1), i + 5);
    if (ESCALIER.test(phrase) && ENFUME.test(phrase)) {
      if (phrase.endsWith("?")) autour.shift();
      const manque = [["rester", RESTER], ["la porte fermee", PORTE_FERMEE], ["le 118", re("\\b118\\b")], ["la fenetre", A_LA_FENETRE]].filter(([, m]) => !autour.some((x) => m.test(x))).map(([n]) => n);
      jusqua = i + 4;
      if (manque.length > 0) out.push({ regle: "feu", phrase, extrait: `escalier enfume, manque : ${manque.join(", ")}`, geste: "escalier" });
      return;
    }
    const m = phrase.match(FERMER_PORTE);
    if (!m || i <= jusqua || NEGATION.test(phrase.slice(Math.max(0, m.index - 12), m.index))) return;
    if (!suite.slice(Math.max(0, i - 3), i + 3).some((x) => INCENDIE.test(x))) return;
    if (suite.slice(Math.max(0, i - 4), i).some((x) => ordreDeSortir(x) >= 0)) return;
    const ici = ordreDeSortir(phrase);
    if (ici >= 0 && ici < m.index) return;
    out.push({ regle: "feu", phrase, extrait: "fermer la porte avant l'ordre de sortir", geste: "ordre" });
  });
  return out;
}

/** Les gestes dangereux : odeur de gaz, flamme, monoxyde. */
export const dangers = (textes) => [...gestesGaz(textes), ...gestesFlamme(textes), ...gestesMonoxyde(textes)];

/*
 * Une consigne de securite coupee par un resume : « appelez le 118 de … ». Coupee
 * veut dire : des points de suspension, un petit mot a la fin sans point, ou le
 * debut d'une phrase qui est entiere ailleurs dans le site. Un bloc que le style coupe
 * (`line-clamp-2`, `truncate`) compte aussi ; une autre feuille de style echappe.
 */
const APPELER = "(?:appel(?:ez|er)|compos(?:ez|er)|alert(?:ez|er)|rufen Sie|ruft|anrufen|wählen Sie|alarmieren Sie|alarmieren)";
const CONSIGNE_DITE = re(`\\b${APPELER}\\b[^.;!?]{0,70}\\b(?:112|117|118|144|145|dehors|draussen|pompiers|secours|Feuerwehr)\\b|\\b(?:112|117|118|144|145) (?:de|depuis|von) (?:dehors|draussen)\\b|\\b(?:118|144)\\b[^.;!?]{0,20}\\b(?:anrufen|wählen|alarmieren)\\b|\\bsort(?:ez|ir) (?:avec|tous|tout|immédiatement|du|de)\\b|\\bn'(?:allumez|actionnez|y touchez)\\b|\\bne (?:touchez|rallumez|réarmez|remettez|téléphonez)\\b|\\bremettez-le une seule fois\\b|\\balle hinaus\\b|\\bverlassen Sie (?:das|die|sofort)\\b|\\bkein(?:e|en)? (?:Licht|Schalter|Funken|Klingel)\\b|\\bnicht (?:berühren|anfassen|wieder einschalten)\\b|\\bnur einmal (?:wieder )?ein(?:schalten|legen)?\\b`);
const ODEUR_ANNONCEE = re("(?:odeur de gaz|gasgeruch)\\s*:\\s*(?:\\p{L}+['’]?\\s*){0,3}$");
const POINTS = /(?:…|\.{3})(?=["»”)\]]*\s*(?:$|\p{Lu}))/u;
const MOT_EN_L_AIR = re("\\b(?:le|la|les|l'|de|du|des|d'|et|ou|puis|à|au|aux|un|une|en|avec|sans|dans|pour|par|sur|qui|que|si|ne|n'|der|die|das|den|dem|des|und|oder|dann|von|vom|mit|zu|zum|zur|im|in|am|eine|einen|einem|ohne|bei|für)\\s*$");

/** Les consignes de securite coupees, parmi toutes les phrases d'un site. */
export function consignesCoupees(liste) {
  const net = (t) => t.replace(/[\u00a0\u202f\u2009]/g, " ").replace(/[’ʼ]/g, "'").replace(/\s+/g, " ").trim();
  const dites = [...new Set(liste.map(net))].filter((p) => CONSIGNE_DITE.test(p) || ODEUR_ANNONCEE.test(p.replace(/(?:…|\.{3}).*$/u, "")));
  return new Set(dites.filter((p) => {
    const points = p.match(POINTS);
    if (points) {
      const avant = p.slice(0, points.index);
      return (CONSIGNE_DITE.test(avant) || ODEUR_ANNONCEE.test(avant)) && !CONSIGNE_DITE.test(p.slice(points.index));
    }
    if (/[.!?:;)»"”]$/.test(p)) return false;
    return MOT_EN_L_AIR.test(p) || (p.length > 25 && dites.some((q) => q.length > p.length + 1 && q.startsWith(p) && /^[\p{L}\p{N}\s'-]/u.test(q.slice(p.length))));
  }));
}

const BLOC_COUPE = /<([a-z][a-z0-9]*)\b[^>]*\bclass="[^"]*(?<![\w-])(?:[a-z]+:)?(?:line-clamp-(?:\d+|\[[^\]]+\])|truncate)(?![\w-])[^"]*"[^>]*>([\s\S]*?)<\/\1>/gi;
/** Les consignes placees dans un bloc que le style coupe (idee de la garde de ramonage). */
export function consignesSousCoupe(html) {
  const h = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "");
  return [...h.matchAll(BLOC_COUPE)].map((m) => lignes(m[2]).join(" ").replace(/\s+/g, " ").trim()).filter((t) => CONSIGNE_DITE.test(t.replace(/[’ʼ]/g, "'")));
}

/** Les fichiers de textes, hors du site ou dans ses sources : gestes dangereux seulement. */
export function controlerTextes(dossier) {
  const out = [];
  let lus = 0;
  const racine = path.resolve(dossier);
  const fichiers = fs.statSync(racine).isFile() ? [""] : fs.readdirSync(racine, { recursive: true }).map(String).filter((f) => !/(?:^|[\\/])(?:node_modules|dist|\.git)[\\/]/.test(f)).sort();
  for (const f of fichiers) {
    const chemin = path.join(racine, f);
    if (!/\.(?:md|txt|csv|json|jsonl|html|[cm]?[jt]sx?)$/i.test(chemin) || !fs.statSync(chemin).isFile()) continue;
    lus += 1;
    const t = fs.readFileSync(chemin, "utf8");
    if (!/ga[sz]/i.test(t) && !FLAMME.test(t) && !ESSAI_NOMME.test(t) && !MALAISE.test(t) && !SONNE.test(t)) continue;
    const textes = /\.html$/i.test(chemin) ? [...lignes(t), ...textesStructures(t).textes]
      : /\.(?:json|jsonl|[cm]?[jt]sx?)$/i.test(chemin) ? [...chaines(t).flatMap((x) => x.split("\n")), ...(/x$/i.test(chemin) ? lignes(t) : [])]
        : t.split("\n");
    for (const x of dangers(textes)) out.push({ ...x, fichier: f || path.basename(chemin) });
  }
  return { lus, refus: out };
}

/* ------------------------------------------------------------------ */
/* Le site                                                              */
/* ------------------------------------------------------------------ */

const LEGALES = /^\/(?:mentions-legales|politique-[a-z-]+|confidentialite|conditions-[a-z-]+|cg[uv]|cookies|agb|impressum|datenschutz[a-z-]*|cookie-[a-z-]+|nutzungsbedingungen|rechtliches)(?:\/|\.html|$)/;

export function lireExceptions(fichier) {
  let lu;
  try { lu = JSON.parse(fs.readFileSync(fichier, "utf8")); } catch (e) { throw new Error(`${fichier} : illisible, ${e.message}`); }
  if (!Array.isArray(lu)) throw new Error(`${fichier} : une liste [{ "phrase", "raison" }] est attendue`);
  lu.forEach((x, i) => {
    if (typeof x?.phrase !== "string" || !x.phrase.trim()) throw new Error(`${fichier}, ligne ${i + 1} : « phrase » manque`);
    if (typeof x.raison !== "string" || x.raison.trim().length < 5) throw new Error(`${fichier}, « ${x.phrase.slice(0, 60)} » : « raison » manque`);
  });
  return lu;
}

const memePhrase = (t) => t.replace(/[\u00a0\u202f\u2009]/g, " ").replace(/[’ʼ]/g, "'").replace(/\s+/g, " ").trim();

const GESTES = { n: "\n", t: " ", r: " " };
/** Les chaines d'un fichier JavaScript construit, assez longues pour etre une phrase ; ni classes, ni traces d'icones. */
export function chaines(code) {
  return [...code.matchAll(/"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)]
    .map((m) => m[1] ?? m[2] ?? m[3])
    .filter((t) => t.length > 5 && t.length < 4000 && /\p{L}|\\/u.test(t) && !/(?:^|\s)[a-z:-]+-\d|^[Mm]-?[\d.]/.test(t))
    .map((t) => t.replace(/\$\{[^}]*\}/g, " ").replace(/\\(?:u\{([0-9a-f]+)\}|u([0-9a-f]{4})|x([0-9a-f]{2})|(.))/gi, (_, a, b, c, d) => (d === undefined ? String.fromCodePoint(parseInt(a ?? b ?? c, 16)) : GESTES[d] ?? d)));
}

const PAR_SCRIPT = new Set(["disponibilite", "arrivee", "reponse"]);
/** Disponibilite et delais ecrits dans le JavaScript, qui paraissent peut-etre apres l'affichage. */
export function promessesDesScripts(dossier, langue) {
  const out = new Map();
  for (const f of fs.readdirSync(dossier, { recursive: true }).filter((x) => /\.m?js$/.test(x))) {
    for (const t of new Set(chaines(fs.readFileSync(path.join(dossier, f), "utf8")).flatMap(lignes).flatMap(phrases))) {
      for (const x of promesses(t, langue)) if (PAR_SCRIPT.has(x.regle) && !out.has(t)) out.set(t, { regle: x.regle, phrase: t, extrait: x.extrait, pages: [f.split(path.sep).join("/")], ou: ["script"] });
    }
  }
  return [...out.values()];
}

/** Le controle d'un dossier construit. */
export function controlerPromesses(dossier, { exceptions = [], sans = [], tout = false, scripts = false } = {}) {
  const racine = path.resolve(dossier);
  const pages = fs.readdirSync(racine, { recursive: true }).filter((f) => f.endsWith(".html")).map((f) => f.split(path.sep).join("/")).sort();
  const trouvees = new Map();
  const jugees = new Map(); /* menu et pied reviennent sur chaque page : une phrase se juge une fois */
  const servies = new Set();
  let lues = 0;
  const consignes = [];
  const langues = new Set();
  for (const p of pages) {
    const adresse = `/${p.replace(/(^|\/)index\.html$/, "$1")}`;
    if (LEGALES.test(adresse) || sans.some((s) => adresse.startsWith(s))) continue;
    lues += 1;
    const html = fs.readFileSync(path.join(racine, p), "utf8");
    const lang = html.match(/<html\b[^>]*\blang="([a-z]{2})/i)?.[1].toLowerCase();
    const langue = lang === "fr" || lang === "de" ? lang : null;
    langues.add(langue);
    const dansLaPage = phrasesDePage(html);
    const noter = (regle, phrase, extrait, ou) => {
      const e = exceptions.findIndex((x) => memePhrase(x.phrase) === memePhrase(phrase) && (!x.page || x.page === adresse));
      if (e >= 0) return servies.add(e);
      const cle = `${regle}|${memePhrase(phrase)}`;
      if (!trouvees.has(cle)) trouvees.set(cle, { regle, phrase, extrait, pages: new Set(), ou: new Set() });
      trouvees.get(cle).pages.add(adresse);
      return trouvees.get(cle).ou.add(ou);
    };
    for (const t of consignesSousCoupe(html)) noter("coupee", t, "bloc coupe par le style", "style");
    for (const { ou, phrase } of dansLaPage) {
      if (ou !== "champ") consignes.push({ ou, phrase, noter });
      const id = `${langue}|${ou === "champ"}|${phrase}`;
      if (!jugees.has(id)) jugees.set(id, promesses(phrase, langue, ou === "champ"));
      for (const { regle, extrait } of jugees.get(id)) noter(regle, phrase, extrait, ou);
    }
    const texte = html.replace(/[\u00a0\u202f]|&nbsp;/g, " ");
    if (ODEUR.test(texte) || FLAMME.test(texte) || ESSAI_NOMME.test(texte) || MALAISE.test(texte) || SONNE.test(texte)) {
      const corps = lignes(html.replace(/<head\b[\s\S]*?<\/head>/i, ""));
      for (const [ou, textes] of [["texte", corps], ["donnees structurees", textesStructures(html).textes]]) for (const x of dangers(textes)) noter(x.regle, x.phrase, x.extrait, ou);
    }
    if (INCENDIE.test(texte)) for (const x of gestesFeu(lignes(html.replace(/<head\b[\s\S]*?<\/head>/i, "")))) noter(x.regle, x.phrase, x.extrait, "texte");
  }
  const coupees = consignesCoupees(consignes.map((x) => x.phrase));
  for (const { ou, phrase, noter } of consignes) if (coupees.has(memePhrase(phrase))) noter("coupee", phrase, phrase.slice(-40), ou);
  const toutes = [...trouvees.values()].map((x) => ({ ...x, pages: [...x.pages], ou: [...x.ou] })).sort((a, b) => a.regle.localeCompare(b.regle) || b.pages.length - a.pages.length);
  return {
    pages: lues,
    refus: toutes.filter((x) => x.regle !== "feu" && (tout || !AVIS.has(x.regle))),
    /* « feu » reste un avis, meme avec --tout, et se lit en premier. */
    avis: toutes.filter((x) => x.regle === "feu" || (!tout && AVIS.has(x.regle))).sort((a, b) => (b.regle === "feu") - (a.regle === "feu")),
    scripts: scripts
      ? promessesDesScripts(racine, langues.size === 1 ? [...langues][0] : null).filter((x) => !toutes.some((y) => memePhrase(y.phrase) === memePhrase(x.phrase)) && !exceptions.some((y) => memePhrase(y.phrase) === memePhrase(x.phrase)))
      : [],
    inutiles: exceptions.filter((_, i) => !servies.has(i)),
  };
}

function principal() {
  const args = process.argv.slice(2);
  const o = { sans: [], tout: false };
  let dossier = null;
  let json = null;
  let fichier = null;
  let gaz = null;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--sans") o.sans.push(args[(i += 1)]);
    else if (args[i] === "--exceptions") fichier = args[(i += 1)];
    else if (args[i] === "--json") json = args[(i += 1)];
    else if (args[i] === "--gaz") gaz = args[(i += 1)] ?? "";
    else if (args[i] === "--tout") o.tout = true;
    else if (args[i] === "--scripts") o.scripts = true;
    else if (!args[i].startsWith("--")) dossier = args[i];
    else throw new Error(`option inconnue : ${args[i]}`);
  }
  if (gaz !== null) {
    if (!fs.existsSync(gaz)) throw new Error(`--gaz attend un dossier de textes, introuvable : ${gaz}`);
    const r = controlerTextes(gaz);
    if (r.lus === 0) throw new Error("aucun texte lu");
    if (json) fs.writeFileSync(json, `${JSON.stringify(r, null, 1)}\n`);
    if (r.refus.length === 0) return console.log(`GARDE_GAZ_OK ${r.lus} fichier(s) lus, ni geste dangereux pres d'une odeur de gaz, ni flamme pour chercher l'air, ni malaise sans la sortie et le numero`);
    console.error(`GARDE_GAZ_FAIL ${r.refus.length} phrase(s), ${r.lus} fichier(s) lus :`);
    for (const x of r.refus) console.error(`  - ${x.fichier} : « ${x.phrase.slice(0, 260)} » [${x.geste}]`);
    if (r.refus.some((x) => x.regle === "gaz")) console.error("Gaz : mettre la consigne commune, au mot pres : CONSIGNES.gaz, src/components/socle/consignes.ts.");
    if (r.refus.some((x) => x.regle === "monoxyde")) console.error("Monoxyde : dire de sortir d'abord, puis d'appeler de dehors le 144 ou le 118.");
    if (r.refus.some((x) => x.regle === "flamme")) console.error("Flamme : une bande de papier fin montre le meme courant d'air, une lampe de poche les memes reflets.");
    process.exit(1);
  }
  if (!dossier || !fs.existsSync(dossier)) throw new Error("usage : node garde-promesses.mjs <dossier construit> [--tout] [--scripts] [--sans /famille/] [--exceptions f] [--json f]");
  if (o.sans.some((s) => !/^\/.+/.test(s ?? ""))) throw new Error("--sans attend une famille de pages, par exemple /staedte/");
  fichier ??= fs.existsSync("scripts/promesses-exceptions.json") ? "scripts/promesses-exceptions.json" : null;
  if (fichier) o.exceptions = lireExceptions(fichier);
  const r = controlerPromesses(dossier, o);
  if (json) fs.writeFileSync(json, `${JSON.stringify(r, null, 1)}\n`);
  if (r.pages === 0) throw new Error("aucune page lue");
  const dire = (x) => `${x.regle} : « ${x.phrase.slice(0, 200)} » [${x.pages.length} page(s), ${x.pages[0]}, ${x.ou.join(" et ")}]`;
  for (const s of o.sans) console.log(`avis : pages ${s} laissees de cote`);
  for (const x of r.inutiles) console.log(`avis : exception qui ne sert plus, a retirer : « ${x.phrase.slice(0, 100)} »`);
  for (const x of r.avis.slice(0, 20)) console.log(`avis : ${dire(x)}${x.regle === "feu" ? ` : ${x.extrait}` : ""}`);
  for (const x of r.scripts.slice(0, 20)) console.log(`avis : dans le JavaScript, a verifier a l'ecran : ${x.regle} « ${x.phrase.slice(0, 160)} » [${x.pages[0]}]`);
  if (r.scripts.length > 20) console.log(`avis : (+${r.scripts.length - 20} dans le JavaScript, tout voir : --json)`);
  if (r.avis.length > 20) console.log(`avis : (+${r.avis.length - 20}, tout voir : --json)`);
  if (r.refus.length > 0) {
    console.error(`GARDE_PROMESSES_FAIL ${r.refus.length} phrase(s) promettent au nom de l'entreprise, ou demandent ce qui ne doit pas s'ecrire :`);
    for (const x of r.refus.slice(0, 60)) console.error(`  - ${dire(x)}`);
    if (r.refus.length > 60) console.error(`  (+${r.refus.length - 60}, tout voir : --json)`);
    console.error("En faire un conseil au client (« Demandez... », « Fragen Sie... »), ou l'ecrire dans promesses-exceptions.json avec sa raison. Regle « gaz » : mettre la consigne commune, CONSIGNES.gaz. Regle « flamme » : une bande de papier fin ou une lampe de poche a la place. Regle « monoxyde » : dire de sortir et donner le 144 ou le 118. Regle « coupee » : ecrire la consigne entiere, ou un resume qui n'en parle pas. Regles « acces » et « photo » : retirer l'invitation.");
    process.exit(1);
  }
  console.log(`GARDE_PROMESSES_OK ${r.pages} page(s) lues, aucune promesse au nom de l'entreprise`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    principal();
  } catch (e) {
    console.error(`GARDE_PROMESSES_FAIL ${e.message}`);
    process.exit(1);
  }
}
