// Interface du logiciel (aucun accès direct aux fichiers ni au réseau : tout passe par window.coffre).
// Ce fichier : outils communs (window.U), verrou, menu, accueil, pages des outils en ligne, archives, réglages.
// modules.js ajoute : documents, conformité, sécurité ERP, actes et reçus, affichage.
(function () {
  "use strict";
  const K = window.coffre, RG = window.REGLES;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = RG.esc;
  const eur = (n) => Number(n || 0).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
  const quand = (iso) => (iso ? new Date(iso).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" }) : "jamais");
  const dateFichier = (f) => { const m = f.match(/^(\d{4})-(\d\d)-(\d\d)(?:_(\d\d)h(\d\d))?/); return m ? `${m[3]}/${m[2]}/${m[1]}${m[4] ? ` à ${m[4]}h${m[5]}` : ""}` : f; };
  const taille = (o) => (o > 1e6 ? (o / 1e6).toFixed(1) + " Mo" : Math.max(1, Math.round(o / 1e3)) + " ko");
  const main = $("#main");
  const S = { ETAT: null, OUTILS: [], D: null, PAGE: "accueil", SEL: {}, CACHE: {} };
  const PAGES = {};

  function msg(el, t, type) { if (!el) return; el.innerHTML = t ? `<div class="msg ${type === true ? "ok" : type || "err"}">${esc(t)}</div>` : ""; }
  function feuille(html, large) {
    const fond = $("#sheet"), corps = $("#sheet-body"); corps.style.maxWidth = large ? "900px" : "620px"; corps.innerHTML = html; fond.hidden = false;
    const fermer = () => { fond.hidden = true; corps.innerHTML = ""; };
    $$("[data-fermer]", corps).forEach((b) => (b.onclick = fermer));
    return { corps, fermer };
  }
  const demander = (q, bouton = "Confirmer") => new Promise((ok) => {
    const f = feuille(`<h2>Confirmer</h2><p>${esc(q)}</p><div class="pied"><button class="btn" data-fermer>Retour</button><span class="grow"></span><button class="btn d" id="dm-ok">${esc(bouton)}</button></div>`);
    $("#dm-ok", f.corps).onclick = () => { f.fermer(); ok(true); }; $$("[data-fermer]", f.corps).forEach((b) => b.addEventListener("click", () => ok(false)));
  });
  function toast(t) { const e = $("#toast"); e.textContent = t; e.hidden = false; clearTimeout(e._t); e._t = setTimeout(() => (e.hidden = true), 3200); }
  const erreur = (e) => toast(e.message || String(e));
  async function pdf(html, nom, opts) { try { const p = await K.pdf(html, nom, opts); if (p) toast("PDF enregistré" + (opts && opts.ranger ? " et rangé dans Documents" : "")); return p; } catch (e) { erreur(e); } }
  async function rechargerDonnees() { S.D = await K.donnees(); if (S.D.asso.logo) S.D.asso.logo_ton = await tonLogo(S.D.asso.logo); return S.D; }
  // « clair » : logo à fond transparent et très pâle (ex. tout blanc), à poser sur une couleur et jamais sur du blanc
  const TONS = new Map();
  function tonLogo(src) {
    if (!TONS.has(src)) TONS.set(src, new Promise((ok) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"); x.drawImage(img, 0, 0, 64, 64);
        const d = x.getImageData(0, 0, 64, 64).data; let vides = 0, somme = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 40) { vides++; continue; } somme += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) * d[i + 3] / 255; n += d[i + 3] / 255; }
        ok(vides > 200 && n && somme / n > 190 ? "clair" : "fonce");
      };
      img.onerror = () => ok("fonce"); img.src = src;
    }));
    return TONS.get(src);
  }
  async function enregistrer(section, valeur, action) { await K.enregistrer(section, valeur, action); await rechargerDonnees(); menu(); }


  // ---------------------------------------------------------------- Couleurs de l'association
  // Toute la palette se déduit de la couleur choisie : survol, texte lisible dessus (blanc ou foncé selon le contraste),
  // liens assez foncés pour être lus sur blanc, et couleur d'accent prise sur la roue chromatique (voir palette()).
  // Les fonds gris sont légèrement teintés de la même couleur.
  const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const rgbHex = (r) => "#" + r.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0")).join("");
  const lum = (hx) => { const [r, g, b] = hexRgb(hx).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contraste = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  function rgbHsl(hx) {
    const [r, g, b] = hexRgb(hx).map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1)); let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [(h * 60 + 360) % 360, s, l];
  }
  function hsl(h, s, l) {
    s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return rgbHex([(r + m) * 255, (g + m) * 255, (b + m) * 255]);
  }
  const melange = (a, b, t) => { const x = hexRgb(a), y = hexRgb(b); return rgbHex(x.map((v, i) => v * t + y[i] * (1 - t))); };
  const ENCRE = "#14201e";
  function palette(c) {
    if (!/^#[0-9a-f]{6}$/i.test(c || "")) c = "#0b3b36";
    c = c.toLowerCase();
    const [h, s, l] = rgbHsl(c), fonce = contraste("#ffffff", c) >= contraste(ENCRE, c);
    const sur = fonce ? "#ffffff" : ENCRE;
    let lien = c, k = 0; while (contraste(lien, "#ffffff") < 4.8 && k++ < 40) { const [a, b, m] = rgbHsl(lien); lien = hsl(a, b, m - 0.03); }
    // Accent = couleur complémentaire (opposée sur la roue), sauf si elle tombe dans les rouges ou les verts,
    // déjà réservés aux alertes et aux validations : on prend alors un or (39°).
    let ha = (h + 180) % 360; if (s < 0.08 || ha >= 330 || ha <= 20 || (ha >= 85 && ha <= 160)) ha = 39;
    const acc = hsl(ha, 0.82, 0.5), surAcc = contraste("#ffffff", acc) >= contraste(ENCRE, acc) ? "#ffffff" : ENCRE;
    let accTxt = hsl(ha, 1, 0.3); k = 0; while (contraste(accTxt, hsl(ha, 1, 0.93)) < 4.8 && k++ < 30) { const [a, b, m] = rgbHsl(accTxt); accTxt = hsl(a, b, m - 0.03); }
    const ts = Math.min(s, 0.25);
    let t = 0.66, navMute = melange(sur, c, t); while (contraste(navMute, c) < 4.5 && t < 0.98) { t += 0.04; navMute = melange(sur, c, t); }
    return {
      "--c": c, "--c2": fonce ? hsl(h, s, l + 0.07) : hsl(h, s, l - 0.08), "--sur-c": sur,
      "--nav-txt": melange(sur, c, 0.88), "--nav-mute": navMute, "--nav-ligne": sur + "26", "--nav-on": sur, "--nav-on-txt": fonce ? lien : c,
      "--lien": lien, "--voile": lien + "80",
      "--acc": acc, "--sur-acc": surAcc, "--acc-c": hsl(ha, 1, 0.93), "--acc-txt": accTxt,
      "--bg": hsl(h, ts * 0.5, 0.94), "--soft": hsl(h, ts * 0.6, 0.97), "--line": hsl(h, ts * 0.5, 0.9),
    };
  }
  function theme(c) {
    const p = palette(c), r = document.documentElement.style;
    for (const [k, v] of Object.entries(p)) r.setProperty(k, v);
    try { localStorage.setItem("couleur", p["--c"]); } catch (e) { /* écran de verrouillage seulement */ }
  }
  try { const c = localStorage.getItem("couleur"); if (c) theme(c); } catch (e) { /* rien */ }
  // Nom montré dans le logiciel et sur les affiches (les actes et reçus gardent la dénomination sociale)
  const nomAffiche = (a) => (a.affiche_nom === "usage" && a.nom_usage) || (a.affiche_nom === "sigle" && a.sigle) || a.nom || "";

  // ---------------------------------------------------------------- Dates : une année tapée sur 2 chiffres (25) devient 2025, pas 0025
  document.addEventListener("focusout", (e) => {
    const t = e.target; if (!t || t.type !== "date" || !t.value) return;
    const m = t.value.match(/^(\d{4,6})-(\d\d)-(\d\d)$/); if (!m) return;
    let y = Number(m[1]); if (y >= 100) return;
    y += 2000; if (y > new Date().getFullYear() + 30) y -= 100;
    t.value = `${y}-${m[2]}-${m[3]}`; t.dispatchEvent(new Event("input", { bubbles: true })); t.dispatchEvent(new Event("change", { bubbles: true }));
  });

  window.U = { K, $, $$, esc, eur, quand, taille, msg, feuille, demander, toast, erreur, pdf, S, PAGES, enregistrer, rechargerDonnees, aller: (p) => aller(p), menu: () => menu(), nomAffiche, palette };

  K.surProgression((p) => { const e = $("#prog"); if (!e) return; e.hidden = !p; if (p) e.textContent = `Sauvegarde… ${p.i}/${p.n} (${p.table})`; });
  K.surImport(async (p) => {
    if (!p.fini) { const e = $("#prog"); if (e) { e.hidden = false; e.textContent = `Import des documents… ${p.i}/${p.n}`; } return; }
    const b = p.fini; if (!S.ETAT || !S.ETAT.ouvert) return;
    await rechargerDonnees(); aller("documents");
    const f = feuille(b.erreur ? `<h2>Import impossible</h2><div class="msg err">${esc(b.erreur)}</div><div class="pied"><span class="grow"></span><button class="btn p" data-fermer>Fermer</button></div>`
      : `<h2>Import terminé</h2><p><b>${b.ajoutes}</b> document(s) rangé(s) et chiffré(s)${b.presents ? `, ${b.presents} déjà présent(s)` : ""}${b.erreurs.length ? `, <b>${b.erreurs.length}</b> en erreur` : ""}.</p>
        <p class="small muted">Les pièces du dossier sont dans « Documents », le reste dans « Bibliothèque ». Vos fichiers d'origine ne sont pas modifiés.</p>
        ${b.erreurs.length ? `<ul class="small">${b.erreurs.slice(0, 30).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}<div class="pied"><span class="grow"></span><button class="btn p" data-fermer>Fermer</button></div>`);
    return f;
  });
  K.surMaj(async () => { if (S.ETAT && S.ETAT.ouvert) { S.OUTILS = await K.outils(); if (S.PAGE === "accueil" || S.PAGE.startsWith("outil:")) aller(S.PAGE); } });
  K.surMajLogiciel((x) => { if (S.ETAT) S.ETAT.maj = x; if (!S.D) return; if (x.statut === "prete" || x.statut === "a_telecharger") menu(); if (S.PAGE === "reglages") aller("reglages"); });

  // ---------------------------------------------------------------- Verrou
  async function demarrer() {
    S.ETAT = await K.etat();
    const v = $("#verrou");
    if (!S.ETAT.ouvert) { $("#app").hidden = true; v.hidden = false; return S.ETAT.existe ? ecranDeverrouiller(v) : ecranCreer(v); }
    v.hidden = true; $("#app").hidden = false;
    S.OUTILS = await K.outils(); await rechargerDonnees();
    document.title = (nomAffiche(S.D.asso) || "Association") + " · Coffre";
    theme(S.D.asso.couleur);
    aller(!S.D.asso.nom ? "reglages" : S.PAGE);
  }
  function ecranCreer(v) {
    v.innerHTML = `<div class="card verrou"><h2>Bienvenue</h2>
      <p>Ce logiciel garde sur <b>cet ordinateur</b>, <b>chiffrés</b> : les documents de l'association, le registre de sécurité, les reçus fiscaux,
      et une copie quotidienne des données de vos outils en ligne (Cotisations, Madrassa, Ramadhan, Réservations, Aïd). Tout reste lisible <b>sans Internet</b>.</p>
      <label class="f">Emplacement</label><div class="row"><code class="grow small" id="v-racine">${esc(S.ETAT.racine)}</code><button class="btn sm" id="v-choisir">Changer</button></div>
      <label class="f">Mot de passe maître (10 caractères minimum)</label><input type="password" id="v-m1" autocomplete="new-password">
      <label class="f">Retapez-le</label><input type="password" id="v-m2" autocomplete="new-password">
      <div class="alerte-mdp"><b>Notez ce mot de passe sur papier</b> et rangez-le en lieu sûr (coffre de l'association). Sans lui, les données sont <b>illisibles</b> :
      personne, pas même les auteurs du logiciel, ne peut les ouvrir.</div>
      <label class="check"><input type="checkbox" id="v-note"> J'ai noté le mot de passe maître.</label>
      <div id="v-msg"></div><button class="btn p" style="width:100%;margin-top:12px" id="v-ok">Créer</button></div>`;
    $("#v-choisir").onclick = async () => { try { $("#v-racine").textContent = await K.choisirRacine(); S.ETAT = await K.etat(); if (S.ETAT.existe) demarrer(); } catch (e) { msg($("#v-msg"), e.message); } };
    $("#v-ok").onclick = async () => {
      const a = $("#v-m1").value, b = $("#v-m2").value;
      if (a !== b) return msg($("#v-msg"), "Les deux mots de passe sont différents.");
      if (!$("#v-note").checked) return msg($("#v-msg"), "Cochez « J'ai noté le mot de passe maître ».");
      try { $("#v-ok").disabled = true; await K.creer(a); demarrer(); } catch (e) { $("#v-ok").disabled = false; msg($("#v-msg"), e.message); }
    };
  }
  function ecranDeverrouiller(v) {
    v.innerHTML = `<form class="card verrou" id="v-form"><h2>Logiciel verrouillé</h2><p class="muted small">${esc(S.ETAT.racine)}</p>
      <label class="f">Mot de passe maître</label><input type="password" id="v-m" autocomplete="current-password" autofocus>
      <div id="v-msg"></div><button class="btn p" style="width:100%;margin-top:12px" id="v-ok">Déverrouiller</button>
      <p class="small muted" style="margin-top:10px">Autre dossier ? <a href="#" id="v-autre">Choisir un autre emplacement</a></p></form>`;
    $("#v-form").onsubmit = async (e) => { e.preventDefault(); $("#v-ok").disabled = true; msg($("#v-msg"), "Ouverture…", true);
      try { await K.deverrouiller($("#v-m").value); demarrer(); } catch (x) { $("#v-ok").disabled = false; msg($("#v-msg"), x.message); } };
    $("#v-autre").onclick = async (e) => { e.preventDefault(); try { await K.choisirRacine(); demarrer(); } catch (x) { msg($("#v-msg"), x.message); } };
  }
  async function verrouiller() { await K.verrouiller(); S.D = null; S.CACHE = {}; demarrer(); }

  // ---------------------------------------------------------------- Menu
  function badges() {
    const b = {};
    try {
      const dg = RG.diagnostic(S.D.asso, S.D.diagnostic.reponses || {}, S.D.erp);
      b.conformite = { n: dg.items.filter((x) => x.etat === "bad").length, r: true };
      b.securite = { n: (S.D.erp.controles || []).filter((x) => x.actif !== false && RG.etatControle(x).etat === "bad").length, r: true };
      const manq = window.PIECES ? window.PIECES.etat(S.D).filter((p) => p.n === "obl" && p.etat !== "ok").length : 0;
      b.documents = manq ? { n: manq, r: true } : { n: S.D.documents.filter((d) => d.echeance && RG.joursAvant(d.echeance) <= 30).length };
    } catch (e) { /* données incomplètes */ }
    for (const o of S.OUTILS) if (!o.connecte || (o.derniere && o.derniere.ok === false)) b["outil:" + o.id] = { n: "!", r: true };
    if (S.ETAT.maj && ["prete", "a_telecharger"].includes(S.ETAT.maj.statut)) b.reglages = { n: "1" };
    return b;
  }
  function menu() {
    const a = S.D.asso, b = badges();
    const item = (p, l) => `<button data-p="${esc(p)}" class="${S.PAGE === p ? "on" : ""}"><span>${esc(l)}</span>${b[p] && b[p].n ? `<span class="n ${b[p].r ? "r" : ""}">${esc(b[p].n)}</span>` : ""}</button>`;
    const am = a.logo ? a.affiche_menu || "logo_nom" : "nom", img = a.logo && am !== "nom" ? `<img src="${a.logo}" alt="${esc(nomAffiche(a))}" class="${a.logo_fond === "aucun" ? "sans-fond" : a.logo_ton === "clair" ? (contraste("#ffffff", palette(a.couleur)["--c"]) < 2 ? "fond-fonce" : "sans-fond") : ""}">` : "";
    $("#nav").innerHTML = `<div class="asso ${am === "logo" ? "logo-seul" : ""}">${img}${am === "logo" ? "" : `<div><b>${esc(nomAffiche(a) || "Votre association")}</b><span>${esc({ 1905: "Association cultuelle (1905)", 1901: "Association loi 1901", mixte: "Associations 1905 et 1901" }[a.regime] || "")}</span></div>`}</div>
      ${item("accueil", "Accueil")}
      ${S.OUTILS.length ? '<div class="sep">Outils en ligne</div>' + S.OUTILS.map((o) => item("outil:" + o.id, o.nom)).join("") : ""}
      <div class="sep">Gestion</div>${item("documents", "Documents")}${item("biblio", "Bibliothèque")}${item("conformite", "Conformité*")}${item("securite", "Sécurité ERP")}${item("actes", "Actes et reçus")}${item("affichage", "Affichage")}
      <div class="sep">Logiciel</div>${item("archives", "Sauvegardes et archives")}${item("reglages", "Réglages")}
      <div class="grow"></div><span id="prog" class="prog-txt" hidden></span><button id="nav-verrou"><span>Verrouiller</span></button>
      <div class="pied">Coffre ${esc(S.ETAT.version)} · logiciel libre</div>`;
    $$("#nav [data-p]").forEach((x) => (x.onclick = () => aller(x.dataset.p)));
    $("#nav-verrou").onclick = verrouiller;
  }
  async function aller(p) {
    S.PAGE = p; menu(); main.scrollTop = 0;
    try {
      if (p.startsWith("outil:")) return await pageOutil(p.slice(6));
      const f = PAGES[p]; if (!f) return aller("accueil");
      await f(main);
    } catch (e) { main.innerHTML = `<div class="msg err">${esc(e.message)}</div>`; }
  }

  // ---------------------------------------------------------------- Accueil
  async function dernieres(o) { // contenu de la dernière sauvegarde (gardé en mémoire)
    if (!o.derniere || !o.derniere.fichier) return null;
    const k = o.id + o.derniere.fichier; if (S.CACHE[k]) return S.CACHE[k];
    try { const c = await K.lire(o.id, o.derniere.fichier); S.CACHE = { ...Object.fromEntries(Object.entries(S.CACHE).filter(([x]) => !x.startsWith(o.id))), [k]: c }; return c; } catch (e) { return null; }
  }
  PAGES.accueil = async (m) => {
    const D = S.D, a = D.asso, dg = RG.diagnostic(a, D.diagnostic.reponses || {}, D.erp);
    const ctl = (D.erp.controles || []).filter((x) => x.actif !== false).map((x) => ({ x, e: RG.etatControle(x) }));
    const ech = [...D.documents.filter((d) => d.echeance).map((d) => ({ t: d.titre, date: d.echeance, p: "documents" })), ...(D.echeances || []).filter((e) => !e.faite).map((e) => ({ t: e.titre, date: e.date, p: "documents" })),
      ...ctl.filter((c) => c.e.prochain).map((c) => ({ t: c.x.nom, date: c.e.prochain, p: "securite" }))].map((e) => ({ ...e, j: RG.joursAvant(e.date) })).sort((x, y) => x.j - y.j);
    const todo = [];
    for (const it of dg.items.filter((x) => x.etat === "bad").slice(0, 4)) todo.push(["bad", it.q.t, it.q.action || "Voir le diagnostic", "conformite"]);
    for (const c of ctl.filter((c) => c.e.etat !== "ok").slice(0, 3)) todo.push([c.e.etat, `${c.x.nom} : ${c.e.libelle.toLowerCase()}`, "", "securite"]);
    for (const e of ech.filter((e) => e.j <= 30 && e.p === "documents").slice(0, 3)) todo.push([e.j < 0 ? "bad" : "warn", `${e.t} : ${e.j < 0 ? "échue depuis " + -e.j + " j" : "échéance dans " + e.j + " j"}`, "", "documents"]);
    for (const o of S.OUTILS.filter((o) => !o.connecte || !o.derniere || o.derniere.ok === false || Date.now() - new Date(o.derniere.le) > 3 * 864e5))
      todo.push(["warn", `${o.nom} : ${!o.connecte ? "pas connecté" : "pas de sauvegarde récente"}`, "", "outil:" + o.id]);
    let cot = null; const oc = S.OUTILS.find((o) => o.type === "cotisations");
    if (oc) { const c = await dernieres(oc); if (c) { const def = window.TABLEAUX.cotisations, ch = def.choix(c); if (ch.length) { const r = def.calcul(c, ch[0].id); cot = { o: oc, t: r.tuiles }; } } }
    const nbDocs = D.documents.length;
    m.innerHTML = `<div class="entete"><div><h2>${esc(a.accueil || "Assalamou Aleykoum")}</h2><p class="sub" style="margin:0">${new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · données de l'association chiffrées sur cet ordinateur</p></div></div>
      <div class="kpis">
        ${cot ? `<button class="kpi vert" data-go="outil:${cot.o.id}"><small>Adhérents à jour</small><b>${esc(cot.t[1][1])} / ${esc(cot.t[0][1])}</b><em>${esc(cot.t[2][1])} à relancer · ${esc(cot.t[3][1])}</em></button>` : ""}
        <button class="kpi ${dg.items.some((x) => x.etat === "bad") ? "rouge" : "vert"}" data-go="conformite"><small>Conformité*</small><b>${dg.items.filter((x) => x.etat === "bad").length} important(s)</b><em>${dg.items.filter((x) => x.etat === "warn" || x.etat === "neu").length} à vérifier · ${D.diagnostic.le ? "auto-diagnostic du " + new Date(D.diagnostic.le).toLocaleDateString("fr-FR") : "auto-diagnostic jamais fait"}</em></button>
        <button class="kpi ${ctl.some((c) => c.e.etat === "bad") ? "rouge" : ctl.some((c) => c.e.etat === "warn") ? "orange" : ""}" data-go="securite"><small>Sécurité ERP</small><b>${ctl.length ? (ctl.filter((c) => c.e.etat === "ok").length + " / " + ctl.length) : "—"}</b><em>${ctl.length ? "contrôles à jour" : "registre à remplir"}</em></button>
        <button class="kpi" data-go="documents"><small>Documents rangés</small><b>${nbDocs}</b><em>${ech.filter((e) => e.p === "documents" && e.j <= 30).length} échéance(s) sous 30 jours</em></button>
        <button class="kpi" data-go="archives"><small>Outils sauvegardés</small><b>${S.OUTILS.filter((o) => o.derniere && o.derniere.ok).length} / ${S.OUTILS.length}</b><em>une copie chiffrée par jour</em></button>
      </div>
      <div class="grid2"><div class="card"><h3>À faire</h3><div class="todo">${todo.slice(0, 8).map(([c, t, b, p]) => `<div><span class="feu ${c}"></span><span>${esc(t)}${b ? `<br><span class="small muted">${esc(b)}</span>` : ""}</span><button class="btn sm" data-go="${esc(p)}">Ouvrir</button></div>`).join("") || '<p class="muted">Rien d\'urgent. Pensez à refaire l\'auto-diagnostic chaque année.</p>'}</div></div>
      <div class="card"><h3>Prochaines échéances</h3><div class="lignes">${ech.filter((e) => e.j >= -60).slice(0, 8).map((e) => `<div><span>${esc(e.t)}</span><span class="pill ${e.j < 0 ? "bad" : e.j <= 30 ? "warn" : "neu"}">${RG.dateFr(e.date)}</span></div>`).join("") || '<p class="muted">Ajoutez les dates d\'échéance de vos documents (assurance, contrats…) et le registre de sécurité.</p>'}</div></div></div>
      <div class="card" style="margin-top:14px"><h3>Outils en ligne</h3>${S.OUTILS.length ? `<div class="lignes">${S.OUTILS.map((o) => `<div><span><b>${esc(o.nom)}</b> <span class="small muted">${esc(o.type_nom)}</span></span><span class="small">${etatOutil(o)}</span><span><button class="btn sm" data-go="outil:${o.id}">Tableau de bord</button> <button class="btn sm" data-admin="${o.id}">Espace admin</button></span></div>`).join("")}</div>`
        : '<p class="muted">Aucun outil lié. <a href="#" data-go="reglages">Choisir les applications à lier</a>.</p>'}</div>`;
    $$("[data-go]", m).forEach((b) => (b.onclick = (e) => { e.preventDefault(); aller(b.dataset.go); }));
    $$("[data-admin]", m).forEach((b) => (b.onclick = () => K.ouvrirAdmin(b.dataset.admin).catch(erreur)));
  };

  // ---------------------------------------------------------------- Outils en ligne
  function etatOutil(o) {
    const d = o.derniere;
    if (!o.connecte) return '<span class="pill warn">Non connecté</span>';
    if (d && d.ok === false) return `<span class="pill bad" title="${esc(d.erreur)}">Échec le ${quand(d.echec_le)}</span>`;
    if (!d) return '<span class="pill warn">Aucune sauvegarde</span>';
    const j = Math.floor((Date.now() - new Date(d.le)) / 864e5);
    return `<span class="pill ${j > 2 ? "warn" : "ok"}">Sauvegardé le ${quand(d.le)}</span>`;
  }
  const NOM_CHOIX = { aid: "Campagne", reservations: "Événement", ramadhan: "Saison", madrassa: "Année scolaire", cotisations: "Période" };
  async function pageOutil(id) {
    S.OUTILS = await K.outils(); const o = S.OUTILS.find((x) => x.id === id); if (!o) return aller("accueil");
    const sel = S.SEL[id] || (S.SEL[id] = { fichier: null, choix: null, table: null });
    const fichiers = await K.sauvegardes(o.id);
    if (!sel.fichier || !fichiers.some((x) => x.fichier === sel.fichier)) sel.fichier = fichiers[0]?.fichier || null;
    main.innerHTML = `<div class="entete"><div><h2>${esc(o.nom)}</h2><p class="sub" style="margin:0">${esc(o.type_nom)} · <a href="#" id="o-site">${esc(o.site || "adresse du site non renseignée")}</a> · ${etatOutil(o)}</p></div>
      <div class="row"><button class="btn p" id="o-admin">Ouvrir l'espace admin</button><button class="btn" id="o-sauver" ${o.connecte ? "" : "disabled"}>Sauvegarder maintenant</button>
      <button class="btn" id="o-exp" ${sel.fichier ? "" : "disabled"}>Exporter (Excel)</button><button class="btn" id="o-plus" title="Autres actions">…</button></div></div>
      <div id="o-m"></div>
      ${fichiers.length ? `<div class="row" style="margin-bottom:12px"><label class="small muted">Sauvegarde <select id="o-fichier" style="width:auto">${fichiers.map((x, i) => `<option value="${esc(x.fichier)}" ${x.fichier === sel.fichier ? "selected" : ""}>${dateFichier(x.fichier)}${i === 0 ? " (la plus récente)" : ""}</option>`).join("")}</select></label><span id="o-choix"></span></div><div id="o-corps"><p class="muted">Déchiffrement…</p></div>`
        : `<div class="card"><p>${o.connecte ? "Aucune sauvegarde pour l'instant : cliquez « Sauvegarder maintenant »." : "Connectez le logiciel à cet outil pour qu'il en garde une copie chiffrée chaque jour et affiche son tableau de bord sans Internet."}</p>
          ${o.connecte ? "" : '<button class="btn p" id="o-co">Se connecter</button>'}</div>`}`;
    $("#o-admin").onclick = () => K.ouvrirAdmin(o.id).catch((e) => { erreur(e); if (!o.site) adresseSite(o); });
    $("#o-site").onclick = (e) => { e.preventDefault(); adresseSite(o); };
    $("#o-sauver").onclick = async () => { $("#o-sauver").disabled = true; msg($("#o-m"), "Sauvegarde en cours…", "info"); try { const d = await K.sauvegarder(o.id); S.SEL[id].fichier = null; await pageOutil(id); toast(`Sauvegarde faite : ${d.lignes.toLocaleString("fr-FR")} ligne(s)`); } catch (e) { await pageOutil(id); msg($("#o-m"), e.message); } };
    $("#o-exp").onclick = async () => { try { const r = await K.exporter(o.id, sel.fichier, ["xlsx", "json", "sql"]); if (r) toast("Export enregistré"); } catch (e) { erreur(e); } };
    $("#o-plus").onclick = () => menuOutil(o);
    const co = $("#o-co"); if (co) co.onclick = () => connecter(o);
    if (!sel.fichier) return;
    $("#o-fichier").onchange = (e) => { sel.fichier = e.target.value; pageOutil(id); };
    let C;
    try { C = await K.lire(o.id, sel.fichier); } catch (e) { $("#o-corps").innerHTML = `<div class="msg err">${esc(e.message)}</div>`; return; }
    const def = window.TABLEAUX[C.type], choix = def ? def.choix(C) : [];
    if (choix.length && !choix.some((x) => x.id === sel.choix)) sel.choix = choix[0].id;
    if (choix.length) { $("#o-choix").innerHTML = `<label class="small muted">${NOM_CHOIX[C.type] || "Choix"} <select id="o-ch" style="width:auto">${choix.map((x) => `<option value="${esc(x.id)}" ${x.id === sel.choix ? "selected" : ""}>${esc(x.l)}</option>`).join("")}</select></label>`;
      $("#o-ch").onchange = (e) => { sel.choix = e.target.value; dessiner(); }; }
    dessiner();
    function dessiner() {
      const r = def && sel.choix != null ? def.calcul(C, sel.choix) : { tuiles: [], tableaux: [] };
      const tables = Object.keys(C.tables).filter((t) => C.tables[t].length); if (!sel.table || !tables.includes(sel.table)) sel.table = tables[0];
      const barres = (r.barres || []).filter((b) => b.lignes.length);
      $("#o-corps").innerHTML = `<p class="small muted">Données du ${quand(C.le)}, consultables sans Internet. Pour modifier, utilisez « Ouvrir l'espace admin ».</p>
        <div class="kpis">${r.tuiles.map(([l, v, h, cls]) => `<div class="kpi ${{ rouge: "rouge", vert: "vert", orange: "orange" }[cls] || ""}"><small>${esc(l)}</small><b>${esc(v)}</b>${h ? `<em>${esc(h)}</em>` : ""}</div>`).join("")}</div>
        ${barres.length ? `<div class="grid">${barres.map((b) => { const mx = Math.max(1, ...b.lignes.map((l) => Number(l[1]) || 0)); return `<div class="card"><h3>${esc(b.titre)}</h3><div class="barres">${b.lignes.slice(0, 16).map(([k, v, t]) => `<div><span>${esc(k)}</span><span class="piste"><span class="b" style="width:${Math.max(1, (Number(v) || 0) / mx * 100)}%;opacity:${v ? 1 : .2}"></span></span><span class="num" style="text-align:right">${esc(t)}</span></div>`).join("")}</div></div>`; }).join("")}</div>` : ""}
        ${r.grille ? grilleHtml(r.grille, sel.choix) : ""}
        ${r.tableaux.filter((t) => t.lignes.length).map((t, i) => `<div class="card" style="margin-top:14px"><div class="row"><h3 class="grow" style="margin:0">${esc(t.titre)} <span class="muted small">(${t.lignes.length})</span></h3><input type="search" data-rt="${i}" placeholder="Rechercher…" style="max-width:240px"></div>
          <div class="tbl" style="max-height:440px;margin-top:8px"><table class="t"><thead><tr>${t.colonnes.map((c, j) => `<th class="${t.num.includes(j) ? "num" : ""}">${esc(c)}</th>`).join("")}</tr></thead><tbody data-tb="${i}"></tbody></table></div></div>`).join("")}
        <details class="card" style="margin-top:14px"><summary><b>Toutes les données</b> <span class="muted small">(${tables.length} table(s))</span></summary>
          <div class="row" style="margin-top:8px"><select id="d-table" style="width:auto">${tables.map((t) => `<option ${t === sel.table ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>
          <input type="search" id="d-rech" placeholder="Rechercher…" style="max-width:260px"><span id="d-info" class="small muted"></span></div>
          <div class="tbl" style="max-height:480px;margin-top:8px"><table class="t" id="d-tab"></table></div></details>`;
      const T = r.tableaux.filter((t) => t.lignes.length);
      T.forEach((t, i) => { const tb = $(`[data-tb="${i}"]`), q = $(`[data-rt="${i}"]`);
        const f = () => { const s = q.value.trim().toLowerCase(), l = s ? t.lignes.filter((x) => x.join(" ").toLowerCase().includes(s)) : t.lignes;
          tb.innerHTML = l.slice(0, 500).map((x) => `<tr>${x.map((v, j) => `<td class="${t.num.includes(j) ? "num" : ""}">${esc(v)}</td>`).join("")}</tr>`).join(""); };
        q.oninput = f; f(); });
      const grilleDonnees = () => {
        const l = C.tables[sel.table] || [], q = $("#d-rech").value.trim().toLowerCase(), f = q ? l.filter((x) => JSON.stringify(x).toLowerCase().includes(q)) : l;
        const cols = [...new Set(f.slice(0, 200).flatMap((x) => Object.keys(x)))], aff = (v) => (v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
        $("#d-info").textContent = `${f.length} ligne(s)${f.length > 300 ? ", 300 affichées" : ""}`;
        $("#d-tab").innerHTML = `<thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${f.slice(0, 300).map((x) => `<tr>${cols.map((c) => `<td>${esc(aff(x[c]).slice(0, 120))}</td>`).join("")}</tr>`).join("")}</tbody>`;
      };
      if (tables.length) { $("#d-table").onchange = (e) => { sel.table = e.target.value; grilleDonnees(); }; $("#d-rech").oninput = grilleDonnees; grilleDonnees(); }
    }
  }
  function grilleHtml(g, periode) {
    const ecoul = window.COTIS.moisEcoules(periode).map((m) => m.mois);
    return `<div class="card" style="margin-top:14px"><h3>Grille mensuelle</h3><div class="tbl" style="max-height:520px"><table class="t"><thead><tr><th>Nom</th>${g.mois.map((m) => `<th class="num">${window.COTIS.nomMois(m.mois)}</th>`).join("")}<th class="num">Total</th><th>État</th></tr></thead><tbody>
      ${g.lignes.map((l) => { const men = l.eng && l.eng.frequence === "mensuel" && l.eng.montant;
        return `<tr><td>${esc(l.nom)}</td>${g.mois.map((m) => { const v = l.verses.filter((c) => c.mois === m.mois).reduce((s, c) => s + Number(c.montant), 0); return `<td class="${v ? "g-ok" : men && ecoul.includes(m.mois) ? "g-ko" : "g"}">${v ? Math.round(v) : ""}</td>`; }).join("")}<td class="num">${l.total ? eur(l.total) : ""}</td><td class="small">${esc(l.etat)}</td></tr>`; }).join("")}</tbody></table></div></div>`;
  }
  function menuOutil(o) {
    const f = feuille(`<h2>${esc(o.nom)}</h2><div class="todo" style="margin-top:12px">
      <div><span class="feu neu"></span><span>Adresse du site (pour l'espace admin)</span><button class="btn sm" id="m-site">Modifier</button></div>
      <div><span class="feu neu"></span><span>Connexion du logiciel (lecture pour les sauvegardes)</span><button class="btn sm" id="m-co">${o.connecte ? "Reconnecter" : "Se connecter"}</button></div>
      <div><span class="feu neu"></span><span>Oublier la connexion de l'espace admin sur cet ordinateur</span><button class="btn sm" id="m-oubli">Oublier</button></div>
      <div><span class="feu neu"></span><span>Renommer</span><button class="btn sm" id="m-nom">Renommer</button></div>
      <div><span class="feu bad"></span><span>Supprimer ce profil lié (ses sauvegardes restent dans le dossier)</span><button class="btn sm d" id="m-ret">Supprimer</button></div></div>
      <div class="pied"><span class="grow"></span><button class="btn" data-fermer>Fermer</button></div>`);
    $("#m-site", f.corps).onclick = () => { f.fermer(); adresseSite(o); };
    $("#m-co", f.corps).onclick = () => { f.fermer(); connecter(o); };
    $("#m-oubli", f.corps).onclick = async () => { await K.oublierConnexionAdmin(o.id); f.fermer(); toast("Connexion de l'espace admin oubliée sur cet ordinateur"); };
    $("#m-nom", f.corps).onclick = () => { const g = feuille(`<h2>Renommer</h2><input type="text" id="rn" value="${esc(o.nom)}" maxlength="60"><div id="rn-m"></div><div class="pied"><button class="btn" data-fermer>Annuler</button><span class="grow"></span><button class="btn p" id="rn-ok">Enregistrer</button></div>`);
      $("#rn-ok", g.corps).onclick = async () => { try { await K.modifierOutil(o.id, { nom: $("#rn").value }); g.fermer(); S.OUTILS = await K.outils(); aller("outil:" + o.id); } catch (e) { msg($("#rn-m"), e.message); } }; };
    $("#m-ret", f.corps).onclick = () => { f.fermer(); supprimerOutil(o, "accueil"); };
  }
  // Supprimer un profil lié : confirmation, puis retrait de la liaison et de la connexion admin gardée sur cet ordinateur.
  // Les sauvegardes déjà faites restent dans le dossier du coffre (rien n'est effacé sur le site de l'outil).
  async function supprimerOutil(o, apres = "reglages") {
    if (!o) return;
    if (!(await demander(`Supprimer le profil lié « ${o.nom} » ?

Le logiciel ne sauvegardera plus cet outil et oubliera sa connexion sur cet ordinateur. Les sauvegardes déjà faites restent dans le dossier, et rien n'est effacé sur le site de l'outil.`, "Supprimer"))) return;
    try { await K.retirerOutil(o.id); await K.oublierConnexionAdmin(o.id).catch(() => {}); S.OUTILS = await K.outils(); menu(); toast(`« ${o.nom} » supprimé`); aller(apres); } catch (e) { erreur(e); }
  }
  function adresseSite(o) {
    const f = feuille(`<h2>Adresse du site de « ${esc(o.nom)} »</h2><p class="small muted">L'adresse où les responsables se connectent (ex. https://cotisations-mastructure.pages.dev). L'espace admin s'ouvre dans une fenêtre du logiciel ; vous vous y connectez une fois, la connexion est gardée sur cet ordinateur.</p>
      <input type="text" id="as" value="${esc(o.site)}" placeholder="https://…"><div id="as-m"></div><div class="pied"><button class="btn" data-fermer>Annuler</button><span class="grow"></span><button class="btn p" id="as-ok">Enregistrer</button></div>`);
    $("#as-ok", f.corps).onclick = async () => { try { await K.modifierOutil(o.id, { site: $("#as").value }); f.fermer(); S.OUTILS = await K.outils(); aller("outil:" + o.id); } catch (e) { msg($("#as-m"), e.message); } };
  }
  function connecter(o, apres) {
    const f = feuille(`<h2>Connexion à « ${esc(o.nom)} »</h2>
      <p class="small muted">${esc((S.ETAT.types[o.type] || {}).aide || "")} Le mot de passe n'est <b>pas</b> gardé : le logiciel garde seulement une autorisation de lecture, chiffrée, pour les sauvegardes.</p>
      <form id="c-form"><label class="f">Identifiant</label><input type="text" id="c-id" autocomplete="off">
      <label class="f">Mot de passe</label><input type="password" id="c-mdp" autocomplete="off">
      <div id="c-code-z" hidden><label class="f">Code de l'application d'authentification (6 chiffres)</label><input type="text" id="c-code" inputmode="numeric" maxlength="7" autocomplete="one-time-code"></div>
      <div id="c-msg"></div><div class="pied"><button class="btn" type="button" data-fermer>Plus tard</button><span class="grow"></span><button class="btn p" id="c-ok">Se connecter</button></div></form>`);
    let attenteCode = false;
    $("#c-form", f.corps).onsubmit = async (e) => {
      e.preventDefault(); const b = $("#c-ok"); b.disabled = true; msg($("#c-msg"), "Connexion…", "info");
      try {
        if (attenteCode) await K.validerCode(o.id, $("#c-code").value);
        else { const r = await K.connecter(o.id, $("#c-id").value, $("#c-mdp").value); $("#c-mdp").value = "";
          if (r && r.code) { attenteCode = true; $("#c-code-z").hidden = false; $("#c-code").focus(); b.disabled = false; b.textContent = "Valider le code"; msg($("#c-msg"), "Saisissez le code affiché par l'application d'authentification.", "info"); return; } }
        msg($("#c-msg"), "Connecté. Première sauvegarde…", "info");
        try { await K.sauvegarder(o.id); } catch (x) { /* affichée sur la page */ }
        f.fermer(); S.OUTILS = await K.outils(); if (apres) apres(); else aller("outil:" + o.id);
      } catch (x) { b.disabled = false; msg($("#c-msg"), x.message); }
    };
  }

  // ---------------------------------------------------------------- Sauvegardes et archives
  PAGES.archives = async (m) => {
    S.OUTILS = await K.outils(); const copies = await K.copiesLogiciel();
    const listes = await Promise.all(S.OUTILS.map(async (o) => ({ o, l: await K.sauvegardes(o.id) })));
    m.innerHTML = `<div class="entete"><div><h2>Sauvegardes et archives</h2><p class="sub" style="margin:0">Sauvegardes chiffrées automatiques, et archive en clair lisible sans le logiciel</p></div><button class="btn" id="ar-dos">Ouvrir le dossier du Coffre</button></div>
      <div class="grid2"><div class="card"><h3>Exporter une archive (en clair)</h3><p class="small muted">Un dossier rangé comme vos documents (01 Gouvernance, 03 Trésorerie, 05 Bâtiment…), avec les registres en CSV, un sommaire à ouvrir dans un navigateur et l'empreinte de chaque fichier. Lisible sans ce logiciel.</p>
        <div class="todo">${Object.entries(S.ETAT.profils).map(([k, l]) => `<div><span class="feu neu"></span><span>${esc(l)}</span><button class="btn sm" data-arch="${k}">Exporter</button></div>`).join("")}</div>
        <label class="check"><input type="checkbox" id="ar-res"> Inclure les documents à accès restreint (pièces d'identité, signatures)</label></div>
      <div class="card"><h3>Copie de secours hors de cet ordinateur</h3><p class="small">Le dossier du Coffre ci-dessous contient tout, <b>chiffré</b>. Copiez-le régulièrement sur une clé USB ou un disque externe rangé ailleurs : il reste illisible sans le mot de passe maître.</p>
        <p><code>${esc(S.ETAT.racine)}</code></p><p class="small muted">Données du logiciel : ${copies.length} copie(s) quotidienne(s) gardée(s) (30 au plus)${copies[0] ? ", la dernière du " + dateFichier(copies[0]) : ""}.</p></div></div>
      <h3 style="margin-top:20px">Sauvegardes des outils en ligne</h3>
      ${listes.map(({ o, l }) => `<div class="card" style="margin-top:10px"><div class="row"><b class="grow">${esc(o.nom)}</b>${etatOutil(o)}</div>
        ${l.length ? `<div class="tbl" style="max-height:220px;margin-top:8px"><table class="t"><tbody>${l.map((x) => `<tr><td>${dateFichier(x.fichier)}</td><td class="small muted">${taille(x.taille)}</td><td class="num"><button class="btn sm" data-voir="${o.id}|${esc(x.fichier)}">Tableau de bord</button> <button class="btn sm" data-exp="${o.id}|${esc(x.fichier)}">Exporter</button></td></tr>`).join("")}</tbody></table></div>` : '<p class="muted small">Aucune sauvegarde.</p>'}</div>`).join("") || '<p class="muted">Aucun outil lié.</p>'}`;
    $("#ar-dos").onclick = () => K.ouvrirDossier();
    $$("[data-arch]", m).forEach((b) => (b.onclick = async () => { b.disabled = true; try { const r = await K.archive(b.dataset.arch, $("#ar-res").checked); if (r) toast(`Archive créée : ${r.fichiers} fichier(s)`); } catch (e) { erreur(e); } finally { b.disabled = false; } }));
    $$("[data-voir]", m).forEach((b) => (b.onclick = () => { const [id, f] = b.dataset.voir.split("|"); S.SEL[id] = { fichier: f, choix: null, table: null }; aller("outil:" + id); }));
    $$("[data-exp]", m).forEach((b) => (b.onclick = async () => { const [id, f] = b.dataset.exp.split("|"); try { const r = await K.exporter(id, f, ["xlsx", "json", "sql"]); if (r) toast("Export enregistré"); } catch (e) { erreur(e); } }));
  };

  // ---------------------------------------------------------------- Réglages
  const APPS = [["cotisations", "Cotisations", "Adhérents, versements, relances"], ["madrassa", "Madrassa", "Élèves, familles, paiements, notes"], ["ramadhan", "Ramadhan", "Iftar, colis, chèques viande"],
    ["reservations", "Réservations", "Listes d'inscrits, pointage le jour J"], ["aid", "Aïd", "Réservations, pesée, encaissements"]];
  PAGES.reglages = async (m) => {
    const a = S.D.asso, maj = S.ETAT.maj || {};
    S.OUTILS = await K.outils();
    m.innerHTML = `<h2>Réglages</h2><p class="sub">Fiche de l'association, applications liées, mises à jour, sécurité</p>
      <div class="card"><h3>Votre association</h3><p class="small muted">Ces informations remplissent les actes, les reçus, les affiches et les archives.</p>
        <div class="f3"><div><label class="f">Dénomination sociale (statuts)</label><input type="text" id="a-nom" value="${esc(a.nom)}"></div><div><label class="f">Nom d'usage</label><input type="text" id="a-usage" value="${esc(a.nom_usage)}" placeholder="facultatif"></div><div><label class="f">Sigle</label><input type="text" id="a-sigle" value="${esc(a.sigle)}"></div>
        <div><label class="f">Régime</label><select id="a-regime"><option value="1905">Association cultuelle (loi 1905)</option><option value="1901" ${a.regime === "1901" ? "selected" : ""}>Association loi 1901</option><option value="mixte" ${a.regime === "mixte" ? "selected" : ""}>Deux associations (1905 + 1901)</option></select></div>
        <div><label class="f">N° RNA</label><input type="text" id="a-rna" value="${esc(a.rna)}" placeholder="W…"></div><div><label class="f">SIRET</label><input type="text" id="a-siret" value="${esc(a.siret)}"></div>
        <div><label class="f">Exercice comptable</label><select id="a-ex"><option value="civil">Année civile</option><option value="scolaire" ${a.exercice === "scolaire" ? "selected" : ""}>Septembre → août</option></select></div></div>
        <div class="f3"><div style="grid-column:span 2"><label class="f">Adresse</label><input type="text" id="a-adr" value="${esc(a.adresse)}"></div><div><label class="f">Code postal</label><input type="text" id="a-cp" value="${esc(a.code_postal)}"></div>
        <div><label class="f">Ville</label><input type="text" id="a-ville" value="${esc(a.ville)}"></div><div><label class="f">E-mail</label><input type="email" id="a-mail" value="${esc(a.email)}"></div><div><label class="f">Téléphone</label><input type="tel" id="a-tel" value="${esc(a.tel)}"></div>
        <div><label class="f">Président(e)</label><input type="text" id="a-pres" value="${esc(a.president)}"></div><div><label class="f">Trésorier(e)</label><input type="text" id="a-tres" value="${esc(a.tresorier)}"></div><div><label class="f">Secrétaire</label><input type="text" id="a-sec" value="${esc(a.secretaire)}"></div>
        <div><label class="f">Signataire des reçus fiscaux</label><input type="text" id="a-sig" value="${esc(a.signataire_recus)}" placeholder="ex. Le trésorier, …"></div>
        <div><label class="f">Couleur (le reste de la palette en découle)</label><input type="color" id="a-coul" value="${esc(a.couleur || "#0b3b36")}" style="height:38px;width:100%"></div>
        <div><label class="f">Logo (PNG ou JPG)</label><input type="file" id="a-logo" accept="image/png,image/jpeg"></div></div>
        <h3 style="margin-top:16px">Affichage dans le logiciel</h3>
        <div class="f3"><div><label class="f">Nom affiché</label><select id="a-affnom">${[["denomination", "Dénomination sociale"], ["usage", "Nom d'usage"], ["sigle", "Sigle"]].map(([k, l]) => `<option value="${k}" ${(a.affiche_nom || "denomination") === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        <div><label class="f">En haut du menu</label><select id="a-affmenu">${[["logo_nom", "Logo et nom"], ["nom", "Nom seul"], ["logo", "Logo seul"]].map(([k, l]) => `<option value="${k}" ${(a.affiche_menu || "logo_nom") === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        <div><label class="f">Fond du logo</label><select id="a-fond"><option value="auto">Automatique (selon la couleur du logo)</option><option value="aucun" ${a.logo_fond === "aucun" ? "selected" : ""}>Sans fond (logo transparent)</option></select></div>
        <div style="grid-column:span 2"><label class="f">Message d'accueil</label><input type="text" id="a-accueil" list="a-accueils" value="${esc(a.accueil || "Assalamou Aleykoum")}"><datalist id="a-accueils"><option value="Assalamou Aleykoum"><option value="Salam"><option value="Bonjour"><option value="Bienvenue"></datalist></div>
        <div><label class="f">Aperçu des couleurs</label><div class="row" id="a-apercu"></div></div></div>
        <div id="a-m"></div><div class="pied">${a.logo ? '<img src="' + a.logo + '" class="logo-apercu' + (a.logo_ton === "clair" ? " clair" : "") + '" alt=""><button class="btn sm" id="a-sansLogo">Retirer le logo</button>' : ""}<span class="grow"></span><button class="btn p" id="a-ok">Enregistrer</button></div></div>

      <div class="card" style="margin-top:14px"><h3>Applications liées</h3><p class="small muted">Choisissez les outils en ligne que votre association utilise. Chacun apparaît dans le menu avec son tableau de bord, une sauvegarde chiffrée par jour et un accès direct à son espace admin.</p>
        <div class="app-choix">${APPS.map(([k, n, d]) => { const l = S.OUTILS.filter((o) => o.type === k);
          return `<div class="card"><div class="row"><b class="grow">${n}</b>${l.length ? '<span class="pill ok">Liée</span>' : '<span class="pill neu">Non liée</span>'}</div><span class="small muted">${d}</span>
            ${l.map((o) => `<div class="row small" style="gap:6px"><span class="grow">${esc(o.nom)} · ${etatOutil(o)}</span><button class="btn sm d" data-suppr="${o.id}" title="Supprimer ce profil lié">Supprimer</button></div>`).join("")}<div class="row"><button class="btn sm ${l.length ? "" : "p"}" data-lier="${k}">${l.length ? "Lier une autre instance" : "Lier"}</button>${l.map((o) => `<button class="btn sm" data-go="outil:${o.id}">Ouvrir ${l.length > 1 ? esc(o.nom) : ""}</button>`).join("")}</div></div>`; }).join("")}</div></div>

      <div class="grid2" style="margin-top:14px"><div class="card"><h3>Mises à jour du logiciel</h3><p>Version installée : <b>${esc(S.ETAT.version)}</b></p>
        <p class="small">${esc(maj.message || "Le logiciel vérifie les nouvelles versions à l'ouverture puis toutes les 6 heures.")}${maj.progression && maj.statut === "telechargement" ? " (" + maj.progression + " %)" : ""}</p>
        <p class="small muted">Les nouvelles versions s'installent sans réinstaller ni toucher à vos données (Windows : à la fermeture du logiciel). Sur Mac, le logiciel vous prévient et ouvre la page de téléchargement.</p>
        <label class="small row" style="gap:8px;margin:8px 0"><input type="checkbox" id="mj-auto" ${maj.auto === false ? "" : "checked"}> Rechercher automatiquement les nouvelles versions (contacte GitHub)</label>
        <div class="row"><button class="btn" id="mj-v">Vérifier maintenant</button>${["prete", "a_telecharger"].includes(maj.statut) ? `<button class="btn a" id="mj-i">${maj.statut === "prete" ? "Redémarrer et installer" : "Télécharger la nouvelle version"}</button>` : ""}</div></div>
      <div class="card"><h3>Mot de passe maître</h3><label class="f">Mot de passe actuel</label><input type="password" id="r-a" autocomplete="off">
        <div class="f2"><div><label class="f">Nouveau (10 caractères min.)</label><input type="password" id="r-n1" autocomplete="off"></div><div><label class="f">Retapez-le</label><input type="password" id="r-n2" autocomplete="off"></div></div>
        <p class="small muted">Tout est rechiffré (documents, sauvegardes) : cela peut prendre une minute. Les copies déjà faites sur clé USB gardent l'ancien mot de passe.</p><div id="r-msg"></div><button class="btn p" id="r-ok">Changer</button></div></div>
      <p class="small muted" style="margin-top:14px">Dossier : <code>${esc(S.ETAT.racine)}</code> · logiciel libre (AGPL v3) · aucune donnée n'est envoyée ailleurs que vers les sites de vos outils et la page des mises à jour (GitHub, désactivable ci-dessus).</p>`;
    let logo = a.logo || "";
    const apercu = () => { const p = palette($("#a-coul").value); $("#a-apercu").innerHTML = [["--c", "--sur-c", "Principal"], ["--c2", "--sur-c", "Survol"], ["--acc", "--sur-acc", "Accent"], ["--acc-c", "--acc-txt", "Info"]]
      .map(([f, t, l]) => `<span class="pill" style="background:${p[f]};color:${p[t]};border:1px solid ${p["--line"]}">${l}</span>`).join("") + `<span class="pill" style="color:${p["--lien"]}">Lien</span>`; };
    apercu(); $("#a-coul").oninput = apercu;
    $("#a-logo").onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { logo = await reduire(f); toast("Logo prêt : cliquez Enregistrer"); } catch (x) { erreur(x); } };
    const sl = $("#a-sansLogo"); if (sl) sl.onclick = () => { logo = ""; toast("Logo retiré : cliquez Enregistrer"); };
    $("#a-ok").onclick = async () => {
      const v = (id) => $(id).value.trim();
      if (!v("#a-nom")) return msg($("#a-m"), "Le nom est obligatoire.");
      try {
        await enregistrer("asso", { ...a, nom: v("#a-nom"), nom_usage: v("#a-usage"), sigle: v("#a-sigle"), affiche_nom: v("#a-affnom"), affiche_menu: v("#a-affmenu"), logo_fond: v("#a-fond"), accueil: v("#a-accueil") || "Assalamou Aleykoum", regime: v("#a-regime"), rna: v("#a-rna"), siret: v("#a-siret"), exercice: v("#a-ex"), adresse: v("#a-adr"), code_postal: v("#a-cp"), ville: v("#a-ville"),
          email: v("#a-mail"), tel: v("#a-tel"), president: v("#a-pres"), tresorier: v("#a-tres"), secretaire: v("#a-sec"), signataire_recus: v("#a-sig"), couleur: v("#a-coul"), logo }, "Fiche de l'association modifiée");
      } catch (e) { return msg($("#a-m"), e.message); }
      theme(S.D.asso.couleur); document.title = nomAffiche(S.D.asso) + " · Coffre"; menu(); toast("Enregistré"); aller("reglages");
    };
    $$("[data-lier]", m).forEach((b) => (b.onclick = () => lier(b.dataset.lier)));
    $$("[data-suppr]", m).forEach((b) => (b.onclick = () => supprimerOutil(S.OUTILS.find((o) => o.id === b.dataset.suppr))));
    $$("[data-go]", m).forEach((b) => (b.onclick = () => aller(b.dataset.go)));
    $("#mj-auto").onchange = async (e) => { try { const v = await K.majAuto(e.target.checked); S.ETAT.maj = { ...(S.ETAT.maj || {}), auto: v }; toast(v ? "Recherche automatique activée" : "Recherche automatique désactivée"); } catch (x) { erreur(x); } };
    $("#mj-v").onclick = async () => { $("#mj-v").disabled = true; try { S.ETAT.maj = await K.majVerifier(); } catch (e) { erreur(e); } aller("reglages"); };
    const mi = $("#mj-i"); if (mi) mi.onclick = () => K.majInstaller();
    $("#r-ok").onclick = async () => {
      if ($("#r-n1").value !== $("#r-n2").value) return msg($("#r-msg"), "Les deux nouveaux mots de passe sont différents.");
      $("#r-ok").disabled = true; msg($("#r-msg"), "Rechiffrement…", "info");
      try { await K.changerMdp($("#r-a").value, $("#r-n1").value); msg($("#r-msg"), "Mot de passe maître changé. Notez-le sur papier.", true); $$("#r-a, #r-n1, #r-n2").forEach((e) => (e.value = "")); }
      catch (e) { msg($("#r-msg"), e.message); } finally { $("#r-ok").disabled = false; }
    };
  };
  function reduire(f) { // logo en PNG (data:), 1024 px pour rester net à l'impression (moins si l'image est très lourde)
    return new Promise((ok, ko) => { const img = new Image(), url = URL.createObjectURL(f);
      img.onload = () => { let cote = 1024, sortie;
        do { const k = Math.min(1, cote / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); sortie = c.toDataURL("image/png"); cote = Math.round(cote * 0.75); } while (sortie.length > 600000 && cote > 200);
        URL.revokeObjectURL(url); ok(sortie); };
      img.onerror = () => ko(new Error("Image illisible.")); img.src = url; });
  }
  function lier(type) {
    const nom = APPS.find((x) => x[0] === type)[1];
    const f = feuille(`<h2>Lier ${esc(nom)}</h2>
      <label class="f">Nom dans le logiciel</label><input type="text" id="l-nom" maxlength="60" value="${esc(S.OUTILS.some((o) => o.type === type) ? "" : nom)}" placeholder="ex. ${esc(nom)}">
      <label class="f">Adresse du site de l'outil</label><input type="text" id="l-site" placeholder="ex. https://${type}-mastructure.pages.dev">
      <details style="margin-top:10px"><summary class="small">Adresse non reconnue ? Indiquer le projet Supabase</summary>
        <label class="f">Adresse du projet</label><input type="text" id="l-url" placeholder="https://xxxx.supabase.co">
        <label class="f">Clé publiable</label><input type="text" id="l-cle" placeholder="sb_publishable_…"></details>
      <div id="l-m"></div><div class="pied"><button class="btn" data-fermer>Annuler</button><span class="grow"></span><button class="btn p" id="l-ok">Continuer</button></div>`);
    $("#l-ok", f.corps).onclick = async () => {
      $("#l-ok").disabled = true; msg($("#l-m"), "Recherche du projet…", "info");
      try { const o = await K.ajouterOutil({ type, nom: $("#l-nom").value || nom, site: $("#l-site").value, url: $("#l-url").value, cle: $("#l-cle").value });
        f.fermer(); S.OUTILS = await K.outils(); connecter(S.OUTILS.find((x) => x.id === o.id)); } catch (e) { $("#l-ok").disabled = false; msg($("#l-m"), e.message); }
    };
  }

  window.addEventListener("DOMContentLoaded", () => demarrer().catch((e) => { document.body.innerHTML = `<div class="msg err">${esc(e.message)}</div>`; }));
})();
