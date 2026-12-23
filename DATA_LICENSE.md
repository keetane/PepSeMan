# Data provenance and publication status

## Bundled synthetic demo

[PepSeMan.sdf](PepSeMan.sdf) is a generated software test fixture. All 1,152 records carry `Synthetic Data = true`. The original 800 records (seed 20261124) use an artificial additive model with noise. The 102 additional records (seed 20261125) are two parents and their single-residue substitutions. Their simulated pChEMBL values use a series baseline with Gaussian noise and have no measured basis. The final 250 cyclic fixtures use five artificial 10-residue series with independently simulated pChEMBL values (seed 25122026). The ring labels describe structures only. The ChEMBL-style headings are for import compatibility. The IDs, targets and measurements are fictitious. Do not cite these measurements as experimental results or use them to validate biological predictions.

The `Nonstandard Sources` field links to PubChem compound records for reference. Linked resources retain their own terms. See [NCBI policies](https://www.ncbi.nlm.nih.gov/home/about/policies/). The original generator is not included. No separate open-data license is granted here for third-party materials.

SHA-256 of the distributed SDF (LF line endings): `ea8ec8bfa18f9b058f4939384c6008260ef19d68df35bc966353377112e213ab`.
