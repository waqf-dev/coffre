// Tableaux de bord hors ligne, calculés à partir d'une sauvegarde (même logique que l'accueil de chaque outil).
// Chaque outil : choix (campagne, événement, saison, année) → tuiles + tableaux.
(function () {
  "use strict";
  const eur = (n) => Number(n || 0).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
  const nb = (n) => Number(n || 0).toLocaleString("fr-FR");
  const somme = (l, f) => l.reduce((s, x) => s + (Number(f(x)) || 0), 0);
  const pct = (a, b) => (b ? Math.round((a / b) * 100) + " %" : "");
  const date = (d) => (d ? new Date(String(d).length === 10 ? d + "T12:00:00" : d).toLocaleDateString("fr-FR") : "");
  const T = (c, t) => (c.tables && c.tables[t]) || [];
  const repartition = (l, cle, val) => { const m = new Map(); for (const x of l) { const k = cle(x) || "(non indiqué)"; m.set(k, (m.get(k) || 0) + (val ? Number(val(x)) || 0 : 1)); } return [...m.entries()].sort((a, b) => b[1] - a[1]); };

  // ---- Aïd : même calcul que l'outil (centimes entiers, prix figés à la pesée)
  const cents = (x) => Math.round(Number(x) * 100);
  function arrondiC(c, mode, pas) { if (c <= 0 || mode === "aucun") return c; if (mode === "euro") return Math.ceil(c / 100) * 100; const p = Math.max(1, cents(pas || 1)); return Math.ceil(c / p) * p; }
  function bilanAid(r, ms, ps, camp) {
    const n = ms.length, tot = n ? Math.round(ms.reduce((s, m) => s + cents(m.frais_fixes) * 100 + cents(m.prix_kg) * cents(m.poids), 0) / 100) : 0;
    const paye = ps.reduce((s, p) => s + cents(p.montant), 0), rest = n ? tot - cents(r.acompte) : null, reg = n ? arrondiC(rest, camp.arrondi, camp.arrondi_pas) : null;
    return { n, poids: somme(ms, (m) => m.poids), total: tot / 100, plus: n ? (reg - rest) / 100 : 0, paye: paye / 100, manquant: n ? (reg - paye) / 100 : null };
  }

  const TABLEAUX = {
    aid: {
      choix: (c) => T(c, "campagnes").map((x) => ({ id: x.id, l: x.nom + (x.date_aid ? " — " + date(x.date_aid) : "") })),
      calcul(c, id) {
        const camp = T(c, "campagnes").find((x) => x.id === id) || {};
        const R = T(c, "reservations").filter((r) => r.campagne_id === id);
        const M = T(c, "moutons"), P = T(c, "paiements");
        const B = R.map((r) => ({ r, b: bilanAid(r, M.filter((m) => m.reservation_id === r.id), P.filter((p) => p.reservation_id === r.id), camp) }));
        const pes = B.filter((x) => x.b.n), manq = pes.filter((x) => x.b.manquant > 0), arr = R.filter((r) => r.arrive_le), serv = R.filter((r) => r.servi_le);
        const ids = new Set(R.map((r) => r.id)), PP = P.filter((p) => ids.has(p.reservation_id));
        const modes = [...new Set([...(camp.modes || []), ...R.map((r) => r.mode_acompte).filter(Boolean), ...PP.map((p) => p.mode)])];
        const q = T(c, "quotas").filter((x) => x.campagne_id === id);
        const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
        return {
          tuiles: [["Réservations", nb(R.length), nb(somme(R, (r) => r.nb_moutons)) + " mouton(s)"], ["Acomptes", eur(somme(R, (r) => r.acompte)), ""],
            ["Arrivés", nb(arr.length), pct(arr.length, R.length)], ["Zone tampon", nb(arr.filter((r) => !r.servi_le).length), "au moment de la sauvegarde"],
            ["Servis", nb(serv.length), pct(serv.length, R.length)], ["Moutons pesés", nb(somme(pes, (x) => x.b.n)), pes.length ? "poids moyen " + (somme(pes, (x) => x.b.poids) / somme(pes, (x) => x.b.n)).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " kg" : ""],
            ["Total des pesées", eur(somme(pes, (x) => x.b.total)), "plus-value d'arrondi " + eur(somme(pes, (x) => x.b.plus))], ["Encaissé le jour J", eur(somme(PP, (p) => p.montant)), ""],
            ["Montants manquants", eur(somme(manq, (x) => x.b.manquant)), manq.length + " réservation(s)", manq.length ? "rouge" : ""]],
          tableaux: [
            { titre: "Encaissements par mode", colonnes: ["Mode", "Acomptes", "Jour J", "Total"], num: [1, 2, 3],
              lignes: modes.map((m) => { const a = somme(R.filter((r) => r.mode_acompte === m), (r) => r.acompte), j = somme(PP.filter((p) => p.mode === m), (p) => p.montant); return [m, eur(a), eur(j), eur(a + j)]; }) },
            ...(q.length ? [{ titre: "Quotas", colonnes: ["Ville", "Réservés", "Quota"], num: [1, 2], lignes: q.map((x) => [x.ville, nb(somme(R.filter((r) => norm(r.ville) === norm(x.ville)), (r) => r.nb_moutons)), nb(x.quota)]) }] : []),
            { titre: "Montants manquants", colonnes: ["N°", "Nom", "Téléphone", "Manquant"], num: [0, 3], lignes: manq.map((x) => [x.r.numero, [x.r.nom, x.r.prenom].join(" "), x.r.tel, eur(x.b.manquant)]) },
          ],
        };
      },
    },
    reservations: {
      choix: (c) => T(c, "evenements").map((x) => ({ id: x.id, l: x.nom + (x.date_evt ? " — " + date(x.date_evt) : "") })),
      calcul(c, id) {
        const R = T(c, "reservations").filter((r) => r.evenement_id === id), CH = T(c, "champs").filter((x) => x.evenement_id === id).sort((a, b) => a.ordre - b.ordre);
        const arr = R.filter((r) => r.arrive_le);
        const tuiles = [["Réservations", nb(R.length), ""], ["Arrivés", nb(arr.length), pct(arr.length, R.length)], ["Pas encore arrivés", nb(R.length - arr.length), ""]];
        const tableaux = [];
        for (const ch of CH) {
          const v = R.map((r) => (r.donnees || {})[ch.cle]);
          if (ch.type === "montant") tuiles.push([ch.libelle + " (total)", eur(somme(v, (x) => x)), ""]);
          else if (ch.type === "nombre") tuiles.push([ch.libelle + " (total)", nb(somme(v, (x) => x)), "dont arrivés : " + nb(somme(arr, (r) => (r.donnees || {})[ch.cle]))]);
          else if (ch.type === "choix") tableaux.push({ titre: ch.libelle, colonnes: ["Valeur", "Réservations"], num: [1], lignes: repartition(R, (r) => (r.donnees || {})[ch.cle]).map(([k, n]) => [k, nb(n)]) });
        }
        const txt = CH.filter((x) => x.type === "texte").slice(0, 2);
        tableaux.unshift({ titre: "Liste", colonnes: ["N°", "Nom", "Arrivée"], num: [0], lignes: R.sort((a, b) => a.numero - b.numero).map((r) => [r.numero, txt.map((x) => (r.donnees || {})[x.cle] || "").join(" "), r.arrive_le ? new Date(r.arrive_le).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : ""]) });
        return { tuiles, tableaux };
      },
    },
    ramadhan: {
      choix: (c) => T(c, "saisons").sort((a, b) => (b.active === true) - (a.active === true) || String(b.debut || "").localeCompare(String(a.debut || ""))).map((x) => ({ id: x.id, l: x.libelle + (x.active ? " (en cours)" : "") })),
      calcul(c, id) {
        const f = (t) => T(c, t).filter((x) => x.saison_id === id);
        const ins = f("iftar_inscriptions"), ben = f("beneficiaires"), chq = f("cheques"), rec = f("recettes"), dep = f("depenses");
        const actifs = ben.filter((b) => !b.statut || b.statut === "Actif");
        return {
          tuiles: [["Iftar : jours", nb(f("iftar_jours").length), ""], ["Iftar : inscriptions", nb(ins.length), nb(ins.filter((i) => i.soupe).length) + " soupe(s) · " + nb(ins.filter((i) => i.plat).length) + " plat(s)"],
            ["Colis : bénéficiaires", nb(actifs.length), nb(actifs.filter((b) => b.remis).length) + " colis remis"], ["Chèques viande", nb(chq.length), eur(somme(chq, (x) => x.valeur))],
            ["Recettes", eur(somme(rec, (x) => x.montant)), nb(rec.length) + " ligne(s)"], ["Dépenses", eur(somme(dep, (x) => x.montant)), nb(dep.filter((d) => d.a_rembourser && !d.rembourse).length) + " à rembourser"],
            ["Solde", eur(somme(rec, (x) => x.montant) - somme(dep, (x) => x.montant)), "recettes − dépenses", somme(rec, (x) => x.montant) - somme(dep, (x) => x.montant) < 0 ? "rouge" : ""]],
          tableaux: [
            { titre: "Recettes par mode", colonnes: ["Mode", "Montant"], num: [1], lignes: repartition(rec, (x) => x.mode, (x) => x.montant).map(([k, v]) => [k, eur(v)]) },
            { titre: "Dépenses par catégorie", colonnes: ["Catégorie", "Montant"], num: [1], lignes: repartition(dep, (x) => x.categorie || x.app, (x) => x.montant).map(([k, v]) => [k, eur(v)]) },
            { titre: "Chèques par statut", colonnes: ["Statut", "Nombre"], num: [1], lignes: repartition(chq, (x) => x.statut).map(([k, v]) => [k, nb(v)]) },
          ],
        };
      },
    },
    madrassa: {
      choix: (c) => { const a = new Set([...T(c, "classes").map((x) => x.annee_scolaire), ...T(c, "payments").map((x) => x.annee_scolaire), ...T(c, "parametres").map((x) => x.annee_courante)].filter(Boolean));
        const cour = (T(c, "parametres")[0] || {}).annee_courante; return [...a].sort().reverse().map((x) => ({ id: x, l: x + (x === cour ? " (année en cours)" : "") })); },
      calcul(c, an) {
        const cl = T(c, "classes").filter((x) => x.annee_scolaire === an), ids = new Set(cl.map((x) => x.id));
        const ins = T(c, "class_students").filter((x) => ids.has(x.class_id)), eleves = new Set(ins.map((x) => x.student_id));
        const st = T(c, "students").filter((s) => eleves.has(s.id) && s.statut !== "ARCHIVE"), fam = new Set(st.map((s) => s.family_id));
        const cot = T(c, "cotisations").filter((x) => x.annee_scolaire === an), pay = T(c, "payments").filter((x) => x.annee_scolaire === an && !x.annule);
        const du = somme(cot, (x) => (Number(x.montant_du) || 0) - (Number(x.remise) || 0)), paye = somme(pay, (x) => x.montant);
        const parFam = new Map(); for (const p of pay) parFam.set(p.family_id, (parFam.get(p.family_id) || 0) + Number(p.montant || 0));
        const familles = new Map(T(c, "families").map((f) => [f.id, f]));
        const impayes = cot.map((x) => ({ f: familles.get(x.family_id), reste: (Number(x.montant_du) || 0) - (Number(x.remise) || 0) - (parFam.get(x.family_id) || 0) })).filter((x) => x.reste > 0.009).sort((a, b) => b.reste - a.reste);
        return {
          tuiles: [["Élèves", nb(st.length), nb(fam.size) + " famille(s)"], ["Classes", nb(cl.length), ""], ["Cotisations dues", eur(du), nb(cot.length) + " famille(s)"],
            ["Encaissé", eur(paye), pct(paye, du)], ["Reste à encaisser", eur(Math.max(0, du - paye)), nb(impayes.length) + " famille(s)", impayes.length ? "rouge" : ""], ["Familles (total)", nb(T(c, "families").length), ""]],
          tableaux: [
            { titre: "Effectifs par classe", colonnes: ["Classe", "Élèves"], num: [1], lignes: cl.map((x) => [x.nom_classe, nb(ins.filter((i) => i.class_id === x.id && st.some((s) => s.id === i.student_id)).length)]).sort((a, b) => String(a[0]).localeCompare(String(b[0]), "fr", { numeric: true })) },
            { titre: "Paiements par mode", colonnes: ["Mode", "Montant"], num: [1], lignes: repartition(pay, (x) => x.mode_paiement, (x) => x.montant).map(([k, v]) => [k, eur(v)]) },
            { titre: "Familles avec un reste à payer", colonnes: ["Code", "Famille", "Reste"], num: [2], lignes: impayes.map((x) => [x.f?.code_famille || "", x.f?.nom_famille || "?", eur(x.reste)]) },
          ],
        };
      },
    },
  };
  window.TABLEAUX = TABLEAUX;
})();
