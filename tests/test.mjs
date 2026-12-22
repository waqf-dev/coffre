// Tests du Coffre sans Internet : faux serveur Supabase local (connexion, double authentification, tables par pages),
// chiffrement, sauvegarde, purge, changement de mot de passe, et restauration réelle dans une base (PGlite) avec les migrations de l'outil Aïd.
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const require = createRequire(import.meta.url)
const { Coffre } = require('../coffre/coffre.js')
const { dechiffrer, chiffrer, deriverCle } = require('../coffre/chiffre.js')
const { restaurationSql } = require('../coffre/export.js')
const { OUTILS } = require('../coffre/outils.js')

let echecs = 0
const ok = async (nom, fn) => { try { const r = await fn(); if (r === false) throw new Error('assertion fausse'); console.log('  ✓', nom) } catch (e) { echecs++; console.log('  ✗', nom, '→', e.message) } }
const refuse = async (nom, fn) => { try { await fn(); echecs++; console.log('  ✗', nom, '→ aurait dû être refusé') } catch (e) { console.log('  ✓', nom, `(refusé : ${e.message.slice(0, 70)})`) } }

// ---------------------------------------------------------------- Faux serveur Supabase
const DONNEES = {
  structure: [{ id: 1, nom: 'Asso test', couleur: '#0f766e' }],
  campagnes: [{ id: 'c1', nom: 'Aïd test', modes: ['Espèces', 'CB'] }],
  quotas: [], moutons: [], paiements: [],
  reservations: Array.from({ length: 2345 }, (_, i) => ({ id: 'r' + String(i).padStart(5, '0'), campagne_id: 'c1', numero: i + 1, nom: "D'ESSAI " + i })),
}
let jetonValide = new Set(), renouvValides = new Set(), n = 0
const srv = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'); let corps = ''; for await (const c of req) corps += c
  const j = corps ? JSON.parse(corps) : {}
  const rep = (s, o) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)) }
  const jetons = (aal) => { const a = 'acc' + ++n + aal, r = 'ren' + n + aal; jetonValide.add(a); renouvValides.add(r); return { access_token: a, refresh_token: r, expires_in: 3600, user: { id: 'u', factors: j.email?.startsWith('mfa') || aal === 'aal1m' ? [{ id: 'f1', factor_type: 'totp', status: 'verified' }] : [] } } }
  if (req.headers.apikey !== 'sb_publishable_testtesttesttesttest') return rep(401, { message: 'No API key' })
  if (u.pathname === '/auth/v1/token' && u.searchParams.get('grant_type') === 'password') {
    if (j.password !== 'bonmotdepasse') return rep(400, { error_description: 'Invalid login credentials' })
    return rep(200, jetons(j.email.startsWith('mfa') ? 'aal1m' : 'aal1'))
  }
  if (u.pathname === '/auth/v1/token') { if (!renouvValides.delete(j.refresh_token)) return rep(400, { error_description: 'Invalid Refresh Token: Already Used' }); return rep(200, jetons('aal2')) }
  if (u.pathname === '/auth/v1/factors/f1/challenge') return rep(200, { id: 'ch1' })
  if (u.pathname === '/auth/v1/factors/f1/verify') return j.code === '123456' ? rep(200, jetons('aal2')) : rep(422, { msg: 'Invalid TOTP code entered' })
  const tok = (req.headers.authorization || '').replace('Bearer ', '')
  if (!jetonValide.has(tok)) return rep(401, { message: 'JWT expired' })
  if (u.pathname === '/rest/v1/rpc/liste_responsables') return rep(200, [{ tel: '0600000000', nom: 'Admin' }])
  const t = u.pathname.replace('/rest/v1/', '')
  if (t === 'jetons') return rep(403, { code: '42501', message: 'permission denied' })
  if (!(t in DONNEES)) return rep(404, { code: 'PGRST205', message: 'not found' })
  if (u.searchParams.get('order') === 'id' && t === 'quotas') return rep(400, { code: '42703', message: 'column does not exist' })
  const de = +u.searchParams.get('offset'), lim = +u.searchParams.get('limit')
  return rep(200, DONNEES[t].slice(de, de + lim))
}).listen(0)
const PORT = srv.address().port
// Le Coffre exige une adresse https://xxx.supabase.co : on redirige vers le faux serveur
const vraiFetch = globalThis.fetch
globalThis.fetch = (url, o) => vraiFetch(String(url).replace('https://abcdefghijklmnopqrst.supabase.co', 'http://127.0.0.1:' + PORT), o)

