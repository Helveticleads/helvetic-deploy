# Socle bâtiment v2

Le socle v2 ajoute au bâtiment un méga menu, un pied de page, un formulaire et
une garde. Il vit **à côté** du socle v1.6.7, qui ne change pas d'un octet
(`socle/batiment/`, `ops/garde-socle/`). Un site qui ne l'active pas ne voit
aucune différence.

| Lot | Contenu | État |
|---|---|---|
| L0-1 | contrat des données, `Header.tsx`, `Pied.tsx` | fait |
| L0-2 | `Formulaire.tsx`, `Lien.tsx`, garde v2, outil de pose, `lastmod` | fait |
| L0-3 | essais complets sur deux sites, témoin v1.6.7, retour en arrière | fait |
| L0-4 | retours du premier site : premier rendu, menu et pied au téléphone | fait |

## 1. Qui possède quoi

| Fichier dans le site | Propriétaire | Rôle |
|---|---|---|
| `src/components/layout/Header.tsx` | socle v2 | en-tête et méga menu |
| `src/components/layout/Pied.tsx` | socle v2 | pied de page |
| `src/components/layout/StickyMobileCTA.tsx` | socle v2 | barre collante du bas, dans une région nommée |
| `src/components/socle/Formulaire.tsx`, `ChampVille.tsx`, `champs.ts`, `formulaire.css`, `ouvrir-formulaire.ts` | socle v2 | formulaire (§ 5) |
| `src/components/socle/Lien.tsx` | socle v2 | lien interne à la forme `slashFinal` |
| `scripts/garde-socle-v2.mjs`, `garde-liens.mjs`, `garde-premier-rendu.mjs`, `garde-promesses-commune.mjs`, `garde-adresse.mjs`, `garde-affichage.mjs`, `garde-faq.mjs`, `lastmod.mjs` | socle v2 | gardes (§ 9, 10, 13 et 14) |
| `deploy/csp-batiment.conf` | socle v2 | politique de sécurité en rapport seul (§ 11) |
| `src/components/socle/contrat.ts` | socle v2 | forme des données, limites |
| `src/components/socle/textes.ts` | socle v2 | textes des gabarits, FR et DE |
| `src/components/socle/socle-v2.css` | socle v2 | mise en page, sans aucune couleur |
| les autres fichiers du socle (`api.ts`, `navigation.ts`, `BlocConsentement.tsx`...) | socle v1.6.7 | inchangés, sauf `HeroForm.tsx`, que le formulaire remplace |
| `src/data/menu.ts`, `pied.ts`, `formulaire.ts` | **site** | liens, textes, réglage des clés |
| `src/styles/jetons.css` | **site** | couleurs, polices, rayons, hauteurs |
| `src/components/identite/Logo.tsx`, `Icone.tsx`, `Signature.tsx` | **site** | dessin |

Les fichiers du site ont un modèle dans `socle/batiment-v2/exemples/`. Le métier
y est fictif : ce dépôt est public, aucune donnée de site n'y entre.

Le `Layout.tsx` du site monte `<Pied />` à la place de son ancien pied, et perd
la cale qu'il posait sous lui : le pied réserve lui-même la place de la barre
collante du bas.

## 2. `menu.ts`

```ts
export const MENU: Menu = {
  zone: "Suisse romande",           // barre fine
  familles: [ /* six au plus */ ],
};
```

**Famille** : `id`, `libelle`, `href` ; en option `debuts`, `libelleCourt`,
`disposition`, `groupes`, `aide`, `carte`. Sans groupe, c'est un lien simple (Tarifs).

**Groupe** : `titre`, `liens`, et `urgence: true` pour la colonne « Urgences ».

**Lien** : `libelle`, `href`, `icone` ; en option `apercu` (`texte`, `photo`).

| Limite | Valeur | Tenue par |
|---|---|---|
| familles | 6 | `preparerMenu`, au chargement : le build échoue |
| groupes par panneau, « Urgences » compris | 6 | idem |
| liens par groupe | 8 | idem |
| groupe « Urgences » par panneau | 1 | idem |
| même adresse deux fois dans le menu | refusée | idem |
| même libellé deux fois dans un panneau | refusé | idem |
| lien sans icône, ou icône inconnue | refusé | le type `NomIcone` |

À savoir :

- **Ce qui manque ne laisse pas de trou.** Une famille, un groupe ou un lien peut
  s'écrire en condition (`cantons.length > 0 && { ... }`). Un groupe sans lien
  disparaît.
- `href` s'écrit sans « / » final : le socle pose la forme `slashFinal` du site.
- `debuts` : les autres débuts d'adresse de la famille. `href: "/kantone", debuts:
  ["/staedte"]` souligne « Regionen » sur chaque ville, citée ou non dans le menu.
  Un début appartient à une seule famille.
- `libelleCourt` remplace `libelle` de 1 024 à 1 279 px. Il doit en être le début
  (« Störungen » pour « Störungen und Schäden ») : un lecteur d'écran lit le long.
- La rubrique (`href` d'une famille) doit avoir sa page dans le build. Une route
  du routeur ne suffit pas : sans page prérendue, l'adresse répond 404.
- Un canton et sa ville du même nom se distinguent : « Kanton Zürich » et
  « Zürich », « Canton de Genève » et « Genève ». Sinon le panneau a deux fois le
  même libellé, et le build échoue.
- `aide` est la ligne d'explication au bas du panneau.
- `carte` mène au formulaire (page contact, sauf `href`). Elle n'est rendue qu'à
  la première ouverture : ni image chargée, ni octet dans la page, menu fermé.
  Sur mobile elle disparaît, la barre collante porte déjà le bouton.

**Trois dispositions de panneau**

| `disposition` | Image | Quand |
|---|---|---|
| `colonnes` (défaut) | carte à droite | beaucoup de groupes : services, zones |
| `photo-gauche` | grande photo à gauche | 4 groupes au plus, de préférence |
| `liste-apercu` | à droite, l'aperçu suit le lien survolé ou atteint au clavier | peu de liens à montrer : matériaux, équipements |

## 3. Le comportement du menu

- **Un seul arbre de liens**, `nav#menu-site` : panneaux dès 1 024 px, accordéon
  en dessous. Chaque lien y est une fois, dans le HTML servi.
