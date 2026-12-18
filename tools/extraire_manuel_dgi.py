#!/usr/bin/env python3
"""Manuel DGI des valeurs vénales des terrains urbains non bâtis 2024-2025-2026 → CSV candidat pour l'import ONVF (brouillons).

Usage : python3 tools/extraire_manuel_dgi.py manuel.pdf candidat.csv [rapport.txt] [--config calibrage.json] [--pages 1-3]
        python3 tools/extraire_manuel_dgi.py manuel.txt candidat.csv      (texte déjà extrait par pdftotext -layout)
        python3 tools/extraire_manuel_dgi.py manuel.pdf --calibrer [diagnostic.txt] [--config calibrage.json] [--pages 1-3]
Dépendance : pdftotext (poppler-utils) pour un PDF.
Calibrage : --calibrer n'écrit aucun CSV ; il classe chaque ligne (commune, retenue, rejetée + raison, titre possible) et résume la disposition.
Le fichier --config (JSON) ajuste l'outil sans toucher au code : commune_regex (groupe « n »), ligne_regex (groupes « zone » et « val »),
montants_attendus + montant_index (tableau à plusieurs colonnes : on prend la colonne choisie, 0 = première, -1 = dernière), et tout champ de META
(nature_zone, source, version_source, date_source, date_debut, date_fin…).

Principes (aucune valeur n'est inventée) :
- Une ligne n'est retenue que si elle porte UN seul montant en fin de ligne, sous un intitulé de commune reconnu.
- Tout le reste (plusieurs montants, intitulé de commune absent, montant isolé) va au RAPPORT, jamais au CSV.
- Le CSV s'importe dans l'écran ONVF : toujours en brouillon ; un validateur vérifie puis publie après contrôle contre le PDF (colonne « justificatif » = page et ligne).
- Métadonnées de source tirées de la fiche officielle (DGI, 23 septembre 2024 ; années 2024, 2025, 2026). À corriger ici si le PDF indique autre chose.
- Disposition réelle du PDF inconnue à la rédaction : calibrer sur les 2-3 premières pages avant tout import massif (voir docs/GUIDE_EXTRACTION_MANUEL_DGI.md).
"""
import sys, re, csv, subprocess, unicodedata, hashlib

SOURCE = "Manuel des valeurs vénales des terrains urbains non bâtis 2024-2025-2026 (DGI)"
META = {"nature_zone": "urbaine", "unite": "m2", "source": SOURCE, "source_code": "DGI-VV-2024-2026",
        "version_source": "2024-09-23", "date_source": "2024-09-23", "date_debut": "2024-01-01", "date_fin": "2026-12-31"}
COLS = ["code_zone", "nom_zone", "nature_zone", "commune", "localite", "district", "region", "valeur_dgi_m2", "unite", "source",
        "source_code", "version_source", "date_source", "date_debut", "date_fin", "justificatif"]
RE_COMMUNE = re.compile(r"^\s*(?:COMMUNE|VILLE)\s+(?:DE\s+|D['’]\s*|DU\s+)?(?P<n>[A-ZÉÈÊÀÂÎÔÛÇ][\w'’ \-]{1,60}?)\s*$", re.I)
RE_MONTANT = re.compile(r"(?<![\d.,])(\d{1,3}(?:[ \u00a0.]\d{3})+|\d{4,9})(?![\d.,])")
RE_LIGNE = re.compile(r"^\s*(?P<zone>[^\d\s][^\n]*?[^\d\s])\s{2,}(?P<val>(?:\d{1,3}(?:[ \u00a0.]\d{3})+|\d{4,9}))\s*(?:F\s*CFA|FCFA|F)?\s*$", re.I)

def texte(chemin, pages=None):
    if chemin.lower().endswith(".pdf"):
        cmd = ["pdftotext", "-layout"] + (["-f", str(pages[0]), "-l", str(pages[1])] if pages else []) + [chemin, "-"]
        t = subprocess.run(cmd, check=True, capture_output=True, text=True).stdout
        if pages and pages[0] > 1:
            t = "\f" * (pages[0] - 1) + t   # conserve la numérotation réelle des pages
        return t
    return open(chemin, encoding="utf-8", errors="replace").read()

