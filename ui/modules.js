// Modules de gestion : documents, conformité, sécurité ERP, actes et reçus, affichage.
(function () {
  "use strict";
  const U = window.U, RG = window.REGLES, K = U.K, { $, $$, esc, eur, msg, feuille, demander, toast, erreur, pdf, S, PAGES } = U;
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
  const champ = ([k, l, type, def], v) => {
    const val = v[k] ?? (Array.isArray(def) ? def[0] : def ?? "");
    if (type === "textarea") return `<label class="f">${esc(l)}</label><textarea data-k="${k}" rows="4">${esc(val)}</textarea>`;
    if (type === "select") return `<label class="f">${esc(l)}</label><select data-k="${k}">${def.map((o) => `<option ${o === val ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
    return `<label class="f">${esc(l)}</label><input type="${type}" data-k="${k}" value="${esc(val)}">`;
  };
  const lireChamps = (r) => Object.fromEntries($$("[data-k]", r).map((e) => [e.dataset.k, e.value.trim()]));

  // ================================================================ Documents
  const FD = { cat: "", q: "" };
  PAGES.documents = async (m) => {
    const D = await U.rechargerDonnees(), CATS = S.ETAT.categories, docs = D.documents;
    const nb = (c) => docs.filter((d) => d.categorie === c).length;
    const q = FD.q.toLowerCase();
    const liste = docs.filter((d) => (!FD.cat || d.categorie === FD.cat) && (!q || [d.titre, d.nom, d.sous, d.note].join(" ").toLowerCase().includes(q)))
      .sort((a, b) => (b.date || b.ajoute_le).localeCompare(a.date || a.ajoute_le));
    const ech = (D.echeances || []).slice().sort((a, b) => a.date.localeCompare(b.date));
    m.innerHTML = `<div class="entete"><div><h2>Documents</h2><p class="sub" style="margin:0">Chaque fichier est chiffré dans le Coffre ; l'original sur votre disque n'est pas modifié</p></div>
      <div class="row"><button class="btn p" id="dc-aj">Ajouter des documents</button><button class="btn" id="dc-ech">Ajouter une échéance</button></div></div>
      <div class="depot" id="dc-depot">Glissez ici des fichiers (PDF, Word, Excel, photos…) pour les ranger${FD.cat ? " dans « " + esc(CATS.find((c) => c[0] === FD.cat)[1]) + " »" : ""}</div>
      <div class="grid2" style="margin-top:14px;grid-template-columns:260px minmax(0,1fr)"><div class="card" style="padding:10px"><div class="lignes">
        <div class="cat"><a href="#" data-cat="">Tous</a><span class="pill neu">${docs.length}</span></div>
        ${CATS.map(([c, n]) => `<div class="cat"><a href="#" data-cat="${c}" style="${FD.cat === c ? "font-weight:800" : ""}">${c} ${esc(n)}</a><span class="pill neu">${nb(c)}</span></div>`).join("")}</div></div>
      <div><div class="row"><input type="search" id="dc-q" placeholder="Rechercher un document…" value="${esc(FD.q)}"></div>
        <div class="tbl" style="margin-top:10px"><table class="t"><thead><tr><th>Titre</th><th>Classement</th><th>Date</th><th>Échéance</th><th></th></tr></thead><tbody>
        ${liste.map((d) => { const j = d.echeance ? RG.joursAvant(d.echeance) : null;
          return `<tr><td><b>${esc(d.titre)}</b>${d.restreint ? ' <span class="pill bad">restreint</span>' : ""}<br><span class="small muted">${esc(d.nom)} · ${U.taille(d.taille)}</span></td><td class="small">${esc(d.categorie)} ${esc(d.sous)}</td>
          <td class="small">${d.date ? RG.dateFr(d.date) : ""}</td><td>${d.echeance ? `<span class="pill ${j < 0 ? "bad" : j <= 30 ? "warn" : "neu"}">${RG.dateFr(d.echeance)}</span>` : ""}</td>
          <td class="num"><button class="btn sm" data-ouv="${d.id}">Ouvrir</button> <button class="btn sm" data-mod="${d.id}">Modifier</button></td></tr>`; }).join("") || '<tr><td colspan="5" class="muted">Aucun document ici.</td></tr>'}</tbody></table></div>
        <div class="card" style="margin-top:14px"><h3>Échéances à suivre</h3><div class="lignes">${ech.map((e) => `<div><span>${e.faite ? "<s>" : ""}${esc(e.titre)}${e.faite ? "</s>" : ""}</span><span class="row"><span class="pill ${e.faite ? "ok" : RG.joursAvant(e.date) < 0 ? "bad" : RG.joursAvant(e.date) <= 30 ? "warn" : "neu"}">${RG.dateFr(e.date)}</span>
          <button class="btn sm" data-fait="${e.id}">${e.faite ? "Rouvrir" : "Fait"}</button><button class="btn sm d" data-supe="${e.id}">×</button></span></div>`).join("") || '<p class="muted small">Ex. renouvellement de la qualité cultuelle, AG, déclaration des reçus, fin de bail.</p>'}</div></div></div></div>`;
    $$("[data-cat]", m).forEach((a) => (a.onclick = (e) => { e.preventDefault(); FD.cat = a.dataset.cat; U.aller("documents"); }));
    const qi = $("#dc-q"); qi.oninput = () => { clearTimeout(qi._t); qi._t = setTimeout(() => { FD.q = qi.value; U.aller("documents").then(() => { const n = $("#dc-q"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 300); };
    $("#dc-aj").onclick = () => fiche(null, async (meta) => K.ajouterDocuments(meta));
    $("#dc-ech").onclick = () => echeance();
    const dp = $("#dc-depot");
    dp.ondragover = (e) => { e.preventDefault(); dp.classList.add("sur"); }; dp.ondragleave = () => dp.classList.remove("sur");
    dp.ondrop = (e) => { e.preventDefault(); dp.classList.remove("sur"); const ch = [...e.dataTransfer.files].map((f) => K.cheminDe(f)).filter(Boolean); if (ch.length) fiche(null, (meta) => K.ajouterFichiers(ch, meta), ch.length); };
    $$("[data-ouv]", m).forEach((b) => (b.onclick = () => K.ouvrirDocument(b.dataset.ouv).catch(erreur)));
    $$("[data-mod]", m).forEach((b) => (b.onclick = () => fiche(docs.find((d) => d.id === b.dataset.mod))));
    $$("[data-fait]", m).forEach((b) => (b.onclick = async () => { const l = D.echeances.map((e) => (e.id === b.dataset.fait ? { ...e, faite: !e.faite } : e)); await U.enregistrer("echeances", l, "Échéance mise à jour"); U.aller("documents"); }));
    $$("[data-supe]", m).forEach((b) => (b.onclick = async () => { await U.enregistrer("echeances", D.echeances.filter((e) => e.id !== b.dataset.supe), "Échéance supprimée"); U.aller("documents"); }));
  };
  function fiche(doc, ajouter, nbFichiers) {
    const CATS = S.ETAT.categories, d = doc || { categorie: FD.cat || "01", sous: "", titre: "", date: "", echeance: "", note: "", restreint: FD.cat === "10" };
    const f = feuille(`<h2>${doc ? "Modifier le document" : nbFichiers ? `Ranger ${nbFichiers} fichier(s)` : "Ajouter des documents"}</h2>
      <div class="f2"><div><label class="f">Catégorie</label><select id="df-cat">${CATS.map(([c, n]) => `<option value="${c}" ${c === d.categorie ? "selected" : ""}>${c} ${esc(n)}</option>`).join("")}</select></div>
      <div><label class="f">Sous-dossier</label><select id="df-sous"></select></div></div>
      ${doc || nbFichiers === 1 ? `<label class="f">Titre</label><input type="text" id="df-titre" value="${esc(d.titre)}" placeholder="${doc ? "" : "laisser vide : nom du fichier"}">` : '<p class="small muted">Le titre de chaque document sera le nom du fichier (modifiable ensuite).</p>'}
      <div class="f2"><div><label class="f">Date du document</label><input type="date" id="df-date" value="${esc(d.date)}"></div><div><label class="f">Échéance (fin de validité, renouvellement)</label><input type="date" id="df-ech" value="${esc(d.echeance)}"></div></div>
      <label class="f">Note</label><input type="text" id="df-note" value="${esc(d.note)}">
      <label class="check"><input type="checkbox" id="df-res" ${d.restreint ? "checked" : ""}> Accès restreint (exclu des archives sauf demande explicite)</label>
      <div id="df-m"></div><div class="pied">${doc ? '<button class="btn d" id="df-sup">Supprimer</button><button class="btn" id="df-sous-enr">Enregistrer une copie…</button>' : ""}<span class="grow"></span><button class="btn" data-fermer>Annuler</button><button class="btn p" id="df-ok">${doc ? "Enregistrer" : nbFichiers ? "Ranger" : "Choisir les fichiers…"}</button></div>`);
    const remplir = () => { const c = CATS.find((x) => x[0] === $("#df-cat").value); $("#df-sous").innerHTML = ['', ...c[2]].map((s) => `<option ${s === d.sous ? "selected" : ""}>${esc(s)}</option>`).join(""); };
    $("#df-cat").onchange = () => { remplir(); if ($("#df-cat").value === "10") $("#df-res").checked = true; }; remplir();
    const meta = () => ({ categorie: $("#df-cat").value, sous: $("#df-sous").value, titre: $("#df-titre") ? $("#df-titre").value.trim() : "", date: $("#df-date").value, echeance: $("#df-ech").value, note: $("#df-note").value.trim(), restreint: $("#df-res").checked });
    $("#df-ok").onclick = async () => {
      try {
        if (doc) { const mt = meta(); if (!mt.titre) mt.titre = doc.titre; await K.modifierDocument(doc.id, mt); }
        else { const mt = meta(); if (!mt.titre) delete mt.titre; const r = await ajouter(mt); if (!r || !r.length) return; toast(`${r.length} document(s) rangé(s), chiffré(s)`); }
        f.fermer(); await U.rechargerDonnees(); U.aller("documents");
      } catch (e) { msg($("#df-m"), e.message); }
    };
    if (doc) {
      $("#df-sup").onclick = async () => { f.fermer(); if (await demander(`Supprimer « ${doc.titre} » du Coffre ? La copie chiffrée est effacée (votre fichier d'origine, s'il existe encore, n'est pas touché).`, "Supprimer")) { await K.supprimerDocument(doc.id); await U.rechargerDonnees(); U.aller("documents"); } };
      $("#df-sous-enr").onclick = () => K.enregistrerDocumentSous(doc.id).then((p) => p && toast("Copie enregistrée")).catch(erreur);
    }
  }
  function echeance() {
    const f = feuille(`<h2>Nouvelle échéance</h2><label class="f">Quoi</label><input type="text" id="ec-t" placeholder="ex. Renouveler l'assurance">
      <label class="f">Date</label><input type="date" id="ec-d"><div id="ec-m"></div><div class="pied"><span class="grow"></span><button class="btn" data-fermer>Annuler</button><button class="btn p" id="ec-ok">Ajouter</button></div>`);
    $("#ec-ok").onclick = async () => { const t = $("#ec-t").value.trim(), d = $("#ec-d").value; if (!t || !d) return msg($("#ec-m"), "Indiquez quoi et quand.");
      await U.enregistrer("echeances", [...(S.D.echeances || []), { id: uid(), titre: t, date: d, faite: false }], "Échéance ajoutée : " + t); f.fermer(); U.aller("documents"); };
  }

  // ================================================================ Conformité
  PAGES.conformite = async (m) => {
    const D = S.D, rep = { ...(D.diagnostic.reponses || {}) };
    const dessiner = () => {
      const dg = RG.diagnostic(D.asso, rep, D.erp);
      m.innerHTML = `<div class="entete"><div><h2>Conformité</h2><p class="sub" style="margin:0">Diagnostic des obligations de l'association. Les réponses restent sur cet ordinateur.${D.diagnostic.le ? " Dernier enregistrement : " + new Date(D.diagnostic.le).toLocaleDateString("fr-FR") + "." : ""}</p></div>
        <button class="btn p" id="cf-ok">Enregistrer le diagnostic</button></div>
        ${!D.asso.regime ? '<div class="msg info">Indiquez d\'abord le régime de l\'association dans Réglages : les questions en dépendent.</div>' : ""}
        <div class="kpis">${dg.domaines.map((d) => `<a class="kpi ${d.etat === "bad" ? "rouge" : d.etat === "warn" ? "orange" : "vert"}" href="#d-${d.k}" style="text-decoration:none;color:inherit"><small>${esc(d.nom)}</small><b>${d.etat === "ok" ? "OK" : d.nbRouge ? d.nbRouge + " rouge(s)" : d.nbOrange + " à vérifier"}</b></a>`).join("")}</div>
        ${dg.domaines.map((d) => `<div class="card" id="d-${d.k}" style="margin-top:14px"><h3><span class="feu ${d.etat}"></span> ${esc(d.nom)}</h3>
          ${d.items.map(({ q, r, etat }) => `<div class="q"><div class="row"><span class="feu ${etat}"></span><b class="grow">${esc(q.t)}</b></div>
            ${q.aide ? `<div class="small muted" style="margin:4px 0 0 20px">${esc(q.aide)}</div>` : ""}
            <div style="margin-left:20px">${q.id.startsWith("_") ? `<button class="btn sm" data-go="securite" style="margin-top:6px">Ouvrir Sécurité ERP</button>`
              : q.type === "date" ? `<input type="date" data-q="${q.id}" value="${esc(r)}" style="max-width:200px;margin-top:6px">`
              : `<div class="chips">${[["oui", "Oui"], ["non", "Non"], ["nsp", "Je ne sais pas"], ...(q.na ? [["na", "Non concerné"]] : [])].map(([v, l]) => `<button class="chip ${r === v ? "on" : ""}" data-q="${q.id}" data-v="${v}">${l}</button>`).join("")}</div>`}
            ${etat !== "ok" && etat !== "neu" && q.action ? `<div class="small" style="margin-top:6px">→ ${esc(q.action)}</div>` : ""}</div></div>`).join("")}</div>`).join("")}
        <p class="small muted" style="margin-top:14px">Ce diagnostic aide à ne rien oublier ; il ne remplace pas l'avis d'un juriste. Seuils et délais selon les textes en vigueur fin 2026 (loi 1905, loi du 24 août 2021, CGI art. 222 bis, règlement de sécurité ERP).</p>`;
      $$("[data-v]", m).forEach((b) => (b.onclick = () => { rep[b.dataset.q] = b.dataset.v; const y = main().scrollTop; dessiner(); main().scrollTop = y; }));
      $$("input[data-q]", m).forEach((i) => (i.onchange = () => { rep[i.dataset.q] = i.value; const y = main().scrollTop; dessiner(); main().scrollTop = y; }));
      $$("[data-go]", m).forEach((b) => (b.onclick = () => U.aller(b.dataset.go)));
      $("#cf-ok").onclick = async () => { await U.enregistrer("diagnostic", { reponses: rep, le: new Date().toISOString() }, "Diagnostic de conformité enregistré"); toast("Diagnostic enregistré"); U.aller("conformite"); };
    };
    dessiner();
  };
  const main = () => document.getElementById("main");

  // ================================================================ Sécurité ERP
  PAGES.securite = async (m) => {
    const E = JSON.parse(JSON.stringify(S.D.erp || {}));
    E.niveaux = E.niveaux || []; E.rondes = E.rondes || [];
    if (!E.controles || !E.controles.length) E.controles = RG.CONTROLES.map((c) => ({ cle: c.cle, nom: c.nom, periodicite: c.periodicite, actif: !c.optionnel, dernier: "", prestataire: "", resultat: "", leve: false, observations: "" }));
    const sauver = async (action) => { await U.enregistrer("erp", E, action); };
    const c = RG.categorieERP(E.niveaux);
    m.innerHTML = `<div class="entete"><div><h2>Sécurité ERP</h2><p class="sub" style="margin:0">Effectif, catégorie, registre de sécurité et rondes (établissement de type V : lieu de culte)</p></div>
      <button class="btn p" id="se-pdf">Registre de sécurité (PDF)</button></div>
      <div class="kpis"><div class="kpi"><small>Effectif total</small><b>${c.total}</b><em>personnes</em></div><div class="kpi ${c.cat < 5 ? "orange" : ""}"><small>Catégorie</small><b>${c.niveaux.length ? c.cat + "e" : "—"}</b><em>${esc(c.raison)}</em></div>
        <div class="kpi"><small>Contrôles à jour</small><b>${E.controles.filter((x) => x.actif !== false && RG.etatControle(x).etat === "ok").length} / ${E.controles.filter((x) => x.actif !== false).length}</b></div>
        <div class="kpi"><small>Dernière ronde</small><b>${E.rondes[0] ? RG.dateFr(E.rondes[0].le) : "—"}</b></div></div>
      <div class="card"><h3>Calcul de l'effectif</h3><p class="small muted">Une ligne par salle ou niveau. Règle des lieux de culte : 1 personne par place assise, 1 par 0,50 m de banc, 2 par m² de surface réservée aux fidèles sans sièges (tapis).</p>
        <div class="tbl"><table class="t"><thead><tr><th>Salle / niveau</th><th>Position</th><th class="num">Places assises</th><th class="num">Bancs (m)</th><th class="num">Surface sans sièges (m²)</th><th class="num">Effectif</th><th></th></tr></thead><tbody>
        ${c.niveaux.map((n, i) => `<tr><td><input type="text" data-n="${i}" data-c="nom" value="${esc(n.nom)}"></td><td><select data-n="${i}" data-c="position">${[["rdc", "Rez-de-chaussée"], ["etage", "Étage"], ["sous-sol", "Sous-sol"]].map(([v, l]) => `<option value="${v}" ${n.position === v ? "selected" : ""}>${l}</option>`).join("")}</select></td>
          ${["places", "bancs", "surface"].map((k) => `<td><input type="number" min="0" step="any" data-n="${i}" data-c="${k}" value="${esc(n[k] || 0)}" style="max-width:110px"></td>`).join("")}<td class="num"><b>${n.effectif}</b></td><td><button class="btn sm d" data-supn="${i}">×</button></td></tr>`).join("")}</tbody></table></div>
        <div class="pied"><button class="btn" id="se-n">Ajouter une salle</button><span class="grow"></span><button class="btn p" id="se-nok">Enregistrer l'effectif</button></div></div>
      <div class="card" style="margin-top:14px"><h3>Vérifications périodiques</h3><div class="tbl"><table class="t"><thead><tr><th></th><th>Contrôle</th><th>Dernier</th><th>Tous les (mois)</th><th>Prochain</th><th>Prestataire</th><th>Résultat</th><th></th></tr></thead><tbody>
        ${E.controles.map((x, i) => { const e = RG.etatControle(x), def = RG.CONTROLES.find((d) => d.cle === x.cle);
          return `<tr style="${x.actif === false ? "opacity:.5" : ""}"><td><input type="checkbox" data-ca="${i}" ${x.actif !== false ? "checked" : ""} title="Concerné"></td><td><b>${esc(x.nom)}</b>${def ? `<br><span class="small muted">${esc(def.aide)}</span>` : ""}</td>
          <td><input type="date" data-x="${i}" data-c="dernier" value="${esc(x.dernier)}"></td><td><input type="number" min="1" data-x="${i}" data-c="periodicite" value="${esc(x.periodicite)}" style="max-width:80px"></td>
          <td>${x.actif !== false ? `<span class="pill ${e.etat}">${e.prochain ? RG.dateFr(e.prochain) : "—"}</span><br><span class="small muted">${esc(e.libelle)}</span>` : ""}</td>
          <td><input type="text" data-x="${i}" data-c="prestataire" value="${esc(x.prestataire)}"></td>
          <td><select data-x="${i}" data-c="resultat"><option value="">Conforme</option><option value="observations" ${x.resultat === "observations" ? "selected" : ""}>Observations</option></select>${x.resultat === "observations" ? `<label class="check small"><input type="checkbox" data-lv="${i}" ${x.leve ? "checked" : ""}> levées</label>` : ""}</td>
          <td><input type="text" data-x="${i}" data-c="observations" value="${esc(x.observations)}" placeholder="Observations"></td></tr>`; }).join("")}</tbody></table></div>
        <div class="pied"><span class="small muted">Rangez chaque rapport dans Documents → 05 Bâtiment et sécurité → Sécurité ERP.</span><span class="grow"></span><button class="btn p" id="se-cok">Enregistrer le registre</button></div></div>
      <div class="card" style="margin-top:14px"><div class="row"><h3 class="grow" style="margin:0">Rondes de sécurité</h3><button class="btn" id="se-r">Nouvelle ronde</button></div>
        <div class="tbl" style="margin-top:10px;max-height:300px"><table class="t"><thead><tr><th>Date</th><th>Par</th><th>Points vérifiés</th><th>Anomalies</th></tr></thead><tbody>
        ${E.rondes.map((r) => `<tr><td>${RG.dateFr(r.le)}</td><td>${esc(r.par)}</td><td>${esc(r.ok)}</td><td>${esc(r.anomalies)}</td></tr>`).join("") || '<tr><td colspan="4" class="muted">Aucune ronde. Une ronde rapide avant chaque grand rassemblement (Jumu\'a, fêtes) est une bonne habitude.</td></tr>'}</tbody></table></div></div>`;
    const lireNiveaux = () => $$("[data-n]", m).forEach((e) => { const n = E.niveaux[e.dataset.n]; n[e.dataset.c] = e.type === "number" ? Number(e.value) || 0 : e.value; });
    const lireCtl = () => { $$("[data-x]", m).forEach((e) => { const x = E.controles[e.dataset.x]; x[e.dataset.c] = e.dataset.c === "periodicite" ? Math.max(1, Number(e.value) || 12) : e.value; });
      $$("[data-ca]", m).forEach((e) => (E.controles[e.dataset.ca].actif = e.checked)); $$("[data-lv]", m).forEach((e) => (E.controles[e.dataset.lv].leve = e.checked)); };
    $("#se-n").onclick = () => { lireNiveaux(); E.niveaux.push({ nom: "Salle " + (E.niveaux.length + 1), position: "rdc", places: 0, bancs: 0, surface: 0 }); S.D.erp = E; PAGES.securite(m); };
    $$("[data-supn]", m).forEach((b) => (b.onclick = () => { lireNiveaux(); E.niveaux.splice(Number(b.dataset.supn), 1); S.D.erp = E; PAGES.securite(m); }));
    $("#se-nok").onclick = async () => { lireNiveaux(); lireCtl(); await sauver("Effectif de l'établissement modifié"); toast("Effectif enregistré"); U.aller("securite"); };
    $("#se-cok").onclick = async () => { lireNiveaux(); lireCtl(); await sauver("Registre de sécurité modifié"); toast("Registre enregistré"); U.aller("securite"); };
    $$("[data-ca], select[data-x]", m).forEach((e) => e.addEventListener("change", () => { lireNiveaux(); lireCtl(); S.D.erp = E; PAGES.securite(m); }));
    $("#se-pdf").onclick = () => { lireNiveaux(); lireCtl(); pdf(RG.registreHtml(S.D.asso, E), "Registre de sécurité " + RG.auj(), { ranger: { categorie: "05", sous: "Sécurité ERP", titre: "Registre de sécurité " + RG.auj(), date: RG.auj() } }); };
    $("#se-r").onclick = () => {
      const f = feuille(`<h2>Ronde de sécurité</h2><div class="f2"><div><label class="f">Date</label><input type="date" id="rd-d" value="${RG.auj()}"></div><div><label class="f">Par</label><input type="text" id="rd-p"></div></div>
        ${RG.RONDE.map((p, i) => `<label class="check"><input type="checkbox" data-rp="${i}" checked> ${esc(p)}</label>`).join("")}
        <label class="f">Anomalies constatées et suites</label><textarea id="rd-a" rows="3"></textarea><div id="rd-m"></div>
        <div class="pied"><span class="grow"></span><button class="btn" data-fermer>Annuler</button><button class="btn p" id="rd-ok">Enregistrer</button></div>`);
      $("#rd-ok").onclick = async () => {
        if (!$("#rd-p").value.trim()) return msg($("#rd-m"), "Indiquez qui a fait la ronde.");
        const ko = $$("[data-rp]", f.corps).filter((x) => !x.checked).map((x) => RG.RONDE[x.dataset.rp]);
        lireNiveaux(); lireCtl(); E.rondes.unshift({ le: $("#rd-d").value, par: $("#rd-p").value.trim(), ok: `${RG.RONDE.length - ko.length}/${RG.RONDE.length}`, anomalies: [ko.length ? "Non conforme : " + ko.join(", ") : "", $("#rd-a").value.trim()].filter(Boolean).join(". ") });
        await sauver("Ronde de sécurité"); f.fermer(); toast("Ronde enregistrée"); U.aller("securite");
      };
    };
  };

  // ================================================================ Actes et reçus
  PAGES.actes = async (m) => {
    const D = S.D, a = D.asso, recus = (D.recus.liste || []).slice().sort((x, y) => y.numero.localeCompare(x.numero));
    const annees = [...new Set(recus.map((r) => r.annee))].sort().reverse();
    m.innerHTML = `<h2>Actes et reçus</h2><p class="sub">Documents remplis avec la fiche de l'association, enregistrés en PDF et rangés automatiquement dans Documents</p>
      ${!a.nom || !a.ville ? '<div class="msg info">Complétez la fiche de l\'association (Réglages) : nom, adresse, ville, RNA apparaissent sur les documents.</div>' : ""}
      <div class="grid">${Object.entries(RG.ACTES).map(([k, x]) => `<div class="card outil-carte"><b>${esc(x.nom)}</b><span class="small muted">${esc(x.aide)}</span><div><button class="btn sm p" data-acte="${k}">Préparer</button></div></div>`).join("")}</div>
      <div class="card" style="margin-top:14px"><div class="row"><h3 class="grow" style="margin:0">Reçus fiscaux (dons)</h3><button class="btn p" id="rc-n">Nouveau reçu</button></div>
        <p class="small muted">Numérotation continue par année, sans trou ; un reçu annulé garde son numéro. Pas de reçu pour un paiement avec contrepartie (repas, mouton, cours, livre).</p>
        <div class="kpis">${annees.slice(0, 3).map((y) => { const l = recus.filter((r) => r.annee === y && !r.annule); return `<div class="kpi"><small>Reçus ${y} (à déclarer : nombre et total)</small><b>${l.length} · ${eur(l.reduce((s, r) => s + r.montant, 0))}</b><em>${recus.filter((r) => r.annee === y && r.annule).length} annulé(s)</em></div>`; }).join("") || '<p class="muted small">Aucun reçu émis.</p>'}</div>
        ${recus.length ? `<div class="tbl" style="max-height:400px"><table class="t"><thead><tr><th>N°</th><th>Donateur</th><th>Date du don</th><th class="num">Montant</th><th>Mode</th><th></th></tr></thead><tbody>
          ${recus.map((r) => `<tr style="${r.annule ? "opacity:.55" : ""}"><td>${esc(r.numero)}</td><td>${esc(r.donateur_nom)}</td><td>${RG.dateFr(r.date_don)}</td><td class="num">${eur(r.montant)}</td><td>${esc(r.mode)}</td>
          <td class="num">${r.annule ? `<span class="pill bad" title="${esc(r.motif)}">annulé</span>` : `<button class="btn sm" data-rpdf="${r.id}">PDF</button> <button class="btn sm d" data-rann="${r.id}">Annuler</button>`}</td></tr>`).join("")}</tbody></table></div>` : ""}</div>`;
    $$("[data-acte]", m).forEach((b) => (b.onclick = () => acte(b.dataset.acte)));
    $("#rc-n").onclick = nouveauRecu;
    $$("[data-rpdf]", m).forEach((b) => (b.onclick = () => { const r = recus.find((x) => x.id === b.dataset.rpdf); pdf(RG.recuHtml(S.D.asso, r), "Reçu " + r.numero, {}); }));
    $$("[data-rann]", m).forEach((b) => (b.onclick = () => {
      const r = recus.find((x) => x.id === b.dataset.rann);
      const f = feuille(`<h2>Annuler le reçu ${esc(r.numero)}</h2><p class="small">Le numéro reste attribué (pas de trou dans la numérotation).</p><label class="f">Motif</label><input type="text" id="ra-m"><div id="ra-e"></div>
        <div class="pied"><span class="grow"></span><button class="btn" data-fermer>Retour</button><button class="btn d" id="ra-ok">Annuler le reçu</button></div>`);
      $("#ra-ok").onclick = async () => { try { await K.annulerRecu(r.id, $("#ra-m").value); f.fermer(); await U.rechargerDonnees(); U.aller("actes"); } catch (e) { msg($("#ra-e"), e.message); } };
    }));
  };
  function acte(k) {
    const x = RG.ACTES[k], v = { signataire: S.D.asso.president || "", lieu: [S.D.asso.adresse, S.D.asso.ville].filter(Boolean).join(", ") };
    const f = feuille(`<h2>${esc(x.nom)}</h2><p class="small muted">${esc(x.aide)}</p>${x.champs.map((c) => champ(c, v)).join("")}
      <div class="pied"><span class="grow"></span><button class="btn" data-fermer>Annuler</button><button class="btn p" id="ac-ok">Créer le PDF</button></div>`, true);
    $("#ac-ok").onclick = async () => {
      const val = lireChamps(f.corps), date = val.date || RG.auj();
      const range = { convocation: ["01", "PV d'assemblée générale"], pv_ag: ["01", "PV d'assemblée générale"], pv_bureau: ["02", "Comptes rendus de réunion"], passation: ["01", "Composition du bureau"], manifestation: ["07", "Manifestations sur la voie publique"] }[k];
      const p = await pdf(x.html(S.D.asso, val), `${date} ${x.nom}`, { ranger: { categorie: range[0], sous: range[1], titre: x.nom + (val.instance ? " — " + val.instance : ""), date } });
      if (p) { f.fermer(); await U.rechargerDonnees(); U.menu(); }
    };
  }
  function nouveauRecu() {
    const f = feuille(`<h2>Nouveau reçu fiscal</h2>
      <label class="f">Le donateur a-t-il reçu quelque chose en échange (repas, mouton, cours, livre, place…) ?</label>
      <div class="chips"><button class="chip" data-cp="non">Non, c'est un don</button><button class="chip" data-cp="oui">Oui</button></div><div id="rn-cp"></div>
      <div id="rn-f" hidden><label class="f">Nom et prénom du donateur</label><input type="text" id="rn-nom"><label class="f">Adresse complète</label><textarea id="rn-adr" rows="2"></textarea>
        <div class="f3"><div><label class="f">Montant (€)</label><input type="number" min="0" step="0.01" id="rn-mt"></div><div><label class="f">Date du don</label><input type="date" id="rn-d" value="${RG.auj()}" max="${RG.auj()}"></div>
        <div><label class="f">Mode</label><select id="rn-mode"><option>Espèces</option><option>Chèque</option><option>Virement</option><option>Carte</option><option>Prélèvement</option></select></div></div>
        <label class="f">Nature</label><select id="rn-nat"><option>Numéraire</option><option>Titres</option><option>Autre</option></select></div>
      <div id="rn-m"></div><div class="pied"><span class="grow"></span><button class="btn" data-fermer>Annuler</button><button class="btn p" id="rn-ok" disabled>Émettre et créer le PDF</button></div>`);
    $$("[data-cp]", f.corps).forEach((b) => (b.onclick = () => {
      $$("[data-cp]", f.corps).forEach((x) => x.classList.toggle("on", x === b));
      const oui = b.dataset.cp === "oui"; $("#rn-f").hidden = oui; $("#rn-ok").disabled = oui;
      $("#rn-cp").innerHTML = oui ? '<div class="msg err">Pas de reçu fiscal : un paiement avec contrepartie n\'est pas un don. Délivrez un simple reçu de paiement (depuis l\'outil concerné).</div>' : "";
    }));
    $("#rn-ok").onclick = async () => {
      try {
        const r = await K.emettreRecu({ donateur_nom: $("#rn-nom").value, donateur_adresse: $("#rn-adr").value, montant: $("#rn-mt").value, date_don: $("#rn-d").value, mode: $("#rn-mode").value, nature: $("#rn-nat").value, contrepartie: false });
        f.fermer(); await U.rechargerDonnees();
        await pdf(RG.recuHtml(S.D.asso, r), "Reçu " + r.numero, { ranger: { categorie: "03", sous: "Reçus fiscaux", titre: "Reçu " + r.numero + " — " + r.donateur_nom, date: r.date_don } });
        await U.rechargerDonnees(); U.aller("actes");
      } catch (e) { msg($("#rn-m"), e.message); }
    };
  }

  // ================================================================ Affichage
  PAGES.affichage = async (m) => {
    const a = S.D.asso, c = RG.categorieERP(S.D.erp.niveaux || []);
    const v = { effectif: c.total || "…", permanence: "Le samedi de 10h à 12h", contact: a.tel || a.email || "" };
    m.innerHTML = `<h2>Affichage</h2><p class="sub">Affiches A4 aux couleurs de l'association, à imprimer</p>
      <div class="card" style="margin-bottom:14px"><div class="f3"><div><label class="f">Effectif (affiche capacité)</label><input type="text" id="af-ef" value="${esc(v.effectif)}"></div>
        <div><label class="f">Permanence</label><input type="text" id="af-pe" value="${esc(v.permanence)}"></div><div><label class="f">Contact</label><input type="text" id="af-co" value="${esc(v.contact)}"></div></div></div>
      <div class="poster-grille">${RG.AFFICHES.map((x) => `<div class="poster"><div class="pv" style="background:${x.c}"><b>${esc(x.t)}</b><small>${esc(U.nomAffiche(a))}</small></div>
        <div class="ft"><span class="pill ${x.n === "Obligatoire" ? "bad" : "neu"}">${esc(x.n)}</span><button class="btn sm" data-af="${x.id}">PDF</button></div></div>`).join("")}</div>`;
    $$("[data-af]", m).forEach((b) => (b.onclick = () => { const x = RG.AFFICHES.find((y) => y.id === b.dataset.af);
      pdf(RG.afficheHtml(a, x, { effectif: $("#af-ef").value, permanence: $("#af-pe").value, contact: $("#af-co").value }), "Affiche " + x.t, { ranger: { categorie: "09", sous: "Affiches", titre: "Affiche — " + x.t, date: RG.auj() } }); }));
  };
})();