- Panneau fermé : attribut `hidden`, aucun lien atteignable.
- Souris : ouverture après 120 ms, fermeture après 260 ms. Le titre mène à sa
  rubrique, le chevron ouvre et ferme.
- Doigt, dès 1 024 px : le premier toucher du titre ouvre, le second mène à la
  rubrique. En dessous, le titre est un lien et le chevron ouvre.
- Clavier : Entrée ou Espace sur le chevron ; flèche bas pour entrer ; flèches,
  Début et Fin dans le panneau ; gauche et droite d'un groupe ou d'une famille à
  l'autre ; Échap ferme et rend la main au bouton. Sortir ferme.
- `data-hc-nav-open` est posé sur `<html>` dès qu'un panneau ou le tiroir est
  ouvert : le chat se retire.
- Barre fine : zone, « Demande gratuite · Sans engagement », puis horaires
  d'appel (FR) ou `horairesIntervention` (DE). Ce qui ne tient pas sur la ligne
  disparaît en entier, jamais coupé. Elle s'en va au défilement.
- Numéro : `SITE_CONFIG.phone`, comme en v1. Écrit dans la barre dès 1 280 px,
  dans la barre fine de 1 024 à 1 279 px, dans la barre du bas en dessous. Vide,
  rien de téléphonique n'est rendu.

- WhatsApp, si COMMS allume le canal : icône dès 1 280 px, bouton dans le tiroir.
  De 1 024 à 1 279 px, la barre n'a pas la place.

**Poids** : environ 220 octets par lien dans le HTML servi, icône comprise.
Mesuré sur un site d'essai de 433 pages, 78 liens : l'en-tête passe de 5,5 à
19,5 Ko, le pied de 15,5 à 4,6 Ko, soit 3,1 Ko de plus par page (2,1 Ko
compressés au plus). Limite du chantier : 25 Ko.

## 4. `pied.ts`

`bande` (titre, texte), `presentation`, `courriel`, `colonnes` (4 au plus, 8 liens
au plus), `toujours` (FAQ, journal, À propos, Contact : le type les exige), `legal`
(liens, ou une action comme « Gérer les cookies »). Deux dispositions :
`colonnes` (marque au-dessus) et `marge` (marque à gauche).

Au téléphone, chaque lien du pied fait 44 px au moins. La ligne légale porte « © »
et le nom du site, **sans année** (§ 13).

Le lien « Rappelez-moi » reste au site, parce qu'il marque la demande :
`<Pied rappel={<RappelLink />} />`. Sur un site DE, sans icône de téléphone.

## 5. Le formulaire

`<Formulaire />`, une fois par page. Une question à la fois, un choix, un clic ; la
localité, puis les coordonnées. L'envoi passe par `construireCharge` et
`submitLead` de la v1.6.7 : même adresse, même consentement, même piège, même
second essai.

### Les clés

`cles` décrit ce que le formulaire du site envoie **aujourd'hui** : rien ne se
retire ni ne se renomme. Relevé dans le code des 12 formulaires et comparé à leurs
90 corps d'accueil enregistrés, le 23.12.2026 :

| Site | `identite` | `stepAnswers` | `sansReponse` | `rappel` | `ville` | `message` | `messageVide` | autre |
|---|---|---|---|---|---|---|---|---|
| assainissement | prenom-nom | installation, profil | absente | toujours | nettoyee | installation-et-libre | absent | `telephoneMin: 10` |
| rohrreinigung | prenom-nom | installation, profil, adresse | absente | toujours | nettoyee | libre | absent | `messageNettoye`, `telephoneMin: 10` |
| vitrerie | un-champ | installation, profil | absente | absent | nettoyee | installation-et-libre | absent | `messageNettoye` |
| glaserei | un-champ | installation, profil, adresse | absente | absent | nettoyee | libre | absent | |
| ramonage | prenom-nom | installation, profil | absente | absent | nettoyee | libre | **vide** | |
| kaminfeger | prenom-nom | installation, profil, adresse | absente | absent | **telle-quelle** | libre | absent | |
| plomberie | un-champ | installation, profil | **vide** | absent | nettoyee | installation-et-libre | absent | `messageNettoye` |
| sanitaer | un-champ | installation, profil, adresse | absente | lien-de-rappel | **telle-quelle** | libre | absent | |
| isolation | prenom-nom | installation, profil | absente | absent | nettoyee | installation-et-libre | absent | `messageNettoye` |
| daemmung (code lu, sans corps enregistré) | prenom-nom | installation, profil, adresse | absente | absent | **telle-quelle** | libre | absent | |
| toiture | prenom-nom | installation, profil | absente | absent | nettoyee | installation-et-libre | absent | |
| dachdecker | prenom-nom | installation, profil, adresse | absente | absent | **telle-quelle** | libre | absent | `messageNettoye` |

- `ville` n'a que deux cas : la saisie sans ses espaces de bord, ou telle quelle.
- « installation » dans `message` : `[Installation: <valeur>]`, suivi du texte libre
  dans la forme « installation-et-libre ».
- Vitrerie, plomberie et isolation n'avaient pas de champ libre. Accord de Frédéric
  du 23.12.2026 : un champ facultatif « Précisions ». Dans leur `formulaire.ts` :
  `message: "installation-et-libre", messageNettoye: true`. Vide, l'envoi est celui
  d'avant ; rempli, son texte suit `[Installation: ...]` dans `message`. Aucune clé
  de plus.
- Sous le champ libre de tous les sites, une phrase du socle, lue par les lecteurs
  d'écran : « N'écrivez pas de code d'entrée ni quand le logement est vide. »,
  « Schreiben Sie keinen Türcode und nicht, wann die Wohnung leer steht. »
- Les valeurs des choix (`valeur`) restent celles d'aujourd'hui ; seuls les
  libellés affichés sont au goût du site.
- **Un site de plus** : relever d'abord les corps que son formulaire envoie, puis
  ajouter sa ligne à `CLES_SITES` dans `ops/garde-socle-v2/verifier-v2.mjs`, son
  attendu à `preuve-cles.mjs`, et refaire le manifeste. Sans ligne, refus 8.

### `npa` et `canton`, les deux seules clés ajoutées

Au premier niveau du corps, quand le visiteur **choisit une suggestion** : `npa`
(4 chiffres) et `canton` (2 lettres, lu dans `swiss-localities.ts`). `city` ne
change pas. Rien n'est deviné :

