// Interface du Coffre (aucun accès direct aux fichiers ni au réseau : tout passe par window.coffre).
(async function () {
  "use strict";
  const K = window.coffre;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const main = $("#main");
  const quand = (iso) => (iso ? new Date(iso).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" }) : "jamais");
  const dateFichier = (f) => { const m = f.match(/^(\d{4})-(\d\d)-(\d\d)_(\d\d)h(\d\d)/); return m ? `${m[3]}/${m[2]}/${m[1]} à ${m[4]}h${m[5]}` : f; };
  const taille = (o) => (o > 1e6 ? (o / 1e6).toFixed(1) + " Mo" : Math.max(1, Math.round(o / 1e3)) + " ko");
  let ETAT = null, TAB = "tableau", OUTILS = [], SEL = { outil: null, fichier: null, choix: null, table: null }, DONNEES = null;

  function msg(el, t, ok) { if (!el) return; el.innerHTML = t ? `<div class="msg ${ok ? "ok" : "err"}">${esc(t)}</div>` : ""; }
  function feuille(html) {
    const fond = $("#sheet"), corps = $("#sheet-body"); corps.innerHTML = html; fond.hidden = false;
    const fermer = () => { fond.hidden = true; corps.innerHTML = ""; };
    $$("[data-fermer]", corps).forEach((b) => (b.onclick = fermer));
    return { corps, fermer };
  }
  const demander = (q, bouton) => new Promise((ok) => {
    const f = feuille(`<h2 style="font-size:18px">Confirmer</h2><p>${esc(q)}</p><div class="toolbar"><button class="btn" data-fermer>Retour</button><span class="grow"></span><button class="btn danger" id="dm-ok">${esc(bouton)}</button></div>`);
    $("#dm-ok", f.corps).onclick = () => { f.fermer(); ok(true); }; $$("[data-fermer]", f.corps).forEach((b) => b.addEventListener("click", () => ok(false)));
  });

  K.surProgression((p) => { const e = $("#prog"); e.hidden = !p; if (p) e.textContent = `Sauvegarde… ${p.i}/${p.n} (${p.table})`; });
  K.surMaj(async () => { if (ETAT && ETAT.ouvert) { OUTILS = await K.outils(); if (TAB === "outils") rOutils(); } });

  // ---------------------------------------------------------------- Verrou
  async function demarrer() {
    ETAT = await K.etat();
    const ouvert = ETAT.ouvert;
    $("#tabs").hidden = !ouvert; $("#verrouiller").hidden = !ouvert;
    if (!ouvert) return ETAT.existe ? ecranDeverrouiller() : ecranCreer();
    OUTILS = await K.outils();
    afficher(OUTILS.length ? TAB : "outils");
  }
  function ecranCreer() {
    main.innerHTML = `<div class="card verrou"><h2 style="font-size:20px">Créer votre Coffre</h2>
      <p>Le Coffre garde sur <b>cet ordinateur</b> une copie <b>chiffrée</b> des données de vos outils (Madrassa, Ramadhan, Réservations, Aïd),
      rangée par outil, et en affiche les tableaux de bord <b>même sans Internet</b>.</p>
      <label class="f">Emplacement</label><div class="toolbar"><code class="grow small" id="v-racine">${esc(ETAT.racine)}</code><button class="btn sm" id="v-choisir">Changer</button></div>
      <label class="f">Mot de passe maître (10 caractères minimum)</label><input type="password" id="v-m1" class="gros" autocomplete="new-password">
      <label class="f">Retapez-le</label><input type="password" id="v-m2" class="gros" autocomplete="new-password">
      <div class="alerte-mdp"><b>Notez ce mot de passe sur papier</b> et rangez-le en lieu sûr (coffre de l'association). Sans lui, les sauvegardes sont <b>illisibles</b> :
      personne, pas même les auteurs du logiciel, ne peut les ouvrir.</div>
      <label class="check"><input type="checkbox" id="v-note"> J'ai noté le mot de passe maître.</label>
      <div id="v-msg"></div><button class="btn primary" style="width:100%;margin-top:12px" id="v-ok">Créer le Coffre</button></div>`;
    $("#v-choisir").onclick = async () => { try { $("#v-racine").textContent = await K.choisirRacine(); ETAT = await K.etat(); if (ETAT.existe) demarrer(); } catch (e) { msg($("#v-msg"), e.message); } };
    $("#v-ok").onclick = async () => {
      const a = $("#v-m1").value, b = $("#v-m2").value;
      if (a !== b) return msg($("#v-msg"), "Les deux mots de passe sont différents.");
      if (!$("#v-note").checked) return msg($("#v-msg"), "Cochez « J'ai noté le mot de passe maître ».");
      try { $("#v-ok").disabled = true; await K.creer(a); demarrer(); } catch (e) { $("#v-ok").disabled = false; msg($("#v-msg"), e.message); }
    };
  }
  function ecranDeverrouiller() {
    main.innerHTML = `<form class="card verrou" id="v-form"><h2 style="font-size:20px">🔒 Coffre verrouillé</h2>
      <p class="muted small">${esc(ETAT.racine)}</p>
      <label class="f">Mot de passe maître</label><input type="password" id="v-m" class="gros" autocomplete="current-password" autofocus>
      <div id="v-msg"></div><button class="btn primary" style="width:100%;margin-top:12px" id="v-ok">Déverrouiller</button>
      <p class="small muted" style="margin-top:10px">Autre Coffre ? <a href="#" id="v-autre">Choisir un autre dossier</a></p></form>`;
    $("#v-form").onsubmit = async (e) => { e.preventDefault(); $("#v-ok").disabled = true; msg($("#v-msg"), "Ouverture…", true);
      try { await K.deverrouiller($("#v-m").value); demarrer(); } catch (x) { $("#v-ok").disabled = false; msg($("#v-msg"), x.message); } };
    $("#v-autre").onclick = async (e) => { e.preventDefault(); try { await K.choisirRacine(); demarrer(); } catch (x) { msg($("#v-msg"), x.message); } };
  }
  $("#verrouiller").onclick = async () => { await K.verrouiller(); DONNEES = null; SEL = { outil: null, fichier: null, choix: null, table: null }; demarrer(); };

  // ---------------------------------------------------------------- Onglets
  $$("#tabs button").forEach((b) => (b.onclick = () => afficher(b.dataset.tab)));
  function afficher(t) {
    TAB = t; $$("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
    ({ tableau: rTableau, outils: rOutils, reglages: rReglages })[t]();
  }

  // ---------------------------------------------------------------- Outils et sauvegardes
  function etatOutil(o) {
    const d = o.derniere;
    if (!o.connecte) return '<span class="etat-att">Non connecté</span>';
    if (d && d.ok === false) return `<span class="etat-ko">Dernière sauvegarde échouée (${quand(d.echec_le)}) : ${esc(d.erreur)}</span>`;
    if (!d) return '<span class="etat-att">Aucune sauvegarde</span>';
    const jours = Math.floor((Date.now() - new Date(d.le)) / 864e5);
    return `<span class="${jours > 2 ? "etat-att" : "etat-ok"}">Sauvegardé le ${quand(d.le)}</span> <span class="muted small">· ${d.lignes.toLocaleString("fr-FR")} ligne(s), ${d.tables} table(s)${d.notes ? ` · ${d.notes} table(s) non lue(s)` : ""}</span>`;
  }
  async function rOutils() {
    OUTILS = await K.outils();
    main.innerHTML = `<div class="toolbar"><div class="grow"><h2 style="font-size:18px">Vos outils</h2><p class="muted small">Une sauvegarde automatique par jour et par outil quand le Coffre est ouvert ; les 30 dernières sont gardées.</p></div>
      <button class="btn primary" id="o-ajout">＋ Ajouter un outil</button></div>
      ${OUTILS.map((o) => `<div class="card outil"><div><h3>${esc(o.nom)} <span class="badge b-gris">${esc(o.type_nom)}</span></h3>
          <div class="small muted">${esc(o.site || o.url)}</div><div style="margin-top:6px">${etatOutil(o)}</div></div>
        <div class="act"><button class="btn sm primary" data-sauver="${o.id}" ${o.connecte ? "" : "disabled"}>Sauvegarder maintenant</button>
          <button class="btn sm" data-connecter="${o.id}">${o.connecte ? "Reconnecter" : "Se connecter"}</button>
          <button class="btn sm" data-liste="${o.id}">Sauvegardes</button><button class="btn sm" data-renommer="${o.id}">Renommer</button><button class="btn sm danger" data-retirer="${o.id}">Retirer</button></div>
        <div id="m-${o.id}" style="grid-column:1/-1"></div></div>`).join("") || '<div class="card empty"><p>Aucun outil pour l\'instant. Ajoutez le premier : il faut l\'adresse de son site et le compte de l\'administrateur.</p></div>'}`;
    $("#o-ajout").onclick = ajouterOutil;
    $$("[data-sauver]").forEach((b) => (b.onclick = async () => { const z = $("#m-" + b.dataset.sauver); b.disabled = true; msg(z, "Sauvegarde en cours…", true);
      try { const d = await K.sauvegarder(b.dataset.sauver); await rOutils(); msg($("#m-" + b.dataset.sauver), `Sauvegarde faite : ${d.lignes.toLocaleString("fr-FR")} ligne(s).`, true); } catch (e) { await rOutils(); msg($("#m-" + b.dataset.sauver), e.message); } }));
    $$("[data-connecter]").forEach((b) => (b.onclick = () => connecter(OUTILS.find((o) => o.id === b.dataset.connecter))));
    $$("[data-liste]").forEach((b) => (b.onclick = () => listeSauvegardes(OUTILS.find((o) => o.id === b.dataset.liste))));
    $$("[data-renommer]").forEach((b) => (b.onclick = () => {
      const o = OUTILS.find((x) => x.id === b.dataset.renommer);
      const f = feuille(`<h2 style="font-size:18px">Renommer</h2><input type="text" id="rn" value="${esc(o.nom)}" maxlength="60"><div id="rn-msg"></div><div class="toolbar" style="margin-top:12px"><button class="btn" data-fermer>Annuler</button><span class="grow"></span><button class="btn primary" id="rn-ok">Enregistrer</button></div>`);
      $("#rn-ok", f.corps).onclick = async () => { try { await K.modifierOutil(o.id, { nom: $("#rn").value }); f.fermer(); rOutils(); } catch (e) { msg($("#rn-msg"), e.message); } };
    }));
    $$("[data-retirer]").forEach((b) => (b.onclick = async () => { const o = OUTILS.find((x) => x.id === b.dataset.retirer);
      if (await demander(`Retirer « ${o.nom} » du Coffre ? Ses sauvegardes déjà faites restent dans le dossier (vous pourrez les supprimer à la main).`, "Retirer")) { await K.retirerOutil(o.id); rOutils(); } }));
  }
  function ajouterOutil() {
    const types = Object.entries(ETAT.types).map(([k, v]) => `<option value="${k}">${esc(v.nom)}</option>`).join("");
    const f = feuille(`<h2 style="font-size:18px">Ajouter un outil</h2>
      <label class="f">Outil</label><select id="a-type">${types}</select>
      <label class="f">Nom dans le Coffre</label><input type="text" id="a-nom" maxlength="60" placeholder="ex. Madrassa, Aïd 2027…">
      <label class="f">Adresse du site de l'outil</label><input type="text" id="a-site" placeholder="ex. https://aid-mastructure.pages.dev">
      <details style="margin-top:10px"><summary class="small">Adresse non reconnue ? Indiquer le projet Supabase</summary>
        <label class="f">Adresse du projet</label><input type="text" id="a-url" placeholder="https://xxxx.supabase.co">
        <label class="f">Clé publiable</label><input type="text" id="a-cle" placeholder="sb_publishable_…"></details>
      <div id="a-msg"></div><div class="toolbar" style="margin-top:12px"><button class="btn" data-fermer>Annuler</button><span class="grow"></span><button class="btn primary" id="a-ok">Continuer</button></div>`);
    $("#a-type", f.corps).onchange = (e) => { if (!$("#a-nom").value) $("#a-nom").placeholder = ETAT.types[e.target.value].nom; };
    $("#a-ok", f.corps).onclick = async () => {
      $("#a-ok").disabled = true; msg($("#a-msg"), "Recherche du projet…", true);
      try { const o = await K.ajouterOutil({ type: $("#a-type").value, nom: $("#a-nom").value || ETAT.types[$("#a-type").value].nom, site: $("#a-site").value, url: $("#a-url").value, cle: $("#a-cle").value });
        f.fermer(); OUTILS = await K.outils(); connecter(OUTILS.find((x) => x.id === o.id)); } catch (e) { $("#a-ok").disabled = false; msg($("#a-msg"), e.message); }
    };
  }
  function connecter(o) {
    const f = feuille(`<h2 style="font-size:18px">Connexion à « ${esc(o.nom)} »</h2>
      <p class="small muted">${esc(ETAT.types[o.type].aide)} Le mot de passe n'est <b>pas</b> gardé : le Coffre garde seulement une autorisation de lecture, chiffrée.</p>
      <form id="c-form"><label class="f">Identifiant</label><input type="text" id="c-id" autocomplete="off">
      <label class="f">Mot de passe</label><input type="password" id="c-mdp" autocomplete="off">
      <div id="c-code-z" hidden><label class="f">Code de l'application d'authentification (6 chiffres)</label><input type="text" id="c-code" inputmode="numeric" maxlength="7" autocomplete="one-time-code"></div>
      <div id="c-msg"></div><div class="toolbar" style="margin-top:12px"><button class="btn" type="button" data-fermer>Annuler</button><span class="grow"></span><button class="btn primary" id="c-ok">Se connecter</button></div></form>`);
    let attenteCode = false;
    $("#c-form", f.corps).onsubmit = async (e) => {
      e.preventDefault(); const b = $("#c-ok"); b.disabled = true; msg($("#c-msg"), "Connexion…", true);
      try {
        if (attenteCode) { await K.validerCode(o.id, $("#c-code").value); }
        else { const r = await K.connecter(o.id, $("#c-id").value, $("#c-mdp").value); $("#c-mdp").value = "";
          if (r.code) { attenteCode = true; $("#c-code-z").hidden = false; $("#c-code").focus(); b.disabled = false; b.textContent = "Valider le code"; msg($("#c-msg"), "Saisissez le code affiché par l'application d'authentification.", true); return; } }
        msg($("#c-msg"), "Connecté. Première sauvegarde…", true);
        try { await K.sauvegarder(o.id); } catch (x) { /* affichée dans la liste */ }
        f.fermer(); afficher("outils");
      } catch (x) { b.disabled = false; msg($("#c-msg"), x.message); }
    };
  }
  async function listeSauvegardes(o) {
    const l = await K.sauvegardes(o.id);
    const f = feuille(`<h2 style="font-size:18px">Sauvegardes de « ${esc(o.nom)} »</h2>
      <p class="small muted">Exporter crée des fichiers <b>en clair</b> (Excel, JSON, et le fichier de restauration pour une nouvelle installation) dans le dossier de votre choix.</p>
      ${l.length ? `<table class="t"><tbody>${l.map((x) => `<tr><td>${dateFichier(x.fichier)}</td><td class="small muted">${taille(x.taille)}</td>
        <td style="text-align:right"><button class="btn sm" data-voir="${esc(x.fichier)}">Tableau de bord</button> <button class="btn sm" data-exp="${esc(x.fichier)}">Exporter</button></td></tr>`).join("")}</tbody></table>` : '<p class="muted">Aucune sauvegarde.</p>'}
      <div id="l-msg"></div><div class="toolbar" style="margin-top:12px"><span class="grow"></span><button class="btn" data-fermer>Fermer</button></div>`);
    $$("[data-voir]", f.corps).forEach((b) => (b.onclick = () => { f.fermer(); SEL = { outil: o.id, fichier: b.dataset.voir, choix: null, table: null }; DONNEES = null; afficher("tableau"); }));
    $$("[data-exp]", f.corps).forEach((b) => (b.onclick = async () => { try { const r = await K.exporter(o.id, b.dataset.exp, ["xlsx", "json", "sql"]); if (r) msg($("#l-msg"), "Export enregistré : " + r.dossier, true); } catch (e) { msg($("#l-msg"), e.message); } }));
  }

  // ---------------------------------------------------------------- Tableau de bord
  async function rTableau() {
    OUTILS = await K.outils();
    const avec = OUTILS.filter((o) => o.derniere && o.derniere.fichier);
    if (!avec.length) { main.innerHTML = `<div class="card empty"><p>Aucune sauvegarde pour l'instant.</p><button class="btn primary" id="t-go">Ajouter un outil</button></div>`; $("#t-go").onclick = () => afficher("outils"); return; }
    if (!SEL.outil || !OUTILS.some((o) => o.id === SEL.outil)) SEL = { outil: avec[0].id, fichier: null, choix: null, table: null };
    const o = OUTILS.find((x) => x.id === SEL.outil);
    const fichiers = await K.sauvegardes(o.id);
    if (!SEL.fichier || !fichiers.some((x) => x.fichier === SEL.fichier)) { SEL.fichier = fichiers[0]?.fichier || null; DONNEES = null; }
    main.innerHTML = `<div class="card choix-tb"><div><label class="f">Outil</label><select id="t-outil">${OUTILS.map((x) => `<option value="${x.id}" ${x.id === o.id ? "selected" : ""}>${esc(x.nom)} (${esc(x.type_nom)})</option>`).join("")}</select></div>
      <div><label class="f">Sauvegarde</label><select id="t-fichier">${fichiers.map((x, i) => `<option value="${esc(x.fichier)}" ${x.fichier === SEL.fichier ? "selected" : ""}>${dateFichier(x.fichier)}${i === 0 ? " (la plus récente)" : ""}</option>`).join("") || "<option>aucune</option>"}</select></div>
      <div id="t-choix-z"></div></div><div id="t-corps"><p class="muted" style="margin-top:12px">Déchiffrement…</p></div>`;
    $("#t-outil").onchange = (e) => { SEL = { outil: e.target.value, fichier: null, choix: null, table: null }; DONNEES = null; rTableau(); };
    $("#t-fichier").onchange = (e) => { SEL.fichier = e.target.value; DONNEES = null; rTableau(); };
    if (!SEL.fichier) { $("#t-corps").innerHTML = '<p class="muted">Aucune sauvegarde.</p>'; return; }
    try { if (!DONNEES || DONNEES._cle !== o.id + SEL.fichier) { DONNEES = await K.lire(o.id, SEL.fichier); DONNEES._cle = o.id + SEL.fichier; } }
    catch (e) { $("#t-corps").innerHTML = `<div class="msg err">${esc(e.message)}</div>`; return; }
    const def = window.TABLEAUX[DONNEES.type];
    const choix = def ? def.choix(DONNEES) : [];
    if (choix.length && !choix.some((x) => x.id === SEL.choix)) SEL.choix = choix[0].id;
    if (choix.length) {
      $("#t-choix-z").innerHTML = `<label class="f">${{ aid: "Campagne", reservations: "Événement", ramadhan: "Saison", madrassa: "Année scolaire" }[DONNEES.type] || "Choix"}</label><select id="t-choix">${choix.map((x) => `<option value="${esc(x.id)}" ${x.id === SEL.choix ? "selected" : ""}>${esc(x.l)}</option>`).join("")}</select>`;
      $("#t-choix").onchange = (e) => { SEL.choix = e.target.value; dessiner(); };
    }
    dessiner();
    function dessiner() {
      const r = def && SEL.choix != null ? def.calcul(DONNEES, SEL.choix) : { tuiles: [], tableaux: [] };
      const notes = Object.entries(DONNEES.notes || {});
      const tables = Object.keys(DONNEES.tables).filter((t) => DONNEES.tables[t].length);
      if (!SEL.table || !tables.includes(SEL.table)) SEL.table = tables[0];
      $("#t-corps").innerHTML = `<p class="small muted" style="margin:10px 0">Sauvegarde du ${quand(DONNEES.le)} — données figées à ce moment, consultables sans Internet.</p>
        ${r.tuiles.length ? `<div class="tuiles">${r.tuiles.map(([l, v, hh, cls]) => `<div class="tuile ${cls || ""}"><div class="tu-l">${esc(l)}</div><div class="tu-v">${esc(v)}</div>${hh ? `<div class="tu-h">${esc(hh)}</div>` : ""}</div>`).join("")}</div>` : '<p class="muted">Rien à afficher pour ce choix.</p>'}
        ${r.tableaux.filter((t) => t.lignes.length).map((t) => `<div class="card" style="margin-top:12px"><h3 style="font-size:16px;margin-bottom:8px">${esc(t.titre)} <span class="muted small">(${t.lignes.length})</span></h3>
          <div class="tbl-wrap" style="max-height:420px;overflow:auto"><table class="t"><thead><tr>${t.colonnes.map((c, i) => `<th class="${t.num.includes(i) ? "num" : ""}">${esc(c)}</th>`).join("")}</tr></thead>
          <tbody>${t.lignes.slice(0, 500).map((l) => `<tr>${l.map((v, i) => `<td class="${t.num.includes(i) ? "num" : ""}">${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div>`).join("")}
        <details class="card" style="margin-top:12px"><summary><b>Toutes les données</b> <span class="muted small">(${tables.length} table(s)${notes.length ? `, ${notes.length} non lue(s)` : ""})</span></summary>
          <div class="toolbar" style="margin-top:8px"><select id="d-table">${tables.map((t) => `<option ${t === SEL.table ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>
          <input type="search" id="d-rech" placeholder="Rechercher…" style="max-width:260px"><span id="d-info" class="small muted"></span></div>
          <div class="tbl-wrap" style="max-height:480px;overflow:auto"><table class="t donnees" id="d-tab"></table></div>
          ${notes.length ? `<p class="small muted">Non lues : ${notes.map(([t, n]) => esc(t) + " (" + esc(n) + ")").join(", ")}.</p>` : ""}</details>`;
      const grille = () => {
        const l = DONNEES.tables[SEL.table] || [], q = $("#d-rech").value.trim().toLowerCase();
        const f = q ? l.filter((x) => JSON.stringify(x).toLowerCase().includes(q)) : l;
        const cols = [...new Set(f.slice(0, 200).flatMap((x) => Object.keys(x)))];
        const aff = (v) => (v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
        $("#d-info").textContent = `${f.length} ligne(s)${f.length > 300 ? ", 300 affichées" : ""}`;
        $("#d-tab").innerHTML = `<thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${f.slice(0, 300).map((x) => `<tr>${cols.map((c) => `<td title="${esc(aff(x[c]))}">${esc(aff(x[c]))}</td>`).join("")}</tr>`).join("")}</tbody>`;
      };
      if (tables.length) { $("#d-table").onchange = (e) => { SEL.table = e.target.value; grille(); }; $("#d-rech").oninput = grille; grille(); }
    }
  }

  // ---------------------------------------------------------------- Réglages
  function rReglages() {
    main.innerHTML = `<div class="card"><h2 style="font-size:18px">Emplacement du Coffre</h2><p><code>${esc(ETAT.racine)}</code></p>
      <p class="small muted">Un dossier par outil, une sauvegarde par fichier <code>.coffre</code> (chiffrée). Pour une copie de secours, copiez ce dossier entier
      sur une clé USB ou un disque externe : il reste illisible sans le mot de passe maître.</p><button class="btn" id="r-dossier">Ouvrir le dossier</button></div>
      <div class="card" style="margin-top:12px"><h2 style="font-size:18px">Changer le mot de passe maître</h2>
      <label class="f">Mot de passe actuel</label><input type="password" id="r-a" autocomplete="off">
      <label class="f">Nouveau (10 caractères minimum)</label><input type="password" id="r-n1" autocomplete="off"><label class="f">Retapez-le</label><input type="password" id="r-n2" autocomplete="off">
      <p class="small muted">Toutes les sauvegardes sont rechiffrées : cela peut prendre une minute. Les copies faites avant (clé USB) gardent l'ancien mot de passe.</p>
      <div id="r-msg"></div><button class="btn primary" id="r-ok">Changer</button></div>
      <p class="small muted" style="margin-top:12px">Coffre ${esc(ETAT.version)} · logiciel libre (AGPL v3) · aucune donnée n'est envoyée ailleurs que vers les sites de vos outils.</p>`;
    $("#r-dossier").onclick = () => K.ouvrirDossier();
    $("#r-ok").onclick = async () => {
      if ($("#r-n1").value !== $("#r-n2").value) return msg($("#r-msg"), "Les deux nouveaux mots de passe sont différents.");
      $("#r-ok").disabled = true; msg($("#r-msg"), "Rechiffrement…", true);
      try { await K.changerMdp($("#r-a").value, $("#r-n1").value); msg($("#r-msg"), "Mot de passe maître changé. Notez-le sur papier.", true); $$("#r-a, #r-n1, #r-n2").forEach((e) => (e.value = "")); }
      catch (e) { msg($("#r-msg"), e.message); } finally { $("#r-ok").disabled = false; }
    };
  }

  try { await demarrer(); } catch (e) { main.innerHTML = `<div class="msg err">${esc(e.message)}</div>`; }
})();
