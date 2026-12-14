/* intragroupe_cession_parcelle.sql exécuté pour de vrai dans PGlite : pièces miroir équilibrées, marge interne tracée, refus de saisies non conformes.
   PGlite n'est pas une dépendance du dépôt : tests IGNORÉS s'il est absent (PGLITE_DIR=<dossier>/node_modules/@electric-sql/pglite). */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');

function charger() { for (const p of [process.env.PGLITE_DIR, '@electric-sql/pglite']) { if (!p) continue; try { return require(p); } catch (e) { /* suivant */ } } return null; }
const lib = charger(), skip = !lib && 'PGlite absent (PGLITE_DIR=…/node_modules/@electric-sql/pglite)';
const sql = (f) => fs.readFileSync(path.join(__dirname, '..', 'supabase', f), 'utf8');
let db;

// intragroupe_miroir.sql : on n'en exécute que la fonction _ig_prochaine_ref et la vue de réciprocité (la fonction passer_operation_intragroupe n'est pas testée ici)
const miroir = () => sql('intragroupe_miroir.sql');

before(async () => {
  if (!lib) return;
  db = new lib.PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth; create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    create table public.pi_divisions (id text primary key, data jsonb not null default '{}');
    create table public.pi_ecritures (id text primary key, data jsonb not null default '{}');
    insert into public.pi_divisions values ('dS','{"nom":"Menko SARL","num_ref":"1"}'), ('dB','{"nom":"Menko Building","num_ref":"2"}');
  `);
  await db.exec(miroir());
  await db.exec(sql('intragroupe_cession_parcelle.sql'));
  await db.exec(`select set_config('request.jwt.claims', '{"app_role":"admin"}', false);`);
});
after(async () => { if (db) await db.close(); });

const appel = (o = {}) => {
  const a = Object.assign({ date: '2026-12-01', a: 'dS', b: 'dB', parc: 'parc_001', des: 'Îlot 12 lot 3', ht: 30000000, cout: 21000000, taux: 0, surf: 450 }, o);
  return db.query(`select public.passer_cession_interne_parcelle($1::date,$2,$3,$4,$5,$6,$7,$8,$9,null,'4512','4511','7013','6013','3111','6031','3111','6031',$10,$11) r`,
    [a.date, a.a, a.b, a.parc, a.des, a.ht, a.cout, a.taux, a.surf, a.tvaA || null, a.tvaB || null]);
};
const equilibre = (lignes) => { let d = 0, c = 0; for (const l of lignes) { if (l.sens === 'D') d += l.montant; else c += l.montant; } return [d, c]; };
const refus = async (p, motif) => { await assert.rejects(p, (e) => { assert.match(String(e.message), motif); return true; }); };

test('deux pièces équilibrées, une par division, marge interne tracée', { skip }, async () => {
  const r = (await appel()).rows[0].r;
  assert.equal(r.marge_interne, 9000000); assert.equal(r.ttc, 30000000);
  const p = (await db.query(`select data from public.pi_ecritures where data->>'intra_id' = $1 order by data->>'intra_role'`, [r.intra_id])).rows.map((x) => x.data);
  assert.equal(p.length, 2);
  assert.deepEqual(p.map((x) => x.division), ['dS', 'dB']);
  for (const x of p) { const [d, c] = equilibre(x.lignes); assert.equal(d, c); assert.equal(x.intra_marge, 9000000); assert.equal(x.parcelle_id, 'parc_001'); assert.equal(x.valide_le, undefined, 'brouillard'); }
  assert.deepEqual(p[0].lignes.map((l) => l.compte + l.sens), ['4512D', '7013C', '6031D', '3111C']);
  assert.deepEqual(p[1].lignes.map((l) => l.compte + l.sens), ['6013D', '4511C', '3111D', '6031C']);
  assert.match(p[0].ref, /^JL-2026-D1-/); assert.match(p[1].ref, /^JL-2026-D2-/);
});

test('avec TVA : 18 % collectée chez le cédant, déductible chez l\'acquéreur, pièces équilibrées', { skip }, async () => {
  const r = (await appel({ ht: 10000000, cout: 6000000, taux: 18, tvaA: '4431', tvaB: '4452', parc: 'parc_002' })).rows[0].r;
  assert.equal(r.tva, 1800000); assert.equal(r.ttc, 11800000);
  const p = (await db.query(`select data from public.pi_ecritures where data->>'intra_id' = $1`, [r.intra_id])).rows.map((x) => x.data);
  for (const x of p) { const [d, c] = equilibre(x.lignes); assert.equal(d, c); }
});

test('réciprocité : aucune anomalie après deux cessions', { skip }, async () => {
  assert.equal((await db.query('select * from public.v_intragroupe_reciprocite')).rows.length, 0);
  const m = (await db.query(`select sum(marge_interne)::numeric s from public.v_intragroupe_marge_stock where exercice = '2026'`)).rows[0].s;
  assert.equal(Number(m), 9000000 + 4000000);
});

test('refus : mêmes divisions, coût absent, mauvaise classe de compte, TVA sans comptes, date future, droit manquant', { skip }, async () => {
  await refus(appel({ b: 'dS' }), /Deux divisions différentes/);
  await refus(appel({ cout: 0 }), /Coût de revient requis/);
  await refus(appel({ ht: 0 }), /Prix de cession positif/);
  await refus(appel({ taux: 18 }), /Comptes de TVA requis/);
  await refus(appel({ date: '2999-01-01' }), /non future/);
  await refus(db.query(`select public.passer_cession_interne_parcelle('2026-12-01','dS','dB','p','x',100,50,0,null,null,'4512','4511','7013','6013','2111','6031','3111','6031')`), /classe 3/);
  await refus(db.query(`select public.passer_cession_interne_parcelle('2026-12-01','dS','dB','p','x',100,50,0,null,null,'4512','4511','7013','6013','3111','6031','3111','6031') where false union all select public.passer_cession_interne_parcelle('2026-12-01','dS','dX','p','x',100,50,0,null,null,'4512','4511','7013','6013','3111','6031','3111','6031')`), /Division inconnue/);
  await db.exec(`select set_config('request.jwt.claims', '{}', false);`);
  await refus(appel(), /Droit Comptabilité requis/);
  await db.exec(`select set_config('request.jwt.claims', '{"app_role":"admin"}', false);`);
});

test('atomicité : un refus ne laisse aucune pièce orpheline', { skip }, async () => {
  const avant = (await db.query('select count(*)::int n from public.pi_ecritures')).rows[0].n;
  await refus(appel({ cout: -5 }), /Coût de revient requis/);
  assert.equal((await db.query('select count(*)::int n from public.pi_ecritures')).rows[0].n, avant);
});

const appelMulti = (biens, o = {}) => {
  const a = Object.assign({ ht: 40000000, cout: 25000000, surf: 700 }, o);
  return db.query(`select public.passer_cession_interne_parcelle('2026-12-02'::date,'dS','dB',$1,'Plusieurs biens',$2,$3,0,$4,null,'4512','4511','7013','6013','3111','6031','3111','6031',null,null,$5::jsonb) r`,
    [biens[0].id, a.ht, a.cout, a.surf, JSON.stringify(biens)]);
};

test('plusieurs biens : une seule paire de pièces, biens et coûts tracés, somme des coûts contrôlée', { skip }, async () => {
  const biens = [{ id: 'lot:l1', surface: 300, cout: 10000000 }, { id: 'parc_009', surface: 400, cout: 15000000 }];
  const r = (await appelMulti(biens)).rows[0].r;
  assert.equal(r.marge_interne, 15000000);
  const p = (await db.query(`select data from public.pi_ecritures where data->>'intra_id' = $1 order by data->>'intra_role'`, [r.intra_id])).rows.map((x) => x.data);
  assert.equal(p.length, 2);
  for (const x of p) { const [d, c] = equilibre(x.lignes); assert.equal(d, c); assert.deepEqual(x.biens, biens); assert.equal(x.parcelle_id, 'lot:l1'); }
  assert.equal(p[0].lignes.find((l) => l.compte === '3111').montant, 25000000);
});

test('plusieurs biens : refus (somme des coûts, bien sans surface ou coût, liste vide)', { skip }, async () => {
  await refus(appelMulti([{ id: 'a', surface: 100, cout: 10000000 }, { id: 'b', surface: 100, cout: 10000000 }]), /somme des coûts/);
  await refus(appelMulti([{ id: 'a', surface: 0, cout: 25000000 }]), /surface et coût positifs/);
  await refus(appelMulti([{ id: 'a', surface: 100, cout: 0 }, { id: 'b', surface: 100, cout: 25000000 }]), /surface et coût positifs/);
  await refus(db.query(`select public.passer_cession_interne_parcelle('2026-12-02'::date,'dS','dB','x','d',1000,1000,0,10,null,'4512','4511','7013','6013','3111','6031','3111','6031',null,null,'[]'::jsonb)`), /Liste de biens invalide/);
});
