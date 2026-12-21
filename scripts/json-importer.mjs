import { parseImportJson } from "./json-import-parse.mjs";
import { parseImportFile } from "./database-import.mjs";

const MODULE_ID = "cts-dnd-35-json-importer";
const PACK_SETTING = "importPacks";
const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

function normName(name) {
  return String(name || "").replace(/[’']/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
}

function replaceableImage(path) {
  const src = String(path || "").trim();
  return !src || /^icons\//i.test(src) || /^systems\/cts-dnd-35\/assets\//i.test(src);
}

function applyReplacementArt(data) {
  if (!data || data.type !== "npc") return data;
  const art = game.ctsAiArt?.lookupArt?.(data.name);
  if (!art) return data;
  if (replaceableImage(data.img)) data.img = art;
  const tokenSrc = data.prototypeToken?.texture?.src;
  if (replaceableImage(tokenSrc)) {
    data.prototypeToken = foundry.utils.mergeObject(data.prototypeToken || {}, { texture: { src: art } });
  }
  return data;
}

const WRITE_BATCH = 100;

function yieldToUi() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function restyleImportedBestiary() {
  if (!game.user?.isGM || typeof game.ctsAiArt?.lookupArt !== "function") return 0;
  const saved = game.settings.get(MODULE_ID, PACK_SETTING) || {};
  let updated = 0;
  for (const collection of Object.values(saved)) {
    const pack = game.packs.get(collection);
    if (!pack || pack.documentName !== "Actor") continue;
    const index = typeof pack.getIndex === "function"
      ? await pack.getIndex({ fields: ["name", "type", "img"] })
      : await pack.getDocuments();
    const updates = [];
    for (const entry of index ?? []) {
      if (entry.type && entry.type !== "npc") continue;
      const art = game.ctsAiArt.lookupArt(entry.name);
      if (!art) continue;
      const id = entry._id || entry.id;
      if (!id) continue;
      if (!(replaceableImage(entry.img) && entry.img !== art)) continue;
      updates.push({
        _id: id,
        img: art,
        "prototypeToken.texture.src": art,
      });
    }
    if (!updates.length) continue;
    if (pack.locked) await pack.configure({ locked: false });
    for (let i = 0; i < updates.length; i += WRITE_BATCH) {
      await Actor.updateDocuments(updates.slice(i, i + WRITE_BATCH), { pack: pack.collection, render: false });
      await yieldToUi();
    }
    updated += updates.length;
  }
  if (updated) await notifyContentChanged();
  return updated;
}

function packChoices() {
  return [...(game.packs || [])]
    .filter((pack) => pack.documentName === "Item" || pack.documentName === "Actor")
    .map((pack) => ({ id: pack.collection, label: `${pack.metadata.label} (${pack.documentName})` }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function importPackKey(documentName, type) {
  return `${documentName}:${type}`;
}

const CATEGORY_LABELS = {
  spell: "Spells",
  feat: "Feats",
  feature: "Features",
  class: "Classes",
  race: "Races",
  template: "Templates",
  equipment: "Equipment",
  weapon: "Weapons",
  armor: "Armor",
  consumable: "Consumables",
  buff: "Buffs",
  attack: "Attacks",
  skill: "Skills",
  faction: "Factions",
  npc: "Bestiary",
  character: "Characters",
};

function importPackName(documentName, type) {
  return `cts-35e-${documentName.toLowerCase()}-${type}`;
}

function legacyImportPackName(documentName, type) {
  return `json-import-${documentName.toLowerCase()}-${type}`;
}

function importPackLabel(documentName, type) {
  const category = CATEGORY_LABELS[type] || `${type.charAt(0).toUpperCase()}${type.slice(1)}s`;
  return `3.5e ${category}`;
}

async function relabelImportPack(pack, documentName, type) {
  const label = importPackLabel(documentName, type);
  if (!pack || pack.metadata.label === label) return pack;
  if (pack.metadata.packageName !== "world" && pack.metadata.package !== "world") {
    pack.metadata.label = label;
    return pack;
  }
  try {
    const copy = await pack.duplicateCompendium(label);
    await pack.deleteCompendium();
    return copy;
  } catch (err) {
    console.warn(`${MODULE_ID} | Could not rename ${pack.metadata.label}`, err);
    pack.metadata.label = label;
    return pack;
  }
}

async function ensureImportPack(documentName, type) {
  const saved = game.settings.get(MODULE_ID, PACK_SETTING) || {};
  const key = importPackKey(documentName, type);
  const packName = importPackName(documentName, type);
  const legacyName = legacyImportPackName(documentName, type);
  const existing = (saved[key] && game.packs.get(saved[key]))
    || game.packs.get(`world.${packName}`)
    || game.packs.get(`world.${legacyName}`)
    || [...game.packs].find((pack) => pack.metadata?.name === packName || pack.metadata?.name === legacyName);
  if (existing) {
    if (saved[key] !== existing.collection) {
      saved[key] = existing.collection;
      await game.settings.set(MODULE_ID, PACK_SETTING, saved);
    }
    const renamed = await relabelImportPack(existing, documentName, type);
    if (renamed?.collection && saved[key] !== renamed.collection) {
      saved[key] = renamed.collection;
      await game.settings.set(MODULE_ID, PACK_SETTING, saved);
    }
    return renamed;
  }

  const pack = await foundry.documents.collections.CompendiumCollection.createCompendium({
    name: packName,
    label: importPackLabel(documentName, type),
    type: documentName,
    system: "cts-dnd-35",
  });
  saved[key] = pack.collection;
  await game.settings.set(MODULE_ID, PACK_SETTING, saved);
  return pack;
}

async function existingIndex(destination, documentName) {
  const index = new Map();
  if (destination === "world") {
    const collection = documentName === "Actor" ? game.actors : game.items;
    for (const doc of collection || []) {
      index.set(`${doc.type}:${normName(doc.name)}`, { id: doc.id, type: doc.type, name: doc.name });
    }
    return index;
  }
  const pack = game.packs.get(destination);
  if (!pack || pack.documentName !== documentName) return index;
  const entries = typeof pack.getIndex === "function"
    ? await pack.getIndex({ fields: ["name", "type"] })
    : await pack.getDocuments();
  for (const doc of entries ?? []) {
    const id = doc.id || doc._id;
    if (!id) continue;
    index.set(`${doc.type}:${normName(doc.name)}`, { id, type: doc.type, name: doc.name });
  }
  return index;
}

async function resolveImportDestination(entry, destination, packCache) {
  if (destination !== "import-packs") return destination;
  const key = importPackKey(entry.documentName, entry.data.type);
  if (!packCache.has(key)) packCache.set(key, ensureImportPack(entry.documentName, entry.data.type));
  const pack = await packCache.get(key);
  return pack.collection;
}

async function unlockPack(pack) {
  if (pack?.locked) await pack.configure({ locked: false });
}

export async function importParsedDocuments(documents, { destination = "world", duplicateMode = "skip", onProgress = () => {} } = {}) {
  const result = { created: 0, updated: 0, skipped: 0, errors: [] };
  const buckets = new Map();
  const packCache = new Map();
  const total = documents.length;
  let prepared = 0;

  onProgress(`Preparing ${total} documents…`);
  if (destination === "import-packs") {
    const needed = new Map();
    for (const entry of documents) {
      needed.set(importPackKey(entry.documentName, entry.data.type), entry);
    }
    for (const entry of needed.values()) {
      await resolveImportDestination(entry, destination, packCache);
    }
  }
  const destByKey = new Map();
  for (const [key, pending] of packCache) destByKey.set(key, (await pending).collection);
  for (const entry of documents) {
    const dest = destination === "import-packs"
      ? destByKey.get(importPackKey(entry.documentName, entry.data.type))
      : destination;
    if (dest !== "world") {
      const pack = game.packs.get(dest);
      if (!pack) throw new Error("That compendium is not available.");
      if (pack.documentName !== entry.documentName) {
        result.skipped += 1;
        result.errors.push(`${entry.data.name} is not a ${pack.documentName}.`);
        continue;
      }
    }
    if (!buckets.has(dest)) buckets.set(dest, { Item: [], Actor: [] });
    buckets.get(dest)[entry.documentName].push(entry.data);
    prepared += 1;
    if (prepared % 1000 === 0) {
      onProgress(`Preparing ${prepared} of ${total}…`);
      await yieldToUi();
    }
  }

  for (const dest of buckets.keys()) {
    if (dest === "world") continue;
    await unlockPack(game.packs.get(dest));
  }

  let written = 0;
  const writeCount = [...buckets.values()].reduce((sum, groups) => sum + groups.Item.length + groups.Actor.length, 0);

  for (const [dest, groups] of buckets) {
    const pack = dest === "world" ? null : game.packs.get(dest);
    for (const documentName of ["Item", "Actor"]) {
      const rows = groups[documentName];
      if (!rows.length) continue;
      const index = await existingIndex(dest, documentName);
      const creates = [];
      const updates = [];
      for (const data of rows) {
        const key = `${data.type}:${normName(data.name)}`;
        const existing = index.get(key);
        if (existing && duplicateMode === "skip") {
          result.skipped += 1;
          written += 1;
          continue;
        }
        const payload = applyReplacementArt({ ...data });
        delete payload._id;
        if (existing && duplicateMode === "update") {
          updates.push({ _id: existing.id, ...payload });
          continue;
        }
        creates.push(payload);
      }
      const cls = documentName === "Actor" ? Actor : Item;
      const options = pack ? { pack: pack.collection, render: false } : { render: false };
      for (let i = 0; i < creates.length; i += WRITE_BATCH) {
        const chunk = creates.slice(i, i + WRITE_BATCH);
        await cls.createDocuments(chunk, options);
        result.created += chunk.length;
        written += chunk.length;
        onProgress(`Imported ${Math.min(written, writeCount)} of ${writeCount}…`);
        await yieldToUi();
      }
      for (let i = 0; i < updates.length; i += WRITE_BATCH) {
        const chunk = updates.slice(i, i + WRITE_BATCH);
        await cls.updateDocuments(chunk, options);
        result.updated += chunk.length;
        written += chunk.length;
        onProgress(`Imported ${Math.min(written, writeCount)} of ${writeCount}…`);
        await yieldToUi();
      }
    }
  }
  onProgress("Refreshing imported content…");
  await notifyContentChanged();
  return result;
}

async function notifyContentChanged() {
  game.ctsdnd35?.invalidateCompendiumSearch?.();
  Hooks.callAll("ctsDnd35CompendiumChanged");
}

export async function clearImportedPacks() {
  const saved = game.settings.get(MODULE_ID, PACK_SETTING) || {};
  let deleted = 0;
  for (const collection of Object.values(saved)) {
    const pack = game.packs.get(collection);
    if (!pack) continue;
    if (pack.locked) await pack.configure({ locked: false });
    const index = typeof pack.getIndex === "function" ? await pack.getIndex() : await pack.getDocuments();
    const ids = [...(index ?? [])].map((doc) => doc.id || doc._id).filter(Boolean);
    if (!ids.length) continue;
    const cls = pack.documentName === "Actor" ? Actor : Item;
    for (let i = 0; i < ids.length; i += WRITE_BATCH) {
      await cls.deleteDocuments(ids.slice(i, i + WRITE_BATCH), { pack: pack.collection, render: false });
      await yieldToUi();
    }
    deleted += ids.length;
  }
  await notifyContentChanged();
  return deleted;
}

export class JsonImportDialog extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "cts-json-import",
    classes: ["cts-json-import-app"],
    tag: "div",
    window: { title: "Import Data", resizable: true },
    position: { width: 580, height: "auto" },
    actions: {
      import: JsonImportDialog.#onImport,
      clear: JsonImportDialog.#onClear,
    },
  };

  static PARTS = {
    body: { template: `modules/${MODULE_ID}/templates/json-importer.hbs` },
  };

  fileName = "";
  parsed = null;
  error = "";
  status = "";
  destination = "import-packs";
  duplicateMode = "skip";
  importing = false;
  reading = false;
  _lastStatusRender = 0;

  #setStatus(message, { force = false } = {}) {
    this.status = String(message || "");
    const now = Date.now();
    if (!force && now - this._lastStatusRender < 200) return;
    this._lastStatusRender = now;
    this.render();
  }

  async _prepareContext() {
    const counts = Object.entries(this.parsed?.counts || {}).map(([label, count]) => ({ label, count }));
    return {
      fileName: this.fileName,
      error: this.error,
      status: this.status,
      busy: this.importing || this.reading,
      destination: this.destination,
      duplicateMode: this.duplicateMode,
      importPacksSelected: this.destination === "import-packs",
      worldSelected: this.destination === "world",
      skipSelected: this.duplicateMode === "skip",
      updateSelected: this.duplicateMode === "update",
      createSelected: this.duplicateMode === "create",
      packs: packChoices().map((pack) => ({ ...pack, selected: pack.id === this.destination })),
      preview: this.parsed
        ? {
            total: this.parsed.documents.length,
            counts,
            errors: this.parsed.errors.slice(0, 12),
          }
        : null,
      canImport: Boolean(this.parsed?.documents.length) && !this.importing && !this.reading,
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const root = this.element;
    const fileInput = root.querySelector(".cts-json-file");
    const drop = root.querySelector(".cts-json-drop");
    drop?.addEventListener("click", () => fileInput?.click());
    drop?.addEventListener("dragover", (event) => event.preventDefault());
    drop?.addEventListener("drop", (event) => {
      event.preventDefault();
      const file = event.dataTransfer?.files?.[0];
      if (file) this.#readFile(file);
    });
    fileInput?.addEventListener("change", () => {
      const file = fileInput.files?.[0];
      if (file) this.#readFile(file);
    });
    root.querySelector("[name=destination]")?.addEventListener("change", (event) => {
      this.destination = event.currentTarget.value;
    });
    root.querySelector("[name=duplicateMode]")?.addEventListener("change", (event) => {
      this.duplicateMode = event.currentTarget.value;
    });
  }

  async #readFile(file) {
    this.fileName = file.name;
    this.error = "";
    this.status = "Reading file…";
    this.parsed = null;
    this.reading = true;
    this.render();
    try {
      this.parsed = await parseImportFile(file, (message) => this.#setStatus(message));
      if (!this.parsed.documents.length) this.error = this.parsed.errors[0] || "No documents found.";
      else this.status = "";
    } catch (err) {
      this.error = err?.message || "The file could not be read.";
      this.status = "";
    }
    this.reading = false;
    this.render();
  }

  static async #onImport() {
    if (!game.user?.isGM) {
      ui.notifications.error("Only a GM can import data.");
      return;
    }
    if (!this.parsed?.documents.length || this.importing) return;
    this.importing = true;
    this.status = "Importing…";
    this.render();
    try {
      const result = await importParsedDocuments(this.parsed.documents, {
        destination: this.destination,
        duplicateMode: this.duplicateMode,
        onProgress: (message) => this.#setStatus(message),
      });
      ui.notifications.info(`Imported ${result.created} created, ${result.updated} updated, ${result.skipped} skipped.`);
      if (result.errors.length) ui.notifications.warn(result.errors.slice(0, 3).join(" "));
      this.close();
    } catch (err) {
      this.importing = false;
      this.status = "";
      this.error = err?.message || "Import failed.";
      this.render();
    }
  }

  static async #onClear() {
    if (!game.user?.isGM) return;
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Clear imported data" },
      content: "<p>Delete every document in the 3.5e import compendiums created by this module?</p>",
    });
    if (!confirmed) return;
    const deleted = await clearImportedPacks();
    ui.notifications.info(`Cleared ${deleted} imported documents.`);
  }
}

