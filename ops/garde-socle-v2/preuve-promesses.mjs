#!/usr/bin/env node
/**
 * PREUVES de la garde des promesses : pour chaque regle et chaque langue, une
 * phrase refusee par motif, et des phrases acceptees ; puis les endroits lus, les exceptions et les options.
 *
 *   node ops/garde-socle-v2/preuve-promesses.mjs
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AVIS, REGLES, consignesCoupees, consignesSousCoupe, controlerPromesses, promesses, gestesFeu, gestesFlamme, gestesGaz, gestesMonoxyde } from "./garde-promesses.mjs";

const garde = path.join(path.dirname(fileURLToPath(import.meta.url)), "garde-promesses.mjs");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "preuve-promesses-"));
let rates = 0;
const dire = (ok, nom, detail = "") => {
  if (!ok) rates += 1;
  console.log(`${ok ? "OK  " : "RATE"} ${nom}${detail ? ` : ${detail}` : ""}`);
};

/* 1. Chaque motif refuse sa phrase : le motif de rang n, la phrase de rang n. */
const REFUSEES = [
  "Le prix est annoncé avant le déplacement.",
  "Prix convenu avant l'intervention",
  "Devis écrit avant travaux",
  "L'artisan vous communique son tarif avant de se déplacer.",
  "Vous connaissez le prix avant de vous engager.",
  "Preis vor dem Einsatz",
  "Zuschläge werden vorab mitgeteilt.",
  "Die Fachperson nennt den Preis vor der Anfahrt.",
  "Der Fachbetrieb nennt Ihnen vorab den Preis.",
  "Sie erhalten eine Offerte vor Beginn der Arbeiten.",
  "Vor der Arbeit erhalten Sie vorab eine Offerte.",
  "Zuschläge nennt der Fachbetrieb vor Beginn.",
  "Er wird immer vor dem Einsatz kommuniziert.",
  "Vor Beginn jeder Arbeit erhalten Kunden einen Kostenvoranschlag.",
  "Un contrôle est fait à la fin.",
  "L'artisan teste l'installation avant de partir.",
  "Chantier laissé propre",
  "Zum Schluss wird alles geprüft.",
  "Reparatur mit Schlusskontrolle",
  "Der Fachbetrieb prüft alles am Schluss.",
  "Tous les travaux sont garantis.",
  "L'entreprise garantit une pose étanche.",
  "Réparation avec garantie",
  "Alle Arbeiten sind garantiert.",
  "Wir garantieren eine dichte Montage.",
  "Reparatur mit Garantie",
  "Attestation d'assurance sur demande",
  "Assurance RC vérifiée",
  "Des artisans qualifiés et assurés",
  "Versicherungsnachweis auf Anfrage",
  "Auf Wunsch erhalten Sie den Versicherungsnachweis.",
  "Versicherte Fachbetriebe",
  "Un serrurier disponible maintenant",
  "Dépannage immédiat",
  "Dépannage 24h/24",
  "Elektriker jetzt verfügbar",
  "Wir kommen sofort.",
  "Notdienst rund um die Uhr",
  "Sur place en 30 minutes",
  "Intervention dans l'heure",
  "Der Glaser ist vor Ort in 30 Minuten.",
  "Innert 60 Minuten bei Ihnen",
  "Rappel sous 24 h",
  "Réponse dans l'heure",
  "Antwort innert 24 Stunden",
  "Innert 24 Stunden rufen wir Sie zurück.",
  "Notez digicode et étage dans le formulaire.",
  "Fotos und Zugangscode im Formular verkürzen die Vorbereitung.",
  "Joignez une photo à votre demande.",
  "Beschreiben Sie Ihre Anlage und legen Sie ein Foto bei.",
  "Un rapport vous est remis.",
  "Vous recevez un compte rendu.",
  "Le professionnel fournit une facture détaillée.",
  "Der Fachbetrieb dokumentiert Einsatzzeit und Material.",
  "Auf Wunsch erhalten Sie einen Einsatzbericht.",
  "Le contrôle final",
  "Die Schlusskontrolle",
  "Un interlocuteur unique",
  "Ein Ansprechpartner",
  "Un prix sans surprise",
  "Transparente Preise",
];
dire(REFUSEES.length === REGLES.length, "une phrase refusee par motif", `${REFUSEES.length} et ${REGLES.length}`);
REGLES.forEach((r, i) => {
  dire(new RegExp(r.motif.source, "iu").test(REFUSEES[i] ?? "") && promesses(REFUSEES[i], r.langue).some((x) => x.regle === r.regle), `rouge ${r.langue} ${r.regle}`, REFUSEES[i]);
});