| Geste | `npa` | `canton` |
|---|---|---|
| saisie libre, sans choix | absent | absent |
| suggestion à un seul code | oui | oui |
| ville à plusieurs codes, cherchée par son nom (18 villes : Lausanne, Zürich...) | absent | oui |
| la même, cherchée par son code complet | oui | oui |

L'ancienne liste donne deux cantons à 167 couples nom et code (Olten, Versoix...).
Le refus 12 l'écarte : prendre la liste corrigée avant la pose. Deux localités
vraiment homonymes paraissent chacune avec leur canton.

Lecture par le relais, dans le code de chaque branche `hote/` de `helvetic-api`
(23.12.2026, code source seulement, pas le binaire en service) :

| Hôte | `npa` | `canton` |
|---|---|---|
| Infomaniak FR, Hetzner, Ionos, LWS | lu | lu |
| Infomaniak DE | lu | **ignoré au premier niveau**, lu seulement dans `step_answers` |

### Ouvrir avec un choix déjà fait

```ts
ouvrirFormulaire({ service: "wc-bouche" });   // outil interactif, page de service
```

Formulaire présent : il prend la réponse et passe à la première question sans
réponse. Absent : la page du formulaire s'ouvre et la reprend. Une valeur que le
formulaire ne propose pas est ignorée. Dans une page : `<Formulaire choix={...} />`.

### La page contact

Elle garde son formulaire, et la pose ne touche aucun fichier qu'elle importe
(vérifié sur les 8 sites). Celle de kaminfeger monte le même composant que son
accueil et envoie `form_type: hero` : ce composant **reste dans le site**, même
quand l'accueil passe à `<Formulaire />`. Seule la liste des localités, commune
au site, change pour elle.

### Sans JavaScript

Toutes les étapes se lisent. Le bouton d'envoi est servi désactivé et caché :
actif, il écrirait les coordonnées dans l'adresse. Une phrase demande d'activer
JavaScript, avec le numéro et les horaires sur les sites FR seulement.

## 6. `jetons.css`

Toutes les variables sont obligatoires. Contraste AA (4,5) pour chaque paire
texte / fond.

| Groupe | Variables (`--socle-...`) |
|---|---|
| Polices | `police-titre`, `police-texte` |
| Formes | `rayon`, `rayon-bouton`, `epaisseur`, `largeur`, `colonne` |
| Hauteurs | `hauteur-fine`, `hauteur-barre-mobile`, `hauteur-barre` |
| En-tête | `fond`, `texte`, `texte-doux`, `trait`, `focus`, `caractere`, `fine-fond`, `fine-texte` |
| Bouton | `action`, `action-survol`, `action-texte` |
| Panneaux | `panneau-fond`, `panneau-texte`, `menu-actif`, `icone`, `survol`, `urgence-fond`, `urgence-texte`, `carte-fond`, `carte-texte`, `aide-fond`, `ombre` |
| Pied | `bande-fond`, `bande-texte`, `pied-fond`, `pied-texte`, `pied-titre`, `pied-trait` |
| WhatsApp | `whatsapp`, `whatsapp-texte` |
| Formulaire | `form-fond`, `form-texte`, `form-doux`, `form-trait`, `form-champ`, `form-erreur` |

`colonne` est la largeur minimale d'une colonne du menu : `13.5rem` en français,
`15.5rem` en allemand. À 1 024 px, un mot de plus de 22 lettres déborde d'une
colonne de 13,5rem.

`menu-actif` est, au téléphone, le titre de la famille ouverte. Il s'écrit sur
`panneau-fond` : la garde refuse un contraste sous 4,5. Les autres paires donnent
un avis dans la sortie du build, sans l'arrêter.

Le fichier règle aussi `scroll-padding-top` : retirer l'ancienne règle du site.

## 7. `identite/`

- **`Icone`** : une planche SVG et un `<use>` par lien. Le dessin complet dans
  chaque lien coûterait plus de 20 Ko par page. Import en `?no-inline` : Chrome
  refuse `<use>` vers une adresse `data:`.
- **`Logo`** : dans l'en-tête et dans le pied, en `currentColor`. 190 px de large
  au plus, sinon la barre déborde à 1 024 px.
- **`Signature`** : reçoit `place` (`entete`, `panneau`, `pied`, `separateur`) et
  rend un décor, ou `null`.

### L'espace fine

`src/lib/fine.ts` et `src/lib/fine-jsx/` posent l'espace fine devant « ? ! : ; » au
rendu, donc à l'affichage comme dans le HTML servi. Ils suivent `langue` dans
`SITE_CONFIG` : `de` n'ajoute rien, `fr` ou rien d'écrit fait comme avant. Fichiers
facultatifs : le socle ne les pose pas sur un site qui ne les a pas, et les met à
jour sur les autres.

### Les consignes de danger

`src/components/socle/consignes.ts` porte les phrases décidées par Frédéric, les
mêmes partout : `import { CONSIGNES } from "@/components/socle/consignes"`, puis
`CONSIGNES.gaz`. Un site ne les réécrit pas. Première phrase : l'odeur de gaz.

### Les tableaux

`import { Tableau } from "@/components/socle/Tableau"`, puis
`<Tableau titre="..." entetes={[...]} lignes={[[...], ...]} />`. Au téléphone, chaque
ligne devient une carte et l'en-tête revient devant chaque valeur ; dès 768 px, un
tableau, ou dès 1024 px s'il a plus de quatre colonnes. Facultatif : un site dont le
tableau fait déjà des cartes le garde. Remplacer tout `<table>` qui défile de côté.

### Les contours des cantons

`src/components/socle/cantons.svg` : les 26 cantons, un `<symbol>` chacun, en
`currentColor`. Les noms sont les mêmes dans les deux langues : `canton-zh`,
`canton-vd`... le sigle officiel en minuscules. `canton-be-romand` et
`canton-vs-romand` ajoutent la partie romande en plein dans le contour.

**Source et licence** : swisstopo, swissBOUNDARIES3D, lu le 23.12.2026, simplifié.
Géodonnées libres, usage commercial permis, **source obligatoire**. Texte exact,
accord de Frédéric du 23.12.2026, sans rien changer d'autre sur ces pages :

| Page | Ligne |
|---|---|
| mentions légales | « Contours des cantons : © swisstopo » |
| Impressum | « Kantonsgrenzen: © swisstopo » |

