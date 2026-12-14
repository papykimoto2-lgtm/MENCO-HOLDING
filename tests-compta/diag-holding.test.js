const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

test('Comptes Holding : la configuration ERP est lue depuis SB, jeton staff utilisé', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(async function () {
      window.hasRole = function () { return true; };
      localStorage.removeItem('menko_hub_sb');
      SB_URL_DEFAUT = 'https://abc.supabase.co'; SB_KEY_DEFAUT = 'anonkey-1234567890';
      localStorage.removeItem('sb_url'); localStorage.removeItem('sb_key'); localStorage.removeItem('sb_mode');
      STAFF.token = 'jwt-staff'; STAFF.expire = Date.now() + 60000;
      const vus = [];
      window.fetch = async function (u, o) { vus.push({ u: String(u), a: o && o.headers && o.headers.Authorization }); return { ok: true, json: async function () { return []; } }; };
      if (!document.getElementById('btn-diag-holding')) { const b = document.createElement('button'); b.id = 'btn-diag-holding'; document.body.appendChild(b); }
      if (!document.getElementById('diag-holding-result')) { const d = document.createElement('div'); d.id = 'diag-holding-result'; document.body.appendChild(d); }
      await lancerDiagHolding();
      return { html: document.getElementById('diag-holding-result').innerHTML, vus: vus };
    });
    assert.doesNotMatch(r.html, /Aucune configuration cloud trouvée/);
    const pi = r.vus.find(function (x) { return /pi_users/.test(x.u); });
    assert.ok(pi); assert.equal(pi.a, 'Bearer jwt-staff');
  } finally { await app.fermer(); }
});
