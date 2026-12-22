"""Shared, literature-backed building blocks independent of imported projects."""
import json

from rdkit import Chem
from app.chemistry import decompose_smiles
from app.sequence import residue_token, valid_alias


def prepare_entry(entry):
    if not valid_alias(entry['abbreviation']) or (len(entry['abbreviation']) < 2 and entry['abbreviation'] != 'O'):
        raise ValueError('Invalid catalog abbreviation')
    if entry['abbreviation'].casefold() in {'ac', 'oh', 'nh2'}:
        raise ValueError('Terminal-cap abbreviations are reserved')
    molecule = Chem.MolFromSmiles(entry['smiles'])
    if molecule is None or len(Chem.GetMolFrags(molecule)) != 1:
        raise ValueError('A single stereochemically specified amino acid is required')
    if any(label == '?' for _, label in Chem.FindMolChiralCenters(molecule, includeUnassigned=True)):
        raise ValueError('Unspecified stereochemistry')
    query = Chem.MolFromSmarts('[N]-[C;X4]-[C](=[O])-[O;H1]')
    if len(molecule.GetSubstructMatches(query)) != 1:
        raise ValueError('Catalog currently supports unambiguous alpha-amino acids')
    combined = Chem.MolFromSmiles('')
    remove, last_c = [], None
    for index in range(5):
        donor = molecule if index == 2 else Chem.MolFromSequence('A')
        n, ca, carbonyl, oxygen, oh = donor.GetSubstructMatch(query)
        offset = combined.GetNumAtoms()
        combined = Chem.RWMol(Chem.CombineMols(combined, donor))
        if last_c is not None:
            combined.AddBond(last_c, offset + n, Chem.BondType.SINGLE)
        remove.append(offset + oh)
        last_c = offset + carbonyl
    for index in sorted(remove[:-1], reverse=True):
        combined.RemoveAtom(index)
    combined = combined.GetMol()
    Chem.SanitizeMol(combined)
    parsed = decompose_smiles(Chem.MolToSmiles(combined))
    if parsed.status != 'accepted' or len(parsed.residues) != 5:
        raise ValueError('Building block could not round-trip through the peptide parser')
    residue = parsed.residues[2]
    if entry['abbreviation'] == 'O' and residue.variant_hash != (
        '30db68a00287ac837b8ecbd09aa1cc79cd8c369958cdd549073e2c1fc5526aa8'
    ):
        raise ValueError('O is reserved for L-pyrrolysine')
    if not residue_token(residue).startswith('['):
        raise ValueError('Natural L/D codes are fixed and excluded from this catalog')
    ca = Chem.MolFromSmiles(parsed.canonical_smiles).GetAtomWithIdx(residue.anchors['ca'])
    cip = ca.GetProp('_CIPCode') if ca.HasProp('_CIPCode') else 'achiral'
    if cip != entry['alpha_cip']:
        raise ValueError(f'Alpha stereochemistry differs from reviewed assignment: {cip}')
    if not entry.get('references'):
        raise ValueError('At least one primary literature reference is required')
    for source in entry['references']:
        if not source.get('title') or not source.get('locator'):
            raise ValueError('A reference title and evidence location are required')
        if not source['url'].startswith(('https://doi.org/', 'https://pmc.ncbi.nlm.nih.gov/', 'https://pubmed.ncbi.nlm.nih.gov/')):
            raise ValueError('A primary literature URL is required')
    return {'variant_hash': residue.variant_hash, 'abbreviation': entry['abbreviation'], 'name': entry['name'],
            'free_smiles': Chem.MolToSmiles(molecule), 'donor_smiles': parsed.canonical_smiles,
            'residue_json': json.dumps(residue.__dict__), 'references_json': json.dumps(entry['references']),
            'reported_abbreviation': entry['reported_abbreviation'], 'stereo_label': entry['stereo_label']}


def register_entries(db, entries):
    prepared = [prepare_entry(entry) for entry in entries]
    if len({row['variant_hash'] for row in prepared}) != len(prepared):
        raise ValueError('Duplicate catalog structures')
    for row in prepared:
        conflict = db.execute('SELECT variant_hash FROM sequence_aliases WHERE abbreviation=? COLLATE NOCASE', (row['abbreviation'],)).fetchone()
        if conflict and conflict[0] != row['variant_hash']:
            raise ValueError(f"Existing abbreviation conflict: {row['abbreviation']}")
        keys = list(row)
        db.execute(f"INSERT INTO residue_catalog({','.join(keys)}) VALUES ({','.join('?' for _ in keys)}) ON CONFLICT(variant_hash) DO UPDATE SET "
                   + ','.join(f'{key}=excluded.{key}' for key in keys if key != 'variant_hash'), tuple(row.values()))
    return prepared
