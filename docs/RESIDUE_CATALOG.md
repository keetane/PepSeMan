# Local literature residue catalogs

The global `residue_catalog` SQLite table stores reviewed building blocks independently of project molecules. The Dictionary tab merges catalog entries with residues from imported molecules, shows structures and primary-literature links, and permits the same shared alias edits. Catalog defaults never overwrite `sequence_aliases`; Reset returns to the catalog default. Importing a catalog does not create measured molecules, activities or MMPs.

Store a reviewed JSON list under `data/`, which is Git-ignored, and register it locally:

```bash
python -m scripts.register_residue_catalog data/generated/literature-amino-acids.json --check
python -m scripts.register_residue_catalog data/generated/literature-amino-acids.json
```

The first command changes nothing. The second backs up an existing database under `data/backups/`, initializes the additive table, then validates and registers the list in one transaction. An abbreviation conflict aborts the registration. Running it again updates catalog metadata for the same structural variants and retains custom aliases. No definitions are downloaded or installed automatically.

Each object has `abbreviation`, `name`, `smiles` (the free amino acid), `alpha_cip` (`R`, `S` or `achiral`), `stereo_label`, `reported_abbreviation`, and a nonempty `references` list. Each reference requires `title`, an HTTPS DOI/PubMed/PMC `url`, and `locator` identifying the relevant figure, table or section. App aliases may differ from a paper's abbreviation to avoid ambiguity; the reported abbreviation remains visible.

Only structurally unambiguous alpha-amino acids with fully specified stereocenters are supported by this registration path. Natural L/D one-letter residues and cap codes remain fixed and excluded. RDKit validates each structure, incorporates it into an Ala–Ala–X–Ala–Ala donor, runs the existing peptide parser, and checks the resulting alpha-center assignment. This verifies software compatibility; it does not independently establish literature identity. Review connectivity, substituent positions and every stereocenter against the primary source before registration. Do not infer an unspecified enantiomer or sulfoxide stereoisomer.

Catalog entries remain searchable across projects independently of imported structures.

Literature definitions are local data, separate from the source-code release and its MIT license. The app links to papers and regenerates chemical drawings; it does not redistribute article images or full text. Review provenance and redistribution terms separately before publishing a catalog.
