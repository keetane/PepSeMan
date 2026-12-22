
import pytest
from fastapi.testclient import TestClient
from rdkit import Chem

from app.config import Settings
from app.residue_catalog import prepare_entry, register_entries
from tests.test_service import L5, csv_bytes


NVA = {
    'abbreviation': 'Nva', 'name': 'L-Norvaline',
    'smiles': 'N[C@@H](CCC)C(=O)O', 'alpha_cip': 'S', 'stereo_label': 'L; Cα (S)',
    'reported_abbreviation': 'Nva', 'references': [{
        'title': 'Fluorescent Probes with Unnatural Amino Acids',
        'url': 'https://doi.org/10.1021/acschembio.0c00634', 'locator': 'Figure 3',
    }],
}


@pytest.mark.parametrize('changes', [
    {'smiles': 'NC(CCC)C(=O)O'},  # unassigned alpha center
    {'smiles': 'N[C@H](CCC)C(=O)O'},  # wrong enantiomer
    {'smiles': 'N[C@@H](C)C(=O)O'},  # natural alanine has a fixed code
    {'smiles': 'NCCC(=O)O'},  # beta amino acid is unsupported
    {'references': []},
    {'references': [{'title': 'bad', 'url': 'javascript:alert(1)', 'locator': 'x'}]},
])
def test_catalog_rejects_unreviewed_structures_and_sources(changes):
    with pytest.raises(ValueError):
        prepare_entry(NVA | changes)


def test_catalog_without_imports_shares_alias_and_reserves_codes(tmp_path, monkeypatch):
    import app.db as database
    import app.service as service
    from app.api import app

    settings = Settings(tmp_path, tmp_path / 'catalog.sqlite3', tmp_path / 'assets')
    monkeypatch.setattr(database, 'settings', settings)
    monkeypatch.setattr(service, 'settings', settings)
    with TestClient(app) as client:
        with database.connect() as db, database.transaction(db):
            variant = register_entries(db, [NVA])[0]['variant_hash']
        entries = client.get('/api/sequence-dictionary').json()
        assert len(entries) == 1
        assert entries[0]['abbreviation'] == '[Nva]'
        assert entries[0]['name'] == 'L-Norvaline'
        assert entries[0]['references'] == NVA['references']
        svg = client.get(entries[0]['structure_url'])
        assert svg.status_code == 200 and '<svg' in svg.text
        for name, expected in [('K(Ac)', 'K(Ac)'), ('R(Me2,a)', 'R(Me2,a)'), ('4-F,Cl', '[4-F,Cl]')]:
            assert client.put(f'/api/sequence-dictionary/{variant}', json={'abbreviation': name}).json()['abbreviation'] == expected
        for invalid in ('K(Ac', 'K()', 'K(<x>)'):
            assert client.put(f'/api/sequence-dictionary/{variant}', json={'abbreviation': invalid}).status_code == 422
        assert client.put(f'/api/sequence-dictionary/{variant}', json={'abbreviation': 'CustomNva'}).status_code == 200
        with database.connect() as db, database.transaction(db):
            register_entries(db, [NVA])
        assert client.get('/api/sequence-dictionary').json()[0]['abbreviation'] == '[CustomNva]'
        assert client.put(f'/api/sequence-dictionary/{variant}', json={'abbreviation': ''}).json()['abbreviation'] == '[Nva]'
        # Catalog defaults also reserve aliases, even when no sequence_aliases row exists.
        other = NVA | {'abbreviation': 'Abu', 'name': 'L-2-Aminobutyric acid', 'smiles': 'N[C@@H](CC)C(=O)O'}
        with database.connect() as db, database.transaction(db):
            other_variant = register_entries(db, [other])[0]['variant_hash']
        assert client.put(f'/api/sequence-dictionary/{other_variant}', json={'abbreviation': 'Nva'}).status_code == 409
        with database.connect() as db:
            db.execute("INSERT INTO sequence_aliases VALUES (?, 'Held', '2026-01-01')", (other_variant,))
            with pytest.raises(ValueError), database.transaction(db):
                register_entries(db, [NVA | {'abbreviation': 'Held'}])
            assert db.execute('SELECT abbreviation FROM residue_catalog WHERE variant_hash=?', (variant,)).fetchone()[0] == 'Nva'


