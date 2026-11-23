"""Local additive MMP estimates; never stored as experimental observations."""
import re
import statistics
from functools import lru_cache

from rdkit import Chem
from rdkit.Chem import Descriptors, Lipinski, rdMolDescriptors

from app.chemistry import decompose_smiles, parent_scaffold_svg, residue_building_block_svg
from app.sequence import residue_token, sequence_from_decomposition


@lru_cache(maxsize=1)
def natural_donors():
    donors = []
    for letter in 'ACDEFGHIKLMNPQRSTVWY':
        parsed = decompose_smiles(Chem.MolToSmiles(Chem.MolFromSequence('AA' + letter + 'AA')))
        for mirror in (False, True) if letter != 'G' else (False,):
            molecule = Chem.MolFromSmiles(parsed.canonical_smiles)
            if mirror:
                for index in parsed.residues[2].atom_indices:
                    atom = molecule.GetAtomWithIdx(index)
                    if atom.GetChiralTag() != Chem.ChiralType.CHI_UNSPECIFIED:
                        atom.InvertChirality()
            donor = decompose_smiles(Chem.MolToSmiles(molecule))
            residue = donor.residues[2]
            donors.append({'token': residue_token(residue), 'variant_hash': residue.variant_hash,
                           'smiles': donor.canonical_smiles, 'partner_position': 3})
    return tuple(donors)


