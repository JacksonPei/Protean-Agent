// protean dashboard — formatters + chat card renderers + chatlog + streaming + send.
// Split out of app.js: classic <script>, shared global scope (no build
// step, no modules). Load order + rules: static/README.md.

const money = n => "$" + (n < 0.01 ? n.toFixed(4) : n.toFixed(2));
const secs = ms => ms==null ? "—" : (ms/1000).toFixed(1)+"s";

const gateBadge = g => !g ? "" :
  `<span class="badge ${g.decision==="retrieve"?"retrieve":""}">gate · ${esc(g.decision)}</span><span class="meta" style="margin:0">${esc(g.reason||"")}</span>`;

// A tool call renders as a status row (dot + one-line summary); the raw output
// hides behind a disclosure so an ugly osascript error never floods the page.
const toolRow = x => `<div class="tool ${x.status||"ok"}">
  <div class="tool-head"><span class="dot ${x.status||"ok"}"></span><code>${esc(x.tool)}</code>
    ${x.summary?`<span style="color:var(--ink2)">${esc(x.summary)}</span>`:""}</div>
  ${x.output!==undefined?`<details><summary>args &amp; raw output</summary>
    <pre>${esc(x.tool)}(${esc(JSON.stringify(x.args,null,1))})\n\n${esc(x.output)}</pre>
  </details>`:""}
</div>`;

// A stored history row -> a CHAT item. Assistant rows with saved telemetry
// (meta: gate/latency/iterations/tools) render as the FULL turn card, so a
// reopened thread looks just like when it was live. Rows without meta (from
// before this was saved, or another gateway) fall back to a plain card.
function histItem(m){
  if (m.role === "user") return {role:"user", text:m.content};
  if (m.meta) return {role:"protean", reply:m.content, gate:m.meta.gate,
                      tools:m.meta.tools, iterations:m.meta.iterations,
                      latency_ms:m.meta.latency_ms, ttft_ms:m.meta.ttft_ms,
                      run_id:m.meta.run_id, model:m.meta.model};
  return {role:"protean", reply:m.content, historical:true};
}

// Loop cards prioritise the outcome and the three human-readable stages of a
// turn. Low-level gate reasoning and raw tool I/O remain available on demand.
const loopStatus = t => {
  if (t.unfinished) return {kind:"attention", label:"Needs attention"};
  if (t.error) return {kind:"issue", label:"Run failed"};
  if ((t.tools||[]).some(x => x.status === "error")) return {kind:"issue", label:"Completed with issues"};
  return {kind:"complete", label:"Completed"};
};

const loopMemory = t => {
  if (!t.gate) return {label:"Not recorded", summary:"No retrieval decision was recorded."};
  if (t.gate.decision === "retrieve") return {label:"Retrieved", summary:"Relevant memory was added to this turn."};
  return {label:"Skipped", summary:"No relevant memory was needed."};
};

const loopActionSummary = tools => {
  if (!tools.length) return "No tools needed";
  const failed = tools.filter(x => x.status === "error").length;
  if (failed) return `${tools.length} action${tools.length===1?"":"s"} · ${failed} failed`;
  return `${tools.length} action${tools.length===1?"":"s"} completed`;
};

const loopAction = x => {
  const status = x.status || "ok";
  const summary = x.summary || (status === "error" ? "Action failed" : "Completed");
  return `<div class="loop-action ${status}">
    <span class="dot ${status}"></span><code>${esc(x.tool)}</code><span>${esc(summary)}</span>
    ${x.output!==undefined?`<details><summary>View details</summary>
      <pre>${esc(x.tool)}(${esc(JSON.stringify(x.args,null,1))})\n\n${esc(x.output)}</pre>
    </details>`:""}
  </div>`;
};

// Dashboard data refreshes every few seconds. Preserve each disclosure state
// outside the DOM so an open panel stays open until the user closes it.
const loopPanelState = new Map();
const loopActiveTab = new Map();

function toggleLoopPanel(id, button){
  const card = button.closest(".loop-card");
  const panel = document.getElementById(id);
  if (!card || !panel) return;
  const open = !panel.classList.contains("open");
  panel.classList.toggle("open", open);
  button.setAttribute("aria-expanded", String(open));
  loopPanelState.set(id, open);
  loopActiveTab.set(card.dataset.loopCardId, button.dataset.loopTab);
  button.parentElement.dataset.active = button.dataset.loopTab;
}