def slug(s):
    s = unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode().upper()
    return re.sub(r"[^A-Z0-9]+", "-", s).strip("-")

def titre(s):
    return " ".join(w.capitalize() if w.lower() not in ("de", "du", "des", "la", "le", "les", "d", "l") else w.lower() for w in re.split(r"\s+", s.strip()))

def charger_config(chemin):
    cfg = {}
    if chemin:
        cfg = __import__("json").load(open(chemin, encoding="utf-8"))
    return cfg

def pages_sel(spec):
    if not spec:
        return None
    m = re.match(r"^(\d+)(?:-(\d+))?$", spec.strip())
    if not m:
        raise SystemExit("--pages attend « N » ou « N-M ».")
    a = int(m.group(1)); b = int(m.group(2) or a)
    return (a, b) if a <= b and a >= 1 else (_ for _ in ()).throw(SystemExit("--pages invalide."))

def classer_lignes(txt, cfg=None, pages=None):
    """Retourne (lignes_csv, journal). journal = [(page, ligne, type, raison, texte)], type ∈ commune|retenue|rejet|titre|ignoree."""
    cfg = cfg or {}
    meta = dict(META); meta.update({k: v for k, v in cfg.items() if k in META})
    re_commune = re.compile(cfg["commune_regex"], re.I) if cfg.get("commune_regex") else RE_COMMUNE
    re_ligne = re.compile(cfg["ligne_regex"], re.I) if cfg.get("ligne_regex") else RE_LIGNE
    attendus, idx = cfg.get("montants_attendus"), int(cfg.get("montant_index", 0))
    lignes, journal, commune, vus = [], [], "", {}
    for p, page in enumerate(txt.split("\f"), 1):
        if pages and not (pages[0] <= p <= pages[1]):
            continue
        for n, brut in enumerate(page.splitlines(), 1):
            if not brut.strip():
                continue
            T = brut.strip()[:120]
            m = re_commune.match(brut)
            if m and not RE_MONTANT.search(brut):
                commune = titre(m.group("n")); journal.append((p, n, "commune", commune, T)); continue
            montants = RE_MONTANT.findall(brut)
            if not montants:
                haut = re.sub(r"[^A-Za-zÀ-ÿ]", "", brut)
                journal.append((p, n, "titre" if len(haut) >= 4 and brut.strip() == brut.strip().upper() and len(brut.split()) <= 10 else "ignoree", "", T)); continue
            if attendus and len(montants) == int(attendus):
                pos = RE_MONTANT.search(brut).start(); zone, val_txt = brut[:pos], montants[idx]
                if not zone.strip() or not re.match(r"^\s*[^\d\s]", zone):
                    journal.append((p, n, "rejet", "intitulé absent", T)); continue
            else:
                r = re_ligne.match(brut)
                if len(montants) != 1 or not r:
                    journal.append((p, n, "rejet", "plusieurs montants" if len(montants) > 1 else "intitulé absent ou disposition non reconnue", T)); continue
                zone, val_txt = r.group("zone"), r.group("val")
            if not commune:
                journal.append((p, n, "rejet", "sans commune identifiée", T)); continue
            zone = re.sub(r"\s+", " ", zone).strip(" .:-–")
            val = int(re.sub(r"[ \u00a0.]", "", val_txt))
            code = "%s-%s" % (slug(commune)[:24], slug(zone)[:24]); suffixe = ""
            if code in vus:
                code += "-" + hashlib.sha1(("%s|%d|%s" % (code, p, n)).encode()).hexdigest()[:4].upper(); suffixe = "code de zone en double (suffixe ajouté)"
            vus[code] = 1
            ligne = dict(meta); ligne.update({"code_zone": code, "nom_zone": zone, "commune": commune, "localite": "", "district": "", "region": "", "valeur_dgi_m2": val, "justificatif": "Manuel DGI p.%d l.%d" % (p, n)})
            lignes.append(ligne); journal.append((p, n, "retenue", suffixe, T))
    return lignes, journal

