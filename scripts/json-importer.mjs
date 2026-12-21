import { parseImportJson } from "./json-import-parse.mjs";

const MODULE_ID = "cts-dnd-35-json-importer";
const PACK_SETTING = "importPacks";
const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

function normName(name) {
  return String(name || "").replace(/[’']/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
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

function importPackName(documentName, type) {
  return `json-import-${documentName.toLowerCase()}-${type}`;
}

function importPackLabel(documentName, type) {
  if (type === "npc") return "JSON Import NPCs";
  const label = type.charAt(0).toUpperCase() + type.slice(1);
  return `JSON Import ${label}s`;
}

async function ensureImportPack(documentName, type) {
  const saved = game.settings.get(MODULE_ID, PACK_SETTING) || {};
  const key = importPackKey(documentName, type);
  const packName = importPackName(documentName, type);
  const existing = (saved[key] && game.packs.get(saved[key]))
    || game.packs.get(`world.${packName}`)
    || [...game.packs].find((pack) => pack.metadata?.name === packName);
  if (existing) {
    if (saved[key] !== existing.collection) {
      saved[key] = existing.collection;
      await game.settings.set(MODULE_ID, PACK_SETTING, saved);
    }
    return existing;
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
    for (const doc of collection || []) index.set(`${doc.type}:${normName(doc.name)}`, doc);
    return index;
  }
  const pack = game.packs.get(destination);
  if (!pack || pack.documentName !== documentName) return index;
  const docs = await pack.getDocuments();
  for (const doc of docs) index.set(`${doc.type}:${normName(doc.name)}`, doc);
  return index;
}

export async function importParsedDocuments(documents, { destination = "world", duplicateMode = "skip" } = {}) {
  const result = { created: 0, updated: 0, skipped: 0, errors: [] };
  const buckets = new Map();

  for (const entry of documents) {
    let dest = destination;
    if (destination === "import-packs") {
      const pack = await ensureImportPack(entry.documentName, entry.data.type);
      dest = pack.collection;
    }
    if (dest !== "world") {
      const pack = game.packs.get(dest);
      if (!pack) throw new Error("That compendium is not available.");
      if (pack.documentName !== entry.documentName) {
        result.skipped += 1;
        result.errors.push(`${entry.data.name} is not a ${pack.documentName}.`);
        continue;
      }
      if (pack.locked) await pack.configure({ locked: false });
    }
    if (!buckets.has(dest)) buckets.set(dest, { Item: [], Actor: [] });
    buckets.get(dest)[entry.documentName].push(entry.data);
  }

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
          continue;
        }
        const payload = { ...data };
        delete payload._id;
        if (existing && duplicateMode === "update") {
          updates.push({ _id: existing.id, ...payload });
          continue;
        }
        creates.push(payload);
      }
      const cls = documentName === "Actor" ? Actor : Item;
      const options = pack ? { pack: pack.collection } : {};
      for (let i = 0; i < creates.length; i += 50) {
        const chunk = creates.slice(i, i + 50);
        await cls.createDocuments(chunk, options);
        result.created += chunk.length;
      }
      for (let i = 0; i < updates.length; i += 50) {
        const chunk = updates.slice(i, i + 50);
        await cls.updateDocuments(chunk, options);
        result.updated += chunk.length;
      }
    }
  }
  return result;
}

export async function clearImportedPacks() {
  const saved = game.settings.get(MODULE_ID, PACK_SETTING) || {};
  let deleted = 0;
  for (const collection of Object.values(saved)) {
    const pack = game.packs.get(collection);
    if (!pack) continue;
    if (pack.locked) await pack.configure({ locked: false });
    const docs = await pack.getDocuments();
    const ids = docs.map((doc) => doc.id);
    if (!ids.length) continue;
    const cls = pack.documentName === "Actor" ? Actor : Item;
    await cls.deleteDocuments(ids, { pack: pack.collection });
    deleted += ids.length;
  }
  return deleted;
}

export class JsonImportDialog extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "cts-json-import",
    classes: ["cts-json-import-app"],
    tag: "div",
    window: { title: "Import JSON", resizable: true },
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
  destination = "import-packs";
  duplicateMode = "skip";
  importing = false;

  async _prepareContext() {
    const counts = Object.entries(this.parsed?.counts || {}).map(([label, count]) => ({ label, count }));
    return {
      fileName: this.fileName,
      error: this.error,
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
      canImport: Boolean(this.parsed?.documents.length) && !this.importing,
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
    this.parsed = null;
    try {
      this.parsed = parseImportJson(JSON.parse(await file.text()));
      if (!this.parsed.documents.length) this.error = this.parsed.errors[0] || "No documents found.";
    } catch (err) {
      this.error = err?.message || "The file is not valid JSON.";
    }
    this.render();
  }

  static async #onImport() {
    if (!game.user?.isGM) {
      ui.notifications.error("Only a GM can import JSON.");
      return;
    }
    if (!this.parsed?.documents.length || this.importing) return;
    this.importing = true;
    this.render();
    try {
      const result = await importParsedDocuments(this.parsed.documents, {
        destination: this.destination,
        duplicateMode: this.duplicateMode,
      });
      ui.notifications.info(`Imported ${result.created} created, ${result.updated} updated, ${result.skipped} skipped.`);
      if (result.errors.length) ui.notifications.warn(result.errors.slice(0, 3).join(" "));
      this.close();
    } catch (err) {
      this.importing = false;
      this.error = err?.message || "Import failed.";
      this.render();
    }
  }

  static async #onClear() {
    if (!game.user?.isGM) return;
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Clear imported JSON data" },
      content: "<p>Delete every document in the JSON Import compendiums created by this module?</p>",
    });
    if (!confirmed) return;
    const deleted = await clearImportedPacks();
    ui.notifications.info(`Cleared ${deleted} imported documents.`);
  }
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
  button.innerHTML = `<i class="fas fa-file-import" aria-hidden="true"></i> <span>Import JSON</span>`;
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
  console.log(`${MODULE_ID} | JSON importer ready`);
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
    importParsedDocuments,
    clearImportedPacks,
  };
  queueMicrotask(() => {
    injectButton(null, "items");
    injectButton(null, "actors");
  });
});
