import pytest
from rdkit import Chem
from app.chemistry import decompose_smiles
from app.prediction import predict


def test_additive_prediction_reconstructs_adjacent_substitutions_and_rejects_unknown():
    parent = Chem.MolToSmiles(Chem.MolFromSequence('AAAAA'))
    baseline = predict(parent, '', [], {})
    assert baseline['sequence'] == 'AAAAA'
    assert baseline['predicted_value'] is None
    candidates = []
    for seq, position, delta in [('AVAAA', 2, 0.4), ('AAGAA', 3, -0.1)]:
        partner = decompose_smiles(Chem.MolToSmiles(Chem.MolFromSequence(seq)))
        candidates.append(dict(assay_id='assay', endpoint='IC50', position=position,
            partner_position=position, token=seq[position - 1], delta=delta,
            parent_activity=7.0, variant_hash=partner.residues[position - 1].variant_hash,
            smiles=partner.canonical_smiles, pair_key=seq))
    result = predict(parent, 'AVGAA', candidates, {})
    assert result['delta_activity'] == pytest.approx(0.3)
    assert result['predicted_value'] == pytest.approx(7.3)
    assert len(result['evidence']) == 2
    from rdkit.Chem import Descriptors
    assert result['molecular_weight'] == pytest.approx(Descriptors.MolWt(Chem.MolFromSequence('AVGAA')))
    assert result['hbd'] > 0 and result['tpsa'] > 0
    unobserved = predict(parent, 'AWGAA', candidates, {})
    assert unobserved['predicted_value'] is None and unobserved['delta_activity'] is None
    assert unobserved['smiles'] and '<svg' in unobserved['scaffold_svg']
    assert 'No compatible' in unobserved['prediction_reason']
    assert '#FFE033' in unobserved['scaffold_svg']
    with pytest.raises(ValueError, match=r'Unknown residue \[NOPE\] at position 2'):
        predict(parent, 'A[NOPE]GAA', candidates, {})
    candidates[1]['assay_id'] = 'different'
    assert predict(parent, 'AVGAA', candidates, {})['predicted_value'] is None


@pytest.mark.parametrize('letter', list('ACDEFGHIKLMNPQRSTVWYacdefhiklmnpqrstvwy'))
def test_unobserved_natural_residue_structure(letter):
    parent = Chem.MolToSmiles(Chem.MolFromSequence('AAAAA'))
    result = predict(parent, f'AA{letter}AA', [], {})
    assert result['sequence'] == f'AA{letter}AA'
    assert result['molecular_weight'] > 0
    assert result['viewer']['after']['status'] == 'accepted'
