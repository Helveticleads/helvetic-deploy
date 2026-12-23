# Socle bâtiment v2

Le socle v2 ajoute au bâtiment un méga menu, un pied de page et, au lot L0-2, un
formulaire. Il vit **à côté** du socle v1.6.7, qui ne change pas d'un octet
(`socle/batiment/`, `ops/garde-socle/`). Un site qui ne l'active pas ne voit
aucune différence.

| Lot | Contenu | État |
|---|---|---|
| L0-1 | contrat des données, `Header.tsx`, `Pied.tsx` | fait |
| L0-2 | `Formulaire.tsx`, garde v2, outil de pose | à venir |
| L0-3 | essais complets, activation, retour en arrière | à venir |

## 1. Qui possède quoi

| Fichier dans le site | Propriétaire | Rôle |
|---|---|---|
| `src/components/layout/Header.tsx` | socle v2 | en-tête et méga menu |
| `src/components/layout/Pied.tsx` | socle v2 | pied de page |
| `src/components/socle/contrat.ts` | socle v2 | forme des données, limites |
| `src/components/socle/textes.ts` | socle v2 | textes des gabarits, FR et DE |
| `src/components/socle/socle-v2.css` | socle v2 | mise en page, sans aucune couleur |
| les autres fichiers du socle (`api.ts`, `navigation.ts`, `BlocConsentement.tsx`...) | socle v1.6.7 | inchangés |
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

**Famille** : `id`, `libelle`, `href` ; en option `libelleCourt`, `disposition`,
`groupes`, `aide`, `carte`. Sans groupe, c'est un lien simple (Tarifs).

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
- `libelleCourt` remplace `libelle` de 1 024 à 1 279 px. Il doit en être le début
  (« Störungen » pour « Störungen und Schäden ») : un lecteur d'écran lit le long.
- La rubrique (`href` d'une famille) doit avoir sa page dans le build. Une route
  du routeur ne suffit pas : sans page prérendue, l'adresse répond 404.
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
- Numéro : `SITE_CONFIG.phone`, comme en v1. Écrit dès 1 280 px, bouton
  « Appeler » en dessous, et dans le tiroir. Vide, rien de téléphonique n'est rendu.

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

Le lien « Rappelez-moi » reste au site, parce qu'il marque la demande :
`<Pied rappel={<RappelLink />} />`. Sur un site DE, sans icône de téléphone.

## 5. `formulaire.ts`

La forme est fixée, le composant vient au lot L0-2. `cles` décrit ce que le
formulaire du site envoie **aujourd'hui** : rien ne s'ajoute, ne se retire ni ne
se renomme. Relevé sur `main` le 23.12.2026, dans l'appel à `construireCharge` :

| Site | `identite` | `stepAnswers` | sans réponse | `rappel` | `ville` | `message` | vide |
|---|---|---|---|---|---|---|---|
| assainissement | prenom-nom | installation, profil | absente | toujours | choix-resolu | installation-et-libre | absent |
| rohrreinigung | prenom-nom | installation, profil, adresse | absente | toujours | choix-ou-saisie | libre | absent |
| vitrerie | un-champ | installation, profil | absente | absent | choix-resolu | installation | absent |
| glaserei | un-champ | installation, profil, adresse | absente | absent | zone | libre | absent |
| ramonage | prenom-nom | installation, profil | absente | absent | choix-resolu | libre | **vide** |
| kaminfeger | prenom-nom | installation, profil, adresse | absente | absent | saisie | libre | absent |
| plomberie | un-champ | installation, profil | **vide** | absent | saisie | installation | absent |
| sanitaer | un-champ | installation, profil, adresse | absente | lien-de-rappel | saisie | libre | absent |

« installation » dans la colonne `message` : le texte envoyé est
`[Installation: <valeur>]`, suivi du message libre s'il y en a un. Ce tableau
sera relu contre les corps réels au lot L0-2.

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
| Panneaux | `panneau-fond`, `panneau-texte`, `icone`, `survol`, `urgence-fond`, `urgence-texte`, `carte-fond`, `carte-texte`, `aide-fond`, `ombre` |
| Pied | `bande-fond`, `bande-texte`, `pied-fond`, `pied-texte`, `pied-titre`, `pied-trait` |
| WhatsApp | `whatsapp`, `whatsapp-texte` |

`colonne` est la largeur minimale d'une colonne du menu : `13.5rem` en français,
`15.5rem` en allemand. À 1 024 px, un mot de plus de 22 lettres déborde d'une
colonne de 13,5rem.

Le fichier règle aussi `scroll-padding-top` : retirer l'ancienne règle du site.

## 7. `identite/`

- **`Icone`** : une planche SVG et un `<use>` par lien. Le dessin complet dans
  chaque lien coûterait plus de 20 Ko par page. Import en `?no-inline` : Chrome
  refuse `<use>` vers une adresse `data:`.
- **`Logo`** : dans l'en-tête et dans le pied, en `currentColor`. 190 px de large
  au plus, sinon la barre déborde à 1 024 px.
- **`Signature`** : reçoit `place` (`entete`, `panneau`, `pied`, `separateur`) et
  rend un décor, ou `null`.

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
