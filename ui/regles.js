// Règles métier : diagnostic de conformité, effectif et catégorie ERP, contrôles périodiques, modèles d'actes et d'affiches.
// Les règles citent leur base ; celles marquées « à faire valider » doivent être confirmées par un juriste avant diffusion.
(function () {
  "use strict";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const auj = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const dateFr = (d) => (d ? new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "……………");
  const ajoutMois = (d, m) => { if (!d) return ""; const x = new Date(d + "T12:00:00"); x.setMonth(x.getMonth() + Number(m)); return x.toISOString().slice(0, 10); };
  const joursAvant = (d) => (d ? Math.round((new Date(d + "T12:00:00") - new Date(auj() + "T12:00:00")) / 864e5) : null);
  const moisDepuis = (d) => (d ? (Date.now() - new Date(d + "T12:00:00")) / (30.44 * 864e5) : null);

  // ---------------------------------------------------------------- ERP (type V : lieux de culte)
  // Effectif : 1 par place assise, 1 par 0,50 m de banc, 2 personnes par m² de surface réservée aux fidèles sans sièges.
  // 1er groupe si : sous-sol ≥ 100, étages ≥ 200, ou total ≥ 300 → catégorie 4 (≤ 300), 3 (301-700), 2 (701-1500), 1 (> 1500). Sinon 5e catégorie.
  function effectifNiveau(n) { return (Number(n.places) || 0) + Math.floor((Number(n.bancs) || 0) / 0.5) + Math.floor((Number(n.surface) || 0) * 2); }
  function categorieERP(niveaux) {
    const e = (niveaux || []).map((n) => ({ ...n, effectif: effectifNiveau(n) }));
    const total = e.reduce((s, n) => s + n.effectif, 0);
    const ss = e.filter((n) => n.position === "sous-sol").reduce((s, n) => s + n.effectif, 0), et = e.filter((n) => n.position === "etage").reduce((s, n) => s + n.effectif, 0);
    const premier = ss >= 100 || et >= 200 || total >= 300;
    const cat = !premier ? 5 : total > 1500 ? 1 : total > 700 ? 2 : total > 300 ? 3 : 4;
    const raison = !premier ? "moins de 300 personnes au total, moins de 100 en sous-sol et moins de 200 en étage"
      : ss >= 100 && total < 300 ? "100 personnes ou plus en sous-sol" : et >= 200 && total < 300 ? "200 personnes ou plus en étage" : `${total} personnes au total`;
    return { niveaux: e, total, cat, premier, raison };
  }
  // Périodicités usuelles (en mois) ; à ajuster selon l'établissement et le dernier rapport de la commission.
  const CONTROLES = [
    { cle: "commission", nom: "Visite de la commission de sécurité", periodicite: 60, si: (c) => c <= 4, aide: "Établissements de type V des catégories 1 à 4 : visite périodique (tous les 5 ans)." },
    { cle: "extincteurs", nom: "Extincteurs", periodicite: 12, aide: "Vérification annuelle par une entreprise." },
    { cle: "electricite", nom: "Installations électriques", periodicite: 12, aide: "Vérification annuelle par un organisme agréé ou un technicien compétent (1er groupe)." },
    { cle: "eclairage", nom: "Éclairage de sécurité (blocs)", periodicite: 12, aide: "Vérification annuelle ; essais réguliers en interne." },
    { cle: "alarme", nom: "Alarme incendie", periodicite: 12, aide: "Vérification annuelle de l'équipement d'alarme." },
    { cle: "chauffage", nom: "Chauffage, gaz, ramonage", periodicite: 12, aide: "Vérification annuelle ; ramonage selon le combustible." },
    { cle: "cuisine", nom: "Cuisine et hottes (s'il y en a)", periodicite: 12, optionnel: true, aide: "Nettoyage et vérification des hottes et conduits." },
    { cle: "desenfumage", nom: "Désenfumage (s'il y en a)", periodicite: 12, optionnel: true, aide: "Vérification annuelle." },
  ];
  const RONDE = ["Issues de secours dégagées et déverrouillables", "Blocs d'éclairage de sécurité allumés", "Extincteurs en place et accessibles",
    "Consignes et plan d'évacuation affichés", "Aucun stockage dans les couloirs et escaliers", "Alarme : voyant normal"];
  function etatControle(c) {
    const prochain = c.dernier ? ajoutMois(c.dernier, c.periodicite || 12) : "";
    const j = joursAvant(prochain);
    if (!c.dernier) return { prochain, j, etat: "bad", libelle: "À renseigner" };
    if (c.resultat === "observations" && !c.leve) return { prochain, j, etat: "warn", libelle: "Observations à lever" };
    if (j < 0) return { prochain, j, etat: "bad", libelle: `En retard de ${-j} j` };
    if (j <= 45) return { prochain, j, etat: "warn", libelle: `Dans ${j} j` };
    return { prochain, j, etat: "ok", libelle: "À jour" };
  }

  // ---------------------------------------------------------------- Diagnostic de conformité
  // regime : 1905 (association cultuelle), 1901 (loi 1901 avec activité cultuelle), mixte (1905 + 1901 culturelle).
  const DOMAINES = { gouv: "Statuts et gouvernance", pref: "Préfecture", argent: "Argent et reçus", bat: "Bâtiment (ERP)", enfants: "Enfants", donnees: "Données personnelles", sal: "Salariés" };
  const Q = [
    { id: "statuts2021", d: "gouv", t: "Vos statuts ont-ils été relus et mis à jour depuis la loi du 24 août 2021 ?", aide: "Cette loi a modifié les obligations des associations qui exercent le culte (organe qui décide des adhésions et des ventes immobilières, ressources, contrôles). À faire vérifier par un juriste.",
      ev: (r, a) => r === "non" ? (a.regime === "1901" ? "warn" : "bad") : r === "nsp" ? "warn" : r === "oui" ? "ok" : null, action: "Générer un avenant de mise en conformité, à faire relire." },
    { id: "membres7", d: "gouv", si: (a) => a.regime !== "1901", t: "L'association cultuelle compte-t-elle au moins 7 membres majeurs ?", aide: "Une association cultuelle (loi 1905) doit compter au moins 7 personnes majeures, domiciliées ou résidant dans la circonscription religieuse.",
      ev: (r) => r === "non" ? "bad" : r === "nsp" ? "warn" : r === "oui" ? "ok" : null, action: "Faire entrer de nouveaux membres par l'organe prévu par les statuts." },
    { id: "ag", d: "gouv", type: "date", t: "Date de la dernière assemblée générale", aide: "L'AG approuve les comptes de l'exercice. Au-delà de 12 mois sans AG : orange ; 18 mois : rouge.",
      ev: (r) => !r ? "bad" : moisDepuis(r) > 18 ? "bad" : moisDepuis(r) > 12 ? "warn" : "ok", action: "Convoquer l'AG (module Actes)." },
    { id: "modifs3mois", d: "gouv", t: "Les changements de dirigeants ou de statuts sont-ils déclarés en préfecture dans les 3 mois ?", aide: "Toute modification (dirigeants, statuts, siège) se déclare dans les 3 mois (en ligne sur le site de l'administration).",
      ev: (r) => r === "non" ? "bad" : r === "nsp" ? "warn" : r === "oui" ? "ok" : null, action: "Faire la déclaration en ligne et ranger le récépissé (Documents → Gouvernance)." },
    { id: "qualite", d: "pref", type: "date", si: (a) => a.regime !== "1901", t: "Date de la dernière déclaration de qualité cultuelle à la préfecture", aide: "La qualité cultuelle se déclare au préfet et vaut 5 ans. La renouveler au moins 6 mois avant la fin évite de redonner toutes les pièces.",
      ev: (r) => { if (!r) return "bad"; const m = 60 - moisDepuis(r); return m < 0 ? "bad" : m < 6 ? "warn" : "ok"; }, action: "Préparer le dossier de renouvellement (archive « Contrôle préfectoral »)." },
    { id: "lieux", d: "pref", si: (a) => a.regime !== "1901", t: "Avez-vous déclaré dans les 3 mois les achats ou ventes de biens et la liste de vos lieux de culte ?", aide: "Les associations cultuelles déclarent au préfet, dans les 3 mois, certaines opérations (cessions, acquisitions) et la liste des lieux où elles organisent le culte.",
      ev: (r) => r === "non" ? "bad" : r === "nsp" ? "warn" : r === "oui" || r === "na" ? "ok" : null, na: true, action: "Faire la déclaration complémentaire en préfecture." },
    { id: "comptes", d: "argent", t: "Les comptes du dernier exercice sont-ils établis (bilan, compte de résultat, annexe) ?", aide: "Obligatoire pour une association cultuelle ; indispensable pour l'AG et pour délivrer des reçus fiscaux.",
      ev: (r, a) => r === "non" ? (a.regime === "1901" ? "warn" : "bad") : r === "nsp" ? "warn" : r === "oui" ? "ok" : null, action: "Arrêter les comptes et les faire approuver en AG." },
    { id: "inventaire", d: "argent", si: (a) => a.regime !== "1901", t: "Tenez-vous un inventaire annuel des biens (meubles et immeubles) ?", aide: "Les associations cultuelles tiennent un état annuel de leurs biens.",
      ev: (r) => r === "non" ? "warn" : r === "nsp" ? "warn" : r === "oui" ? "ok" : null, action: "Établir l'inventaire et le ranger (Documents → Trésorerie)." },
    { id: "recus", d: "argent", t: "Délivrez-vous des reçus fiscaux pour les dons ?", aide: "Si oui, le nombre et le montant total des reçus de l'année doivent être déclarés à l'administration fiscale (article 222 bis du CGI).",
      ev: (r) => (r === "oui" || r === "non" ? "ok" : r === "nsp" ? "warn" : null), action: "" },
    { id: "decl_recus", d: "argent", si: (a, R) => R.recus === "oui", t: "Avez-vous déclaré le nombre et le montant des reçus délivrés l'an dernier ?", aide: "Déclaration dans les 3 mois suivant la clôture de l'exercice ; pour un exercice civil, avec la déclaration de début mai. Le module Actes calcule les chiffres.",
      ev: (r) => r === "non" ? "bad" : r === "nsp" ? "warn" : r === "oui" ? "ok" : null, action: "Calculer le nombre et le total des reçus (module Actes et reçus)." },
    { id: "etranger", d: "argent", t: "Avez-vous reçu de l'étranger plus de 15 300 € (dons, avantages, ressources) sur l'exercice ?", aide: "Au-delà de 15 300 € par exercice : déclaration au préfet dans les 3 mois. Au-delà de 50 000 € : certification des comptes.",
      ev: (r) => (r === "non" ? "ok" : r === "oui" ? "warn" : r === "nsp" ? "warn" : null), action: "Vérifier la déclaration au préfet et, au-delà de 50 000 €, la certification des comptes." },
    { id: "dons153", d: "argent", t: "Avez-vous reçu plus de 153 000 € de dons ouvrant droit à réduction d'impôt sur l'exercice ?", aide: "Au-delà : commissaire aux comptes et publication des comptes au Journal officiel des associations.",
      ev: (r) => (r === "non" ? "ok" : r === "oui" ? "warn" : r === "nsp" ? "warn" : null), action: "Nommer un commissaire aux comptes et publier les comptes." },
    { id: "separes", d: "argent", si: (a) => a.regime === "mixte", t: "Les comptes du culte et ceux des activités culturelles ou sociales sont-ils séparés ?", aide: "Avec deux associations (1905 et 1901), chacune a sa comptabilité ; pas de mélange des recettes.",
      ev: (r) => r === "non" ? "bad" : r === "nsp" ? "warn" : r === "oui" ? "ok" : null, action: "Séparer les comptes bancaires et les recettes." },
    { id: "registre", d: "bat", t: "Tenez-vous un registre de sécurité (contrôles, travaux, exercices) ?", aide: "Obligatoire dans les établissements du 1er groupe (catégories 1 à 4), recommandé en 5e catégorie. Le module Sécurité ERP le tient pour vous.",
      ev: (r) => r === "non" ? "warn" : r === "nsp" ? "warn" : r === "oui" ? "ok" : null, action: "Remplir le registre dans le module Sécurité ERP." },
    { id: "assurance", d: "bat", t: "L'assurance (responsabilité civile et locaux) est-elle en cours de validité ?", aide: "Rangez l'attestation de l'année avec une échéance : le logiciel vous préviendra.",
      ev: (r) => r === "non" ? "bad" : r === "nsp" ? "warn" : r === "oui" ? "ok" : null, action: "Ranger l'attestation d'assurance (Documents → Bâtiment → Assurances) avec son échéance." },
    { id: "acm", d: "enfants", t: "Accueillez-vous au moins 7 mineurs, au moins 14 jours par an, pour des activités AUTRES que l'enseignement religieux (loisirs, sorties, séjours) ?", aide: "Si oui, c'est un accueil collectif de mineurs : déclaration au service départemental de la jeunesse au moins 2 mois avant, encadrants qualifiés (BAFA…). Les cours limités à l'exercice du culte ne sont pas concernés.",
      ev: (r) => (r === "non" ? "ok" : r === "oui" ? "warn" : r === "nsp" ? "warn" : null), action: "Vérifier la déclaration et les qualifications de l'encadrement." },
    { id: "surete", d: "enfants", t: "Avez-vous des consignes de sécurité et une procédure de mise en sûreté pour les enfants ?", aide: "Bonne pratique : consignes écrites, exercice annuel, liste des encadrants présents.",
      ev: (r) => r === "non" ? "warn" : r === "nsp" ? "warn" : r === "oui" || r === "na" ? "ok" : null, na: true, action: "Rédiger les consignes et les ranger (Documents → École)." },
    { id: "rgpd", d: "donnees", t: "Tenez-vous un registre des traitements de données personnelles (adhérents, élèves, donateurs) ?", aide: "Ces listes révèlent une conviction religieuse : accès limité aux responsables, durées de conservation fixées, registre des traitements.",
      ev: (r) => r === "non" ? "warn" : r === "nsp" ? "warn" : r === "oui" ? "ok" : null, action: "Établir le registre des traitements." },
    { id: "salaries", d: "sal", t: "Avez-vous des salariés (imam, agent d'entretien, enseignant) ?", aide: "", ev: (r) => (r ? "ok" : null), action: "" },
    { id: "contrats", d: "sal", si: (a, R) => R.salaries === "oui", t: "Les contrats et avenants sont-ils écrits, signés et les déclarations sociales à jour ?", aide: "Contrat écrit, avenant à chaque changement d'horaires, déclarations mensuelles ; rangez-les dans Documents → Salariés.",
      ev: (r) => r === "non" ? "bad" : r === "nsp" ? "warn" : r === "oui" ? "ok" : null, action: "Régulariser contrats, avenants et déclarations." },
  ];
  function diagnostic(asso, rep, erp) {
    const actives = Q.filter((q) => !q.si || q.si(asso, rep));
    const items = actives.map((q) => ({ q, r: rep[q.id] || "", etat: q.ev(rep[q.id] || "", asso) || "neu" }));
    // Bâtiment : catégorie et contrôles du module Sécurité
    if (erp && (erp.niveaux || []).length) {
      const c = categorieERP(erp.niveaux);
      const ctl = (erp.controles || []).filter((x) => x.actif !== false).map(etatControle);
      const pire = ctl.some((x) => x.etat === "bad") ? "bad" : ctl.some((x) => x.etat === "warn") ? "warn" : "ok";
      items.push({ q: { id: "_erp", d: "bat", t: `Établissement de ${c.cat}e catégorie (${c.total} personnes)`, aide: c.raison, action: "Voir le module Sécurité ERP." }, r: "", etat: pire });
    } else items.push({ q: { id: "_erp", d: "bat", t: "Effectif et catégorie de l'établissement", aide: "Renseignez les salles dans le module Sécurité ERP.", action: "Calculer l'effectif (module Sécurité ERP)." }, r: "", etat: "bad" });
    const domaines = Object.entries(DOMAINES).map(([k, nom]) => {
      const l = items.filter((x) => x.q.d === k); if (!l.length) return null;
      const etat = l.some((x) => x.etat === "bad") ? "bad" : l.some((x) => x.etat === "warn" || x.etat === "neu") ? "warn" : "ok";
      return { k, nom, etat, items: l, nbRouge: l.filter((x) => x.etat === "bad").length, nbOrange: l.filter((x) => x.etat === "warn" || x.etat === "neu").length };
    }).filter(Boolean);
    return { items, domaines };
  }

  // ---------------------------------------------------------------- Montant en lettres (reçus fiscaux)
  function enLettres(n) {
    const u = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize"];
    const diz = ["", "dix", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];
    function c100(x) {
      if (x < 17) return u[x]; if (x < 20) return "dix-" + u[x - 10];
      const d = Math.floor(x / 10), r = x % 10;
      if (d === 7 || d === 9) return diz[d] + (r === 1 && d === 7 ? "-et-" : "-") + u[10 + r];
      if (d === 8) return r ? "quatre-vingt-" + u[r] : "quatre-vingts";
      return diz[d] + (r === 1 ? "-et-un" : r ? "-" + u[r] : "");
    }
    function c1000(x) {
      const c = Math.floor(x / 100), r = x % 100;
      const t = c === 0 ? "" : c === 1 ? "cent" : u[c] + "-cent" + (r === 0 ? "s" : "");
      return [t, r ? c100(r) : ""].filter(Boolean).join("-") || "zéro";
    }
    function entier(x) {
      if (x === 0) return "zéro";
      const parts = []; const m = Math.floor(x / 1e6), k = Math.floor((x % 1e6) / 1000), r = x % 1000;
      if (m) parts.push(c1000(m).replace(/s$/, "") + (m > 1 ? "-millions" : "-million"));
      if (k) parts.push(k === 1 ? "mille" : c1000(k).replace(/cents$/, "cent") + "-mille");
      if (r) parts.push(c1000(r));
      return parts.join("-");
    }
    const e = Math.floor(n + 1e-9), c = Math.round((n - e) * 100);
    return entier(e) + (e > 1 ? " euros" : " euro") + (c ? " et " + entier(c) + (c > 1 ? " centimes" : " centime") : "");
  }

  // ---------------------------------------------------------------- Mise en page commune des documents PDF
  // Couleur sur laquelle un logo blanc reste visible : celle de l'association, ou un fond sombre si elle est trop claire
  const clarte = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const couleurDe = (a) => (/^#[0-9a-f]{6}$/i.test(a.couleur || "") ? a.couleur : "#0b3b36");
  const fondSombre = (c) => (clarte(c) > 0.45 ? "#14201e" : c);
  function page(asso, titre, corps, opts = {}) {
    const coul = /^#[0-9a-f]{6}$/i.test(asso.couleur || "") ? asso.couleur : "#0b3b36";
    return `<!doctype html><html lang="fr"><meta charset="utf-8"><title>${esc(titre)}</title><style>
@page{size:A4;margin:0} *{box-sizing:border-box} body{margin:0;font:11.5pt/1.55 "Segoe UI",Arial,sans-serif;color:#111}
.p{padding:14mm 18mm;position:relative} .en{display:flex;gap:12px;align-items:center;border-bottom:3px solid ${coul};padding-bottom:5mm;margin-bottom:8mm}
.en img{height:18mm} .en img.clair{background:${fondSombre(coul)};padding:2.5mm 3mm;border-radius:2.5mm;box-sizing:content-box;-webkit-print-color-adjust:exact} .en b{font-size:14pt;display:block} .en span{font-size:9.5pt;color:#444}
h1{font-size:17pt;margin:0 0 6mm;color:${coul}} h2{font-size:12.5pt;margin:7mm 0 2mm} table{border-collapse:collapse;width:100%;font-size:10.5pt}
td,th{border:1px solid #999;padding:5px 7px;text-align:left;vertical-align:top} th{background:#f1f1f1}
.sig{display:grid;grid-template-columns:1fr 1fr;gap:14mm;margin-top:10mm} .sig div{border-top:1px solid #555;padding-top:2mm;min-height:20mm;font-size:10pt}
.note{font-size:8.5pt;color:#555;border-top:1px solid #ccc;padding-top:2mm;margin-top:6mm} .cadre{border:1.5px solid #333;padding:4mm 5mm;margin:3mm 0}
${opts.css || ""}</style><body><div class="p"><div class="en">${asso.logo ? `<img src="${asso.logo}"${asso.logo_ton === "clair" ? ' class="clair"' : ""}>` : ""}<div><b>${esc(asso.nom || "Association")}</b><span>${esc([asso.adresse, [asso.code_postal, asso.ville].filter(Boolean).join(" ")].filter(Boolean).join(", "))}${asso.rna ? " · RNA " + esc(asso.rna) : ""}${asso.siret ? " · SIRET " + esc(asso.siret) : ""}</span></div></div>
<h1>${esc(titre)}</h1>${corps}</div></body></html>`;
  }
  const lignesTexte = (t) => esc(t).split(/\r?\n/).filter((x) => x.trim()).map((x) => `<li>${x}</li>`).join("");

  // ---------------------------------------------------------------- Actes
  const ACTES = {
    convocation: { nom: "Convocation à l'assemblée générale", aide: "Respectez le délai et la forme prévus par vos statuts.",
      champs: [["date", "Date de l'AG", "date"], ["heure", "Heure", "text", "14h00"], ["lieu", "Lieu", "text"], ["nature", "Nature", "select", ["ordinaire", "extraordinaire"]], ["odj", "Ordre du jour (une ligne par point)", "textarea", "Rapport moral\nRapport financier et approbation des comptes\nQuitus au bureau\nBudget prévisionnel\nQuestions diverses"], ["signataire", "Signataire", "text"]],
      html: (a, v) => page(a, `Convocation à l'assemblée générale ${v.nature}`, `<p>Madame, Monsieur,</p><p>Vous êtes convoqué(e) à l'assemblée générale ${esc(v.nature)} de l'association, qui se tiendra le <b>${dateFr(v.date)}</b> à <b>${esc(v.heure)}</b>, ${esc(v.lieu)}.</p>
        <h2>Ordre du jour</h2><ol>${lignesTexte(v.odj)}</ol><p>Si vous ne pouvez pas être présent(e), vous pouvez vous faire représenter dans les conditions prévues par les statuts (pouvoir ci-dessous).</p>
        <p style="margin-top:10mm">Fait à ${esc(a.ville)}, le ${dateFr(auj())}.<br>${esc(v.signataire)}</p>
        <div class="cadre" style="margin-top:16mm"><b>Pouvoir</b><br>Je soussigné(e) ………………………………………… donne pouvoir à ………………………………………… pour me représenter à l'assemblée générale du ${dateFr(v.date)} et prendre part aux votes en mon nom.<br><br>Fait à ……………………, le ……………………  Signature :</div>`) },
    pv_ag: { nom: "Procès-verbal d'assemblée générale", aide: "Saisissez les décisions et les votes ; le PV est signé par le président et le secrétaire de séance.",
      champs: [["date", "Date", "date"], ["lieu", "Lieu", "text"], ["nature", "Nature", "select", ["ordinaire", "extraordinaire"]], ["presents", "Membres présents", "number"], ["representes", "Membres représentés", "number"], ["inscrits", "Membres au total", "number"],
        ["president", "Président de séance", "text"], ["secretaire", "Secrétaire de séance", "text"], ["resolutions", "Résolutions (une par ligne : texte ; pour ; contre ; abstention)", "textarea", "Approbation du rapport moral ; 25 ; 0 ; 1\nApprobation des comptes de l'exercice ; 25 ; 0 ; 1\nQuitus donné au bureau ; 24 ; 0 ; 2"]],
      html: (a, v) => { const res = String(v.resolutions || "").split(/\r?\n/).filter((x) => x.trim()).map((l) => l.split(";").map((x) => x.trim()));
        return page(a, `Procès-verbal de l'assemblée générale ${v.nature}`, `<p>Le ${dateFr(v.date)}, les membres de l'association se sont réunis en assemblée générale ${esc(v.nature)}, ${esc(v.lieu)}.
        <b>${esc(v.presents)}</b> membre(s) présent(s) et <b>${esc(v.representes || 0)}</b> représenté(s) sur ${esc(v.inscrits || "…")}. La séance est présidée par ${esc(v.president)} ; ${esc(v.secretaire)} est secrétaire de séance.</p>
        <p>Le quorum prévu par les statuts étant atteint, l'assemblée peut valablement délibérer.</p>
        <h2>Résolutions</h2><table><tr><th>N°</th><th>Résolution</th><th>Pour</th><th>Contre</th><th>Abst.</th><th>Résultat</th></tr>${res.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r[0])}</td><td>${esc(r[1] || "")}</td><td>${esc(r[2] || "")}</td><td>${esc(r[3] || "")}</td><td>${Number(r[1]) > Number(r[2] || 0) ? "Adoptée" : "Rejetée"}</td></tr>`).join("")}</table>
        <p style="margin-top:6mm">L'ordre du jour étant épuisé, la séance est levée.</p><div class="sig"><div>Le président de séance<br>${esc(v.president)}</div><div>Le secrétaire de séance<br>${esc(v.secretaire)}</div></div>`); } },
    pv_bureau: { nom: "Compte rendu de réunion (bureau, CA, machouara)", aide: "Présents, décisions, responsables et échéances.",
      champs: [["date", "Date", "date"], ["instance", "Instance", "select", ["Bureau", "Conseil d'administration", "Machouara", "Groupe de travail"]], ["presents", "Présents", "textarea"], ["decisions", "Décisions (une par ligne : décision ; responsable ; échéance)", "textarea"], ["redacteur", "Rédigé par", "text"]],
      html: (a, v) => { const d = String(v.decisions || "").split(/\r?\n/).filter((x) => x.trim()).map((l) => l.split(";").map((x) => x.trim()));
        return page(a, `Compte rendu — ${v.instance} du ${dateFr(v.date)}`, `<h2>Présents</h2><p>${esc(v.presents).replace(/\n/g, ", ")}</p><h2>Décisions</h2><table><tr><th>Décision</th><th>Responsable</th><th>Échéance</th></tr>${d.map((r) => `<tr><td>${esc(r[0])}</td><td>${esc(r[1] || "")}</td><td>${esc(r[2] || "")}</td></tr>`).join("")}</table><p style="margin-top:8mm">Rédigé par ${esc(v.redacteur)}.</p>`); } },
    passation: { nom: "Procès-verbal de passation", aide: "À signer par l'ancien et le nouveau titulaire du poste.",
      champs: [["date", "Date", "date"], ["poste", "Poste", "select", ["Président", "Trésorier", "Secrétaire"]], ["ancien", "Ancien titulaire", "text"], ["nouveau", "Nouveau titulaire", "text"], ["remarques", "Remarques", "textarea"]],
      html: (a, v) => page(a, `Procès-verbal de passation — ${v.poste}`, `<p>Le ${dateFr(v.date)}, ${esc(v.ancien)}, ancien ${esc(String(v.poste).toLowerCase())}, a remis à ${esc(v.nouveau)}, nouveau ${esc(String(v.poste).toLowerCase())}, les éléments suivants :</p>
        <table><tr><th>Élément</th><th>Remis</th><th>Commentaire</th></tr>${["Signatures et accès bancaires", "Chéquiers et carte", "Clés et badges", "Comptes en ligne (préfecture, impôts, HelloAsso, outils)", "Archives papier", "Contrats en cours (assurance, énergie, téléphonie, entretien)", "Prestataires de sécurité", "Mot de passe maître du logiciel (sous enveloppe)"].map((x) => `<tr><td>${x}</td><td>☐</td><td></td></tr>`).join("")}</table>
        ${v.remarques ? `<h2>Remarques</h2><p>${esc(v.remarques)}</p>` : ""}<div class="sig"><div>L'ancien titulaire<br>${esc(v.ancien)}</div><div>Le nouveau titulaire<br>${esc(v.nouveau)}</div></div>`) },
    manifestation: { nom: "Déclaration de manifestation sur la voie publique", aide: "Prière de l'Aïd en extérieur, procession… Déposer en mairie (préfecture de police à Paris) entre 15 et 3 jours francs avant. Signée par 3 organisateurs domiciliés dans le département.",
      champs: [["objet", "Objet", "text", "Prière de l'Aïd en plein air"], ["date", "Date", "date"], ["heures", "Horaires", "text", "de 8h00 à 10h00"], ["lieu", "Lieu ou itinéraire", "textarea"], ["nombre", "Participants attendus", "number"], ["mesures", "Mesures d'organisation (service d'ordre, propreté, circulation)", "textarea"],
        ["org1", "Organisateur 1 (nom, adresse)", "text"], ["org2", "Organisateur 2 (nom, adresse)", "text"], ["org3", "Organisateur 3 (nom, adresse)", "text"]],
      html: (a, v) => page(a, "Déclaration préalable de manifestation sur la voie publique", `<p>À l'attention de Monsieur le Maire / Madame la Maire de ${esc(a.ville)}</p>
        <p>En application de l'article L. 211-2 du code de la sécurité intérieure, les soussignés déclarent l'organisation de la manifestation suivante :</p>
        <table><tr><th>Objet</th><td>${esc(v.objet)}</td></tr><tr><th>Date et horaires</th><td>${dateFr(v.date)}, ${esc(v.heures)}</td></tr><tr><th>Lieu ou itinéraire</th><td>${esc(v.lieu)}</td></tr><tr><th>Participants attendus</th><td>${esc(v.nombre)}</td></tr><tr><th>Organisation</th><td>${esc(v.mesures)}</td></tr><tr><th>Association</th><td>${esc(a.nom)}${a.rna ? " (RNA " + esc(a.rna) + ")" : ""}</td></tr></table>
        <h2>Organisateurs</h2><table>${[v.org1, v.org2, v.org3].map((o, i) => `<tr><td style="width:8mm">${i + 1}</td><td>${esc(o)}</td><td style="width:45mm">Signature :</td></tr>`).join("")}</table>
        <p style="margin-top:8mm">Fait à ${esc(a.ville)}, le ${dateFr(auj())}.</p><p class="note">Déclaration à déposer 15 jours francs au plus et 3 jours francs au moins avant la date. Conservez le récépissé (Documents → Événements).</p>`) },
  };

  // ---------------------------------------------------------------- Reçu fiscal (mentions du formulaire Cerfa n° 11580) : à faire valider
  function recuHtml(a, r) {
    return page(a, `Reçu au titre des dons — n° ${r.numero}`, `
      <div class="cadre"><b>Bénéficiaire des versements</b><br>${esc(a.nom)}<br>${esc(a.adresse)} ${esc(a.code_postal)} ${esc(a.ville)}${a.rna ? "<br>RNA : " + esc(a.rna) : ""}
      <br>Objet : exercice du culte musulman.<br>Qualité : ${a.regime === "1901" ? "association loi 1901 (vérifiez que vos dons ouvrent droit à réduction d'impôt)" : "association cultuelle (loi du 9 décembre 1905)"}.</div>
      <div class="cadre"><b>Donateur</b><br>${esc(r.donateur_nom)}<br>${esc(r.donateur_adresse).replace(/\n/g, "<br>")}</div>
      <div class="cadre">Le bénéficiaire reconnaît avoir reçu au titre des dons et versements ouvrant droit à réduction d'impôt la somme de :
      <p style="font-size:15pt;margin:3mm 0"><b>${Number(r.montant).toLocaleString("fr-FR", { minimumFractionDigits: 2 })} €</b></p>Somme en toutes lettres : <b>${esc(enLettres(Number(r.montant)))}</b>
      <br>Date du versement : <b>${dateFr(r.date_don)}</b>
      <br>Le bénéficiaire certifie sur l'honneur que les dons et versements qu'il reçoit ouvrent droit à la réduction d'impôt prévue aux articles 200 et 238 bis du code général des impôts.
      <br>Forme du don : déclaration de don manuel. Nature du don : ${esc(r.nature)}. Mode de versement : ${esc(r.mode)}.</div>
      <p style="margin-top:8mm">Fait à ${esc(a.ville)}, le ${dateFr(String(r.emis_le).slice(0, 10))}.</p><div class="sig"><div></div><div>${esc(a.signataire_recus || a.tresorier || "Le trésorier")}<br>Signature</div></div>
      <p class="note">Reçu n° ${esc(r.numero)}. Numérotation continue par année. Modèle reprenant les mentions du formulaire Cerfa n° 11580 : à faire valider avant usage.</p>`);
  }

  // ---------------------------------------------------------------- Affiches (A4)
  // c : couleur d'usage (rouge = incendie et interdiction, vert = évacuation) ; vide : couleur de l'association.
  // picto : dessin vectoriel (viewBox 100×100, traits repris dans la couleur de l'affiche sur un disque blanc).
  const AFFICHES = [
    { id: "incendie", t: "En cas d'incendie", n: "Obligatoire", c: "#c62f2f", sur: "Consignes de sécurité", urgence: [["18", "Pompiers"], ["112", "Urgences"], ["15", "SAMU"]],
      corps: ["Gardez votre calme", "Donnez l'alerte : appelez le 18 ou le 112", "Faites évacuer par les sorties indiquées", "Ne revenez pas en arrière, n'utilisez pas l'ascenseur", "Rassemblez-vous au point de rassemblement"],
      picto: '<path fill="currentColor" d="M52 8c4 18 26 28 26 52 0 18-13 32-28 32S22 78 22 61c0-11 6-20 12-26 0 8 3 13 8 15C38 34 44 18 52 8z"/><path fill="#fff" d="M51 52c3 9 13 14 13 25 0 8-6 13-13 13s-14-5-14-13c0-9 9-14 14-25z"/>' },
    { id: "sorties", t: "Sortie de secours", n: "Obligatoire", c: "#12734c", sur: "À laisser libre en permanence",
      corps: ["Ne rien poser devant cette porte", "Ni chaussures, ni chaises, ni poussettes", "Elle doit pouvoir s'ouvrir à tout moment"],
      picto: '<g fill="currentColor"><path d="M58 10h32v80H58v-8h24V18H58z"/><circle cx="47" cy="22" r="8"/></g><g fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"><path d="M42 36l-6 22 14 10-2 20M36 58L26 76H10M42 36l14 12 12 2M42 36l-18 4-6 12"/></g>' },
    { id: "fumer", t: "Interdiction de fumer", n: "Obligatoire", c: "#c62f2f", sur: "Dans tous les locaux",
      corps: ["Il est interdit de fumer et de vapoter dans les locaux", "Merci de respecter ce lieu"],
      picto: '<g fill="#14201e"><path d="M16 56h46v12H16zM66 56h5v12h-5zM75 56h5v12h-5z"/></g><path fill="none" stroke="#14201e" stroke-width="4" stroke-linecap="round" d="M76 50c0-10-14-8-14-18M68 50c0-6-14-6-14-16"/><g fill="none" stroke="currentColor" stroke-width="9"><circle cx="50" cy="50" r="44"/><path d="M19 19l62 62"/></g>' },
    { id: "capacite", t: "Capacité de la salle", n: "Recommandée", sur: "Pour la sécurité de tous", grand: "{effectif}", legende: "personnes au maximum",
      corps: ["Au-delà, merci de rejoindre les autres salles", "Les responsables peuvent refuser l'entrée"],
      picto: '<g fill="currentColor"><circle cx="50" cy="28" r="13"/><path d="M28 80c0-22 10-33 22-33s22 11 22 33z"/><circle cx="20" cy="38" r="9"/><path d="M4 76c0-16 7-24 16-24 4 0 7 1 9 4-6 6-9 12-10 20z"/><circle cx="80" cy="38" r="9"/><path d="M96 76c0-16-7-24-16-24-4 0-7 1-9 4 6 6 9 12 10 20z"/></g>' },
    { id: "effets", t: "Surveillez vos affaires", n: "Recommandée", sur: "Sacs, téléphones, portefeuilles",
      corps: ["Ne laissez pas vos sacs ni vos téléphones sans surveillance", "L'association n'est pas responsable des pertes ou des vols"],
      picto: '<path fill="none" stroke="currentColor" stroke-width="8" d="M34 38v-8c0-22 32-22 32 0v8"/><path fill="currentColor" d="M18 36h64l6 56H12z"/><circle cx="50" cy="60" r="8" fill="#fff"/><path fill="#fff" d="M46 62h8l3 18H43z"/>' },
    { id: "dons", t: "Donner et recevoir son reçu", n: "Essentielle", sur: "Vos dons font vivre la mosquée",
      corps: ["Faites votre don auprès du trésorier", "Demandez votre reçu fiscal", "Il ouvre droit à une réduction d'impôt"],
      picto: '<path fill="currentColor" d="M50 58C30 44 20 34 20 23c0-9 7-15 15-15 7 0 12 4 15 9 3-5 8-9 15-9 8 0 15 6 15 15 0 11-10 21-30 35z"/><path fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" d="M8 70h16c10-6 18-2 30 0 8 2 6 11-2 11H36M56 80l26-13c8-3 13 6 6 10L60 92H28L8 86"/>' },
    { id: "permanence", t: "Permanence du bureau", n: "Essentielle", sur: "Nous vous recevons", grand: "{permanence}", legende: "Pour toute demande : {contact}", corps: [],
      picto: '<circle cx="50" cy="50" r="40" fill="none" stroke="currentColor" stroke-width="9"/><path fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" d="M50 26v26l18 12"/>' },
    { id: "mariage", t: "Pas de mariage religieux sans mariage civil", n: "Recommandée", sur: "Rappel de la loi",
      corps: ["La loi interdit de célébrer un mariage religieux avant le mariage civil", "Présentez votre livret de famille ou votre acte de mariage"],
      picto: '<g fill="none" stroke="currentColor" stroke-width="8"><circle cx="36" cy="58" r="26"/><circle cx="64" cy="58" r="26"/></g><path fill="currentColor" d="M36 12l10 10-10 12-10-12z"/>' },
  ];
  function afficheHtml(a, af, v = {}) {
    const rempl = (s) => esc(s).replace(/\{(\w+)\}/g, (m, k) => esc(v[k] ?? m));
    const asso = couleurDe(a), coul = af.c || fondSombre(asso), pied = fondSombre(asso);
    const nom = (a.affiche_nom === "usage" && a.nom_usage) || (a.affiche_nom === "sigle" && a.sigle) || a.nom || "";
    const logo = a.logo ? `<img src="${a.logo}"${a.logo_ton === "clair" || a.logo_fond === "aucun" ? "" : ' class="boite"'}>` : "";
    const brut = af.grand ? String(v[af.grand.slice(1, -1)] ?? "").trim() : "", grand = brut && brut !== "…" ? brut : "______"; // vide : ligne à compléter à la main
    const legende = af.legende && (/\{(\w+)\}/.test(af.legende) && !String(v[af.legende.match(/\{(\w+)\}/)[1]] ?? "").trim() ? "" : af.legende);
    // Taille du titre et du grand texte selon leur longueur, pour que tout tienne sur la page
    const tt = af.t.length > 30 ? 34 : af.t.length > 20 ? 40 : 46, tg = grand.length <= 4 ? 130 : grand.length <= 16 ? 54 : 34;
    return `<!doctype html><html lang="fr"><meta charset="utf-8"><title>${esc(af.t)}</title><style>@page{size:A4;margin:0}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      body{margin:0;font-family:"Segoe UI",Arial,sans-serif;color:#14201e;background:#fff}
      .a{width:210mm;height:296mm;overflow:hidden;display:flex;flex-direction:column}
      header{background:${coul};color:#fff;text-align:center;padding:13mm 14mm 11mm;border-radius:0 0 14mm 14mm}
      .rond{width:52mm;height:52mm;border-radius:50%;background:#fff;color:${coul};margin:0 auto 7mm;padding:9mm;box-shadow:0 0 0 3mm #ffffff40}.rond svg{width:100%;height:100%;display:block}
      .sur{font-size:13pt;font-weight:700;letter-spacing:.12em;text-transform:uppercase;opacity:.85}
      h1{font-size:${tt}pt;line-height:1.08;margin:3mm 0 0;font-weight:800;text-wrap:balance}
      main{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:4mm;padding:6mm 16mm}
      .grand{text-align:center}.grand b{display:block;font-size:${tg}pt;line-height:1.05;color:${coul};font-weight:800;text-wrap:balance}.grand span{display:block;font-size:19pt;margin-top:3mm}
      .l{display:flex;align-items:center;gap:6mm;background:#f4f5f6;border-radius:5mm;padding:3.5mm 6mm;font-size:17.5pt;line-height:1.3;font-weight:600}
      .l i{flex:none;width:11mm;height:11mm;border-radius:50%;background:${coul};color:#fff;display:flex;align-items:center;justify-content:center;font-style:normal;font-weight:800;font-size:15pt}
      .u{display:flex;gap:4mm}.u div{flex:1;border:1.2mm solid ${coul};border-radius:5mm;text-align:center;padding:1mm}.u b{display:block;font-size:34pt;line-height:1.1;color:${coul}}.u span{font-size:12pt;font-weight:700}
      footer{background:${pied};color:#fff;display:flex;align-items:center;justify-content:center;gap:6mm;padding:5mm 14mm;min-height:28mm;font-size:15pt;font-weight:700;text-align:center}
      footer img{height:19mm;max-width:60mm;object-fit:contain}footer img.boite{background:#fff;border-radius:3mm;padding:1.5mm}</style>
      <div class="a"><header><div class="rond"><svg viewBox="0 0 100 100">${af.picto}</svg></div><div class="sur">${esc(af.sur)}</div><h1>${esc(af.t)}</h1></header>
      <main>${af.grand ? `<div class="grand"><b>${esc(grand)}</b><span>${rempl(legende || "")}</span></div>` : ""}${af.corps.map((x, i) => `<div class="l"><i>${i + 1}</i><span>${rempl(x)}</span></div>`).join("")}${af.urgence ? `<div class="u">${af.urgence.map(([n, l]) => `<div><b>${n}</b><span>${l}</span></div>`).join("")}</div>` : ""}</main>
      <footer>${logo}<span>${esc(nom)}${a.ville ? "<br><small>" + esc(a.ville) + "</small>" : ""}</span></footer></div></html>`;
  }

  function registreHtml(a, erp) {
    const c = categorieERP(erp.niveaux || []);
    return page(a, "Registre de sécurité", `<p>Établissement de type V (lieu de culte), <b>${c.cat}e catégorie</b>, effectif ${c.total} personnes (${esc(c.raison)}).</p>
      <h2>Effectif par niveau</h2><table><tr><th>Niveau</th><th>Places assises</th><th>Bancs (m)</th><th>Surface sans sièges (m²)</th><th>Effectif</th></tr>${c.niveaux.map((n) => `<tr><td>${esc(n.nom)}</td><td>${esc(n.places || 0)}</td><td>${esc(n.bancs || 0)}</td><td>${esc(n.surface || 0)}</td><td>${n.effectif}</td></tr>`).join("")}</table>
      <h2>Vérifications périodiques</h2><table><tr><th>Contrôle</th><th>Dernier</th><th>Prochain</th><th>Par</th><th>Résultat</th></tr>${(erp.controles || []).filter((x) => x.actif !== false).map((x) => { const e = etatControle(x); return `<tr><td>${esc(x.nom)}</td><td>${x.dernier ? dateFr(x.dernier) : "—"}</td><td>${e.prochain ? dateFr(e.prochain) : "—"}</td><td>${esc(x.prestataire)}</td><td>${x.resultat === "observations" ? "Observations" + (x.leve ? " (levées)" : "") : x.dernier ? "Conforme" : ""}${x.observations ? "<br><small>" + esc(x.observations) + "</small>" : ""}</td></tr>`; }).join("")}</table>
      <h2>Rondes (30 dernières)</h2><table><tr><th>Date</th><th>Par</th><th>Points</th><th>Anomalies</th></tr>${(erp.rondes || []).slice(0, 30).map((r) => `<tr><td>${dateFr(r.le)}</td><td>${esc(r.par)}</td><td>${esc(r.ok)}</td><td>${esc(r.anomalies)}</td></tr>`).join("")}</table>`);
  }

  window.REGLES = { esc, auj, dateFr, ajoutMois, joursAvant, effectifNiveau, categorieERP, CONTROLES, RONDE, etatControle, DOMAINES, Q, diagnostic, enLettres, page, ACTES, recuHtml, AFFICHES, afficheHtml, registreHtml };
})();
