"""Build the static, read-only synthetic explorer without accessing the local DB."""
import hashlib
import json
import re
import shutil
from collections import defaultdict
from itertools import combinations
from pathlib import Path

from rdkit import Chem

from app.chemistry import decompose_smiles, parent_scaffold_svg
from app.mmp import _matching_sites
from pages.dictionary import build_dictionary

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "examples/PepSeMan.sdf"
OUT = ROOT / "data/pages-site"
DIGEST = "5e8149db97bd3de2f0388e3ca75d70f744ec650ed37e67575a3492b2fdec3bc3"


def build():
    if hashlib.sha256(SOURCE.read_bytes()).hexdigest() != DIGEST:
        raise ValueError("Only the reviewed synthetic fixture is allowed")
    images = OUT / "structures"
    images.mkdir(parents=True, exist_ok=True)
    rows, structures, pairs = [], [], []
    contexts = defaultdict(list)
    for i, mol in enumerate(Chem.SDMolSupplier(str(SOURCE))):
        ident = mol.GetProp("Molecule ChEMBL ID")
        if not re.fullmatch(r"PSM-[12]-\d{4}", ident) or mol.GetProp("Synthetic Data") != "true":
            raise ValueError("Invalid demo record")
        parsed = decompose_smiles(Chem.MolToSmiles(mol))
        seq = mol.GetProp("Sequence").replace("[Stearoyl]", "").replace("[Sec]", "U").replace("[dSec]", "u")
        tokens = re.findall(r"\[[^\]]+\]|[A-Za-z]", seq)
        if parsed.status != "accepted" or len(tokens) != len(parsed.residues):
            raise ValueError(ident)
        cap = "" if parsed.n_cap == "H" else "[C18]"
        rows.append(dict(id=ident, cap=cap, tokens=tokens, activity=float(mol.GetProp("pChEMBL Value")),
                         mw=float(mol.GetProp("Molecular Weight")), assay=mol.GetProp("Assay ChEMBL ID")))
        keys = tuple(r.variant_hash for r in parsed.residues)
        structures.append(dict(residues=list(keys), n_cap=parsed.n_cap, c_cap=parsed.c_cap,
                               topology_signature=parsed.topology_signature, backbone_kind=parsed.backbone_kind, links=[]))
        full = (parsed.n_cap, *keys, parsed.c_cap)
        for k in range(len(full)):
            contexts[k, full[:k], full[k+1:]].append(i)
        svg = parent_scaffold_svg(parsed.canonical_smiles, parsed.residues, width=1000, height=320)
        (images / f"{i}.svg").write_text(svg, encoding="utf8")
    for group in contexts.values():
        for i, j in combinations(group, 2):
            sites = _matching_sites(structures[i], structures[j])
            if len(sites) == 1:
                kind, pos, _ = sites[0]
                if kind == "c_cap":
                    raise ValueError("Unexpected C-terminal substitution")
                pairs.append([i, j, pos if kind == "residue" else 0])
    if len(rows) != 902 or len(pairs) != 2917:
        raise ValueError((len(rows), len(pairs)))
    build_dictionary(OUT, rows)
    (OUT / "demo.json").write_text(json.dumps(dict(rows=rows, pairs=pairs), allow_nan=False), encoding="utf8")
    for file in ("index.html", "demo.css", "demo.js"):
        shutil.copyfile(ROOT / "pages" / file, OUT / file)
    shutil.copyfile(ROOT / "frontend/public/app-icon.png", OUT / "icon.png")
    shutil.copyfile(ROOT / "LICENSE", OUT / "LICENSE.txt")
    (OUT / ".nojekyll").touch()


if __name__ == "__main__":
    build()