const loopInspect = (id, t, memory, tools, open = false) => `<div class="loop-panel loop-inspect${open?" open":""}" id="${id}">
  <div class="loop-detail-grid">
    <section><b>Memory</b><p>${memory.summary}</p>
      ${t.gate&&t.gate.reason?`<p class="loop-detail-reason">${esc(t.gate.reason)}</p>`:""}
    </section>
    <section><b>Actions</b>
      ${tools.length ? `<div class="loop-actions">${tools.map(loopAction).join("")}</div>` : `<p>No external action was required.</p>`}
    </section>
  </div>
</div>`;

const turnCard = t => {
  const status = loopStatus(t), memory = loopMemory(t), tools = t.tools || [];
  const cardId = `loop-${String(t.ts || "turn").replace(/[^a-z0-9]/gi, "")}-${t.iterations || 0}`;
  const replyId = `${cardId}-reply`, detailsId = `${cardId}-details`;
  const replyOpen = loopPanelState.get(replyId) === true;
  const detailsOpen = loopPanelState.get(detailsId) === true;
  const activeTab = loopActiveTab.get(cardId) || "reply";
  const facts = t.consolidation ? ` · Memory updated: ${t.consolidation.new_facts} fact${t.consolidation.new_facts===1?"":"s"}` : "";
  return `<article class="card loop-card ${status.kind}" data-loop-card-id="${cardId}">
    <header class="loop-card-head">
      <span class="loop-status ${status.kind}"><span></span>${status.label}</span>
      <time>${esc((t.ts||"").replace("T"," ").slice(0,19))} · ${secs(t.latency_ms)}</time>
    </header>
    <div class="loop-request">${esc(t.user_message)}</div>
    <div class="loop-stages" aria-label="Execution summary">
      <section class="loop-stage">
        <div><b>Memory</b><span class="${memory.label === "Retrieved" ? "active" : ""}">${memory.label}</span></div>
        <p>${memory.summary}</p>
      </section>
      <section class="loop-stage">
        <div><b>Actions</b><span class="${tools.length ? "active" : ""}">${loopActionSummary(tools)}</span></div>
        <p>${tools.length ? "Action details are available below." : "No external action was required."}</p>
      </section>
      <section class="loop-stage">
        <div><b>Reply</b><span class="${!t.unfinished && t.reply ? "active" : ""}">${t.unfinished ? "Not completed" : "Ready"}</span></div>
        <p>${t.unfinished ? "The run ended before a final reply was produced." : "The full response is available below."}</p>
      </section>
    </div>
    <div class="loop-buttons" data-active="${activeTab}">
      <button class="loop-button" data-loop-tab="reply" type="button" aria-controls="${replyId}" aria-expanded="${replyOpen}" onclick="toggleLoopPanel('${replyId}', this)">View Full Reply</button>
      <button class="loop-button" data-loop-tab="details" type="button" aria-controls="${detailsId}" aria-expanded="${detailsOpen}" onclick="toggleLoopPanel('${detailsId}', this)">View Run Details</button>
    </div>
    <section class="loop-panel loop-reply${replyOpen?" open":""}" id="${replyId}"><div class="r">${renderMarkdown(t.reply || "No reply was recorded.")}</div></section>
    ${loopInspect(detailsId, t, memory, tools, detailsOpen)}

    <footer class="loop-footer">${t.iterations??"?"} iteration${t.iterations===1?"":"s"} · ${money(t.cost||0)}${facts}</footer>
  </article>`;
};

const table = (heads, rows) => rows.length
  ? `<div class="card" style="padding:4px 8px"><table><tr>${heads.map(h=>`<th>${h}</th>`).join("")}</tr>${rows.join("")}</table></div>`
  : `<div class="card empty">nothing here yet</div>`;

const gateSplit = s => {
  if (!(s.gate_skips + s.gate_retrieves))
    return `<div class="splitbar"><div class="seg-skip" style="width:100%;opacity:.35"></div></div>
      <div class="meta" style="margin-top:6px">no turns yet — send a message and the gate starts deciding</div>`;
  const tot = s.gate_skips + s.gate_retrieves;
  const skipPct = Math.round(s.gate_skips/tot*100), retPct = 100-skipPct;
  // only label a segment when it's wide enough to fit the text — otherwise a
  // 0%/tiny segment spills its label past the bar (the "0 retri" bug).
  const seg = (cls, n, label, pct) =>
    `<div class="${cls}" style="width:${pct}%">${pct>=14?`${n} ${label}`:""}</div>`;
  return `<div class="splitbar">
    ${seg("seg-skip", s.gate_skips, "skipped", skipPct)}
    ${seg("seg-ret", s.gate_retrieves, "retrieved", retPct)}
  </div><div class="meta" style="margin-top:8px"><b>Skipped (${s.gate_skips})</b>: the gate decided no saved memory was needed, so no memory search ran.
    <b>Retrieved (${s.gate_retrieves})</b>: the gate decided saved context could help, so relevant facts and episodes were searched.</div>`;
};