const racine = fs.mkdtempSync(path.join(os.tmpdir(), 'coffre-test-'))
const C = new Coffre(racine)

console.log('\nChiffrement')
await ok('chiffrer / déchiffrer ; mauvaise clé refusée', async () => {
  const k1 = await deriverCle('un mot de passe', Buffer.alloc(16, 1)), k2 = await deriverCle('un autre mot', Buffer.alloc(16, 1))
  const b = chiffrer(k1, { a: 'é€', n: [1, 2] })
  let refus = false; try { dechiffrer(k2, b) } catch (e) { refus = true }
  return dechiffrer(k1, b).a === 'é€' && refus && !b.includes(Buffer.from('é€'))
})
await ok('fichier modifié d\'un octet → refusé', async () => {
  const k = await deriverCle('x'.repeat(10), Buffer.alloc(16)); const b = chiffrer(k, { a: 1 }); b[b.length - 1] ^= 1
  try { dechiffrer(k, b); return false } catch (e) { return true }
})

console.log('\nCoffre')
await refuse('mot de passe maître trop court', () => C.creer('court'))
await ok('création + verrouillage + déverrouillage', async () => { await C.creer('mot de passe maître'); C.verrouiller(); await C.deverrouiller('mot de passe maître'); return C.ouvert() })
await refuse('mauvais mot de passe maître', async () => { const D = new Coffre(racine); await D.deverrouiller('pas le bon') })
const URL_P = 'https://abcdefghijklmnopqrst.supabase.co', CLE = 'sb_publishable_testtesttesttesttest'
await refuse('clé secrète refusée', () => C.ajouterOutil({ type: 'aid', nom: 'X', url: URL_P, cle: 'sb_secret_abc' }))
let aid, mad
await ok('ajout de l\'outil Aïd (adresse + clé publiable)', async () => { aid = await C.ajouterOutil({ type: 'aid', nom: 'Aïd', url: URL_P, cle: CLE }); return !!aid.id })
await refuse('mauvais mot de passe de l\'outil', () => C.connecter(aid.id, '06 00 00 00 00', 'faux'))
await ok('connexion sans double authentification', async () => (await C.connecter(aid.id, '06 00 00 00 00', 'bonmotdepasse')).code === false)
await ok('le secret de connexion est chiffré dans coffre.json', async () => { const t = fs.readFileSync(path.join(racine, 'coffre.json'), 'utf8'); return !/ren\d/.test(t) && /"secret"/.test(t) })
await ok('sauvegarde : pages de 1000, table sans « id », table refusée, table absente', async () => {
  const d = await C.sauvegarder(aid.id)
  const c = C.lire(aid.id, d.fichier)
  return c.tables.reservations.length === 2345 && c.tables.reservations[2344].numero === 2345 && Array.isArray(c.tables.quotas)
    && c.notes.jetons === 'lecture refusée à ce compte' && c.comptes[0].nom === 'Admin' && d.notes === 1
})
await ok('fichier de sauvegarde illisible sans le mot de passe', async () => {
  const f = C.sauvegardes(aid.id)[0].fichier; const b = fs.readFileSync(path.join(racine, 'Aïd', f)); return !b.toString('latin1').includes('ESSAI')
})
await ok('renouvellement de session (jeton tournant) après redémarrage', async () => {
  const D = new Coffre(racine); await D.deverrouiller('mot de passe maître'); await D.sauvegarder(aid.id); await D.sauvegarder(aid.id); return D.sauvegardes(aid.id).length >= 3
})
await ok('purge : on garde les 30 dernières', async () => {
  C.verrouiller(); await C.deverrouiller('mot de passe maître'); C.conf.garder = 2
  await C.sauvegarder(aid.id); const l = C.sauvegardes(aid.id); C.conf.garder = 30; return l.length === 2
})
await ok('double authentification (Madrassa) : code demandé, faux code refusé, bon code accepté', async () => {
  mad = await C.ajouterOutil({ type: 'madrassa', nom: 'Madrassa', url: URL_P, cle: CLE })
  const r = await C.connecter(mad.id, 'mfa-admin@exemple.fr', 'bonmotdepasse')
  let refus = false; try { await C.validerCode(mad.id, '000000') } catch (e) { refus = /Code faux/.test(e.message) }
  await C.connecter(mad.id, 'mfa-admin@exemple.fr', 'bonmotdepasse')
  await C.validerCode(mad.id, '123 456'); return r.code === true && refus
})
await ok('identifiants Madrassa → adresses techniques', async () => OUTILS.madrassa.email('F012') === 'f012@madrassa.invalid' && OUTILS.madrassa.email('+33 6 12 34 56 78') === '0612345678@madrassa.invalid' && OUTILS.aid.email('06.12.34.56.78') === '0612345678@aid.invalid')
await refuse('deux outils du même nom', () => C.ajouterOutil({ type: 'aid', nom: 'aïd', url: URL_P, cle: CLE }))
await ok('changement du mot de passe maître : sauvegardes et secrets réchiffrés', async () => {
  await C.changerMotDePasse('mot de passe maître', 'nouveau mot de passe')
  const D = new Coffre(racine); await D.deverrouiller('nouveau mot de passe'); const f = D.sauvegardes(aid.id)[0].fichier
  await D.sauvegarder(aid.id); return D.lire(aid.id, f).tables.reservations.length === 2345
})

