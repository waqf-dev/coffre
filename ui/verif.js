// Vérification du contenu des pièces du dossier : le texte du document est lu (PDF, Word) et le logiciel y cherche les mentions
// attendues, la date du document et, s'il y a lieu, sa date de fin de validité.
// C'est une aide : il repère la PRÉSENCE de mentions, il ne juge pas leur rédaction. À faire valider par un professionnel.
(function () {
  "use strict";
  const RG = window.REGLES, PC = window.PIECES, { dateFr, ajoutMois, auj } = RG;

  // Date de la dernière mise à jour des règles ci-dessous (à changer à chaque révision)
  const MAJ_REGLES = "2026-12-14";
  const RESERVE = `Contrôle automatique d'après la réglementation connue au ${dateFr(MAJ_REGLES)} (loi du 9 décembre 1905 modifiée par la loi du 24 août 2021, loi du 1er juillet 1901). Le logiciel vérifie la présence des mentions, pas leur rédaction ni leur validité juridique : sous réserve de validation par un professionnel (juriste, avocat, expert-comptable).`;

  // ---------------------------------------------------------------- Dates et échéances
  // dl : ce que représente la « date du document » ; ech : texte de l'échéance quand il n'y en a pas (sinon calculée avec val, en mois)
  const DATES = {
    statuts: { dl: "date d'adoption en assemblée générale", ech: "Illimitée (à remplacer seulement si les statuts sont modifiés)", cles: ["adopt", "assemblée générale", "fait à", "le présent"] },
    recepisse: { dl: "date du récépissé ou de la publication", ech: "Illimitée", cles: ["récépissé", "délivré", "publi", "date de déclaration"] },
    dirigeants: { dl: "date de l'élection", ech: "Illimitée (à refaire à chaque changement de dirigeant)", cles: ["élu", "élection", "fait à"] },
    pv_ag: { dl: "date de l'assemblée générale", cles: ["assemblée générale", "réunie le", "s'est tenue", "séance du"] },
    registre_special: { dl: "date d'ouverture du registre", ech: "Illimitée (registre tenu en continu)", cles: ["ouvert", "registre"] },
    qualite: { dl: "date de la déclaration (ou de l'absence d'opposition)", cles: ["déclaration", "récépissé", "reçu", "dépôt"] },
    ri: { dl: "date d'adoption", ech: "Illimitée (à remplacer s'il est modifié)", cles: ["adopt", "approuv", "fait à"] },
    rgpd: { dl: "date de mise à jour", ech: "Illimitée (à tenir à jour)", cles: ["mise à jour", "fait à"] },
    sirene: { dl: "date de l'avis", ech: "Illimitée (à retélécharger si besoin)", cles: ["avis de situation", "date"] },
    comptes: { dl: "date de clôture de l'exercice", cles: ["clos le", "clôtur", "exercice", "au 31"] },
    inventaire: { dl: "date de l'inventaire", cles: ["au ", "inventaire"] },
    budget: { dl: "date d'adoption", cles: ["adopt", "approuv"] },
    decl_recus: { dl: "date de la déclaration", cles: ["déclar"] },
    etranger: { dl: "date de la déclaration", cles: ["déclar"] },
    banque: { dl: "date du document", ech: "Illimitée" },
    contrats_travail: { dl: "date de signature", ech: "Selon le contrat" },
    rup: { dl: "date de mise à jour", ech: "Illimitée (tenu en continu)" },
    duerp: { dl: "date de mise à jour", cles: ["mise à jour", "évaluation"] },
    urssaf: { dl: "date de l'attestation", ech: "Illimitée" },
    mutuelle: { dl: "date d'effet du contrat", ech: "Selon le contrat" },
    assurance: { dl: "date de début de la garantie", cles: ["du ", "période", "effet"] },
    propriete: { dl: "date de l'acte", ech: "Illimitée (bail : voir sa fin)" },
    plans: { dl: "date des plans", ech: "Illimitée (à refaire après travaux)" },
    registre_securite: { dl: "date de l'édition du registre", cles: ["édité", "registre"] },
    ouverture: { dl: "date de l'arrêté", ech: "Illimitée (nouvel arrêté après travaux)", cles: ["arrêt", "fait à"] },
    commission: { dl: "date de la visite", cles: ["visite", "réunie le", "séance"] },
    verifications: { dl: "date de la vérification", cles: ["vérifi", "intervention", "contrôle"] },
    rpa: { dl: "date de mise à jour", ech: "Illimitée (à tenir à jour)" },
    evacuation: { dl: "date des plans", ech: "Illimitée (à refaire après travaux)" },
    autorisations: { dl: "date de l'inscription", ech: "Une année scolaire" },
    surete: { dl: "date de mise à jour", cles: ["mise à jour"] },
    ri_ecole: { dl: "date d'adoption", ech: "Illimitée (à remplacer s'il est modifié)" },
  };
  const infoDate = (id) => DATES[id] || { dl: "date du document" };

  // Échéance calculée (date + validité) ; "" si la pièce n'a pas de durée de validité
  function echeanceAuto(p, date) { return p && p.val && date ? ajoutMois(date, p.val) : ""; }
  const duree = (m) => (m % 12 ? `${m} mois` : `${m / 12} an${m > 12 ? "s" : ""}`);
  // Texte de l'échéance pour la vignette
  function echeanceTexte(p, doc) {
    if (doc && doc.echeance) return { t: `Échéance : ${dateFr(doc.echeance)}`, auto: false, date: doc.echeance };
    if (p.val) {
      const ref = doc ? doc.date || (doc.ajoute_le || "").slice(0, 10) : "";
      return ref ? { t: `Échéance : ${dateFr(ajoutMois(ref, p.val))} (calculée : ${duree(p.val)} après)`, auto: true, date: ajoutMois(ref, p.val) }
        : { t: `Échéance : ${duree(p.val)} après la date du document`, auto: true, date: "" };
    }
    return { t: `Échéance : ${infoDate(p.id).ech || "illimitée"}`, auto: true, date: "" };
  }

  // ---------------------------------------------------------------- Dates trouvées dans un texte
  const MOIS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
  const sansAccents = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  function dates(texte) {
    const t = sansAccents(texte), r = [];
    const iso = (a, m, j) => (m >= 1 && m <= 12 && j >= 1 && j <= 31 && a >= 1900 && a <= 2100 ? `${a}-${String(m).padStart(2, "0")}-${String(j).padStart(2, "0")}` : null);
    for (const x of t.matchAll(/\b(\d{1,2})(?:er)?\s+(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)\s+(\d{4})\b/g)) { const d = iso(+x[3], MOIS.indexOf(x[2]) + 1, +x[1]); if (d) r.push({ d, i: x.index }); }
    for (const x of t.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/g)) { const d = iso(+x[3], +x[2], +x[1]); if (d) r.push({ d, i: x.index }); }
    return r.sort((a, b) => a.i - b.i);
  }
  // Date du document : celle qui suit de près un mot-clé de la pièce ; sinon la plus récente qui n'est pas dans le futur
  function dateDuDocument(id, texte) {
    const L = dates(texte).filter((x) => x.d <= auj()); if (!L.length) return "";
    const t = sansAccents(texte), cles = (infoDate(id).cles || []).map(sansAccents);
    let best = null;
    for (const c of cles) { let i = t.indexOf(c); while (i >= 0) { const x = L.find((y) => y.i >= i && y.i - i < 160); if (x && (!best || x.i - i < best.e)) best = { ...x, e: x.i - i }; i = t.indexOf(c, i + 1); } }
    return best ? best.d : L.map((x) => x.d).sort().pop();
  }
  // Période « du … au … » (attestation d'assurance, etc.) : fin de validité
  function finDePeriode(texte) {
    const t = sansAccents(texte), L = dates(texte);
    for (const m of t.matchAll(/\b(du|valable|validite|periode)\b/g)) {
      const a = L.find((x) => x.i > m.index && x.i - m.index < 60); if (!a) continue;
      const b = L.find((x) => x.i > a.i && x.i - a.i < 60 && /\bau\b|jusqu/.test(t.slice(a.i, x.i))); if (b && b.d > a.d) return { debut: a.d, fin: b.d };
    }
    return null;
  }

  // ---------------------------------------------------------------- Points vérifiés par pièce
  // [libellé, motif(s) recherché(s) (tous requis si tableau de tableaux), obligatoire, aide, condition(situation)]
  const R = (...m) => m.map((x) => (x instanceof RegExp ? (x.flags.includes("i") ? x : new RegExp(x.source, x.flags + "i")) : new RegExp(x, "i")));
  const POINTS = {
    statuts: [
      ["Référence à la loi du 9 décembre 1905", R(/1905/), true, "Une association cultuelle est régie par la loi du 9 décembre 1905 (et par celle de 1901).", (s) => s.cultuelle],
      ["Objet exclusivement cultuel", R(/exclusi\w*[^.]{0,120}culte|culte[^.]{0,80}exclusi/), true, "Article 19 : objet exclusif l'exercice d'un culte. Les activités culturelles ou sociales relèvent d'une autre association (ou d'une association mixte, loi de 1907).", (s) => s.cultuelle],
      ["Circonscription religieuse définie", R(/circonscription/), true, "Les statuts définissent la circonscription religieuse (communes ou territoire couverts).", (s) => s.cultuelle],
      ["Au moins 7 membres majeurs", R(/\b(sept|7)\b[^.]{0,80}(membres|personnes)|(membres|personnes)[^.]{0,80}\b(sept|7)\b/, /majeur/), true, "Article 19 : au moins sept personnes majeures, domiciliées ou résidant dans la circonscription religieuse.", (s) => s.cultuelle],
      ["Membres domiciliés ou résidant dans la circonscription", R(/(domicili|resid|résid)\w*[^.]{0,120}circonscription/), true, "Condition de l'article 19.", (s) => s.cultuelle],
      ["Organe délibérant : adhésion des nouveaux membres", R(/(adh[ée]sion|admission)[^.]{0,200}(nouveau|membre)|(nouveau|nouvel)\w*\s+membre/), true, "Article 19 (loi de 2021) : un organe délibérant se prononce sur l'adhésion de tout nouveau membre.", (s) => s.cultuelle],
      ["Organe délibérant : modification des statuts", R(/modifi\w*[^.]{0,40}statuts/), true, "Article 19 : toute modification des statuts relève de l'organe délibérant.", (s) => s.cultuelle],
      ["Organe délibérant : cession des biens immobiliers", R(/(cession|vente|alien)\w*[^.]{0,120}(immobili|immeuble)/), true, "Article 19 : la cession de tout bien immobilier relève de l'organe délibérant.", (s) => s.cultuelle],
      ["Organe délibérant : recrutement d'un ministre du culte", R(/ministre[s]? du culte|imam/), false, "Article 19 : s'il y a recrutement d'un ministre du culte (imam), il est décidé par l'organe délibérant.", (s) => s.cultuelle],
      ["Approbation annuelle des comptes et actes de gestion par l'assemblée générale", R(/assembl[ée]e g[ée]n[ée]rale/, /(chaque ann[ée]e|annuel|une fois par an|au moins une fois)/, /(compte|gestion financi)/), true, "Article 19 : les actes de gestion financière et d'administration des biens sont soumis chaque année à l'approbation de l'assemblée générale.", (s) => s.cultuelle],
      ["Ressources (cotisations, quêtes, dons…)", R(/ressources/, /(cotisation|qu[êe]te|don)/), true, "Article 19-2 : cotisations, quêtes et collectes, rétributions pour cérémonies, libéralités ; pas de subvention publique (sauf réparations et accessibilité des édifices).", (s) => s.cultuelle],
      ["Comptabilité : comptes annuels et état inventorié des biens", R(/(bilan|compte de r[ée]sultat|comptes annuels)/, /inventai|inventori/), false, "Article 21 : comptes annuels (bilan, compte de résultat, annexe) et état inventorié des biens chaque année. Utile de le rappeler dans les statuts.", (s) => s.cultuelle],
      ["Dévolution des biens en cas de dissolution", R(/dissolution/, /(d[ée]volu|attribu|liquidat)/), false, "Conseillé : préciser à qui vont les biens (une autre association cultuelle) en cas de dissolution."],
      ["Dénomination de l'association", R(/d[ée]nomm[ée]e?|d[ée]nomination|a pour nom/), true, "Le nom de l'association figure dans les statuts."],
      ["Objet de l'association", R(/\bobjet\b|\bbut\b/), true, "Les statuts indiquent l'objet (le but) de l'association."],
      ["Siège social", R(/si[èe]ge/), true, "L'adresse du siège figure dans les statuts."],
      ["Date d'adoption", null, true, "Les statuts portent la date de l'assemblée générale qui les a adoptés."],
    ],
    recepisse: [
      ["Récépissé ou publication au Journal officiel", R(/r[ée]c[ée]piss[ée]|journal officiel|joafe/), true, ""],
      ["Numéro RNA (W…)", R(/\bW\d{9}\b/), false, "Le numéro RNA commence par W suivi de 9 chiffres."],
      ["Date", null, true, ""],
    ],
    dirigeants: [
      ["Fonction de chaque dirigeant (président, trésorier, secrétaire…)", R(/pr[ée]sident/, /tr[ée]sori|secr[ée]tai/), true, ""],
      ["Adresses", R(/\b(rue|avenue|bd|boulevard|chemin|all[ée]e|place|impasse)\b/), true, "La préfecture demande l'adresse de chaque dirigeant."],
      ["Nationalité et profession", R(/nationalit/, /profession/), false, "Demandées par la préfecture pour la liste des personnes chargées de l'administration."],
      ["Date", null, true, ""],
    ],
    pv_ag: [
      ["Procès-verbal d'assemblée générale", R(/assembl[ée]e g[ée]n[ée]rale/), true, ""],
      ["Présents, représentés ou quorum", R(/(pr[ée]sents|repr[ée]sent[ée]s|quorum|feuille de pr[ée]sence)/), true, ""],
      ["Approbation des comptes", R(/(approuv|approbation)[^.]{0,120}compte|compte[^.]{0,120}(approuv|approbation)/), true, "L'AG annuelle approuve les comptes et les actes de gestion (article 19 pour les associations cultuelles)."],
      ["Résultat des votes", R(/(unanimit|majorit|voix|pour\s*:|contre\s*:|abstention)/), true, ""],
      ["Signatures (président, secrétaire de séance)", R(/pr[ée]sident/, /secr[ée]taire/), false, ""],
      ["Date", null, true, ""],
    ],
    qualite: [
      ["Déclaration de qualité cultuelle (article 19-1)", R(/qualit[ée] cultuelle|19-1/), true, ""],
      ["Date", null, true, "Valable 5 ans à compter de la déclaration (en l'absence d'opposition du préfet)."],
    ],
    ri: [["Règlement intérieur", R(/r[èe]glement int[ée]rieur/), true, ""], ["Date d'adoption", null, false, ""]],
    rgpd: [
      ["Finalités des traitements", R(/finalit/), true, ""], ["Catégories de données et de personnes", R(/(cat[ée]gorie|donn[ée]es)/), true, ""],
      ["Destinataires", R(/destinataire/), true, ""], ["Durées de conservation", R(/(dur[ée]e|conserv)/), true, ""], ["Mesures de sécurité", R(/s[ée]curit/), false, ""],
    ],
    comptes: [["Bilan", R(/bilan/), true, ""], ["Compte de résultat", R(/compte de r[ée]sultat/), true, ""], ["Annexe", R(/annexe/), true, "Obligatoire pour les associations cultuelles (règlement ANC 2018-06)."], ["Date de clôture", null, true, ""]],
    inventaire: [["Biens meubles", R(/meuble|mobilier|mat[ée]riel/), true, ""], ["Biens immeubles (ou mention d'absence)", R(/immeuble|immobili|locaux|b[âa]timent/), true, ""], ["Date", null, true, ""]],
    duerp: [["Unités de travail ou postes", R(/(unit[ée]|poste|activit)/), true, ""], ["Risques évalués", R(/risque/), true, ""], ["Mesures de prévention", R(/pr[ée]vention|mesure/), true, ""], ["Date de mise à jour", null, true, "Mise à jour au moins annuelle à partir de 11 salariés, et à chaque changement important."]],
    assurance: [["Attestation d'assurance", R(/attestation|assur/), true, ""], ["Responsabilité civile", R(/responsabilit[ée] civile/), true, ""], ["Locaux / multirisque", R(/(locaux|multirisque|b[âa]timent|incendie)/), false, ""], ["Période de validité", null, true, "Le logiciel cherche « du … au … » pour fixer l'échéance."]],
    verifications: [["Type de vérification (électricité, gaz, extincteurs, alarme…)", R(/([ée]lectri|gaz|extincteur|alarme|d[ée]senfum|[ée]clairage)/), true, ""], ["Organisme ou technicien", R(/(organisme|technicien|soci[ée]t[ée]|v[ée]rificateur|intervenant)/), false, ""], ["Date de la vérification", null, true, ""]],
    registre_securite: [["Registre de sécurité", R(/registre de s[ée]curit/), true, ""], ["Date", null, true, ""]],
    commission: [["Avis de la commission (favorable / défavorable)", R(/(favorable|d[ée]favorable)/), true, ""], ["Date de la visite", null, true, ""]],
    ouverture: [["Arrêté d'autorisation d'ouverture", R(/arr[êe]t[ée]/, /ouverture|recevant du public|erp/), true, ""], ["Date", null, true, ""]],
  };

  // Motifs plus souples, pour confirmer un passage surligné à la main (formulation différente de celle attendue)
  const SOUPLE = {
    "Objet exclusivement cultuel": R(/exclusi|uniquement|seulement|unique/, /cult|religi|pri[èe]re|mosqu/),
    "Circonscription religieuse définie": R(/circonscription|territoire|communes?|ressort|secteur/),
    "Au moins 7 membres majeurs": R(/\bsept\b|\b7\b/, /majeur|18 ans|dix-huit/),
    "Membres domiciliés ou résidant dans la circonscription": R(/domicil|r[ée]sid|habit|demeur/),
    "Organe délibérant : adhésion des nouveaux membres": R(/adh[ée]|admi|admis|accept/),
    "Organe délibérant : modification des statuts": R(/modif|r[ée]vis|chang|amend/, /statut/),
    "Organe délibérant : cession des biens immobiliers": R(/cession|c[ée]d|vend|vente|ali[ée]n|disposer/),
    "Approbation annuelle des comptes et actes de gestion par l'assemblée générale": R(/compte|gestion|financ|bilan/, /approuv|approbation|contr[ôo]l|valid|vot/),
    "Ressources (cotisations, quêtes, dons…)": R(/cotisation|qu[êe]te|\bdons?\b|collecte|lib[ée]ralit/),
    "Dévolution des biens en cas de dissolution": R(/dissol|liquid/),
    "Présents, représentés ou quorum": R(/pr[ée]sent|quorum|repr[ée]sent|participant/),
    "Approbation des comptes": R(/compte|bilan|financ/, /approuv|approbation|valid|adopt|vot/),
  };
  const estPeriode = (t) => /p[ée]riode/i.test(t);
  // Liste des points de la pièce, avec leurs motifs (pour le surlignage)
  const pointsDe = (p, sit) => (POINTS[p.id] || [["Date du document", null, false, ""]]).filter((x) => !x[4] || x[4](sit));
  // Un passage surligné à la main satisfait-il le point ? → { etat: "ok" | "souple" | "non", date?, fin? }
  function confirmer(x, sel) {
    const [t, m] = x, s = String(sel || "");
    if (m === null) {
      if (estPeriode(t)) { const per = finDePeriode(s); return per ? { etat: "ok", date: per.debut, fin: per.fin } : { etat: "non" }; }
      const L = dates(s); return L.length ? { etat: "ok", date: L[0].d } : { etat: "non" };
    }
    if (m.every((r) => r.test(s))) return { etat: "ok" };
    if ((SOUPLE[t] || m).every((r) => r.test(s))) return { etat: "souple" };
    return { etat: "non" };
  }

  // Vérifie un document rattaché à une pièce. manuel : passages surlignés à la main { [point] : { texte, page, force } }
  // → { le, regles, lisible, points:[{t, ok, obl, aide, etat}], date, fin, ok, manque, main, manuel }
  // etat : auto (trouvé par le logiciel), manuel (surligné, confirmé), souple (surligné, formulation différente : à confirmer),
  //        non (surligné, non confirmé), force (validé à la main sans confirmation), absent
  function verifier(p, lu, sit, manuel = {}) {
    const base = { le: new Date().toISOString(), regles: MAJ_REGLES, lisible: !!lu.lisible, raison: lu.raison || "", manuel };
    const texte = lu.lisible ? lu.texte : "", per = lu.lisible && p.id === "assurance" ? finDePeriode(texte) : null;
    let date = lu.lisible ? dateDuDocument(p.id, texte) : "", fin = per ? per.fin : "";
    if (per) date = per.debut;
    let dateMain = false;
    if (!lu.lisible && !Object.keys(manuel).length) return { ...base, points: [], date: "", fin: "", ok: 0, manque: 0, main: 0 };
    const points = pointsDe(p, sit).map((x) => {
      const [t, m, obl, aide] = x;
      const auto = lu.lisible && (m === null ? (estPeriode(t) ? !!per : !!date) : m.every((r) => r.test(texte)));
      let etat = auto ? "auto" : "absent";
      const man = manuel[t];
      // Correction à la main, y compris d'un point trouvé : passage surligné (jugé), validation forcée, ou mention écartée
      if (man && man.rejete) etat = "rejete";
      else if (man && (man.texte || man.force)) {
        const c = man.texte ? confirmer(x, man.texte) : { etat: "non" };
        etat = c.etat === "ok" ? "manuel" : c.etat === "souple" ? "souple" : man.force ? "force" : "non";
        if (c.date) { date = c.date; dateMain = true; } if (c.fin) fin = c.fin;
      }
      return { t, obl, aide, etat, ok: ["auto", "manuel", "souple", "force"].includes(etat) };
    });
    return { ...base, points, date, dateMain, fin, ok: points.filter((x) => x.ok).length, manque: points.filter((x) => !x.ok && x.obl).length,
      main: points.filter((x) => x.etat === "souple" || x.etat === "force").length };
  }
  // Résumé court pour la vignette
  function resume(v) {
    if (!v) return null;
    if (!v.points || !v.points.length) return v.lisible === false ? { t: v.raison === "format" ? "Contenu non vérifiable (format)" : "Contenu non vérifiable (scan sans texte)", c: "neu" } : null;
    if (v.manque) return { t: `${v.manque} point(s) à revoir`, c: "warn" };
    return { t: `Contenu vérifié : ${v.ok}/${v.points.length}${v.main ? ` (${v.main} à confirmer par un professionnel)` : ""}`, c: v.main ? "warn" : "ok" };
  }
  const ETATS = { auto: ["Trouvé", "ok"], manuel: ["Surligné : confirmé", "ok"], souple: ["Surligné : formulation différente, à confirmer", "warn"], non: ["Surligné : non confirmé", "bad"], force: ["Validé à la main", "warn"], absent: ["Non trouvé", "warn"], rejete: ["Écarté à la main : absent du document", "bad"] };

  Object.assign(PC, { ETATS, SOUPLE, pointsDe, confirmer, duree, MAJ_REGLES, RESERVE, infoDate, echeanceAuto, echeanceTexte, dates, dateDuDocument, finDePeriode, POINTS, verifier, resume });
})();
