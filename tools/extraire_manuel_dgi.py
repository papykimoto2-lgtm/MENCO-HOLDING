#!/usr/bin/env python3
"""Manuel DGI des valeurs vénales des terrains urbains non bâtis 2024-2025-2026 → CSV candidat pour l'import ONVF (brouillons).

Usage : python3 tools/extraire_manuel_dgi.py manuel.pdf candidat.csv [rapport.txt]
        python3 tools/extraire_manuel_dgi.py manuel.txt candidat.csv      (texte déjà extrait par pdftotext -layout)
Dépendance : pdftotext (poppler-utils) pour un PDF.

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

def texte(chemin):
    if chemin.lower().endswith(".pdf"):
        return subprocess.run(["pdftotext", "-layout", chemin, "-"], check=True, capture_output=True, text=True).stdout
    return open(chemin, encoding="utf-8", errors="replace").read()

def slug(s):
    s = unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode().upper()
    return re.sub(r"[^A-Z0-9]+", "-", s).strip("-")

def titre(s):
    return " ".join(w.capitalize() if w.lower() not in ("de", "du", "des", "la", "le", "les", "d", "l") else w.lower() for w in re.split(r"\s+", s.strip()))

def extraire(txt):
    lignes, rapport, commune, vus = [], [], "", {}
    for p, page in enumerate(txt.split("\f"), 1):
        for n, brut in enumerate(page.splitlines(), 1):
            if not brut.strip():
                continue
            m = RE_COMMUNE.match(brut)
            if m and not RE_MONTANT.search(brut):
                commune = titre(m.group("n")); continue
            montants = RE_MONTANT.findall(brut)
            if not montants:
                continue
            ref = "p.%d l.%d" % (p, n)
            r = RE_LIGNE.match(brut)
            if len(montants) != 1 or not r:
                rapport.append("%s : disposition non reconnue (plusieurs montants ou intitulé absent) → à traiter à la main : %s" % (ref, brut.strip()[:120])); continue
            if not commune:
                rapport.append("%s : montant sans commune identifiée → ignoré : %s" % (ref, brut.strip()[:120])); continue
            zone = re.sub(r"\s+", " ", r.group("zone")).strip(" .:-–")
            val = int(re.sub(r"[ \u00a0.]", "", r.group("val")))
            code = "%s-%s" % (slug(commune)[:24], slug(zone)[:24])
            if code in vus:
                code += "-" + hashlib.sha1(("%s|%d|%s" % (code, p, n)).encode()).hexdigest()[:4].upper()
                rapport.append("%s : code de zone déjà utilisé (même commune et même intitulé) → suffixe ajouté, vérifier : %s" % (ref, zone))
            vus[code] = 1
            ligne = dict(META); ligne.update({"code_zone": code, "nom_zone": zone, "commune": commune, "localite": "", "district": "", "region": "", "valeur_dgi_m2": val, "justificatif": "Manuel DGI %s" % ref})
            lignes.append(ligne)
    return lignes, rapport

def main(a):
    if len(a) < 3:
        print(__doc__); return 2
    lignes, rapport = extraire(texte(a[1]))
    with open(a[2], "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=COLS, delimiter=";"); w.writeheader(); w.writerows(lignes)
    communes = sorted({l["commune"] for l in lignes})
    synth = ["%d ligne(s) retenue(s), %d commune(s), %d point(s) à traiter à la main." % (len(lignes), len(communes), len(rapport)), "Communes : " + ", ".join(communes)] + rapport
    if len(a) > 3:
        open(a[3], "w", encoding="utf-8").write("\n".join(synth) + "\n")
    print("\n".join(synth[:2] + rapport[:15]))
    return 0

if __name__ == "__main__":
    sys.exit(main(sys.argv))
