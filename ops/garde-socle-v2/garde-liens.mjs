#!/usr/bin/env node
/**
 * GARDE DES LIENS INTERNES (decisions R3 et R6 du 23.12.2026).
 *
 * Tout lien interne d'un site construit vise un fichier du build. Une adresse
 * qui n'est qu'une redirection declaree est toleree ou refusee selon --strict.
 * Vecu sur un site du parc : 879 liens vers 293 communes jamais construites. La
 * page s'affiche au clic dans le site, mais repond 404 a Google.
 *
 * Deux lectures :
 *   1. le HTML servi, toutes les pages ;
 *   2. avec --js, la page apres l'execution du JavaScript : ce qui s'ajoute a
 *      l'affichage, puis au clic sur chaque bouton. Un Chrome sans interface lit
 *      les fichiers DEPUIS LE DISQUE ; toute autre requete est coupee (API,
 *      mesure d'audience, chat, polices). Rien ne sort de la machine.
 *
 * Elle marche seule, sur n'importe quel dossier construit, socle v2 ou non :
 *   node garde-liens.mjs <dist/public>
 *   node garde-liens.mjs <dist/public> --js                  toutes les pages
 *   node garde-liens.mjs <dist/public> --js --par-gabarit 5  5 pages par famille
 * Options :
 *   --redirections <fichier>  JSON, extrait nginx ou tableau Markdown ; repetable
 *   --strict                  refuse aussi un lien qui passe par une redirection
 *   --json <fichier>          ecrit le detail
 *
 * Aucune bibliotheque : Node 22 ou plus, et Chrome ou Chromium pour --js
 * (variable CHROME pour en nommer un).
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const lire = (p) => fs.readFileSync(p, "utf8");
const sansBarre = (c) => c.replace(/(.)\/+$/, "$1");
const FICHIER = /\.[a-z0-9]{2,5}$/i;

/* ------------------------------------------------------------------ */
/* Le site construit                                                    */
/* ------------------------------------------------------------------ */

export function pagesHtml(dossier) {
  const out = [];
  (function parcourir(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) parcourir(p);
      else if (e.name.endsWith(".html")) out.push(path.relative(dossier, p).split(path.sep).join("/"));
    }
  })(dossier);
  return out.sort();
}

/** L'adresse d'une page du build : « a/index.html » -> « /a/ ». */
export const adresse = (page) => `/${page.replace(/(^|\/)index\.html$/, "$1")}`;

/** Le domaine et la forme des adresses, lus dans les balises canonical. */
export function formeDuSite(dossier, pages) {
  let domaine = null;
  let avec = 0;
  let sans = 0;
  for (const p of pages) {
    const balise = lire(path.join(dossier, p)).match(/<link\b[^>]*\brel="canonical"[^>]*>/i)?.[0];
    const href = balise?.match(/\bhref="([^"]+)"/)?.[1];
    if (!href || !/^https?:\/\//.test(href)) continue;
    const u = new URL(href);
    domaine ??= u.hostname.replace(/^www\./, "");
    if (u.pathname !== "/") u.pathname.endsWith("/") ? (avec += 1) : (sans += 1);
  }
  return { domaine, slash: avec + sans === 0 ? null : avec >= sans };
}