console.log('\nRestauration (base réelle PGlite + migrations de l\'outil Aïd)')
const MIG_AID = process.env.AID_MIGRATIONS || fileURLToPath(new URL('../../Projet_Aid_Libre/supabase/migrations', import.meta.url))
if (fs.existsSync(MIG_AID)) {
  const { PGlite } = await import('@electric-sql/pglite')
  const { pgcrypto } = await import('@electric-sql/pglite/contrib/pgcrypto')
  const PREP = `create role anon; create role authenticated; create schema extensions; create extension pgcrypto schema extensions; create schema auth;
    create table auth.users (instance_id uuid, id uuid primary key, aud text, role text, email text, encrypted_password text, email_confirmed_at timestamptz, raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb default '{}', created_at timestamptz, updated_at timestamptz, last_sign_in_at timestamptz, confirmation_token text, email_change text, email_change_token_new text, recovery_token text);
    create table auth.identities (id uuid, user_id uuid, identity_data jsonb, provider text, provider_id text, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;`
  const base = async () => { const db = new PGlite({ extensions: { pgcrypto } }); await db.exec(PREP); for (const f of fs.readdirSync(MIG_AID).sort()) await db.exec(fs.readFileSync(MIG_AID + '/' + f, 'utf8')); return db }
  const A = await base()
  await A.exec(`update structure set nom = 'Asso d''essai', couleur = '#123456', mod_quotas = false where id = 1;
    insert into campagnes (id, nom, prix_kg, frais_fixes, modes) values ('11111111-1111-1111-1111-111111111111', 'Aïd 2027', 13.7, 35, array['Espèces', 'Chèque "pro"', 'CB']);
    insert into quotas (campagne_id, ville, quota) values ('11111111-1111-1111-1111-111111111111', 'Ville A', 10);
    insert into reservations (campagne_id, nom, prenom, nb_moutons, acompte, mode_acompte, commentaire, brut) values
      ('11111111-1111-1111-1111-111111111111', 'D''ESSAI', 'Un', 2, 200, 'Espèces', 'ligne 1
ligne 2 ; « guillemets »', '{"erreurs": ["x"]}'),
      ('11111111-1111-1111-1111-111111111111', 'TEST', 'Deux', 1, 100, 'CB', '', null);
    insert into moutons (reservation_id, rang, poids, prix_kg, frais_fixes) select id, 1, 24.4, 13.7, 35 from reservations where numero = 1;
    insert into paiements (reservation_id, mode, montant) select id, 'Espèces', 500 from reservations where numero = 1;`)
  const tables = {}
  for (const t of OUTILS.aid.tables) tables[t] = (await A.query(`select coalesce(json_agg(x), '[]') j from ${t} x`)).rows[0].j
  const contenu = JSON.parse(JSON.stringify({ coffre: 1, type: 'aid', outil: 'Aïd', le: new Date().toISOString(), tables, notes: {} }))
  const B = await base()
  await ok('restauration.sql s\'exécute dans une installation neuve', async () => { await B.exec(restaurationSql(contenu)); return true })
  await ok('mêmes données après restauration (structure, tableaux, textes, jsonb, calculs)', async () => {
    const q = (db, s) => db.query(s).then((r) => JSON.stringify(r.rows))
    for (const s of ['select nom, couleur, mod_quotas from structure', 'select modes from campagnes', 'select * from reservations order by numero',
      'select reservation_id, rang, poids from moutons', 'select mode, montant from paiements', 'select numero, total, a_regler, manquant from v_reservations order by numero'])
      if (await q(A, s) !== await q(B, s)) throw new Error('différence : ' + s)
    return true
  })
  await ok('le résultat annonce une restauration complète', async () => {
    const r = await B.exec(restaurationSql(contenu)); return /toutes les tables sont restaurées/.test(JSON.stringify(r.at(-1).rows))
  })
  await ok('restaurer deux fois ne crée pas de doublon', async () => { await B.exec(restaurationSql(contenu)); return (await B.query('select count(*)::int n from reservations')).rows[0].n === 2 })
  await ok('une table en échec est signalée, les autres sont restaurées', async () => {
    const Cb = await base()
    const abime = JSON.parse(JSON.stringify(contenu)); abime.tables.moutons[0].reservation_id = '99999999-9999-9999-9999-999999999999'
    const r = await Cb.exec(restaurationSql(abime)); const res = JSON.stringify(r.at(-1).rows)
    return /moutons/.test(res) && !/reservations :/.test(res) && (await Cb.query('select count(*)::int n from reservations')).rows[0].n === 2
      && (await Cb.query('select count(*)::int n from moutons')).rows[0].n === 0
  })
  await ok('les réservations restaurées gardent leur numérotation (la suivante prend 3)', async () => {
    await B.exec(`insert into reservations (campagne_id, nom) values ('11111111-1111-1111-1111-111111111111', 'NOUVEAU')`)
    return (await B.query(`select numero from reservations where nom = 'NOUVEAU'`)).rows[0].numero === 3
  })
} else console.log('  (migrations Aïd absentes : test sauté)')

