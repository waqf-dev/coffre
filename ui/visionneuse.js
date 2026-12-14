// Visionneuse de vérification : le document s'affiche (PDF : pages et texte sélectionnable ; Word : texte) et les mentions
// trouvées y sont surlignées, d'une couleur par point. On peut tout corriger à la main :
//  - sélectionner un passage à la souris → une fenêtre propose de l'associer à un ou plusieurs points → enregistré aussitôt,
//    et le logiciel dit pour chaque point si le passage contient bien ce qui est attendu ;
//  - un point « trouvé » à tort peut être écarté (« Pas dans le document ») ou rattaché à un autre passage.
// Les passages sont enregistrés par leur position exacte dans le texte du document (ancre a–b), plus leur texte.
import * as pdfjs from "../node_modules/pdfjs-dist/legacy/build/pdf.mjs";

pdfjs.GlobalWorkerOptions.workerSrc = new URL("../node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs", location.href).href;

const U = window.U, K = U.K, RG = window.REGLES, PC = window.PIECES, { $, $$, esc, toast, erreur, S, PAGES } = U;
const COULEURS = ["#f59e0b", "#10b981", "#3b82f6", "#ec4899", "#8b5cf6", "#ef4444", "#14b8a6", "#f97316", "#6366f1", "#84cc16", "#06b6d4", "#d946ef", "#eab308", "#22c55e", "#0ea5e9", "#f43f5e", "#a855f7"];
const fond = (c) => c + "55";
const norm = (s) => String(s || "").replace(/\s+/g, " ").trim().toLowerCase();
const court = (s, n = 140) => (s.length > n ? s.slice(0, n) + "…" : s);

