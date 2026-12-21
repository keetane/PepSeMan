import { useEffect, useMemo, useState } from "react";
import { api, display, Row } from "./api";

type Peptide = Row & { sequence: string; source_molecule_id: string; fields?: Row; structure_hash: string };
const core = [
  ["source_molecule_id", "ID"], ["sequence", "Sequence"], ["n_pairs", "nPairs"],
  ["pchembl", "pChEMBL Value"], ["endpoint", "Type"], ["relation", "Relation"],
  ["standard_value", "Standard Value"], ["unit", "Units"], ["molecular_weight", "MW"],
  ["length", "Length"], ["cyclization_types", "Topology"],
];
function cellValue(row: Peptide, key: string) {
  return key.startsWith("file:") ? row.fields?.[key.slice(5)] : row[key];
}

const properties = ["Molecular Weight", "AlogP", "LogP", "TPSA", "HBD", "HBA", "#RO5 Violations"];
const residues = (text: string) => text.match(/\[[^\]]+\]|[A-Za-z]\([A-Za-z0-9_,\-]+\)|./gu) ?? [];

// Match ordered literal runs without compiling user input as a regular expression.
function findParts(tokens: string[], parts: string[][]) {
  const hits = new Set<number>();
  let start = 0;
  for (const part of parts) {
    let found = false;
    for (; start + part.length <= tokens.length; start++) {
      if (!part.every((t, i) => tokens[start + i] === t)) continue;
      for (let i = 0; i < part.length; i++) hits.add(start + i);
      start += part.length;
      found = true;
      break;
    }
    if (!found) return null;
  }
  // Include repeated occurrences of a single motif.
  if (parts.length === 1) {
    const part = parts[0];
    for (let i = start - part.length + 1; i <= tokens.length - part.length; i++) {
      if (part.every((t, j) => tokens[i + j] === t)) part.forEach((_, j) => hits.add(i + j));
    }
  }
  return hits;
}

export function Peptides({projectId, jump}: {projectId: number; jump: (hash: string) => void}) {
  const [rows, setRows] = useState<Peptide[]>();
  const [error, setError] = useState("");
  const [id, setId] = useState("");
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState({key: "", desc: false});
  const [notice, setNotice] = useState("");
  async function copy(row: Peptide) {
    try {
      await navigator.clipboard.writeText(row.sequence);
      setNotice(`Copied ${row.source_molecule_id}`);
    } catch {
      setNotice("Clipboard access denied. Select the sequence and copy manually.");
    }
  }
  const [choices, setChoices] = useState<Record<string, boolean>>({});
  useEffect(() => {
    const controller = new AbortController();
    api<{rows: Peptide[]}>(`/api/projects/${projectId}/decompositions?all_rows=true&include_measurements=true&sort=source_molecule_id:asc`, {signal: controller.signal})
      .then(data => setRows(data.rows)).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [projectId]);
  const columns = useMemo(() => {
    const names = new Set<string>();
    rows?.forEach(row => Object.keys(row.fields ?? {}).forEach(name => names.add(name)));
    const extras = [...properties.filter(name => names.has(name)), ...[...names].filter(name => !properties.includes(name)).sort()];
    return [...core, ...extras.map(name => ["file:" + name, "File · " + name])];
  }, [rows]);
  const visible = columns.filter(([key]) => choices[key] ?? (!key.startsWith("file:") || properties.slice(1).includes(key.slice(5))));
  const matches = useMemo(() => {
    const ids = id.trim().toLowerCase().split("*").filter(Boolean).map(s => Array.from(s));
    const parts = query.trim().split("*").filter(Boolean).map(residues);
    const filtered = (rows ?? []).flatMap(row => {
      if (ids.length && !findParts(Array.from(row.source_molecule_id.toLowerCase()), ids)) return [];
      const tokens = residues(row.sequence);
      const hits = findParts(tokens, parts);
      if (!hits) return [];
      return [{row, sequence: parts.length ? tokens.map((t,i) => hits.has(i) ? t : <mark key={i}>{t}</mark>) : row.sequence}];
    });
    if (!order.key) return filtered;
    const collator = new Intl.Collator("en", { numeric: true });
    return filtered.sort((a,b) => {
      const x = cellValue(a.row, order.key), y = cellValue(b.row, order.key);
      const missingX = x == null || x === "", missingY = y == null || y === "";
      if (missingX || missingY) return Number(missingX) - Number(missingY);
      const diff = Number.isFinite(Number(x)) && Number.isFinite(Number(y))
        ? Number(x) - Number(y) : collator.compare(String(x), String(y));
      return order.desc ? -diff : diff;
    });
  }, [rows, id, query, order]);
  if (error) return <div role="alert">{error}</div>;
  if (!rows) return <div className="empty">Loading peptides…</div>;
  return <section className="panel peptides">
    <div className="peptide-tools">
      <input type="search" aria-label="Search ID" placeholder="ID" value={id} maxLength={200} onChange={e => setId(e.target.value)} />
      <input type="search" aria-label="Search sequence" placeholder="Sequence · A*[Nva]D" value={query} maxLength={500} onChange={e => setQuery(e.target.value)} />
      <span>* = any length · Sequence is case-sensitive · <mark>Outside query</mark></span>
      <span role="status">{notice}</span><strong>{matches.length} / {rows.length} rows</strong>
    </div>
    <details><summary>Columns ({visible.length})</summary>
      <div>{columns.map(([key, label]) => <label key={key}><input type="checkbox" checked={visible.some(c => c[0] === key)}
        onChange={e => setChoices({...choices, [key]: e.target.checked})} />{label}</label>)}</div>
    </details>
    <div className="peptide-scroll"><table aria-label="Peptides">
      <thead><tr>{visible.map(([key,label]) => <th key={key} aria-sort={order.key !== key ? "none" : order.desc ? "descending" : "ascending"}>
        <button className="sort-button" onClick={() => setOrder({key, desc: order.key === key && !order.desc})}>
          {label} <span aria-hidden="true">{order.key !== key ? "↕" : order.desc ? "↓" : "↑"}</span>
        </button></th>)}<th>Analysis</th></tr></thead>
      <tbody>{matches.map(({row, sequence}, index) => {
        const enabled = row.status === "accepted";
        return <tr key={index} onClick={() => enabled && jump(row.structure_hash)} className={enabled ? "clickable" : ""}>
          {visible.map(([key]) => {
            const value = display(cellValue(row,key), key.startsWith("file:") && !/(id|key|name|sequence|smiles)$/i.test(key));
            return <td key={key} title={value} className={key === "sequence" ? "peptide-seq" : ""}>{key === "sequence" && row.sequence ? <>
              <button className="copy-sequence" title="Copy sequence" aria-label={`Copy sequence for ${row.source_molecule_id}`}
                onClick={event => { event.stopPropagation(); void copy(row); }}>
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="5" y="5" width="9" height="9" rx="1.5"/><path d="M10 3V2H2v8h1"/></svg>
              </button>{sequence}</> : value}</td>;
          })}
          <td>{enabled ? <button type="button" aria-label={`MMP Table for ${row.source_molecule_id}`}>MMP →</button> : display(row.status)}</td>
        </tr>;
      })}</tbody>
    </table>{!matches.length && <div className="empty">No matching peptides</div>}</div>
  </section>;
}