async function migrateImportPackLabels() {
  const saved = { ...(game.settings.get(MODULE_ID, PACK_SETTING) || {}) };
  const packs = [...game.packs].filter((pack) => {
    const name = String(pack.metadata?.name || "");
    const label = String(pack.metadata?.label || "");
    return name.startsWith("json-import-") || name.startsWith("cts-35e-") || label.startsWith("JSON Import ");
  });
  for (const pack of packs) {
    const name = String(pack.metadata?.name || "");
    const match = name.match(/^(?:json-import|cts-35e)-(item|actor)-(.+)$/);
    if (!match) continue;
    const documentName = match[1] === "actor" ? "Actor" : "Item";
    const type = match[2];
    const key = importPackKey(documentName, type);
    const renamed = await relabelImportPack(pack, documentName, type);
    if (renamed?.collection) saved[key] = renamed.collection;
  }
  await game.settings.set(MODULE_ID, PACK_SETTING, saved);
}

function directoryRoot(html, tab) {
  if (html instanceof HTMLElement) return html;
  if (html?.[0] instanceof HTMLElement) return html[0];
  return document.querySelector(`#sidebar #${tab}`) ?? document.querySelector(`#sidebar [data-tab="${tab}"]`);
}

function injectButton(html, tab) {
  if (!game.user?.isGM) return;
  const root = directoryRoot(html, tab);
  if (!(root instanceof HTMLElement)) return;
  if (root.querySelector(".cts-open-json-import")) return;
  const actions = root.querySelector(".header-actions") ?? root.querySelector(".directory-header");
  if (!(actions instanceof HTMLElement)) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "cts-open-json-import";
  button.innerHTML = `<i class="fas fa-file-import" aria-hidden="true"></i> <span>Import Data</span>`;
  button.addEventListener("click", (event) => {
    event.preventDefault();
    new JsonImportDialog().render(true);
  });
  actions.appendChild(button);
}

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, PACK_SETTING, {
    scope: "world",
    config: false,
    type: Object,
    default: {},
  });
  console.log(`${MODULE_ID} | CTS 3.5 importer ready`);
});

Hooks.on("renderItemDirectory", (_app, html) => queueMicrotask(() => injectButton(html, "items")));
Hooks.on("renderActorDirectory", (_app, html) => queueMicrotask(() => injectButton(html, "actors")));
Hooks.on("renderApplicationV2", (app, element) => {
  const name = app?.constructor?.name;
  if (name === "ItemDirectory") queueMicrotask(() => injectButton(element, "items"));
  if (name === "ActorDirectory") queueMicrotask(() => injectButton(element, "actors"));
});

Hooks.once("ready", () => {
  game.modules.get(MODULE_ID).api = {
    openJsonImport: () => new JsonImportDialog().render(true),
    parseImportJson,
    parseImportFile,
    importParsedDocuments,
    clearImportedPacks,
  };
  if (game.user?.isGM) {
    queueMicrotask(async () => {
      await migrateImportPackLabels();
      await restyleImportedBestiary();
    });
  }
  queueMicrotask(() => {
    injectButton(null, "items");
    injectButton(null, "actors");
  });
});
