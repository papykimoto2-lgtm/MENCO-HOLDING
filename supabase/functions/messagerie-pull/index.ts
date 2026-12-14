// ═══════════════════════════════════════════════════════════════════════════
// Edge Function : messagerie-pull — MENKO IMMO (v3, SÉCURISÉE)
// Filtrage SERVEUR des messages/conversations par participant.
//
// [SÉCURITÉ v3] La v2 faisait confiance au `user_id` fourni par l'appelant (le
// jeton HMAC optionnel n'était actif que si MESSAGERIE_TOKEN_SECRET existait).
// Avec la clé publique, n'importe qui pouvait lire les conversations de
// n'importe quel utilisateur : la fonction utilise la clé de service et contourne
// donc la RLS fermée sur pi_conversations / pi_messages.
// Désormais : jeton du PERSONNEL obligatoire (celui émis par staff-login,
// HS256 signé avec SB_PROJECT_JWT_SECRET), non expiré, avec la claim app_role,
// sans claim de portail. `user_id` doit être l'identifiant du jeton (sub) :
// on ne lit que SES conversations. Jeton absent ou invalide → 401.
//
// Secrets : SB_URL / SUPABASE_URL, SERVICE_ROLE_KEY / SUPABASE_SERVICE_ROLE_KEY,
// SB_PROJECT_JWT_SECRET (les mêmes que staff-login). Déploiement :
//   supabase functions deploy messagerie-pull --no-verify-jwt
// ═══════════════════════════════════════════════════════════════════════════
const SUPABASE_URL = Deno.env.get("SB_URL") ?? Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const JWT_SECRET = Deno.env.get("SB_PROJECT_JWT_SECRET") ?? "";

const CORS = {
  "Access-Control-Allow-Origin": "https://erp-menko-holding.com",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

// ---- verifierJeton ----
function b64u(bytes: Uint8Array): string {
  let bin = ""; for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function egal(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
async function verifierJeton(jeton: string, secret: string, maintenantSec: number): Promise<Record<string, any> | null> {
  if (!secret || !jeton) return null;
  const p = jeton.split(".");
  if (p.length !== 3) return null;
  let header: any;
  try { header = JSON.parse(atob(p[0].replace(/-/g, "+").replace(/_/g, "/"))); } catch { return null; }
  if (!header || header.alg !== "HS256") return null;
  const enc = new TextEncoder();
  const cle = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = b64u(new Uint8Array(await crypto.subtle.sign("HMAC", cle, enc.encode(p[0] + "." + p[1]))));
  if (!egal(sig, p[2])) return null;
  let pl: any;
  try { pl = JSON.parse(atob(p[1].replace(/-/g, "+").replace(/_/g, "/"))); } catch { return null; }
  if (!pl || typeof pl.exp !== "number" || pl.exp <= maintenantSec) return null;
  // Personnel uniquement : claim app_role posée par staff-login ; aucun jeton portail ou hub.
  if (!pl.app_role || pl.kind || pl.portal_kind || pl.hub || !pl.sub) return null;
  return pl;
}
// ---- fin verifierJeton ----

async function rest(path: string): Promise<any[]> {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json" },
  });
  if (!r.ok) throw new Error(`REST ${path} → ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : [];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const bearer = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const jeton = await verifierJeton(bearer, JWT_SECRET, Math.floor(Date.now() / 1000));
  if (!jeton) return json({ error: "unauthorized" }, 401);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const userId = String(body?.user_id || "").trim();
  const since = String(body?.since || "1970-01-01T00:00:00Z");
  if (!userId) return json({ error: "missing_user_id" }, 400);
  // On ne sert que les conversations de la personne authentifiée.
  if (userId !== String(jeton.sub)) return json({ error: "forbidden" }, 403);
  if (isNaN(Date.parse(since))) return json({ error: "bad_since" }, 400);

  try {
    const contains = encodeURIComponent(JSON.stringify({ participants: [userId] }));
    const convRows = await rest(`pi_conversations?data=cs.${contains}&select=data,updated_at&order=updated_at.asc`);
    const conversations = convRows.map((r) => r.data).filter(Boolean);
    const convIds = conversations.map((c: any) => c.id).filter(Boolean);

    let messages: any[] = [];
    if (convIds.length) {
      const inList = convIds.map((id: string) => `"${String(id).replace(/"/g, "")}"`).join(",");
      const msgRows = await rest(
        `pi_messages?data->>conversation_id=in.(${encodeURIComponent(inList)})` +
        `&updated_at=gt.${encodeURIComponent(since)}&select=data,updated_at&order=updated_at.asc`);
      messages = msgRows.map((r) => r.data).filter(Boolean);
    }
    const convRecent = conversations.filter((c: any) => (c._modifie || c.date_creation || "") >= since);
    return json({ conversations: convRecent, messages, all_conversations: conversations });
  } catch {
    return json({ error: "server_error" }, 500);
  }
});
