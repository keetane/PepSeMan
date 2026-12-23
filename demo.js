import { compileSequence, findParts } from "./peptideSearch.js";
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
function sequence(row, pos) {
  const span = node("span");
  [row.cap, ...row.tokens].forEach((token,i) => {
    span.append(i === pos ? node("mark", token || "[H]") : token);
  });
  return span;
}
function start({rows, pairs}, dictionary) {
  const query = el("query"), detail = el("detail"), groups = new Map();
  let view = "analysis", residue = "";
  const hidden = new Set();
  const topology = r => (r.topology || "linear").replaceAll("_","-");
  const hasCode = (row, code) => row.cap === code || row.tokens.includes(code);
  for (const item of dictionary) item.count = rows.filter(row => hasCode(row,item.code)).length;
  rows.forEach((r,i) => Object.assign(r,{i,seq:r.cap+r.tokens.join(""),partners:[]}));
  for (const [i,j,pos,partnerPos=pos] of pairs) {
    const a = rows[i], b = rows[j];
    const delta = a.assay === b.assay ? b.activity - a.activity : null;
    a.partners.push({other:b,pos,partnerPos,delta});
    b.partners.push({other:a,pos:partnerPos,partnerPos:pos,delta:delta == null ? null : -delta});
    if (!pos) continue;
    const flip = a.tokens[pos-1] > b.tokens[partnerPos-1];
    const [from,to] = flip ? [b,a] : [a,b];
    const [site, otherSite] = flip ? [partnerPos, pos] : [pos, partnerPos];
    const pair = from.tokens[site-1]+" : "+to.tokens[otherSite-1];
    if (!groups.has(pair)) groups.set(pair,{pair,items:[]});
    groups.get(pair).items.push({from,to,pos:site,partnerPos:otherSite,delta:flip && delta != null ? -delta : delta});
  }
  const ranks = [...groups.values()];
  const ic50 = r => 10 ** (9 - r.activity);
  const metrics = {
    "ΔpChEMBL": r => r.delta,
    "ΔIC50 (nM)": r => r.delta == null ? null : ic50(r.to) - ic50(r.from),
    "ΔMW": r => r.to.mw - r.from.mw
  };
  let metric = "ΔpChEMBL";
  function summarize() {
    for (const g of ranks) {
      const ds = g.items.map(metrics[metric]).filter(x=>x!=null);
      g.max = ds.length ? Math.max(...ds) : null;
      g.min = ds.length ? Math.min(...ds) : null;
      g.avg = ds.length ? ds.reduce((a,b)=>a+b,0)/ds.length : null;
    }
  }
  summarize();
  ranks.sort((a,b)=>b.items.length-a.items.length);
  rows.sort((a,b)=>b.partners.length-a.partners.length || a.id.localeCompare(b.id));
  el("count").textContent = rows.length+" peptides · "+pairs.length.toLocaleString("en-US")+" matched pairs";
  const codes = [...new Set(ranks.flatMap(g => g.pair.split(" : ")))].sort();
  const selectedColumns = new Set(["ΔpChEMBL"]);
  let origin = "", convert = "", target = null;
  function rankedPairs() {
    if (!origin && !convert) return ranks;
    const matches = (a,b) => (!origin || a === origin) && (!convert || b === convert);
    return ranks.flatMap(group => {
      const [a,b] = group.pair.split(" : ");
      if (matches(a,b)) return [group];
      if (!matches(b,a)) return [];
      const negate = v => v == null ? null : -v;
      return [{pair:b+" : "+a, max:negate(group.min), min:negate(group.max), avg:negate(group.avg),
        items:group.items.map(({from,to,pos,partnerPos,delta}) => ({from:to,to:from,pos:partnerPos,partnerPos:pos,delta:negate(delta)}))}];
    });
  }
  function rankFilters() {
    const codesList = node("datalist");
    codesList.id = "rank-codes";
    codesList.append(...codes.map(code => new Option(code,code)));
    el("options").append(codesList);
    function field(label, value, update) {
      const wrap = node("label", label+" "), input = node("input");
      input.type = "text";
      input.placeholder = "All";
      input.value = value;
      input.maxLength = 50;
      input.spellcheck = false;
      input.setAttribute("list",codesList.id);
      input.setAttribute("aria-label",label);
      input.oninput = () => { update(input.value.trim()); filter(true); };
      wrap.append(input);
      return wrap;
    }
    const swap = node("button","⇄","copy"), clear = node("button","Clear","copy");
    swap.setAttribute("aria-label","Swap origin and convert");
    swap.onclick = () => { [origin,convert] = [convert,origin]; filter(); };
    clear.onclick = () => { origin = convert = ""; filter(); };
    const picker = node("select");
    picker.setAttribute("aria-label","Delta metric");
    for (const name of Object.keys(metrics)) picker.append(new Option(name,name));
    picker.value = metric;
    picker.onchange = () => {
      if (!selectedColumns.has(picker.value)) {
        selectedColumns.delete(metric);
        selectedColumns.add(picker.value);
      }
      metric = picker.value;
      summarize();
      filter();
    };
    el("options").append(field("Origin",origin,v=>origin=v),swap,field("Convert",convert,v=>convert=v),clear,picker);
  }
  function show(row) {
    const box = node("div",undefined,"scroll");
    const title = node("h2",row.id+" · Parent scaffold");
    const image = node("img"), parent = node("p",undefined,"sequence"), change = node("p");
    image.id = "scaffold";
    image.alt = row.id+" structure";
    image.src = "structures/"+row.i+".svg";
    change.id = "change";
    function select({other,pos,partnerPos,delta}) {
      parent.replaceChildren(sequence(row,pos));
      const token = (r,site) => site ? r.tokens[site-1] : r.cap || "[H]";
      change.textContent = (pos ? "Position "+pos : "N-terminus")+" · "+token(row,pos)+" → "+token(other,partnerPos)+" · ΔpChEMBL "+fmt(delta);
    }
    detail.replaceChildren(title,parent,image,change,box);
    parent.textContent = row.seq;
    const data = row.partners.slice();
    const chosen = data.find(item => item.other === target) ?? data[0];
    target = null;
    if (chosen) select(chosen);
    table(box,{"Partner":r=>r.other.id,"Sequence":r=>sequence(r.other,r.partnerPos),"Site":r=>r.pos||"N-cap",
      "pChEMBL":r=>fmt(r.other.activity),"ΔpChEMBL":r=>fmt(r.delta),"MW":r=>fmt(r.other.mw),"ΔMW":r=>fmt(r.other.mw-row.mw)},data,select,chosen);
    const active = box.querySelector("tr.active");
    if (active) box.scrollTop = Math.max(0,active.offsetTop - box.offsetTop - box.clientHeight / 2);
  }
  function showRank(group) {
    const box = node("div",undefined,"scroll");
    const prefix = r => r.from.cap + r.from.tokens.slice(0, r.pos - 1).join("");
    const width = group.items.reduce((max, r) => Math.max(max, prefix(r).length), 0);
    function alignedSequence(r) {
      const cell = node("span"), left = node("span", prefix(r));
      left.style.display = "inline-block";
      left.style.width = width + "ch";
      left.style.textAlign = "right";
      cell.append(left, node("mark", "[X]"), r.from.tokens.slice(r.pos).join(""));
      return cell;
    }
    const fixed = {"Sequence":alignedSequence, "Position":r=>r.pos};
    const columns = {
      "Before pChEMBL":r=>fmt(r.from.activity), "After pChEMBL":r=>fmt(r.to.activity), "ΔpChEMBL":r=>fmt(r.delta),
      "Before IC50 (nM)":r=>fmt(ic50(r.from)), "After IC50 (nM)":r=>fmt(ic50(r.to)),
      "ΔIC50 (nM)":r=>r.delta == null ? "—" : fmt(ic50(r.to)-ic50(r.from)),
      "Before MW":r=>fmt(r.from.mw), "After MW":r=>fmt(r.to.mw), "ΔMW":r=>fmt(r.to.mw-r.from.mw),
      "Before ID":r=>r.from.id, "After ID":r=>r.to.id
    };
    const options = node("details",undefined,"rank-columns"), summary = node("summary");
    const choices = node("div"), reset = node("button","Reset","copy");
    options.append(summary,choices);
    reset.onclick = () => {
      selectedColumns.clear();
      selectedColumns.add(metric);
      render();
    };
    function render() {
      summary.textContent = "Columns ("+selectedColumns.size+")";
      const visible = Object.fromEntries(Object.entries(columns).filter(([name])=>selectedColumns.has(name)));
      table(box,{...fixed,...visible},group.items.slice(),r=>{ target = r.to; switchView("analysis",r.from.id); });
      for (const check of options.querySelectorAll("input")) check.checked = selectedColumns.has(check.value);
    }
    for (const name of Object.keys(columns)) {
      const label = node("label"), check = node("input");
      check.type = "checkbox";
      check.value = name;
      check.onchange = () => {
        if (check.checked) selectedColumns.add(name); else selectedColumns.delete(name);
        render();
      };
      label.append(check,name);
      choices.append(label);
    }
    const heading = node("div",undefined,"transformation-heading");
    heading.append(node("h2","Transformations · "+group.pair),reset,options);
    detail.replaceChildren(heading,box);
    render();
  }
  function blockImage(item) {
    const img = node("img",undefined,"block");
    img.src = item.image;
    img.alt = item.name;
    img.dataset.sort = item.code;
    img.loading = "lazy";
    return img;
  }
  function peptideSequence(row, runs, hits) {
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
    if (hits) {
      const tokens = row.cap ? [row.cap, ...row.tokens] : row.tokens;
      tokens.forEach((token, i) => cell.append(hits.has(i) ? token : node("mark", token)));
      return cell;
    }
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
  function filter(keepInputs = false) {
    const ranking = view === "rank";
    const host = el("list");
    host.scrollTop = 0;
    if (keepInputs !== true) el("options").replaceChildren();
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
      const useTokens = /[!?]/.test(query.value);
      const idParts = query.value.includes("?") ? runs.map(run => Array.from(run)) : [];
      const parts = useTokens ? compileSequence(query.value) : [];
      const hits = new Map();
      el("options").append(node("span", parts ? "* = any length · ? = one character or residue · !P = one residue except P" :
        "Enter one residue after !, e.g. !P or ![Sar]."));
      const items = rows.filter(r => {
        if (residue && !hasCode(r, residue)) return false;
        if (!useTokens) return match(r.id) || match(r.seq);
        if (!parts) return false;
        const found = findParts(r.cap ? [r.cap, ...r.tokens] : r.tokens, parts, Boolean(r.cap));
        if (found) hits.set(r, found);
        return found !== null || (idParts.length > 0 && findParts(Array.from(r.id), idParts) !== null);
      });
      el("heading").textContent = "Peptides · "+items.length+" / "+rows.length;
      const columns = {"ID":r=>r.id,"Sequence":r=>peptideSequence(r,runs,hits.get(r)),"nPairs":r=>r.partners.length,
        "IC50 (nM)":r=>fmt(10**(9-r.activity)),"pChEMBL":r=>fmt(r.activity),"MW":r=>fmt(r.mw),"Length":r=>r.tokens.length,"Topology":topology};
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
    if (ranking && keepInputs !== true) rankFilters();
    const data = ranking ? rankedPairs().filter(r=>match(r.pair)) : rows.filter(r=>match(r.id)||match(r.seq));
    const choose = ranking ? showRank : show;
    const cols = ranking ? {"Pair":r=>r.pair,"Frequency":r=>r.items.length,"Δmax":r=>fmt(r.max),"Δmin":r=>fmt(r.min),"Avg":r=>fmt(r.avg)}
      : {"ID":r=>r.id,"nPairs":r=>r.partners.length,"Sequence":r=>r.seq,"Topology":topology,"pChEMBL":r=>fmt(r.activity),"MW":r=>fmt(r.mw)};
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
      "Search abbreviation, name or type" : next === "peptides" ? "Search ID or sequence · * and ?" : "Search ID or sequence · * wildcard";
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
Promise.all(["demo.json","dictionary.json"].map(path=>fetch(path+"?v=4").then(r=>r.json())))
  .then(([demo,dictionary])=>start(demo,dictionary))
  .catch(()=>{el("count").textContent="Demo unavailable. Reload the page to retry.";});
