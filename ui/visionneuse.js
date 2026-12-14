// Visionneuse de vérification : le document s'affiche (PDF : pages et texte sélectionnable ; Word : texte), les mentions trouvées
// sont surlignées, chacune de sa couleur. Pour une mention non trouvée, on sélectionne le passage dans le document et on l'associe
// au point ; « Relancer la vérification » confirme (ou non) que le passage correspond à ce qui est attendu.
import * as pdfjs from "../node_modules/pdfjs-dist/legacy/build/pdf.mjs";

pdfjs.GlobalWorkerOptions.workerSrc = new URL("../node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs", location.href).href;

const U = window.U, K = U.K, RG = window.REGLES, PC = window.PIECES, { $, $$, esc, toast, erreur, S, PAGES } = U;
const COULEURS = ["#f59e0b", "#10b981", "#3b82f6", "#ec4899", "#8b5cf6", "#ef4444", "#14b8a6", "#f97316", "#6366f1", "#84cc16", "#06b6d4", "#d946ef", "#eab308", "#22c55e", "#0ea5e9", "#f43f5e", "#a855f7"];
const fond = (c) => c + "55";
const norm = (s) => String(s || "").replace(/\s+/g, " ").trim().toLowerCase();

PAGES.verifdoc = async (m) => {
  const V = S.VERIFDOC; if (!V) return U.aller("documents");
  const D = await U.rechargerDonnees(), doc = D.documents.find((d) => d.id === V.id); if (!doc) return U.aller("documents");
  const p = PC.PIECES.find((x) => x.id === doc.piece), sit = PC.situation(D), liste = PC.pointsDe(p, sit);
  if (!V.manuel) V.manuel = JSON.parse(JSON.stringify((doc.verif && doc.verif.manuel) || {}));
  const lu = V.lu || (V.lu = await K.texteDocument(doc.id).catch(() => ({ lisible: false, raison: "erreur" })));
  const v = V.v || (V.v = PC.verifier(p, lu, sit, V.manuel));
  const couleur = (t) => COULEURS[liste.findIndex((x) => x[0] === t) % COULEURS.length];

  m.innerHTML = `<div class="entete"><div><a href="#" id="vd-ret">← Documents</a><h2 style="margin-top:6px">Vérification : ${esc(p.t)}</h2>
      <p class="sub" style="margin:0">${esc(doc.titre)} · ${esc(doc.nom)}</p></div>
      <div class="row"><button class="btn p" id="vd-relance">Relancer la vérification</button></div></div>
    <div class="vd-grille"><div class="vd-doc" id="vd-doc"><p class="muted small" style="padding:20px">Affichage du document…</p></div>
    <div class="vd-panneau"><div class="card">
      <p class="small" style="margin-top:0">${v.manque ? `<span class="pill warn">${v.manque} point(s) attendu(s) à revoir</span>` : `<span class="pill ok">Points attendus : tous présents</span>`}
        ${v.main ? ` <span class="pill warn">${v.main} à confirmer par un professionnel</span>` : ""}</p>
      <p class="small muted">Mention non trouvée ? Sélectionnez le passage dans le document (à la souris), puis cliquez « Surligner la sélection » sur le point, et « Relancer la vérification ».</p>
      <div class="lignes">
        <div><span>Date du document (${esc(PC.infoDate(p.id).dl)})</span><span>${doc.date ? `<b>${esc(RG.dateFr(doc.date))}</b>` : v.date ? `<b>${esc(RG.dateFr(v.date))}</b> <span class="small muted">(trouvée)</span>` : '<span class="pill warn">non trouvée</span>'}</span></div>
        <div><span>Échéance</span><span class="small">${esc(PC.echeanceTexte(p, { ...doc, echeance: doc.echeance || v.fin }).t.replace(/^Échéance : /, ""))}</span></div></div>
      <div class="vd-points">${v.points.map((x) => { const [lib, c] = PC.ETATS[x.etat], man = V.manuel[x.t];
        return `<div class="vd-point" data-k="${esc(x.t)}"><span class="vd-pastille" style="background:${couleur(x.t)}"></span><div class="grow">
          <b>${esc(x.t)}</b> <span class="pill ${x.obl ? "bad" : "neu"}">${x.obl ? "Attendu" : "Conseillé"}</span><br><span class="pill ${c}">${esc(lib)}</span>
          ${man && man.texte ? `<br><span class="small muted">« ${esc(man.texte.length > 140 ? man.texte.slice(0, 140) + "…" : man.texte)} »</span>` : ""}
          ${x.etat === "non" ? `<br><span class="small">Le passage ne contient pas ce qui est attendu. ${esc(x.aide || "")}</span>` : x.etat !== "auto" && x.aide ? `<br><span class="small muted">${esc(x.aide)}</span>` : ""}
          <div class="row" style="margin-top:6px;flex-wrap:wrap">
            ${x.etat === "auto" || (man && man.texte) ? `<button class="btn sm" data-voir="${esc(x.t)}">Voir</button>` : ""}
            ${x.etat !== "auto" ? `<button class="btn sm ${man ? "" : "p"}" data-surl="${esc(x.t)}">${man ? "Remplacer par la sélection" : "Surligner la sélection"}</button>` : ""}
            ${man ? `<button class="btn sm" data-retire="${esc(x.t)}">Retirer</button>` : ""}
            ${x.etat === "non" || (x.etat === "absent" && !lu.lisible) ? `<button class="btn sm" data-force="${esc(x.t)}">Valider quand même</button>` : ""}
          </div></div></div>`; }).join("")}</div>
      <p class="small muted" style="margin-top:12px">⚖️ ${esc(PC.RESERVE)} « Validé à la main » et « formulation différente » restent à confirmer par un professionnel.</p>
    </div></div></div>`;

  $("#vd-ret").onclick = (e) => { e.preventDefault(); S.VERIFDOC = null; U.aller("documents"); };
  const changer = () => { V.v = null; U.aller("verifdoc"); };
  $("#vd-relance").onclick = async () => {
    const nv = PC.verifier(p, lu, sit, V.manuel), maj = { verif: nv };
    if (!doc.date && nv.date) maj.date = nv.date;
    if (!doc.echeance) { const ech = nv.fin || PC.echeanceAuto(p, maj.date || doc.date); if (ech) maj.echeance = ech; }
    await K.modifierDocument(doc.id, maj); V.v = nv;
    toast(nv.manque ? `${nv.manque} point(s) attendu(s) encore à revoir` : nv.main ? `Tout est présent ; ${nv.main} point(s) à confirmer par un professionnel` : "Vérification : tous les points attendus sont présents");
    U.aller("verifdoc");
  };
  $$("[data-surl]", m).forEach((b) => (b.onclick = () => {
    const sel = window.getSelection(), texte = sel ? sel.toString().replace(/\s+/g, " ").trim() : "";
    const zone = $("#vd-doc");
    if (!texte || !zone.contains(sel.anchorNode)) return toast("Sélectionnez d'abord le passage dans le document, à la souris.");
    const pg = sel.anchorNode.parentElement && sel.anchorNode.parentElement.closest("[data-page]");
    V.manuel[b.dataset.surl] = { texte: texte.slice(0, 2000), page: pg ? Number(pg.dataset.page) : 0 };
    sel.removeAllRanges(); toast("Passage associé. Cliquez « Relancer la vérification » pour le confirmer."); changer();
  }));
  $$("[data-retire]", m).forEach((b) => (b.onclick = () => { delete V.manuel[b.dataset.retire]; changer(); }));
  $$("[data-force]", m).forEach((b) => (b.onclick = () => { const k = b.dataset.force; V.manuel[k] = { ...(V.manuel[k] || { texte: "" }), force: true }; changer(); }));
  $$("[data-voir]", m).forEach((b) => (b.onclick = () => { const e = $(`[data-hl="${CSS.escape(b.dataset.voir)}"]`, m); if (e) { e.scrollIntoView({ block: "center", behavior: "smooth" }); e.classList.add("vd-clic"); setTimeout(() => e.classList.remove("vd-clic"), 1400); } else toast("Passage non affiché dans le document."); }));

  // Ce qu'il faut surligner : premier passage trouvé pour chaque motif des points trouvés, et passages choisis à la main
  const cibles = (plein) => {
    const r = [];
    for (const x of liste) {
      const pt = v.points.find((y) => y.t === x[0]); if (!pt) continue;
      if (pt.etat === "auto" && x[1]) for (const re of x[1]) { const mm = new RegExp(re.source, re.flags.replace("g", "")).exec(plein); if (mm) r.push({ k: x[0], a: mm.index, b: mm.index + mm[0].length }); }
      if (pt.etat === "auto" && x[1] === null && (doc.date || v.date)) {
        const d = doc.date || v.date, L = PC.dates(plein).filter((y) => y.d === d); if (L.length) { const fin = plein.slice(L[0].i).search(/\d{4}/); r.push({ k: x[0], a: L[0].i, b: L[0].i + fin + 4 }); }
      }
      const man = V.manuel[x[0]];
      if (man && man.texte) { const i = norm(plein).indexOf(norm(man.texte)); if (i >= 0) r.push({ k: x[0], a: i, b: i + norm(man.texte).length, n: true }); }
    }
    return r;
  };

  const zone = $("#vd-doc");
  try {
    if (doc.ext === "pdf") await afficherPdf(zone, doc, cibles, couleur, lu.lisible);
    else if (lu.lisible) afficherTexte(zone, lu.texte, cibles, couleur);
    else zone.innerHTML = `<p class="small" style="padding:20px"><span class="pill warn">Aperçu impossible</span> Ce format ne s'affiche pas ici (photo, Excel…). Ouvrez-le avec « Ouvrir » et utilisez « Valider quand même » si la mention y figure ; mieux : ajoutez-le en PDF ou Word.</p>`;
  } catch (e) { zone.innerHTML = `<p class="small" style="padding:20px">Le document n'a pas pu être affiché : ${esc(e.message)}</p>`; }
};