/* 2. Ce qui est juste, regle par regle. */
const ACCEPTES = {
  prix: {
    fr: ["Demandez la fourchette de prix avant le déplacement.", "Le prix avant travaux : à demander par écrit.", "Un professionnel de votre région vous rappelle.", "Le prix dépend de l'accès et de la pièce.", "Le devis est-il établi avant les travaux ?", "Le tarif fixé avant le 1er janvier 2026 ne vaut plus."],
    de: ["Fragen Sie vor der Anfahrt nach dem Preisrahmen.", "Preisrahmen vor der Anfahrt erfragen", "Eine gute Offerte nennt Material und Arbeit einzeln.", "Kennen Sie den Preis, bevor die Arbeit beginnt?", "Verlangen Sie die Offerte vor Beginn der Arbeiten schriftlich.", "Der Termin wird vor dem Einsatz bestätigt.", "Er schliesst den Haupthahn vor der Reparatur."],
  },
  controle: {
    fr: ["Demandez à voir le contrôle à la fin.", "Le ramoneur contrôle le conduit une fois les pompiers repartis.", "Le contrôle périodique est prévu par le canton."],
    de: ["Lassen Sie sich die Kontrolle am Schluss zeigen.", "Die periodische Kontrolle schreibt der Kanton vor."],
  },
  garantie: {
    fr: ["Demandez quelle garantie couvre les travaux.", "Le site ne garantit pas le résultat.", "Un délai de pose garanti, sans confirmation"],
    de: ["Fragen Sie nach der Garantie auf die Arbeit.", "Die Frist für Mängel steht im Obligationenrecht."],
  },
  assurance: {
    fr: ["Demandez l'attestation d'assurance avant les travaux, sur demande écrite.", "Comparez : la formation, l'attestation d'assurance, les documents remis à la fin.", "Votre assurance ménage couvre parfois le bris de glace."],
    de: ["Verlangen Sie den Versicherungsnachweis vor den Arbeiten.", "Betriebsunterbrechung kann versichert sein.", "Die Gebäudeversicherung deckt Sturmschäden."],
  },
  disponibilite: {
    fr: ["Le formulaire est ouvert à toute heure.", "Demandez si l'entreprise intervient 24h/24.", "Tox Info Suisse répond au 145, 24h/24.", "Aucun service 24h/24 n'est promis.", "Coupez immédiatement l'arrivée d'eau."],
    de: ["Das Formular ist jederzeit verfügbar.", "Fragen Sie, ob der Betrieb rund um die Uhr arbeitet.", "Tox Info Suisse, Telefon 145, rund um die Uhr.", "Drehen Sie sofort den Haupthahn zu.", "schluesseldienst-24-7", "Weiter zu /anliegen/schluesseldienst-24-7/", "Rufen Sie sofort die Nummer 118 an.", "Sinnvolle Soforthilfe bei verstopftem Abfluss", "Kein Notdienst rund um die Uhr."],
  },
  arrivee: {
    fr: ["Demandez en combien de temps il peut être sur place.", "La date se fixe avec vous.", "Laissez agir 30 minutes.", "Un professionnel vous rappelle."],
    de: ["Fragen Sie, wann jemand vor Ort sein kann.", "Lassen Sie das Mittel 30 Minuten einwirken.", "Der Termin wird mit Ihnen vereinbart."],
  },
  reponse: {
    fr: ["Un professionnel de votre région vous rappelle.", "Demandez sous combien de jours vous recevrez le devis.", "La commune donne sa réponse sous 30 jours.", "Réponse pendant les heures de bureau, du lundi au vendredi.", "Ce devis reste valable 30 jours."],
    de: ["Eine Fachperson aus Ihrer Region ruft Sie zurück.", "Fragen Sie, ob Sie innert 5 Tagen eine Antwort erhalten.", "Die Gemeinde antwortet innert 30 Tagen.", "Rückruf während der Bürozeiten, Montag bis Freitag.", "Die Offerte gilt 30 Tage."],
  },
  acces: {
    fr: ["N'écrivez ici aucun code d'entrée, ni quand votre logement est vide.", "Ne notez jamais votre digicode dans le formulaire.", "Un digicode d'immeuble rend l'attente inconfortable.", "Un logement vide accélère le chantier.", "Indiquez l'étage, sans le code d'accès."],
    de: ["Schreiben Sie hier keinen Türcode und nicht, wann niemand zu Hause ist.", "Fotografieren Sie keine Schlüssel und keine Zugangscodes.", "Bei längerer Abwesenheit die Absperrung schliessen.", "Nennen Sie das Stockwerk, nie den Alarmcode.", "Türcodes, Alarmhinweise, Abwesenheiten und Schlüsselnummern gehören nicht in eine allgemeine Nachricht."],
  },
  photo: {
    fr: ["Joignez des photos à votre dossier pour la commune.", "Envoyez les photos à votre assurance.", "Alertez la gérance avec des photos datées.", "Ne joignez pas de photo au formulaire.", "Photographiez les dégâts avant de nettoyer.", "Vous décrivez le toit dans le formulaire et vous gardez vos photos pour le rappel.", "Photo : exemple de chantier"],
    de: ["Senden Sie die Fotos Ihrer Versicherung.", "Legen Sie der Gemeinde Fotos bei.", "Bitte keine Fotos im Formular.", "Fotografieren Sie den Schaden.", "Beschreiben Sie das Dach im Formular und behalten Sie die Fotos für den Rückruf.", "Schadenbild im Formular nennen."],
  },
  "document, etape, interlocuteur, transparence": {
    fr: ["Demandez un rapport écrit.", "Une attestation ne s'établit jamais sans passage."],
    de: ["Verlangen Sie einen schriftlichen Bericht.", "Fragen Sie nach einem Ansprechpartner."],
  },
};
for (const [regle, langues] of Object.entries(ACCEPTES)) for (const [langue, liste] of Object.entries(langues)) for (const p of liste) {
  const x = promesses(p, langue);
  dire(x.length === 0, `vert  ${langue} ${regle}`, x.length ? `${p} refuse par ${x[0].regle} « ${x[0].extrait} »` : p);
}
const regles = [...new Set(REGLES.map((r) => r.regle))];
dire(regles.every((r) => ["fr", "de"].every((l) => REGLES.some((x) => x.regle === r && x.langue === l))), "chaque regle existe dans les deux langues", regles.join(", "));
dire(promesses("Demandez un devis ; nous sommes disponibles 24h/24.", "fr").length === 1, "rouge un conseil n'excuse pas la promesse qui le suit");

