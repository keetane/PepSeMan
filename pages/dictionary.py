"""Generate public demo references without using any project or alias database."""
import json
from pathlib import Path
from rdkit import Chem
from rdkit.Chem.Draw import rdMolDraw2D

NAMES = dict(zip("ACDEFGHIKLMNPQRSTUVWY", (
    "Alanine Cysteine Aspartate Glutamate Phenylalanine Glycine Histidine Isoleucine "
    "Lysine Leucine Methionine Asparagine Proline Glutamine Arginine Serine "
    "Threonine Selenocysteine Valine Tryptophan Tyrosine"
).split(), strict=True))
EXTRA = {
    "[Aib]": ("2-Aminoisobutyric acid", "NC(C)(C)C(=O)O"),
    "[Sar]": ("Sarcosine", "CNCC(=O)O"),
    "[Nle]": ("Norleucine", "N[C@@H](CCCC)C(=O)O"),
    "[Orn]": ("Ornithine", "N[C@@H](CCCN)C(=O)O"),
    "[C18]": ("Stearoyl (stearic acid)", "C"*18+"(=O)O"),
}


def build_dictionary(out: Path, rows):
    folder = out / "blocks"
    folder.mkdir(exist_ok=True)
    codes = sorted({t for row in rows for t in [row["cap"], *row["tokens"]] if t})
    entries = []
    for i, code in enumerate(codes):
        d = code.islower() if len(code) == 1 else code.startswith("[d")
        if len(code) == 1:
            name = NAMES[code.upper()]
            mol = Chem.MolFromFASTA(code.upper().replace("U", "C"))
            if code.upper() == "U":
                next(a for a in mol.GetAtoms() if a.GetAtomicNum() == 16).SetAtomicNum(34)
                Chem.SanitizeMol(mol)
            kind = "Amino acid"
        else:
            name, smiles = EXTRA[code.replace("[d", "[")]
            mol = Chem.MolFromSmiles(smiles)
            kind = "N-terminal cap" if code == "[C18]" else "Nonstandard residue"
        if d:
            for atom in mol.GetAtoms():
                atom.InvertChirality()
        stereo = "D" if d else "L" if Chem.FindMolChiralCenters(mol) else "—"
        drawer = rdMolDraw2D.MolDraw2DSVG(240, 115)
        drawer.DrawMolecule(mol)
        drawer.FinishDrawing()
        image = f"blocks/{i}.svg"
        (out / image).write_text(drawer.GetDrawingText(), encoding="utf8")
        entries.append(dict(code=code, name=name, kind=kind, stereo=stereo, image=image))
    (out / "dictionary.json").write_text(json.dumps(entries), encoding="utf8")
