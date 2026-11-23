import { useState } from "react";
import { Row } from "./api";

export function PredictionSequenceCell({ row, commit, remove }: {
  row: Row; commit?: (row: Row, sequence: string) => Promise<void>; remove?: (row: Row) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const begin = () => { setText(String(row.sequence)); setEditing(true); };
  const tokens = String(row.sequence).match(/\[[^\]]+\]|./g) ?? [];
  const parent = String(row.parent_sequence ?? "").match(/\[[^\]]+\]|./g) ?? [];
  return <div className="prediction-sequence-cell">
    {editing ? <input aria-label="Edit predicted sequence" autoFocus value={text} onChange={(event) => setText(event.target.value)}
      onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") { event.preventDefault(); setEditing(false); }
        if (event.key === "Enter") { event.preventDefault(); setEditing(false); void commit?.(row, text); }
      }} /> : <button type="button" className="sequence-inline" disabled={row.prediction_status === "pending"}
        title="Double-click to edit; Enter to save, Esc to cancel" onDoubleClick={(event) => { event.stopPropagation(); begin(); }}
        onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.stopPropagation(); begin(); } }}>
        {tokens.map((token, index) => token !== parent[index] ? <mark key={index}>{token}</mark> : <span key={index}>{token}</span>)}
      </button>}
    <button type="button" className="delete-prediction" title="Delete predicted sequence" aria-label="Delete predicted sequence"
      onClick={(event) => { event.stopPropagation(); remove?.(row); }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" /></svg>
    </button>
  </div>;
}