def test_methoxyproline_identity_is_independent_of_neighbors():
    from app.chemistry import decompose_smiles

    identities = set()
    for tag in ("@", "@@"):
        residue = f"N1[C@@H](C[C{tag}H](OC)C1)C(=O)"
        variants = set()
        for left, right in (("AA", "AA"), ("GP", "ER"), ("WP", "YK")):
            suffix = Chem.MolToSmiles(Chem.MolFromSequence(right), canonical=False)
            # Join at peptide bonds using the backbone carboxyl of the prefix.
            mol = Chem.MolFromSequence(left)
            terminal = next(atom for atom in mol.GetAtoms() if atom.GetPDBResidueInfo().GetName().strip() == "OXT")
            carbon = terminal.GetNeighbors()[0].GetIdx()
            chain = Chem.RWMol(mol)
            chain.RemoveAtom(terminal.GetIdx())
            tail = Chem.MolFromSmiles(residue + suffix)
            joined = Chem.RWMol(Chem.CombineMols(chain, tail))
            joined.AddBond(carbon, chain.GetNumAtoms(), Chem.BondType.SINGLE)
            parsed = decompose_smiles(Chem.MolToSmiles(joined))
            assert parsed.status == "accepted"
            variants.add(parsed.residues[2].variant_hash)
        assert len(variants) == 1
        identities.update(variants)
    assert len(identities) == 2


def test_stearoyl_dictionary_alias_and_csv(tmp_path, monkeypatch):
    import app.db as database
    import app.service as service
    from app.api import app

    settings = Settings(tmp_path, tmp_path / "caps.sqlite3", tmp_path / "assets")
    monkeypatch.setattr(database, "settings", settings)
    monkeypatch.setattr(service, "settings", settings)
    with TestClient(app) as client:
        project = client.post("/api/projects", json={"name": "caps"}).json()["project_id"]
        url = f"/api/projects/{project}"
        imported = client.post(url + "/imports", params={"source_name": "caps.csv", "source_format": "csv"},
            content=csv_bytes([("C18", "C"*18+"(=O)"+L5, "100"), ("Ac", "CC(=O)"+L5, "50")])).json()
        with database.connect() as db:
            service.process_import(db, imported["import_id"])
        entry, = client.get("/api/sequence-dictionary").json()
        assert entry["abbreviation"] == "[N757690FC25]"
        assert entry["name"] == "Stearoyl (C18:0)"
        assert "<svg" in client.get(entry["structure_url"]).text
        edit = "/api/sequence-dictionary/" + entry["variant_hash"]
        assert client.put(edit, json={"abbreviation": "Ac"}).status_code == 422
        updated = client.put(edit, json={"abbreviation": "Stearoyl"}).json()
        assert updated["default_abbreviation"] == "[N757690FC25]"
        rows = client.get(url + "/decompositions").json()["rows"]
        assert {r["sequence"] for r in rows} == {"[Stearoyl]AAAAA", "[Ac]AAAAA"}
        csv = client.post(url + "/export", json={"mode": "selected_compounds",
            "structure_hashes": [r["structure_hash"] for r in rows]})
        assert "[Stearoyl]AAAAA" in csv.text
        assert client.put(edit, json={"abbreviation": ""}).json()["abbreviation"] == "[N757690FC25]"


def test_public_catalogs_register_together(tmp_path):
    import json
    from pathlib import Path
    from tests.test_service import make_db

    folder = Path(__file__).resolve().parents[1] / "examples"
    with make_db(tmp_path) as db:
        for filename, count in [("literature-amino-acids", 79), ("related-variants", 62)]:
            entries = json.loads((folder / (filename + ".json")).read_text(encoding="utf-8"))
            assert len(entries) == count
            register_entries(db, entries)
        assert db.execute("SELECT count(*) FROM residue_catalog").fetchone()[0] == 141
    with pytest.raises(ValueError, match="reserved"):
        prepare_entry(NVA | {"abbreviation": "O"})
