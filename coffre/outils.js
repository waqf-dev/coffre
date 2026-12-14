// Description des outils libres que le Coffre sait sauvegarder : connexion, tables à copier (dans l'ordre de restauration),
// Jamais sauvegardées : secrets HelloAsso (helloasso_etat, helloasso_token), sessions, journaux d'échecs de connexion. Les jetons de liaison ne sont gardés que sous forme d'empreinte.
// colonnes « tableau » (text[] côté base, utile pour le fichier de restauration).
// Une table absente ou illisible est notée dans la sauvegarde et n'empêche pas le reste.
"use strict";

const tel = (s) => String(s || "").replace(/\D/g, "").replace(/^33(?=\d{9}$)/, "0");

const OUTILS = {
  madrassa: {
    nom: "Madrassa",
    aide: "Identifiant de l'administrateur (téléphone, e-mail ou code) ; code de l'application d'authentification demandé ensuite.",
    email: (s) => { const x = String(s || "").trim().toLowerCase(); if (x.includes("@")) return x; if (/^\+?[\d\s.-]{9,}$/.test(x)) return tel(x) + "@madrassa.invalid"; return x + "@madrassa.invalid"; },
    tables: ["parametres", "families", "profiles", "students", "classes", "class_students", "attendance", "grades", "tarifs", "cotisations", "payments",
      "pending_changes", "audit_log", "bareme_cotisation", "relances", "paiements_en_ligne", "family_private", "appareils", "notifications", "appels",
      "ecarts_presence", "virements_permanents", "virements_recus", "envois_identifiants", "demandes_acces", "classes_alias", "periodes_vacances", "jours_cours",
      "paiements_helloasso_libres", "paiements_historique", "suppressions_paiement", "suppressions_paiement_validations", "incidents", "bulletins",
      "emploi_du_temps", "absences_profs", "permanences", "suggestions", "matieres_masquees", "campagnes_inscription", "demandes_inscription",
      "demandes_inscription_impaye", "consentements_rgpd", "suggestions_externes_recues"],
    ordre: { class_students: "class_id,student_id", cotisations: "family_id,annee_scolaire" },
    tableaux: {},
    comptes: null,
  },
  cotisations: {
    nom: "Cotisations",
    aide: "E-mail (ou numéro de portable) et mot de passe d'un responsable, de préférence l'administrateur.",
    email: (s) => { const x = String(s || "").trim().toLowerCase(); return x.includes("@") ? x : tel(x) + "@cotisations.invalid"; },
    tables: ["structure", "adherents", "engagements", "cotisations", "relances"],
    ordre: {},
    tableaux: { structure: ["modes"] },
    comptes: "liste_responsables",
  },
  ramadhan: {
    nom: "Ramadhan",
    aide: "Numéro de portable et mot de passe d'un responsable.",
    email: (s) => tel(s) + "@ramadhan.invalid",
    tables: ["structure", "saisons", "iftar_jours", "iftar_inscriptions", "besoins", "fournisseurs", "denrees", "beneficiaires", "boucheries", "equipes",
      "cheques", "depenses", "recettes", "helloasso_paiements"],
    ordre: {},
    tableaux: { equipes: ["quartiers"] },
    comptes: "liste_responsables",
  },
  reservations: {
    nom: "Réservations",
    aide: "Numéro de portable et mot de passe de l'administrateur.",
    email: (s) => tel(s) + "@reservations.invalid",
    tables: ["structure", "evenements", "champs", "reservations", "codes_pointage", "jetons"],
    ordre: {},
    tableaux: { champs: ["options"] },
    comptes: "liste_responsables",
  },
  aid: {
    nom: "Aïd",
    aide: "Numéro de portable et mot de passe de l'administrateur.",
    email: (s) => tel(s) + "@aid.invalid",
    tables: ["structure", "campagnes", "quotas", "reservations", "moutons", "paiements", "jetons"],
    ordre: {},
    tableaux: { campagnes: ["modes"] },
    comptes: "liste_responsables",
  },
};

module.exports = { OUTILS };
