// Test de la vérification de jeton de messagerie-pull : node --test supabase/functions/messagerie-pull/jeton.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const src = fs.readFileSync(__dirname + '/index.ts', 'utf8');
const bloc = src.split('// ---- verifierJeton ----')[1].split('// ---- fin verifierJeton ----')[0]
  .replace(/\(jeton: string, secret: string, maintenantSec: number\): Promise<Record<string, any> \| null>/, '(jeton, secret, maintenantSec)')
  .replace(/\(bytes: Uint8Array\): string/, '(bytes)').replace(/\(a: string, b: string\): boolean/, '(a, b)')
  .replace(/let header: any;/, 'let header;').replace(/let pl: any;/, 'let pl;');
const verifierJeton = new Function(bloc + '; return verifierJeton;')();
const enc = new TextEncoder();
const u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
async function signer(payload, secret, alg = 'HS256') {
  const h = u({ alg, typ: 'JWT' }), p = u(payload);
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return h + '.' + p + '.' + Buffer.from(await crypto.subtle.sign('HMAC', k, enc.encode(h + '.' + p))).toString('base64url');
}
const S = 'secret-test', now = 1_800_000_000;
const ok = { role: 'authenticated', app_role: 'comptable', sub: 'u1', exp: now + 3600 };
test('jeton personnel valide accepté', async () => { assert.equal((await verifierJeton(await signer(ok, S), S, now)).sub, 'u1'); });
test('refus : clé publique (anon), absent, mauvais secret, expiré, mauvais alg', async () => {
  assert.equal(await verifierJeton('', S, now), null);
  assert.equal(await verifierJeton(await signer({ role: 'anon', exp: now + 9 }, S), S, now), null);
  assert.equal(await verifierJeton(await signer(ok, 'autre'), S, now), null);
  assert.equal(await verifierJeton(await signer({ ...ok, exp: now - 1 }, S), S, now), null);
  assert.equal(await verifierJeton(await signer(ok, S, 'none'), S, now), null);
  assert.equal(await verifierJeton(await signer(ok, S), '', now), null);
});
test('refus : jeton portail ou hub, même signé', async () => {
  assert.equal(await verifierJeton(await signer({ ...ok, kind: 'souscripteur' }, S), S, now), null);
  assert.equal(await verifierJeton(await signer({ ...ok, portal_kind: 'apporteur' }, S), S, now), null);
  assert.equal(await verifierJeton(await signer({ ...ok, hub: true }, S), S, now), null);
  assert.equal(await verifierJeton(await signer({ role: 'authenticated', sub: 'x', kind: 'souscripteur', scope_id: 'x', exp: now + 9 }, S), S, now), null);
});
