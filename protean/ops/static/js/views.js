// protean dashboard — subtab/db helpers, SQL console, Memory/Tools sub-views, VIEWS.
// Split out of app.js: classic <script>, shared global scope (no build
// step, no modules). Load order + rules: static/README.md.

// --- sub-tabs: keep long pages short by splitting them into hash-routed tabs
// (#memory/semantic, #memory/database/facts). Each tab is a plain link, so it's
// bookmarkable and the architecture cards can deep-link straight to one.
function subtabBar(view, tabs, active){
  return `<div class="subtabs">${tabs.map(([key,label,n]) =>
    `<a class="subtab ${key===active?"on":""}" href="#${view}/${key}">${esc(label)}${
      n!=null?`<span class="n">${n}</span>`:""}</a>`).join("")}</div>`;
}

// A raw SQLite table, scrollable, with the column names AS the (indigo) sticky
// headers so the schema lines up over its data instead of floating above it.
function dbTable(t){
  if (!t.sample.length) return `<div class="card empty">empty — no rows yet</div>`;
  const head = t.columns.map(c => `<th class="dbcol">${esc(c)}${
    t.types&&t.types[c]?`<small>${esc(t.types[c].toLowerCase())}</small>`:""}</th>`).join("");
  const body = t.sample.map(r => `<tr>${t.columns.map(c =>
    `<td class="dbcell">${esc(String(r[c]??"").slice(0,120))}</td>`).join("")}</tr>`).join("");
  return `<div class="scrolly"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>
    <div class="meta" style="margin-top:6px">showing ${t.sample.length} of ${t.count} row${t.count===1?"":"s"} (newest first)</div>`;
}
const DB_DESC = {
  calendar_events: "events the create_event tool wrote (the flagship task)",
  facts: "semantic memory — durable facts (Memory ▸ Semantic)",
  episodes: "episodic memory — dated summaries (Memory ▸ Episodic)",
  chat_log: "every message, tagged by session_id — consolidation reads from here",
};
const QUERY_EXAMPLES = [
  "SELECT role, content FROM chat_log ORDER BY id DESC LIMIT 10",
  "SELECT subject, content FROM facts",
  "SELECT session_id, COUNT(*) FROM chat_log GROUP BY session_id",
];
function dbQueryView(){
  return `<div class="meta" style="margin-bottom:10px">A read-only SQL console over <code>state.db</code>
      (the Supabase-editor idea, scoped down). Only <code>SELECT</code> runs — the file is opened read-only,
      so nothing here can change your data.</div>
    <textarea class="sqlbox" id="sqlbox" spellcheck="false" onfocus="markEditing()" oninput="markEditing()">${esc(QUERY_EXAMPLES[0])}</textarea>
    <div style="margin:8px 0"><button class="save" onclick="runQuery()">Run</button>
      <span class="meta" style="margin-left:12px">try: ${QUERY_EXAMPLES.map(q=>`<span class="qexample" onclick="qFill(this.textContent)">${esc(q)}</span>`).join(" &nbsp; ")}</span></div>
    <div id="qout"></div>`;
}

// --- read-only SQL console (item: "a simple query editor like Supabase")
function qFill(sql){ const b=document.getElementById("sqlbox"); if(b){ b.value=sql; runQuery(); } }
async function runQuery(){
  editing = true;   // keep the 5s refresh from wiping the query + results
  const sql = (document.getElementById("sqlbox")||{}).value || "";
  const out = document.getElementById("qout");
  out.innerHTML = `<div class="meta">running…</div>`;
  const r = await postJSON("/api/query", {sql});
  if (r.error){ out.innerHTML = `<div class="card empty" style="color:var(--bad)">${esc(r.error)}</div>`; return; }
  if (!r.rows.length){ out.innerHTML = `<div class="card empty">0 rows</div>`; return; }
  out.innerHTML = `<div class="scrolly"><table><thead><tr>${
    r.columns.map(c=>`<th class="dbcol">${esc(c)}</th>`).join("")}</tr></thead><tbody>${
    r.rows.map(row=>`<tr>${row.map(v=>`<td class="dbcell">${esc(String(v).slice(0,120))}</td>`).join("")}</tr>`).join("")
    }</tbody></table></div><div class="meta" style="margin-top:6px">${r.rows.length} row(s)</div>`;
}