PAGES.verifdoc = async (m) => {
  const V = S.VERIFDOC; if (!V) return U.aller("documents");
  const D = await U.rechargerDonnees(), doc = D.documents.find((d) => d.id === V.id); if (!doc) return U.aller("documents");
  const p = PC.PIECES.find((x) => x.id === doc.piece), sit = PC.situation(D), liste = PC.pointsDe(p, sit);
  V.manuel = JSON.parse(JSON.stringify((doc.verif && doc.verif.manuel) || {}));
  if (V.cible && !PC.pointsDe(p, sit).some((x) => x[0] === V.cible)) V.cible = null;
  const lu = V.lu || (V.lu = await K.texteDocument(doc.id).catch(() => ({ lisible: false, raison: "erreur" })));
  const v = PC.verifier(p, lu, sit, V.manuel);
  const couleur = (t) => COULEURS[liste.findIndex((x) => x[0] === t) % COULEURS.length];

  m.innerHTML = `<div class="entete"><div><a href="#" id="vd-ret">← Documents</a><h2 style="margin-top:6px">Vérification : ${esc(p.t)}</h2>
      <p class="sub" style="margin:0">${esc(doc.titre)} · ${esc(doc.nom)}</p></div>
      <div class="row">${Object.keys(V.manuel).length ? '<button class="btn" id="vd-raz" title="Efface toutes vos corrections sur ce document">Réinitialiser mes corrections</button>' : ""}<button class="btn" id="vd-relance" title="Vos corrections sont conservées">Revérifier le document</button></div></div>
    ${V.cible ? `<div class="vd-bandeau"><span class="vd-pastille" style="background:${couleur(V.cible)}"></span><span class="grow"><b>${esc(V.cible)}</b> : sélectionnez dans le document le bon passage (glisser la souris sur le texte), puis « Enregistrer ».</span><button class="btn sm" id="vd-cible-non">Annuler</button></div>` : ""}
    <div class="vd-grille"><div class="vd-doc" id="vd-doc"><p class="muted small" style="padding:20px">Affichage du document…</p></div>
    <div class="vd-panneau" id="vd-panneau"><div class="card">
      <p class="small" style="margin-top:0">${v.manque ? `<span class="pill warn">${v.manque} point(s) attendu(s) à revoir</span>` : `<span class="pill ok">Points attendus : tous présents</span>`}
        ${v.main ? ` <span class="pill warn">${v.main} à confirmer par un professionnel</span>` : ""}</p>
      <p class="small muted">Pour corriger : <b>sélectionnez un passage dans le document</b> à la souris, puis cochez le ou les points qu'il concerne.
        C'est enregistré aussitôt, et le logiciel indique si le passage contient bien ce qui est attendu.</p>
      <div class="lignes">
        <div><span>Date du document (${esc(PC.infoDate(p.id).dl)})</span><span>${doc.date ? `<b>${esc(RG.dateFr(doc.date))}</b>` : v.date ? `<b>${esc(RG.dateFr(v.date))}</b> <span class="small muted">(trouvée)</span>` : '<span class="pill warn">non trouvée</span>'}</span></div>
        <div><span>Échéance</span><span class="small">${esc(PC.echeanceTexte(p, { ...doc, echeance: doc.echeance || v.fin }).t.replace(/^Échéance : /, ""))}</span></div></div>
      <div class="vd-points">${v.points.map((x) => { const [lib, c] = PC.ETATS[x.etat], man = V.manuel[x.t] || {};
        return `<div class="vd-point" data-k="${esc(x.t)}"><span class="vd-pastille" style="background:${couleur(x.t)}"></span><div class="grow">
          <b>${esc(x.t)}</b> <span class="pill ${x.obl ? "bad" : "neu"}">${x.obl ? "Attendu" : "Conseillé"}</span><br><span class="pill ${c}">${esc(lib)}</span>
          ${man.texte ? `<br><span class="small muted">Votre passage : « ${esc(court(man.texte))} »</span>` : ""}
          ${x.etat === "non" ? `<br><span class="small">Ce passage ne contient pas ce qui est attendu. ${esc(x.aide || "")}</span>` : x.etat !== "auto" && x.aide ? `<br><span class="small muted">${esc(x.aide)}</span>` : ""}
          <div class="row" style="margin-top:6px;flex-wrap:wrap">
            ${x.etat !== "rejete" && x.etat !== "absent" ? `<button class="btn sm" data-voir="${esc(x.t)}">Voir</button>` : ""}
            <button class="btn sm ${V.cible === x.t ? "p" : ""}" data-corr="${esc(x.t)}" title="Sélectionner dans le document le passage qui correspond à ce point">${x.etat === "absent" || x.etat === "rejete" ? "Indiquer le passage" : "Corriger l'emplacement"}</button>
            ${["auto", "manuel", "souple", "force"].includes(x.etat) ? `<button class="btn sm" data-rejete="${esc(x.t)}" title="La mention n'est pas réellement dans le document">Pas dans le document</button>` : ""}
            ${man.texte || man.rejete || man.force ? `<button class="btn sm" data-retire="${esc(x.t)}">${man.rejete ? "Annuler" : "Annuler ma correction"}</button>` : ""}
            ${x.etat === "non" || (x.etat === "absent" && !lu.lisible) ? `<button class="btn sm" data-force="${esc(x.t)}">Valider quand même</button>` : ""}
          </div></div></div>`; }).join("")}</div>
      <p class="small muted" style="margin-top:12px">⚖️ ${esc(PC.RESERVE)} « Validé à la main » et « formulation différente » restent à confirmer par un professionnel.</p>
    </div></div></div>`;

  // Enregistre les corrections et le nouveau résultat, puis réaffiche (à la même position dans le document)
  const enregistrer = async (message) => {
    const nv = PC.verifier(p, lu, sit, V.manuel), maj = { verif: nv };
    if (nv.date && (!doc.date || nv.dateMain)) maj.date = nv.date;
    if (!doc.echeance || nv.dateMain) { const ech = nv.fin || PC.echeanceAuto(p, maj.date || doc.date); if (ech) maj.echeance = ech; }
    await K.modifierDocument(doc.id, maj);
    V.scroll = $("#vd-doc").scrollTop; V.scrollP = $("#vd-panneau").scrollTop;
    toast(message ? message(nv) : nv.manque ? `${nv.manque} point(s) attendu(s) à revoir` : "Tous les points attendus sont présents");
    U.aller("verifdoc");
  };
  const etatDe = (nv, k) => PC.ETATS[nv.points.find((y) => y.t === k).etat][0];

  $("#vd-ret").onclick = (e) => { e.preventDefault(); S.VERIFDOC = null; U.aller("documents"); };
  $("#vd-relance").onclick = () => enregistrer((nv) => (nv.manque ? `${nv.manque} point(s) attendu(s) à revoir` : "Tous les points attendus sont présents") + (Object.keys(V.manuel).length ? " (vos corrections sont conservées)" : "")).catch(erreur);
  if ($("#vd-raz")) $("#vd-raz").onclick = (e) => {
    const b = e.currentTarget;
    if (!b.dataset.sur) { b.dataset.sur = 1; b.textContent = "Confirmer : tout effacer ?"; b.classList.add("p"); setTimeout(() => { if (b.isConnected) { delete b.dataset.sur; b.textContent = "Réinitialiser mes corrections"; b.classList.remove("p"); } }, 4000); return; }
    V.manuel = {}; V.cible = null; enregistrer(() => "Corrections effacées : résultat de la vérification automatique").catch(erreur);
  };
  if ($("#vd-cible-non")) $("#vd-cible-non").onclick = () => { V.cible = null; U.aller("verifdoc"); };
  $$("[data-corr]", m).forEach((b) => (b.onclick = () => { V.cible = b.dataset.corr; V.scroll = $("#vd-doc").scrollTop; V.scrollP = $("#vd-panneau").scrollTop; U.aller("verifdoc"); }));
  $$("[data-retire]", m).forEach((b) => (b.onclick = () => { delete V.manuel[b.dataset.retire]; enregistrer().catch(erreur); }));
  $$("[data-rejete]", m).forEach((b) => (b.onclick = () => { V.manuel[b.dataset.rejete] = { rejete: true }; enregistrer(() => "Point écarté : compté comme absent du document").catch(erreur); }));
  $$("[data-force]", m).forEach((b) => (b.onclick = () => { const k = b.dataset.force; V.manuel[k] = { ...(V.manuel[k] || {}), force: true }; enregistrer(() => "Point validé à la main (à confirmer par un professionnel)").catch(erreur); }));
  $$("[data-voir]", m).forEach((b) => (b.onclick = () => {
    const e = $$("[data-hl]", m).find((x) => x.dataset.hl.split("|").includes(b.dataset.voir));
    if (!e) return toast("Passage non repéré dans l'affichage du document.");
    e.scrollIntoView({ block: "center", behavior: "smooth" }); e.classList.add("vd-clic"); setTimeout(() => e.classList.remove("vd-clic"), 1400);
  }));

  // Passages à surligner : ceux corrigés à la main (position enregistrée) et, sinon, ce que le logiciel a trouvé
  const cibles = (plein) => {
    const r = [];
    for (const x of liste) {
      const k = x[0], pt = v.points.find((y) => y.t === k), man = V.manuel[k] || {}; if (!pt || pt.etat === "rejete") continue;
      if (man.texte) {
        let a = -1, b = -1;
        if (man.ancre && norm(plein.slice(man.ancre.a, man.ancre.b)) === norm(man.texte)) [a, b] = [man.ancre.a, man.ancre.b];
        else { const pos = chercher(plein, man.texte); if (pos) [a, b] = pos; }
        if (a >= 0) r.push({ k, a, b });
        continue;
      }
      if (pt.etat !== "auto") continue;
      if (x[1]) for (const re of x[1]) { const mm = new RegExp(re.source, re.flags.replace("g", "")).exec(plein); if (mm) r.push({ k, a: mm.index, b: mm.index + mm[0].length }); }
      else if (doc.date || v.date) { const d = doc.date || v.date, L = PC.dates(plein).filter((y) => y.d === d); if (L.length) { const f = plein.slice(L[0].i).search(/\d{4}/); r.push({ k, a: L[0].i, b: L[0].i + f + 4 }); } }
    }
    return r;
  };

  const zone = $("#vd-doc");
  let vue = null;
  try {
    if (doc.ext === "pdf") vue = await afficherPdf(zone, doc, cibles, couleur, lu.lisible);
    else if (lu.lisible) vue = afficherTexte(zone, lu.texte, cibles, couleur);
    else zone.innerHTML = `<p class="small" style="padding:20px"><span class="pill warn">Aperçu impossible</span> Ce format ne s'affiche pas ici (photo, Excel…). Ouvrez-le avec « Ouvrir » et utilisez « Valider quand même » si la mention y figure ; mieux : ajoutez-le en PDF ou Word.</p>`;
  } catch (e) { zone.innerHTML = `<p class="small" style="padding:20px">Le document n'a pas pu être affiché : ${esc(e.message)}</p>`; }
  if (V.scroll) zone.scrollTop = V.scroll; if (V.scrollP) $("#vd-panneau").scrollTop = V.scrollP;
  if (!vue) return;

  // Sélection d'un passage : fenêtre pour l'associer à un ou plusieurs points
  const relache = (e) => setTimeout(() => {
    const sel = window.getSelection(); if (!sel || sel.isCollapsed || !sel.rangeCount) return;
    const ancre = vue.ancre(sel.getRangeAt(0)); if (!ancre || ancre.b - ancre.a < 2) return;
    proposer(e.clientX, e.clientY, ancre);
  }, 10);
  if (vue.pdf) vue.relache = relache; else zone.onmouseup = relache;
  function proposer(x, y, ancre) {
    $("#vd-assoc")?.remove();
    const texte = vue.plein.slice(ancre.a, ancre.b).replace(/\s+/g, " ").trim();
    const f = document.createElement("div"); f.id = "vd-assoc"; f.className = "vd-assoc card";
    f.innerHTML = `<b>Ce passage concerne :</b><p class="small muted" style="margin:4px 0 8px">« ${esc(court(texte, 120))} »</p>
      <div class="vd-assoc-liste">${v.points.map((pt) => `<label class="vd-assoc-l"><input type="checkbox" value="${esc(pt.t)}" ${V.cible === pt.t ? "checked" : ""}> <span class="vd-pastille" style="background:${couleur(pt.t)}"></span> <span>${esc(pt.t)} <span class="small muted">(${esc(PC.ETATS[pt.etat][0].toLowerCase())})</span></span></label>`).join("")}</div>
      <div class="row" style="margin-top:10px;justify-content:flex-end"><button class="btn sm" id="vd-as-non">Annuler</button><button class="btn sm p" id="vd-as-ok">Enregistrer</button></div>`;
    document.body.append(f);
    const w = f.offsetWidth, h = f.offsetHeight;
    f.style.left = Math.max(8, Math.min(x + 12, innerWidth - w - 8)) + "px"; f.style.top = Math.max(8, Math.min(y + 12, innerHeight - h - 8)) + "px";
    const fermer = () => { f.remove(); document.removeEventListener("mousedown", dehors, true); };
    const dehors = (e) => { if (!f.contains(e.target)) fermer(); };
    setTimeout(() => document.addEventListener("mousedown", dehors, true), 0);
    $("#vd-as-non", f).onclick = fermer;
    $("#vd-as-ok", f).onclick = () => {
      const ks = $$("input:checked", f).map((c) => c.value); if (!ks.length) return toast("Cochez au moins un point.");
      for (const k of ks) V.manuel[k] = { texte: texte.slice(0, 3000), ancre };
      V.cible = null; fermer(); window.getSelection().removeAllRanges();
      enregistrer((nv) => ks.map((k) => `${k} : ${etatDe(nv, k).replace(/^Surligné : /, "")}`).join(" · ")).catch(erreur);
    };
  }
};

