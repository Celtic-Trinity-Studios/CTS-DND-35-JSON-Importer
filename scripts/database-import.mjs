import { parseImportJson } from "./json-import-parse.mjs";
import { recordsFromDatabase } from "./database-records.mjs";
import { readSqlDumpStream, readSqliteDatabase, textChunksFromBytes, textChunksFromFile } from "./sql-dump.mjs";

const MODULE_ID = "cts-dnd-35-json-importer";

function extensionOf(name) {
  return String(name || "").toLowerCase();
}

async function gunzipBytes(bytes) {
  if (typeof DecompressionStream === "function") {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  const zlib = await import("node:zlib");
  return zlib.gunzipSync(Buffer.from(bytes));
}

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === "function") {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  const zlib = await import("node:zlib");
  return zlib.inflateRawSync(Buffer.from(bytes));
}

function readU16(view, offset) {
  return view.getUint16(offset, true);
}

function readU32(view, offset) {
  return view.getUint32(offset, true);
}

async function unzipFirstDatabase(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;
  while (offset + 30 <= bytes.length) {
    if (readU32(view, offset) !== 0x04034b50) break;
    const method = readU16(view, offset + 8);
    const compressed = readU32(view, offset + 18);
    const nameLength = readU16(view, offset + 26);
    const extraLength = readU16(view, offset + 28);
    const name = new TextDecoder().decode(bytes.slice(offset + 30, offset + 30 + nameLength));
    const start = offset + 30 + nameLength + extraLength;
    const payload = bytes.slice(start, start + compressed);
    offset = start + compressed;
    if (name.endsWith("/")) continue;
    if (!/\.(json|sql|sqlite|db)$/i.test(name) && !name.toLowerCase().endsWith(".sql.gz")) continue;
    const data = method === 0 ? payload : method === 8 ? await inflateRaw(payload) : null;
    if (!data) throw new Error(`Unsupported zip compression in ${name}.`);
    return { name, bytes: data };
  }
  throw new Error("The zip file does not contain a JSON, SQL, or SQLite database file.");
}

async function loadSqlJs() {
  if (typeof window !== "undefined") {
    if (!globalThis.initSqlJs) {
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = `modules/${MODULE_ID}/lib/sqljs/sql-wasm.js`;
        script.onload = resolve;
        script.onerror = () => reject(new Error("Could not load the SQLite reader."));
        document.head.appendChild(script);
      });
    }
    return globalThis.initSqlJs({
      locateFile: (file) => `modules/${MODULE_ID}/lib/sqljs/${file}`,
    });
  }
  const { createRequire } = await import("node:module");
  const require = createRequire(import.meta.url);
  const initSqlJs = require("sql.js");
  return initSqlJs();
}

function decodeText(bytes) {
  return new TextDecoder("utf-8").decode(bytes);
}

function looksLikeSqlite(bytes) {
  return bytes.length >= 16 && decodeText(bytes.slice(0, 16)).startsWith("SQLite format 3");
}

export async function parseImportFile(file, onProgress = () => {}) {
  const originalName = file.name || "import";
  let name = extensionOf(originalName);
  let bytes = null;
  let streamFile = file;

  if (name.endsWith(".zip") || name.endsWith(".gz") || name.endsWith(".sqlite") || name.endsWith(".db") || name.endsWith(".json")) {
    bytes = new Uint8Array(await file.arrayBuffer());
  }

  if (name.endsWith(".zip")) {
    onProgress("Opening zip…");
    const inner = await unzipFirstDatabase(bytes);
    name = extensionOf(inner.name);
    bytes = inner.bytes;
    streamFile = null;
  }
  if (name.endsWith(".gz")) {
    onProgress("Decompressing database…");
    bytes = await gunzipBytes(bytes);
    name = name.slice(0, -3);
    streamFile = null;
  }
  if (!bytes && !name.endsWith(".sql")) {
    bytes = new Uint8Array(await file.arrayBuffer());
  }

  if (name.endsWith(".json") || (bytes && !name.includes(".") && decodeText(bytes.slice(0, 1)).match(/[\[{]/))) {
    onProgress("Reading JSON…");
    return parseImportJson(JSON.parse(decodeText(bytes)));
  }

  let database;
  if (name.endsWith(".sqlite") || name.endsWith(".db") || (bytes && looksLikeSqlite(bytes))) {
    onProgress("Reading SQLite database…");
    const SQL = await loadSqlJs();
    database = readSqliteDatabase(SQL, bytes);
  } else if (name.endsWith(".sql") || (bytes && (decodeText(bytes.slice(0, 200)).includes("CREATE TABLE") || decodeText(bytes.slice(0, 400)).includes("INSERT INTO")))) {
    onProgress("Reading SQL dump…");
    const reportSqlProgress = (read, total) => {
      if (total) onProgress(`Reading SQL dump… ${Math.min(100, Math.round((read / total) * 100))}%`);
      else onProgress("Reading SQL dump…");
    };
    const chunks = streamFile?.stream
      ? textChunksFromFile(streamFile, reportSqlProgress)
      : textChunksFromBytes(bytes);
    database = await readSqlDumpStream(chunks, () => {
      if (!streamFile?.stream) onProgress("Reading SQL dump…");
    });
  } else {
    throw new Error("Choose a JSON file, SQL dump, SQLite database, or a zip of one of those.");
  }

  onProgress("Building documents…");
  await new Promise((resolve) => setTimeout(resolve, 0));
  const records = recordsFromDatabase(database);
  if (!records.length) {
    return { documents: [], errors: ["No importable records were found in this database."], counts: {} };
  }
  return parseImportJson({ records });
}