def predict(parent_smiles, sequence, candidates, aliases, library=()):
    parent = decompose_smiles(parent_smiles)
    if parent.status != 'accepted':
        raise ValueError('Parent must have an accepted peptide decomposition.')
    parent_sequence = sequence_from_decomposition(parent, aliases)
    sequence = sequence or parent_sequence
    tokens = re.findall(r"\[[^\[\]]+\]|[A-Za-z]", sequence)
    prefix = parent_sequence[:-len("".join(residue_token(r, aliases) for r in parent.residues))]
    if "".join(tokens) != sequence or not sequence.startswith(prefix):
        raise ValueError("Use single-letter residues and dictionary abbreviations in brackets; keep terminal caps unchanged.")
    tokens = re.findall(r"\[[^\[\]]+\]|[A-Za-z]", sequence[len(prefix):])
    original = [residue_token(r, aliases) for r in parent.residues]
    if len(tokens) != len(original):
        raise ValueError("Keep the parent's residue count and terminal caps unchanged.")
    changes = [i for i, (a, b) in enumerate(zip(original, tokens)) if a != b]
    donors = list(library) + list(candidates)
    if changes:
        donors += list(natural_donors())
    donors += [{'token': token, 'variant_hash': residue.variant_hash, 'smiles': parent.canonical_smiles,
                'partner_position': i + 1} for i, (token, residue) in enumerate(zip(original, parent.residues))]
    chosen = []
    for i in changes:
        matches = [donor for donor in donors if donor['token'] == tokens[i]]
        if not matches:
            raise ValueError(f"Unknown residue {tokens[i]} at position {i + 1}; register its structure in the dictionary.")
        if len({donor['variant_hash'] for donor in matches}) != 1:
            raise ValueError(f"Ambiguous abbreviation {tokens[i]} at position {i + 1}.")
        chosen.append((i, matches[0]))
    groups = {}
    for candidate in candidates:
        groups.setdefault((candidate['assay_id'], candidate['endpoint']), []).append(candidate)
    supported = []
    for key, rows in groups.items():
        if not all(any(r['position'] == i + 1 and r['token'] == tokens[i] for r in rows) for i in changes):
            continue
        values = [r['parent_activity'] for r in rows]
        if max(values) - min(values) > 1e-8:
            continue
        supported.append((key, rows))
    activity_reason = None if supported else 'No compatible exact pChEMBL MMP evidence in one assay/endpoint.'
    if not supported:
        supported = [((None, None), [])]
    supported.sort(key=lambda group: (-len(group[1]), str(group[0])))
    (assay, endpoint), rows = supported[0]
    evidence, delta = [], 0.0 if rows or not changes else None
    for i in changes:
        matches = [r for r in rows if r['position'] == i + 1 and r['token'] == tokens[i]]
        if not rows:
            break
        effect = statistics.mean(r['delta'] for r in matches)
        delta += effect
        evidence.append({'position': i + 1, 'original': original[i], 'convert': tokens[i], 'delta': effect,
                         'pair_keys': sorted({r['pair_key'] for r in matches})})
    # Replace complete residue graphs. Bridge endpoints are intentionally excluded.
    mol = Chem.MolFromSmiles(parent.canonical_smiles)
    editable = Chem.RWMol(mol)
    remove = set()
    attachment_map, boundary_bonds = {}, {}
    for i, candidate in chosen:
        residue = parent.residues[i]
        if any(end['kind'] == 'residue' and end['position'] == i + 1
               for link in parent.cyclization_links for end in (link['first'], link['second'])):
            raise ValueError("Editing a cyclization endpoint is not supported for structure prediction.")
        partner = decompose_smiles(candidate['smiles'])
        replacement = partner.residues[candidate['partner_position'] - 1]
        donor = Chem.MolFromSmiles(partner.canonical_smiles)
        atoms = set(residue.atom_indices)
        donor_atoms = set(replacement.atom_indices)
        offset = editable.GetNumAtoms()
        editable = Chem.RWMol(Chem.CombineMols(editable, donor))
        anchors = {value: replacement.anchors[key] for key, value in residue.anchors.items()
                   if isinstance(value, int) and isinstance(replacement.anchors.get(key), int)}
        for bond in mol.GetBonds():
            a, b = bond.GetBeginAtomIdx(), bond.GetEndAtomIdx()
            if (a in atoms) == (b in atoms):
                continue
            inside, outside = (a, b) if a in atoms else (b, a)
            if inside not in anchors:
                raise ValueError("Cannot reconstruct this residue's attachment chemistry.")
            attachment_map[inside] = offset + anchors[inside]
            boundary_bonds[bond.GetIdx()] = (a, b, bond.GetBondType())
        remove.update(atoms)
        remove.update(offset + j for j in range(donor.GetNumAtoms()) if j not in donor_atoms)
    for a, b, kind in boundary_bonds.values():
        editable.AddBond(attachment_map.get(a, a), attachment_map.get(b, b), kind)
    for index in sorted(remove, reverse=True):
        editable.RemoveAtom(index)
    result = editable.GetMol()
    Chem.SanitizeMol(result)
    smiles = Chem.MolToSmiles(result, isomericSmiles=True)
    parsed = decompose_smiles(smiles)
    # Validate residue identities, allowing the canonical rotation of a cyclic backbone.
    expected = [r.variant_hash for r in parent.residues]
    for i, candidate in chosen:
        expected[i] = candidate['variant_hash']
    actual = [r.variant_hash for r in parsed.residues]
    valid = actual == expected or (parent.backbone_kind == 'head_to_tail' and
                                  any(actual == expected[k:] + expected[:k] for k in range(len(expected))))
    if parsed.status != 'accepted' or not valid or parsed.topology_signature != parent.topology_signature:
        raise ValueError("Reconstructed structure did not preserve the requested residues and topology.")
    # Locate changes after cyclic canonical rotation for the viewer/highlights.
    offset = next((k for k in range(len(expected)) if actual == expected[k:] + expected[:k]), 0)
    changed_positions = [((i - offset) % len(expected)) + 1 for i in changes]
    svg = parent_scaffold_svg(smiles, parsed.residues, cyclization_links=parsed.cyclization_links,
                              changed_positions=changed_positions)
    blocks = [{'position': i + 1, 'before': {'residues': [parent.residues[i].__dict__],
               'bb_svg': residue_building_block_svg(parent.canonical_smiles, parent.residues[i])},
               'after': {'residues': [parsed.residues[position - 1].__dict__],
               'bb_svg': residue_building_block_svg(smiles, parsed.residues[position - 1])}}
              for i, position in zip(changes, changed_positions)]
    return {'sequence': sequence, 'parent_sequence': parent_sequence, 'delta_activity': delta,
            'original': ', '.join(original[i] for i in changes),
            'convert': ', '.join(tokens[i] for i in changes), 'site_position': ', '.join(str(i + 1) for i in changes),
            'before_mw': Descriptors.MolWt(mol), 'after_mw': Descriptors.MolWt(result),
            'predicted_value': rows[0]['parent_activity'] + delta if rows and delta is not None else None,
            'parent_value': rows[0]['parent_activity'] if rows else None,
            'assay_id': assay, 'endpoint': endpoint, 'evidence': evidence, 'smiles': smiles,
            'scaffold_svg': svg, 'changed_positions': changes, 'prediction_reason': activity_reason,
            'viewer': {'is_prediction': True, 'site_kind': 'residue', 'site_position': (changes[0] + 1) if changes else 0,
                'partner_site_position': changed_positions[0] if changes else 0, 'blocks': blocks,
                'before': {**parent.as_json(), 'bb_svg': blocks[0]['before']['bb_svg'] if blocks else ''},
                'after': {**parsed.as_json(), 'bb_svg': blocks[0]['after']['bb_svg'] if blocks else ''},
                'parent_sequence': sequence_from_decomposition(parsed, aliases), 'changed_positions': changed_positions,
                'cyclization_links': parsed.cyclization_links, 'backbone_kind': parsed.backbone_kind,
                'scaffold_svg': svg, 'prediction_reason': activity_reason,
                'properties': {'before_chembl_value': rows[0]['parent_activity'] if rows else None,
                    'after_chembl_value': rows[0]['parent_activity'] + delta if rows and delta is not None else None,
                    'delta_chembl_value': delta, 'before_mw': Descriptors.MolWt(mol),
                    'after_mw': Descriptors.MolWt(result), 'delta_mw': Descriptors.MolWt(result) - Descriptors.MolWt(mol),
                    'assay_id': assay, 'endpoint': endpoint, 'logp': Descriptors.MolLogP(result),
                    'tpsa': rdMolDescriptors.CalcTPSA(result), 'hbd': Lipinski.NumHDonors(result),
                    'hba': Lipinski.NumHAcceptors(result)}, 'evidence': evidence},
            'molecular_weight': Descriptors.MolWt(result), 'delta_mw': Descriptors.MolWt(result) - Descriptors.MolWt(mol),
            'logp': Descriptors.MolLogP(result), 'tpsa': rdMolDescriptors.CalcTPSA(result),
            'hbd': Lipinski.NumHDonors(result), 'hba': Lipinski.NumHAcceptors(result),
            'warning': 'Additive pChEMBL estimate; interactions between substitutions are not modeled. Not experimentally validated.'}
