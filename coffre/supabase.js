// Accès en lecture à la base Supabase d'un outil : connexion (mot de passe, puis code de double authentification si demandé),
// renouvellement de session, lecture des tables par pages de 1000 lignes. Uniquement des requêtes HTTPS vers le projet de la structure.
"use strict";

const ent = (cle, jeton) => ({ apikey: cle, "Content-Type": "application/json", ...(jeton ? { Authorization: "Bearer " + jeton } : {}) });
async function appel(url, opts) {
  let r;
  try { r = await fetch(url, { ...opts, signal: AbortSignal.timeout(30000) }); } catch (e) { throw new Error("Réseau indisponible ou site injoignable."); }
  const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; }
  return { ok: r.ok, statut: r.status, j, t };
}
const message = (r) => (r.j && (r.j.msg || r.j.message || r.j.error_description || r.j.error)) || "erreur " + r.statut;

// Adresse du site de l'outil → adresse et clé publiable du projet Supabase (lues dans config.js ou dans le code du site)
async function detecterProjet(site) {
  const base = String(site || "").trim().replace(/\/+$/, "").replace(/^(?!https?:\/\/)/, "https://");
  const lire = async (u) => { try { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); return r.ok ? await r.text() : ""; } catch (e) { return ""; } };
  const chercher = (t) => {
    const url = (t.match(/https:\/\/[a-z0-9]{20}\.supabase\.co/) || [])[0];
    const cle = (t.match(/sb_publishable_[A-Za-z0-9_-]{20,}/) || t.match(/eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/) || [])[0];
    return url && cle ? { url, cle } : null;
  };
  let p = chercher(await lire(base + "/config.js"));
  if (p) return { site: base, ...p };
  const html = await lire(base + "/");
  p = chercher(html);
  if (p) return { site: base, ...p };
  const scripts = [...html.matchAll(/<script[^>]+src="([^"]+\.js)"/g)].map((m) => m[1]).slice(0, 6);
  for (const s of scripts) { p = chercher(await lire(new URL(s, base + "/").href)); if (p) return { site: base, ...p }; }
  return { site: base, url: null, cle: null };
}

const session = (j) => ({ acces: j.access_token, renouv: j.refresh_token, expire: Date.now() + (j.expires_in || 3600) * 1000 - 60000, user: j.user });
const facteurTotp = (user) => ((user && user.factors) || []).find((f) => f.factor_type === "totp" && f.status === "verified");

async function connexion(url, cle, email, mdp) {
  const r = await appel(url + "/auth/v1/token?grant_type=password", { method: "POST", headers: ent(cle), body: JSON.stringify({ email, password: mdp }) });
  if (!r.ok) throw new Error(/invalid/i.test(message(r)) ? "Identifiant ou mot de passe incorrect." : message(r));
  const s = session(r.j);
  return { session: s, mfa: !!facteurTotp(s.user) };
}
async function verifierCode(url, cle, s, code) {
  const f = facteurTotp(s.user); if (!f) throw new Error("Aucune double authentification sur ce compte.");
  const c = await appel(url + `/auth/v1/factors/${f.id}/challenge`, { method: "POST", headers: ent(cle, s.acces), body: "{}" });
  if (!c.ok) throw new Error(message(c));
  const v = await appel(url + `/auth/v1/factors/${f.id}/verify`, { method: "POST", headers: ent(cle, s.acces), body: JSON.stringify({ challenge_id: c.j.id, code: String(code).replace(/\s/g, "") }) });
  if (!v.ok) throw new Error(/invalid|expired/i.test(message(v)) ? "Code faux ou expiré." : message(v));
  return session(v.j);
}
async function renouveler(url, cle, renouv) {
  const r = await appel(url + "/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: ent(cle), body: JSON.stringify({ refresh_token: renouv }) });
  if (!r.ok) throw new Error("Connexion expirée : reconnectez cet outil (" + message(r) + ").");
  return session(r.j);
}

// Une table entière. Renvoie {lignes} ou {absente|refus: message}
async function lireTable(url, cle, acces, table, ordre) {
  const lignes = [];
  let tri = ordre === undefined ? "id" : ordre;
  for (let de = 0; ; de += 1000) {
    const q = `${url}/rest/v1/${encodeURIComponent(table)}?select=*${tri ? "&order=" + tri : ""}&limit=1000&offset=${de}`;
    const r = await appel(q, { headers: ent(cle, acces) });
    if (!r.ok) {
      const code = r.j && r.j.code;
      if (tri && code === "42703" && de === 0) { tri = ""; de -= 1000; continue; }   // pas de colonne « id » : sans tri
      if (r.statut === 404 || code === "PGRST205" || code === "42P01") return { absente: "table absente de cette version" };
      if (r.statut === 401 || r.statut === 403 || code === "42501") return { refus: "lecture refusée à ce compte" };
      throw new Error(table + " : " + message(r));
    }
    lignes.push(...r.j);
    if (r.j.length < 1000) return { lignes };
    if (lignes.length > 2000000) throw new Error(table + " : trop de lignes.");
  }
}
async function rpc(url, cle, acces, fn) {
  const r = await appel(`${url}/rest/v1/rpc/${fn}`, { method: "POST", headers: ent(cle, acces), body: "{}" });
  return r.ok ? r.j : null;
}

module.exports = { detecterProjet, connexion, verifierCode, renouveler, lireTable, rpc };
