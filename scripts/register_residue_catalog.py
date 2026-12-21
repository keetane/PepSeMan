"""Register a reviewed local JSON catalog; never download definitions automatically."""
import argparse
from datetime import UTC, datetime
import json
from pathlib import Path
import sqlite3

from app.config import settings
from app.db import connect, initialize, transaction
from app.residue_catalog import prepare_entry, register_entries


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('catalog', type=Path)
    parser.add_argument('--check', action='store_true', help='Validate without changing the database')
    args = parser.parse_args()
    entries = json.loads(args.catalog.read_text(encoding='utf-8'))
    if not isinstance(entries, list) or not entries:
        raise ValueError('Expected a nonempty list of reviewed building blocks')
    prepared = [prepare_entry(entry) for entry in entries]
    if args.check:
        print(f'Validated {len(prepared)} building blocks; database unchanged')
        return
    backup = None
    if settings.database_path.exists():
        backup = settings.data_dir / 'backups' / f"before-catalog-{datetime.now(UTC).strftime('%Y%m%dT%H%M%S%fZ')}.sqlite3"
        backup.parent.mkdir(parents=True, exist_ok=True)
        with sqlite3.connect(settings.database_path) as source, sqlite3.connect(backup) as destination:
            source.backup(destination)
    initialize()
    with connect() as db, transaction(db):
        register_entries(db, entries)
    print(json.dumps({'registered': len(entries), 'backup': str(backup) if backup else None}))


if __name__ == '__main__':
    main()