La ligne est dans le contenu de la page légale : la même phrase dans le menu ou le
pied ne compte pas. Un site qui ne montre pas ces contours n'a pas la ligne. Le refus 16 tient les deux
cas. Il reconnaît un contour à son tracé, pas à son nom : un écusson dessiné à la
main n'en est pas un. Un contour redessiné à une autre échelle lui échappe, sauf si
la page dit elle-même « © swisstopo ».

## 8. Les huit menus de la vague 1 entrent dans le contrat

Vérifié sur les fiches (§ 4 et 5), avec le nombre de pages visé.

| Site | Familles | Services (6 groupes, Urgences compris) | Problèmes (par 3) | 4ᵉ famille | Cantons |
|---|---|---|---|---|---|
| assainissement | 6 | 26 | 16, 6 groupes | Équipements, 8 | 7, 1 groupe |
| rohrreinigung | 6 | 25 | 15, 5 groupes | Anlagen, 8 | 10, 2 groupes |
| vitrerie | 6 | 27 | 14, 5 groupes | Types de verre, 8 | 7, 1 groupe |
| glaserei | 6 | 28 | 14, 5 groupes | Glasarten, 8 | 11, 2 groupes |
| ramonage | 6 | 27 | 17, 6 groupes | Appareils, 8 | 7, 1 groupe |
| kaminfeger | 6 | 29 | 10, 4 groupes | Feuerungen, 8 | 11, 2 groupes |
| plomberie | 6 | 31 | 15, 5 groupes | Équipements, 8 | 7, 1 groupe |
| sanitaer | 6 | 31 | 11, 4 groupes | Apparate, 8 | 12, 2 groupes |

- Un panneau porte 48 liens au plus : les 31 services de plomberie et de sanitaer
  y tiennent.
- **Les cantons des quatre sites DE ne tiennent pas dans un groupe de huit** : deux
  groupes, puis quatre groupes de villes au plus.
- « Notfall und Lecks » et « Notfall » (sanitaer) sont deux groupes distincts ;
  seul le second porte `urgence: true`.