/** Les redirections declarees d'un fichier : Map(ancienne -> cible), et motifs. */
export function lireRedirections(fichier) {
  const texte = lire(fichier);
  const exactes = new Map();
  const motifs = [];
  const poser = (de, vers) => {
    if (typeof de === "string" && typeof vers === "string" && de.startsWith("/")) exactes.set(sansBarre(de), vers);
  };
  if (/\.json$/i.test(fichier)) {
    const lu = JSON.parse(texte);
    const table = lu.redirections ?? lu;
    if (Array.isArray(table)) for (const r of table) poser(r.de ?? r.from ?? r.source, r.vers ?? r.to ?? r.destination);
    else for (const [de, vers] of Object.entries(table)) poser(de, vers);
  } else if (/\.md$/i.test(fichier)) {
    for (const m of texte.matchAll(/^\|\s*`?(\/[^`|\s]*)`?\s*\|\s*`?(\/[^`|\s]*)`?\s*\|/gm)) poser(m[1], m[2]);
  } else {
    const utile = texte.replace(/^\s*#.*$/gm, "");
    for (const m of utile.matchAll(/location\s*=\s*(\/\S*)\s*\{[^}]*?return\s+30[18]\s+([^;\s]+)\s*;/g)) poser(m[1], m[2]);
    for (const m of utile.matchAll(/location\s*~\*?\s*(\S+)\s*\{[^}]*?return\s+30[18]\s+([^;\s]+)\s*;/g)) motifs.push([new RegExp(m[1]), m[2]]);
    for (const m of utile.matchAll(/rewrite\s+(\S+)\s+(\S+)\s+permanent\s*;/g)) motifs.push([new RegExp(m[1]), m[2]]);
  }
  return { exactes, motifs };
}

/**
 * Les pages fusionnees d'un site : Map(ancienne -> arrivee), lues dans la table
 * « fusions » du fichier des redirections. Elles restent servies, sans aucun
 * lien, jusqu'a la pose de leur 301 ; les autres lignes du fichier sont des
 * redirections deja en service, dont la page peut avoir quitte le build.
 */
export function lireFusions(fichier) {
  let lu;
  try { lu = JSON.parse(lire(fichier)); } catch (e) { throw new Error(`${fichier} : JSON illisible, ${e.message}`); }
  const table = lu?.fusions ?? {};
  if (typeof table !== "object" || Array.isArray(table)) throw new Error(`${fichier} : « fusions » est une table { "/ancienne/": "/arrivee/" }`);
  for (const [de, vers] of Object.entries(table)) {
    if (!de.startsWith("/") || typeof vers !== "string" || !vers.startsWith("/")) throw new Error(`${fichier}, fusions, « ${de} » : deux adresses du site sont attendues, chacune commence par « / »`);
  }
  return new Map(Object.entries(table));
}

/* ------------------------------------------------------------------ */
/* Le jugement d'un lien                                                */
/* ------------------------------------------------------------------ */

/**
 * Rend une fonction (href, page) -> null si le lien est juste ou ne nous
 * regarde pas, sinon { type: "absent" | "redirige" | "fusionnee", cible }.
 * `fusions` : Map de chemins sans « / » final.
 */
export function juge(dossier, { domaine, slash, redirections = [], fusions = new Map() }) {
  const base = `https://${domaine ?? "site.invalid"}`;
  const interne = (u) => u.hostname.replace(/^www\./, "") === new URL(base).hostname && /^https?:$/.test(u.protocol);
  const connus = new Map();
  const fichier = (chemin) => {
    let c;
    try {
      c = decodeURIComponent(chemin);
    } catch {
      return null;
    }
    const p = path.join(dossier, c);
    if (!p.startsWith(path.resolve(dossier))) return null;
    if (fs.existsSync(p) && fs.statSync(p).isFile()) return "fichier";
    if (fs.existsSync(path.join(p, "index.html"))) return "page";
    return fs.existsSync(`${sansBarre(p)}.html`) ? "page" : null;
  };
  const redirection = (chemin) => {
    for (const r of redirections) {
      const v = r.exactes.get(sansBarre(chemin));
      if (v) return v;
      const m = r.motifs.find(([re]) => re.test(chemin));
      if (m) return chemin.replace(m[0], m[1]);
    }
    return null;
  };
  const juger = (chemin) => {
    const arrivee = fusions.get(sansBarre(chemin));
    if (arrivee) return { type: "fusionnee", cible: `${chemin} (viser ${arrivee})` };
    /* La redirection passe avant le fichier : le serveur la lit en premier. */
    const vers = redirection(chemin);
    if (vers) {
      const u = new URL(vers, base);
      if (interne(u) && !fichier(u.pathname)) return { type: "absent", cible: `${chemin} (redirige vers ${u.pathname}, absente du build)` };
      return { type: "redirige", cible: `${chemin} -> ${vers}` };
    }
    const f = fichier(chemin);
    if (!f) return { type: "absent", cible: chemin };
    if (f === "page" && slash !== null && chemin !== "/" && !FICHIER.test(chemin) && chemin.endsWith("/") !== slash) {
      return { type: "redirige", cible: `${chemin} (forme servie : ${slash ? "avec" : "sans"} « / » final)` };
    }
    return null;
  };
  return (href, page) => {
    const h = href.trim().replace(/&amp;/g, "&");
    if (!h || h.startsWith("#") || /^(?:mailto|tel|sms|javascript|data|blob):/i.test(h)) return null;
    let u;
    try {
      u = new URL(h, `${base}${page}`);
    } catch {
      return { type: "absent", cible: h };
    }
    if (!interne(u)) return null;
    if (!connus.has(u.pathname)) connus.set(u.pathname, juger(u.pathname));
    return connus.get(u.pathname);
  };
}

const liensDuHtml = (html) =>
  [...html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "").matchAll(/<a\b[^>]*?\bhref="([^"]*)"/gi)].map((m) => m[1]);

