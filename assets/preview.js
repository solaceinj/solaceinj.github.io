(async () => {
  "use strict";

  const key = "solace.website.preview.v2";
  const types = ["bool", "int", "float", "string", "log"];
  const limits = { rows: 100, presets: 12, text: 65536 };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const defaults = { ...browserDefaults, snow: false, wallpaper: "", wallpaper_name: "", external_enabled: true, motion: !reduced.matches };
  let state = { rows: [], presets: [], globals: [], preferences: defaults, external: {}, revision: 1 };
  let library = [];
  let community = [];
  let externalData;
  const logs = [];
  let logId = 0;

  function parseRows(content) {
    if (typeof content !== "string" || content.length > limits.text) throw new Error("JSON must be smaller than 64 KB");
    const data = JSON.parse(content);
    if (!data || typeof data !== "object") throw new Error("Enter a JSON object or an array of FFlags");
    const entries = Array.isArray(data) ? data : Object.entries(data).map(([name, value]) => ({ name, value }));
    if (entries.length > limits.rows) throw new Error("The preview holds up to 100 FFlags");
    const names = new Set();
    return entries.map((item, idx) => {
      const name = typeof item?.name === "string" ? item.name.trim() : "";
      if (!/^[A-Za-z][A-Za-z0-9_]{0,159}$/.test(name)) throw new Error("Use a valid FFlag name up to 160 characters");
      if (!["string", "boolean", "number"].includes(typeof item.value) || typeof item.value === "number" && !Number.isFinite(item.value)) throw new Error("Values must be text, numbers, or booleans");
      const value = String(item.value).trim();
      if (!value || value.length > 512) throw new Error("Values must contain 1 to 512 characters");
      const prefix = name.match(/^(D?FFlag|D?FInt|D?FString|D?FLog)/)?.[0] || "";
      const type = prefix.includes("Flag") || ["true", "false"].includes(value) ? "bool" : prefix.includes("Int") || /^-?\d+$/.test(value) ? "int" : prefix.includes("Log") ? "log" : Number.isFinite(Number(value)) ? "float" : "string";
      const duplicate = names.has(name.toLowerCase());
      names.add(name.toLowerCase());
      return { id: `flag-${idx}-${name}`, name, prefix, suffix: name.slice(prefix.length), value, type: types.includes(item.type) ? item.type : type, enabled: item.enabled !== false, duplicate, missing: false, needs_type: false };
    });
  }

  function persist() {
    try { localStorage.setItem(key, JSON.stringify(state)); return true; }
    catch { toast("Changes kept for this visit. Browser storage is unavailable.", true); return false; }
  }

  function commit(message = "") {
    state.revision++;
    const stored = persist();
    if (message) {
      logs.push({ id: ++logId, time: new Date().toLocaleTimeString("en-GB"), text: message, level: "info" });
      if (logs.length > 100) logs.shift();
    }
    return { ok: true, stored };
  }

  function dataResult(rows) { return { ok: true, rows }; }

  function replaceRows(rows) {
    state.rows = rows;
    return commit("Preview FFlags updated");
  }

  function mergeRows(rows) {
    const merged = new Map(state.rows.map((row) => [row.name, row]));
    rows.forEach((row) => merged.set(row.name, row));
    if (merged.size > limits.rows) throw new Error("The preview holds up to 100 FFlags");
    return replaceRows(parseRows(JSON.stringify([...merged.values()])));
  }

  function updateRow(id, patch) {
    const idx = state.rows.findIndex((row) => row.id === id);
    if (idx < 0) throw new Error("FFlag no longer exists");
    const rows = state.rows.map((row, rowIdx) => rowIdx === idx ? { ...row, ...patch } : row);
    return replaceRows(parseRows(JSON.stringify(rows)));
  }

  function preset(item, builtin) {
    const flags = item.flags || Object.fromEntries((item.rows || []).map((row) => [row.name, row.value]));
    return { ...item, builtin, flags, controls: item.controls || {}, rows: parseRows(JSON.stringify(flags)) };
  }

  function globalResult() {
    return { ok: true, items: state.globals, owners: ["UserGameSettings"], types: ["bool", "int", "float", "string", "token"], path: "Browser preview", exists: true, error: "" };
  }

  function notify(type) { parent.postMessage({ type }, location.origin); }

  function download(name, text, mime = "application/json") {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true, name };
  }

  function chooseFile(accept = ".json", max = limits.text) {
    return new Promise((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = accept;
      input.hidden = true;
      document.body.append(input);
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        input.remove();
        window.removeEventListener("focus", onFocus);
        resolve(value);
      };
      const onFocus = () => setTimeout(() => { if (!input.files?.length) finish({ cancelled: true }); }, 350);
      input.addEventListener("cancel", () => finish({ cancelled: true }), { once: true });
      input.addEventListener("change", async () => {
        const file = input.files?.[0];
        if (!file) return finish({ cancelled: true });
        if (file.size > max) return finish({ ok: false, error: "File is too large" });
        try { finish({ ok: true, name: file.name, content: await file.text() }); }
        catch { finish({ ok: false, error: "Could not read this file" }); }
      }, { once: true });
      window.addEventListener("focus", onFocus, { once: true });
      input.click();
    });
  }

  try {
    const resp = await Promise.all(["presets.json", "community.json", "external-ui.json"].map((path) => fetch(path).then((result) => {
      if (!result.ok) throw new Error(`Could not load ${path}`);
      return result.json();
    })));
    library = resp[0].map((item) => preset(item, true));
    community = resp[1].map((item) => preset(item, true));
    externalData = resp[2];
    state.external = structuredClone(externalData.settings);
    const stored = localStorage.getItem(key);
    if (stored && stored.length < 150000) {
      try {
        const parsed = JSON.parse(stored);
        state.rows = parseRows(JSON.stringify(parsed.rows || []));
        if (Array.isArray(parsed.presets) && parsed.presets.length <= limits.presets) state.presets = parsed.presets.filter((item) => item && typeof item.id === "string" && typeof item.name === "string" && item.name.length <= 60).map((item) => preset(item, false));
        if (parsed.preferences && typeof parsed.preferences === "object") {
          for (const [name, value] of Object.entries(defaults)) {
            if (typeof parsed.preferences[name] === typeof value) state.preferences[name] = parsed.preferences[name];
          }
        }
        if (Array.isArray(parsed.globals)) state.globals = parsed.globals.slice(0, 100).filter((item) => item && ["owner", "name", "type", "value"].every((name) => typeof item[name] === "string" && item[name].length <= 512));
      } catch { state.rows = []; state.presets = []; }
    } else {
      state.rows = parseRows(JSON.stringify(library.find((item) => item.id === "scc-quality").flags));
    }
  } catch (error) {
    document.getElementById("startup-message").textContent = "Could not load the preview";
    document.getElementById("startup-progress").hidden = true;
    const retry = document.getElementById("startup-retry");
    retry.classList.remove("hidden");
    retry.parentElement.classList.remove("hidden");
    retry.textContent = "Reload preview";
    retry.onclick = () => location.reload();
    return;
  }

  browserPrefs = () => ({ ...state.preferences });
  browserSavePrefs = (values) => { state.preferences = values; return persist(); };
  const base = browserApi();
  stateNames.waiting = "Browser preview";
  app.settings = { ...state.preferences };
  Object.assign(externalModel, { settings: state.external, schema: externalData.schema, loaded: true });

  const methods = {
    get_state: (since = 0) => ({
      ok: true, version: "v1.0", revision: state.revision, rows: state.rows,
      status: { state: "waiting", flags: {}, revision: state.revision }, catalog_revision: 1, preset_revision: state.revision,
      logs: logs.filter((entry) => entry.id > since), settings: { ...state.preferences, snow: false, motion: state.preferences.motion && !reduced.matches },
      startup: { state: "ready", message: "Ready", completed: 1, total: 1 }, update: { state: "unconfigured" },
      capabilities: { auto_update: false, external: false }, external: { enabled: state.preferences.external_enabled, running: false, supported: false, acknowledged: true },
      configs: { state: "bundled" }, dump: { state: "idle", message: "Open Solace to dump live offsets" }, custom: browserCustom(state.preferences), window_active: !document.hidden
    }),
    add_flag: (name, value) => {
      const rows = parseRows(JSON.stringify([{ name, value }]));
      if (state.rows.some((row) => row.name.toLowerCase() === rows[0].name.toLowerCase())) throw new Error("This FFlag already exists");
      return mergeRows(rows);
    },
    toggle_flag: (id, enabled) => updateRow(id, { enabled: !!enabled }),
    edit_flag: (id, value) => updateRow(id, { value }),
    set_flag_type: (id, type) => {
      if (!types.includes(type)) throw new Error("Invalid FFlag type");
      return updateRow(id, { type });
    },
    delete_flag: (id) => replaceRows(state.rows.filter((row) => row.id !== id)),
    clear_flags: () => replaceRows([]),
    get_raw_flags: () => ({ ok: true, content: JSON.stringify(Object.fromEntries(state.rows.map((row) => [row.name, row.value])), null, 2) }),
    set_raw_flags: (content) => replaceRows(parseRows(content)),
    inspect_flags: (content) => dataResult(parseRows(content)),
    debloat_draft: (content) => {
      const rows = parseRows(content);
      const kept = rows.filter((row) => !row.duplicate);
      return { ok: true, rows: kept, removed: rows.length - kept.length };
    },
    debloat_flags: () => {
      const kept = state.rows.filter((row) => !row.duplicate);
      const removed = state.rows.length - kept.length;
      return { ...replaceRows(kept), removed };
    },
    add_prefixes: () => {
      let changed = 0;
      state.rows = state.rows.map((row) => {
        if (row.prefix) return row;
        changed++;
        const prefix = ({ bool: "FFlag", int: "FInt", float: "FInt", string: "FString", log: "FLog" })[row.type];
        return { ...row, name: prefix + row.name, prefix };
      });
      return { ...replaceRows(parseRows(JSON.stringify(state.rows))), changed, unresolved: 0 };
    },
    import_flag_documents: (documents) => {
      if (!Array.isArray(documents) || documents.length > 32) throw new Error("Import up to 32 JSON files");
      return mergeRows(documents.flatMap((doc) => parseRows(doc.content)));
    },
    load_flags: async () => {
      const result = await chooseFile();
      return result.ok ? mergeRows(parseRows(result.content)) : result;
    },
    export_flags: () => download("Solace-preview.json", methods.get_raw_flags().content),
    load_preset_json: async () => {
      const result = await chooseFile();
      return result.ok ? { ...result, rows: parseRows(result.content) } : result;
    },
    get_presets: () => ({ ok: true, items: [...library, ...state.presets], revision: state.revision, catalog_revision: 1 }),
    save_preset: (name, content) => {
      name = typeof name === "string" ? name.trim() : "";
      if (!name || name.length > 60) throw new Error("Enter a preset name up to 60 characters");
      if (state.presets.length >= limits.presets) throw new Error("The preview holds up to 12 presets");
      const rows = parseRows(content);
      if (!rows.length) throw new Error("Add at least one FFlag");
      state.presets.push(preset({ id: crypto.randomUUID(), name, rows }, false));
      return commit("Preset saved in browser");
    },
    apply_preset: (id, overrides = {}) => {
      const item = [...library, ...state.presets].find((entry) => entry.id === id);
      if (!item) throw new Error("Preset not found");
      const flags = { ...item.flags };
      for (const [name, value] of Object.entries(overrides)) {
        if (!Object.hasOwn(flags, name)) continue;
        flags[name] = value;
        const linked = item.controls[name]?.connects_to;
        if (linked && Object.hasOwn(flags, linked)) flags[linked] = value;
      }
      return mergeRows(parseRows(JSON.stringify(flags)));
    },
    debloat_presets: (id) => {
      let removed = 0;
      state.presets = state.presets.map((item) => {
        if (id && item.id !== id) return item;
        const rows = item.rows.filter((row) => !row.duplicate);
        removed += item.rows.length - rows.length;
        return preset({ ...item, flags: Object.fromEntries(rows.map((row) => [row.name, row.value])) }, false);
      });
      return { ...commit("Saved presets checked"), removed };
    },
    get_community: () => ({ ok: true, items: community, revision: state.revision, catalog_revision: 1 }),
    apply_community: (id) => {
      const pack = community.find((item) => item.id === id);
      if (!pack) throw new Error("Pack not found");
      return mergeRows(pack.rows);
    },
    get_catalog: (query = "") => {
      const entries = [...new Map(library.flatMap((item) => item.rows).map((row) => [row.name, row])).values()];
      const items = entries.filter((row) => row.name.toLowerCase().includes(String(query).toLowerCase())).map((row) => ({ name: row.name, full_name: row.name, clean: row.suffix, type: row.type, rva: "-", default_value: row.value }));
      return { ok: true, items, count: items.length, total: entries.length, more: false, page: 0, revision: 1 };
    },
    add_catalog_flag: (name) => {
      const row = library.flatMap((item) => item.rows).find((item) => item.name === name);
      if (!row) throw new Error("FFlag not found in the bundled presets");
      return mergeRows([row]);
    },
    get_global_settings: globalResult,
    set_global_setting: (owner, name, type, value) => {
      if (owner !== "UserGameSettings" || !/^[A-Za-z][A-Za-z0-9_]{0,127}$/.test(name) || !["bool", "int", "float", "string", "token"].includes(type) || typeof value !== "string" || value.length > 512) throw new Error("Enter a valid setting name and value");
      if (state.globals.length >= 100 && !state.globals.some((item) => item.name === name)) throw new Error("The preview holds up to 100 settings");
      state.globals = [...state.globals.filter((item) => item.name !== name), { owner, name, type, value }];
      commit("Preview GlobalSettings saved");
      return globalResult();
    },
    delete_global_setting: (owner, name) => {
      state.globals = state.globals.filter((item) => item.owner !== owner || item.name !== name);
      commit("Preview setting removed");
      return globalResult();
    },
    save_preferences: (rpc, motion, snow, theme, tray, startup, LockF, auto_update, external_enabled, stream_proof, wallpaper, custom_color, menu_opacity) => {
      if (!Object.hasOwn(BROWSER_THEME_COLORS, theme) && theme !== "custom") throw new Error("Invalid theme");
      state.preferences = { ...state.preferences, rpc: !!rpc, motion: !!motion, snow: false, theme, tray: !!tray, startup: !!startup, LockF: !!LockF, auto_update: !!auto_update, external_enabled: !!external_enabled, stream_proof: !!stream_proof, custom_color: /^#[a-f0-9]{6}$/i.test(custom_color) ? custom_color : "", menu_opacity: Number(menu_opacity) >= 0.5 && Number(menu_opacity) <= 1 ? Number(menu_opacity) : 1 };
      return { ...commit("Preview preferences saved"), preferences: state.preferences, custom: browserCustom(state.preferences) };
    },
    list_wallpapers: base.list_wallpapers,
    select_wallpaper: base.select_wallpaper,
    import_wallpaper: base.import_wallpaper,
    get_external_view: () => ({ ok: true, revision: String(state.revision), data: { schema: externalData.schema, settings: state.external, snapshot: { state: "waiting", message: "Browser preview", players: [], selected: 0, explorer: { message: "Open Solace for live game data" }, writes: false } } }),
    set_external_setting: (field, value) => {
      const control = externalData.schema.flatMap((group) => group.controls).find((item) => item.field === field);
      if (field === "ignored") value = [];
      else if (!control) throw new Error("Unknown control");
      else if (control.kind === "bool" && typeof value !== "boolean" || control.kind === "number" && (!Number.isFinite(value) || value < control.minimum || value > control.maximum) || control.kind === "choice" && !control.choices.some((item) => item.value === value) || control.kind === "key" && (!Number.isInteger(value) || value < 1 || value > 255) || control.kind === "color" && (!Array.isArray(value) || value.length !== 4 || !value.every((item) => Number.isInteger(item) && item >= 0 && item <= 255))) throw new Error("Invalid control value");
      const [group, name] = field.split(".");
      if (name) state.external[group][name] = value;
      else state.external[group] = value;
      return { ...commit(), settings: state.external };
    },
    external_command: (action) => {
      if (action === "restore") {
        state.external.world = structuredClone(externalData.settings.world);
        return commit("Preview world settings reset");
      }
      throw new Error("Open Solace for live game data");
    },
    begin_external_ack: () => ({ ok: true, acknowledged: true }),
    show_main_window: () => ({ ok: !document.getElementById("workspace-shell").hidden }),
    open_discord: () => { notify("solace-preview-discord"); return { ok: true }; },
    open_release: () => { notify("solace-preview-release"); return { ok: true }; },
    open_catalog_source: () => { toast("This preview lists flags from Solace's bundled presets. Live offsets are available in the desktop app."); return { ok: true }; },
    close_window: () => { notify("solace-preview-close"); return { ok: true }; },
    minimize_window: () => { notify("solace-preview-minimize"); return { ok: true }; },
    refresh_configs: () => { toast("Showing the preset packs bundled with this preview."); return { ok: true }; },
    select_offset_source: (source) => {
      if (!["theo", "local"].includes(source)) throw new Error("Invalid source");
      state.preferences.offset_source = source;
      return commit("Preview source selected");
    },
    check_updates: () => { notify("solace-preview-release"); return { ok: true }; },
    validate_flags: () => ({ ok: true, missing: state.rows.filter((row) => row.duplicate).map((row) => row.name) }),
    get_lua_runtime: async () => {
      const assets = await Promise.all(["luau-web.js", "worker.js", "bootstrap.luau"].map((name) => fetch(`lua-vm/${name}`).then((resp) => {
        if (!resp.ok) throw new Error("Could not load the Lua runtime");
        return resp.text();
      })));
      return { ok: true, runtime: assets[0], worker: assets[1], bootstrap: assets[2] };
    },
    load_lua_script: async () => {
      const result = await chooseFile(".lua,.luau,.txt");
      return result.ok ? { ...result, source: result.content } : result;
    },
    save_lua_script: (source, name) => download(/^[A-Za-z0-9_.-]{1,80}$/.test(name) ? name : "script.lua", String(source).slice(0, limits.text), "text/plain")
  };

  window.pywebview.api = new Proxy({}, {
    get: (_, name) => async (...args) => {
      if (!Object.hasOwn(methods, name)) return { ok: false, error: "Open the Solace desktop app to use this feature." };
      try { return await methods[name](...args); }
      catch (error) { return { ok: false, error: error.message || "Preview action failed" }; }
    }
  });

  addEventListener("message", async (event) => {
    if (event.origin !== location.origin || event.source !== parent) return;
    if (event.data?.type === "solace-preview-reset") {
      finishLua("cancelled");
      if (app.modal) closeModal();
      state.rows = parseRows(JSON.stringify(library.find((item) => item.id === "scc-quality").flags));
      state.external = structuredClone(externalData.settings);
      state.preferences = { ...defaults };
      commit("Preview reset");
      await poll(true);
      switchPage("flags");
    }
    if (event.data?.type === "solace-preview-lock" && typeof event.data.enabled === "boolean") {
      state.preferences.LockF = event.data.enabled;
      commit();
      await poll(true);
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !app.modal) notify("solace-preview-escape");
  });
  document.addEventListener("click", (event) => {
    const btn = event.target.closest("button");
    if (!btn || !["minimize", "close"].includes(btn.dataset.action)) return;
    event.stopImmediatePropagation();
    notify(btn.dataset.action === "close" ? "solace-preview-close" : "solace-preview-minimize");
  }, true);
  reduced.addEventListener("change", () => { app.settings.motion = state.preferences.motion && !reduced.matches; updateEffects(); });
  await init();
})();