- « Guides » : règles, préparation, articles, le site. Quatre groupes.
- **Sans cantons ni matériaux** (9 sites FR n'ont pas de cantons) : Services,
  Problèmes, Guides, Zones (villes seules), Tarifs. Cinq familles, aucun trou.

## 9. La garde v2

Elle s'ajoute à celle de la v1.6.7, qui reste lancée. Dans le build du site :

```
node ./scripts/garde-socle.mjs && node ./scripts/garde-socle-v2.mjs && ... && node ./scripts/garde-socle.mjs --pages dist/public && node ./scripts/garde-socle-v2.mjs --pages dist/public
```

| Refus | Quand |
|---|---|
| 1 | plus de 6 familles, 6 groupes par panneau ou 8 liens par groupe |
| 2 | un lien du menu ou du pied vise une page absente du build, ou une adresse qui redirige |
| 3 | une page d'une famille n'est ni dans le menu ni dans sa rubrique, sauf page fusionnée déclarée ; ou une ligne de cette liste est fausse |
| 4 | un lien de panneau sans icône, icône absente de la planche, libellé en double |
| 5 | le menu ou le pied n'est pas une fois et une seule dans chaque page servie, ou un lien y est deux fois |
| 6 | un lien du menu ou du pied vers un autre site du parc |
| 7 | une couleur en dur dans un fichier du socle, ou une variable de `jetons.css` qui manque ; `menu-actif` sous 4,5 de contraste |
| 8 | formulaire absent, incomplet, clés hors de la table, phrase sans JavaScript absente, envoi actif dans le HTML servi |
| 9 | un fichier du socle modifié ou manquant, ou la garde absente du build |
| 10 | un lien interne de n'importe quelle page vise une page absente ou redirige, dans le HTML puis après JavaScript |
| 11 | un titre vide ou de plus de 70 caractères, une description hors de 70 à 170 |
| 12 | `swiss-localities.ts` : un même nom et un même code postal dans deux cantons, ou une liste illisible |
| 13 | une valeur changeante au premier rendu (§ 13) |
| 14 | l'espace devant « ? ! : ; » : insécable en français, aucune en allemand, y compris celle qu'ajoute une feuille de style (`content: attr(x) " : "`) |
| 15 | un mot plus large que son bouton, dans le formulaire du socle, à 360 ou 390 px |
| 16 | une page montre les contours des cantons sans que la source soit écrite dans les pages légales, ou la source est écrite sans contour |
| 17 | le code compare ou cherche l'adresse du navigateur sans lui retirer son « / » final (§ 13) |
| 18 | la page affichée n'est pas la page servie : autre titre, texte vide (§ 13) |
| 19 | deux entrées actives dans le menu d'une page servie : deux familles soulignées, ou deux liens annoncés « page actuelle » ; ou aucune, quand les pages voisines (`/staedte/...`) en ont une : déclarer `debuts` (§ 2) |
| 20 | une question affichée sans sa réponse dans le HTML envoyé, même repliée, ou une réponse des données structurées absente du texte ; `garde-faq.mjs`, aussi seule : `node scripts/garde-faq.mjs dist/public` |
| 21 | une consigne de danger (« ne montez pas », « sortez », 118, 144) seulement dans une réponse repliée ou les données structurées ; le pied de page ne compte pas |

- Les familles `zones` et `guides` sont hors du refus 3 : leurs pages sont trop
  nombreuses pour le menu. Garder ces deux `id`.
- **Pages fusionnées**, servies sans aucun lien jusqu'à la pose de leur 301 :
  table `fusions` de `scripts/redirections-declarees.json` (ci-dessous). Le refus 3
  ignore ces adresses, et elles seules. Il refuse si l'arrivée n'est pas dans le
  build ou est elle-même fusionnée, si l'ancienne page n'est plus dans le build ou
  reste dans le plan du site, et si un lien interne la vise encore, menu et pied
  compris, dans le HTML puis après JavaScript. Quand la 301 est en service, la page
  sort du build et sa ligne passe de `fusions` à `redirections`, dans le même
  commit. Table absente ou vide : rien ne change.
- Refus 10, après JavaScript : 5 pages par famille dans le build
  (`--par-gabarit`), affichage puis clic sur chaque bouton. Il faut Chrome ou
  Chromium ; toute requête vers l'extérieur ou vers `/api/` est coupée.
- Adresses que le serveur redirige déjà : table `redirections` du même fichier. La
  cible doit exister. La forme d'avant, une seule table à plat, reste lue :

```json
{
  "redirections": { "/ancienne": "/cible/" },
  "fusions": { "/page-fusionnee/": "/page-gardee/" }
}
```

- Double saut : une ligne de `redirections` ou de `fusions` qui mène à une adresse
  elle-même redirigée ou fusionnée donne un avis, avec la cible finale à écrire. Le
  build continue.
- Refus 14 : la langue est celle de `<html lang>`. Seul le texte affiché est lu, ni
  les titres ni les attributs. Les feuilles de style ne sont lues que sur un site
  allemand.
- Refus 15 : la césure automatique ne compte pas, tous les navigateurs ne l'ont pas
  en allemand. Écrire la coupe dans `formulaire.ts` :
  `libelle: "Doppel\u00ADverglasung"`. Elle ne se voit que si le mot est coupé.
  `valeur`, qui est envoyée, ne change pas.
- Refus 11 : caractères réels, entités décodées. Une page `noindex` n'est tenue
  qu'au maximum. La garde plus stricte d'un site reste.

**La garde des liens se lance seule**, sur un dossier construit, socle v2 ou non :

```
node ops/garde-socle-v2/garde-liens.mjs <dist/public> [--js] [--par-gabarit 5] [--redirections f]
```

## 10. Liens et `lastmod`

`import { Lien as Link } from "@/components/socle/Lien"` à la place du `Link` de
wouter : l'adresse est écrite tout de suite à la forme `slashFinal` du site.

`scripts/lastmod.json`, suivi par git, tient l'empreinte du contenu propre de
chaque page et sa date. Première écriture : seuls les articles ont une date, celle
qu'ils déclarent. Les autres n'en ont pas avant leur première vraie modification.
Les blocs communs ne comptent pas (`data-bloc-commun` pour en marquer un).

| Commande | Quand |
|---|---|
| `lastmod.mjs dist/public --ecrire` | après une modification de contenu, avant le commit |
| la même, avec `--sans-dater /villes/` | un gabarit a changé, pas le fond |
| `lastmod.mjs dist/public --verifier --sitemap` | dans le build : refuse une empreinte périmée, écrit les dates dans le plan du site |

## 11. Politique de sécurité

`deploy/csp-batiment.conf` est celle de la v1.6.7 avec `'self'` ajouté à
`font-src`, pour les polices servies par le site. Elle reste en **rapport seul**.
Le site ne la déploie pas : sa pose sur nginx est un geste d'exploitation.

## 12. Poser, vérifier, revenir en arrière

### Activer

Dans une branche du site, sans rien d'autre en cours :

```
node ops/garde-socle-v2/poser-v2.mjs <paquet du site> --essai    # n'écrit rien
node ops/garde-socle-v2/poser-v2.mjs <paquet du site>
```

L'outil n'écrase aucun fichier du site, s'arrête au moindre doute sans rien
écrire, et finit par la liste des gestes à la main. Le relancer après une mise à
jour du socle ne remplace que les fichiers du socle.

### Remplir

1. `menu.ts`, `pied.ts` (§ 2 et 4), `formulaire.ts` (§ 5), `jetons.css` (§ 6),
   `identite/` (§ 7). Les modèles posés parlent d'un métier fictif.
2. `Layout.tsx`, `index.css`, accueil, liens, `package.json` : suivre la liste de
   l'outil.
3. La rubrique de chaque famille doit être construite : sur assainissement et
   rohrreinigung, `/problemes/` et `/probleme/` manquaient au plan du site.
4. Premier `lastmod.mjs dist/public --ecrire`, et commiter le registre.

### Vérifier

| Quoi | Comment |
|---|---|
| le site construit | son `build` complet : les deux gardes en font partie |
| contre les vrais fichiers du socle, comme la CI | `verifier.mjs <paquet> --reference socle/batiment-v2`, puis `verifier-v2.mjs <paquet> --reference socle/batiment-v2` |
| la demande envoyée | comparer aux corps enregistrés du site, contre un point factice. Jamais `/api/leads` |
| à l'œil | 360, 390, 768, 1 024, 1 280 et 1 440 px, puis clavier seul, puis sans JavaScript |

### Mettre en ligne

`garde_socle_version: batiment-v2` dans le `deploy.yml` du site, en dernier. La
CI compare alors le site au socle v2 et lance sa garde en plus. **Pas avant le
déplacement de l'étiquette `v1`** : tant qu'elle désigne v1.6.7, le déploiement ne
connaît pas cette entrée et s'arrête. Sans cette ligne, il est exactement celui
d'avant.

### Mettre à jour un site déjà posé

Relancer `poser-v2.mjs` : seuls les fichiers du socle changent, et les gestes qui
restent sont listés, dont les jetons à ajouter. Puis reconstruire.

**vitrerie, après L0-4**, dans `src/styles/menu-verre.css` :

| Règle | Que faire |
|---|---|
| `.s2-nav .s2-famille[data-actif] .s2-titre { color: ... }` | retirer ; écrire `--socle-menu-actif: hsl(var(--tranche));` dans `jetons.css` |
| `.s2-logo { min-height: 2.75rem; }` | retirer, le socle le fait |
| `.s2-pied :is(a, button):not(.s2-bouton) { ... }` et `.s2-pied .s2-bande-tel > a { ... }` | retirer, le socle le fait |
| le reste (`.verre-*`, `.s2-carte`, `.s2-aide`, `.logo-nom`...) | garder : c'est l'identité du site. Ces noms de classes sont au socle ; les relire à chaque mise à jour |

### Revenir en arrière

Tout tient dans le site : annuler le commit de pose (`git revert`) rend les
fichiers de la v1.6.7, l'ancien formulaire, l'ancien pied, et retire
`garde_socle_version`. Poser donc le socle dans **un commit à lui**, avec les
gestes à la main. Rien à changer dans `helvetic-deploy` ni sur le serveur.

## 13. Reprendre le HTML servi : `hydrateRoot`

Avec `createRoot`, le HTML servi est jeté puis redessiné. L'architecture dit quand
un site passe à `hydrateRoot`.

### Rien de changeant au premier rendu

Le HTML est écrit à la construction, l'affichage a lieu des mois plus tard, parfois
dans un autre fuseau. Une valeur qui change entre les deux casse la page : React
la redessine, et le titre, la canonique et l'Open Graph paraissent en double.
Mesuré sur le clone d'essai avec l'année dans le pied : les 433 pages cassées à
partir du 1er janvier ; et 7 pages à toute heure pour un visiteur de New York, à
cause des dates d'articles.

Le refus 13 lit le code que la page charge et refuse, dans un composant, un hook,
un état initial ou au chargement d'un module : date, heure, « ouvert ou fermé »,
hasard, taille d'écran, mémoire du navigateur, langue, fuseau.

| Valeur | À écrire |
|---|---|
| année du pied | rien |
| date d'un article | `toLocaleDateString("fr-CH", { timeZone: "Europe/Zurich", ... })` |
| « ouvert ou fermé », choix gardé en mémoire | état vide, rempli dans `useEffect`, place réservée pour que rien ne bouge |
| différence téléphone et ordinateur | en CSS |
| valeur qui ne paraît pas à l'écran | la ligne, avec `// premier-rendu-ok : la raison` |

Un composant caché au départ puis montré dans `useEffect`, comme le bandeau des
cookies, est juste. `node scripts/garde-premier-rendu.mjs` se lance aussi seul.

### Passer à `hydrateRoot`

**Remplacer le seul appel dans `main.tsx` casse la page.** Mesuré sur le clone
d'essai :

1. erreur React 418 : `entry-server.tsx` sort le JSON-LD du corps pour le mettre
   dans `<head>`, React ne le trouve plus à sa place et redessine tout ;
2. **la tête de page se vide après affichage** : titre, description, canonique,
   hreflang, Open Graph et JSON-LD. `SEOHead.tsx` ne les écrit qu'au premier
   rendu, puis les retire. Google lit la page après affichage.

**Marche à suivre**, les trois gestes ensemble :

1. `src/main.tsx` : `hydrateRoot(rootEl, <App />)` à la place de
   `createRoot(rootEl).render(<App />)`, toujours après `preloadRoute`.
2. `src/entry-server.tsx` : laisser les balises JSON-LD dans le corps.
3. `src/components/SEOHead.tsx` : rendre titre, balises et JSON-LD à chaque fois,
   sans la condition `IS_SSR || !mounted`.

**Contrôle à lancer**, sur le dossier construit :

```
node ops/garde-socle-v2/controle-hydratation.mjs <dist/public>
```

Il lit toutes les pages à trois horloges : aujourd'hui, le 15 janvier de l'an
prochain, et dans le fuseau de New York. Il refuse une erreur de React, un HTML
redessiné, une balise de tête perdue ou en double. Une minute et demie pour 433
pages lues trois fois, sur un Mac déjà chargé ; `--onglets` règle le nombre d'onglets.

Mesuré sur le clone d'essai, 390 px, processeur ralenti 4 fois, réseau lent,
médiane de 3 ; 433 pages lues, 0 erreur, balises de tête conservées :

| Gabarit | LCP `createRoot` | LCP `hydrateRoot` | CLS |
|---|---|---|---|
| accueil | 2,96 s | 2,72 s | 0,001, inchangé |
| service | 5,40 s | 2,66 s | 0,021, inchangé |
| problème | 4,96 s | 2,31 s | 0,043, inchangé |
| ville | 2,43 s | 2,35 s | 0,002, inchangé |
| article | 8,80 s | 2,93 s | 0, inchangé |


### L'adresse et son « / » final

Le site est servi avec « / » final. Un code qui compare l'adresse du navigateur à
« /impressum » ne reconnaît pas « /impressum/ ». Vécu le 23.12.2026, en ligne : une
page légale montrait le texte d'une autre, une autre se vidait. Le HTML servi
était juste. Retirer la barre avant de comparer :

```ts
const adresse = location.replace(/(.)\/+$/, "$1");
```

`src/main.tsx` a le même défaut sur les sites servis avec « / » final : il
précharge la mauvaise page pour chaque adresse fixe (`/faq/`, `/contact/`...). La
ligne juste :

```ts
const path = window.location.pathname.replace(/(.)\/+$/, "$1") || "/";
```

**Refus 17**, `garde-adresse.mjs` : il lit tout `src/` et suit l'adresse dans les
variables, les fonctions et les propriétés de composants. Rien à craindre sur un
site `slashFinal: false`. Exception, avec sa raison : `// adresse-ok : ...`.

**Refus 18**, `garde-affichage.mjs` : il ouvre dans un navigateur chaque page légale,
avec et sans « / » final puis par un clic depuis l'accueil, et une page de chaque
famille. Il compare titre, h1 et texte à la page servie, au chargement et cinq
secondes après. Le texte qui s'efface un instant puis revient donne un avis ; un
refus avec `--strict`. Les deux se lancent aussi seuls, sur un site sans socle v2.

Mesuré en ligne le 23.12.2026, téléphone, processeur ralenti quatre fois :
| Page de toiture | Texte absent | CLS | Avec la ligne corrigée |
|---|---|---|---|
| `/contact/` | 260 ms | 0,42 | 0 ms, CLS 0 |
| `/faq/` | 273 ms | 0,42 | 0 ms, CLS 0 |
| `/mentions-legales/` | 263 ms | 0,35 | 0 ms, CLS 0 |
| `/villes/nyon/`, témoin | 0 ms | 0 | 0 ms, CLS 0 |

## 14. La garde des promesses

Décision de Frédéric, 23.12.2026, pour les 29 sites : rien n'est promis au nom de
l'entreprise qui fera les travaux. Elle marche seule, sur un site v2 ou non :

```
node scripts/garde-promesses-commune.mjs dist/public
```

| Refusé | Exemples |
|---|---|
| prix annoncé ou convenu avant | « Devis avant travaux », « Preis vor dem Einsatz » |
| contrôle, essai ou nettoyage à la fin | « teste l'installation avant de partir », « Zum Schluss wird alles geprüft » |
| travaux couverts ou garantis | « Travaux garantis », « Reparatur mit Garantie » |
| assurance de l'entreprise | « Attestation d'assurance sur demande », « Versicherte Fachbetriebe » |
| disponibilité immédiate | « disponible maintenant », « jetzt erreichbar », « 24h/24 », horaires de minuit à minuit dans les données structurées |
| délai d'arrivée | « Sur place en 30 minutes », « Innert 60 Minuten bei Ihnen » |
| délai de réponse ou de rappel | « Rappel sous 24 h », « Antwort innert 24 Stunden » ; le délai d'une commune ou d'une assurance est permis |

- **Accepté** : le conseil au client (« Demandez... », « Fragen Sie... », « ...
  erfragen »), une question, une négation, ce que le site fait lui-même (« vous
  rappelle », le formulaire ouvert à toute heure), les numéros de secours.
- **Refusé aussi**, dans les deux langues : inviter à écrire un code d'entrée ou
  d'alarme, une cachette de clé ou une absence (« Notez digicode et étage dans le
  formulaire »), y compris par le nom ou l'exemple d'un champ ; inviter à joindre une
  photo à la demande. Juste : l'interdire, et les photos pour la commune, la
  gérance ou l'assurance.
