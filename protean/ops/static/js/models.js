// protean dashboard — settings write (applyModel), model picker, and pinned models.
// Split out of app.js: classic <script>, shared global scope (no build
// step, no modules). Load order + rules: static/README.md.

// The ONE writer to /api/settings (settings form, catalog "use", chat pill all
// funnel through here) so the after-switch reset can't drift. On success it
// releases the edit lock — else the render guard keeps showing the OLD state
// (live bug: "Current:" card stayed on kimi after switching) — clears the stale
// catalog, and re-fetches. Returns the response so callers show their own status.
async function applyModel({provider, model, small_model, loop_thinking, small_model_thinking, keys = {}}){
  const st = (D && D.settings) || {};
  const r = await postJSON("/api/settings", {
    provider, model, small_model, keys,
    loop_thinking: loop_thinking ?? !!st.loop_thinking,
    small_model_thinking: small_model_thinking ?? !!st.small_model_thinking,
  });
  if (!r.error){ editing = false; modelCatalog = null; await refresh(); }
  return r;
}
async function saveSettings(){
  const provider = document.getElementById("set-provider").value;
  const model = document.getElementById("set-model").value.trim();
  const small_model = (document.getElementById("set-small-model")?.value || "").trim();
  const loopThinkingInput = document.getElementById("set-loop-thinking");
  const smallModelThinkingInput = document.getElementById("set-small-model-thinking");
  const keys = {};
  document.querySelectorAll("[data-key]").forEach(i => { if(i.value.trim()) keys[i.dataset.key] = i.value.trim(); });
  document.getElementById("set-msg").textContent = "switching…";
  // Thinking is a Yunwu-only control. When its fields are intentionally not
  // rendered for another provider, leave the stored compatibility settings
  // untouched instead of accidentally overwriting both to false.
  const thinking = provider === "yunwu" && loopThinkingInput && smallModelThinkingInput
    ? {loop_thinking: loopThinkingInput.checked, small_model_thinking: smallModelThinkingInput.checked}
    : {};
  const r = await applyModel({provider, model, small_model, keys, ...thinking});
  document.getElementById("set-msg").textContent = r.error ? ("Error: "+r.error) : "Switched to "+r.provider+" — live now.";
}
function markEditing(){ editing = true; }

// Model picker: fill the two settings selects from the selected provider's
// catalog. Protean's loop needs tool calling, so tool-less models are labelled.
let modelCatalog = null;
async function loadModelList(provider){
  const loop = document.getElementById("set-model");
  const gate = document.getElementById("set-small-model");
  if (!loop || !gate) return;
  loop.innerHTML = `<option value="">loading models…</option>`;
  gate.innerHTML = `<option value="">loading models…</option>`;
  if (modelCatalog === null){
    try { modelCatalog = await (await fetch("/api/models?provider=" + encodeURIComponent(provider))).json(); }
    catch(e){ modelCatalog = {models:[], listed:false}; }
  } else if (modelCatalog.provider !== provider) {
    try { modelCatalog = await (await fetch("/api/models?provider=" + encodeURIComponent(provider))).json(); }
    catch(e){ modelCatalog = {models:[], listed:false, provider}; }
  }
  // A user can switch providers before an earlier catalog request finishes.
  // Do not let that slower response replace the newer provider's selectors.
  if (document.getElementById("set-provider")?.value !== provider) return;
  const ms = modelCatalog.models || [];
  const st = (D && D.settings) || {};
  const main = provider === st.provider ? st.model : modelCatalog.model;
  const small = provider === st.provider ? st.small_model : modelCatalog.small_model;
  const modelOptions = (selected) => {
    const items = ms.some(m => m.id === selected) ? ms : [{id:selected}, ...ms];
    return items.filter(m => m.id).map(m => {
    const price = m.free ? "free" : (m.price_out != null ? `$${m.price_in}/$${m.price_out} per M` : "");
    const tags = [price, m.tools === false ? "chat-only" : "", m.reasoning ? "reasoning" : "",
                  m.context ? Math.round(m.context/1000) + "k ctx" : ""].filter(Boolean).join(" · ");
      return `<option value="${esc(m.id)}" ${m.id === selected ? "selected" : ""}>${esc(m.id)}${tags ? " — " + esc(tags) : ""}</option>`;
    }).join("");
  };
  loop.innerHTML = modelOptions(main);
  gate.innerHTML = modelOptions(small);
  const msg = document.getElementById("model-list-msg");
  if (!msg) return;
  if (modelCatalog.listed){
    const free = ms.filter(m=>m.free), freeTools = free.filter(m=>m.tools);
    msg.textContent = `${ms.length} models on ${modelCatalog.endpoint}` +
      (free.length ? ` · ${free.length} free, ${freeTools.length} of those tool-capable (Protean needs tool calling)` : "") +
      ` · choose a Loop LLM and Gate model above`;
  } else {
    msg.textContent = modelCatalog.error ? `model list unavailable: ${modelCatalog.error}` : "";
  }
}

function updateProviderSettings(provider){
  document.querySelectorAll("[data-provider-key]").forEach(field => {
    field.style.display = field.dataset.providerKey === provider ? "flex" : "none";
  });
  // The Settings view stays mounted while the provider select changes, so
  // toggle Yunwu-only controls here instead of waiting for a full re-render.
  document.querySelectorAll("[data-yunwu-thinking]").forEach(field => {
    field.style.display = provider === "yunwu" ? "" : "none";
  });
  loadModelList(provider);
}