// --- Memory sub-tabs. Memory is the friendly, per-pillar view of what persists;
// its Database view shows the SAME rows as raw SQLite tables (see the explainer).
function memOverview(d){
  const s = d.stats;
  const pillars = [
    ["Semantic","semantic",d.facts.length+" facts","durable, distilled facts about you"],
    ["Episodic","episodic",d.episodes.length+" summaries","raw conversation is in chat_log; this section shows LLM-generated summaries"],
    ["Procedural","skills",d.skills.length+" skills","SKILL.md files loaded only when relevant"],
  ].map(([t,sub,n,desc]) => `<div class="box" style="min-width:0" onclick="location.hash='memory/${sub}'">
      <b>${t} <span class="meta" style="font-weight:400">· ${n}</span></b><span>${desc}</span></div>`).join("");
  return `<div class="overview-intro"><b>Memory is Protean's persistent context system.</b>
      It keeps information beyond the active chat, consolidates conversations into durable facts, and retrieves
      relevant context for a new request. The original conversation remains in <code>chat_log</code>; use
      <a class="reveal" onclick="location.hash='memory/database'">Database</a> when you need to inspect the
      underlying SQLite rows, FTS5 index, or run a read-only query.</div>
    <h2>The three parts</h2>
    <div class="tiles" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">${pillars}</div>
    <h2>Retrieval gate — does this turn even need memory?</h2>${gateSplit(s)}
    <div class="meta" style="margin-top:8px">Before searching, a small model decides whether the message is likely to benefit
      from saved memory. Skipping unrelated requests keeps the response focused and avoids an unnecessary lookup.</div>`;
}
function memSemantic(d){
  let h = `<div class="meta" style="margin-bottom:12px">Durable facts distilled from what you tell Protean —
    the smallest, most-reused store. Edit or forget any of them; changes are live next turn.</div>`;
  h += `<div class="card" style="padding:4px 8px"><table><tr><th>subject</th><th>fact</th><th>source</th><th></th></tr>${
    d.facts.map(f => `<tr id="fact-${f.id}">
      <td><code>${esc(f.subject)}</code></td>
      <td class="fc">${esc(f.content)}</td>
      <td class="meta">${esc(f.source)}</td>
      <td style="white-space:nowrap"><a class="reveal" onclick="editFact(${f.id})">edit</a> · <a class="reveal del" onclick="delMem('delete_fact',${f.id})">delete</a></td>
    </tr>`).join("")}</table></div>`;
  return h;
}
function memEpisodic(d){
  let h = `<div class="overview-intro"><b>Two layers of conversation are retained.</b>
    The original user and assistant messages are stored in the
    <a class="reveal" onclick="location.hash='memory/database/chat_log'"><code>chat_log</code> table</a>.
    After consolidation, the small LLM creates a summary in <code>episodes</code>.
    This view shows those summaries; use Memory ▸ Database ▸ <code>chat_log</code> to inspect the original turns.</div>`;
  h += `<div class="card" style="padding:4px 8px"><table><tr><th>date</th><th>episode</th><th></th></tr>${
    d.episodes.map(e => `<tr><td class="meta">${esc(e.happened_at)}</td><td>${esc(e.summary)}</td>
      <td><a class="reveal del" onclick="delMem('delete_episode',${e.id})">delete</a></td></tr>`).join("")}</table></div>`;
  return h;
}
function memSkills(d){
  let h = `<div class="meta" style="margin-bottom:12px">Procedural memory — markdown instructions loaded
    only when a message matches. To add a project skill, create
    <code>skills/&lt;skill-name&gt;/SKILL.md</code>. User-specific skills belong in
    <code>.protean/skills/&lt;skill-name&gt;/SKILL.md</code>.</div>`;
  h += d.skills.map((sk,i) => {
    const full = `---
name: ${sk.name}
description: ${sk.description}
---

${sk.body}`;
    return `<div class="card">
      <div class="u"><code>${esc(sk.name)}</code> <span class="meta" style="font-weight:400">· ${esc(sk.description)}</span>
        <span class="srcpill ${sk.editable?"":"apple"}" style="margin-left:6px">${sk.editable?"home":"built-in"}</span></div>
      <textarea class="editor" id="sk-${i}" style="min-height:150px;margin-top:8px" data-path="${esc(sk.path)}"
        oninput="dirty('sksave-${i}')" onfocus="markEditing()">${esc(full)}</textarea>
      <div style="margin-top:8px"><button class="save" id="sksave-${i}" disabled onclick="saveSkill(${i})">Save SKILL.md</button>
        <span class="meta" id="skmsg-${i}" style="margin-left:10px">${esc(sk.rel)}</span></div></div>`;
  }).join("") || `<div class="card empty">no skills loaded</div>`;
  return h;
}
function memSoul(d){
  return `<div class="meta" style="margin-bottom:12px">SOUL.md is Protean's persona — the system prompt it
    loads every turn. Editing it changes who your Protean is. Changes are live next turn.</div>
    <div class="card"><textarea id="soul" class="editor" style="min-height:260px"
      oninput="dirty('soul-save')" onfocus="markEditing()">${esc(d.soul||"")}</textarea>
    <div style="margin-top:8px"><button class="save" id="soul-save" disabled onclick="saveSoul()">Save SOUL.md</button>
      <span class="meta" id="soul-msg" style="margin-left:10px"></span></div></div>
    <div class="meta" style="margin-top:10px">${reveal("SOUL.md","open SOUL.md in your editor")}</div>`;
}
function memConsolidation(d){
  const distilled = d.facts.filter(f => f.source==="consolidation");
  let h = `<div class="overview-intro"><b>Consolidation turns recent conversation into long-term memory.</b>
    Every ${d.consolidate_every} exchanges, a small model reads the unconsolidated <code>chat_log</code> and
    extracts durable <b>facts</b> (semantic memory) plus one <b>summary</b> (episodic memory). Batching gives
    the model enough context to decide what is worth keeping.</div>`;
  h += `<div class="tiles" style="margin-top:12px">
    <div class="tile"><b>${d.chat_pending}</b><span>messages queued</span></div>
    <div class="tile"><b>${d.consolidate_every*2}</b><span>trigger threshold</span></div>
    <div class="tile"><b>${distilled.length}</b><span>facts from consolidation</span></div>
    <div class="tile"><b>${d.episodes.length}</b><span>episodes total</span></div></div>`;
  h += `<h2>Facts it distilled</h2>`;
  h += table(["subject","fact","when"], distilled.map(f =>
    `<tr><td><code>${esc(f.subject)}</code></td><td>${esc(f.content)}</td><td class="meta">${esc((f.created_at||"").slice(0,10))}</td></tr>`));
  h += `<div class="meta" style="margin-top:10px">This is a memory operation, shown here. Each run is recorded
    in the local trace history and can be assessed by online trajectory evaluation.</div>`;
  return h;
}

