#!/usr/bin/env node
/**
 * GARDE DE L'ADRESSE (defaut du 23.12.2026, deux sites en ligne).
 *
 * Le site est servi avec « / » final : la page /impressum/ a pour adresse
 * « /impressum/ ». Un code qui compare cette adresse a « /impressum » ne la
 * reconnait pas. Le HTML servi est juste, puis JavaScript montre une autre page,
 * ou une page vide. Aucune garde du HTML ne le voit.
 *
 * Elle lit tout src/ et suit l'adresse brute (useLocation de wouter,
 * window.location.pathname) dans les variables, les fonctions et les proprietes
 * de composants. Elle refuse, tant que le « / » final n'est pas retire :
 *   location === "/impressum"         PAGES[location]        LISTE.includes(location)
 *   switch (location)                 location.split("/").pop()
 *   /^\/impressum$/.test(location)    location.endsWith("/impressum")
 *
 * Juste : const adresse = location.replace(/(.)\/+$/, "$1"), puis comparer ; ou
 * les deux formes ensemble, location === x || location.startsWith(x + "/").
 *
 * Un site servi sans « / » final (`slashFinal: false`) n'a rien a craindre : la
 * garde le dit et s'arrete la.
 *
 * Exception : sur la ligne ou juste au-dessus, `adresse-ok : la raison`.
 *
 *   node garde-adresse.mjs <paquet du site>       avec le TypeScript du site
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chargerTypescript } from "./garde-premier-rendu.mjs";

const RECHERCHE = /^(?:includes|has|get|indexOf|hasOwnProperty|hasOwn)$/;
const MEMOIRE = /(?:^|\.)(?:current|prev\w*|last\w*|precedent\w*|ancien\w*)$/i;

export function adressesFragiles(site, ts = chargerTypescript(site)) {
  if (!ts) throw new Error("TypeScript introuvable depuis le site : installer ses dependances");
  const K = ts.SyntaxKind;
  const src = path.join(site, "src");
  if (!fs.existsSync(src)) throw new Error(`${src} : dossier absent`);
  const config = path.join(src, "data/config.ts");
  if (fs.existsSync(config) && /\bslashFinal:\s*false\b/.test(fs.readFileSync(config, "utf8"))) return { fautes: [], fichiers: 0, sansBarre: true };
  const fichiers = fs.readdirSync(src, { recursive: true }).map((f) => path.join(src, f)).filter((f) => /\.[jt]sx?$/.test(f) && !/\.(?:test|spec|d)\.[jt]sx?$/.test(f)).map((f) => {
    const texte = fs.readFileSync(f, "utf8");
    return { f, texte, lignes: texte.split("\n"), arbre: ts.createSourceFile(f, texte, ts.ScriptTarget.Latest, true, /x$/.test(f) ? ts.ScriptKind.TSX : ts.ScriptKind.TS) };
  });

  const nu = (n) => { while (n && (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isNonNullExpression(n) || ts.isSatisfiesExpression?.(n))) n = n.expression; return n; };
  const texte = (n) => nu(n).getText();
  const estFonction = (n) => ts.isFunctionLike(n);
  const nomFonction = (fn) => fn.name?.getText() ?? (fn.parent && ts.isVariableDeclaration(fn.parent) && ts.isIdentifier(fn.parent.name) ? fn.parent.name.text : null);

  /* Parametres et proprietes qui recoivent l'adresse brute ; fonctions qui la rendent. */
  const parametres = new Set();
  const proprietes = new Set();
  const rendues = new Set();

  /** La declaration la plus proche de ce nom : { quoi, noeud, ... } ou null. */
  const declaration = (id) => {
    const nom = id.text;
    const dansMotif = (m, base) => {
      if (ts.isIdentifier(m)) return m.text === nom ? base : null;
      for (const [i, e] of m.elements.entries()) {
        if (!ts.isBindingElement(e)) continue;
        if (ts.isIdentifier(e.name) && e.name.text === nom) return { ...base, rang: ts.isArrayBindingPattern(m) ? i : null, cle: ts.isObjectBindingPattern(m) ? (e.propertyName ?? e.name).getText() : null };
      }
      return null;
    };
    for (let p = id.parent; p; p = p.parent) {
      if (estFonction(p)) for (const [i, a] of p.parameters.entries()) { const t = dansMotif(a.name, { quoi: "parametre", fonction: p, position: i }); if (t) return t; }
      const suite = ts.isBlock(p) || ts.isSourceFile(p) || ts.isModuleBlock(p) || ts.isCaseClause(p) ? p.statements : [];
      for (const s of suite) if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations) { const t = dansMotif(d.name, { quoi: "variable", noeud: d, portee: p }); if (t) return t; }
    }
    return null;
  };

  const retire = (t) => /\\?\/[+*]?\$|\\\/\+?\$/.test(t);
  /** Ce morceau rend-il l'adresse telle que le navigateur l'a, avec son « / » final ? */
  const brute = (n, profond = 0) => {
    n = nu(n);
    if (!n || profond > 12) return false;
    const encore = (x) => brute(x, profond + 1);
    if (ts.isIdentifier(n)) {
      const d = declaration(n);
      if (!d) return false;
      if (d.quoi === "parametre") {
        const nom = nomFonction(d.fonction);
        return d.cle ? proprietes.has(`${nom}.${d.cle}`) : parametres.has(`${nom}#${d.position}`);
      }
      if (!d.noeud.initializer) return false;
      /* Une variable reecrite plus loin sans son « / » final. */
      if (new RegExp(`\\b${n.text}\\s*=\\s*[^=;]*(?:slice|replace|substring|sans\\w*|normal\\w*)\\(`, "i").test(d.portee.getText().replace(d.noeud.getText(), ""))) return false;
      const init = nu(d.noeud.initializer);
      if (d.rang !== null && d.rang !== undefined) return d.rang === 0 && ts.isCallExpression(init) && /^useLocation$/.test(init.expression.getText());
      if (d.cle) return d.cle === "pathname" && /(?:^|\.)location$|^useLocation\(\)$/.test(init.getText());
      return encore(init);
    }
    if (ts.isElementAccessExpression(n)) {
      const [o, i] = [nu(n.expression), n.argumentExpression.getText()];
      if (i !== "0") return false;
      if (ts.isCallExpression(o) && o.expression.getText() === "useLocation") return true;
      return ts.isCallExpression(o) && ts.isPropertyAccessExpression(o.expression) && o.expression.name.text === "split" && /^["'`][?#]["'`]$/.test(o.arguments[0]?.getText() ?? "") && encore(o.expression.expression);
    }
    if (ts.isPropertyAccessExpression(n)) {
      if (n.name.text === "pathname") return /^(?:(?:window|globalThis|document|self)\.)?location$/.test(n.expression.getText()) && !(ts.isIdentifier(n.expression) && declaration(n.expression));
      const o = nu(n.expression);
      if (!ts.isIdentifier(o)) return false;
      const d = declaration(o);
      return d?.quoi === "parametre" && !d.cle && proprietes.has(`${nomFonction(d.fonction)}.${n.name.text}`);
    }
    if (ts.isConditionalExpression(n)) return !/endsWith\(["'`]\/["'`]\)/.test(n.condition.getText()) && (encore(n.whenTrue) || encore(n.whenFalse));
    if (ts.isBinaryExpression(n)) return [K.QuestionQuestionToken, K.BarBarToken].includes(n.operatorToken.kind) && !/^(?:sans|normal)/i.test(n.left.getText()) && (encore(n.left) || encore(n.right));
    if (ts.isCallExpression(n)) {
      const e = n.expression;
      if (ts.isPropertyAccessExpression(e)) {
        if (/^(?:toLowerCase|trim|toString|normalize)$/.test(e.name.text)) return encore(e.expression);
        if (/^replace(?:All)?$/.test(e.name.text)) return !retire(n.arguments[0]?.getText() ?? "") && encore(e.expression);
        return false;
      }
      if (/^(?:decodeURIComponent|decodeURI|String)$/.test(e.getText())) return encore(n.arguments[0]);
      return ts.isIdentifier(e) && rendues.has(e.text);
    }
    return false;
  };

  /* Une premiere lecture suit l'adresse d'une fonction a l'autre, jusqu'au bout. */
  for (let avant = -1; avant !== parametres.size + proprietes.size + rendues.size; ) {
    avant = parametres.size + proprietes.size + rendues.size;
    for (const { arbre } of fichiers) (function voir(n) {
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression)) n.arguments.forEach((a, i) => { if (brute(a)) parametres.add(`${n.expression.text}#${i}`); });
      if (ts.isJsxAttribute(n) && n.initializer && ts.isJsxExpression(n.initializer) && n.initializer.expression && brute(n.initializer.expression)) proprietes.add(`${n.parent.parent.tagName.getText()}.${n.name.getText()}`);
      if (estFonction(n) && n.body) {
        const nom = nomFonction(n);
        if (nom && !ts.isBlock(n.body) && brute(n.body)) rendues.add(nom);
        if (nom && ts.isBlock(n.body)) (function retours(x) { if (ts.isReturnStatement(x) && x.expression && brute(x.expression)) rendues.add(nom); if (x === n.body || !estFonction(x)) ts.forEachChild(x, retours); })(n.body);
      }
      ts.forEachChild(n, voir);
    })(arbre);
  }

  const fautes = [];
  /** Les autres membres du meme « ou » (ou du meme « et » pour un « different de »). */
  const voisins = (n, signe) => {
    let haut = n;
    while (haut.parent && (ts.isParenthesizedExpression(haut.parent) || (ts.isBinaryExpression(haut.parent) && haut.parent.operatorToken.kind === signe))) haut = haut.parent;
    return haut === n ? "" : haut.getText().replace(n.getText(), "");
  };
  const deuxFormes = (n, autre, signe) => {
    const v = voisins(n, signe).replace(/\s+/g, "");
    if (!v) return false;
    const lit = /^["'`](.*)["'`]$/.exec(autre)?.[1];
    if (lit !== undefined) return new RegExp(`["'\`]${lit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/["'\`]`).test(v);
    const a = autre.replace(/\s+/g, "");
    return [`${a}+"/"`, `${a}+'/'`, `\${${a}}/`].some((x) => v.includes(x));
  };

  for (const { f, arbre, lignes } of fichiers) (function voir(n) {
    const noter = (quoi) => {
      const l = arbre.getLineAndCharacterOfPosition(n.getStart()).line;
      if (/adresse-ok\s*:\s*\S/.test(`${lignes[l - 1] ?? ""}\n${lignes[l]}`)) return;
      fautes.push(`${path.relative(site, f).split(path.sep).join("/")} ligne ${l + 1} : ${quoi}`);
    };
    const court = (x) => x.getText().replace(/\s+/g, " ").slice(0, 90);
    if (ts.isBinaryExpression(n)) {
      const o = n.operatorToken.kind;
      const egal = [K.EqualsEqualsEqualsToken, K.EqualsEqualsToken].includes(o);
      if (egal || [K.ExclamationEqualsEqualsToken, K.ExclamationEqualsToken].includes(o)) {
        const g = brute(n.left);
        if (g !== brute(n.right)) {
          const autre = nu(g ? n.right : n.left);
          const chaine = ts.isStringLiteralLike(autre) ? autre.text : null;
          const juste = chaine !== null ? !/^\/.*[^/]$/.test(chaine) : !(ts.isIdentifier(autre) || ts.isPropertyAccessExpression(autre) || ts.isTemplateExpression(autre)) || MEMOIRE.test(texte(autre)) || /^(?:undefined|null)$/.test(texte(autre)) || (ts.isTemplateExpression(autre) && /\/`$/.test(texte(autre)));
          if (!juste && !deuxFormes(n, texte(autre), egal ? K.BarBarToken : K.AmpersandAmpersandToken)) noter(court(n));
        }
      }
      if (o === K.InKeyword && brute(n.left)) noter(court(n));
    }
    if (ts.isElementAccessExpression(n) && brute(n.argumentExpression)) noter(court(n));
    if (ts.isSwitchStatement(n) && brute(n.expression) && n.caseBlock.clauses.some((c) => ts.isCaseClause(c) && ts.isStringLiteralLike(c.expression) && /^\/.*[^/]$/.test(c.expression.text))) noter(`switch (${court(n.expression)})`);
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)) {
      const [objet, m] = [n.expression.expression, n.expression.name.text];
      const a = n.arguments[0];
      if (RECHERCHE.test(m) && n.arguments.some((x) => brute(x))) noter(court(n));
      if (m === "test" && a && brute(a) && /(?:[^/?*+)]|\[\^\/\][+*])\$\/[a-z]*$/.test(objet.getText()) && !/\\\/\??\$\//.test(objet.getText())) noter(court(n));
      if (m === "endsWith" && brute(objet) && a && ts.isStringLiteralLike(a) && /[^/]$/.test(a.text)) noter(court(n));
      if (m === "split" && brute(objet) && /^["'`]\/["'`]$/.test(a?.getText() ?? "")) {
        const suite = n.parent && ts.isPropertyAccessExpression(n.parent) ? n.parent.name.text : "";
        if (/^(?:pop|at)$/.test(suite)) noter(court(n.parent.parent));
      }
    }
    ts.forEachChild(n, voir);
  })(arbre);
  return { fautes: [...new Set(fautes)].sort(), fichiers: fichiers.length };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { fautes, fichiers, sansBarre } = adressesFragiles(path.resolve(process.argv[2] ?? "."));
    if (fautes.length) {
      console.error(`GARDE_ADRESSE_FAIL ${fautes.length} comparaison(s) d'une adresse qui porte encore son « / » final :\n${fautes.map((x) => `  - ${x}`).join("\n")}\n\nLe retirer d'abord : location.replace(/(.)\\/+$/, "$1").`);
      process.exit(1);
    }
    console.log(sansBarre ? "GARDE_ADRESSE_OK site servi sans « / » final, rien a controler" : `GARDE_ADRESSE_OK ${fichiers} fichier(s) lus, aucune comparaison d'une adresse avec son « / » final`);
  } catch (e) {
    console.error(`GARDE_ADRESSE_FAIL ${e.message}`);
    process.exit(1);
  }
}