def extraire(txt, cfg=None, pages=None):
    lignes, journal = classer_lignes(txt, cfg, pages)
    rapport = ["p.%d l.%d : %s → à traiter à la main : %s" % (p, n, r, t) for p, n, ty, r, t in journal if ty == "rejet"]
    rapport += ["p.%d l.%d : %s → vérifier : %s" % (p, n, r, t) for p, n, ty, r, t in journal if ty == "retenue" and r]
    return lignes, rapport

def diagnostic(txt, journal):
    c = {}
    for _, _, ty, _, _ in journal:
        c[ty] = c.get(ty, 0) + 1
    out = []
    if not txt.strip():
        out.append("⛔ Aucun texte extrait : PDF scanné (image) ? OCR nécessaire avant extraction.")
    out.append("Lignes : %d commune(s) détectée(s), %d retenue(s), %d rejetée(s), %d titre(s) possible(s), %d sans montant ni titre." % (c.get("commune", 0), c.get("retenue", 0), c.get("rejet", 0), c.get("titre", 0), c.get("ignoree", 0)))
    if not c.get("commune"):
        out.append("⚠ Aucun intitulé de commune reconnu : voir « titres possibles » ci-dessous et ajuster commune_regex dans le fichier de calibrage.")
    raisons = {}
    for _, _, ty, r, _ in journal:
        if ty == "rejet":
            raisons[r] = raisons.get(r, 0) + 1
    if raisons:
        out.append("Rejets par raison : " + " ; ".join("%s = %d" % (k, v) for k, v in sorted(raisons.items(), key=lambda x: -x[1])))
        if raisons.get("plusieurs montants", 0) >= 3:
            out.append("→ Beaucoup de lignes à plusieurs montants : tableau à colonnes ? Renseigner montants_attendus et montant_index.")
    for titre_, ty in (("Titres possibles (intitulés de commune ou de rubrique)", "titre"), ("Exemples de lignes retenues", "retenue"), ("Exemples de lignes rejetées", "rejet")):
        ex = [(p, n, r, t) for p, n, y, r, t in journal if y == ty][:12]
        if ex:
            out.append("\n" + titre_ + " :")
            out += ["  p.%d l.%d%s  %s" % (p, n, (" [" + r + "]") if r and ty == "rejet" else "", t) for p, n, r, t in ex]
    return out

def main(a):
    a = list(a[1:]); opt = {}
    for k in ("--config", "--pages"):
        if k in a:
            i = a.index(k); opt[k] = a[i + 1] if i + 1 < len(a) else ""; del a[i:i + 2]
    calibrer = "--calibrer" in a
    if calibrer:
        a.remove("--calibrer")
    if not a or (not calibrer and len(a) < 2):
        print(__doc__); return 2
    cfg, pages = charger_config(opt.get("--config")), pages_sel(opt.get("--pages"))
    txt = texte(a[0], pages) if a[0].lower().endswith(".pdf") else texte(a[0])
    if calibrer:
        _, journal = classer_lignes(txt, cfg, None if a[0].lower().endswith(".pdf") else pages)
        sortie = diagnostic(txt, journal)
        if len(a) > 1:
            open(a[1], "w", encoding="utf-8").write("\n".join(sortie) + "\n")
        print("\n".join(sortie)); return 0
    lignes, rapport = extraire(txt, cfg, None if a[0].lower().endswith(".pdf") else pages)
    with open(a[1], "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=COLS, delimiter=";"); w.writeheader(); w.writerows(lignes)
    communes = sorted({l["commune"] for l in lignes})
    synth = ["%d ligne(s) retenue(s), %d commune(s), %d point(s) à traiter à la main." % (len(lignes), len(communes), len(rapport)), "Communes : " + ", ".join(communes)] + rapport
    if len(a) > 2:
        open(a[2], "w", encoding="utf-8").write("\n".join(synth) + "\n")
    print("\n".join(synth[:2] + rapport[:15]))
    return 0

if __name__ == "__main__":
    sys.exit(main(sys.argv))