// ---------------------------------------------------------------- Données locales du logiciel et archive en clair
console.log('\nDonnées locales et archive')
{
  const { Donnees } = require('../coffre/donnees.js')
  const { exporterArchive } = require('../coffre/archive.js')
  const R = fs.mkdtempSync(path.join(os.tmpdir(), 'coffre-donnees-'))
  const cle = await deriverCle('motdepasse-test-123', Buffer.alloc(16, 7)), cle2 = await deriverCle('autre-motdepasse-456', Buffer.alloc(16, 9))
  const D = new Donnees(R, cle); D.charger()
  await ok('fiche vide par défaut, section inconnue refusée', () => D.tout().asso.regime === '1905' && (() => { try { D.enregistrer('pirate', {}); return false } catch { return true } })())
  await ok('enregistrer puis relire (chiffré sur le disque)', () => {
    D.enregistrer('asso', { ...D.tout().asso, nom: 'Association Essai', ville: 'Ville' })
    const brut = fs.readFileSync(path.join(R, 'donnees.coffre'))
    const E = new Donnees(R, cle); E.charger(); return E.tout().asso.nom === 'Association Essai' && !brut.toString('latin1').includes('Essai')
  })
  await refuse('reçu fiscal avec contrepartie', () => D.emettreRecu({ donateur_nom: 'A', donateur_adresse: 'B', montant: 10, date_don: '2026-01-02', contrepartie: true }))
  await refuse('reçu fiscal sans adresse', () => D.emettreRecu({ donateur_nom: 'A', donateur_adresse: '', montant: 10, date_don: '2026-01-02' }))
  await refuse('reçu fiscal daté dans le futur', () => D.emettreRecu({ donateur_nom: 'A', donateur_adresse: 'B', montant: 10, date_don: '2999-01-01' }))
  await ok('numérotation continue par année, annulation sans trou', () => {
    const a = D.emettreRecu({ donateur_nom: 'A', donateur_adresse: 'B', montant: 10, date_don: '2026-01-02' })
    const b = D.emettreRecu({ donateur_nom: 'C', donateur_adresse: 'D', montant: 20.5, date_don: '2026-03-02' })
    const c = D.emettreRecu({ donateur_nom: 'E', donateur_adresse: 'F', montant: 5, date_don: '2025-12-30' })
    D.annulerRecu(b.id, 'erreur de montant')
    const d = D.emettreRecu({ donateur_nom: 'G', donateur_adresse: 'H', montant: 7, date_don: '2026-04-02' })
    return a.numero === '2026-0001' && b.numero === '2026-0002' && c.numero === '2025-0001' && d.numero === '2026-0003'
  })
  await refuse('annuler un reçu sans motif', () => D.annulerRecu(D.tout().recus.liste[0].id, ''))
  const src = path.join(R, 'statuts.pdf'); fs.writeFileSync(src, '%PDF-1.4 statuts confidentiels')
  const idPerso = path.join(R, 'cni.jpg'); fs.writeFileSync(idPerso, 'photo identite')
  let doc
  await ok('document chiffré à part, nom absent du disque, relu à l\'identique', () => {
    doc = D.ajouterDocument(src, { categorie: '01', sous: 'Statuts', titre: 'Statuts 2024', date: '2024-05-01' })
    D.ajouterDocument(idPerso, { categorie: '10', sous: "Pièces d'identité", restreint: true })
    const f = fs.readFileSync(path.join(R, '_Documents', doc.id + '.doc'))
    return !f.toString('latin1').includes('confidentiels') && D.lireDocument(doc.id).contenu.toString() === '%PDF-1.4 statuts confidentiels'
  })
  await ok('modifier puis supprimer un document efface le fichier chiffré', () => {
    const x = D.ajouterDocument(src, { categorie: '05' }); D.modifierDocument(x.id, { titre: 'Assurance', echeance: '2027-01-01' })
    const t = D.tout().documents.find((y) => y.id === x.id).titre; D.supprimerDocument(x.id)
    return t === 'Assurance' && !fs.existsSync(path.join(R, '_Documents', x.id + '.doc')) && D.tout().documents.length === 2
  })
  await ok('import par liste : rangement, Bibliothèque, doublons, hors dossier refusé, relance sans ajout', async () => {
    const { importerListe } = require('../coffre/importer.js')
    const dos = fs.mkdtempSync(path.join(os.tmpdir(), 'coffre-import-'))
    fs.mkdirSync(path.join(dos, 'a')); fs.writeFileSync(path.join(dos, 'a', 'un.txt'), 'UN'); fs.writeFileSync(path.join(dos, 'a', 'copie.txt'), 'UN'); fs.writeFileSync(path.join(dos, 'deux.txt'), 'DEUX')
    const liste = path.join(dos, 'liste.json'), E = new Donnees(fs.mkdtempSync(path.join(os.tmpdir(), 'coffre-i-')), cle); E.charger()
    fs.writeFileSync(liste, JSON.stringify({ racine: dos, profil: { salaries: true }, fichiers: [{ rel: 'a/un.txt', categorie: '01', piece: 'statuts', biblio: true }, { rel: 'a/copie.txt', categorie: '07', biblio: true },
      { rel: 'deux.txt', categorie: '07', biblio: true }, { rel: '../dehors.txt', categorie: '07' }] }))
    const a = await importerListe(E, liste), b = await importerListe(E, liste)
    const F = new Donnees(E.racine, cle); F.charger(); const d = F.tout().documents
    return a.ajoutes === 2 && a.presents === 1 && a.erreurs.length === 1 && b.ajoutes === 0 && b.presents === 3 && d.length === 2 && d[0].biblio === false && d[1].biblio === true && d[1].chemin === 'deux.txt' && F.tout().asso.profil.salaries === true
  })
  await ok('une copie du jour dans _Logiciel', () => D.copies().length === 1)
  D.enregistrer('erp', { niveaux: [{ nom: 'Salle', position: 'rdc', places: 0, bancs: 3, surface: 100 }], controles: [{ nom: 'Extincteurs', dernier: '2026-01-15', periodicite: 12, actif: true }], rondes: [{ le: '2026-02-01', par: 'X', ok: '6/6', anomalies: '' }] })
  const cible = fs.mkdtempSync(path.join(os.tmpdir(), 'coffre-archive-'))
  await ok('archive complète : documents rangés, registres, manifeste, sommaire ; accès restreint exclu', () => {
    const x = exporterArchive({ donnees: D.tout(), lireDoc: (id) => D.lireDocument(id).contenu, cible, profil: 'complete', restreint: false })
    const tous = fs.readdirSync(x.dossier, { recursive: true }).map(String)
    const ctl = fs.readFileSync(path.join(x.dossier, '00 Registres', 'Registre de sécurité - contrôles.csv'), 'utf8')
    const eff = fs.readFileSync(path.join(x.dossier, '00 Registres', 'Établissement (effectif).csv'), 'utf8')
    const man = fs.readFileSync(path.join(x.dossier, 'MANIFESTE_SHA256.txt'), 'utf8')
    return tous.some((f) => /01 Gouvernance[\\/]Statuts[\\/]2024-05-01 - Statuts 2024\.pdf$/.test(f)) && !tous.some((f) => /^10 /.test(f))
      && /2027-01-15/.test(ctl) && /;206\r?$/m.test(eff) && /2026-0003/.test(fs.readFileSync(path.join(x.dossier, '00 Registres', 'Registre des reçus fiscaux.csv'), 'utf8'))
      && man.includes('Statuts 2024.pdf') && fs.existsSync(path.join(x.dossier, '00_SOMMAIRE.html'))
  })
  await ok('archive préfecture avec accès restreint : seulement la gouvernance', () => {
    const c2 = fs.mkdtempSync(path.join(os.tmpdir(), 'coffre-archive-'))
    const x = exporterArchive({ donnees: D.tout(), lireDoc: (id) => D.lireDocument(id).contenu, cible: c2, profil: 'prefecture', restreint: true })
    const tous = fs.readdirSync(x.dossier, { recursive: true }).map(String); fs.rmSync(c2, { recursive: true, force: true })
    return tous.some((f) => /Statuts 2024\.pdf$/.test(f)) && !tous.some((f) => /cni/.test(f) || /Registre des reçus/.test(f))
  })
  await refuse('deux archives du même profil le même jour dans le même dossier', () => exporterArchive({ donnees: D.tout(), lireDoc: (id) => D.lireDocument(id).contenu, cible, profil: 'complete' }))
  await ok('rechiffrement : nouvelle clé lit tout, ancienne clé ne lit plus', () => {
    const valider = D.rechiffrer(cle2); valider()
    const N = new Donnees(R, cle2); N.charger()
    let ancienne = true; try { const O = new Donnees(R, cle); O.charger() } catch { ancienne = false }
    return N.tout().asso.nom === 'Association Essai' && N.lireDocument(doc.id).contenu.toString().includes('statuts') && !ancienne
  })
  fs.rmSync(R, { recursive: true, force: true }); fs.rmSync(cible, { recursive: true, force: true })
}

