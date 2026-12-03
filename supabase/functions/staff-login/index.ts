// ═══════════════════════════════════════════════════════════════════════════
// Edge Function : staff-login — MENKO IMMO (v9)
//
// [FIX v9 — RÉGRESSION CRITIQUE DU FIX v8 : PRESQUE PLUS PERSONNE NE POUVAIT
//  SE CONNECTER]
// v8 forçait l'identifiant reçu en minuscules puis le comparait par égalité
// stricte (.eq) à pi_users.login — en supposant, à tort, que les comptes y
// sont enregistrés en minuscules. Vérifié en base : c'est l'inverse. La
// quasi-totalité des comptes réels sont en MAJUSCULES/mixte ("KESSIE",
// "ABIBA", "TRAORE", "CYRILLE"...) ; deux seulement en minuscules. En
// forçant l'entrée en minuscules, v8 a donc cassé la connexion de PRESQUE
// TOUS LES COMPTES — pour corriger celle d'un seul, côté Zahara (même code
// partagé). Incident total immédiatement rapporté côté Zahara ("plus aucun
// mot de passe et login ne passe") — corrigé ici avant même un signalement
// côté Menco, qui partage exactement le même défaut.
//
// Corrigé en comparant réellement SANS CASSE (ILIKE, motif échappé — un
// identifiant ne contient légitimement aucun des caractères spéciaux % _ \
// qu'ILIKE interprète) au lieu de forcer une casse d'un côté et d'en
// supposer une autre de l'autre. Aucune réécriture des logins existants
// n'est nécessaire : la comparaison s'adapte à leur casse réelle, quelle
// qu'elle soit.
//
// [FIX v8 — IDENTIFIANT SENSIBLE À LA CASSE, cause du symptôme initial]
// .eq("login", login) est une égalité stricte Postgres : un compte enregistré
// en minuscules (cas normal côté client — voir createUserFromModal) refusait
// toute saisie avec une majuscule, pourtant le réflexe naturel pour taper un
// prénom ("Patrice"). Le PRINCIPE (comparer sans casse) était le bon ; son
// IMPLÉMENTATION (forcer une casse supposée) a produit la régression ci-
// dessus, corrigée en v9.
//
// Authentification du personnel côté serveur. Le hash n'est jamais renvoyé au
// client ; le jeton émis est un vrai JWT Supabase HS256 à 3 segments signé avec
// le Legacy JWT Secret du projet, avec role="authenticated" — reconnu
// nativement par PostgREST et auth.jwt(), donc exploitable par les politiques
// RLS. Vérification SHA-256+sel (rétro-compatible) avec migration PBKDF2
// transparente à la première connexion réussie.
//
// ⚠️ PORTAGE v4 → v7 : cette fonction était restée en version 4 sur Menco
// alors que Zahara tourne en v7 depuis le 16/09/2026. La v4 est conservée dans
// l'historique git et décrite dans CONTRAT.md ; elle portait TROIS défauts
// bloquants, tous corrigés ci-dessous. Le schéma réel de pi_logs_connexion sur
// Menco — { id, data jsonb, updated_at, scope_id } — est identique à celui de
// Zahara, et les colonnes plates login/success/date qu'attendait la v4
// n'existent sur aucun des deux projets : le portage s'applique tel quel.
//
// [FIX v7 — DOUBLONS DE LOGIN CASSAIENT TOUTE AUTHENTIFICATION]
// pi_users contient des doublons (jusqu'à 10 lignes pour un même login,
// probablement issus d'un import/seed initial). L'ancien code faisait
// .eq("login", login).maybeSingle() : dès que PLUSIEURS lignes correspondent,
// maybeSingle() renvoie une erreur PGRST116 ("multiple rows") — jamais
// vérifiée ici (seul `data` était déstructuré, pas `error`). `data` valait
// alors null, et le code retombait sur "Identifiant introuvable" (401) —
// message trompeur : le login existe bel et bien, il existe juste en trop
// d'exemplaires. Résultat mesuré sur Zahara : AUCUNE connexion serveur
// possible pour un login dupliqué, quel que soit le mot de passe saisi,
// indéfiniment.
//
// Corrigé : on récupère TOUTES les lignes partageant ce login, et on essaie
// le mot de passe contre chacune (en priorité les comptes actifs) jusqu'à
// trouver la correspondance — la connexion aboutit dès qu'UN des doublons a
// le bon mot de passe, sans qu'il soit nécessaire de nettoyer les doublons
// en base au préalable. Le nettoyage reste recommandé côté application
// (Paramètres → Utilisateurs), mais n'est plus bloquant pour se connecter.
//
// [FIX v5/v6 — COMPTEUR ANTI-FORCE-BRUTE INOPÉRANT, PUIS REFERMÉ SUR L'APP]
// La v4 filtrait sur .eq("login"), .eq("success") et .gte("date") — trois
// colonnes qui n'existent pas dans pi_logs_connexion (schéma jsonb ci-dessus).
// La requête échouait, `count` restait nul, et le verrou ne se déclenchait
// donc JAMAIS : aucune protection réelle contre la force brute. Pour la même
// raison, les insertions échouaient et l'audit des connexions serveur restait
// vide. Les lectures et écritures passent désormais par data->>…, conforme au
// schéma, et sont donc effectives.
//
// Une fois le compteur opérationnel, un second piège apparaît : la table
// reçoit AUSSI les échecs écrits par le NAVIGATEUR (logConnexion(), appelée à
// chaque saisie erronée côté client, y compris hors ligne). Un employé qui se
// trompe 5 fois dans la journée saturerait le compteur SERVEUR, et la fonction
// répondrait ensuite 429 à tout le monde pendant 24 h, même avec le bon mot de
// passe — plus aucun jeton `authenticated` émis, et l'ERP entier retombant sur
// la clé anonyme, exactement ce que les politiques RLS sont censées empêcher.
//
// Prévenu sur deux points :
//   1. Seuls les échecs VÉRIFIÉS ICI sont comptés (marqueur data.src="srv").
//      Les lignes écrites par le client n'ont pas ce marqueur et n'entrent
//      pas dans le calcul — elles restent en base pour l'audit.
//   2. Fenêtre glissante de 15 minutes au lieu de 24 h, plafond porté à 10.
//      Une attaque par force brute reste stoppée net ; une faute de frappe
//      ne condamne plus la journée.
// Le garde-fou client (5 essais/jour, localStorage) est inchangé.
//
// DÉPLOIEMENT : Supabase Dashboard → Edge Functions → staff-login → Deploy,
// sur le projet MENCO (pxwgefdxgrskusjbzrxz) — pas celui de Zahara.
// Secrets requis (déjà configurés, inchangés depuis la v4) :
//   SB_URL / SUPABASE_URL, SERVICE_ROLE_KEY / SUPABASE_SERVICE_ROLE_KEY,
//   SB_PROJECT_JWT_SECRET (Legacy JWT Secret DU PROJET MENCO).
// Origine CORS : https://erp-menko-holding.com (propre à Menco).
// ═══════════════════════════════════════════════════════════════════════════
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SB_URL") ?? Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY  = Deno.env.get("SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PROJECT_JWT_SECRET = Deno.env.get("SB_PROJECT_JWT_SECRET")!;
const MAX_ATTEMPTS = 10;                 // échecs vérifiés serveur, par identifiant
const ATTEMPT_WINDOW_MIN = 15;           // fenêtre glissante
const TOKEN_TTL_SEC = 8 * 3600;
const PBKDF2_ITER  = 210000;

