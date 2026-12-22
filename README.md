# PepSeMan

PepSeMan is a local-first prototype for exploring residue-level matched molecular pairs (MMPs) in linear and selected **cyclic peptides**. It imports molecular structures and assay rows, identifies unambiguous peptide backbones and bridges, and compares molecules that differ at exactly one residue or terminal cap within the same topology.

This is research software, not a validated prediction or clinical decision tool. It runs on your computer; no ChEMBL API or other network service is required at runtime.

## [Open the browser demo](https://keetane.github.io/PepSeMan/)

Explore 902 synthetic peptides and 2,917 matched pairs without installing anything. Try searching for `PSM-1-0401`, selecting a partner, then switching to **MMP rank**. Yellow marks show the changed residue in the sequences. All activity values are simulated.

[Peptides](https://keetane.github.io/PepSeMan/#peptides) supports wildcard search, copying and adjustable columns. [Dictionary](https://keetane.github.io/PepSeMan/#dictionary) lists the 48 distinct residue and cap codes in the demo. Select a code to filter peptides by exact residue.

The GitHub Pages demo is read-only. It uses precomputed structures, has no upload form and does not connect to a PepSeMan API. For importing your own files, scatter plots, editing the dictionary, exports and the full analysis interface, [install locally](install.md). Private project databases and custom dictionary entries are excluded.

To rebuild the demo with the local Python environment, run `python -m scripts.build_pages` from the repository root. Serve only the generated folder with `python -m http.server 8100 --bind 127.0.0.1 --directory data/pages-site`. The builder checks the SHA-256 of the bundled SDF and uses no project database. The published site uses the root of the separate `gh-pages` branch.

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
| `HAPPYMERRYCHRISTMAS` | `PSM-1-0401` | `PSM-1-0402` through `PSM-1-0451` |
| `PEPTIDESEQUENCEMAN` | `PSM-2-0401` | `PSM-2-0402` through `PSM-2-0451` |

If you previously imported the 800-record demo, restart the updated server and worker and import the full replacement SDF into a new project. Existing projects keep their original snapshots.

**The targets and assays are fictional. IC50 and pChEMBL values are simulated.** Use them to explore the interface and test the pipeline. They provide no experimental evidence of biological activity. The SDF follows ChEMBL-style field names and contains no ChEMBL assay export.

1. Follow [install.md](install.md) to install Python 3.12, Node.js 22 and dependencies, build the UI and start both the server and worker.
2. In **Project**, enter `PepSeMan.sdf` and click **Create project**. Under **Source file**, choose `examples/PepSeMan.sdf` from your checkout and click **Queue import** once.
3. Wait for **Job History** to show `complete`. Refresh if necessary. The reference import produced 902 molecules and 2,917 matched pairs.
4. Open **Pair analysis** and choose a row in **R Decomposition**. Select a partner in the MMP table to inspect the highlighted substitution and simulated activity difference.

The app starts with an empty database. The demo is optional and requires no ChEMBL download, private dictionary or API key.

For frontend development, run `cd frontend && npm run dev` separately. Vite serves <http://127.0.0.1:5173> and proxies `/api` to the API on port 8000.

## Interface

| Section | Purpose |
| --- | --- |
| **Project** | Create/select projects, import data, and inspect QC records and job history. QC shows five rows per page with ID search and page jump. |
| **Peptides** | Search by ID or case-sensitive sequence with `*` wildcards, sort measurements, copy sequences and open a selected compound in Pair analysis. |
| **Pair analysis** | Choose a reference in R Decomposition; inspect its MMP table or scatter plot; select a pair to see the parent scaffold, changed building blocks, and property differences. Cyclic sequences show numbered bridge endpoints and head-to-tail display-origin controls. |
| **MMP rank** | Select a residue pair on the left to see each matching parent on the right. The yellow `[X]` marks the substitution. Pairs are counted once in lexical order. Δ is convert minus origin in pChEMBL units. Missing or incomparable measurements count toward frequency only. |
| **Dictionary** | Search shared building blocks, view structures and references, and edit abbreviations across projects. |
| **Licenses** | View separate code/data terms and credits for direct third-party dependencies. |

Project names normally follow `yyyymmdd_filename`; the combined cyclic test project is named `ring-Peptide`. The parent sequence appears above the MMP table. Each row highlights the changed building block in the partner sequence. Linear scaffolds run N→C; head-to-tail structures are drawn as rings. Bridge bonds are color-coded and the changed residue remains yellow. Changing the head-to-tail display origin only rotates the visible sequence; it does not change stored identity or MMP results. The checkbox in the table header selects all pairs for the current parent, including pairs on other pages. CSV export includes the sequences, cyclization links, and active measurement data for the parent and checked partners. The adjacent SMILES and SDF buttons export only the checked partner structures, once per unique structure.

## Local storage and optional private projects

The only bundled demo file is `examples/PepSeMan.sdf`. Source CSVs and the derived sequence-dictionary snapshot are local-only and Git-ignored. They are ChEMBL-derived data under separate [data terms](DATA_LICENSE.md), not the software's MIT license. `data/source/RAP1.csv` is an optional 25-row local triazole test file. Structure drawings are regenerated from the source molecules. GLP-1 has structures but no assay/pChEMBL columns, so activity values and activity deltas are unavailable for that project.

Runtime SQLite data, all source CSVs, uploads, generated assets, logs, and build/test artifacts are excluded by [`.gitignore`](.gitignore). The `ring-Peptide` project combines the local cyclic source files in one import snapshot; `oxitosin_SS` is byte-identical to `Oxytocin_S` and is not double-counted. Each combined row retains its original filename in `Source File`. Set `PMMP_DATA_DIR` or `PMMP_DB` to relocate runtime storage. After intentionally editing dictionary aliases, run `python -m scripts.dictionary_template` to refresh the local snapshot; use `python -m scripts.dictionary_template --check` to compare it with the current local database.

## Validation and limitations

The shared dictionary can also hold reviewed literature building blocks that have never appeared in an imported molecule. These entries include a name, explicit stereochemistry, structure, reported abbreviation and primary-literature links. Custom aliases take precedence over catalog defaults. The optional [literature catalog](examples/literature-amino-acids.json) has 79 entries with specific reference notes. A separate [supplement](examples/related-variants.json) contains 62 locally generated variants with family-level references. See [registration instructions](docs/RESIDUE_CATALOG.md) and [data terms](DATA_LICENSE.md). Neither file contains project measurements or user overrides.

The Dictionary tab includes non-acetyl N-terminal caps with editable aliases. The original code remains searchable after renaming. For example, [N757690FC25] identifies the stearoyl group (C18:0).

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