// --- Chat gateway: type here, watch the harness run (turns kept in memory)
const CHAT = [];
// The gate → tools → reply stage strip, shared by the live card and the
// completed/replayed card so the markup can't drift. `live` lights stages up
// (gate flips to done once decided, reply "on" once text streams); otherwise
// every stage is done and the strip carries the .tele class (hidden by the
// stats toggle). (.stages is flexbox, so inter-span whitespace is irrelevant.)
function stagesRow(t, live){
  const gateCls = live ? (t.gate ? "done" : "on") : "done";
  const replyCls = live ? (t.stream ? "on" : "") : "done";
  const tools = (t.tools||[]).map(x => `<span class="stage done">tool · ${esc(x.tool)}</span>`).join("");
  return `<div class="stages${live?"":" tele"}">`
    + `<span class="stage ${gateCls}">gate${t.gate?` · ${esc(t.gate.decision)}`:""}</span>`
    + tools + `<span class="stage ${replyCls}">reply</span></div>`;
}
// The per-turn telemetry footer: seconds · iterations · model · consolidation.
const teleFooter = t => `<div class="meta tele">${secs(t.latency_ms)} · ${t.iterations??"?"} iter${
  t.model?` · ${esc(t.model)}`:""}${t.consolidation?` · consolidated ${t.consolidation.new_facts} fact(s)`:""}</div>`;

// CSAT is intentionally optional: lack of a rating is "no feedback", never a
// negative score. Keep an immediate browser-side record, then reconcile it
// with /api/data so both Chat views and the 5s refresh show the same result.
const CSAT_RATINGS = new Map();
async function toggleTrajectoryJudge(){
  const enabled = !D?.trajectory?.judge_enabled;
  const button = document.querySelector(".judge-toggle");
  if (button) button.disabled = true;
  const result = await postJSON("/api/trajectory/judge", {enabled});
  if (result.ok) await refresh();
  else if (button) button.disabled = false;
}
function storedCSAT(runId){
  if (CSAT_RATINGS.has(runId)) return CSAT_RATINGS.get(runId);
  const recent = typeof D === "undefined" ? [] : (D.trajectory?.recent || []);
  return recent.find(row => row.run_id === runId)?.feedback?.rating;
}
const csatControl = t => {
  if (!t.run_id) return "";
  const saved = storedCSAT(t.run_id);
  if (saved) return `<div class="csat" data-csat-run="${esc(t.run_id)}"><span>Thanks — rated ${saved}/5.</span></div>`;
  return `<div class="csat" data-csat-run="${esc(t.run_id)}">
  <span>Was this helpful?</span>${[1,2,3,4,5].map(n =>
    `<button type="button" title="${n}/5" onclick="submitCSAT('${esc(t.run_id)}',${n})">${n}</button>`
  ).join("")}<small>optional 1–5</small></div>`;
};
async function submitCSAT(runId, rating){
  const boxes = [...document.querySelectorAll(`[data-csat-run="${runId}"]`)];
  boxes.forEach(box => box.querySelectorAll("button").forEach(button => button.disabled = true));
  const r = await postJSON("/api/trajectory/feedback", {run_id:runId, rating});
  if (r.ok){ CSAT_RATINGS.set(runId, rating); syncChatLogs(); }
  else boxes.forEach(box => { box.innerHTML = `<span>Couldn’t save feedback. Please try again.</span>`; });
}

const chatTurnCard = t => `<div class="card">
  ${t.gate?`${stagesRow(t, false)}
    <div class="meta tele" style="margin:0 0 6px">${esc(t.gate.reason||"")}</div>`:""}
  ${(t.tools||[]).length?`<div class="tele">${(t.tools||[]).map(toolRow).join("")}</div>`:""}
  <div class="r" style="margin-top:8px">${renderMarkdown(t.reply)}</div>
  ${teleFooter(t)}
  ${csatControl(t)}
</div>`;

// While a turn runs we stream it live: stages light up as the harness reaches
// them, and the reply text appears token by token (with a blinking caret).
const streamingCard = m => `<div class="card">
  ${stagesRow(m, true)}
  ${m.gate&&m.gate.reason?`<div class="meta" style="margin:0 0 6px">${esc(m.gate.reason)}</div>`:""}
  ${(m.tools||[]).map(toolRow).join("")}
  ${m.stream
     ? `<div class="r" style="margin-top:8px">${renderMarkdown(m.stream)}<span class="caret"></span></div>`
     : `<div class="meta" style="margin:0">working&hellip;${m.started?` ${Math.round((Date.now()-m.started)/1000)}s`:""}${
         m.started && Date.now()-m.started > 20000
         ? `<br>still waiting: slow models (free tiers especially) can queue for a while; this errors out at the PROTEAN_LLM_TIMEOUT limit instead of hanging forever`
         : ""}</div>`}
</div>`;

