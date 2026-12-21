"use strict";
const el = id => document.getElementById(id);
function node(tag, text, cls) {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
const fmt = n => n == null ? "—" : n.toFixed(1);
function table(host, columns, data, choose, selected) {
  const t = node("table"), head = t.createTHead().insertRow(), body = t.createTBody();
  const entries = Object.entries(columns);
  let key, direction;
  function render() {
    body.replaceChildren();
    for (const row of data) {
      const tr = body.insertRow();
      if (choose) {
        tr.tabIndex = 0;
        tr.dataset.select = "true";
        tr.classList.toggle("active", row === selected);
        tr.onclick = () => {
          body.querySelector(".active")?.classList.remove("active");
          tr.classList.add("active");
          selected = row;
          choose(row);
        };
        tr.onkeydown = e => {
          if (e.key === "Enter") tr.click();
          const next = e.key === "ArrowDown" ? tr.nextElementSibling : e.key === "ArrowUp" ? tr.previousElementSibling : null;
          if (next) { e.preventDefault(); next.focus(); next.click(); }
        };
      }
      for (const [,get] of entries) {
        const v = get(row);
        tr.insertCell().append(v instanceof Node ? v : String(v));
      }
    }
  }
  for (const [name,get] of entries) {
    const th = node("th"), btn = node("button", name);
    btn.onclick = () => {
      direction = key === name ? -direction : 1;
      key = name;
      head.querySelectorAll("button").forEach(b => b.textContent = b.dataset.label);
      btn.textContent = name + (direction === 1 ? " ↑" : " ↓");
      const value = r => { const v = get(r); return v instanceof Node ? v.textContent : String(v); };
      const cache = new Map(data.map(r => [r, value(r)]));
      const collator = new Intl.Collator("en", {numeric:true});
      data.sort((a,b) => {
        const x = cache.get(a), y = cache.get(b);
        return direction * (Number.isFinite(+x) && Number.isFinite(+y) ? +x - +y : collator.compare(x,y));
      });
      render();
      host.scrollTop = 0;
    };
    btn.dataset.label = name;
    th.append(btn);
    head.append(th);
  }
  host.replaceChildren(t);
  if (!data.length) host.append(node("p", "No matches"));
  render();
}
function sequence(row, pos, mask = false) {
  const span = node("span");
  [row.cap, ...row.tokens].forEach((token,i) => {
    span.append(i === pos ? node("mark", mask ? "[X]" : token || "[H]") : token);
  });
  return span;
}
function start({rows, pairs}) {
  const query = el("query"), detail = el("detail"), groups = new Map();
  let ranking = false;
  rows.forEach((r,i) => Object.assign(r,{i,seq:r.cap+r.tokens.join(""),partners:[]}));
  for (const [i,j,pos] of pairs) {
    const a = rows[i], b = rows[j];
    const delta = a.assay === b.assay ? b.activity - a.activity : null;
    a.partners.push({other:b,pos,delta});
    b.partners.push({other:a,pos,delta:delta == null ? null : -delta});
    if (!pos) continue;
    const flip = a.tokens[pos-1] > b.tokens[pos-1];
    const [from,to] = flip ? [b,a] : [a,b];
    const pair = from.tokens[pos-1]+" : "+to.tokens[pos-1];
    if (!groups.has(pair)) groups.set(pair,{pair,items:[]});
    groups.get(pair).items.push({from,to,pos,delta:flip && delta != null ? -delta : delta});
  }
  const ranks = [...groups.values()];
  for (const g of ranks) {
    const ds = g.items.map(x=>x.delta).filter(x=>x!=null);
    if (ds.length) Object.assign(g,{max:Math.max(...ds),min:Math.min(...ds),avg:ds.reduce((a,b)=>a+b,0)/ds.length});
  }
  ranks.sort((a,b)=>b.items.length-a.items.length);
  rows.sort((a,b)=>b.partners.length-a.partners.length || a.id.localeCompare(b.id));
  el("count").textContent = rows.length+" peptides · "+pairs.length.toLocaleString("en-US")+" matched pairs";
  function show(row) {
    const box = node("div",undefined,"scroll");
    const title = node("h2",row.id+" · Parent scaffold");
    const image = node("img"), parent = node("p",undefined,"sequence"), change = node("p");
    image.id = "scaffold";
    image.alt = row.id+" structure";
    image.src = "structures/"+row.i+".svg";
    change.id = "change";
    function select({other,pos,delta}) {
      parent.replaceChildren(sequence(row,pos));
      const token = r => pos ? r.tokens[pos-1] : r.cap || "[H]";
      change.textContent = (pos ? "Position "+pos : "N-terminus")+" · "+token(row)+" → "+token(other)+" · ΔpChEMBL "+fmt(delta);
    }
    detail.replaceChildren(title,parent,image,change,box);
    parent.textContent = row.seq;
    const data = row.partners.slice();
    if (data.length) select(data[0]);
    table(box,{"Partner":r=>r.other.id,"Sequence":r=>sequence(r.other,r.pos),"Site":r=>r.pos||"N-cap",
      "pChEMBL":r=>fmt(r.other.activity),"ΔpChEMBL":r=>fmt(r.delta),"MW":r=>fmt(r.other.mw),"ΔMW":r=>fmt(r.other.mw-row.mw)},data,select,data[0]);
  }
  function showRank(group) {
    const box = node("div",undefined,"scroll");
    detail.replaceChildren(node("h2",group.pair+" · "+group.items.length+" transformations"),node("p","Select a row to open the parent and its partners."),box);
    table(box,{"Parent sequence":r=>sequence(r.from,r.pos,true),"Position":r=>r.pos,"Origin":r=>r.from.tokens[r.pos-1],
      "Convert":r=>r.to.tokens[r.pos-1],"ΔpChEMBL":r=>fmt(r.delta),"ID":r=>r.from.id},group.items.slice(),r=>switchView(false,r.from.id));
  }
  function filter() {
    const runs = query.value.trim().split("*").filter(Boolean);
    function match(text) {
      let start = 0;
      return runs.every(run => {const i=text.indexOf(run,start);start=i+run.length;return i>=0;});
    }
    const data = ranking ? ranks.filter(r=>match(r.pair)) : rows.filter(r=>match(r.id)||match(r.seq));
    const choose = ranking ? showRank : show;
    const cols = ranking ? {"Pair":r=>r.pair,"Frequency":r=>r.items.length,"Δmax":r=>fmt(r.max),"Δmin":r=>fmt(r.min),"Avg":r=>fmt(r.avg)}
      : {"ID":r=>r.id,"nPairs":r=>r.partners.length,"Sequence":r=>r.seq,"pChEMBL":r=>fmt(r.activity),"MW":r=>fmt(r.mw)};
    table(el("list"),cols,data,choose,data[0]);
    el("list").scrollTop=0;
    if (data.length) choose(data[0]); else detail.replaceChildren();
  }
  function switchView(rank, value="") {
    ranking=rank;
    query.value=value;
    query.placeholder=rank ? "Search transformation" : "Search ID or sequence · * wildcard";
    el("heading").textContent=rank ? "Residue transformations" : "Peptides";
    el("rank").setAttribute("aria-pressed",String(rank));
    el("peptides").setAttribute("aria-pressed",String(!rank));
    filter();
  }
  el("rank").onclick=()=>switchView(true);
  el("peptides").onclick=()=>switchView(false);
  query.oninput=filter;
  filter();
}
fetch("demo.json").then(r=>r.json()).then(start).catch(()=>{el("count").textContent="Demo unavailable. Reload the page to retry.";});
