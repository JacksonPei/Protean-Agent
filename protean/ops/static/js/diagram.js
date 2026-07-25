// protean dashboard — the architecture SVG (archSVG, byte-frozen) + its live animation.
// Split out of app.js: classic <script>, shared global scope (no build
// step, no modules). Load order + rules: static/README.md.

// --- Architecture: a calm live SVG that mirrors the whiteboard's structure
// (Harness wraps the ephemeral run · Loop is a cycle · memory feeds up through
// the gate). Deliberately few arrows + lots of
// air — the detail lives in each tab. Every node is live and clickable.
// DO NOT rewrite this chart. The data-node/data-edge ids each box emits drive
// the live animation via the STAGE map below — keep the two in sync.
function archSVGLegacy(d){
  const s = d.stats;
  const trajectory = d.trajectory || {};
  const coverage = trajectory.coverage || {};
  const lq = trajectory.llm_quality || {}, ux = trajectory.user_experience || {}, se = trajectory.system_efficiency || {};
  const latestTools = [...new Set((d.turns?.[0]?.tools || []).map(t => t.tool).filter(Boolean))];
  const toolLabel = latestTools.length ? latestTools : ["no tool used"];
  // Keep the top-row cards compact. SVG has no automatic text reflow, so this
  // estimates each label's width and sizes the containing card around it.
  const textWidth = (text, fontSize) => Math.ceil([...text].reduce((width, char) =>
    width + fontSize * (/\s/.test(char) ? 0.32 : /[ilI.,:]/.test(char) ? 0.3 : /[MW]/.test(char) ? 0.82 : 0.56), 0));
  const cardWidth = (title, lines = []) => Math.max(
    textWidth(title, 14), ...lines.map(line => textWidth(line, 11.5))
  ) + 28;
  const inputLabel = ["different gateways", "cli · web"];
  const inputWidth = cardWidth("Input", inputLabel);
  const wmWidth = cardWidth("Working memory", ["system prompt"]);
  const llmWidth = cardWidth("LLM-based Agent", ["reason"]);
  const toolWidth = cardWidth("Tools", toolLabel);
  const replyWidth = cardWidth("Reply");
  const inputX = 32, inputY = 68, inputHeight = 56;
  const wmX = inputX + inputWidth + 20, wmY = 73, wmHeight = 46;
  const loopX = wmX + wmWidth + 20, loopY = 56;
  const loopInnerWidth = Math.max(llmWidth, toolWidth);
  const loopWidth = loopInnerWidth + 20;
  const llmX = loopX + 10, llmY = 70, llmHeight = 46;
  const toolX = llmX, toolY = 132;
  const toolHeight = 46 + (toolLabel.length - 1) * 13;
  const loopHeight = toolY - loopY + toolHeight + 10;
  const replyX = loopX + loopWidth + 14, replyY = 70, replyHeight = 36;
  const proceduralLabel = `how to act · SKILL.md · ${d.skills.length} skill(s)`;
  const semanticLabel = `durable facts · ${d.facts.length} facts`;
  const episodicLabel = `${d.episodes.length} episodes`;
  const memoryCardY = 432, memoryCardHeight = 46;
  const proceduralX = 44, proceduralWidth = cardWidth("Procedural", [proceduralLabel]);
  const semanticX = proceduralX + proceduralWidth + 20;
  const semanticWidth = cardWidth("Semantic · FTS5", [semanticLabel]);
  const episodicX = semanticX + semanticWidth + 20;
  const episodicWidth = cardWidth("Episodic", [episodicLabel]);
  const memoryGroupX = 28, memoryGroupY = 414;
  const memoryGroupWidth = episodicX + episodicWidth - memoryGroupX + 16;
  const memoryGroupHeight = memoryCardY + memoryCardHeight - memoryGroupY + 12;
  const consolidationTitle = `Consolidation · every ${d.consolidate_every} exchanges`;
  const consolidationLabel = `${d.chat_pending}/${d.consolidate_every * 2} queued → distilled into facts`;
  const consolidationX = 44, consolidationY = memoryGroupY + memoryGroupHeight + 24;
  const consolidationWidth = cardWidth(consolidationTitle, [consolidationLabel]);
  const consolidationHeight = 46;
  const saveLaneX = Math.max(650, memoryGroupX + memoryGroupWidth + 24);
  const topRowEnd = replyX + replyWidth;
  const opsX = Math.max(topRowEnd + 44, memoryGroupX + memoryGroupWidth + 54);
  const opsWidth = 246;
  const diagramWidth = Math.max(700, opsX + opsWidth + 24, saveLaneX + 16);
  const box = (x,y,w,h,title,sub,view,cls="",nid="") => {
    const lines = Array.isArray(sub) ? sub : (sub ? [sub] : []);
    const contentWidth = Math.max(textWidth(title, 14), ...lines.map(line => textWidth(line, 11.5)));
    const textX = x + (w - contentWidth) / 2;
    return `<g class="node ${cls}" ${nid?`data-node="${nid}"`:""} ${view?`onclick="location.hash='${view}'"`:""}>
       <rect class="bx" x="${x}" y="${y}" width="${w}" height="${h}" rx="9"/>
       <text class="nt" x="${textX}" y="${y+20}">${title}</text>
       ${Array.isArray(sub)
         ? `<text class="ns" x="${textX}" y="${y+37}">${sub.map((line, i) => `<tspan x="${textX}" dy="${i ? 13 : 0}">${line}</tspan>`).join("")}</text>`
         : sub?`<text class="ns" x="${textX}" y="${y+37}">${sub}</text>`:""}
     </g>`;
  };
  const lbl = (x,y,t) => `<text class="grp" x="${x}" y="${y}">${t}</text>`;
  const flow = (d2,cls="",eid="") => `<path class="flow ${cls}" ${eid?`data-edge="${eid}"`:""} d="${d2}"/>`;
  const flowLbl = (x,y,t,anchor="start") => `<text class="fl" x="${x}" y="${y}" text-anchor="${anchor}">${t}</text>`;

  return `<div style="overflow-x:auto"><svg viewBox="0 -10 ${diagramWidth} 674" class="arch" role="img">
    <defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" class="head"/></marker></defs>

    <!-- HARNESS container: everything runs on your laptop. -->
    <rect class="container" x="12" y="20" width="${diagramWidth - 24}" height="628" rx="16"/>
    ${lbl(16,4,"HARNESS — runs on your laptop · the turn inside is ephemeral")}

    <!-- the turn: gateway → working memory → loop → reply -->
    ${box(inputX,inputY,inputWidth,inputHeight,"Input",inputLabel,"gateway","","gateway")}
    ${flow(`M${inputX + inputWidth} 96 L${wmX} 96`,"","e-gw-wm")}
    ${box(wmX,wmY,wmWidth,wmHeight,"Working memory","system prompt","","static","wm")}

    <rect class="loopbox" x="${loopX}" y="${loopY}" width="${loopWidth}" height="${loopHeight}" rx="12"/>
    ${lbl(loopX + 12,48,"RUNNING LOOP")}
    ${box(llmX,llmY,llmWidth,llmHeight,"LLM-based Agent","reason","loop","","llm")}
    ${box(toolX,toolY,toolWidth,toolHeight,"Tools",toolLabel,"tools","","tools")}
    ${flow(`M${toolX + toolWidth / 2 - 10} ${llmY + llmHeight} L${toolX + toolWidth / 2 - 10} ${toolY}`)}${flow(`M${toolX + toolWidth / 2 + 10} ${toolY} L${toolX + toolWidth / 2 + 10} ${llmY + llmHeight}`)}
    ${flowLbl(llmX + loopInnerWidth - 30,toolY - 5,"act")}
    ${flow(`M${wmX + wmWidth} 96 L${llmX} 96`,"","e-wm-loop")}
    ${flow(`M${llmX + llmWidth} ${llmY + llmHeight / 2} L${replyX} ${replyY + replyHeight / 2}`)}${flowLbl((llmX + llmWidth + replyX) / 2,64,"reply","middle")}
    ${box(replyX,replyY,replyWidth,replyHeight,"Reply","","loop","","reply")}
    <!-- The gateway is the door IN and OUT: the reply leaves through the same
         gateway it arrived at (the CLI prints it; the dashboard streams it). -->
    <path class="flow" data-edge="e-reply-gw" d="M${replyX + replyWidth / 2} ${replyY} C${replyX + replyWidth / 2} 40 ${replyX + replyWidth / 2 - 15} 34 ${replyX + replyWidth / 2 - 45} 34 L130 34 C104 34 96 44 96 ${inputY}" marker-end="url(#arr)"/>
    ${flowLbl((replyX + inputX) / 2,28,"reply returns via its input gateway","middle")}
    <!-- every turn is saved for consolidation: down a clear right lane,
         then left into the consolidation box -->
    <path class="flow dash" data-edge="e-reply-save" d="M${replyX + replyWidth / 2} ${replyY + replyHeight} C${replyX + replyWidth / 2 + 10} ${replyY + replyHeight + 25} ${saveLaneX} 200 ${saveLaneX} ${consolidationY + consolidationHeight / 2} L${consolidationX + consolidationWidth} ${consolidationY + consolidationHeight / 2}" marker-end="url(#arr)"/>
    ${flowLbl(saveLaneX + 8,214,"save chats",'start')}

    <!-- ONLINE EVALUATION: every real turn is observed after its reply.  It is
         deliberately separate from the fixed tests/benchmarks release lane. -->
    <rect class="memgroup" x="${opsX - 14}" y="48" width="${opsWidth + 28}" height="500" rx="12"/>
    ${lbl(opsX,40,"ONLINE EVALUATION — real trajectories")}
    ${box(opsX,70,opsWidth,46,"Trace / run record",`${coverage.evaluated_runs || 0} evaluated run(s)`,"","","trajectory")}
    ${flow(`M${replyX + replyWidth} ${replyY + replyHeight / 2} L${opsX} 93`,"dash","e-reply-eval")}
    ${flowLbl(opsX - 18,82,"after reply",'end')}
    ${box(opsX,140,opsWidth,54,"LLM quality",[`hallucination ${lq.hallucination_rate == null ? "—" : lq.hallucination_rate + "%"}`,"tool routing accuracy"],"","","eval-llm")}
    ${flow(`M${opsX + opsWidth / 2} 116 L${opsX + opsWidth / 2} 140`,"","e-eval-llm")}
    ${box(opsX,216,opsWidth,54,"User experience",[`CSAT ${ux.csat_avg == null ? "—" : ux.csat_avg + "/5"}`,"optional user feedback"],"","","eval-ux")}
    ${flow(`M${opsX + opsWidth / 2} 194 L${opsX + opsWidth / 2} 216`,"","e-eval-ux")}
    ${box(opsX,292,opsWidth,54,"System efficiency",[`TTFT ${se.ttft_p50_ms == null ? "—" : (se.ttft_p50_ms / 1000).toFixed(2) + "s"}`,"tokens · errors · iterations"],"","","eval-system")}
    ${flow(`M${opsX + opsWidth / 2} 270 L${opsX + opsWidth / 2} 292`,"","e-eval-system")}
    ${box(opsX,382,opsWidth,54,"Tests & benchmarks","fixed cases · regression","","static","benchmarks")}
    ${box(opsX,458,opsWidth,46,"Release gate","tests pass · judge threshold","","static","release")}
    ${flow(`M${opsX + opsWidth / 2} 436 L${opsX + opsWidth / 2} 458`,"dash","e-benchmark-release")}

    <!-- retrieval gate feeding working memory (the hero) -->
    <path class="gate node" data-node="gate" onclick="location.hash='memory/overview'" d="M${wmX + wmWidth / 2} 250 L${wmX + wmWidth / 2 + 76} 296 L${wmX + wmWidth / 2} 342 L${wmX + wmWidth / 2 - 76} 296 Z"/>
    <text class="nt" x="${wmX + wmWidth / 2}" y="292" text-anchor="middle" style="pointer-events:none">Retrieval gate</text>
    <text class="ns" x="${wmX + wmWidth / 2}" y="310" text-anchor="middle" style="pointer-events:none">${s.gate_skips} skip · ${s.gate_retrieves} retrieve</text>
    ${flow(`M${wmX + wmWidth / 2} 250 L${wmX + wmWidth / 2} ${wmY + wmHeight}`,"dash","e-gate-wm")}${flowLbl(wmX + wmWidth / 2 + 10,196,"only if needed")}

    <!-- MEMORY: grouped section with a direct link from the gate to each pillar -->
    ${lbl(40,404,"MEMORY")}
    <rect class="memgroup" x="${memoryGroupX}" y="${memoryGroupY}" width="${memoryGroupWidth}" height="${memoryGroupHeight}" rx="12"/>
    ${flow(`M${proceduralX + proceduralWidth / 2} ${memoryCardY} L${wmX + wmWidth / 2 - 18} 336`,"dash","e-gate-proc")}
    ${flow(`M${semanticX + semanticWidth / 2} ${memoryCardY} L${wmX + wmWidth / 2 + 8} 344`,"dash","e-gate-sem")}
    ${flow(`M${episodicX + episodicWidth / 2} ${memoryCardY} L${wmX + wmWidth / 2 + 22} 338`,"dash","e-gate-epi")}
    ${flowLbl(356,392,"the gate reads all three",'middle')}
    ${box(proceduralX,memoryCardY,proceduralWidth,memoryCardHeight,"Procedural",proceduralLabel,"memory/skills","","procedural")}
    ${box(semanticX,memoryCardY,semanticWidth,memoryCardHeight,"Semantic · FTS5",semanticLabel,"memory/semantic","","semantic")}
    ${box(episodicX,memoryCardY,episodicWidth,memoryCardHeight,"Episodic",episodicLabel,"memory/episodic","","episodic")}

    <!-- consolidation writes back into memory -->
    ${box(consolidationX,consolidationY,consolidationWidth,consolidationHeight,consolidationTitle,consolidationLabel,"memory/consolidation","","consolidation")}
    ${flow(`M${semanticX + semanticWidth / 2} ${consolidationY} L${semanticX + semanticWidth / 2} ${memoryCardY + memoryCardHeight}`,"","e-consol-sem")}${flowLbl(semanticX + semanticWidth / 2 + 10,consolidationY - 10,"distill")}

  </svg></div>`;
}