- **Odeur de gaz**, règle « gaz » : dans le même passage, question et réponse
  comprises, rien ne fait fermer un robinet ou couper le gaz, ouvrir une
  fenêtre, même en passant, ni frapper chez les voisins. « Hahn schliessen » compte aussi, sans le mot
  gaz. Renvoyer l'odeur au formulaire sans dire de sortir est refusé aussi. Juste :
  la consigne commune, une interdiction, et un texte technique sans
  odeur ni fuite de gaz. Pour des textes hors du site, une fiche ou un dossier :
  `node scripts/garde-promesses-commune.mjs --gaz ../textes`.
- **Flamme**, règle « flamme » : bougie, briquet, allumette ou encens pour chercher un
  courant d'air ou un tirage, ou lire les reflets d'un vitrage. Une bande de papier fin
  ou une lampe de poche montre la même chose. `--gaz`
  juge aussi cette règle.
- **Consigne coupée**, règle « coupee » : une consigne de sécurité arrêtée par un résumé
  ou une description, « appelez le 118 de … ». Écrire la consigne entière, ou un résumé
  qui n'en parle pas. Un bloc coupé par `line-clamp-N` ou `truncate` est refusé aussi.
- **Monoxyde**, règle « monoxyde » : maux de tête, nausées ou vertiges près d'un
  appareil à combustion, ou un détecteur qui sonne. Le passage dit de sortir et donne
  le 144 ou le 118 ; « on coupe l'appareil, on aère » seul est refusé.