// Tools ▸ Results: the artifacts tool calls produced (kept distinct from the
// tools themselves — the old tab conflated capability with output).
function toolsResults(d){
  let h = `<h2>Calendar events <span class="meta" style="font-weight:400">· from create_event</span></h2>`;
  h += table(["event","start","end","with"], d.calendar.map(e =>
    `<tr><td>${esc(e.title)}</td><td class="meta">${esc(e.start)}</td><td class="meta">${esc(e.end)}</td><td>${esc(e.attendees)}</td></tr>`));
  h += `<div class="meta" style="margin-bottom:16px">also written to <code>calendar.ics</code> — ${reveal("calendar.ics","reveal calendar.ics in Finder")} (double-click to import into Calendar.app)</div>`;
  return h;
}
// Tools ▸ MCP: describe external-tool availability in plain language. MCP is
// supporting technical context, not the headline a user has to decipher.
function toolsMCP(t){
  const m = t.mcp || {configured:false, servers:[], live:false, discovered:false, errors:[]};
  const tools = (t.catalog || []).filter(c => c.kind === "mcp");
  const hasErrors = (m.errors || []).length > 0;
  const source = (m.servers || []).length ? m.servers.map(esc).join(", ") : "—";
  let tone, badge, heading, connection, explainer;
  if (hasErrors) {
    tone = "issue"; badge = "Needs attention"; heading = "External tool connection needs attention";
    connection = "Connection problem";
    explainer = tools.length
      ? "Some external tools are available. Review the errors below to restore the rest."
      : "No available tools were found. Review the errors below and try again.";
  } else if (m.live) {
    tone = "live"; badge = "In use"; heading = "External tools connected";
    connection = "Used by the Agent";
    explainer = "These tools are connected to the current Agent and can be called in chat.";
  } else if (m.discovered && tools.length) {
    tone = "ready"; badge = "Ready"; heading = `${tools.length} external tools available`;
    connection = "Tools confirmed available";
    explainer = "Dashboard confirmed these tools are available. Create an Agent to call them in chat.";
  } else if (m.configured) {
    tone = "waiting"; badge = "Awaiting connection"; heading = "External tools awaiting connection";
    connection = "Configuration saved";
    explainer = "External tool configuration was found, but no available tools have been read yet.";
  } else {
    tone = "empty"; badge = "Not added"; heading = "No external tools added";
    connection = "Not configured";
    explainer = "Once added, external tools appear here and can be called in chat.";
  }
  let h = `<section class="connector-status ${tone}">
    <div class="connector-status-head">
      <div><span class="connector-eyebrow">External tools</span><h2>${heading}</h2></div>
      <span class="connector-badge"><i></i>${badge}</span>
    </div>
    <div class="connector-grid">
      <div class="connector-item source"><span>Source</span><b title="${source}">${source}</b></div>
      <div class="connector-item count"><span>Available tools</span><b>${tools.length}</b></div>
      <div class="connector-item state"><span>Connection status</span><b>${connection}</b></div>
    </div>
    <div class="connector-explainer">${explainer}</div>
    <div class="connector-protocol">Connected through MCP</div>
  </section>`;
  if ((m.errors||[]).length)
    h += `<div class="card connector-error"><b>External tool connection issue</b><div class="r">${m.errors.map(esc).join("<br>")}</div></div>`;
  return h + toolCatalog(t, "mcp");
}

