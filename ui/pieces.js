// Pièces du dossier de l'association : liste des documents à avoir (obligatoires ou conseillés selon la situation),
// état de chacun (présent, à renouveler, manquant) et modèles à compléter pour en créer certains.
// Les textes des modèles sont des bases de travail : à adapter et à faire valider (préfecture, juriste, expert-comptable).
(function () {
  "use strict";
  const RG = window.REGLES, { esc, dateFr, auj, page } = RG;

  // ---------------------------------------------------------------- Situation de l'association
  // Réglée dans Documents (« Votre situation ») ; à défaut, déduite du diagnostic de conformité.
  function situation(D) {
    const a = D.asso, R = (D.diagnostic && D.diagnostic.reponses) || {}, p = a.profil || {};
    const niv = (D.erp && D.erp.niveaux) || [];
    return {
      cultuelle: a.regime !== "1901",
      salaries: p.salaries ?? R.salaries === "oui",
      erp: p.erp ?? true,
      enfants: p.enfants ?? false,
      recus: p.recus ?? R.recus === "oui",
      etranger: R.etranger === "oui",
      cat: niv.length ? RG.categorieERP(niv).cat : null,
    };
  }
  const SITUATIONS = [["salaries", "Nous avons des salariés"], ["erp", "Nous recevons du public dans nos locaux"], ["enfants", "Nous accueillons des enfants (école, activités)"], ["recus", "Nous délivrons des reçus fiscaux"]];

  // ---------------------------------------------------------------- Liste des pièces
  // n : "obl" (obligatoire) ou "conseil" ; si : condition d'application ; val : validité en mois (au-delà : à renouveler) ;
  // modele : modèle à compléter (MODELES), acte du module Actes (« acte:… ») ou page du logiciel (« page:… »).
  const PIECES = [
    { id: "statuts", cat: "01", sous: "Statuts", t: "Statuts à jour, signés", n: "obl", modele: "statuts", aide: "La dernière version adoptée en assemblée générale, signée, et identique à celle déposée en préfecture." },
    { id: "recepisse", cat: "01", sous: "Identité (RNA, SIRET, récépissés)", t: "Récépissé de déclaration en préfecture et publication au Journal officiel", n: "obl", aide: "Téléchargeables sur le Compte Asso (lecompteasso.associations.gouv.fr) et sur journal-officiel.gouv.fr (JOAFE)." },
    { id: "dirigeants", cat: "01", sous: "Composition du bureau", t: "Liste des dirigeants (bureau et conseil d'administration)", n: "obl", modele: "dirigeants", aide: "Tout changement de dirigeant se déclare en préfecture dans les 3 mois." },
    { id: "pv_ag", cat: "01", sous: "PV d'assemblée générale", t: "PV de la dernière assemblée générale", n: "obl", val: 15, modele: "acte:pv_ag", aide: "Au moins une AG par an (approbation des comptes)." },
    { id: "registre_special", cat: "01", sous: "Déclarations en préfecture", t: "Registre spécial (modifications des statuts et des dirigeants)", n: "obl", modele: "registre_special", aide: "Tenu au siège ; on y inscrit chaque modification déclarée en préfecture et la date des récépissés." },
    { id: "qualite", cat: "01", sous: "Déclarations en préfecture", t: "Déclaration de qualité cultuelle (moins de 5 ans)", n: "obl", si: (s) => s.cultuelle, val: 60, aide: "Déclaration au préfet, valable 5 ans, sur demarches-simplifiees.fr. Renouveler au moins 6 mois avant la fin." },
    { id: "ri", cat: "01", sous: "Règlement intérieur", t: "Règlement intérieur", n: "conseil", modele: "ri", aide: "Précise les statuts : adhésion, usage des locaux, sanctions." },
    { id: "rgpd", cat: "01", sous: "Identité (RNA, SIRET, récépissés)", t: "Registre des traitements de données personnelles", n: "obl", modele: "rgpd", aide: "Les listes d'adhérents, de donateurs et d'élèves révèlent une conviction religieuse : données sensibles." },
    { id: "sirene", cat: "01", sous: "Identité (RNA, SIRET, récépissés)", t: "Avis de situation SIRENE (numéro SIRET)", n: "conseil", aide: "Nécessaire pour les subventions, les salariés et certains contrats. Téléchargeable sur avis-situation-sirene.insee.fr." },
    { id: "comptes", cat: "03", sous: "Comptes annuels et budgets", t: "Comptes annuels du dernier exercice (bilan, compte de résultat, annexe)", n: "obl", val: 18, aide: "Approuvés en assemblée générale." },
    { id: "inventaire", cat: "03", sous: "Comptes annuels et budgets", t: "État inventorié des biens (meubles et immeubles)", n: "obl", si: (s) => s.cultuelle, val: 18, modele: "inventaire", aide: "Les associations cultuelles tiennent chaque année un état de leurs biens." },
    { id: "budget", cat: "03", sous: "Comptes annuels et budgets", t: "Budget prévisionnel de l'exercice", n: "conseil", val: 12 },
    { id: "decl_recus", cat: "03", sous: "Reçus fiscaux", t: "Déclaration annuelle du nombre et du montant des reçus fiscaux", n: "obl", si: (s) => s.recus, val: 15, aide: "Le module Actes et reçus calcule les chiffres de l'année." },
    { id: "etranger", cat: "03", sous: "Ressources étrangères", t: "Déclaration au préfet des ressources venues de l'étranger (plus de 15 300 €)", n: "obl", si: (s) => s.etranger, val: 15 },
    { id: "banque", cat: "03", sous: "Banque", t: "RIB et liste des personnes habilitées sur le compte", n: "conseil" },
    { id: "contrats_travail", cat: "04", sous: "Contrats et avenants", t: "Contrats de travail et avenants signés", n: "obl", si: (s) => s.salaries, aide: "Un contrat écrit pour chaque salarié, un avenant à chaque changement (horaires, salaire, poste)." },
    { id: "rup", cat: "04", sous: "Contrats et avenants", t: "Registre unique du personnel", n: "obl", si: (s) => s.salaries, modele: "rup" },
    { id: "duerp", cat: "04", sous: "URSSAF et déclarations", t: "Document unique d'évaluation des risques (DUERP)", n: "obl", si: (s) => s.salaries, val: 12, modele: "duerp", aide: "Obligatoire dès le premier salarié ; mis à jour au moins une fois par an (à partir de 11 salariés) et à chaque changement important." },
    { id: "urssaf", cat: "04", sous: "URSSAF et déclarations", t: "Attestation d'affiliation URSSAF (ou Chèque emploi associatif)", n: "obl", si: (s) => s.salaries },
    { id: "mutuelle", cat: "04", sous: "Contrats et avenants", t: "Contrat de complémentaire santé collective", n: "obl", si: (s) => s.salaries },
    { id: "assurance", cat: "05", sous: "Assurances", t: "Attestation d'assurance de l'année (responsabilité civile et locaux)", n: "obl", val: 12 },
    { id: "propriete", cat: "05", sous: "Propriété et baux", t: "Acte de propriété (acte de vente) ou bail", n: "conseil" },
    { id: "plans", cat: "05", sous: "Plans", t: "Plans du bâtiment", n: "conseil" },
    { id: "registre_securite", cat: "05", sous: "Sécurité ERP", t: "Registre de sécurité", n: "obl", si: (s) => s.erp, val: 12, modele: "page:securite", aide: "Tenu dans le module Sécurité ERP ; enregistrez-en le PDF ici une fois par an." },
    { id: "ouverture", cat: "05", sous: "Sécurité ERP", t: "Arrêté d'autorisation d'ouverture au public", n: "obl", si: (s) => s.erp, aide: "Délivré par le maire à l'ouverture ou après travaux." },
    { id: "commission", cat: "05", sous: "Sécurité ERP", t: "PV de la dernière visite de la commission de sécurité", n: "obl", si: (s) => s.erp && s.cat && s.cat < 5, aide: "Visites périodiques pour les établissements de 1re à 4e catégorie." },
    { id: "verifications", cat: "05", sous: "Sécurité ERP", t: "Rapports de vérification (électricité, gaz, extincteurs, alarme)", n: "obl", si: (s) => s.erp, val: 12 },
    { id: "rpa", cat: "05", sous: "Sécurité ERP", t: "Registre public d'accessibilité", n: "obl", si: (s) => s.erp, modele: "rpa", aide: "Consultable par le public, à l'accueil ou en ligne." },
    { id: "evacuation", cat: "05", sous: "Plans", t: "Plans d'évacuation et consignes affichés", n: "conseil", si: (s) => s.erp, modele: "page:affichage" },
    { id: "autorisations", cat: "06", sous: "Inscriptions", t: "Fiches d'inscription et autorisations parentales", n: "obl", si: (s) => s.enfants, modele: "autorisation" },
    { id: "surete", cat: "06", sous: "Sécurité des enfants", t: "Procédure de mise en sûreté et d'évacuation des enfants", n: "conseil", si: (s) => s.enfants, val: 12, modele: "surete" },
    { id: "ri_ecole", cat: "06", sous: "Règlement intérieur", t: "Règlement intérieur de l'école", n: "conseil", si: (s) => s.enfants },
  ];

  function etat(D) {
    const s = situation(D), docs = D.documents || [];
    return PIECES.filter((p) => !p.si || p.si(s)).map((p) => {
      const l = docs.filter((d) => d.piece === p.id && !d.biblio).sort((x, y) => (y.date || y.ajoute_le).localeCompare(x.date || x.ajoute_le) || String(y.ajoute_le).localeCompare(String(x.ajoute_le)));
      const d = l[0];
      let e = "manquant", detail = p.n === "obl" ? "Manquant" : "Non fourni";
      if (d) {
        // Échéance : celle indiquée sur le document, sinon date + durée de validité de la pièce
        const ref = d.date || d.ajoute_le.slice(0, 10), ech = d.echeance || (p.val ? RG.ajoutMois(ref, p.val) : "");
        if (ech && ech < auj()) { e = "perime"; detail = `À renouveler (échéance du ${dateFr(ech)})`; } else { e = "ok"; detail = `${d.date ? "Du " + dateFr(d.date) : "Ajouté le " + dateFr(ref)}${l.length > 1 ? ` · ${l.length} versions` : ""}`; }
      }
      const feu = e === "ok" ? "ok" : e === "perime" ? "warn" : p.n === "obl" ? "bad" : "neu";
      return { ...p, doc: d, nb: l.length, etat: e, feu, detail };
    });
  }

  // ---------------------------------------------------------------- Modèles à compléter
  // champs : [clé, libellé, type, valeur par défaut, obligatoire] ; liste : tableau de lignes ; html(asso, valeurs, lignes) : corps du document ;
  // signataires(asso, valeurs) : personnes qui signent (signature manuscrite sur le papier ou électronique dans le logiciel).
  const lignesTexte = (t) => esc(t).split(/\r?\n/).filter((x) => x.trim()).map((x) => `<li>${x}</li>`).join("");
  const para = (t) => esc(t).split(/\r?\n\s*\r?\n/).map((x) => `<p>${x.replace(/\r?\n/g, "<br>")}</p>`).join("");
  const tableau = (cols, lignes) => `<table><tr>${cols.map((c) => `<th>${esc(c[1])}</th>`).join("")}</tr>${lignes.map((l) => `<tr>${cols.map((c) => `<td>${esc(l[c[0]] || "")}</td>`).join("")}</tr>`).join("")}</table>`;
  const fait = (a, v) => `<p style="margin-top:8mm">Fait à ${esc(v.ville || a.ville || "……………")}, le ${v.date ? dateFr(v.date) : dateFr(auj())}.</p>`;
  const note = (t) => `<p class="note">${t}</p>`;
  const art = (n, titre, corps) => `<h2>Article ${n} — ${esc(titre)}</h2>${corps}`;

  const MODELES = {
    statuts: {
      nom: "Statuts", aide: "Modèle de statuts à adapter à votre fonctionnement. Les statuts adoptés doivent être déposés en préfecture (Compte Asso) dans les 3 mois.",
      champs: [["type", "Type d'association", "select", ["Association cultuelle (loi de 1905)", "Association loi 1901"], true], ["nom", "Dénomination", "text", (a) => a.nom, true], ["sigle", "Sigle", "text", (a) => a.sigle],
        ["siege", "Siège social (adresse complète)", "text", (a) => [a.adresse, a.code_postal, a.ville].filter(Boolean).join(" "), true],
        ["circonscription", "Circonscription religieuse (communes ou territoire couverts)", "text", (a) => a.ville ? `${a.ville} et ses environs` : "", false],
        ["objet", "Objet", "textarea", (a, v) => (v.type || "").includes("1901") ? "promouvoir la culture et la langue arabes, organiser des activités culturelles, éducatives et sociales, et favoriser le lien entre les habitants." : "subvenir aux frais, à l'entretien et à l'exercice public du culte musulman, notamment par l'acquisition, la construction, la location et l'entretien d'un lieu de culte, la rémunération des ministres du culte et l'organisation des célébrations religieuses.", true],
        ["cotisation", "Cotisation", "text", "fixée chaque année par l'assemblée générale"], ["ag_convocation", "Délai de convocation de l'AG", "text", "quinze jours au moins avant la date"],
        ["quorum", "Quorum de l'AG ordinaire", "text", "le quart des membres"], ["ca", "Conseil d'administration", "text", "de 3 à 12 membres élus pour 3 ans par l'assemblée générale, rééligibles"],
        ["bureau", "Bureau", "text", "un président, un secrétaire, un trésorier et, si besoin, leurs adjoints"],
        ["date", "Date d'adoption (assemblée générale)", "date", "", true], ["ville", "Fait à", "text", (a) => a.ville, true],
        ["president", "Président", "text", (a) => a.president, true], ["secretaire", "Secrétaire", "text", (a) => a.secretaire, true]],
      titre: (a, v) => `Statuts — ${v.nom || ""}`,
      html: (a, v) => {
        const c = !(v.type || "").includes("1901"); let n = 0; const A = (t, x) => art(++n, t, x);
        return `<p>${c ? "Association cultuelle régie par la loi du 9 décembre 1905 concernant la séparation des Églises et de l'État et par la loi du 1er juillet 1901." : "Association régie par la loi du 1er juillet 1901 et le décret du 16 août 1901."}</p>`
          + A("Dénomination", `<p>Il est fondé entre les adhérents aux présents statuts une association dénommée <b>${esc(v.nom)}</b>${v.sigle ? ` (sigle : ${esc(v.sigle)})` : ""}.</p>`)
          + A("Objet", `<p>L'association a pour objet ${c ? "exclusif " : ""}de ${esc(String(v.objet || "").replace(/^de\s+/i, ""))}</p>${c ? "<p>Elle n'exerce aucune activité étrangère à l'exercice du culte et ne porte pas atteinte à l'ordre public.</p>" : ""}`)
          + A("Siège", `<p>Le siège est fixé : ${esc(v.siege)}. Il peut être transféré par décision du conseil d'administration, ratifiée par l'assemblée générale.</p>`)
          + (c ? A("Circonscription religieuse", `<p>La circonscription religieuse de l'association est : ${esc(v.circonscription || "……………")}.</p>`) : "")
          + A("Durée", "<p>La durée de l'association est illimitée.</p>")
          + A("Membres", `<p>L'association se compose de membres ${c ? "majeurs, domiciliés ou résidant dans la circonscription religieuse, au nombre de sept au moins" : "actifs, à jour de leur cotisation"}. L'admission de tout nouveau membre est décidée par ${c ? "l'assemblée générale (organe délibérant)" : "le conseil d'administration"}, sur demande écrite.</p>`)
          + A("Perte de la qualité de membre", "<p>La qualité de membre se perd par la démission, le décès, le non-paiement de la cotisation ou la radiation prononcée pour motif grave par le conseil d'administration, l'intéressé ayant été invité à présenter ses explications.</p>")
          + A("Ressources", `<p>Les ressources de l'association comprennent : ${c ? "les cotisations, le produit des quêtes et collectes pour les frais du culte, les rétributions pour les cérémonies et services religieux, les dons et legs, le revenu de ses biens, et toute ressource autorisée par la loi. Elle ne reçoit aucune subvention publique, sauf pour les réparations des édifices affectés au culte dans les cas prévus par la loi" : "les cotisations, les subventions, les dons, le produit de ses activités et toute ressource autorisée par la loi"}.</p><p>La cotisation est ${esc(v.cotisation)}.</p>`)
          + A("Assemblée générale ordinaire", `<p>L'assemblée générale comprend tous les membres. Elle se réunit au moins une fois par an, sur convocation adressée ${esc(v.ag_convocation)}, avec l'ordre du jour. Elle entend le rapport moral et le rapport financier, approuve les comptes de l'exercice${c ? " et les actes de gestion financière et d'administration des biens" : ""}, vote le budget et élit les membres du conseil d'administration.</p><p>Elle délibère valablement si ${esc(v.quorum)} au moins sont présents ou représentés ; à défaut, une nouvelle assemblée est convoquée et délibère quel que soit le nombre de présents. Les décisions sont prises à la majorité des voix des membres présents ou représentés.</p>${c ? "<p>L'assemblée générale décide notamment de l'adhésion des nouveaux membres, de toute modification des statuts, de la cession de tout bien immobilier et, s'il y a lieu, du recrutement d'un ministre du culte.</p>" : ""}`)
          + A("Assemblée générale extraordinaire", "<p>Elle est seule compétente pour modifier les statuts, décider la dissolution ou la fusion. Elle délibère à la majorité des deux tiers des membres présents ou représentés.</p>")
          + A("Conseil d'administration", `<p>L'association est administrée par un conseil d'administration ${esc(v.ca)}. Il se réunit au moins deux fois par an et chaque fois que le président le juge utile. Il prend toutes les décisions qui ne relèvent pas de l'assemblée générale.</p>`)
          + A("Bureau", `<p>Le conseil d'administration élit parmi ses membres un bureau composé de ${esc(v.bureau)}. Le président représente l'association en justice et dans tous les actes de la vie civile ; le trésorier tient les comptes ; le secrétaire tient les procès-verbaux et le registre spécial.</p>`)
          + A("Gratuité des fonctions", "<p>Les fonctions des membres du conseil d'administration et du bureau sont bénévoles ; seuls les frais engagés pour l'association, sur justificatifs, peuvent être remboursés.</p>")
          + A("Comptabilité", `<p>Il est tenu une comptabilité ${c ? "faisant apparaître annuellement un compte de résultat, un bilan et une annexe, ainsi qu'un état inventorié des biens meubles et immeubles" : "en recettes et en dépenses, présentée chaque année à l'assemblée générale"}.</p>`)
          + A("Règlement intérieur", "<p>Un règlement intérieur peut être établi par le conseil d'administration et approuvé par l'assemblée générale.</p>")
          + A("Dissolution", `<p>En cas de dissolution, l'assemblée générale extraordinaire désigne un ou plusieurs liquidateurs. L'actif net est attribué ${c ? "à une ou plusieurs associations cultuelles poursuivant un objet similaire" : "à une ou plusieurs associations poursuivant un but similaire"}, conformément à la loi.</p>`)
          + `<p style="margin-top:6mm">Statuts adoptés par l'assemblée générale du ${dateFr(v.date)}.</p>` + fait(a, v)
          + note("Modèle à adapter et à faire valider. Références : loi du 9 décembre 1905 (articles 18 et 19) et loi du 1er juillet 1901.");
      },
      signataires: (a, v) => [["Le président", v.president], ["Le secrétaire", v.secretaire]],
    },
    dirigeants: {
      nom: "Liste des dirigeants", aide: "Liste des personnes chargées de l'administration, à joindre à toute déclaration de changement en préfecture.",
      champs: [["date", "Date de l'élection (AG ou CA)", "date", "", true], ["instance", "Élus par", "select", ["l'assemblée générale", "le conseil d'administration"]], ["ville", "Fait à", "text", (a) => a.ville, true]],
      liste: { cle: "membres", titre: "Dirigeants", colonnes: [["fonction", "Fonction"], ["nom", "Nom et prénom"], ["profession", "Profession"], ["nationalite", "Nationalité"], ["adresse", "Adresse"]],
        defaut: (a) => [["Président(e)", a.president], ["Trésorier(e)", a.tresorier], ["Secrétaire", a.secretaire]].map(([f, n]) => ({ fonction: f, nom: n || "", profession: "", nationalite: "", adresse: "" })), requis: ["fonction", "nom", "adresse"] },
      titre: () => "Liste des personnes chargées de l'administration",
      html: (a, v, L) => `<p>Composition du bureau et du conseil d'administration élus par ${esc(v.instance)} du ${dateFr(v.date)}.</p>${tableau(MODELES.dirigeants.liste.colonnes, L)}${fait(a, v)}`,
      signataires: (a) => [["Le président", a.president]],
    },
    registre_special: {
      nom: "Registre spécial", aide: "Imprimez-le, faites coter et parapher chaque page par le président, et complétez-le à chaque modification déclarée.",
      champs: [["ouvert", "Registre ouvert le", "date", "", true]],
      liste: { cle: "modifs", titre: "Modifications", colonnes: [["date", "Date de la décision"], ["instance", "Instance (AG, CA)"], ["objet", "Modification (statuts, dirigeants, siège)"], ["declaration", "Déclarée en préfecture le"], ["recepisse", "Récépissé du"]], defaut: () => [{}, {}, {}], requis: ["date", "objet"] },
      titre: () => "Registre spécial",
      html: (a, v, L) => `<p>Registre prévu par l'article 5 de la loi du 1er juillet 1901 et l'article 6 du décret du 16 août 1901, ouvert le ${dateFr(v.ouvert)}. Y sont consignés les changements dans l'administration et les modifications des statuts, avec les dates des récépissés.</p>${tableau(MODELES.registre_special.liste.colonnes, [...L, ...Array.from({ length: Math.max(0, 12 - L.length) }, () => ({}))])}`,
      signataires: (a) => [["Le président (cote et paraphe)", a.president]],
    },
    ri: {
      nom: "Règlement intérieur", aide: "Complète les statuts ; approuvé par l'assemblée générale.",
      champs: [["adhesion", "Adhésion", "textarea", "La demande d'adhésion est faite par écrit. Elle est examinée selon les statuts. L'adhésion vaut acceptation des statuts et du présent règlement.", true],
        ["cotisation", "Cotisation", "textarea", "Le montant et les modalités de la cotisation sont fixés chaque année par l'assemblée générale. Elle est payable en une ou plusieurs fois."],
        ["locaux", "Usage des locaux", "textarea", "Les locaux sont ouverts aux horaires affichés. Chacun respecte le calme, la propreté et le matériel. Les chaussures sont rangées dans les espaces prévus. Il est interdit de fumer dans l'enceinte. Les enfants restent sous la responsabilité de leurs parents en dehors des activités encadrées."],
        ["securite", "Sécurité", "textarea", "Les consignes de sécurité affichées s'imposent à tous. Les issues de secours restent dégagées. Toute anomalie est signalée à un responsable."],
        ["activites", "Activités et école", "textarea", "Les activités (cours, événements) ont chacune leurs modalités d'inscription. L'école dispose de son propre règlement."],
        ["sanctions", "Sanctions", "textarea", "Le non-respect du règlement peut entraîner un avertissement, puis la radiation prononcée selon les statuts, l'intéressé ayant été entendu."],
        ["date", "Approuvé par l'assemblée générale du", "date", "", true], ["ville", "Fait à", "text", (a) => a.ville, true]],
      titre: () => "Règlement intérieur",
      html: (a, v) => [["Adhésion", v.adhesion], ["Cotisation", v.cotisation], ["Usage des locaux", v.locaux], ["Sécurité", v.securite], ["Activités", v.activites], ["Sanctions", v.sanctions]].filter(([, t]) => t).map(([t, x], i) => art(i + 1, t, para(x))).join("") + fait(a, v),
      signataires: (a) => [["Le président", a.president], ["Le secrétaire", a.secretaire]],
    },
    inventaire: {
      nom: "État inventorié des biens", aide: "Biens immobiliers, mobilier, matériel, véhicules et fonds placés, à la clôture de l'exercice.",
      champs: [["cloture", "Date de clôture de l'exercice", "date", "", true], ["ville", "Fait à", "text", (a) => a.ville, true]],
      liste: { cle: "biens", titre: "Biens", colonnes: [["designation", "Désignation"], ["nature", "Nature (immeuble, mobilier, véhicule, fonds)"], ["lieu", "Situation"], ["acquis", "Acquis le"], ["valeur", "Valeur (€)"], ["observation", "Observations"]],
        defaut: () => [{ designation: "Lieu de culte", nature: "Immeuble" }, { designation: "Mobilier de la salle de prière", nature: "Mobilier" }, { designation: "Sonorisation", nature: "Matériel" }], requis: ["designation", "nature"] },
      titre: (a, v) => `État inventorié des biens au ${dateFr(v.cloture)}`,
      html: (a, v, L) => { const tot = L.reduce((s, l) => s + (Number(String(l.valeur || "").replace(/\s/g, "").replace(",", ".")) || 0), 0);
        return `<p>État des biens meubles et immeubles de l'association à la clôture de l'exercice.</p>${tableau(MODELES.inventaire.liste.colonnes, L)}<p><b>Valeur totale déclarée : ${tot.toLocaleString("fr-FR", { style: "currency", currency: "EUR" })}</b></p>${fait(a, v)}`; },
      signataires: (a) => [["Le trésorier", a.tresorier], ["Le président", a.president]],
    },
    rup: {
      nom: "Registre unique du personnel", aide: "Une ligne par salarié, dans l'ordre des embauches ; les mentions ne doivent jamais être effacées. Conserver 5 ans après le départ.",
      champs: [["date", "Mis à jour le", "date", (a) => auj(), true]],
      liste: { cle: "salaries", titre: "Salariés", colonnes: [["nom", "Nom et prénom"], ["naissance", "Né(e) le"], ["sexe", "Sexe"], ["nationalite", "Nationalité"], ["emploi", "Emploi et qualification"], ["contrat", "Contrat (CDI, CDD, temps partiel)"], ["entree", "Entrée le"], ["sortie", "Sortie le"]], defaut: () => [{}], requis: ["nom", "emploi", "entree"] },
      titre: () => "Registre unique du personnel",
      html: (a, v, L) => `<p>Registre tenu en application des articles L. 1221-13 et D. 1221-23 du code du travail. Mis à jour le ${dateFr(v.date)}.</p>${tableau(MODELES.rup.liste.colonnes, L)}${note("Pour un salarié étranger : type et numéro du titre autorisant à travailler. Pour un CDD, un temps partiel ou un apprenti : le préciser dans la colonne contrat.")}`,
      signataires: () => [],
    },
    duerp: {
      nom: "Document unique d'évaluation des risques", aide: "Recense les risques pour les salariés (et bénévoles) par poste et les actions de prévention. Gravité et probabilité de 1 (faible) à 4 (forte).",
      champs: [["date", "Date de mise à jour", "date", (a) => auj(), true], ["effectif", "Nombre de salariés", "number", "", true], ["redacteur", "Rédigé par", "text", (a) => a.president, true], ["ville", "Fait à", "text", (a) => a.ville, true]],
      liste: { cle: "risques", titre: "Risques", colonnes: [["unite", "Poste ou lieu"], ["risque", "Risque"], ["gravite", "Gravité (1-4)"], ["proba", "Probabilité (1-4)"], ["existant", "Mesures en place"], ["action", "Action à mener"], ["qui", "Responsable"], ["quand", "Échéance"]],
        defaut: () => [
          { unite: "Salle de prière", risque: "Incendie, évacuation d'un public nombreux", gravite: "4", proba: "1", existant: "Extincteurs, issues balisées", action: "Exercice d'évacuation annuel" },
          { unite: "Salle d'ablutions", risque: "Chute sur sol mouillé", gravite: "2", proba: "3", existant: "", action: "Tapis antidérapants, nettoyage régulier" },
          { unite: "Entretien", risque: "Produits d'entretien (irritation)", gravite: "2", proba: "2", existant: "", action: "Gants, fiches de sécurité, rangement fermé" },
          { unite: "Entretien", risque: "Travail en hauteur, port de charges", gravite: "3", proba: "2", existant: "", action: "Escabeau conforme, chariot" },
          { unite: "Accueil", risque: "Agression, incivilités", gravite: "3", proba: "1", existant: "", action: "Procédure d'alerte, ne jamais être seul à la fermeture" },
          { unite: "Enseignement", risque: "Fatigue vocale, stress", gravite: "1", proba: "2", existant: "", action: "Pauses, effectifs par classe limités" },
        ], requis: ["unite", "risque"] },
      titre: () => "Document unique d'évaluation des risques professionnels",
      html: (a, v, L) => `<p>Document établi en application des articles R. 4121-1 et suivants du code du travail. Effectif : ${esc(v.effectif)} salarié(s). Mise à jour du ${dateFr(v.date)}, par ${esc(v.redacteur)}.</p>
        ${tableau([...MODELES.duerp.liste.colonnes.slice(0, 4), ["_c", "Criticité"], ...MODELES.duerp.liste.colonnes.slice(4)], L.map((l) => ({ ...l, _c: String((Number(l.gravite) || 0) * (Number(l.proba) || 0) || "") })))}
        ${note("Criticité = gravité × probabilité : à partir de 9, action prioritaire. Le document est tenu à la disposition des salariés, du médecin du travail et de l'inspection du travail ; conserver les versions successives 40 ans.")}${fait(a, v)}`,
      signataires: (a) => [["L'employeur", a.president]],
    },
    rpa: {
      nom: "Registre public d'accessibilité", aide: "Informe le public sur l'accessibilité du lieu et des prestations (arrêté du 19 avril 2017).",
      champs: [["conformite", "Situation", "select", ["L'établissement est conforme aux règles d'accessibilité", "Un agenda d'accessibilité programmée (Ad'AP) est en cours", "Une dérogation a été accordée"], true],
        ["pieces", "Pièce justificative (attestation, Ad'AP, arrêté de dérogation) et date", "text", "", true],
        ["prestations", "Prestations proposées et accès", "textarea", "Accès de plain-pied ou par rampe à l'entrée principale.\nSalle de prière accessible ; chaises à disposition.\nSanitaires et salle d'ablutions : préciser s'ils sont adaptés.\nUn bénévole peut accompagner sur demande.", true],
        ["maintenance", "Entretien des équipements d'accessibilité", "textarea", "Rampe et main courante vérifiées chaque mois ; signalétique contrôlée lors des rondes de sécurité."],
        ["formation", "Accueil des personnes handicapées (sensibilisation des bénévoles)", "textarea", "Les bénévoles de l'accueil ont reçu la plaquette « Bien accueillir les personnes handicapées »."],
        ["contact", "Contact", "text", (a) => [a.tel, a.email].filter(Boolean).join(" · ")], ["date", "Mis à jour le", "date", (a) => auj(), true]],
      titre: () => "Registre public d'accessibilité",
      html: (a, v) => `<div class="cadre"><b>${esc(v.conformite)}</b><br>${esc(v.pieces)}</div><h2>Prestations et accès</h2><ul>${lignesTexte(v.prestations)}</ul><h2>Entretien des équipements</h2>${para(v.maintenance)}<h2>Accueil</h2>${para(v.formation)}${v.contact ? `<p>Contact : ${esc(v.contact)}</p>` : ""}<p>Mis à jour le ${dateFr(v.date)}.</p>`,
      signataires: () => [],
    },
    autorisation: {
      nom: "Fiche d'inscription et autorisations parentales", aide: "Une fiche par enfant, remplie et signée par un responsable légal. Le modèle s'imprime vierge : seuls l'année et les activités sont pré-remplies.",
      champs: [["annee", "Année scolaire", "text", () => { const d = new Date(), y = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-${y + 1}`; }, true], ["activite", "Activité", "text", "Cours d'arabe et d'éducation religieuse", true],
        ["conservation", "Durée de conservation des données", "text", "jusqu'à la fin de l'année scolaire suivante"]],
      titre: (a, v) => `Fiche d'inscription ${v.annee}`,
      html: (a, v) => { const l = (t) => `<tr><th style="width:55mm">${t}</th><td></td></tr>`;
        return `<p>${esc(v.activite)} — année ${esc(v.annee)}</p><h2>Enfant</h2><table>${["Nom et prénom", "Date de naissance", "Classe / niveau"].map(l).join("")}</table>
        <h2>Responsables légaux</h2><table>${["Nom et prénom (1)", "Téléphone et e-mail (1)", "Nom et prénom (2)", "Téléphone et e-mail (2)", "Adresse"].map(l).join("")}</table>
        <h2>Santé</h2><table>${["Allergies, traitement, régime", "Médecin traitant", "Personne à prévenir en urgence"].map(l).join("")}</table>
        <h2>Autorisations</h2><table>
        <tr><td>J'autorise les responsables à prendre, en cas d'urgence, toute mesure nécessaire (appel au 15, transport à l'hôpital).</td><td style="width:30mm">☐ Oui ☐ Non</td></tr>
        <tr><td>J'autorise mon enfant à repartir seul après l'activité.</td><td>☐ Oui ☐ Non</td></tr>
        <tr><td>Personnes autorisées à venir chercher l'enfant : ………………………………………………</td><td></td></tr>
        <tr><td>J'autorise la prise de photos de mon enfant lors des activités, pour un usage interne uniquement (aucune diffusion publique).</td><td>☐ Oui ☐ Non</td></tr></table>
        ${note(`Données utilisées uniquement pour l'inscription et la sécurité de l'enfant, accessibles aux seuls responsables de l'activité, conservées ${esc(v.conservation)}. Vous pouvez y accéder, les faire corriger ou supprimer en vous adressant à l'association${a.email ? " (" + esc(a.email) + ")" : ""}.`)}
        <p style="margin-top:6mm">Fait à ……………………, le ……………………</p>`; },
      signataires: () => [["Le responsable légal", ""]],
    },
    surete: {
      nom: "Procédure de mise en sûreté et d'évacuation", aide: "Consignes pour l'encadrement des enfants : évacuation (incendie) et confinement (danger extérieur). À afficher et à exercer au moins une fois par an.",
      champs: [["responsable", "Responsable sécurité pendant les cours", "text", "", true], ["suppleant", "Suppléant", "text"], ["rassemblement", "Point de rassemblement (évacuation)", "text", "", true],
        ["confinement", "Lieu de confinement (pièce fermant à clé, sans vitrage côté rue)", "text", "", true], ["alerte_evac", "Signal d'évacuation", "text", "Alarme incendie ou trois coups de sifflet longs"], ["alerte_conf", "Signal de confinement", "text", "Annonce orale « confinement » de classe en classe"],
        ["date", "Date", "date", (a) => auj(), true]],
      titre: () => "Procédure de mise en sûreté des enfants",
      html: (a, v) => `<div class="cadre"><b>Responsable :</b> ${esc(v.responsable)}${v.suppleant ? ` · <b>Suppléant :</b> ${esc(v.suppleant)}` : ""}<br><b>Urgences :</b> 15 (SAMU) · 17 (police) · 18 (pompiers) · 112</div>
        <h2>Évacuation (incendie, fumée)</h2><p>Signal : ${esc(v.alerte_evac)}.</p><ol><li>L'enseignant prend la liste d'appel et fait sortir les enfants en rang, sans courir, par l'issue la plus proche.</li><li>Ne jamais revenir en arrière ; fermer les portes sans les verrouiller.</li><li>Rejoindre le point de rassemblement : <b>${esc(v.rassemblement)}</b>.</li><li>Faire l'appel et signaler immédiatement tout enfant manquant au responsable.</li><li>Ne remettre les enfants qu'aux personnes autorisées.</li></ol>
        <h2>Confinement (danger à l'extérieur)</h2><p>Signal : ${esc(v.alerte_conf)}.</p><ol><li>Faire entrer tous les enfants, fermer et verrouiller les accès.</li><li>Se rendre dans : <b>${esc(v.confinement)}</b> ; s'éloigner des portes et fenêtres, éteindre la lumière, couper la sonnerie des téléphones.</li><li>Garder le silence, faire l'appel, prévenir le 17 si nécessaire.</li><li>Ne sortir que sur instruction des forces de l'ordre ou du responsable.</li></ol>
        <h2>Après l'événement</h2><p>Informer les familles, consigner l'événement (date, déroulé, difficultés) et en tirer les enseignements. Exercice au moins une fois par an, noté dans le registre de sécurité.</p><p>Mis à jour le ${dateFr(v.date)}.</p>`,
      signataires: (a, v) => [["Le responsable sécurité", v.responsable], ["Le président", a.president]],
    },
    rgpd: {
      nom: "Registre des traitements de données personnelles", aide: "Une ligne par fichier (adhérents, donateurs, élèves…). Les données révélant une conviction religieuse sont sensibles : accès limité, pas de communication à l'extérieur sans consentement.",
      champs: [["responsable", "Responsable du traitement (représentant légal)", "text", (a) => a.president, true], ["contact", "Contact pour exercer ses droits", "text", (a) => a.email, true], ["date", "Mis à jour le", "date", (a) => auj(), true]],
      liste: { cle: "traitements", titre: "Traitements", colonnes: [["nom", "Traitement"], ["finalite", "Finalité"], ["base", "Base légale"], ["donnees", "Données"], ["personnes", "Personnes concernées"], ["acces", "Qui y accède"], ["duree", "Conservation"], ["securite", "Sécurité"]],
        defaut: () => [
          { nom: "Adhérents et cotisations", finalite: "Gestion des membres, AG, cotisations", base: "Intérêt légitime ; art. 9.2.d RGPD (membres)", donnees: "Identité, coordonnées, cotisations", personnes: "Membres", acces: "Bureau", duree: "Durée de l'adhésion + 3 ans", securite: "Accès par mot de passe, sauvegarde chiffrée" },
          { nom: "Donateurs et reçus fiscaux", finalite: "Délivrance des reçus fiscaux", base: "Obligation légale", donnees: "Identité, adresse, montants", personnes: "Donateurs", acces: "Trésorier", duree: "6 ans", securite: "Sauvegarde chiffrée" },
          { nom: "Élèves de l'école", finalite: "Inscriptions, suivi, sécurité des enfants", base: "Contrat ; consentement des parents", donnees: "Identité, responsables, santé (allergies)", personnes: "Élèves et parents", acces: "Direction de l'école, enseignants", duree: "Fin de l'année scolaire suivante", securite: "Accès par rôle" },
          { nom: "Inscriptions aux événements", finalite: "Organisation (Aïd, iftar, sorties)", base: "Consentement", donnees: "Identité, téléphone", personnes: "Participants", acces: "Organisateurs", duree: "1 an après l'événement", securite: "Accès par mot de passe" },
        ], requis: ["nom", "finalite", "duree"] },
      titre: () => "Registre des activités de traitement",
      html: (a, v, L) => `<p>Registre tenu en application de l'article 30 du règlement général sur la protection des données (RGPD). Responsable : ${esc(a.nom)}, représentée par ${esc(v.responsable)}. Contact : ${esc(v.contact)}. Mise à jour du ${dateFr(v.date)}.</p>${tableau(MODELES.rgpd.liste.colonnes, L)}${note("Aucun transfert hors de l'Union européenne sans vérification. En cas de fuite de données, notification à la CNIL sous 72 heures.")}`,
      signataires: () => [],
    },
  };

  window.PIECES = { PIECES, MODELES, SITUATIONS, situation, etat };
})();