- **Feu**, règle « feu », **toujours un avis**, même avec `--tout` : « fermez la porte » dit
  avant l'ordre de sortir, ou un escalier enfumé sans les quatre gestes : rester, porte
  fermée, 118, à la fenêtre. La porte d'un poêle ne compte pas. L'avis est à lire : une
  odeur de fumée venue de dehors peut le donner à tort.
- Un conseil n'excuse pas la promesse qui le suit après « ; » ou « nous ».
- **Avis**, ou refus avec `--tout` : rapport ou document promis, contrôle final,
  interlocuteur unique, transparence. Glaserei, sanitaer, ramonage et toiture ont
  leur propre garde, qui en refuse une partie : `--tout` pour ces quatre-là.
- Mesuré le 23.12.2026 : des phrases que ces gardes refusent sur leur build, la
  commune en laisse passer 15 sur 66 chez glaserei, 2 sur 89 chez sanitaer et 2 sur
  63 chez toiture. Presque toutes disent ce qui « steht in der Offerte », ou un geste
  de chantier. Un site garde donc la sienne à côté s'il veut les refuser.
- Elle lit le HTML servi : texte, titres, descriptions, images et boutons, données
  structurées. Pas les pages légales.
- Ce que JavaScript ajoute après : `--scripts` lit les fichiers construits et cherche
  la disponibilité et les délais, **en avis**. À vérifier à l'écran.
- `--sans /staedte/` laisse de côté une famille pas encore réécrite ; la sortie le
  rappelle à chaque build.
- Le fichier s'appelle `garde-promesses-commune.mjs` dans le site : quatre sites ont
  déjà leur `garde-promesses.mjs`.
- Exceptions du site, `scripts/promesses-exceptions.json`, la phrase entière et sa
  raison : `[{ "phrase": "...", "page": "/adresse/", "raison": "..." }]`. Sans
  raison, la garde s'arrête. Une exception qui ne sert plus donne un avis.

## 15. Preuves

| Script | Ce qu'il prouve |
|---|---|
| `preuve-v2.mjs` | chaque refus, un exemple vert et un exemple rouge ; pose ; `lastmod` |
| `controle-hydratation.mjs` | un site en `hydrateRoot` garde son HTML et sa tête de page |
| `preuve-cles.mjs` | les clés des sites de la table, `npa` et `canton` |
| `preuve-promesses.mjs` | chaque promesse refusée, chaque conseil accepté, en français et en allemand |
| `preuve-faq.mjs` | refus 20 : accordéon vide, `<details>` vide, réponse balisée absente ou différente |
| `preuve-adresse.mjs`, `preuve-affichage.mjs` | refus 17 et 18, et la ligne de `main.tsx` avec et sans « / » final |
| `preuve-version.mjs <étiquette>` | sans `garde_socle_version`, le travail d'avant à l'octet près |

`preuve-v2.mjs` a besoin de TypeScript pour le refus 13. Sur un poste, lui désigner
un dossier qui l'a :

```
TYPESCRIPT_DEPUIS=<dossier>/package.json node ops/garde-socle-v2/preuve-v2.mjs
```

Après toute modification du socle v2 : `node ops/garde-socle-v2/manifeste-v2.mjs`.

## 16. Journal

Ce qui a changé après les lots L0-1 à L0-4, et ce qu'un site déjà posé reprend. Le
plus simple est de relancer `poser-v2.mjs` : il ne remplace que ces fichiers.