const TOOL_CATEGORIES = [
  ["agent", "Agent"], ["productivity", "Productivity"], ["communication", "Communication"],
  ["search", "Search"], ["web-scraping", "Web scraping"],
  ["design", "Design"],
  ["development", "Development"], ["database", "Database"],
  ["file-system", "File system"], ["cloud-storage", "Cloud storage"],
  ["version-control", "Version control"], ["other", "Other"]
];
const TOOL_KIND_LABELS = {function:"Function calling", mcp:"MCP", cli:"CLI"};

function toolCatalog(t, kind){
  const items = (t.catalog || []).filter(c => !kind || c.kind === kind);
  if (!items.length)
    return `<div class="card empty">no ${kind ? TOOL_KIND_LABELS[kind] : "available"} tools</div>`;
  let h = "";
  TOOL_CATEGORIES.forEach(([key, label]) => {
    const group = items.filter(c => c.category === key);
    if (!group.length) return;
    h += `<h2>${label}</h2>`;
    h += group.map(c => `<div class="toolcard">
      <div class="tn">${esc(c.name)}<span class="srcpill ${esc(c.kind)}">${esc(TOOL_KIND_LABELS[c.kind] || c.kind)}</span>
      <span class="srcpill category">${esc(c.category)}</span></div>
      <div class="td">${esc(c.description)}</div>
      ${c.execution_note ? `<div class="meta toolnote">${esc(c.execution_note)}</div>` : ""}
    </div>`).join("");
  });
  return h;
}

// Shared by Settings and Overview so both places always describe the same
// active runtime configuration after a model or thinking-mode change.
function runtimeHero(st = {}){
  const nativeThinking = st.provider === "yunwu";
  return `<section class="runtime-hero">
    <div class="runtime-hero-head"><div><span class="eyebrow">Active agent configuration</span><h2>What is powering your next reply</h2></div><span class="runtime-live"><i></i>Live</span></div>
    <div class="runtime-grid">
      <div class="runtime-item provider"><span>Using Provider</span><b>${esc(st.provider || "—")}</b></div>
      <div class="runtime-item loop"><span>Loop LLM</span><code>${esc(st.model || "—")}</code>${nativeThinking ? `<small>Thinking ${st.loop_thinking ? "on" : "off"}</small>` : ""}</div>
      <div class="runtime-item gate"><span>Gate &amp; summarizer</span><code>${esc(st.small_model || "—")}</code>${nativeThinking ? `<small>Thinking ${st.small_model_thinking ? "on" : "off"}</small>` : ""}</div>
    </div>
    <div class="runtime-explainer"><span>⚠️: the loop llm gives you the answers;</span><span>the small gate llm decides memory retrieval and distills chats.</span></div>
  </section>`;
}