// --- Architecture: compact live map for one real agent session.  The ids
// emitted below are consumed by STAGE, so the SVG remains animatable.
function archSVG(d){
  const s = d.stats || {};
  const tr = d.trajectory || {}, coverage = tr.coverage || {};
  const lq = tr.llm_quality || {}, ux = tr.user_experience || {}, se = tr.system_efficiency || {};
  const shorten = text => text.length > 26 ? `${text.slice(0, 23)}…` : text;
  const toolNames = [...new Set((d.turns?.[0]?.tools || []).map(t => t.tool).filter(Boolean))];
  const toolLines = toolNames.length > 2
    ? [shorten(toolNames[0]), `+${toolNames.length - 1} more tools`]
    : toolNames.map(shorten);
  if (!toolLines.length) toolLines.push("no tool used");
  const box = (x,y,w,h,title,sub,view="",cls="",nid="") => {
    const lines = Array.isArray(sub) ? sub : (sub ? [sub] : []);
    const cx = x + w / 2;
    const titleY = lines.length ? y + 20 : y + h / 2 + 5;
    return `<g class="node ${cls}" ${nid?`data-node="${nid}"`:""} ${view?`onclick="location.hash='${view}'"`:""}>
      <rect class="bx" x="${x}" y="${y}" width="${w}" height="${h}" rx="9"/>
      <text class="nt" x="${cx}" y="${titleY}" text-anchor="middle">${title}</text>
      ${lines.length ? `<text class="ns" x="${cx}" y="${y+37}" text-anchor="middle">${lines.map((line, i) => `<tspan x="${cx}" dy="${i ? 13 : 0}">${line}</tspan>`).join("")}</text>` : ""}
    </g>`;
  };
  const label = (x,y,text) => `<text class="grp" x="${x}" y="${y}">${text}</text>`;
  const flow = (path, cls="", id="") => `<path class="flow ${cls}" ${id?`data-edge="${id}"`:""} d="${path}"/>`;
  const flowLabel = (x,y,text,anchor="start") => `<text class="fl" x="${x}" y="${y}" text-anchor="${anchor}">${text}</text>`;

  return `<div style="overflow-x:auto"><svg viewBox="0 0 1130 560" class="arch" role="img" aria-label="Protean agent architecture">
    <defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" class="head"/></marker></defs>
    <rect class="container" x="8" y="8" width="1114" height="534" rx="16"/>
    ${label(18,18,"HARNESS · LOCAL EXECUTION")}

    ${label(34,68,"TURN PATH")}
    ${box(36,82,150,60,"Input","CLI · web gateways","gateway","gateway","gateway")}
    ${flow("M186 112 L212 112","","e-gw-wm")}
    ${box(212,82,175,60,"Working memory","","","working","wm")}
    ${flow("M387 112 L432 112","","e-wm-loop")}
    <rect class="loopbox" x="415" y="64" width="245" height="165" rx="14"/>
    ${label(430,56,"AGENT LOOP")}
    ${box(432,88,210,55,"LLM-based Agent","reason · choose action","loop","agent","llm")}
    ${box(432,158,210,55,"Tools",toolLines,"tools","tools","tools")}
    ${flow("M520 143 L520 158")}${flow("M552 158 L552 143")}${flowLabel(570,154,"act")}
    ${flow("M642 115 L688 115")}
    ${box(688,92,95,44,"Reply","","loop","reply","reply")}
    <path class="flow" data-edge="e-reply-gw" d="M735 92 C735 48 676 44 618 44 L108 44 C76 44 62 58 62 82"/>
    ${flowLabel(402,38,"reply returns through the same gateway","middle")}

    <rect class="evalpanel" x="810" y="54" width="295" height="330" rx="14"/>
    ${label(826,46,"ONLINE EVALUATION · REAL TRAJECTORIES")}
    ${flow("M783 114 L830 108","dash","e-reply-eval")}${flowLabel(805,70,"after reply","middle")}
    ${box(830,84,255,48,"Trace / run record",`${coverage.evaluated_runs || 0} run(s) in this session`,"","trajectory","trajectory")}
    ${flow("M957 132 L957 150","","e-eval-llm")}
    ${box(830,150,255,60,"LLM quality",[`hallucination ${lq.hallucination_rate == null ? "—" : lq.hallucination_rate + "%"}`,"tool routing accuracy"],"","eval","eval-llm")}
    ${flow("M957 210 L957 224","","e-eval-ux")}
    ${box(830,224,255,60,"User experience",[`CSAT ${ux.csat_avg == null ? "—" : ux.csat_avg + "/5"}`,"submitted user ratings"],"","eval","eval-ux")}
    ${flow("M957 284 L957 298","","e-eval-system")}
    ${box(830,298,255,60,"System efficiency",[`TTFT ${se.ttft_p50_ms == null ? "—" : (se.ttft_p50_ms / 1000).toFixed(2) + "s"}`,"tokens · errors · iterations"],"","eval","eval-system")}

    <path class="gate node" data-node="gate" onclick="location.hash='memory/overview'" d="M300 220 L380 270 L300 320 L220 270 Z"/>
    <text class="nt" x="300" y="267" text-anchor="middle" style="pointer-events:none">Retrieval gate</text>
    <text class="ns" x="300" y="285" text-anchor="middle" style="pointer-events:none">${s.gate_skips || 0} skip · ${s.gate_retrieves || 0} retrieve</text>
    ${flow("M300 220 L300 142","dash","e-gate-wm")}${flowLabel(316,184,"only if needed")}
    ${label(42,342,"MEMORY · DURABLE CONTEXT")}
    <rect class="memorypanel" x="36" y="350" width="620" height="86" rx="14"/>
    ${flow("M260 295 L141 374","dash","e-gate-proc")}
    ${flow("M300 320 L336 374","dash","e-gate-sem")}
    ${flow("M340 295 L522 374","dash","e-gate-epi")}
    ${flowLabel(470,344,"the gate reads all three","middle")}
    ${box(56,374,170,46,"Procedural",`SKILL.md · ${d.skills.length} skill(s)`,"memory/skills","memory","procedural")}
    ${box(244,374,185,46,"Semantic · FTS5",`${d.facts.length} durable facts`,"memory/semantic","memory","semantic")}
    ${box(447,374,150,46,"Episodic · FTS5",`${d.episodes.length} episodes`,"memory/episodic","memory","episodic")}

    ${box(56,466,340,52,`Consolidation · every ${d.consolidate_every} exchanges`,`${d.chat_pending}/${d.consolidate_every * 2} queued → durable memory`,"memory/consolidation","consolidation","consolidation")}
    ${flow("M735 136 C735 252 790 366 790 492 L396 492","dash","e-reply-save")}${flowLabel(780,410,"save chats","end")}
    ${flow("M226 466 L226 442 L522 442","nohead")}
    ${flow("M336 442 L336 420","","e-consol-sem")}
    ${flow("M522 442 L522 420","","e-consol-epi")}
    ${flowLabel(246,456,"distill")}
  </svg></div>`;
}

