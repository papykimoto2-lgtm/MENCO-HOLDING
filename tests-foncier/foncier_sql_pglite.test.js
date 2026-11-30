/* Scripts SQL du portail Foncier Connect exécutés pour de vrai dans PostgreSQL 16 (PGlite) : garde des demandes d'information et dépôt de fichiers.
   PGlite n'est pas une dépendance du dépôt : les tests sont IGNORÉS s'il est absent (installer dans un dossier à part, puis PGLITE_DIR=<dossier>/node_modules/@electric-sql/pglite). */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');

function charger() { for (const p of [process.env.PGLITE_DIR, '@electric-sql/pglite']) { if (!p) continue; try { return require(p); } catch (e) { /* suivant */ } } return null; }
const lib = charger(), skip = !lib && 'PGlite absent (PGLITE_DIR=…/node_modules/@electric-sql/pglite)';
const sql = (f) => fs.readFileSync(path.join(__dirname, '..', 'supabase', f), 'utf8');
const T9 = ['pi_dossiers_fonciers', 'pi_evenements_fonciers', 'pi_intervenants_fonciers', 'pi_missions_foncieres', 'pi_publications_foncieres', 'pi_demandes_fonciers', 'pi_notifications_foncieres', 'pi_pieces_foncieres', 'pi_groupes_fonciers'];
let db;