// "Your models" — the curated shortlist the chat pill shows, spanning every
// provider. The first pinned model per provider is that provider's default
// (used when you switch to it). pin/unpin/default all POST /api/pin.
function yourModelsCard(st){
  const pinned = st.pinned || [];
  const providers = (st.providers || []).map(p => p.name);
  const rows = pinned.map(p => `
    <div class="pinrow ${(p.provider===st.provider && p.model===st.model)?"on":""}">
      <span class="mm-prov">${esc(p.provider)}</span>
      <code style="flex:1;word-break:break-all">${esc(p.model)}</code>
      ${p.default ? `<span class="srcpill" title="this provider's default model">default</span>`
                  : `<a class="reveal" onclick="pinModel('${esc(p.provider)}','${esc(p.model)}','default')" title="make this ${esc(p.provider)}'s default">make default</a>`}
      <a class="reveal" onclick="pinModel('${esc(p.provider)}','${esc(p.model)}','unpin')" title="remove from your list">remove</a>
    </div>`).join("") || `<div class="meta">No models pinned yet — add one below.</div>`;
  // The add row is self-contained: pick any provider, choose a catalog model,
  // then add it to the Chat switcher. The model selector stays disabled while
  // its catalog is loading, so a slow earlier request cannot close/replace an
  // open dropdown after the user chooses a different provider.
  const provOpts = providers.map(n => `<option value="${esc(n)}" ${n===st.provider?"selected":""}>${esc(n)}</option>`).join("");
  // Populate the model <select> for the initially-selected provider once the
  // card is in the DOM (a fresh fetch of that provider's catalog).
  setTimeout(() => loadAddModels(st.provider), 0);
  return `<h2>Your models <span class="meta" style="font-weight:400">— chat switcher shortcuts</span></h2>
    <div class="card">
      <div class="settings-note">Only controls the models shown in Chat's switcher. It does not change the Agent's active Provider or LLM until you select one there.</div>
      ${rows}
      <div class="addmodel">
        <select id="add-prov" onfocus="markEditing()" onchange="markEditing();loadAddModels(this.value)">${provOpts}</select>
        <select id="add-model" disabled onchange="markEditing();setPinnedModelReady()"><option value="">loading models…</option></select>
        <button class="save" id="add-model-btn" disabled onclick="addPinnedModel()">Add to Chat</button>
      </div>
      <div class="meta" style="margin-top:6px" id="add-msg">Pick a provider, choose a model, then Add.</div>
    </div>`;
}

// Fill the add-row model <select> with a provider's catalog (any provider, not
// just the active one — the backend takes a ?provider= override).
let addModelsRequest = 0;
async function loadAddModels(provider){
  const sel = document.getElementById("add-model");
  const msg = document.getElementById("add-msg");
  if (!sel) return;
  const request = ++addModelsRequest;
  sel.innerHTML = `<option value="">loading ${esc(provider)} models…</option>`;
  sel.disabled = true;
  const add = document.getElementById("add-model-btn");
  if (add) add.disabled = true;
  if (msg) msg.textContent = `Loading ${provider} models…`;
  let data;
  try {
    const r = await fetch("/api/models?provider=" + encodeURIComponent(provider));
    if (!r.ok) throw new Error(`catalog request failed (${r.status})`);
    data = await r.json();
  } catch(e){
    if (request !== addModelsRequest || document.getElementById("add-prov")?.value !== provider) return;
    sel.innerHTML = `<option value="">couldn't load — pick another provider</option>`;
    if (msg) msg.textContent = `Couldn't load ${provider}'s model catalog. Try again or select another provider.`;
    return;
  }
  // Ignore a late response from a previously selected provider. Without this
  // guard, its DOM write closes the newer native <select> popup and makes a
  // model click look like it did nothing.
  if (request !== addModelsRequest || document.getElementById("add-prov")?.value !== provider) return;
  const ms = data.models || [];
  sel.innerHTML = `<option value="">choose a model…</option>` + ms.map(m => {
    const meta = [m.free ? "free" : (m.price_out != null ? `$${m.price_in}/$${m.price_out}` : ""),
                  m.context ? Math.round(m.context/1000) + "k" : ""].filter(Boolean).join(" · ");
    return `<option value="${esc(m.id)}">${esc(m.id)}${meta ? "  ("+esc(meta)+")" : ""}</option>`;
  }).join("");
  sel.disabled = !ms.length;
  if (msg) msg.innerHTML = data.listed
    ? `${ms.length} models on <b>${esc(provider)}</b>. Choose one, then use Add to Chat.`
    : data.error
      ? `Couldn't list <b>${esc(provider)}</b>: <span style="color:var(--bad)">${esc(data.error)}</span> — showing its defaults only.`
      : `No live catalog for <b>${esc(provider)}</b> (only its defaults shown). Set its API key to list more.`;
}

function setPinnedModelReady(){
  const model = document.getElementById("add-model")?.value;
  const add = document.getElementById("add-model-btn");
  if (add) add.disabled = !model;
  const msg = document.getElementById("add-msg");
  if (msg && model) msg.textContent = `Ready to add ${model} to Chat's switcher.`;
}

async function addPinnedModel(){
  const provider = document.getElementById("add-prov")?.value;
  const model = document.getElementById("add-model")?.value;
  const msg = document.getElementById("add-msg");
  if (!provider || !model) {
    if (msg) msg.textContent = "Choose a provider and model first.";
    return;
  }
  if (msg) msg.textContent = `Adding ${model} to Chat…`;
  const r = await pinModel(provider, model, "pin");   // refreshes; the row appears in the list
  const refreshedMsg = document.getElementById("add-msg");
  if (r?.error && refreshedMsg) refreshedMsg.textContent = `Couldn't add model: ${r.error}`;
  if (!r?.error && refreshedMsg) refreshedMsg.textContent = `${model} is now available in Chat's switcher.`;
}

async function pinModel(provider, model, action){
  const r = await postJSON("/api/pin", {provider, model, action});
  if (!r.error){ editing = false; await refresh(); }
  return r;
}