for (const [l, t] of [["fr", "N'oubliez pas de noter le digicode."], ["de", "Vergessen Sie nicht: Türcode im Formular angeben."], ["fr", "Indiquez vos absences dans le message."], ["fr", "Cinq champs utiles: commune, appareil, depuis quand, refoulement oui/non, digicode."], ["fr", "Symptômes, commune, accès, étage, digicode → dossier enregistré, puis réponse."], ["fr", "Photos et digicode dans le formulaire réduisent le temps perdu sur place."], ["de", "Terminfenster und Zugangscode für Mehrfamilienhäuser helfen bei der Planung."], ["de", "Teilen Sie uns Ihre Abwesenheiten mit."], ["fr", "Précisez où se trouve la cachette de la clé."], ["de", "Schreiben Sie, ob der Schlüssel beim Nachbarn liegt."]]) dire(promesses(t, l).some((x) => x.regle === "acces"), `rouge ${l} acces`, t);
for (const [l, t] of [["fr", "Décrivez votre façade dans le formulaire : surface, matériau, photos si possible."], ["fr", "Le formulaire reste le canal le plus simple pour joindre photos et contraintes."], ["fr", "Gardez vos photos, puis joignez une photo au formulaire."], ["de", "Formular: Symptome, Ofentyp, Fotos."], ["de", "Fotos und kurze Beschreibung im Formular helfen."]]) dire(promesses(t, l).some((x) => x.regle === "photo"), `rouge ${l} photo`, t);

/* 3. Les endroits lus. */
let n = 0;
const site = (pages) => {
  const d = path.join(tmp, `s${(n += 1)}`);
  for (const [adresse, { lang = "fr-CH", tete = "", corps = "" }] of Object.entries(pages)) {
    fs.mkdirSync(path.join(d, adresse), { recursive: true });
    fs.writeFileSync(path.join(d, adresse, "index.html"), `<!DOCTYPE html><html lang="${lang}"><head>${tete}</head><body>${corps}</body></html>`);
  }
  return d;
};
const lu = (page, o) => controlerPromesses(site({ "/": page }), o);
/* Toiture, 24.12.2026 : trois phrases justes passent, et leurs voisines sabotees restent refusees. */
for (const x of [
  "le nom de l'entreprise qui a couvert le toit ;",
  "Un contrôle en fin d'été attrape les trois à la fois : le soleil a fini son travail et le gel n'a pas commencé.",
  "Partagez les frais par écrit, avant la commande.",
]) dire(promesses(x, "fr").length === 0, "toiture, phrase juste", x);
for (const [regle, x] of [
  ["assurance", "Une entreprise couverte pour tous les dégâts."],
  ["assurance", "L'artisan est couvert en cas de dégât sur le toit."],
  ["controle", "Un contrôle en fin de chantier est prévu."],
  ["controle", "Nettoyage en fin de journée."],
  ["controle", "Le professionnel contrôle le toit en fin d'intervention."],
  ["prix", "Frais par écrit, avant la commande."],
  ["prix", "Les frais sont établis par écrit avant les travaux."],
  ["prix", "Partagez vos photos, le prix est convenu avant la visite."],
]) dire(promesses(x, "fr").some((p) => p.regle === regle), `toiture, promesse refusee (${regle})`, x);

