# PepSeMan

PepSeMan is a local-first prototype for exploring residue-level matched molecular pairs (MMPs) in linear and selected **cyclic peptides**. It imports molecular structures and assay rows, identifies unambiguous peptide backbones and bridges, and compares molecules that differ at exactly one residue or terminal cap within the same topology.

This is research software, not a validated prediction or clinical decision tool. It runs on your computer; no ChEMBL API or other network service is required at runtime.

## What it does

- Imports CSV, SMI, and SDF while retaining original rows, SMILES, measurement provenance, and QC exclusion reasons.
- Uses conservative RDKit backbone and bridge parsing for peptides of at least five residues. It supports head-to-tail closure, disulfides, thioethers (including cap–side-chain bridges), ring C=C bridges, 1,2,3-triazole bridges, and multiple mixed bridges. Ambiguous structures are marked unsupported rather than assigned a guessed sequence.
- Finds strict one-position residue/cap MMPs using indexed sequence contexts and a topology signature. Ring opening/closing, bridge relocation, and changes to bridge chemistry are not MMPs. Project data is isolated; residue decompositions and sequence abbreviations can be reused across projects.
- Displays natural L residues as uppercase letters, natural D residues as lowercase letters, acetyl caps as `[Ac]`, and other building blocks as editable bracketed abbreviations. The shared dictionary includes representative residue structure drawings.
- Lets you search QC records by ID, filter R decomposition by sequence and cyclization type, inspect matched pairs and activity/weight differences, and export the parent plus selected molecules as CSV with normalized sequence and bridge information.

## Install and try the demo