| Date | Changement | À reprendre dans le site |
|---|---|---|
| 23.12.2026 | refus 3 : liste des pages fusionnées, table `fusions` de `scripts/redirections-declarees.json` (§ 9). Un site sans page fusionnée n'a rien à écrire | `scripts/garde-socle-v2.mjs`, `scripts/garde-liens.mjs`, `scripts/socle-manifeste.json` |
| 23.12.2026 | refus 8 : isolation entre dans `CLES_SITES` (§ 5) | `scripts/garde-socle-v2.mjs`, `scripts/socle-manifeste.json` ; seulement isolation |
| 23.12.2026 | avis sur les redirections en double saut (§ 9) | les deux mêmes fichiers |
| 23.12.2026 | garde des promesses, français et allemand (§ 14). Elle ne tourne qu'une fois ajoutée au build du site | `scripts/garde-promesses-commune.mjs` (nouveau), `scripts/socle-manifeste.json` |
| 23.12.2026 | refus 8 : daemmung, toiture et dachdecker entrent dans `CLES_SITES` : les douze premiers sites y sont | `scripts/garde-socle-v2.mjs`, `scripts/socle-manifeste.json` |
| 23.12.2026 | promesses : délai de réponse refusé, `--scripts` en avis, nom posé `garde-promesses-commune.mjs`, phrases d'épreuve hors du fichier posé (la garde des mots des sites allemands les lisait) | `scripts/garde-promesses-commune.mjs`, `scripts/socle-manifeste.json` ; retirer `scripts/garde-promesses.mjs` s'il vient du socle |
| 23.12.2026 | refus 14, l'espace devant « ? ! : ; » selon la langue (§ 7 et 9) | `scripts/garde-socle-v2.mjs`, `scripts/garde-liens.mjs` ; `src/lib/fine.ts` et `src/lib/fine-jsx/` si le site les a |
| 23.12.2026 | refus 15, un mot plus large que son bouton (§ 9) | les mêmes gardes ; écrire `\u00AD` dans `formulaire.ts` là où la garde le dit |
| 23.12.2026 | contours des 26 cantons, un seul jeu (§ 7) | `src/components/socle/cantons.svg` ; « © swisstopo » dans les mentions légales du site qui s'en sert |
| 23.12.2026 | refus 16, la source des contours (§ 7) | `scripts/garde-socle-v2.mjs`, `scripts/socle-manifeste.json` ; la ligne dans les pages légales |
| 23.12.2026 | champ « Précisions » chez vitrerie, plomberie et isolation ; phrase sous le champ libre de tous les sites (§ 5) | `Formulaire.tsx`, `formulaire.css`, `textes.ts` dans `src/components/socle/`, `scripts/garde-socle-v2.mjs`, `scripts/socle-manifeste.json` ; ces trois sites : la ligne `cles` de `formulaire.ts` |
| 23.12.2026 | refus 17 et 18, l'adresse et la page affichée (§ 13) | `scripts/garde-adresse.mjs` et `scripts/garde-affichage.mjs` (nouveaux), `scripts/garde-socle-v2.mjs`, `scripts/garde-liens.mjs`, `scripts/socle-manifeste.json` ; **corriger la ligne de `src/main.tsx`**, sinon refus 17 |
| 23.12.2026 | garde commune : codes d'entrée, clés, absences et photos (§ 14) | `scripts/garde-promesses-commune.mjs`, `scripts/socle-manifeste.json` |
| 23.12.2026 | odeur de gaz : consigne commune (§ 7) et règle « gaz » de la garde commune (§ 14) | `src/components/socle/consignes.ts` (nouveau), à importer à la place de la phrase du site ; `scripts/garde-promesses-commune.mjs`, `scripts/socle-manifeste.json` |
| 23.12.2026 | menu : une seule entrée active, celle de l'adresse, à défaut celle qui contient le lien ; un seul trait à la fois ; refus 19 ; sur ordinateur, les groupes prennent toute la largeur jusqu'à l'encadré d'urgence | `src/components/layout/Header.tsx`, `src/components/socle/socle-v2.css`, `scripts/garde-socle-v2.mjs`, `scripts/socle-manifeste.json` ; retirer du site une règle qui masque le trait d'une famille sans lien `aria-current` : elle masquerait le seul trait |
| 23.12.2026 | tableaux : au téléphone, une carte par ligne (§ 7) | `src/components/socle/Tableau.tsx` et `src/components/socle/tableau.css` (nouveaux, facultatifs), à la place des `<table>` coupés à droite ; `scripts/socle-manifeste.json` |
| 23.12.2026 | garde commune : odeur de gaz renvoyée au formulaire, flamme pour chercher l'air (§ 14) | `scripts/garde-promesses-commune.mjs`, `scripts/socle-manifeste.json` |
| 23.12.2026, 21 h | odeur de gaz : on sort d'abord, sans ouvrir de fenêtre ; l'ancienne phrase est refusée (§ 7 et 14) | `src/components/socle/consignes.ts`, `scripts/garde-promesses-commune.mjs`, `scripts/socle-manifeste.json` ; remplacer la phrase recopiée dans les textes du site |
| 23.12.2026 | garde commune : avis « feu », l'ordre de sortir et l'escalier enfumé (§ 14) | `scripts/garde-promesses-commune.mjs`, `scripts/socle-manifeste.json` |
| 23.12.2026 | garde commune : monoxyde, sortir et le numéro (§ 14) | `scripts/garde-promesses-commune.mjs`, `scripts/socle-manifeste.json` |
| 23.12.2026 | garde commune : consigne de sécurité coupée dans un résumé (§ 14) | `scripts/garde-promesses-commune.mjs`, `scripts/socle-manifeste.json` |
| 23.12.2026 | refus 20, chaque réponse dans le HTML envoyé (§ 9) | `scripts/garde-faq.mjs` (nouveau), `scripts/garde-socle-v2.mjs`, `scripts/socle-manifeste.json` ; rendre les réponses repliées : `<details>`, panneau `hidden` avec son texte, ou `forceMount` chez Radix |
| 23.12.2026 | refus 21, une consigne de danger se lit sans clic (§ 9) | `scripts/garde-faq.mjs`, `scripts/garde-socle-v2.mjs`, `scripts/socle-manifeste.json` ; écrire la consigne aussi en haut de la page |
| 23.12.2026 | menu : `debuts`, plusieurs débuts d'adresse par famille (§ 2) ; refus 19 étendu aux pages sans famille active | `src/components/layout/Header.tsx`, `src/components/socle/contrat.ts`, `scripts/garde-socle-v2.mjs`, `scripts/socle-manifeste.json` ; dans `menu.ts`, `debuts` là où les villes ont une autre adresse que leur famille |
| 24.12.2026 | formulaire : au téléphone, une seule colonne quand un mot serait coupé, deux sinon (§ 5) | `src/components/socle/Formulaire.tsx`, `src/components/socle/formulaire.css`, `scripts/socle-manifeste.json` ; rien à écrire dans le site |