// ---------------------------------------------------------------- Lecture du texte des documents et vérification des pièces
{
  const { extraireTexte } = require('../coffre/texte.js')
  // PDF minimal écrit à la main (une page, police standard)
  const flux = 'BT /F1 11 Tf 60 760 Td 14 TL (Statuts de l association Essai, association cultuelle) Tj T* (adoptes par l assemblee generale du 15/06/2024,) Tj T* (loi du 9 decembre 1905, objet exclusif l exercice du culte,) Tj T* (siege et circonscription religieuse a Ville Exemple.) Tj ET'
  const objets = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${flux.length} >>\nstream\n${flux}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
  let pdf = '%PDF-1.4\n'; const pos = []
  objets.forEach((o, i) => { pos.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n` })
  const xref = pdf.length
  pdf += `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n${pos.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  await ok('texte d\'un PDF : lu, date retrouvable', async () => { const r = await extraireTexte(Buffer.from(pdf, 'latin1'), 'statuts.pdf'); const bon = r.lisible && r.texte.includes('15/06/2024') && r.pages === 1; if (!bon) console.log(r); return bon })
  await ok('image (scan) : signalée comme non lisible', async () => { const r = await extraireTexte(Buffer.from([0xff, 0xd8, 0xff]), 'scan.jpg'); return !r.lisible && r.raison === 'format' })
  // Règles de vérification (ui/regles.js, pieces.js, verif.js) chargées comme dans la fenêtre
  const vm = await import('node:vm')
  const win = { crypto: globalThis.crypto }; const ctx = vm.createContext({ window: win, document: {}, console, Intl, Date, URL })
  for (const f of ['regles.js', 'pieces.js', 'verif.js']) vm.runInContext(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'ui', f), 'utf8'), ctx)
  const P = win.PIECES, statuts = P.PIECES.find((p) => p.id === 'statuts'), sit = { cultuelle: true }
  const complet = "Association cultuelle régie par la loi du 9 décembre 1905. Il est fondé une association dénommée Essai. Article 2 - Objet : l'association a pour objet exclusif l'exercice du culte. Le siège est fixé à Ville. La circonscription religieuse est Ville. Elle se compose de membres majeurs, au nombre de sept au moins, domiciliés ou résidant dans la circonscription religieuse. L'adhésion de tout nouveau membre est décidée par l'assemblée générale. L'assemblée générale décide de toute modification des statuts et de la cession de tout bien immobilier, et du recrutement d'un ministre du culte. L'assemblée générale se réunit chaque année et approuve les comptes. Les ressources comprennent les cotisations et les quêtes. Elle tient des comptes annuels (bilan, compte de résultat) et un état inventorié de ses biens. En cas de dissolution, l'actif est attribué à une association cultuelle. Statuts adoptés par l'assemblée générale du 15 juin 2024."
  await ok('statuts complets : toutes les mentions trouvées, date d\'adoption retrouvée', () => { const v = P.verifier(statuts, { lisible: true, texte: complet }, sit); return v.manque === 0 && v.ok === v.points.length && v.date === '2024-06-15' })
  await ok('statuts sans le nombre minimal de membres : signalé', () => { const v = P.verifier(statuts, { lisible: true, texte: complet.replace('au nombre de sept au moins, ', '') }, sit); return v.manque === 1 && v.points.some((x) => !x.ok && /7 membres/.test(x.t)) })
  await ok('association loi 1901 : pas de règles propres aux cultuelles', () => P.verifier(statuts, { lisible: true, texte: complet }, { cultuelle: false }).points.every((x) => !/1905|circonscription/.test(x.t)))
  await ok('assurance : fin de période lue sur l\'attestation', () => { const r = P.finDePeriode('Responsabilité civile, garantie valable du 05/01/2026 au 05/01/2027.'); return r && r.fin === '2027-01-05' })
  await ok('échéances : 5 ans pour la qualité cultuelle, illimitée pour les statuts', () => P.echeanceAuto(P.PIECES.find((p) => p.id === 'qualite'), '2026-03-01') === '2031-03-01' && P.echeanceAuto(statuts, '2024-06-15') === '' && /Illimitée/.test(P.echeanceTexte(statuts, null).t))
  const sans7 = { lisible: true, texte: complet.replace('au nombre de sept au moins, ', '') }, k7 = 'Au moins 7 membres majeurs'
  await ok('surlignage manuel : passage correct confirmé', () => { const v = P.verifier(statuts, sans7, sit, { [k7]: { texte: "L'association compte au moins sept membres majeurs." } }); const x = v.points.find((y) => y.t === k7); return v.manque === 0 && x.etat === 'manuel' })
  await ok('surlignage manuel : formulation différente acceptée, à confirmer', () => { const v = P.verifier(statuts, sans7, sit, { [k7]: { texte: 'Sept personnes âgées de 18 ans révolus au minimum.' } }); const x = v.points.find((y) => y.t === k7); return x.etat === 'souple' && v.main === 1 && P.resume(v).c === 'warn' })
  await ok('surlignage manuel : mauvais passage refusé, sauf validation forcée', () => { const m = { [k7]: { texte: 'Le siège est fixé à Ville.' } }; const a = P.verifier(statuts, sans7, sit, m), b = P.verifier(statuts, sans7, sit, { [k7]: { ...m[k7], force: true } }); return a.manque === 1 && a.points.find((y) => y.t === k7).etat === 'non' && b.manque === 0 && b.points.find((y) => y.t === k7).etat === 'force' })
  await ok('scan : validation à la main possible point par point', () => { const v = P.verifier(statuts, { lisible: false, raison: 'scan' }, sit, { 'Siège social': { texte: '', force: true } }); return v.points.find((y) => y.t === 'Siège social').etat === 'force' && v.manque > 0 })
  await ok('correction d\'un point trouvé : écarté à la main, compté absent', () => { const v = P.verifier(statuts, { lisible: true, texte: complet }, sit, { 'Siège social': { rejete: true } }); return v.manque === 1 && v.points.find((y) => y.t === 'Siège social').etat === 'rejete' })
  await ok('un même passage pour plusieurs points : chacun jugé séparément', () => { const t = "L'association compte au moins sept membres majeurs ; l'adhésion de tout nouveau membre est décidée par l'assemblée."; const m = { [k7]: { texte: t }, 'Organe délibérant : adhésion des nouveaux membres': { texte: t }, 'Siège social': { texte: t } }; const v = P.verifier(statuts, { lisible: true, texte: complet }, sit, m), e = (k) => v.points.find((y) => y.t === k).etat; return e(k7) === 'manuel' && e('Organe délibérant : adhésion des nouveaux membres') === 'manuel' && e('Siège social') === 'non' })
  await ok('date surlignée à la main : remplace la date trouvée', () => { const v = P.verifier(statuts, { lisible: true, texte: complet }, sit, { "Date d'adoption": { texte: 'adoptés le 3 mars 2025' } }); return v.date === '2025-03-03' && v.dateMain })
}

srv.close(); fs.rmSync(racine, { recursive: true, force: true })
console.log(echecs ? `\n${echecs} ÉCHEC(S)` : '\nTous les tests passent.')
process.exit(echecs ? 1 : 0)
