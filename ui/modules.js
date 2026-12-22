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
  const FD = { cat: "", q: "", vue: "toutes", ouvert: true };
  const PC = window.PIECES;
  function blocPieces(D) {
    const CATS = S.ETAT.categories, sit = PC.situation(D), E = PC.etat(D);
    const manquantes = E.filter((p) => p.n === "obl" && p.etat !== "ok"), conseil = E.filter((p) => p.n !== "obl" && p.etat !== "ok");
    const vis = FD.vue === "manquantes" ? manquantes : FD.vue === "conseil" ? conseil : E;
    const groupes = CATS.map(([c, n]) => [c, n, vis.filter((p) => p.cat === c)]).filter((g) => g[2].length);
    const bouton = (p) => {
      const b = [];
      if (p.doc) b.push(`<button class="btn sm" data-pouv="${p.doc.id}">Ouvrir</button>`, `<button class="btn sm" data-pmodif="${p.doc.id}">Modifier</button>`, `<button class="btn sm" data-pver="${p.doc.id}">Vérifier</button>`);
      if (p.modele) b.push(`<button class="btn sm ${p.etat === "ok" ? "" : "p"}" data-pmod="${p.id}">${p.modele.startsWith("page:") ? "Ouvrir le module" : p.etat === "ok" ? "Refaire" : "Compléter le doc"}</button>`);
      b.push(`<button class="btn sm ${p.modele || p.etat === "ok" ? "" : "p"}" data-paj="${p.id}">${p.etat === "ok" ? "Nouvelle version" : "Ajouter le fichier"}</button>`);
      return b.join(" ");
    };
    return `<div class="card" style="margin-bottom:14px"><div class="row"><h3 class="grow" style="margin:0">Pièces du dossier</h3>
        <span class="pill ${manquantes.length ? "bad" : "ok"}">${manquantes.length ? manquantes.length + " obligatoire(s) manquante(s) ou à renouveler" : "Toutes les pièces obligatoires sont là"}</span>
        <button class="btn sm" id="pc-pli">${FD.ouvert ? "Replier" : "Déplier"}</button></div>
      ${FD.ouvert ? `<p class="small muted" style="margin:6px 0 0">« Vérifier » lit le document (PDF ou Word) et y cherche les mentions attendues, la date et l'échéance. Règles à jour au ${esc(RG.dateFr(PC.MAJ_REGLES))}, sous réserve de validation par un professionnel.</p><p class="small muted" style="margin:6px 0 8px">Votre situation (la liste s'adapte) :</p><div class="chips">${PC.SITUATIONS.map(([k, l]) => `<button class="chip ${sit[k] ? "on" : ""}" data-sit="${k}">${sit[k] ? "✓ " : ""}${esc(l)}</button>`).join("")}</div>
      <div class="chips" style="margin-top:12px">${[["toutes", `Toutes (${E.length})`], ["manquantes", `Obligatoires manquantes (${manquantes.length})`], ["conseil", `Conseillées non fournies (${conseil.length})`]].map(([k, l]) => `<button class="chip ${FD.vue === k ? "on" : ""}" data-vue="${k}">${esc(l)}</button>`).join("")}</div>
      ${groupes.map(([c, n, l]) => `<h3 style="margin:16px 0 6px;font-size:14px" class="muted">${c} ${esc(n)}</h3><div class="todo">${l.map((p) => `<div><span class="feu ${p.feu}" title="${esc(p.detail)}"></span>
        <div><b>${esc(p.t)}</b> <span class="pill ${p.n === "obl" ? "bad" : "neu"}" style="${p.n === "obl" ? "" : ""}">${p.n === "obl" ? "Obligatoire" : "Conseillé"}</span><br><span class="small ${p.etat === "ok" ? "" : "muted"}">${esc(p.detail)}${p.aide ? " · " + esc(p.aide) : ""}</span>${ligneDates(p)}</div>
        <span class="row" style="justify-content:flex-end">${bouton(p)}</span></div>`).join("")}</div>`).join("") || '<p class="muted small" style="margin-top:10px">Rien à afficher avec ce filtre.</p>'}` : ""}</div>`;
  }
  // Sous chaque pièce : date du document, échéance (calculée ou « illimitée ») et résultat de la vérification du contenu
  function ligneDates(p) {
    const e = PC.echeanceTexte(p, p.doc), r = p.doc ? PC.resume(p.doc.verif) : null, info = PC.infoDate(p.id);
    const date = p.doc ? (p.doc.date ? "" : `<span class="pill warn">Date du document non indiquée</span> `) : `<span class="muted">Date à indiquer : ${esc(info.dl)}</span> · `;
    return `<br><span class="small">${date}<span class="muted">${esc(e.t)}</span>${r ? ` <span class="pill ${r.c}">${esc(r.t)}</span>` : ""}</span>`;
  }
  // Lit le texte du document, vérifie les mentions attendues, complète la date et l'échéance si elles manquent, enregistre le résultat
  async function verifierDoc(doc, montrer = true) {
    const p = PC.PIECES.find((x) => x.id === doc.piece); if (!p) return null;
    let lu; try { lu = await K.texteDocument(doc.id); } catch (e) { lu = { lisible: false, raison: "erreur" }; }
    const v = PC.verifier(p, lu, PC.situation(S.D), (doc.verif && doc.verif.manuel) || {}), maj = { verif: v }, faits = [];
    if (!doc.date && v.date) { maj.date = v.date; faits.push(`date du document trouvée : ${RG.dateFr(v.date)}`); }
    const date = maj.date || doc.date;
    if (!doc.echeance) { const ech = v.fin || PC.echeanceAuto(p, date); if (ech) { maj.echeance = ech; faits.push(`échéance ${v.fin ? "trouvée" : "calculée"} : ${RG.dateFr(ech)}`); } }
    await K.modifierDocument(doc.id, maj); await U.rechargerDonnees();
    if (montrer) fenetreVerif({ ...doc, ...maj }, p, v, faits);
    return { v, faits };
  }
  // Visionneuse : le document avec les mentions surlignées (ui/visionneuse.js)
  function voirDoc(id) { S.VERIFDOC = { id }; U.aller("verifdoc"); }
  function fenetreVerif(doc, p, v, faits) {
    const e = PC.echeanceTexte(p, doc);
    U.aller("documents");
    const f = feuille(`<h2>Vérification : ${esc(p.t)}</h2><p class="small muted">${esc(doc.nom || doc.titre)}</p>
      ${faits.length ? `<p class="small"><span class="pill ok">Complété automatiquement</span> ${esc(faits.join(" ; "))}. Corrigez avec « Modifier » si besoin.</p>` : ""}
      <div class="lignes" style="margin:8px 0">
        <div><span>Date du document (${esc(PC.infoDate(p.id).dl)})</span><span>${doc.date ? `<b>${esc(RG.dateFr(doc.date))}</b>` : '<span class="pill warn">non trouvée</span>'}</span></div>
        <div><span>Échéance</span><span>${esc(e.t.replace(/^Échéance : /, ""))}</span></div></div>
      ${!v.lisible ? `<p class="small"><span class="pill warn">Contenu non vérifiable</span> ${v.raison === "format" ? "Ce format ne se lit pas automatiquement (photo, Excel…). Enregistrez le document en PDF ou Word pour le vérifier." : "Aucun texte lisible : le document est sans doute scanné. Vérifiez-le à la main, ou ajoutez la version PDF d'origine (non scannée)."}</p>`
        : `<h3 style="margin:14px 0 6px">Mentions recherchées</h3><div class="todo">${v.points.map((x) => `<div><span class="feu ${x.ok ? "ok" : x.obl ? "bad" : "warn"}"></span><div><b>${esc(x.t)}</b> <span class="pill ${x.obl ? "bad" : "neu"}">${x.obl ? "Attendu" : "Conseillé"}</span> ${x.ok ? '<span class="pill ok">Trouvé</span>' : '<span class="pill warn">Non trouvé</span>'}${x.aide ? `<br><span class="small muted">${esc(x.aide)}</span>` : ""}</div><span></span></div>`).join("")}</div>`}
      <p class="small muted" style="margin-top:12px">⚖️ ${esc(PC.RESERVE)}</p>
      <div class="pied"><button class="btn" id="vf-mod">Modifier la date ou l'échéance</button><button class="btn" id="vf-voir">Voir et surligner sur le document</button><span class="grow"></span><button class="btn p" data-fermer>Fermer</button></div>`);
    $("#vf-mod").onclick = () => { f.fermer(); fiche(S.D.documents.find((d) => d.id === doc.id)); };
    $("#vf-voir").onclick = () => { f.fermer(); voirDoc(doc.id); };
  }
  function brancherPieces(m, D) {
    const E = PC.etat(D);
    $("#pc-pli").onclick = () => { FD.ouvert = !FD.ouvert; U.aller("documents"); };
    $$("[data-vue]", m).forEach((b) => (b.onclick = () => { FD.vue = b.dataset.vue; U.aller("documents"); }));
    $$("[data-sit]", m).forEach((b) => (b.onclick = async () => { const sit = PC.situation(S.D), k = b.dataset.sit;
      await U.enregistrer("asso", { ...S.D.asso, profil: { ...(S.D.asso.profil || {}), [k]: !sit[k] } }, "Situation de l'association modifiée"); U.aller("documents"); }));
    $$("[data-pouv]", m).forEach((b) => (b.onclick = () => K.ouvrirDocument(b.dataset.pouv).catch(erreur)));
    $$("[data-pmodif]", m).forEach((b) => (b.onclick = () => fiche(D.documents.find((d) => d.id === b.dataset.pmodif))));
    $$("[data-pver]", m).forEach((b) => (b.onclick = async () => { b.disabled = true; b.textContent = "Lecture…"; try { await verifierDoc(D.documents.find((d) => d.id === b.dataset.pver), false); voirDoc(b.dataset.pver); } catch (e) { erreur(e); U.aller("documents"); } }));
    $$("[data-pmod]", m).forEach((b) => (b.onclick = () => { const p = E.find((x) => x.id === b.dataset.pmod);
      if (p.modele.startsWith("page:")) return U.aller(p.modele.slice(5)); S.MODELE = { id: p.modele, piece: p.id }; U.aller("modele"); }));
    $$("[data-paj]", m).forEach((b) => (b.onclick = () => { const p = E.find((x) => x.id === b.dataset.paj);
      fiche({ categorie: p.cat, sous: p.sous, titre: p.t, date: "", echeance: "", note: "", restreint: false, piece: p.id, _nouveau: true }, async (meta) => K.ajouterDocuments(meta)); }));
  }
  PAGES.documents = async (m) => {
    const D = await U.rechargerDonnees(), CATS = S.ETAT.categories, docs = D.documents.filter((d) => !d.biblio);
    const nb = (c) => docs.filter((d) => d.categorie === c).length;
    const q = FD.q.toLowerCase();
    const liste = docs.filter((d) => (!FD.cat || d.categorie === FD.cat) && (!q || [d.titre, d.nom, d.sous, d.note].join(" ").toLowerCase().includes(q)))
      .sort((a, b) => (b.date || b.ajoute_le).localeCompare(a.date || a.ajoute_le));
    const ech = (D.echeances || []).slice().sort((a, b) => a.date.localeCompare(b.date));
    m.innerHTML = `<div class="entete"><div><h2>Documents</h2><p class="sub" style="margin:0">Chaque fichier est chiffré dans le Coffre ; l'original sur votre disque n'est pas modifié</p></div>
      <div class="row"><button class="btn p" id="dc-aj">Ajouter des documents</button><button class="btn" id="dc-ech">Ajouter une échéance</button></div></div>
      ${blocPieces(D)}
      <div class="depot" id="dc-depot">Glissez ici des fichiers (PDF, Word, Excel, photos…) pour les ranger${FD.cat ? " dans « " + esc(CATS.find((c) => c[0] === FD.cat)[1]) + " »" : ""}</div>
      <div class="grid2" style="margin-top:14px;grid-template-columns:260px minmax(0,1fr)"><div class="card" style="padding:10px"><div class="lignes">
        <div class="cat"><a href="#" data-cat="">Tous</a><span class="pill neu">${docs.length}</span></div>
        ${CATS.map(([c, n]) => `<div class="cat"><a href="#" data-cat="${c}" style="${FD.cat === c ? "font-weight:800" : ""}">${c} ${esc(n)}</a><span class="pill neu">${nb(c)}</span></div>`).join("")}</div></div>
      <div><div class="row"><input type="search" id="dc-q" placeholder="Rechercher un document…" value="${esc(FD.q)}"></div>
        <div class="tbl" style="margin-top:10px"><table class="t"><thead><tr><th>Titre</th><th>Classement</th><th>Date</th><th>Échéance</th><th></th></tr></thead><tbody>
        ${liste.map((d) => { const j = d.echeance ? RG.joursAvant(d.echeance) : null;
          return `<tr><td><b>${esc(d.titre)}</b>${d.restreint ? ' <span class="pill bad">restreint</span>' : ""}${d.piece ? ' <span class="pill ok">pièce du dossier</span>' : ""}<br><span class="small muted">${esc(d.nom)} · ${U.taille(d.taille)}</span></td><td class="small">${esc(d.categorie)} ${esc(d.sous)}</td>
          <td class="small">${d.date ? RG.dateFr(d.date) : ""}</td><td>${d.echeance ? `<span class="pill ${j < 0 ? "bad" : j <= 30 ? "warn" : "neu"}">${RG.dateFr(d.echeance)}</span>` : ""}</td>
          <td class="num"><button class="btn sm" data-ouv="${d.id}">Ouvrir</button> <button class="btn sm" data-mod="${d.id}">Modifier</button></td></tr>`; }).join("") || '<tr><td colspan="5" class="muted">Aucun document ici.</td></tr>'}</tbody></table></div>
        <div class="card" style="margin-top:14px"><h3>Échéances à suivre</h3><div class="lignes">${ech.map((e) => `<div><span>${e.faite ? "<s>" : ""}${esc(e.titre)}${e.faite ? "</s>" : ""}</span><span class="row"><span class="pill ${e.faite ? "ok" : RG.joursAvant(e.date) < 0 ? "bad" : RG.joursAvant(e.date) <= 30 ? "warn" : "neu"}">${RG.dateFr(e.date)}</span>
          <button class="btn sm" data-fait="${e.id}">${e.faite ? "Rouvrir" : "Fait"}</button><button class="btn sm d" data-supe="${e.id}">×</button></span></div>`).join("") || '<p class="muted small">Ex. renouvellement de la qualité cultuelle, AG, déclaration des reçus, fin de bail.</p>'}</div></div></div></div>`;
    brancherPieces(m, D);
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
  const retour = () => U.aller(S.PAGE === "biblio" ? "biblio" : "documents");

  // ================================================================ Bibliothèque : tout le reste, par catégorie puis dossier
  const BIB = { q: "", ouvertes: new Set() };
  PAGES.biblio = async (m) => {
    const D = await U.rechargerDonnees(), CATS = S.ETAT.categories, tous = D.documents.filter((d) => d.biblio), q = BIB.q.toLowerCase();
    const liste = tous.filter((d) => !q || [d.titre, d.nom, d.sous, d.note, d.chemin].join(" ").toLowerCase().includes(q));
    // Dossier affiché : chemin d'origine sans le nom du fichier ni le dossier de catégorie
    const dossier = (d) => (d.chemin ? d.chemin.split(/[\\/]/).slice(1, -1).join(" › ") : d.sous) || "Divers";
    const groupes = [...CATS, ["99", "Divers"]].map(([c, n]) => [c, n, liste.filter((d) => d.categorie === c)]).filter((g) => g[2].length);
    const ligne = (d) => `<div class="ligne"><div><b>${esc(d.titre)}</b>${d.restreint ? ' <span class="pill bad">restreint</span>' : ""}<br><span class="small muted">${esc((d.ext || "").toUpperCase())} · ${U.taille(d.taille)}${d.date ? " · " + RG.dateFr(d.date) : ""}</span></div>
      <button class="btn sm" data-ouv="${d.id}">Ouvrir</button><button class="btn sm" data-mod="${d.id}">Modifier</button></div>`;
    const bloc = (l) => [...new Set(l.map(dossier))].sort((a, b) => a.localeCompare(b, "fr")).map((s) => `<h4>${esc(s)}</h4>${l.filter((d) => dossier(d) === s).sort((a, b) => a.titre.localeCompare(b.titre, "fr", { numeric: true })).map(ligne).join("")}`).join("");
    m.innerHTML = `<div class="entete"><div><h2>Bibliothèque</h2><p class="sub" style="margin:0">${tous.length} document(s) chiffré(s), hors pièces du dossier</p></div>
        <div class="row"><button class="btn p" id="bi-aj">Ajouter des documents</button></div></div>
      <input type="search" id="bi-q" placeholder="Rechercher dans la bibliothèque…" value="${esc(BIB.q)}">
      <div class="biblio" style="margin-top:12px">${groupes.map(([c, n, l]) => `<details data-c="${c}" ${q || BIB.ouvertes.has(c) ? "open" : ""}><summary>${c} ${esc(n)}<span class="pill neu">${l.length}</span></summary><div class="corps">${q || BIB.ouvertes.has(c) ? bloc(l) : ""}</div></details>`).join("") || '<p class="muted">Aucun document.</p>'}</div>`;
    const brancher = (zone) => {
      $$("[data-ouv]", zone).forEach((b) => (b.onclick = () => K.ouvrirDocument(b.dataset.ouv).catch(erreur)));
      $$("[data-mod]", zone).forEach((b) => (b.onclick = () => fiche(tous.find((d) => d.id === b.dataset.mod))));
    };
    brancher(m);
    // Les lignes d'une catégorie ne sont construites qu'à son ouverture (des centaines de documents)
    $$("details", m).forEach((el) => (el.ontoggle = () => {
      const c = el.dataset.c; if (!el.open) return BIB.ouvertes.delete(c);
      BIB.ouvertes.add(c); const z = $(".corps", el); if (!z.innerHTML) { z.innerHTML = bloc(groupes.find((g) => g[0] === c)[2]); brancher(z); }
    }));
    const qi = $("#bi-q"); qi.oninput = () => { clearTimeout(qi._t); qi._t = setTimeout(() => { BIB.q = qi.value; U.aller("biblio").then(() => { const n = $("#bi-q"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 300); };
    $("#bi-aj").onclick = () => fiche(null, async (meta) => K.ajouterDocuments(meta));
  };
  function fiche(doc, ajouter, nbFichiers) {
    const CATS = S.ETAT.categories, d = doc || { categorie: FD.cat || "01", sous: "", titre: "", date: "", echeance: "", note: "", restreint: FD.cat === "10", piece: "", biblio: S.PAGE === "biblio" };
    const nouveau = doc && doc._nouveau; if (nouveau) doc = null;
    const pieces = PC.etat(S.D);
    const f = feuille(`<h2>${doc ? "Modifier le document" : nouveau ? "Ajouter : " + esc(d.titre) : nbFichiers ? `Ranger ${nbFichiers} fichier(s)` : "Ajouter des documents"}</h2>
      <label class="f">Pièce du dossier</label><select id="df-piece"><option value="">— aucune —</option>${pieces.map((p) => `<option value="${p.id}" ${p.id === d.piece ? "selected" : ""}>${esc(p.t)}${p.n === "obl" ? " (obligatoire)" : ""}</option>`).join("")}</select>
      <div class="f2"><div><label class="f">Catégorie</label><select id="df-cat">${CATS.map(([c, n]) => `<option value="${c}" ${c === d.categorie ? "selected" : ""}>${c} ${esc(n)}</option>`).join("")}</select></div>
      <div><label class="f">Sous-dossier</label><select id="df-sous"></select></div></div>
      ${doc || nouveau || nbFichiers === 1 ? `<label class="f">Titre</label><input type="text" id="df-titre" value="${esc(d.titre)}" placeholder="${doc ? "" : "laisser vide : nom du fichier"}">` : '<p class="small muted">Le titre de chaque document sera le nom du fichier (modifiable ensuite).</p>'}
      <div class="f2"><div><label class="f">Date du document</label><input type="date" id="df-date" value="${esc(d.date)}"></div><div><label class="f">Échéance (fin de validité, renouvellement)</label><input type="date" id="df-ech" value="${esc(d.echeance)}"></div></div>
      <p class="small muted" id="df-aide" style="margin:4px 0 0"></p>
      <label class="f">Note</label><input type="text" id="df-note" value="${esc(d.note)}">
      <label class="check"><input type="checkbox" id="df-res" ${d.restreint ? "checked" : ""}> Accès restreint (exclu des archives sauf demande explicite)</label>
      <label class="check"><input type="checkbox" id="df-bib" ${d.biblio ? "checked" : ""}> Ranger dans la Bibliothèque (hors pièces du dossier)</label>
      <div id="df-m"></div><div class="pied">${doc ? `<button class="btn d" id="df-sup">Supprimer</button><button class="btn" id="df-sous-enr">Enregistrer une copie…</button>${d.piece ? '<button class="btn" id="df-ver">Vérifier le contenu</button>' : ""}` : ""}<span class="grow"></span><button class="btn" data-fermer>Annuler</button><button class="btn p" id="df-ok">${doc ? "Enregistrer" : nbFichiers ? "Ranger" : "Choisir les fichiers…"}</button></div>`);
    const remplir = () => { const c = CATS.find((x) => x[0] === $("#df-cat").value); $("#df-sous").innerHTML = [...new Set(['', ...c[2], ...(d.sous && c[0] === d.categorie ? [d.sous] : [])])].map((s) => `<option ${s === d.sous ? "selected" : ""}>${esc(s)}</option>`).join(""); };
    $("#df-cat").onchange = () => { remplir(); if ($("#df-cat").value === "10") $("#df-res").checked = true; }; remplir();
    $("#df-piece").onchange = () => { const p = pieces.find((x) => x.id === $("#df-piece").value); if (!p) return; d.sous = p.sous; $("#df-cat").value = p.cat; remplir(); const t = $("#df-titre"); if (t && !t.value) t.value = p.t; };
    // Aide sur les dates selon la pièce ; l'échéance suit la date tant qu'elle n'a pas été saisie à la main
    const pDe = (id) => pieces.find((x) => x.id === id);
    let echAuto = !d.echeance || (!!pDe(d.piece) && d.echeance === PC.echeanceAuto(pDe(d.piece), d.date));
    const aide = () => {
      const p = pDe($("#df-piece").value), A = $("#df-aide");
      if (!p) { A.textContent = ""; return; }
      const info = PC.infoDate(p.id), date = $("#df-date").value;
      if (echAuto) $("#df-ech").value = PC.echeanceAuto(p, date);
      A.textContent = `Date : ${info.dl}${doc ? "" : " — laissez vide : le logiciel la cherchera dans le document"}. ${p.val ? `Échéance : ${PC.duree(p.val)} après cette date, calculée automatiquement${p.id === "assurance" ? " (ou fin de période lue sur l'attestation)" : ""}.` : `Échéance : ${info.ech || "illimitée"} — rien à saisir.`}${doc ? "" : " Le contenu est vérifié automatiquement après l'ajout (PDF ou Word)."}`;
    };
    $("#df-date").oninput = aide; $("#df-ech").oninput = () => { echAuto = !$("#df-ech").value; };
    const piecePrec = $("#df-piece").onchange; $("#df-piece").onchange = () => { piecePrec && piecePrec(); aide(); }; aide();
    const meta = () => ({ piece: $("#df-piece").value, categorie: $("#df-cat").value, sous: $("#df-sous").value, titre: $("#df-titre") ? $("#df-titre").value.trim() : "", date: $("#df-date").value, echeance: $("#df-ech").value, note: $("#df-note").value.trim(), restreint: $("#df-res").checked, biblio: $("#df-bib").checked });
    $("#df-ok").onclick = async () => {
      try {
        if (doc) { const mt = meta(); if (!mt.titre) mt.titre = doc.titre; await K.modifierDocument(doc.id, mt); }
        else {
          const mt = meta(); if (!mt.titre) delete mt.titre; const r = await ajouter(mt); if (!r || !r.length) return; toast(`${r.length} document(s) rangé(s), chiffré(s)`);
          // Pièce du dossier : contenu vérifié et date retrouvée dans le document (un seul fichier : le résultat s'affiche)
          if (mt.piece) { f.fermer(); await U.rechargerDonnees(); for (const x of r) await verifierDoc(x, r.length === 1).catch(() => null); if (r.length > 1) U.aller("documents"); return; }
        }
        f.fermer(); await U.rechargerDonnees(); retour();
      } catch (e) { msg($("#df-m"), e.message); }
    };
    if (doc) {
      $("#df-sup").onclick = async () => { f.fermer(); if (await demander(`Supprimer « ${doc.titre} » du Coffre ? La copie chiffrée est effacée (votre fichier d'origine, s'il existe encore, n'est pas touché).`, "Supprimer")) { await K.supprimerDocument(doc.id); await U.rechargerDonnees(); retour(); } };
      if ($("#df-ver")) $("#df-ver").onclick = async () => { f.fermer(); await verifierDoc(doc, false).catch(erreur); voirDoc(doc.id); };
      $("#df-sous-enr").onclick = () => K.enregistrerDocumentSous(doc.id).then((p) => p && toast("Copie enregistrée")).catch(erreur);
    }
  }
  function echeance() {
    const f = feuille(`<h2>Nouvelle échéance</h2><label class="f">Quoi</label><input type="text" id="ec-t" placeholder="ex. Renouveler l'assurance">
      <label class="f">Date</label><input type="date" id="ec-d"><div id="ec-m"></div><div class="pied"><span class="grow"></span><button class="btn" data-fermer>Annuler</button><button class="btn p" id="ec-ok">Ajouter</button></div>`);
    $("#ec-ok").onclick = async () => { const t = $("#ec-t").value.trim(), d = $("#ec-d").value; if (!t || !d) return msg($("#ec-m"), "Indiquez quoi et quand.");
      await U.enregistrer("echeances", [...(S.D.echeances || []), { id: uid(), titre: t, date: d, faite: false }], "Échéance ajoutée : " + t); f.fermer(); U.aller("documents"); };
  }

  // ================================================================ Compléter un document (modèles) et signature électronique simple
  const SIG_ACTES = { pv_ag: (v) => [["Le président de séance", v.president], ["Le secrétaire de séance", v.secretaire]], passation: (v) => [["L'ancien titulaire", v.ancien], ["Le nouveau titulaire", v.nouveau]],
    convocation: (v) => [["Le signataire", v.signataire]], pv_bureau: (v) => [["Le rédacteur", v.redacteur]], manifestation: () => [] };
  function definition(id) {
    if (id.startsWith("acte:")) { const k = id.slice(5), x = RG.ACTES[k]; return { acte: k, nom: x.nom, aide: x.aide, champs: x.champs, titre: () => x.nom, signataires: (a, v) => (SIG_ACTES[k] || (() => []))(v) }; }
    return PC.MODELES[id];
  }
  const valDef = (c, a, v) => { const d = c[3]; return typeof d === "function" ? d(a, v) || "" : Array.isArray(d) ? d[0] : d ?? ""; };
  async function empreinte(t) { const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)); return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join(""); }
  const hHeure = (iso) => new Date(iso).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "medium" });

  PAGES.modele = async (m) => {
    const M = S.MODELE; if (!M) return U.aller("documents");
    const def = definition(M.id), a = S.D.asso, garde = (S.D.modeles || {})[M.id] || {};
    if (!M.v) {
      const v = {}; for (const c of def.champs) v[c[0]] = garde.v && garde.v[c[0]] != null && garde.v[c[0]] !== "" ? garde.v[c[0]] : valDef(c, a, v);
      M.v = v; M.L = def.liste ? (garde.L && garde.L.length ? garde.L : def.liste.defaut(a)) : [];
      M.sig = (def.signataires(a, v) || []).map(([role, nom]) => ({ role, nom: nom || "", img: "", le: "" })); M.hash = "";
    }
    const piece = PC.PIECES.find((p) => p.id === M.piece);
    const requis = (c) => !!c[4] || (def.acte && ["date"].includes(c[0]));
    m.innerHTML = `<div class="entete"><div><a href="#" id="mo-ret">← Documents</a><h2 style="margin-top:6px">${esc(def.nom)}</h2><p class="sub" style="margin:0">${esc(def.aide || "")}</p></div><span class="pill" id="mo-manq"></span></div>
      <div class="grid2"><div>
        <div class="card"><h3>Informations</h3><p class="small muted">Pré-remplies avec la fiche de l'association et votre dernière saisie. Les champs marqués * sont nécessaires.</p>
          ${def.champs.map((c) => { const [k, l, t, d] = c, val = M.v[k] ?? "", lab = esc(l) + (requis(c) ? " *" : "");
            if (t === "textarea") return `<label class="f">${lab}</label><textarea data-m="${k}" rows="4">${esc(val)}</textarea>`;
            if (t === "select") return `<label class="f">${lab}</label><select data-m="${k}">${(Array.isArray(d) ? d : []).map((o) => `<option ${o === val ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
            return `<label class="f">${lab}</label><input type="${t}" data-m="${k}" value="${esc(val)}">`; }).join("")}</div>
        ${def.liste ? `<div class="card" style="margin-top:14px"><div class="row"><h3 class="grow" style="margin:0">${esc(def.liste.titre)}</h3><button class="btn sm" id="mo-ligne">Ajouter une ligne</button></div>
          <div class="tbl" style="margin-top:10px"><table class="t"><thead><tr>${def.liste.colonnes.map((c) => `<th>${esc(c[1])}${(def.liste.requis || []).includes(c[0]) ? " *" : ""}</th>`).join("")}<th></th></tr></thead><tbody>
          ${M.L.map((l, i) => `<tr>${def.liste.colonnes.map((c) => `<td style="min-width:110px"><input type="text" data-l="${i}" data-c="${c[0]}" value="${esc(l[c[0]] || "")}"></td>`).join("")}<td><button class="btn sm d" data-supl="${i}">×</button></td></tr>`).join("")}</tbody></table></div></div>` : ""}
      </div><div>
        <div class="card"><h3>Signatures</h3>
          <p class="small muted">Chaque signataire trace sa signature à l'écran, sur cet ordinateur. Le PDF contient alors un certificat (date, heure, empreinte du contenu signé). Sans signature électronique, le document s'imprime avec des cases à signer à la main.</p>
          <div class="lignes">${M.sig.map((g, i) => `<div><span><b>${esc(g.role)}</b><br><input type="text" data-sn="${i}" value="${esc(g.nom)}" placeholder="Nom et prénom" style="min-height:30px;padding:4px 8px"></span>
            <span class="row">${g.img ? `<img src="${g.img}" style="height:34px;background:#fff;border:1px solid var(--line);border-radius:6px"><span class="pill ok">Signé le ${esc(hHeure(g.le))}</span><button class="btn sm" data-sr="${i}">Retirer</button>` : `<button class="btn sm p" data-ss="${i}">Signer ici</button>`}<button class="btn sm d" data-sx="${i}">×</button></span></div>`).join("") || '<p class="small muted">Aucun signataire.</p>'}</div>
          <button class="btn sm" id="mo-sigaj" style="margin-top:8px">Ajouter un signataire</button></div>
        <div class="card" style="margin-top:14px"><div class="row"><h3 class="grow" style="margin:0">Aperçu</h3><button class="btn" id="mo-brou">Enregistrer le brouillon</button><button class="btn p" id="mo-pdf">Créer le PDF et le ranger</button></div>
          <div id="mo-msg"></div><div id="mo-cadre" style="margin-top:10px;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:#fff"><iframe id="mo-apercu" sandbox="" style="width:794px;height:1123px;border:0;transform-origin:0 0;display:block"></iframe></div></div>
      </div></div>`;
    const lire = () => {
      // Un champ resté à sa valeur par défaut suit les autres (ex. l'objet change avec le type d'association)
      const avant = { ...M.v };
      $$("[data-m]", m).forEach((e) => (M.v[e.dataset.m] = e.value.trim()));
      for (const c of def.champs) if (typeof c[3] === "function" && String(M.v[c[0]] || "") === String(valDef(c, a, avant) || "").trim()) {
        const n = valDef(c, a, M.v); if (n !== M.v[c[0]]) { M.v[c[0]] = n; const e = $(`[data-m="${c[0]}"]`, m); if (e) e.value = n; }
      }
      $$("[data-l]", m).forEach((e) => (M.L[Number(e.dataset.l)][e.dataset.c] = e.value.trim()));
      $$("[data-sn]", m).forEach((e) => (M.sig[Number(e.dataset.sn)].nom = e.value.trim()));
    };
    const manquants = () => {
      const n = def.champs.filter((c) => requis(c) && !String(M.v[c[0]] || "").trim()).map((c) => c[1]);
      if (def.liste) M.L.forEach((l, i) => Object.values(l).some((x) => String(x || "").trim()) && (def.liste.requis || []).forEach((k) => { if (!String(l[k] || "").trim()) n.push(`${def.liste.titre} ligne ${i + 1} : ${def.liste.colonnes.find((c) => c[0] === k)[1]}`); }));
      return n;
    };
    const corps = () => def.acte ? RG.ACTES[def.acte].html(a, M.v) : RG.page(a, def.titre(a, M.v), def.html(a, M.v, M.L));
    const avecSignatures = (html, hash) => {
      const signes = M.sig.filter((g) => g.img);
      let bloc = "";
      if (!def.acte && M.sig.length) bloc = `<div class="sig">${M.sig.map((g) => `<div>${esc(g.role)}<br>${esc(g.nom)}${g.img ? `<br><img src="${g.img}" style="height:16mm"><br><small>Signé électroniquement le ${esc(hHeure(g.le))}</small>` : ""}</div>`).join("")}</div>`;
      else if (signes.length) bloc = `<h2>Signatures électroniques</h2><div class="sig">${signes.map((g) => `<div>${esc(g.role)}<br>${esc(g.nom)}<br><img src="${g.img}" style="height:16mm"><br><small>Signé le ${esc(hHeure(g.le))}</small></div>`).join("")}</div>`;
      if (signes.length) bloc += `<div style="page-break-before:always;padding-top:14mm"><h1>Certificat de signature électronique</h1>
        <p>Document : <b>${esc(def.acte ? def.nom : def.titre(a, M.v))}</b><br>Association : ${esc(a.nom)}</p>
        <p>Empreinte SHA-256 du contenu signé :<br><code style="font-size:9pt;word-break:break-all">${hash}</code></p>
        <table><tr><th>Signataire</th><th>Qualité</th><th>Date et heure</th><th>Procédé</th></tr>${signes.map((g) => `<tr><td>${esc(g.nom)}</td><td>${esc(g.role)}</td><td>${esc(hHeure(g.le))}</td><td>Signature tracée à l'écran, en présence, sur le poste de l'association</td></tr>`).join("")}</table>
        <p class="note">Signature électronique simple au sens de l'article 25 du règlement (UE) n° 910/2014 (eIDAS) : elle ne peut être refusée au seul motif qu'elle est électronique. L'empreinte, également enregistrée dans le Coffre avec le document, permet de vérifier que le contenu n'a pas été modifié après la signature. Pour un contrat à forte valeur ou signé à distance, préférez une signature électronique avancée (prestataire certifié).</p></div>`;
      return bloc ? html.replace(/<\/div><\/body><\/html>\s*$/, bloc + "</div></body></html>") : html;
    };
    const apercu = async () => {
      lire(); const n = manquants(), e = $("#mo-manq");
      e.className = "pill " + (n.length ? "bad" : "ok"); e.textContent = n.length ? `${n.length} information(s) manquante(s)` : "Document complet"; e.title = n.join("\n");
      $$("[data-m]", m).forEach((x) => { const c = def.champs.find((y) => y[0] === x.dataset.m); x.style.borderColor = requis(c) && !x.value.trim() ? "var(--bad)" : ""; });
      const html = corps(), h = await empreinte(html);
      if (M.hash && h !== M.hash && M.sig.some((g) => g.img)) { M.sig.forEach((g) => { g.img = ""; g.le = ""; }); M.hash = ""; M.avert = "Le contenu a changé : les signatures ont été retirées, il faut signer à nouveau."; return PAGES.modele(m); }
      const fr = $("#mo-apercu"), cadre = $("#mo-cadre"), k = Math.min(1, cadre.clientWidth / 794);
      fr.style.transform = `scale(${k})`; cadre.style.height = Math.round(1123 * k) + "px";
      fr.srcdoc = avecSignatures(html, h);
    };
    let t = null; const plusTard = () => { clearTimeout(t); t = setTimeout(apercu, 350); };
    $(".grid2", m).addEventListener("input", plusTard);
    if (M.avert) { msg($("#mo-msg"), M.avert, "info"); M.avert = ""; }
    $("#mo-ret").onclick = (e) => { e.preventDefault(); S.MODELE = null; U.aller("documents"); };
    const brouillon = async (silence) => { lire(); await U.enregistrer("modeles", { ...(S.D.modeles || {}), [M.id]: { v: M.v, L: M.L, le: new Date().toISOString() } }, "Brouillon enregistré : " + def.nom); if (!silence) toast("Brouillon enregistré"); };
    $("#mo-brou").onclick = () => brouillon().catch(erreur);
    const lig = $("#mo-ligne"); if (lig) lig.onclick = () => { lire(); M.L.push({}); PAGES.modele(m); };
    $$("[data-supl]", m).forEach((b) => (b.onclick = () => { lire(); M.L.splice(Number(b.dataset.supl), 1); PAGES.modele(m); }));
    $("#mo-sigaj").onclick = () => { lire(); M.sig.push({ role: "Signataire", nom: "", img: "", le: "" }); PAGES.modele(m); };
    $$("[data-sx]", m).forEach((b) => (b.onclick = () => { lire(); M.sig.splice(Number(b.dataset.sx), 1); PAGES.modele(m); }));
    $$("[data-sr]", m).forEach((b) => (b.onclick = () => { lire(); const g = M.sig[Number(b.dataset.sr)]; g.img = ""; g.le = ""; PAGES.modele(m); }));
    $$("[data-ss]", m).forEach((b) => (b.onclick = async () => {
      lire(); const g = M.sig[Number(b.dataset.ss)];
      if (manquants().length && !(await demander("Des informations manquent encore. Signer quand même ? (Modifier ensuite le contenu retirera la signature.)", "Signer quand même"))) return;
      const r = await padSignature(g); if (!r) return;
      M.hash = await empreinte(corps()); g.nom = r.nom; g.img = r.img; g.le = new Date().toISOString(); PAGES.modele(m);
    }));
    $("#mo-pdf").onclick = async () => {
      lire(); const n = manquants();
      if (n.length && !(await demander(`${n.length} information(s) manquante(s) : elles resteront vides sur le document. Créer quand même ?`, "Créer quand même"))) return;
      const html = corps(), h = await empreinte(html);
      if (M.sig.some((g) => g.img) && h !== M.hash) return msg($("#mo-msg"), "Le contenu a changé depuis la signature : signez à nouveau.");
      await brouillon(true);
      const signes = M.sig.filter((g) => g.img), date = M.v.date || RG.auj(), titre = def.acte ? def.nom : def.titre(a, M.v);
      const ranger = { piece: M.piece || "", categorie: piece ? piece.cat : "01", sous: piece ? piece.sous : "", titre, date,
        note: signes.length ? `Signé électroniquement par ${signes.map((g) => g.nom).join(", ")} · empreinte ${h.slice(0, 16)}…` : "" };
      const p = await pdf(avecSignatures(html, h), `${date} ${titre}`, { ranger });
      if (p) { S.MODELE = null; await U.rechargerDonnees(); U.aller("documents"); }
    };
    apercu();
  };
  function padSignature(g) {
    return new Promise((fin) => {
      const f = feuille(`<h2>Signature : ${esc(g.role)}</h2><label class="f">Nom et prénom du signataire</label><input type="text" id="sp-nom" value="${esc(g.nom)}">
        <label class="f">Signez dans le cadre (souris, doigt ou stylet)</label><canvas id="sp-c" width="560" height="200" style="width:100%;border:1px dashed var(--mute);border-radius:8px;background:#fff;touch-action:none;cursor:crosshair"></canvas>
        <label class="check"><input type="checkbox" id="sp-ok"> J'ai lu le document et je le signe.</label><div id="sp-m"></div>
        <div class="pied"><button class="btn" id="sp-eff">Effacer</button><span class="grow"></span><button class="btn" data-fermer>Annuler</button><button class="btn p" id="sp-val">Valider la signature</button></div>`);
      const c = $("#sp-c"), x = c.getContext("2d"); let trace = false, vide = true;
      x.lineWidth = 2.6; x.lineCap = "round"; x.lineJoin = "round"; x.strokeStyle = "#111";
      const pos = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * (c.width / r.width), (e.clientY - r.top) * (c.height / r.height)]; };
      c.onpointerdown = (e) => { trace = true; c.setPointerCapture(e.pointerId); x.beginPath(); x.moveTo(...pos(e)); };
      c.onpointermove = (e) => { if (!trace) return; x.lineTo(...pos(e)); x.stroke(); vide = false; };
      c.onpointerup = () => (trace = false);
      $("#sp-eff").onclick = () => { x.clearRect(0, 0, c.width, c.height); vide = true; };
      $$("[data-fermer]", f.corps).forEach((b) => b.addEventListener("click", () => fin(null)));
      $("#sp-val").onclick = () => {
        const nom = $("#sp-nom").value.trim();
        if (!nom) return msg($("#sp-m"), "Indiquez le nom du signataire."); if (vide) return msg($("#sp-m"), "Tracez la signature."); if (!$("#sp-ok").checked) return msg($("#sp-m"), "Cochez la case de confirmation.");
        const img = c.toDataURL("image/png"); f.fermer(); fin({ nom, img });
      };
    });
  }

  // ================================================================ Conformité* (id de page « conformite » conservé)
  PAGES.conformite = async (m) => {
    const D = S.D, rep = { ...(D.diagnostic.reponses || {}) };
    const dessiner = () => {
      const dg = RG.diagnostic(D.asso, rep, D.erp);
      m.innerHTML = `<div class="entete"><div><h2>Conformité*</h2><p class="sub" style="margin:0">Auto-diagnostic des obligations de l'association, d'après vos réponses. Les réponses restent sur cet ordinateur.${D.diagnostic.le ? " Dernier enregistrement : " + new Date(D.diagnostic.le).toLocaleDateString("fr-FR") + "." : ""}</p></div>
        <button class="btn p" id="cf-ok">Enregistrer le diagnostic</button></div>
        <div class="msg info">* Outil d'aide à l'organisation : il signale des points à examiner d'après vos réponses et les textes connus, il ne délivre aucun avis juridique et ne remplace pas un avocat, un expert-comptable ni un bureau de contrôle.</div>
        ${!D.asso.regime ? '<div class="msg info">Indiquez d\'abord le régime de l\'association dans Réglages : les questions en dépendent.</div>' : ""}
        <div class="kpis">${dg.domaines.map((d) => `<a class="kpi ${d.etat === "bad" ? "rouge" : d.etat === "warn" ? "orange" : "vert"}" href="#d-${d.k}" style="text-decoration:none;color:inherit"><small>${esc(d.nom)}</small><b>${d.etat === "ok" ? "Rien à signaler" : d.nbRouge ? d.nbRouge + " point(s) important(s)" : d.nbOrange + " à vérifier"}</b></a>`).join("")}</div>
        ${dg.domaines.map((d) => `<div class="card" id="d-${d.k}" style="margin-top:14px"><h3><span class="feu ${d.etat}"></span> ${esc(d.nom)}</h3>
          ${d.items.map(({ q, r, etat }) => `<div class="q"><div class="row"><span class="feu ${etat}"></span><b class="grow">${esc(q.t)}</b></div>
            ${q.aide ? `<div class="small muted" style="margin:4px 0 0 20px">${esc(q.aide)}</div>` : ""}
            <div style="margin-left:20px">${q.id.startsWith("_") ? `<button class="btn sm" data-go="securite" style="margin-top:6px">Ouvrir Sécurité ERP</button>`
              : q.type === "date" ? `<input type="date" data-q="${q.id}" value="${esc(r)}" style="max-width:200px;margin-top:6px">`
              : `<div class="chips">${[["oui", "Oui"], ["non", "Non"], ["nsp", "Je ne sais pas"], ...(q.na ? [["na", "Non concerné"]] : [])].map(([v, l]) => `<button class="chip ${r === v ? "on" : ""}" data-q="${q.id}" data-v="${v}">${l}</button>`).join("")}</div>`}
            ${etat !== "ok" && etat !== "neu" && q.action ? `<div class="small" style="margin-top:6px">→ ${esc(q.action)}</div>` : ""}</div></div>`).join("")}</div>`).join("")}
        <p class="small muted" style="margin-top:14px">Cet auto-diagnostic aide à ne rien oublier ; il ne remplace pas l'avis d'un avocat ou d'un juriste. Seuils et délais selon les textes en vigueur fin 2026 (loi 1905, loi du 24 août 2021, CGI art. 222 bis, règlement de sécurité ERP).</p>`;
      $$("[data-v]", m).forEach((b) => (b.onclick = () => { rep[b.dataset.q] = b.dataset.v; const y = main().scrollTop; dessiner(); main().scrollTop = y; }));
      $$("input[data-q]", m).forEach((i) => (i.onchange = () => { rep[i.dataset.q] = i.value; const y = main().scrollTop; dessiner(); main().scrollTop = y; }));
      $$("[data-go]", m).forEach((b) => (b.onclick = () => U.aller(b.dataset.go)));
      $("#cf-ok").onclick = async () => { await U.enregistrer("diagnostic", { reponses: rep, le: new Date().toISOString() }, "Auto-diagnostic enregistré"); toast("Diagnostic enregistré"); U.aller("conformite"); };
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
      <div class="poster-grille">${RG.AFFICHES.map((x) => `<div class="poster"><div class="pv vrai" title="${esc(x.t)}"><iframe data-apercu="${x.id}" tabindex="-1" sandbox="" scrolling="no"></iframe></div>
        <div class="ft"><span class="pill ${x.n === "Obligatoire" ? "bad" : "neu"}">${esc(x.n)}</span><button class="btn sm" data-af="${x.id}">PDF</button></div></div>`).join("")}</div>`;
    const valeurs = () => ({ effectif: $("#af-ef").value, permanence: $("#af-pe").value, contact: $("#af-co").value });
    const apercus = () => $$("[data-apercu]", m).forEach((f) => { f.style.transform = `scale(${f.parentElement.clientWidth / 794})`; f.srcdoc = RG.afficheHtml(a, RG.AFFICHES.find((y) => y.id === f.dataset.apercu), valeurs()); });
    apercus(); $$("#af-ef, #af-pe, #af-co", m).forEach((e) => (e.onchange = apercus));
    $$("[data-af]", m).forEach((b) => (b.onclick = () => { const x = RG.AFFICHES.find((y) => y.id === b.dataset.af);
      pdf(RG.afficheHtml(a, x, valeurs()), "Affiche " + x.t, { ranger: { categorie: "09", sous: "Affiches", titre: "Affiche — " + x.t, date: RG.auj() } }); }));
  };
})();