const VIEWS = {
  // Gateway: ONE unified conversation across the dashboard and CLI. Each message is
  // tagged with where it came in, Hermes-style. You type in the dock on the right.
  // Gateway = an INBOX of conversations (like Slack/Intercom): one row per
  // conversation, tagged with its channel(s). Click one to open it in the chat
  // dock (the active thread). No longer a flat stream that duplicates the dock.
  gateway(d){
    const sessions = d.sessions || [];
    let h = `<div class="meta" style="margin-bottom:14px">Every conversation from the web dashboard
      or terminal — answered by the same LLM. Click one to open it in the
      chat dock &rarr;. This is the inbox; the dock is the open thread.</div>`;
    if (!sessions.length)
      return h + `<div class="card empty">no conversations yet — say something in the chat dock &rarr;</div>`;
    h += sessions.map(s => {
      const tags = (s.sources||[]).map(src => `<span class="gwtag ${esc(src)}">${esc(src)}</span>`).join("");
      const on = s.id === SESSION;
      return `<div class="toolcard" style="cursor:pointer${on?';border-color:var(--accent)':''}" onclick="openConversation('${esc(s.id)}')">
        <div class="tn" style="display:flex;justify-content:space-between;align-items:baseline;gap:10px">
          <span>${esc(s.title||s.id)} ${tags}</span>
          <span class="meta" style="font-weight:400;white-space:nowrap">${s.messages} msg · ${esc((s.last_at||"").slice(0,16).replace("T"," "))}</span></div>
        <div class="td">${esc(s.last||"")}</div></div>`;
    }).join("");
    return h;
  },
  overview(d){
    const s = d.stats;
    const u = d.usage || {total_cost:0};
    const tr = d.trajectory || {};
    const lq = tr.llm_quality || {}, ux = tr.user_experience || {}, se = tr.system_efficiency || {};
    const pct = n => n == null ? "—" : `${n}%`;
    const ms = n => n == null ? "—" : `${(n/1000).toFixed(2)}s`;
    const evaluated = tr.coverage?.evaluated_runs || 0;
    const coveragePct = n => evaluated ? Math.round(n / evaluated * 100) : 0;
    const rated = tr.coverage?.rated_runs || 0;
    const signal = (value, label, tone="") => `<div class="eval-signal ${tone}"><b>${value}</b><span>${label}</span></div>`;
    const tiles = [
        [money(u.total_cost),"spent · all-time","money"],[secs(s.latency_avg),"avg turn",""],
        [s.turns,"turns",""],[s.tool_calls,"tool calls",""],
        [d.facts.length,"facts",""],[d.calendar.length,"events",""],
      ].map(([v,l,c])=>`<div class="tile"><b class="${c}">${v}</b><span>${l}</span></div>`).join("");
    const evals = `<section class="eval-board">
      <header class="eval-board-head"><div class="eval-live-status" title="Live"><i></i><strong>${evaluated} evaluated run${evaluated===1?"":"s"}</strong></div>
        <button class="judge-toggle ${tr.judge_enabled ? "on" : ""}" type="button" aria-pressed="${!!tr.judge_enabled}" onclick="toggleTrajectoryJudge()"><span class="judge-switch"><i></i></span><span>LLM Judge</span><b>${tr.judge_enabled ? "On" : "Off"}</b></button></header>
      <div class="eval-grid">
        <article class="eval-card quality"><div class="eval-card-head"><span>01</span><h3>LLM quality</h3></div>
          <div class="eval-signals">${signal(pct(lq.hallucination_rate),"hallucination rate","caution")}${signal(pct(lq.tool_routing_accuracy),"tool routing accuracy","good")}</div>
          <p>Only when the LLM Judge is enabled.</p></article>
        <article class="eval-card experience"><div class="eval-card-head"><span>02</span><h3>User experience</h3></div>
          <div class="csat-orb"><b>${ux.csat_avg == null ? "—" : ux.csat_avg}</b><span>/ 5 CSAT</span></div>
          <p><b>${rated}</b> user rating${rated===1?"":"s"} in this session. Unrated runs are excluded from CSAT, not counted as negative feedback.</p></article>
        <article class="eval-card efficiency"><div class="eval-card-head"><span>03</span><h3>System efficiency</h3></div>
          <div class="eval-signals">${signal(se.tokens_total||0,"total tokens")}${signal(ms(se.ttft_p50_ms),"TTFT p50","cool")}${signal(pct(se.error_rate),"error rate","caution")}</div>
          <p>TTFT measures streamed responses only; errors include failed runs and tool failures.</p></article>
      </div>
      <footer class="eval-coverage"><span>Judge coverage <i><b style="width:${coveragePct(tr.coverage?.judge_covered_runs||0)}%"></b></i> ${coveragePct(tr.coverage?.judge_covered_runs||0)}%</span>
        <span>Feedback coverage <i><b style="width:${coveragePct(tr.coverage?.rated_runs||0)}%"></b></i> ${coveragePct(tr.coverage?.rated_runs||0)}%</span></footer>
    </section>`;
    return `<div class="tiles">${tiles}</div>
    ${runtimeHero(d.settings || {})}
    <h2>Retrieval gate</h2>${gateSplit(s)}
    <h2 style="margin-top:26px">Online evaluation</h2>${evals}
    <h2 style="margin-top:26px">Architecture <span class="arch-status"></span></h2>
    <div class="meta" style="margin:0 0 10px">A completed run returns a reply, records a trace, and writes live quality, feedback, and efficiency evidence for this session.</div>
    ${archSVG(d)}
    <h2>Latest turn</h2>${d.turns.length?turnCard(d.turns[0]):'<div class="card empty">no turns yet — talk to Protean first</div>'}`;
  },
  loop(d){
    return d.turns.length
      ? `<div class="loop-intro">Outcome first. Open details only when you need to inspect the run.</div>${d.turns.map(turnCard).join("")}`
      : `<div class="card empty">No turns yet.</div>`;
  },
  memory(d, sub){
    sub = sub || "overview";
    if (sub === "database" || sub.startsWith("database/")){
      const dbSub = sub.split("/").slice(1).join("/") || null;
      return VIEWS.database(d, dbSub, "memory/database");
    }
    const tabs = [["overview","Overview"],["semantic","Semantic",d.facts.length],
      ["episodic","Episodic",d.episodes.length],["skills","Procedural/Skills",d.skills.length],
      ["soul","SOUL"],["consolidation","Consolidation",d.chat_pending]];
    let h = subtabBar("memory", tabs, sub);
    if (sub==="semantic") return h + memSemantic(d);
    if (sub==="episodic") return h + memEpisodic(d);
    if (sub==="skills") return h + memSkills(d);
    if (sub==="soul") return h + memSoul(d);
    if (sub==="consolidation") return h + memConsolidation(d);
    return h + memOverview(d);
  },
  settings(d){
    const st = d.settings || {providers:[]};
    const nativeThinking = st.provider === "yunwu";
    const providerKeys = st.providers.map(p => `<label class="api-key-field" data-provider-key="${esc(p.name)}" style="display:${p.name === st.provider ? "flex" : "none"}"><span>${esc(p.name)} key <span class="meta">(${esc(p.key_env)})</span>
      ${p.key_set ? `<span class="srcpill" style="background:var(--good-soft);color:var(--good)">set ····${esc(p.key_last4)}</span>`
                   : `<span class="srcpill apple">not set</span>`}</span>
      <input type="password" data-key="${esc(p.key_env)}" placeholder="${p.key_set ? "key on file — blank keeps it" : "paste key"}"></label>`).join("");
    let h = runtimeHero(st);
    h += yourModelsCard(st);
    h += `<h2>Provider &amp; keys</h2><div class="card provider-settings">
      <div class="settings-note"><span class="eyebrow">Runtime controls</span><strong>Choose how Protean runs.</strong> Select the provider and models used for each conversation. The Loop LLM handles replies and tool calls; the Gate / summary model manages memory retrieval and consolidation.</div>
      <div class="settings-config">
      <label class="fld config-field provider-field"><span class="config-label"><i>1</i>Provider</span>
        <select id="set-provider" onfocus="markEditing()" onchange="markEditing();updateProviderSettings(this.value)">${st.providers.map(p=>`<option value="${esc(p.name)}" ${p.name===st.provider?"selected":""}>${esc(p.name)}</option>`).join("")}</select></label>
      <label class="fld config-field loop-field"><span class="config-label"><i>2</i>Loop LLM</span>
        <select id="set-model" onfocus="markEditing()"><option value="">loading models…</option></select>
        <span class="thinking-toggle" data-yunwu-thinking style="display:${nativeThinking ? "" : "none"}"><input id="set-loop-thinking" type="checkbox" ${st.loop_thinking ? "checked" : ""} onchange="markEditing()"> Enable Thinking</span></label>
      <label class="fld config-field gate-field"><span class="config-label"><i>3</i>Gate / summary model</span>
        <select id="set-small-model" onfocus="markEditing()"><option value="">loading models…</option></select>
        <span class="thinking-toggle" data-yunwu-thinking style="display:${nativeThinking ? "" : "none"}"><input id="set-small-model-thinking" type="checkbox" ${st.small_model_thinking ? "checked" : ""} onchange="markEditing()"> Enable Thinking</span></label>
      </div>
      <div class="meta model-list-note" data-yunwu-thinking style="display:${nativeThinking ? "" : "none"}">Enable Thinking sends Yunwu's native <code>thinking.type</code> setting as enabled or disabled.</div>
      ${st.base_url?`<div class="meta model-list-note">Custom endpoint active: <code>${esc(st.base_url)}</code> (PROTEAN_BASE_URL${st.custom_key_set?" + PROTEAN_API_KEY":""}). The model list above comes from it.</div>`:""}
      <div class="meta model-list-note" id="model-list-msg"></div>${(setTimeout(() => loadModelList(st.provider),0),"")}
      <div class="api-keys config-field keys-field"><div class="field-title"><span><i>4</i>API keys</span><small>Credentials for the selected provider</small></div>
      ${providerKeys}
      <div class="meta key-note">⚠️: Keys stay in your local <code>.env</code> — never sent back to this page (only a set/not-set status and the last 4 digits). Leave a field blank to keep the current key.</div>
      </div>
      <div style="margin-top:12px"><button class="save" onclick="saveSettings()">Save &amp; switch</button>
        <span class="meta" id="set-msg" style="margin-left:10px"></span></div>
    </div>`;
    return h;
  },
  tools(d, sub){
    const t = d.tools || {catalog:[], mcp:{configured:false,servers:[],live:false}, apple_on:false};
    sub = sub || "available";
    const count = kind => t.catalog.filter(c => c.kind === kind).length;
    const tabs = [["available","Available",t.catalog.length],
      ["function","Function calling",count("function")], ["mcp","MCP",count("mcp")],
      ["cli","CLI",count("cli")], ["results","Results"]];
    let h = subtabBar("tools", tabs, sub);
    if (sub === "results") return h + toolsResults(d);
    if (sub === "mcp") return h + toolsMCP(t);
    return h + toolCatalog(t, sub === "available" ? null : sub);
  },
  database(d, sub, route="database"){
    // The raw persistence layer inside Memory — one SQLite file, real tables,
    // and its FTS5 index. `route` keeps legacy #database links compatible while
    // the dashboard itself uses #memory/database.
    const db = d.db || {tables:[], all_tables:[], fts:[], size:0, path:""};
    const tables = db.tables || [];
    sub = sub || "overview";
    const tabs = [["overview","Overview"],
      ...tables.map(t => [t.name, t.name, t.count]),
      ["query","SQL console"]];
    let h = subtabBar(route, tabs, sub);
    if (sub === "query") return h + dbQueryView();
    if (sub !== "overview"){
      const t = tables.find(x => x.name === sub);
      if (!t) return h + `<div class="card empty">no such table</div>`;
      return h + `<div class="meta" style="margin-bottom:10px">${DB_DESC[t.name]||""}</div>` + dbTable(t);
    }
    const kb = (db.size/1024).toFixed(1);
    h += `<div class="overview-intro"><b>Database is the raw, read-only view of persistent state.</b>
      It exposes the SQLite rows behind facts, episode summaries, chat history, and calendar events, plus the FTS5
      indexes used for keyword retrieval. Use <a class="reveal" onclick="location.hash='memory'">Memory</a>
      to browse the agent's context; use this view to inspect data structure or run a <code>SELECT</code> query.
      <code>SOUL.md</code> and <code>SKILL.md</code> remain filesystem-backed files, not database tables.</div>`;
    h += `<div class="card">
      <div class="u" style="font-family:var(--mono);font-size:12.5px;word-break:break-all">.protean/state.db</div>
      <div class="meta">${kb} KB on disk · SQLite + FTS5 · open it yourself: <code>sqlite3 .protean/state.db</code></div>
      <div class="meta" style="margin-top:8px">${reveal("state.db","reveal state.db in Finder")} &nbsp;·&nbsp; ${reveal("","open the .protean folder")}</div></div>`;
    h += `<h2>Tables — click a tab above, or a row here</h2>`;
    h += table(["table","rows","what it holds"], tables.map(t =>
      `<tr><td><a class="reveal" onclick="location.hash='${route}/${esc(t.name)}'"><code>${esc(t.name)}</code></a></td>
        <td class="meta">${t.count}</td><td class="meta">${DB_DESC[t.name]||""}</td></tr>`));
    h += `<h2>FTS5 — the keyword index</h2><div class="card">The <code>*_fts</code> virtual tables (and their
      <code>*_fts_data</code>/<code>*_fts_idx</code> shadows) make memory searchable by keyword — no embeddings,
      no vector DB. This is the "keyword top-k" the retrieval gate queries.
      <div class="meta" style="margin-top:8px">all ${db.all_tables.length} tables: ${db.all_tables.map(t=>`<code>${esc(t)}</code>`).join(" ")}</div></div>`;
    return h;
  },
  ops(d){
    const s = d.stats;
    const u = d.usage || {calls:0,total_in:0,total_out:0,total_cost:0,by_day:[],by_provider:[]};
    let h = `<div class="tiles">${[
        [money(u.total_cost),"spent · all-time","money"],[u.total_in.toLocaleString(),"tokens in · all-time",""],
        [u.total_out.toLocaleString(),"tokens out · all-time",""],[u.calls.toLocaleString(),"LLM calls",""],
        [secs(s.latency_avg),"avg turn",""],[`${s.tool_errors}`,"tool errors",""],
      ].map(([v,l,c])=>`<div class="tile"><b class="${c}">${v}</b><span>${l}</span></div>`).join("")}</div>`;

    h += `<h2>Spend <span class="meta" style="font-weight:400">· permanent ledger — survives a demo reset</span></h2>`;
    h += `<div class="card"><span class="r">Every LLM call's tokens are logged to
      <code>.protean/usage.jsonl</code> (append-only, never wiped). Dollar cost is estimated from tokens
      × current pricing — the tokens are the ground truth. ${reveal("usage.jsonl","open usage.jsonl")}</span></div>`;
    if ((u.by_provider||[]).length){
      h += table(["provider","LLM calls","tokens in","tokens out","cost (est)"], u.by_provider.map(p =>
        `<tr><td><code>${esc(p.provider)}</code></td><td class="meta">${p.calls}</td>
          <td class="meta">${p.in.toLocaleString()}</td><td class="meta">${p.out.toLocaleString()}</td>
          <td class="meta">${money(p.cost)}</td></tr>`));
    }
    if ((u.by_day||[]).length){
      h += `<h2>Spend per day</h2>`;
      h += table(["day","LLM calls","tokens in","tokens out","cost (est)"], u.by_day.map(r =>
        `<tr><td class="meta">${esc(r.date)}</td><td class="meta">${r.calls}</td>
          <td class="meta">${r.in.toLocaleString()}</td><td class="meta">${r.out.toLocaleString()}</td>
          <td class="meta">${money(r.cost)}</td></tr>`));
    }

    h += `<h2>Retrieval gate — which turns used memory</h2>${gateSplit(s)}`;
    const decided = d.turns.filter(t => t.gate);
    if (decided.length){
      h += `<div class="meta" style="margin:8px 0">The actual decisions (what was skipped vs retrieved), most recent first:</div>`;
      h += table(["turn","decision","why"], decided.slice(0,10).map(t =>
        `<tr><td>${esc((t.user_message||"").slice(0,44))}</td>
          <td><span class="pill ${t.gate.decision==="skip"?"skip":"pass"}">${esc(t.gate.decision)}</span></td>
          <td class="meta">${esc(t.gate.reason||"")}</td></tr>`));
    }

    h += `<h2>Release gate <span class="meta" style="font-weight:400">· the ship/no-ship check</span></h2>`;
    h += `<div class="card"><span class="r">Before you ship a change (new prompt, swapped model, tuned
      retrieval), <code>make gate</code> runs both eval suites: deterministic must pass 100%, the judge must
      clear its threshold. It's manual — you run it — so there's one record per run. The history below grows
      each time you run it.</span></div>`;
    h += d.eval_report ? `<div class="card">
        <span class="pill ${d.eval_report.deterministic}">deterministic · ${d.eval_report.deterministic}</span>
        <span class="pill ${d.eval_report.judge==="pass"?"pass":d.eval_report.judge==="fail"?"fail":"skip"}" style="margin-left:8px">llm-judge · ${d.eval_report.judge}</span>
        <div class="meta">last run ${esc(d.eval_report.ran_at)} — re-run with <code>make gate</code></div></div>`
      : `<div class="card empty">never run yet — run <code>make gate</code> to populate this</div>`;

    if ((d.eval_history||[]).length){
      const cnt = s => s ? `${s.passed||0} pass · ${s.failed||0} fail` : "—";
      h += `<h2>Eval history</h2>`;
      h += table(["when","deterministic","llm-judge","counts"], d.eval_history.map(r =>
        `<tr><td class="meta">${esc((r.ran_at||"").replace("T"," ").slice(0,19))}</td>
         <td><span class="pill ${r.deterministic}">${esc(r.deterministic)}</span></td>
         <td><span class="pill ${r.judge==="pass"?"pass":r.judge==="fail"?"fail":"skip"}">${esc(r.judge)}</span></td>
         <td class="meta">det ${cnt(r.suites&&r.suites.deterministic)} · judge ${cnt(r.suites&&r.suites.judge)}</td></tr>`));
    }

    h += `<h2>Slowest turns</h2>`;
    const slow = [...d.turns].filter(t=>t.latency_ms!=null).sort((a,b)=>b.latency_ms-a.latency_ms).slice(0,6);
    h += table(["turn","latency","cost","tools"], slow.map(t =>
      `<tr><td>${esc((t.user_message||"").slice(0,48))}</td><td class="meta">${secs(t.latency_ms)}</td><td class="meta">${money(t.cost||0)}</td><td class="meta">${(t.tools||[]).map(x=>x.tool).join(", ")||"—"}</td></tr>`));

    h += `<h2>Tracing <span class="meta" style="font-weight:400">· every turn as JSONL, always on</span></h2>`;
    h += `<div class="card"><span class="r">${s.trace_files} trace file(s) in <code>traces/</code>${
      d.trace_file?` (newest: <code>${esc(d.trace_file)}</code>)`:""}. ${reveal("traces","open the traces folder")}.
      A trace is just "what happened, in order" — here are the most recent lines:</span></div>`;
    h += (d.trace_tail||[]).length ? table(["event","detail","when"], d.trace_tail.map(e =>
        `<tr><td><code>${esc(e.type)}</code></td><td class="meta">${esc(String(e.detail).slice(0,60))}</td>
          <td class="meta">${esc((e.ts||"").replace("T"," ").slice(0,19))}</td></tr>`))
      : `<div class="card empty">no trace lines yet — talk to Protean</div>`;
    h += `<div class="meta" style="margin-top:8px">Span waterfalls: <code>make trace</code> + <code>OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4317</code>.</div>`;

    return h;
  },
};