// Retrouve un passage dans le texte malgré des espaces différents → [a, b] dans le texte d'origine
function chercher(plein, texte) {
  const map = [], n = []; let esp = true;
  for (let i = 0; i < plein.length; i++) { const e = /\s/.test(plein[i]); if (e && esp) continue; map.push(i); n.push(e ? " " : plein[i].toLowerCase()); esp = e; }
  const i = n.join("").indexOf(norm(texte)); if (i < 0) return null;
  return [map[i], map[i + norm(texte).length - 1] + 1];
}

// Couleurs d'un élément couvert par un ou plusieurs points (rayures si plusieurs)
function peindre(el, ks, couleur) {
  const cs = ks.map(couleur);
  el.style.background = cs.length > 1 ? `repeating-linear-gradient(135deg, ${cs.map((c, i) => `${fond(c)} ${i * 8}px ${(i + 1) * 8}px`).join(", ")})` : fond(cs[0]);
  el.style.boxShadow = `0 0 0 1px ${cs[0]}`; el.classList.add("vd-hl");
}

// Texte (Word, texte) : le texte découpé aux bords des passages ; chaque morceau surligné porte les points qui le couvrent
function afficherTexte(zone, texte, cibles, couleur) {
  const plein = texte.replace(/\s+/g, " ").trim(), C = cibles(plein), bornes = new Set([0, plein.length]);
  C.forEach((c) => { bornes.add(c.a); bornes.add(c.b); });
  const B = [...bornes].sort((x, y) => x - y), page = document.createElement("div");
  page.className = "vd-page vd-texte"; page.dataset.page = 1;
  for (let i = 0; i < B.length - 1; i++) {
    const s = plein.slice(B[i], B[i + 1]), ks = [...new Set(C.filter((c) => c.a <= B[i] && c.b >= B[i + 1]).map((c) => c.k))];
    if (!ks.length) { page.append(s); continue; }
    const mk = document.createElement("mark"); mk.textContent = s; mk.dataset.hl = ks.join("|"); peindre(mk, ks, couleur); page.append(mk);
  }
  zone.innerHTML = ""; zone.append(page);
  return {
    plein,
    ancre(r) { if (!page.contains(r.commonAncestorContainer)) return null; const avant = document.createRange(); avant.setStart(page, 0); avant.setEnd(r.startContainer, r.startOffset); const a = avant.toString().length; return { a, b: a + r.toString().length }; },
  };
}