export function controlerHtml(dossier, pages, jugement) {
  const constats = [];
  let liens = 0;
  for (const p of pages) {
    const ici = adresse(p);
    for (const href of liensDuHtml(lire(path.join(dossier, p)))) {
      liens += 1;
      const d = jugement(href, ici);
      if (d) constats.push({ ...d, page: ici, quand: "HTML servi" });
    }
  }
  return { liens, constats };
}

/* ------------------------------------------------------------------ */
/* Apres le JavaScript                                                  */
/* ------------------------------------------------------------------ */

/** N pages par famille (premier morceau de l'adresse et profondeur), reparties. */
export function echantillon(pages, n) {
  const familles = new Map();
  for (const p of pages) {
    const m = adresse(p).split("/").filter(Boolean);
    const cle = m.length < 2 ? `racine ${m[0] ?? ""}` : `${m[0]} ${m.length}`;
    familles.set(cle, [...(familles.get(cle) ?? []), p]);
  }
  return [...familles.values()].flatMap((l) => (l.length <= n ? l : Array.from({ length: n }, (_, i) => l[Math.floor((i * l.length) / n)])));
}

export function trouverChrome() {
  const cache = path.join(os.homedir(), process.platform === "darwin" ? "Library/Caches/ms-playwright" : ".cache/ms-playwright");
  const playwright = fs.existsSync(cache)
    ? fs.readdirSync(cache).filter((d) => d.startsWith("chromium_headless_shell-")).sort().reverse()
        .flatMap((d) => fs.readdirSync(path.join(cache, d)).map((s) => path.join(cache, d, s, s.includes("headless") ? "chrome-headless-shell" : "headless_shell")))
    : [];
  return [
    process.env.CHROME,
    ...playwright,
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ].find((p) => p && fs.existsSync(p)) ?? null;
}

/* Note chaque href des qu'il parait, avant qu'un script ne le corrige. */
const ESPION = `(() => {
  const vus = (window.__liens = new Set());
  const noter = (a) => { const h = a.getAttribute && a.getAttribute("href"); if (h) vus.add(h); };
  new MutationObserver((l) => { for (const m of l) {
    if (m.type === "attributes") { if (m.target.tagName === "A") noter(m.target); continue; }
    for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.tagName === "A") noter(n); n.querySelectorAll("a[href]").forEach(noter); }
  } }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["href"] });
})()`;

/* Attend que les liens ne bougent plus, lit la page, clique partout, relit. */
const RELEVE = `(async () => {
  const pause = (ms) => new Promise((f) => setTimeout(f, ms));
  const lus = () => [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
  const calme = async (max, pas = 40) => { let avant = "", egal = 0; for (let t = 0; t < max && egal < 3; t += pas) { await pause(pas); const la = lus().join("\\n"); egal = la === avant ? egal + 1 : 0; avant = la; } };
  await calme(4000);
  if (window.requestIdleCallback) await new Promise((f) => requestIdleCallback(f, { timeout: 200 }));
  await pause(20);
  const affichage = lus();
  const faits = new Set();
  for (let tour = 0; tour < 3; tour += 1) {
    const boutons = [...document.querySelectorAll('button:not([type="submit"]):not([disabled]), summary, [role="tab"]')].filter((b) => !faits.has(b)).slice(0, 80);
    if (!boutons.length) break;
    for (const b of boutons) { faits.add(b); try { b.click(); } catch {} }
    await calme(600);
  }
  return { affichage, clic: lus(), vus: [...window.__liens] };
})()`;

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json" };
const POLICES = { ".woff2": "font/woff2", ".woff": "font/woff" };