[Install from a clean Mac](install.md) · [Download the demo SDF](https://raw.githubusercontent.com/keetane/PepSeMan/main/examples/PepSeMan.sdf) · [Data notice](DATA_LICENSE.md)

The repository includes [PepSeMan.sdf](examples/PepSeMan.sdf), an **artificial demo dataset** of 902 unique peptides. The two series start from `HAPPYMERRYCHRISTMAS` and `PEPTIDESEQUENCEMAN` (451 compounds each). They include D residues, nonstandard building blocks and 80 N-terminal stearoyl modifications in total.

Each series includes the exact parent and 50 distinct single-residue substitutions spanning every position. Search **R Decomposition** for either parent sequence. Both have **nPairs = 50**. Selenocysteine uses the fixed one-letter codes `U` (L) and `u` (D), without brackets. The original SDF metadata preserves earlier abbreviations such as `[Sec]` and `[dSec]`.

| Parent | Parent ID | Single-substitution IDs |
| --- | --- | --- |
| `HAPPYMERRYCHRISTMAS` | `PepSeMan-1-0401` | `PepSeMan-1-0402` through `PepSeMan-1-0451` |
| `PEPTIDESEQUENCEMAN` | `PepSeMan-2-0401` | `PepSeMan-2-0402` through `PepSeMan-2-0451` |

If you previously imported the 800-record demo, restart the updated server and worker and import the full replacement SDF into a new project. Existing projects keep their original snapshots.

**The targets and assays are fictional. IC50 and pChEMBL values are simulated.** Use them to explore the interface and test the pipeline. They provide no experimental evidence of biological activity. The SDF follows ChEMBL-style field names and contains no ChEMBL assay export.

1. Follow [install.md](install.md) to install Python 3.12, Node.js 22 and dependencies, build the UI and start both the server and worker.
2. In **Project**, enter `PepSeMan.sdf` and click **Create project**. Under **Source file**, choose `examples/PepSeMan.sdf` from your checkout and click **Queue import** once.
3. Wait for **Job History** to show `complete`. Refresh if necessary. The reference import produced 902 molecules and 2,917 matched pairs.
4. Open **Analysis** and choose a row in **R Decomposition**. Select a partner in the MMP table to inspect the highlighted substitution and simulated activity difference.

The app starts with an empty database. The demo is optional and requires no ChEMBL download, private dictionary or API key.

For frontend development, run `cd frontend && npm run dev` separately. Vite serves <http://127.0.0.1:5173> and proxies `/api` to the API on port 8000.

## Interface

| Section | Purpose |
| --- | --- |
| **Project** | Create/select projects, import data, inspect QC records and job history, and edit the cross-project sequence dictionary. QC shows five rows per page with ID search and page jump. |
| **Analysis** | Choose a reference in R Decomposition; inspect its MMP table or scatter plot; select a pair to see the parent scaffold, changed building blocks, and property differences. Cyclic sequences show numbered bridge endpoints and head-to-tail display-origin controls. |
| **Licenses** | View separate code/data terms and credits for direct third-party dependencies. |

Project names normally follow `yyyymmdd_filename`; the combined cyclic test project is named `ring-Peptide`. In the MMP table, the changed building block is highlighted in yellow within the original parent sequence; the Original and Convert columns show the corresponding abbreviations. Linear scaffolds run N→C; head-to-tail structures are drawn as rings. Bridge bonds are color-coded and the changed residue remains yellow. Changing the head-to-tail display origin only rotates the visible sequence; it does not change stored identity or MMP results. The checkbox in the table header selects all pairs for the current parent, including pairs on other pages. CSV export includes the sequences, cyclization links, and active measurement data for the parent and checked partners. The adjacent SMILES and SDF buttons export only the checked partner structures, once per unique structure.

## Local storage and optional private projects

The only bundled demo file is `examples/PepSeMan.sdf`. Source CSVs and the derived sequence-dictionary snapshot are local-only and Git-ignored. They are ChEMBL-derived data under separate [data terms](DATA_LICENSE.md), not the software's MIT license. `data/source/RAP1.csv` is an optional 25-row local triazole test file. Structure drawings are regenerated from the source molecules. GLP-1 has structures but no assay/pChEMBL columns, so activity values and activity deltas are unavailable for that project.

Runtime SQLite data, all source CSVs, uploads, generated assets, logs, and build/test artifacts are excluded by [`.gitignore`](.gitignore). The `ring-Peptide` project combines the local cyclic source files in one import snapshot; `oxitosin_SS` is byte-identical to `Oxytocin_S` and is not double-counted. Each combined row retains its original filename in `Source File`. Set `PMMP_DATA_DIR` or `PMMP_DB` to relocate runtime storage. After intentionally editing dictionary aliases, run `python -m scripts.dictionary_template` to refresh the local snapshot; use `python -m scripts.dictionary_template --check` to compare it with the current local database.

## Validation and limitations

The MMP table's **New sequence** button, left of the export buttons, adds a temporary parent-derived row. Double-click the sequence to edit in its cell; Enter saves and calculates structure, properties and activity together, while Esc cancels. Clicking elsewhere keeps the input without submitting it. The trash icon beside the sequence deletes that row. Select any added row to use the same Scaffold/BB/Properties viewer as measured pairs, with changed residues highlighted yellow. Exact pChEMBL differences in direct MMPs of the parent are summed within one assay and endpoint, using the compatible group with the most evidence. Without compatible activity evidence, the activity is unavailable but structure, properties and exports remain usable. Structure generation uses known natural L/D residues and shared dictionary abbreviations; unknown or ambiguous abbreviations report their position and prevent structure export. Only same-length residue substitutions with unchanged caps and bridge endpoints are supported. Combination effects are assumed additive and are not experimentally validated. Rows are temporary and are cleared when switching parent/project or reloading. Check rows to include them in CSV, SMILES or SDF exports; select-all includes rows with valid structures. CSV includes the parent, and CSV/SDF distinguish predicted rows and retain activity availability and evidence. SMILES uses a `predicted-` identifier. Structures and predictions are recalculated on export.

```bash
python -m pytest
cd frontend
npm run build
npm run test:e2e
```

Browser tests require a Playwright browser installation. `npm audit --audit-level=high` can be run to check current JavaScript dependency advisories. See the [validation report](docs/VALIDATION_REPORT.md) for measured MDM2 prototype results and [architecture](docs/ARCHITECTURE.md) for the data flow.

Only exact `=` measurements with the same endpoint and assay produce a numeric activity delta. Inequality measurements remain visible but are not converted into exact values. Ambiguous/branched backbones, multiple fragments, residue insertions/deletions, and multi-site transformations remain outside the supported analysis scope. Cyclic assignment is conservative: unusual bridges and non-unique residue or bridge interpretations go to QC. The “olefin metathesis” category means a **ring C=C bridge inferred from structure**, not proof of the synthetic route; hydrogenated bridges are not automatically assigned this category. The synthetic cyclic fixtures are automated regression tests, not a measured classification-accuracy claim. Real cyclic data still require human-reviewed labels before accuracy can be reported. The parser may reject a structure that a human can interpret; a rejected or missing result must not be treated as evidence of absence.

Parser, MMP, and renderer versions are tracked separately. Existing linear revisions remain available; on database upgrade, projects with an accessible completed import are queued for reanalysis and the new result is activated in one database transaction after processing succeeds. Keep the worker running until these jobs complete. The shared dictionary still contains only editable bracketed non-natural residue aliases; it does not treat a disulfide-bound cysteine as a new unknown residue.

The API is intended for **loopback-only** use and does not implement authentication. Do not bind it to a public interface or place it behind an internet-facing proxy without adding appropriate access controls.

## License and data attribution

PepSeMan source code, accompanying documentation, and project-created icons and favicon are licensed under the [MIT License](LICENSE), with copyright attributed to keetane. This includes the visual assets in `assets/`, `frontend/public/`, and `PepSeMan.icns`. Local ChEMBL-derived CSVs and the derived sequence-dictionary snapshot are **not MIT-licensed** and are excluded from this repository; their provenance and attribution limitations are documented in [DATA_LICENSE.md](DATA_LICENSE.md). Third-party software remains under its respective licenses; see the [publication license review](docs/PUBLICATION_LICENSE_REVIEW.md), [dependency credits](docs/DEPENDENCIES.md), and the in-app **Licenses** tab. The Licenses tab links to the ChEMBL records behind the local test datasets without bundling their CSV rows.

The original ChEMBL release and download details for the local CSVs were not recorded. ChEMBL also cautions that some calculated-property columns derive from commercial software. Review [the data notice](DATA_LICENSE.md) before republishing or reusing those fields. The public history began with a source-only snapshot; the prior repository was moved to a private archive. Copies held in forks, clones, or caches outside this repository may still remain. These setup instructions do not perform a GitHub push or release.