const CORS = {
  "Access-Control-Allow-Origin": "https://erp-menko-holding.com",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const enc = new TextEncoder();
const toHex = (buf: ArrayBuffer) =>
  Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");

async function sha256Salt(pwd: string, salt: string) {
  return toHex(await crypto.subtle.digest("SHA-256", enc.encode(pwd + salt)));
}
async function pbkdf2(pwd: string, salt: string, iter: number) {
  const key = await crypto.subtle.importKey("raw", enc.encode(pwd), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: iter }, key, 256);
  return toHex(bits);
}

function base64url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function signSupabaseJwt(payload: Record<string, unknown>): Promise<string> {
  const header = { alg: "HS256", typ: "JWT" };
  const headerB64 = base64url(enc.encode(JSON.stringify(header)));
  const payloadB64 = base64url(enc.encode(JSON.stringify(payload)));
  const signingInput = `${headerB64}.${payloadB64}`;
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(PROJECT_JWT_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(signingInput));
  return `${signingInput}.${base64url(new Uint8Array(sig))}`;
}

function safeEq(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "method" }, 405);

  let login = "", password = "";
  try {
    const body = await req.json();
    login = body.login || "";
    password = body.password || body.motdepasse || "";
  } catch { return json({ ok: false, error: "payload" }, 400); }
  login = (login || "").trim();
  if (!login || !password) return json({ ok: false, error: "champs" }, 400);

  const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const since = new Date(Date.now() - ATTEMPT_WINDOW_MIN * 60 * 1000).toISOString();

  /* [FIX v9 — RÉGRESSION DU FIX v8] v8 forçait login en minuscules puis
     comparait par égalité stricte (.eq) — casse en pi_users.login vérifiée :
     la QUASI-TOTALITÉ des comptes existants sont en MAJUSCULES/mixte
     ("KESSIE", "ABIBA", "TRAORE"...), deux seulement en minuscules.
     Comparer une entrée forcée en minuscules à une colonne majoritairement
     en majuscules ne correspond donc PLUS JAMAIS : v8 a cassé la connexion
     de PRESQUE TOUS les comptes pour corriger celle d'un seul. Corrigé en
     comparant réellement sans casse (ILIKE, motif échappé — % _ \ n'ont pas
     de sens dans un identifiant) au lieu de forcer une casse côté serveur
     ET de supposer une casse côté données. Aucune réécriture des logins
     existants n'est nécessaire : la comparaison s'adapte à eux. */
  const loginIlike = login.replace(/[%_\\]/g, (c) => "\\" + c);

  // ── Anti-brute-force : uniquement les échecs vérifiés par CETTE fonction ──
  const { count } = await db.from("pi_logs_connexion")
    .select("id", { count: "exact", head: true })
    .ilike("data->>login", loginIlike)
    .eq("data->>success", "false")
    .eq("data->>src", "srv")
    .gte("data->>date", since);
  if ((count ?? 0) >= MAX_ATTEMPTS)
    return json({ ok: false, error: "bloque",
                  message: `Trop de tentatives. Réessayez dans ${ATTEMPT_WINDOW_MIN} minutes.` }, 429);

  const logFail = (detail: string) =>
    db.from("pi_logs_connexion").insert({
      id: crypto.randomUUID(),
      data: {
        login, success: false, date: new Date().toISOString(), detail, src: "srv",
        userAgent: (req.headers.get("user-agent") || "").slice(0, 120), ip_hint: "",
      },
      updated_at: new Date().toISOString(),
    });

  // [FIX v7] .maybeSingle() cassait tout dès qu'un login existait en double
  // (erreur PGRST116 jamais vérifiée, silencieusement traitée comme "pas
  // trouvé"). On récupère toutes les lignes et on essaie le mot de passe
  // contre chacune — les comptes actifs d'abord.
  const { data: candidats } = await db.from("pi_users").select("*").ilike("login", loginIlike);
  if (!candidats || candidats.length === 0) {
    await logFail("Identifiant introuvable");
    return json({ ok: false, error: "invalide" }, 401);
  }
  const ordonnes = [...candidats].sort((a, b) => {
    const aActif = !a.statut || a.statut === "actif" ? 0 : 1;
    const bActif = !b.statut || b.statut === "actif" ? 0 : 1;
    return aActif - bActif;
  });

  let user: any = null, upgrade = false;
  for (const candidat of ordonnes) {
    if (candidat.statut && candidat.statut !== "actif") continue;
    let valid = false, candUpgrade = false;
    if (candidat.pwd_algo === "pbkdf2" && candidat.password_hash && candidat.salt) {
      valid = safeEq(await pbkdf2(password, candidat.salt, candidat.pwd_iter || PBKDF2_ITER), candidat.password_hash);
    } else if (candidat.password_hash && candidat.salt) {
      valid = safeEq(await sha256Salt(password, candidat.salt), candidat.password_hash);
      candUpgrade = valid;
    } else if (candidat.password) {
      valid = safeEq(candidat.password, password);
      candUpgrade = valid;
    }
    if (valid) { user = candidat; upgrade = candUpgrade; break; }
  }

  if (!user) {
    // Compte(s) trouvé(s) mais tous inactifs, ou mot de passe incorrect partout.
    const tousInactifs = ordonnes.every((c) => c.statut && c.statut !== "actif");
    if (tousInactifs) { await logFail("Compte inactif"); return json({ ok: false, error: "inactif" }, 403); }
    await logFail("Mot de passe incorrect");
    return json({ ok: false, error: "invalide" }, 401);
  }

  if (upgrade) {
    const newHash = await pbkdf2(password, user.salt, PBKDF2_ITER);
    await db.from("pi_users").update({
      password_hash: newHash, pwd_algo: "pbkdf2", pwd_iter: PBKDF2_ITER, password: null,
    }).eq("id", user.id);
  }

  await db.from("pi_logs_connexion").insert({
    id: crypto.randomUUID(),
    data: {
      login, success: true, date: new Date().toISOString(),
      detail: "Connexion réussie (serveur)", src: "srv",
      userAgent: (req.headers.get("user-agent") || "").slice(0, 120), ip_hint: "",
    },
    updated_at: new Date().toISOString(),
  });

  const nowSec = Math.floor(Date.now() / 1000);
  const token = await signSupabaseJwt({
    aud: "authenticated",
    role: "authenticated",
    app_role: user.role,
    /* Division de rattachement (entité juridique) : sert au cloisonnement RLS par division (supabase/rls_05_division.sql). Vide = aucune division : seuls les rôles centraux voient tout. */
    division: String(user.division_id ?? user.data?.division_id ?? ""),
    sub: user.id,
    login: user.login,
    iat: nowSec,
    exp: nowSec + TOKEN_TTL_SEC,
  });

  return json({
    ok: true, token, expires_in: TOKEN_TTL_SEC,
    user: {
      id: user.id, login: user.login, nom: user.nom, role: user.role,
      email: user.email, tel: user.tel, statut: user.statut,
      must_change: !!user.must_change,
    },
  });
});
