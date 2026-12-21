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
          if (e.target !== tr) return;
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
      const value = r => { const v = get(r); return v instanceof Node ? v.dataset.sort ?? v.textContent : String(v); };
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
function start({rows, pairs}, dictionary) {
  const query = el("query"), detail = el("detail"), groups = new Map();
  let view = "analysis", residue = "";
  const hidden = new Set();
  const hasCode = (row, code) => row.cap === code || row.tokens.includes(code);
  for (const item of dictionary) item.count = rows.filter(row => hasCode(row,item.code)).length;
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
      "Convert":r=>r.to.tokens[r.pos-1],"ΔpChEMBL":r=>fmt(r.delta),"ID":r=>r.from.id},group.items.slice(),r=>switchView("analysis",r.from.id));
  }
  function blockImage(item) {
    const img = node("img",undefined,"block");
    img.src = item.image;
    img.alt = item.name;
    img.dataset.sort = item.code;
    img.loading = "lazy";
    return img;
  }
  function peptideSequence(row, runs) {
    const cell = node("span"), copy = node("button","Copy","copy");
    cell.dataset.sort = row.seq;
    copy.setAttribute("aria-label","Copy sequence of "+row.id);
    copy.onclick = async e => {
      e.stopPropagation();
      try {
        await navigator.clipboard.writeText(row.seq);
        copy.textContent = "Copied";
      } catch { copy.textContent = "Select text"; }
    };
    cell.append(copy);
    const spans = [];
    let from = 0;
    for (const run of runs) {
      const index = row.seq.indexOf(run,from);
      if (index < 0) { cell.append(row.seq); return cell; }
      from = index + run.length;
      spans.push([index,from]);
    }
    let offset = 0;
    for (const token of [row.cap,...row.tokens]) {
      const hit = spans.some(([a,b]) => offset < b && offset+token.length > a);
      cell.append(token && runs.length && !hit ? node("mark",token) : token);
      offset += token.length;
    }
    return cell;
  }
  function filter() {
    const ranking = view === "rank";
    const host = el("list");
    host.scrollTop = 0;
    el("options").replaceChildren();
    if (view === "dictionary") {
      const term = query.value.trim().toLowerCase();
      const items = dictionary.filter(r=>[r.name,r.kind,r.code,r.stereo].some(v=>v.toLowerCase().includes(term)));
      el("heading").textContent = "Sequence dictionary · "+items.length+" / "+dictionary.length;
      el("options").textContent = "Free amino acids and cap precursor · Select a row to see peptides containing the exact code.";
      table(host,{"Structure":blockImage,"Abbreviation":r=>r.code,"Name":r=>r.name,"Type":r=>r.kind,
        "Stereochemistry":r=>r.stereo,"Peptides":r=>r.count},items,r=>switchView("peptides","",r.code));
      return;
    }
    const runs = query.value.trim().split("*").filter(Boolean);
    function match(text) {
      let start = 0;
      return runs.every(run => {const i=text.indexOf(run,start);start=i+run.length;return i>=0;});
    }
    if (view === "peptides") {
      const items = rows.filter(r=>(!residue || hasCode(r,residue)) && (match(r.id)||match(r.seq)));
      el("heading").textContent = "Peptides · "+items.length+" / "+rows.length;
      const columns = {"ID":r=>r.id,"Sequence":r=>peptideSequence(r,runs),"nPairs":r=>r.partners.length,
        "IC50 (nM)":r=>fmt(10**(9-r.activity)),"pChEMBL":r=>fmt(r.activity),"MW":r=>fmt(r.mw),"Length":r=>r.tokens.length};
      if (residue) {
        const clear = node("button",residue+" ×","copy");
        clear.onclick = () => { residue=""; filter(); };
        el("options").append(clear);
      }
      for (const name of Object.keys(columns).slice(2)) {
        const label = node("label"), check = node("input");
        check.type = "checkbox";
        check.checked = !hidden.has(name);
        check.onchange = () => {
          if (check.checked) hidden.delete(name); else hidden.add(name);
          filter();
        };
        label.append(check,name);
        el("options").append(label);
        if (hidden.has(name)) delete columns[name];
      }
      table(host,columns,items,r=>switchView("analysis",r.id));
      return;
    }
    const data = ranking ? ranks.filter(r=>match(r.pair)) : rows.filter(r=>match(r.id)||match(r.seq));
    const choose = ranking ? showRank : show;
    const cols = ranking ? {"Pair":r=>r.pair,"Frequency":r=>r.items.length,"Δmax":r=>fmt(r.max),"Δmin":r=>fmt(r.min),"Avg":r=>fmt(r.avg)}
      : {"ID":r=>r.id,"nPairs":r=>r.partners.length,"Sequence":r=>r.seq,"pChEMBL":r=>fmt(r.activity),"MW":r=>fmt(r.mw)};
    table(el("list"),cols,data,choose,data[0]);
    el("list").scrollTop=0;
    if (data.length) choose(data[0]); else detail.replaceChildren();
  }
  const tabs = ["peptides","analysis","rank","dictionary"];
  function switchView(next, value="", code="") {
    view=next;
    residue=code;
    query.value=value;
    query.placeholder=next === "rank" ? "Search transformation" : next === "dictionary" ?
      "Search abbreviation, name or type" : "Search ID or sequence · * wildcard";
    el("heading").textContent=next === "rank" ? "Residue transformations" : "Peptides";
    document.querySelector(".layout").classList.toggle("single",next==="dictionary" || next==="peptides");
    for (const tab of tabs) el(tab).setAttribute("aria-pressed",String(tab===next));
    history.replaceState(null,"","#"+next);
    filter();
  }
  for (const tab of tabs) el(tab).onclick=()=>switchView(tab);
  query.oninput=filter;
  const openTab = () => switchView(tabs.includes(location.hash.slice(1)) ? location.hash.slice(1) : "analysis");
  window.addEventListener("hashchange",openTab);
  openTab();
}
Promise.all(["demo.json","dictionary.json"].map(path=>fetch(path).then(r=>r.json())))
  .then(([demo,dictionary])=>start(demo,dictionary))
  .catch(()=>{el("count").textContent="Demo unavailable. Reload the page to retry.";});