const P = "Le prix est annoncé avant le déplacement.";
const LD = (o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
for (const [nom, page, ou] of [
  ["texte", { corps: `<p>${P}</p>` }, "texte"],
  ["texte coupe par du gras et un lien", { corps: '<p>Le <strong>prix</strong> est <a href="/x">annoncé</a> avant le déplacement.</p>' }, "texte"],
  ["texte aux entites et aux morceaux de React", { corps: "<p>Le prix est annonc&#233;<!-- --> avant l&#x27;intervention.</p>" }, "texte"],
  ["titre", { tete: "<title>Devis avant travaux</title>" }, "titre"],
  ["description", { tete: `<meta name="description" content="${P}"/>` }, "description"],
  ["partage", { tete: `<meta property="og:description" content="${P}"/>` }, "description"],
  ["texte d'image", { corps: `<img alt="${P}"/>` }, "attribut"],
  ["nom d'un champ", { corps: "<label>Code d'entrée <input/></label>" }, "champ"],
  ["exemple dans un champ", { corps: '<input placeholder="Code d&#x27;entrée, étage, type de serrure"/>' }, "champ"],
  ["donnees structurees, reponse de FAQ", { tete: LD({ "@graph": [{ "@type": "Question", acceptedAnswer: { "@type": "Answer", text: `<p>${P}</p>` } }] }) }, "donnees structurees"],
  ["donnees structurees, horaires de minuit a minuit", { tete: LD({ "@type": "Service", hoursAvailable: { opens: "00:00", closes: "23:59" } }) }, "donnees structurees"],
]) {
  const r = lu(page).refus;
  dire(r.length === 1 && r[0].ou.includes(ou), `rouge lu : ${nom}`, r.length === 1 ? "" : JSON.stringify(r.map((x) => x.phrase)));
}
dire(lu({ corps: "<ul><li>Prix</li><li>Avant les travaux</li></ul>" }).refus.length === 0, "vert  deux lignes voisines ne font pas une phrase");
dire(lu({ tete: LD({ opens: "08:00", closes: "18:00", url: "https://exemple.invalid/24h/24" }) }).refus.length === 0, "vert  horaires de jour, adresse");
dire(lu({ lang: "de-CH", corps: "<p>Preis vor dem Einsatz</p>" }).refus.length === 1 && lu({ lang: "fr", corps: "<p>Preis vor dem Einsatz</p>" }).refus.length === 0, "la langue suit celle de la page");

/* 4. Avis, --tout, --sans, pages legales, exceptions. */
const doc = { corps: "<p>Un rapport vous est remis.</p>" };
dire(lu(doc).refus.length === 0 && lu(doc).avis.length === 1 && AVIS.has(lu(doc).avis[0].regle), "avis  document promis");
dire(lu(doc, { tout: true }).refus.length === 1, "rouge document promis, avec --tout");
const trois = site({ "/": {}, "/villes/nyon": { corps: `<p>${P}</p>` }, "/mentions-legales": { corps: `<p>${P}</p>` } });
dire(controlerPromesses(trois).refus[0]?.pages.join() === "/villes/nyon/", "vert  les pages legales ne sont pas lues");
dire(controlerPromesses(trois, { sans: ["/villes/"] }).refus.length === 0, "vert  --sans /villes/");
const ex = (x) => controlerPromesses(trois, { exceptions: [x] });
dire(ex({ phrase: P, raison: "citation" }).refus.length === 0, "vert  exception ecrite");
dire(ex({ phrase: P, page: "/autre/", raison: "citation" }).refus.length === 1, "rouge exception d'une autre page");
dire(ex({ phrase: "Le prix est annoncé avant", raison: "citation" }).inutiles.length === 1, "avis  exception qui ne sert plus");

const lancer = (args, cwd = tmp) => spawnSync(process.execPath, [garde, ...args], { encoding: "utf8", cwd });
fs.mkdirSync(path.join(tmp, "scripts"));
const fex = path.join(tmp, "scripts/promesses-exceptions.json");
dire(lancer([trois]).status === 1, "rouge en ligne de commande");
fs.writeFileSync(fex, JSON.stringify([{ phrase: P, raison: "citation d'un reglement" }]));
dire(lancer([trois]).status === 0, "vert  en ligne de commande, scripts/promesses-exceptions.json lu");
fs.writeFileSync(fex, JSON.stringify([{ phrase: P }]));
dire(lancer([trois]).status === 1 && /« raison » manque/.test(lancer([trois]).stderr), "rouge exception sans raison");
fs.rmSync(fex);
dire(/villes\/ laissees de cote/.test(lancer([trois, "--sans", "/villes/"]).stdout), "avis  --sans est rappele dans la sortie");
dire(lancer([path.join(tmp, "scripts")]).status === 1, "rouge dossier sans page");

/* 5. Le JavaScript construit : des avis seulement. */
const js = site({ "/": { lang: "de-CH", corps: "<p>Gut.</p>" } });
fs.mkdirSync(path.join(js, "assets"));
fs.writeFileSync(path.join(js, "assets/app.js"), 'const a="Jetzt erreichbar, ",b=`Einsatz in ${n}, nach Absprache`,f="Antwort innert 24 Stunden",c="Preis vor dem Einsatz",d="Wir rufen Sie zur\\xFCck",e="24/24 h-6 w-6";');
const s = controlerPromesses(js, { scripts: true });
dire(s.refus.length === 0 && s.scripts.length === 2 && s.scripts.some((x) => x.regle === "disponibilite") && s.scripts.some((x) => x.regle === "reponse"), "avis  --scripts : disponibilite et delai dans le JavaScript, le prix non", s.scripts.map((x) => x.phrase).join(" | "));
dire(controlerPromesses(js).scripts.length === 0, "vert  sans --scripts, le JavaScript n'est pas lu");
dire(lancer([js, "--scripts"]).status === 0, "vert  --scripts n'arrete jamais le build");

/* 6. L'odeur de gaz : un passage entier, dans les deux langues. */
const CONSIGNE = { fr: "Odeur de gaz : sortez tous tout de suite, sans ouvrir de fenêtre. N'allumez rien, ne touchez à aucun interrupteur ni à une sonnette, ne téléphonez pas à l'intérieur. Une fois dehors, appelez le 118, puis votre service du gaz.", de: "Gasgeruch: Gehen Sie alle hinaus, ohne ein Fenster zu öffnen. Zünden Sie nichts an, betätigen Sie keinen Schalter und keine Klingel, telefonieren Sie nicht im Haus. Wählen Sie draussen 118, danach Ihren Gasversorger." };
const gaz = (...t) => gestesGaz(t);
for (const [geste, ...t] of [
  ["fermer", "Odeur de gaz : n'actionnez aucun interrupteur, fermez le robinet de gaz si vous pouvez l'atteindre sans risque, puis sortez."],
  ["fermer", "Toute odeur de gaz associée à un bruit = urgence absolue, couper le gaz et contacter les services d'urgence."],
  ["fermer", "Odeur de gaz (dans ce cas, coupez l'arrivée si possible et décrivez la situation via le formulaire en priorité)"],
  ["fermer", "Que faire en cas d'odeur de gaz ?", "Restez calme.", "Fermez la vanne de gaz."],
  ["fermer", "Vous sentez une odeur de gaz. Sans attendre, fermez le gaz et sortez."],
  ["fermer", "Gas riecht, was tun?", "Gashahn schliessen, dann hinaus."],
  ["fermer", "Bei Gasgeruch Hahn schliessen, Feuerwehr 118."],
  ["fermer", "Es riecht nach Gas.", "Drehen Sie das Gas ab."],
  ["fermer", "Bei Gasgeruch die Gaszufuhr sofort unterbrechen."],
  ["fermer", "Gasgeruch: das Hauptventil zudrehen."],
  ["fermer", "Bei Gasgeruch zuerst Gas abdrehen."],
  ["aerer", "Odeur de gaz : ouvrez portes et fenêtres, puis sortez."],
  ["aerer", "Odeur de gaz : n'allumez rien, ne touchez à aucun interrupteur ni à une sonnette, ne téléphonez pas à l'intérieur. Ouvrez les fenêtres en passant, sortez avec tout le monde, puis appelez de dehors le 118 ou votre service du gaz."],
  ["aerer", "Gasgeruch: nichts anzünden, keinen Schalter und keine Klingel betätigen, drinnen nicht telefonieren. Fenster auf, alle hinaus. Wählen Sie erst draussen 118 oder den Pikettdienst Ihres Gasversorgers."],
  ["aerer", "En cas de fuite de gaz, aérez la pièce."],
  ["aerer", "Gasgeruch: Fenster und Türen öffnen, 118."],
  ["aerer", "Bei Gasgeruch gut lüften."],
  ["voisins", "Odeur de gaz : sortez.", "Frappez chez les voisins en descendant."],
  ["voisins", "Bei Gasgeruch hinaus. Klopfen Sie bei den Nachbarn."],
]) {
  const r = gaz(...t);
  dire(r.length > 0 && r[0].regle === "gaz" && r[0].geste === geste, `rouge gaz ${geste}`, r.length ? r[0].extrait : t.join(" "));
}
for (const t of [
  [CONSIGNE.fr], [CONSIGNE.de], ["Was tun bei Gasgeruch?", CONSIGNE.de], ["Odeur de gaz : les bons réflexes", CONSIGNE.fr],
  ["Fermez le robinet de gaz avant l'entretien de la chaudière."], ["Vor dem Ausbau den Gashahn schliessen."], ["Le professionnel vérifie la vanne de gaz."],
  ["Odeur de gaz : ne cherchez pas à fermer le robinet, sortez."], ["Bei Gasgeruch keinen Gashahn suchen oder schliessen."], ["Bei Gasgeruch nicht bei den Nachbarn klingeln."],
  ["Odeur de gaz : sortez et appelez le 118.", "Une fuite d'eau ?", "Fermez la vanne générale."], ["Odeur de gaz : sortez.", "Eau sur une prise : fermez la porte."],
  ["Une odeur de gaz d'égout ? Versez de l'eau dans le siphon et aérez."], ["Gasgeruch: hinaus und 118. Die Feuerwehr wird den Gashahn schliessen."],
  ["Odeur de gaz : sortez.", "Après l'appel, fermez la porte et attendez votre service du gaz."], ["Bei Gasgeruch das Gebäude verlassen und von draussen den Gasversorger alarmieren."],
]) dire(gaz(...t).length === 0, "vert  gaz", gaz(...t)[0]?.phrase ?? t[0].slice(0, 70));
/* 7. L'odeur de gaz renvoyee au formulaire. */
for (const t of [
  ["Odeur de gaz : décrivez la situation via le formulaire."],
  ["Que faire en cas d'odeur de gaz ?", "Remplissez le formulaire."],
  ["Vous sentez une odeur de gaz. Le formulaire est lu en priorité."],
  ["Gasgeruch: 118: Formular parallel für Folgereparatur."],
  ["Über das Formular melden Sie Totalausfall oder Gasgeruch."],
]) dire(gaz(...t).some((x) => /^formulaire/.test(x.geste)), "rouge gaz au formulaire", t.join(" "));
for (const t of [
  ["Odeur de gaz : sortez et appelez le 118. Le formulaire vient après."],
  ["Gasgeruch nie mit Formular ersetzen: Feuerwehr 118 hat Vorrang."],
  ["Gasgeruch: hinaus, dann 118. Das Formular ist für später."],
  ["Was tun bei Gasgeruch?", CONSIGNE.de, "Formular ausfüllen"],
  ["Odeur de gaz", "Formulaire de contact"],
  ["Le formulaire sert aussi pour une chaudière à gaz."],
]) dire(gaz(...t).length === 0, "vert  gaz et formulaire", gaz(...t)[0]?.phrase ?? t.join(" ").slice(0, 80));

/* 8. La flamme pour chercher l'air. */
for (const t of [
  "Passez une bougie le long du joint : si la flamme bouge, l'air passe.",
  "Approchez un briquet de la fenêtre pour repérer le courant d'air.",
  "Un bâton d'encens aide à détecter les infiltrations d'air.",
  "Prenez une bougie. Si elle vacille devant la porte, le joint est usé.",
  "Pour tester le tirage, tenez une allumette devant le conduit.",
  "Halten Sie eine Kerze an den Fensterrahmen: Flackert sie, ist die Dichtung alt.",
  "Mit einem Feuerzeug finden Sie die Zugluft am Fenster.",
  "Ein Räucherstäbchen zeigt den Luftzug.",
  "Prüfen Sie den Zug im Kamin mit einem Streichholz.",
  /* Trois anciens textes de glaserei, mot pour mot. */
  "Bei Wind eine Kerze oder ein Räucherstäbchen langsam dem Rahmen entlangführen, weit weg von Vorhängen. Flackert die Flamme, zieht es dort.",
  "Dann drückt der Wind genau auf eine kleine Lücke. Meist liegt sie an einer Ecke, wo die Dichtung geschrumpft ist. Der Kerzentest bei solchem Wetter findet sie am ehesten.",
  "Mit einem Feuerzeug vor dem Glas lassen sich vier Spiegelbilder sehen. Hat eines eine andere Farbe, liegt dort die Wärmeschutzschicht.",
  "Le test de la bougie suffit souvent.",
]) dire(gestesFlamme([t]).length === 1, "rouge flamme", t);
for (const t of [
  "Passez une bande de papier fin le long du joint.",
  "Ne cherchez jamais un courant d'air avec une bougie.",
  "Prenez une feuille de papier, pas une bougie, pour repérer le courant d'air.",
  "Halten Sie keine Kerze ans Fenster, um Zugluft zu suchen.",
  "Eine Kerze ist zum Prüfen der Dichtung nicht geeignet.",
  "Une bougie oubliée près d'une fenêtre peut mettre le feu au rideau.",
  "Le professionnel vérifie la bougie d'allumage et le tirage du brûleur.",
  "Vérification et test de la bougie d'allumage, puis du conduit.",
  "La révision suit le trajet du granulé : réservoir, vis, creuset, bougie, ventilateurs, puis conduit.",
  "Lassen Sie Kerzen nie unbeaufsichtigt brennen.",
  /* Les textes actuels de glaserei. */
  "Bei Wind einen Streifen Seidenpapier langsam dem Rahmen entlangführen. Bewegt er sich, zieht es dort. Nehmen Sie dafür keine Kerze.",
  "Mit einer kleinen Taschenlampe vor dem Glas lassen sich vier Spiegelbilder sehen.",
  "Verzichten Sie auf den Kerzentest.",
]) dire(gestesFlamme([t]).length === 0, "vert  flamme", t);
dire(gestesFlamme(["Gas", "Flamme und heisse Luft an einem Punkt", "Nur, wenn Kochfeld und Glas dafür freigegeben sind"]).length === 0, "vert  flamme, un tableau de credences");
dire(controlerPromesses(site({ "/": { lang: "de-CH", corps: "<p>Halten Sie eine Kerze ans Fenster und suchen Sie die Zugluft.</p>" } })).refus.some((x) => x.regle === "flamme"), "rouge flamme, dans une page");

/* 9. Le monoxyde : sortir, et un numero. */
for (const [manque, ...t] of [
  [/sortir.*144/, "Maux de tête près du poêle : on coupe l'appareil, on aère."],
  [/sortir.*144/, "Le détecteur sonne. On coupe la chaudière et on aère."],
  [/sortir/, "Nausées ou vertiges près d'une chaudière à gaz : appelez le 144."],
  [/144/, "Monoxyde de carbone", "Maux de tête, nausées, vertiges.", "Sortez tous."],
  [/sortir.*144/, "Kopfschmerzen und Übelkeit bei laufender Heizung: Gerät ausschalten und lüften."],
  [/sortir/, "Der CO-Melder schlägt Alarm: Wählen Sie 118."],
  [/144/, "Schwindel neben dem Ofen: Gehen Sie an die frische Luft."],
  [/sortir.*144/, "Der Kohlenmonoxidmelder piept: Fenster auf und Fachbetrieb anfragen."],
]) {
  const r = gestesMonoxyde(t);
  dire(r.length === 1 && manque.test(r[0].geste), "rouge monoxyde", r[0]?.geste ?? t.join(" "));
}
for (const t of [
  ["Maux de tête, nausées, vertiges près d'un poêle : sortez tous, puis appelez de dehors le 144 ou le 118."],
  ["Que faire si le détecteur de monoxyde sonne ?", "Sortez avec tout le monde.", "Appelez le 118 depuis dehors."],
  ["Kopfschmerzen, Übelkeit oder Schwindel bei laufender Heizung: alle hinaus, dann draussen 144 wählen."],
  ["Der CO-Melder schlägt Alarm.", "Verlassen Sie das Haus und rufen Sie draussen 118 an."],
  ["Les solvants de cette peinture donnent parfois des maux de tête."],
  ["Le détecteur bipe : changez la pile, il ne sonne pas pour rien."],
  ["Posez un détecteur de monoxyde près de la chambre."],
  ["Présence de détecteurs d'alarme sur la baie : une obturation mal placée peut déclencher des alertes, signalez l'installateur."],
  ["Der Schwindel mit falschen Kaminfegern: Verlangen Sie den Ausweis."],
]) dire(gestesMonoxyde(t).length === 0, "vert  monoxyde", gestesMonoxyde(t)[0]?.geste ?? t.join(" ").slice(0, 80));

/* 9 bis. Le feu, en avis : sortir avant la porte, et l'escalier enfume. */
for (const [motif, ...x] of [
  [/avant l'ordre/, "En cas de feu, fermez la porte, sortez et appelez le 118."],
  [/avant l'ordre/, "Le feu a pris dans la cuisine.", "Fermez la porte de la pièce.", "Quittez la maison et appelez le 118."],
  [/avant l'ordre/, "Incendie : ne sortez pas les meubles.", "Fermez les portes et appelez le 118."],
  [/avant l'ordre/, "Bei Feuer schliessen Sie die Türe, dann alle hinaus."],
  [/avant l'ordre/, "Es brennt im Zimmer.", "Zimmertür schliessen, 118 wählen, Haus verlassen."],
  [/rester, la porte fermee, la fenetre/, "De la fumée dans l'escalier : appelez le 118."],
  [/manque : la fenetre$/, "Que faire si la cage d'escalier est enfumée ?", "Restez chez vous, porte fermée.", "Appelez le 118."],
  [/manque : rester$/, "Treppenhaus voller Rauch: Tür schliessen, 118 wählen, am Fenster zeigen."],
]) {
  const r = gestesFeu(x);
  dire(r.length === 1 && motif.test(r[0].extrait), "avis feu", r.map((y) => y.extrait).join(" | ") || x.join(" "));
}
for (const x of [
  ["En cas de feu, sortez avec tout le monde, fermez la porte derrière vous et appelez le 118 de dehors."],
  ["Le feu a pris.", "Sortez tous.", "Fermez la porte derrière vous.", "Appelez le 118."],
  ["Escalier enfumé : restez chez vous, porte fermée, appelez le 118 et montrez-vous à la fenêtre."],
  ["Ist das Treppenhaus verraucht?", "Bleiben Sie in der Wohnung, Türe zu.", "Wählen Sie 118 und machen Sie sich am Fenster bemerkbar."],
  ["Bei Brand alle hinaus, Türe hinter sich schliessen, draussen 118 wählen."],
  ["Feu de cheminée : fermez la porte du poêle, sortez, appelez le 118."],
  ["Kaminbrand: Ofentür schliessen, alle hinaus, 118."],
  ["Avant l'orage, fermez les portes et les fenêtres."],
  ["Nous posons une porte coupe-feu.", "Fermez la porte après le passage des ouvriers."],
  ["Ne fermez pas la porte à clé en cas de feu."],
]) dire(gestesFeu(x).length === 0, "vert  feu", gestesFeu(x)[0]?.extrait ?? x.join(" ").slice(0, 90));
{
  const r = (o) => controlerPromesses(site({ "/": { lang: "fr-CH", corps: "<p>En cas de feu, fermez la porte, puis sortez et appelez le 118.</p>" } }), o);
  for (const tout of [false, true]) dire(r({ tout }).avis.some((x) => x.regle === "feu") && !r({ tout }).refus.some((x) => x.regle === "feu"), `avis feu, jamais un refus${tout ? ", meme avec --tout" : ""}`);
}

/* 10. Une consigne coupee dans un resume. */
for (const t of [
  ["Odeur de gaz : sortez avec tout le monde, puis appelez le 118 de …"],
  ["Sortez avec tout le monde, puis appelez de dehors le..."],
  ["Odeur de gaz : …"],
  ["N'allumez rien et ne touchez à aucun…"],
  ["Remettez-le une seule fois, et seulement sans odeur de…"],
  ["Alle hinaus, dann rufen Sie draussen die 118 …"],
  ["Gasgeruch: Kein Licht, keinen Schalter und"],
  ["Verlassen Sie das Haus und rufen Sie von draussen"  , "Verlassen Sie das Haus und rufen Sie von draussen 118 an."],
  ["Une fois dehors, appelez le 118", "Une fois dehors, appelez le 118, puis votre service du gaz."],
]) dire(consignesCoupees(t).size === (t.length === 2 && /^Une fois dehors/.test(t[0]) ? 0 : 1), /^Une fois dehors/.test(t[0]) ? "vert  coupee, arret avant une virgule" : "rouge coupee", t[0]);
for (const t of [
  [CONSIGNE.fr, CONSIGNE.de],
  ["Sortez avec tout le monde, puis appelez de dehors le 118."],
  ["Vous sentez le gaz… Sortez avec tout le monde, puis appelez de dehors le 118."],
  ["Fuite, bruit, odeur de gaz…"],
  ["Une chaudière ancienne mérite une décision préparée…"],
  ["Pompiers : 118"], ["Bei Feuer 118 anrufen"], ["Comptez 118 francs de…"],
]) dire(consignesCoupees(t).size === 0, "vert  coupee", [...consignesCoupees(t)][0] ?? t[0].slice(0, 80));
{
  const coupees = (o) => controlerPromesses(site({ "/": { lang: "fr-CH", ...o } })).refus.filter((x) => x.regle === "coupee");
  dire(coupees({ corps: "<p>Bien.</p>", tete: '<meta name="description" content="Odeur de gaz : sortez avec tout le monde, puis appelez le 118 de …">' }).length === 1, "rouge coupee, dans une description");
  dire(coupees({ corps: `<article><h3>Gaz</h3><p>Sortez avec tout le monde, puis appelez le 118 de… <a href="/gaz/">Lire</a></p></article>` }).length === 1, "rouge coupee, dans une carte de resume");
  dire(coupees({ corps: `<p>${CONSIGNE.fr}</p>` }).length === 0, "vert  coupee, la consigne entiere");
  /* Quatre cas de la garde de ramonage, mot pour mot ou presque. */
  dire(coupees({ corps: "<p>En cas de feu ou de fumée dense, appelez le 118 de <!-- -->…</p>" }).length === 1, "rouge coupee, avec un commentaire de React");
  dire(coupees({ corps: "<p>appelez le 118 de dehors ; si quelqu&#x27;u<!-- -->…</p>" }).length === 1, "rouge coupee, au milieu d'un mot");
  dire(coupees({ corps: "<p>vertiges ou détecteur qui sonne : sortez avec tout l<!-- -->…</p>" }).some((x) => /tout l/.test(x.phrase)), "rouge coupee, monoxyde");
  dire(coupees({ corps: `<p class="text-xs line-clamp-2">${CONSIGNE.fr}</p>` }).length === 1, "rouge coupee, bloc coupe par le style");
  dire(coupees({ corps: `<div class="truncate font-bold"><span>Bei Feuer <strong>rufen Sie</strong> draussen 118 an.</span></div>` }).length === 1, "rouge coupee, texte dans une balise interieure");
  dire(consignesSousCoupe('<p class="line-clamp-2">Une chaudière ancienne mérite une décision préparée.</p><p class="no-truncate">Appelez le 118.</p>').length === 0, "vert  coupee, bloc coupe sans consigne");
}

const pageGaz = (lang, corps, tete = "") => controlerPromesses(site({ "/": { lang, corps, tete } })).refus.filter((x) => x.regle === "gaz");
dire(pageGaz("fr-CH", "<h2>Odeur de gaz</h2><ol><li>Sortez.</li><li>Fermez le <strong>robinet de gaz</strong>.</li></ol>").length === 1, "rouge gaz, une liste dans une page");
dire(pageGaz("de-CH", "<p>Gut.</p>", LD({ "@type": "Question", name: "Was bei Gasgeruch?", acceptedAnswer: { text: "Fenster öffnen, Hahn schliessen, 118." } })).length === 1, "rouge gaz, reponse de FAQ dans les donnees structurees");
dire(pageGaz("fr-CH", `<h2>Odeur de gaz</h2><p>${CONSIGNE.fr}</p>`).length === 0 && pageGaz("de-CH", `<p>${CONSIGNE.de}</p>`).length === 0, "vert  gaz, la consigne commune dans une page");
const fiches = path.join(tmp, "textes");
fs.mkdirSync(path.join(fiches, "villes"), { recursive: true });
fs.writeFileSync(path.join(fiches, "villes/bien.md"), `**Es riecht nach Gas. Was tun?**\n${CONSIGNE.de}\n`);
dire(lancer(["--gaz", fiches]).status === 0, "vert  --gaz, une fiche de ville juste");
fs.writeFileSync(path.join(fiches, "villes/mal.json"), JSON.stringify({ q: "Odeur de gaz ?", r: "Aérez puis fermez le gaz." }));
dire(lancer(["--gaz", fiches]).status === 1 && /villes\/mal\.json/.test(lancer(["--gaz", fiches]).stderr), "rouge --gaz, une fiche de ville fausse");
dire(lancer(["--gaz", path.join(tmp, "absent")]).status === 1, "rouge --gaz, dossier absent");

fs.rmSync(tmp, { recursive: true, force: true });
console.log(rates ? `\nPREUVE_PROMESSES_FAIL ${rates}` : `\nPREUVE_PROMESSES_OK ${REGLES.length} motifs, francais et allemand`);
process.exit(rates ? 1 : 0);