/**
 * Le dossier, servi sur 127.0.0.1 : le navigateur garde les scripts en memoire
 * d'une page a l'autre. Ni image, ni police, ni feuille ; `/api/` repond 404 ici.
 */
async function servir(dossier, styles) {
  const serveur = http.createServer((q, r) => {
    const chemin = decodeURIComponent(new URL(q.url, "http://x").pathname);
    let f = path.join(dossier, chemin);
    if (f.startsWith(dossier) && fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
    const type = TYPES[path.extname(f)] ?? (styles === "polices" ? POLICES[path.extname(f)] : undefined);
    if (!type || type === "image/svg+xml" || /^\/(?:api|_a)\//.test(chemin) || !f.startsWith(dossier) || !fs.existsSync(f)) return r.writeHead(404).end();
    r.writeHead(200, { "content-type": type, "cache-control": f.endsWith(".html") ? "no-store" : "max-age=3600" });
    if (type === "text/css" && !styles) return r.end();
    fs.createReadStream(f).pipe(r);
  });
  await new Promise((ok) => serveur.listen(0, "127.0.0.1", ok));
  return serveur;
}

/** `lecture` : une visite peut etre { url, ... } au lieu d'un fichier, et `releve` une fonction de la visite. Sinon, un autre releve des memes pages ({ espion, releve, recevoir, fuseau, styles, largeur }), voir controle-hydratation.mjs. */
export async function controlerJs(dossier, pages, jugement, domaine, { onglets = 6, chrome = trouverChrome(), lecture = null } = {}) {
  if (!chrome) throw new Error("aucun Chrome ni Chromium : en installer un, ou le nommer par la variable CHROME");
  if (typeof WebSocket === "undefined") throw new Error("Node 22 ou plus est necessaire (WebSocket)");
  const serveur = lecture ? await servir(path.resolve(dossier), lecture.styles) : null;
  const profil = fs.mkdtempSync(path.join(os.tmpdir(), "garde-liens-"));
  const proc = spawn(chrome, ["--headless", "--remote-debugging-port=0", `--user-data-dir=${profil}`, "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--disable-component-update", "--disable-gpu", "--no-sandbox", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  try {
    const url = await new Promise((ok, non) => {
      let tampon = "";
      const minuteur = setTimeout(() => non(new Error("Chrome ne repond pas")), 20000);
      proc.stderr.on("data", (d) => {
        tampon += d;
        const m = tampon.match(/DevTools listening on (ws:\/\/\S+)/);
        if (m) { clearTimeout(minuteur); ok(m[1]); }
      });
      proc.on("exit", () => non(new Error(`Chrome s'est arrete : ${tampon.slice(-300)}`)));
    });
    const ws = new WebSocket(url);
    await new Promise((ok, non) => { ws.onopen = ok; ws.onerror = () => non(new Error("connexion a Chrome refusee")); });
    let n = 0;
    const attente = new Map();
    const ecoute = new Map();
    ws.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.id) {
        const a = attente.get(m.id);
        attente.delete(m.id);
        m.error ? a?.non(new Error(m.error.message)) : a?.ok(m.result);
      } else ecoute.get(m.sessionId)?.(m);
    };
    const envoyer = (method, params = {}, sessionId) => new Promise((ok, non) => { n += 1; attente.set(n, { ok, non }); ws.send(JSON.stringify({ id: n, method, params, sessionId })); });

    const base = serveur ? `http://127.0.0.1:${serveur.address().port}` : `https://${domaine}`;
    const file = [...pages];
    const constats = [];
    const erreurs = [];
    const compte = { pages: 0, liens: 0, ecritsHorsForme: 0, hotesCoupes: new Set() };

    const onglet = async () => {
      const { targetId } = await envoyer("Target.createTarget", { url: "about:blank" });
      const { sessionId } = await envoyer("Target.attachToTarget", { targetId, flatten: true });
      const ici = (m, p) => envoyer(m, p, sessionId);
      let charge = null;
      let document = null;
      ecoute.set(sessionId, ({ method, params }) => {
        if (method === "Page.loadEventFired") charge?.();
        if (method !== "Fetch.requestPaused") return;
        const { requestId, request, resourceType } = params;
        const couper = () => void ici("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" }).catch(() => {});
        const u = new URL(request.url);
        if (u.origin !== base) { compte.hotesCoupes.add(u.hostname); return couper(); }
        /* Un bouton qui change de page ne nous emmene pas ailleurs. */
        if (resourceType === "Document" && u.pathname !== document) return couper();
        if (/^\/(?:api|_a)\//.test(u.pathname) || ["Image", "Media", "Font"].includes(resourceType)) return couper();
        let f = path.join(dossier, decodeURIComponent(u.pathname));
        if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
        if (!fs.existsSync(f)) return couper();
        void ici("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: [{ name: "content-type", value: TYPES[path.extname(f)] ?? "application/octet-stream" }], body: fs.readFileSync(f).toString("base64") }).catch(() => {});
      });
      await ici("Page.enable");
      if (lecture?.fuseau) await ici("Emulation.setTimezoneOverride", { timezoneId: lecture.fuseau });
      if (lecture?.largeur) await ici("Emulation.setDeviceMetricsOverride", { width: lecture.largeur, height: 800, deviceScaleFactor: 2, mobile: true });
      if (!lecture) await ici("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
      await ici("Page.addScriptToEvaluateOnNewDocument", { source: lecture?.espion ?? ESPION });
      for (let p = file.shift(); p; p = file.shift()) {
        const page = p.url ?? (p === "404.html" ? "/404.html" : adresse(p));
        document = new URL(page, base).pathname;
        const pret = new Promise((ok) => { charge = ok; });
        try {
          await ici("Page.navigate", { url: `${base}${page}` });
          await Promise.race([pret, new Promise((_, non) => setTimeout(() => non(new Error("chargement trop long")), 20000))]);
          const { result, exceptionDetails } = await ici("Runtime.evaluate", { expression: typeof lecture?.releve === "function" ? lecture.releve(p) : lecture?.releve ?? RELEVE, awaitPromise: true, returnByValue: true });
          if (exceptionDetails) throw new Error(exceptionDetails.text);
          compte.pages += 1;
          if (lecture) { lecture.recevoir(p, result.value); continue; }
          const { affichage, clic, vus } = result.value;
          compte.liens += affichage.length;
          const deja = new Set();
          const noter = (href, quand, absentSeulement) => {
            const d = jugement(href, page);
            if (!d || (absentSeulement && d.type !== "absent") || deja.has(d.cible)) return;
            deja.add(d.cible);
            constats.push({ ...d, page, quand });
          };
          affichage.forEach((h) => noter(h, "apres JavaScript"));
          clic.forEach((h) => noter(h, "au clic"));
          vus.forEach((h) => noter(h, "apres JavaScript", true));
          compte.ecritsHorsForme += vus.filter((h) => jugement(h, page)?.type === "redirige").length;
        } catch (e) {
          erreurs.push(`${page} : ${e.message}`);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(onglets, pages.length) }, onglet));
    ws.close();
    return { ...compte, hotesCoupes: [...compte.hotesCoupes], constats, erreurs };
  } finally {
    serveur?.closeAllConnections();
    serveur?.close();
    proc.kill();
    await new Promise((f) => (proc.exitCode !== null || proc.signalCode ? f() : proc.once("exit", f)));
    fs.rmSync(profil, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

/* ------------------------------------------------------------------ */
/* Le bilan                                                             */
/* ------------------------------------------------------------------ */

/** Un defaut par cible : la cible, combien de liens, et ou. */
export function resumer(constats) {
  const par = new Map();
  for (const c of constats) {
    const cle = `${c.type}|${c.quand}|${c.cible}`;
    if (!par.has(cle)) par.set(cle, { ...c, liens: 0, pages: new Set() });
    const x = par.get(cle);
    x.liens += 1;
    x.pages.add(c.page);
  }
  return [...par.values()]
    .sort((a, b) => b.liens - a.liens)
    .map((x) => `liens:${x.type} ${x.cible} : ${x.liens} lien(s), ${x.quand}, sur ${[...x.pages].slice(0, 3).join(" ")}${x.pages.size > 3 ? ` et ${x.pages.size - 3} autre(s) page(s)` : ""}`);
}

/** Le controle complet. `defauts` porte les refus, `notes` ce qui est tolere. */
export async function controlerLiens(dossier, { redirections = [], fusions, strict = false, js = false, parGabarit = 0 } = {}) {
  const racine = path.resolve(dossier);
  const pages = pagesHtml(racine);
  const { domaine, slash } = formeDuSite(racine, pages);
  const jugement = juge(racine, { domaine, slash, redirections, fusions });
  const html = controlerHtml(racine, pages, jugement);
  let apres = null;
  if (js) {
    if (!domaine) throw new Error("aucune balise canonical : domaine inconnu, controle apres JavaScript impossible");
    apres = await controlerJs(racine, parGabarit > 0 ? echantillon(pages, parGabarit) : pages, jugement, domaine);
  }
  const constats = [...html.constats, ...(apres?.constats ?? [])];
  const refus = constats.filter((c) => strict || c.type === "absent");
  return {
    domaine, slash, pages: pages.length, liens: html.liens, apres, constats,
    defauts: [...resumer(refus), ...(apres?.erreurs ?? []).map((e) => `liens:page illisible apres JavaScript : ${e}`)],
    notes: resumer(constats.filter((c) => !refus.includes(c))),
  };
}

async function principal() {
  const args = process.argv.slice(2);
  const redirections = [];
  let dossier = null;
  let json = null;
  let parGabarit = 0;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--redirections") redirections.push(lireRedirections(args[(i += 1)]));
    else if (args[i] === "--json") json = args[(i += 1)];
    else if (args[i] === "--par-gabarit") parGabarit = Number(args[(i += 1)]);
    else if (!args[i].startsWith("--")) dossier = args[i];
  }
  if (!dossier || !fs.existsSync(dossier)) {
    console.error("Usage : node garde-liens.mjs <dossier construit> [--js] [--par-gabarit N] [--redirections fichier] [--strict] [--json fichier]");
    process.exit(1);
  }
  const b = await controlerLiens(dossier, { redirections, parGabarit, strict: args.includes("--strict"), js: args.includes("--js") });
  if (json) fs.writeFileSync(json, `${JSON.stringify(b, null, 1)}\n`);
  if (b.pages === 0) b.defauts.push("liens:aucune page HTML dans ce dossier");
  const suite = b.apres ? ` ; apres JavaScript : ${b.apres.liens} liens sur ${b.apres.pages} page(s)` : "";
  for (const n of b.notes.slice(0, 20)) console.log(`  note ${n}`);
  if (b.defauts.length > 0) {
    console.error(`GARDE_LIENS_FAIL ${b.defauts.length} defaut(s), ${b.domaine ?? dossier} :`);
    for (const d of b.defauts.slice(0, 60)) console.error(`  - ${d}`);
    if (b.defauts.length > 60) console.error(`  (+${b.defauts.length - 60}, tout voir : --json)`);
    process.exit(1);
  }
  console.log(`GARDE_LIENS_OK ${b.domaine ?? dossier} : ${b.liens} liens dans le HTML de ${b.pages} page(s)${suite}, 0 cible absente`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal().catch((e) => {
    console.error(`GARDE_LIENS_FAIL ${e.message}`);
    process.exit(1);
  });
}