// Messages loaded from history (a switched/opened conversation) have no live
// latency/iteration data, and their stored form carries an internal
// "[tools used: ...]" annotation — strip both so the thread reads cleanly.
const stripTools = t => (t || "").replace(/\s*\[tools used:[\s\S]*\]\s*$/, "").trim();
const historicalCard = m => `<div class="card"><div class="r">${renderMarkdown(stripTools(m.reply))}</div></div>`;

function renderChatLog(){
  if (!CHAT.length)
    return `<div class="empty" style="padding:6px 2px">Just do it!!!</div>`;
  return CHAT.map(m => m.role==="user"
      ? `<div class="bubble">${esc(m.text)}</div>`
      : m.pending ? streamingCard(m)
      : m.historical ? historicalCard(m)
      : chatTurnCard(m)).join("");
}

function syncChatLogs(){
  // one conversation, two surfaces: the Chat & watch tab and the side dock
  document.querySelectorAll(".chatlog").forEach(el => {
    el.innerHTML = renderChatLog();
    el.scrollTop = el.scrollHeight;      // dock scrolls its own container
  });
}

// One streamed harness event updates the live card in place.
function applyStreamEvent(pending, ev){
  if (ev.kind === "gate") pending.gate = {decision: ev.decision, reason: ev.reason};
  else if (ev.kind === "text") pending.stream = (pending.stream || "") + (ev.delta || "");
  else if (ev.kind === "tool"){
    (pending.tools = pending.tools || []).push({
      tool: ev.tool, args: ev.args, output: ev.output,
      status: (ev.output||"").toLowerCase().startsWith("error") ? "error" : "ok",
      summary: (ev.output || "").split(". ")[0].slice(0,120)});
    pending.stream = "";   // a new assistant turn begins after the tool result
  } else if (ev.kind === "done"){
    pending.pending = false; pending.stream = "";
    if (ev.error) pending.reply = "Error: " + ev.error;
    else Object.assign(pending, ev);   // reply, tools, gate, iterations, latency_ms, consolidation
  }
}

async function sendChat(fromInput){
  const input = fromInput || document.getElementById("msg") || document.getElementById("dmsg");
  const text = (input && input.value || "").trim();
  if (!text) return;
  input.value = "";
  CHAT.push({role:"user", text});
  const pending = {role:"protean", pending:true, stream:"", started: Date.now()};
  CHAT.push(pending);
  syncChatLogs();
  // tick the elapsed counter while we wait for the first token
  const ticker = setInterval(() => { if (pending.pending && !pending.stream) syncChatLogs(); }, 1000);
  try {
    const res = await fetch("/api/chat/stream", {method:"POST",
      headers:{"Content-Type":"application/json"}, body:JSON.stringify({message:text})});
    const reader = res.body.getReader(), dec = new TextDecoder();
    let buf = "";
    for (;;){
      const {value, done} = await reader.read();
      if (done) break;
      buf += dec.decode(value, {stream:true});
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0){
        const line = buf.slice(0, i); buf = buf.slice(i + 2);
        if (!line.startsWith("data:")) continue;
        try { applyStreamEvent(pending, JSON.parse(line.slice(5).trim())); } catch(e){}
        syncChatLogs();
      }
    }
  } catch(e){ Object.assign(pending, {pending:false, reply:"Error: "+e}); }
  clearInterval(ticker);
  if (pending.pending) pending.pending = false;   // stream ended without a 'done'
  syncChatLogs();
  input.focus();
}
function wireDock(){
  const b = document.getElementById("dsend"), i = document.getElementById("dmsg");
  if (b) b.onclick = () => sendChat(i);
  if (i) i.onkeydown = e => { if (e.key==="Enter") sendChat(i); };
  const close = document.getElementById("dock-close"), reopen = document.getElementById("dock-reopen");
  const setClosed = v => { document.body.classList.toggle("dock-closed", v); localStorage.setItem("dockClosed", v?"1":"0"); };
  if (close) close.onclick = () => setClosed(true);
  if (reopen) reopen.onclick = () => setClosed(false);
  const saved = localStorage.getItem("dockClosed");
  setClosed(saved === null ? window.innerWidth < 1180 : saved === "1");
  syncChatLogs();
}