// ---- Live harness animation: light up the diagram as a turn flows through,
// driven by the trace stream so ANY gateway (browser, phone, CLI) triggers it.
// The node/edge ids below MUST match the data-node="…"/data-edge="…" ids that
// archSVG emits above — change one, change the other (that's why both live in
// this file). test_static_assets.py won't catch a mismatch here; the animation
// just silently stops lighting a box.
const STAGE = {
  turn_start:    {nodes:["gateway","wm"],            edges:["e-gw-wm"],                 label:"message in"},
  gate:          {nodes:["gate"],                    edges:["e-gate-wm"],               label:"retrieval gate"},
  llm:           {nodes:["llm"],                     edges:["e-wm-loop"],               label:"agent reasons"},
  tool:          {nodes:["tools"],                   edges:[],                          label:"tool runs"},
  turn_end:      {nodes:["reply","trajectory"],       edges:["e-reply-save","e-reply-eval"], label:"reply → evaluate"},
  consolidation: {nodes:["consolidation","semantic","episodic"],edges:["e-consol-sem","e-consol-epi"], label:"consolidating memory"},
};
let evCursor = null, evQueue = [], playing = false, animating = false;

function hot(sel, cls, ms){
  document.querySelectorAll(sel).forEach(el => {   // every diagram copy lights up
    el.classList.add(cls);
    setTimeout(()=>el.classList.remove(cls), ms);
  });
}
function animateStage(ev){
  const spec = STAGE[ev.type];
  if (!spec || !document.querySelector(".arch")) return;
  document.querySelectorAll(".arch-status").forEach(st => st.innerHTML = `<span class="live-dot"></span>${spec.label}`);
  spec.nodes.forEach(n => hot(`[data-node="${n}"]`, "hot", 1000));
  spec.edges.forEach(e => hot(`[data-edge="${e}"]`, "live", 1000));
  if (ev.type==="gate" && ev.decision==="retrieve"){
    ["procedural","semantic","episodic"].forEach(n => hot(`[data-node="${n}"]`,"hot",1000));
    ["e-gate-proc","e-gate-sem","e-gate-epi"].forEach(e => hot(`[data-edge="${e}"]`,"live",1000));
  }
}
function playNext(){
  if (!evQueue.length){ playing=false; animating=false;
    document.querySelectorAll(".arch-status").forEach(st => st.innerHTML=""); return; }
  playing = true; animating = true;
  animateStage(evQueue.shift());
  setTimeout(playNext, 620);   // stagger so stages light up in sequence
}
async function pollEvents(){
  try{
    const r = await (await fetch("/api/events" + (evCursor==null?"":"?cursor="+evCursor))).json();
    if (evCursor != null && r.events.length){
      evQueue.push(...r.events);
      if (!playing) playNext();
    }
    evCursor = r.cursor;
  } catch(e){ /* server busy */ }
}