// Texte (Word, texte) : paragraphes avec <mark> sur les passages
function afficherTexte(zone, texte, cibles, couleur) {
  const plein = texte.replace(/\s+/g, " ").trim(), C = cibles(plein).sort((x, y) => x.a - y.a), parts = []; let i = 0;
  for (const c of C) { if (c.a < i) continue; parts.push(esc(plein.slice(i, c.a)), `<mark data-hl="${esc(c.k)}" style="background:${fond(couleur(c.k))};outline:2px solid ${couleur(c.k)}">${esc(plein.slice(c.a, c.b))}</mark>`); i = c.b; }
  parts.push(esc(plein.slice(i)));
  zone.innerHTML = `<div class="vd-page vd-texte" data-page="1">${parts.join("")}</div>`;
}

// PDF : chaque page dessinée, avec sa couche de texte sélectionnable ; les morceaux de texte qui couvrent un passage sont surlignés
async function afficherPdf(zone, doc, cibles, couleur, lisible) {
  const octets = await K.contenuDocument(doc.id);
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(octets), isEvalSupported: false, disableFontFace: false, useSystemFonts: true }).promise;
  zone.innerHTML = lisible ? "" : '<p class="small" style="padding:12px"><span class="pill warn">Document scanné</span> Pas de texte à surligner : vérifiez à l\'œil et utilisez « Valider quand même » pour les mentions présentes.</p>';
  const largeur = Math.max(400, zone.clientWidth - 30), morceaux = []; let plein = "", yPrec = null;
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n), base = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: largeur / base.width });
    const bloc = document.createElement("div"); bloc.className = "vd-page"; bloc.dataset.page = n; bloc.style.width = vp.width + "px"; bloc.style.height = vp.height + "px";
    const cv = document.createElement("canvas"), r = window.devicePixelRatio || 1; cv.width = vp.width * r; cv.height = vp.height * r; cv.style.width = vp.width + "px"; cv.style.height = vp.height + "px";
    const couche = document.createElement("div"); couche.className = "textLayer"; couche.style.setProperty("--scale-factor", vp.scale);
    bloc.append(cv, couche); zone.append(bloc);
    await page.render({ canvasContext: cv.getContext("2d"), viewport: vp, transform: r !== 1 ? [r, 0, 0, r, 0, 0] : null }).promise;
    if (!lisible) continue;
    const contenu = await page.getTextContent(), tl = new pdfjs.TextLayer({ textContentSource: contenu, container: couche, viewport: vp });
    await tl.render();
    // Même assemblage du texte que pour la vérification : retour à la ligne quand la ligne change
    const items = contenu.items.filter((it) => "str" in it), divs = tl.textDivs;
    items.forEach((it, k) => { const ny = it.transform ? Math.round(it.transform[5]) : null; if (yPrec !== null && ny !== yPrec) plein += " "; yPrec = ny;
      const a = plein.length; plein += it.str; if (it.hasEOL) plein += " "; if (divs[k]) morceaux.push({ a, b: a + it.str.length, div: divs[k] }); });
    plein += " "; yPrec = null;
  }
  const pleinN = plein.replace(/\s/g, " ");
  for (const c of cibles(pleinN)) {
    // les passages manuels sont cherchés dans le texte « normalisé » (espaces simples) : position approchée, convertie ici
    let a = c.a, b = c.b;
    if (c.n) { const pos = indexNormalise(pleinN, c.a, c.b); if (!pos) continue; [a, b] = pos; }
    let premier = true;
    for (const mo of morceaux) if (mo.b > a && mo.a < b) { mo.div.classList.add("vd-hl"); mo.div.style.background = fond(couleur(c.k)); mo.div.style.boxShadow = `0 0 0 1px ${couleur(c.k)}`; if (premier) { mo.div.dataset.hl = c.k; premier = false; } }
  }
}
// Position dans le texte brut d'un passage repéré dans le texte aux espaces simplifiés
function indexNormalise(brut, a, b) {
  const map = []; let prevEsp = true;
  for (let i = 0; i < brut.length; i++) { const esp = /\s/.test(brut[i]); if (esp && prevEsp) continue; map.push(i); prevEsp = esp; }
  // norm() retire aussi l'espace de tête : décalage si le texte commence par des espaces (déjà ignorés ci-dessus)
  return map[a] !== undefined ? [map[a], (map[Math.min(b, map.length) - 1] ?? map[a]) + 1] : null;
}