let enCours = null;
// Sélection à la souris dans les pages PDF. La sélection du navigateur sur la couche de texte de pdf.js est capricieuse
// (départ dans la marge, passage entre deux lignes : rien ne se sélectionne ou tout saute au début de la page).
// Le logiciel la calcule donc lui-même : à chaque mouvement, la lettre la plus proche du pointeur (même ligne d'abord),
// puis la sélection est posée par programme (setBaseAndExtent) : elle s'affiche et se lit comme une sélection normale.
let actif = null;
let ecoute = false;
function ecouterSouris() {
  if (ecoute) return; ecoute = true;
  let attente = false;
  document.addEventListener("mousemove", (e) => {
    if (!actif || !actif.depart || !(e.buttons & 1) || attente) return;
    attente = true; const x = e.clientX, y = e.clientY;
    requestAnimationFrame(() => { attente = false; if (!actif || !actif.depart) return; const q = actif.posA(x, y); if (q) window.getSelection().setBaseAndExtent(actif.depart[0], actif.depart[1], q[0], q[1]); });
  });
  document.addEventListener("mouseup", (e) => {
    if (!actif || !actif.depart) return;
    const q = actif.posA(e.clientX, e.clientY); if (q) window.getSelection().setBaseAndExtent(actif.depart[0], actif.depart[1], q[0], q[1]);
    actif.depart = null; if (actif.vue.relache) actif.vue.relache(e);
  });
}
function activerSelection(zone, morceaux, vue) {
  // Position (nœud de texte, décalage) de la lettre la plus proche du point (x, y)
  const posA = (x, y) => {
    const cr = document.caretRangeFromPoint && document.caretRangeFromPoint(x, y);
    if (cr && cr.startContainer.nodeType === 3 && cr.startContainer.parentElement && cr.startContainer.parentElement.dataset.m !== undefined && zone.contains(cr.startContainer)) return [cr.startContainer, cr.startOffset];
    let best = null, bd = Infinity;
    for (const mo of morceaux) {
      const n = mo.div.firstChild; if (!n || n.nodeType !== 3) continue;
      const r = mo.div.getBoundingClientRect(); if (!r.width) continue;
      const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0, dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
      const d = dy * 1000 + dx; if (d < bd) { bd = d; best = { n, r }; }
    }
    if (!best) return null;
    const len = best.n.length, off = x <= best.r.left ? 0 : x >= best.r.right ? len : Math.round(((x - best.r.left) / best.r.width) * len);
    return [best.n, Math.max(0, Math.min(len, off))];
  };
  actif = { zone, posA, vue, depart: null }; ecouterSouris();
  zone.addEventListener("mousedown", (e) => {
    if (e.button !== 0 || !e.target.closest(".vd-page") || e.detail > 1) return;
    const p = posA(e.clientX, e.clientY); if (!p) return;
    e.preventDefault(); actif.depart = p; window.getSelection().collapse(p[0], p[1]);
  });
  // Double-clic : le mot sous le pointeur
  zone.addEventListener("dblclick", (e) => {
    const p = posA(e.clientX, e.clientY); if (!p) return;
    const s = p[0].data; let a = p[1], b = p[1]; const L = /[\p{L}\p{N}'’-]/u;
    while (a > 0 && L.test(s[a - 1])) a--; while (b < s.length && L.test(s[b])) b++;
    if (b > a) { window.getSelection().setBaseAndExtent(p[0], a, p[0], b); if (vue.relache) vue.relache(e); }
  });
}
// PDF : chaque page dessinée, avec sa couche de texte sélectionnable (pdf.js) ; on surligne les morceaux qui couvrent un passage
async function afficherPdf(zone, doc, cibles, couleur, lisible) {
  const octets = await K.contenuDocument(doc.id);
  // Un seul affichage à la fois : un nouvel affichage arrête le précédent (clics rapides, réaffichage après enregistrement)
  if (enCours) enCours.destroy().catch(() => {});
  const tache = (enCours = pdfjs.getDocument({ data: new Uint8Array(octets), isEvalSupported: false, useSystemFonts: true }));
  const pdf = await tache.promise;
  zone.innerHTML = lisible ? "" : '<p class="small" style="padding:12px"><span class="pill warn">Document scanné</span> Pas de texte à sélectionner : vérifiez à l\'œil et utilisez « Valider quand même » pour les mentions présentes.</p>';
  const largeur = Math.max(400, zone.clientWidth - 30), morceaux = []; let plein = "", yPrec = null;
  for (let n = 1; n <= pdf.numPages; n++) {
    if (enCours !== tache || !zone.isConnected) throw new Error("affichage remplacé");
    const page = await pdf.getPage(n), base = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: largeur / base.width });
    const bloc = document.createElement("div"); bloc.className = "vd-page"; bloc.dataset.page = n; bloc.style.width = vp.width + "px"; bloc.style.height = vp.height + "px";
    const cv = document.createElement("canvas"), r = window.devicePixelRatio || 1; cv.width = vp.width * r; cv.height = vp.height * r; cv.style.width = vp.width + "px"; cv.style.height = vp.height + "px";
    const couche = document.createElement("div"); couche.className = "textLayer"; couche.style.setProperty("--scale-factor", vp.scale);
    bloc.append(cv, couche); zone.append(bloc);
    await page.render({ canvasContext: cv.getContext("2d"), viewport: vp, transform: r !== 1 ? [r, 0, 0, r, 0, 0] : null }).promise;
    if (!lisible) continue;
    const contenu = await page.getTextContent(), tl = new pdfjs.TextLayer({ textContentSource: contenu, container: couche, viewport: vp });
    await tl.render();
    // Même assemblage du texte que pour la vérification : une espace quand la ligne change
    const items = contenu.items.filter((it) => "str" in it), divs = tl.textDivs;
    items.forEach((it, k) => {
      const ny = it.transform ? Math.round(it.transform[5]) : null; if (yPrec !== null && ny !== yPrec) plein += " "; yPrec = ny;
      const a = plein.length; plein += it.str; if (it.hasEOL) plein += " ";
      if (divs[k]) { divs[k].dataset.m = morceaux.length; morceaux.push({ a, b: a + it.str.length, div: divs[k] }); }
    });
    plein += " "; yPrec = null;
  }
  plein = plein.replace(/\s/g, " ");
  const parDiv = new Map();
  for (const c of cibles(plein)) for (const mo of morceaux) if (mo.b > c.a && mo.a < c.b) { const l = parDiv.get(mo.div) || []; if (!l.includes(c.k)) l.push(c.k); parDiv.set(mo.div, l); }
  for (const [div, ks] of parDiv) { div.dataset.hl = ks.join("|"); peindre(div, ks, couleur); }
  const vue = {
    pdf: true,
    plein,
    // Position de la sélection dans le texte : premier et dernier morceau sélectionnés, et décalage dans chacun
    ancre(r) {
      const sel = morceaux.filter((mo) => r.intersectsNode(mo.div)); if (!sel.length) return null;
      const premier = sel[0], dernier = sel[sel.length - 1];
      const a = premier.a + (premier.div.contains(r.startContainer) ? r.startOffset : 0);
      const b = dernier.div.contains(r.endContainer) ? dernier.a + r.endOffset : dernier.b;
      return b > a ? { a, b } : null;
    },
  };
  if (lisible) activerSelection(zone, morceaux, vue);
  return vue;
}