/* Exécute `fn` avec les claims d'un jeton (et le rôle Postgres correspondant), puis rétablit. */
async function comme(claims, fn) {
  const role = claims.role || (claims.kind || claims.app_role ? 'authenticated' : 'anon');
  await db.exec(`select set_config('request.jwt.claims', '${JSON.stringify(claims).replace(/'/g, "''")}', false); set role ${role === 'service_role' ? 'service_role' : role};`);
  try { return await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claims', '', false);`); }
}
const refus = async (p, motif) => { await assert.rejects(p, (e) => { assert.match(String(e.message), motif); return true; }); };
const SOUS = { kind: 'souscripteur', client_id: 'c1' }, SOUS2 = { kind: 'souscripteur', client_id: 'c2' }, STAFF = { app_role: 'admin' }, SERVICE = { role: 'service_role' };

before(async () => {
  if (!lib) return;
  db = new lib.PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    create schema storage; create table storage.objects (bucket_id text, name text, metadata jsonb);
    create publication supabase_realtime;
    grant usage on schema public, auth to anon, authenticated, service_role;
    create table public.pi_clients (id text primary key, data jsonb not null default '{}', updated_at timestamptz default now(), scope_id text);
    create function public.fc__client_parcelles(p_c jsonb) returns text[] language sql stable as $$ select coalesce(array(select jsonb_array_elements_text(coalesce(p_c -> 'parcelles', '[]'::jsonb))), '{}') $$;
  `);
  for (const t of T9) await db.exec(`create table public.${t} (id text primary key, data jsonb not null default '{}', updated_at timestamptz default now(), scope_id text);`);
  await db.exec(`grant select, insert, update, delete on all tables in schema public to authenticated, service_role; grant select on storage.objects to authenticated;`);
  await db.exec(`alter table public.pi_demandes_fonciers enable row level security; alter table public.pi_demandes_fonciers force row level security;`);
  await db.exec(`create policy pi_demandes_staff on public.pi_demandes_fonciers for all to authenticated using ((auth.jwt() ->> 'app_role') is not null) with check ((auth.jwt() ->> 'app_role') is not null);`);   /* politique du personnel, comme en production */
  await db.exec(sql('foncier_connect_complement.sql'));        /* politiques souscripteur, journal en ajout seul, updated_at */
  await db.exec(sql('foncier_depot_fichiers_portail.sql'));     /* fc__dossier_du_client, fc_depot_* */
  await db.exec(sql('foncier_demandes_portail_garde.sql'));     /* le garde à tester */
  await db.exec(`
    insert into public.pi_clients values ('c1', '{"nom":"Client Un","parcelles":["p1"]}'), ('c2', '{"nom":"Client Deux","parcelles":["p2"]}');
    insert into public.pi_dossiers_fonciers values
      ('d1', '{"reference":"DOS-1","parcelle_id":"p1","niveau":"global","statut":"ouvert","responsable_id":"u9","etapes":[{"code":"e1","libelle":"Pièces","visibilite":"souscripteur","depot_souscripteur":{"ouvert":true,"categorie":"cni"}}]}'),
      ('d2', '{"reference":"DOS-2","parcelle_id":"p2","niveau":"global","statut":"ouvert","responsable_id":"u8"}');
  `);
});
after(async () => { if (db) await db.close(); });

const demande = (o = {}) => Object.assign({ id: 'dm1', reference: 'DI-2026-001', client_id: 'c1', dossier_id: 'd1', date: '2026-11-30', sujet: 'Où en est mon titre ?', statut: 'nouvelle',
  messages: [{ date: '2026-11-30T10:00:00Z', de: 'souscripteur', auteur: 'Client Un', texte: 'Bonjour' }] }, o);
const inserer = (d) => db.query('insert into public.pi_demandes_fonciers(id, data) values ($1, $2::jsonb)', [d.id, JSON.stringify(d)]);
const lire = async (id) => (await db.query('select data from public.pi_demandes_fonciers where id = $1', [id])).rows[0]?.data;
const maj = (id, d) => db.query('update public.pi_demandes_fonciers set data = $2::jsonb where id = $1', [id, JSON.stringify(d)]);

test('création par le souscripteur : acceptée, responsable repris du dossier', { skip }, async () => {
  await comme(SOUS, () => inserer(demande()));
  const d = await lire('dm1'); assert.equal(d.statut, 'nouvelle'); assert.equal(d.responsable_id, 'u9', 'le responsable vient du dossier, pas du client');
});

test('création refusée : dossier d\'un autre, faux statut, fausse réponse du promoteur, champ inconnu, texte énorme, mauvais client', { skip }, async () => {
  await comme(SOUS, async () => {
    await refus(inserer(demande({ id: 'x1', dossier_id: 'd2' })), /dossier non rattaché/);
    await refus(inserer(demande({ id: 'x2', statut: 'repondue' })), /une nouvelle demande est « nouvelle »/);
    await refus(inserer(demande({ id: 'x3', messages: [{ de: 'promoteur', auteur: 'Direction', texte: 'Votre titre est prêt', date: 'x' }] })), /message invalide/);
    await refus(inserer(demande({ id: 'x4', messages: demande().messages.concat(demande().messages) })), /un seul message/);
    await refus(inserer(Object.assign(demande({ id: 'x6' }), { admin: true })), /champ non autorisé/);
    await refus(inserer(demande({ id: 'x7', messages: [{ de: 'souscripteur', auteur: 'A', texte: 'x'.repeat(2001), date: 'x' }] })), /message invalide/);
    await refus(inserer(demande({ id: 'x8', client_id: 'c2' })), /row-level security|client invalide/);
    await refus(inserer(demande({ id: 'x9', reference: 'FAUX' })), /référence invalide/);
  });
  assert.equal(await lire('x1'), undefined);
});

test('responsable_id fourni par le souscripteur : ignoré, remplacé par celui du dossier', { skip }, async () => {
  await comme(SOUS, () => inserer(demande({ id: 'x5', reference: 'DI-2026-050', responsable_id: 'moi-meme' })));
  assert.equal((await lire('x5')).responsable_id, 'u9');
  await comme(SERVICE, () => db.query(`delete from public.pi_demandes_fonciers where id = 'x5'`));
});

test('plafond : 10 demandes ouvertes au plus', { skip }, async () => {
  await comme(SOUS, async () => {
    for (let i = 2; i <= 10; i++) await inserer(demande({ id: 'dm' + i, reference: 'DI-2026-' + String(i).padStart(3, '0') }));
    await refus(inserer(demande({ id: 'dm11', reference: 'DI-2026-011' })), /10 demandes ouvertes au plus/);
  });
});

test('réponse du souscripteur : un message ajouté, « en attente du souscripteur » → « en cours »', { skip }, async () => {
  await comme(STAFF, async () => { const d = await lire('dm1'); d.statut = 'attente_souscripteur'; d.messages.push({ date: '2026-11-30T11:00:00Z', de: 'promoteur', auteur: 'Direction', texte: 'Merci de joindre votre CNI' }); await maj('dm1', d); });
  await comme(SOUS, async () => {
    const d = await lire('dm1'); d.messages.push({ date: '2026-11-30T12:00:00Z', de: 'souscripteur', auteur: 'Client Un', texte: 'CNI jointe' }); d.statut = 'en_cours'; await maj('dm1', d);
  });
  const d = await lire('dm1'); assert.equal(d.statut, 'en_cours'); assert.equal(d.messages.length, 3);
});

test('réécriture refusée : message du promoteur modifié ou effacé, faux message, statut, dossier, sujet, deux messages d\'un coup', { skip }, async () => {
  await comme(SOUS, async () => {
    const base = await lire('dm1'), clone = () => JSON.parse(JSON.stringify(base));
    let d = clone(); d.messages[1].texte = 'Le promoteur a accepté ma demande'; await refus(maj('dm1', d), /messages existants/);
    d = clone(); d.messages = d.messages.filter((m) => m.de !== 'promoteur'); await refus(maj('dm1', d), /au plus un message ajouté|messages existants/);
    d = clone(); d.messages.push({ date: 'x', de: 'promoteur', auteur: 'Direction', texte: 'Accord' }); await refus(maj('dm1', d), /message invalide/);
    d = clone(); d.statut = 'cloturee'; await refus(maj('dm1', d), /statut ne se modifie pas/);
    d = clone(); d.statut = 'repondue'; await refus(maj('dm1', d), /statut ne se modifie pas/);
    d = clone(); d.dossier_id = 'd2'; await refus(maj('dm1', d), /dossier_id ne se modifie pas/);
    d = clone(); d.sujet = 'Autre sujet'; await refus(maj('dm1', d), /sujet ne se modifie pas/);
    d = clone(); d.reference = 'DI-2026-999'; await refus(maj('dm1', d), /reference ne se modifie pas/);
    d = clone(); d.responsable_id = 'moi'; await refus(maj('dm1', d), /responsable_id ne se modifie pas/);
    d = clone(); d.messages.push({ date: 'x', de: 'souscripteur', auteur: 'A', texte: 'a' }, { date: 'x', de: 'souscripteur', auteur: 'A', texte: 'b' }); await refus(maj('dm1', d), /au plus un message ajouté/);
    d = clone(); d.note_interne = 'x'; await refus(maj('dm1', d), /champ non autorisé/);
  });
  assert.equal((await lire('dm1')).messages[1].texte, 'Merci de joindre votre CNI', 'aucune réécriture n\'a abouti');
});

test('demande clôturée : figée pour le souscripteur ; le personnel et le service peuvent tout faire', { skip }, async () => {
  await comme(STAFF, async () => { const d = await lire('dm1'); d.statut = 'cloturee'; await maj('dm1', d); });
  await comme(SOUS, async () => { const d = await lire('dm1'); d.messages.push({ date: 'x', de: 'souscripteur', auteur: 'A', texte: 'encore' }); await refus(maj('dm1', d), /clôturée/); });
  await comme(STAFF, async () => { const d = await lire('dm1'); d.statut = 'en_cours'; d.messages[0].texte = 'corrigé par le personnel'; await maj('dm1', d); });
  await comme(SERVICE, async () => { const d = await lire('dm1'); d.statut = 'repondue'; await maj('dm1', d); });
  assert.equal((await lire('dm1')).statut, 'repondue');
});

test('isolement : un autre souscripteur ne voit ni ne modifie la demande', { skip }, async () => {
  await comme(SOUS2, async () => {
    assert.equal((await db.query('select count(*)::int as n from public.pi_demandes_fonciers')).rows[0].n, 0);
    const r = await db.query(`update public.pi_demandes_fonciers set data = jsonb_set(data, '{statut}', '"cloturee"')`); assert.equal(r.affectedRows, 0);
  });
});

/* ── Dépôt de fichiers (PR « le fichier doit exister dans le stockage ») ── */
const PIECE = (n) => 'pf' + String(n).padStart(32, '0'), HASH = 'a'.repeat(64), CIBLE = JSON.stringify({ kind: 'souscripteur', dossier_id: 'd1', etape_code: 'e1' });
const valider = (id, taille = 1000, type = 'application/pdf') => db.query('select public.fc_depot_valider($1::jsonb, $2, $3, $4, $5::bigint, $6, $7) as r', [CIBLE, id, 'cni.pdf', type, taille, HASH, '']).then((x) => x.rows[0].r);

test('dépôt : sans fichier dans le stockage, aucune pièce n\'est enregistrée (appel direct avec un jeton portail)', { skip }, async () => {
  await comme(SOUS, async () => {
    const r = await valider(PIECE(1)); assert.equal(r.ok, false); assert.match(r.erreur, /Fichier introuvable dans le stockage/);
  });
  assert.equal((await db.query('select count(*)::int as n from public.pi_pieces_foncieres')).rows[0].n, 0);
});

test('dépôt : fichier présent avec la bonne taille et le bon type → pièce « à vérifier » et journal ; taille ou type différents → refus', { skip }, async () => {
  await db.exec(`insert into storage.objects values ('pieces-foncieres', 'd1/${PIECE(2)}', '{"size": 1000, "mimetype": "application/pdf"}'), ('pieces-foncieres', 'd1/${PIECE(3)}', '{"size": 1000, "mimetype": "image/png"}');`);
  await comme(SOUS, async () => {
    assert.match((await valider(PIECE(3))).erreur, /Fichier introuvable/, 'type annoncé ≠ type stocké');
    assert.match((await valider(PIECE(2), 999)).erreur, /Fichier introuvable/, 'taille annoncée ≠ taille stockée');
    const r = await valider(PIECE(2)); assert.equal(r.ok, true);
    assert.match((await valider(PIECE(2))).erreur, /déjà enregistré/);
  });
  const p = (await db.query(`select data from public.pi_pieces_foncieres where id = '${PIECE(2)}'`)).rows[0].data;
  assert.equal(p.statut, 'a_verifier'); assert.equal(p.client_id, 'c1'); assert.equal(p.chemin, 'd1/' + PIECE(2));
  assert.equal((await db.query(`select count(*)::int as n from public.pi_evenements_fonciers where data->>'type' = 'piece_souscripteur'`)).rows[0].n, 1);
});

test('dépôt : le dossier d\'un autre souscripteur reste refusé même avec un fichier présent', { skip }, async () => {
  await db.exec(`insert into storage.objects values ('pieces-foncieres', 'd1/${PIECE(4)}', '{"size": 1000, "mimetype": "application/pdf"}');`);
  await comme(SOUS2, async () => { const r = await valider(PIECE(4)); assert.equal(r.ok, false); assert.match(r.erreur, /Dépôt non autorisé/); });
});

test('consultation d\'une pièce : journalisée une fois par tranche de 10 minutes, refusée pour un autre client', { skip }, async () => {
  await db.exec(`update public.pi_pieces_foncieres set data = data || '{"visibilite":"souscripteur"}'::jsonb where id = '${PIECE(2)}';`);
  const ouvrir = () => db.query('select public.fc_portail_piece_chemin($1) as r', [PIECE(2)]).then((x) => x.rows[0].r);
  await comme(SOUS, async () => {
    const a = await ouvrir(); assert.equal(a.ok, true); const b = await ouvrir(); assert.equal(b.ok, true);
  });
  assert.equal((await db.query(`select count(*)::int as n from public.pi_evenements_fonciers where data->>'type' = 'piece_consultee_portail'`)).rows[0].n, 1, 'une seule trace malgré deux ouvertures');
  await comme(SOUS2, async () => { assert.equal((await ouvrir()).ok, false); });
  assert.equal((await db.query(`select count(*)::int as n from public.pi_evenements_fonciers where data->>'type' = 'piece_consultee_portail'`)).rows[0].n, 1, 'un refus n\'est pas journalisé');
});
