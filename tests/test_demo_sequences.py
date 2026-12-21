"""Check the public SDF against the same structure labels as R Decomposition."""
from pathlib import Path

from rdkit import Chem

from app.chemistry import decompose_smiles
from app.sequence import sequence_from_decomposition


def test_demo_parent_neighborhoods():
    path = Path(__file__).resolve().parents[1] / "examples" / "PepSeMan.sdf"
    records = Chem.SDMolSupplier(str(path))
    assert len(records) == 902
    for group, parent in enumerate(("HAPPYMERRYCHRISTMAS", "PEPTIDESEQUENCEMAN"), 1):
        sequences = set()
        positions = set()
        for offset in range(51):
            molecule = records[800 + (group - 1) * 51 + offset]
            assert molecule.GetProp("Molecule ChEMBL ID") == f"PepSeMan-{group}-{401 + offset:04d}"
            assert molecule.GetProp("Synthetic Data") == "true"
            assert molecule.GetProp("Parent Sequence") == parent
            sequence = sequence_from_decomposition(decompose_smiles(Chem.MolToSmiles(molecule)))
            assert molecule.GetProp("Sequence") == sequence
            changed = {i for i, (a, b) in enumerate(zip(parent, sequence, strict=True)) if a != b}
            assert len(changed) == (0 if offset == 0 else 1)
            positions.update(changed)
            sequences.add(sequence)
        assert len(sequences) == 51
        assert positions == set(range(len(parent)))
