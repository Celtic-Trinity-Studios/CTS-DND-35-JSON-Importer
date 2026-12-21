import fs from "node:fs";
import { recordsFromDatabase } from "../scripts/database-records.mjs";
import { readSqlDumpStream, textChunksFromBytes } from "../scripts/sql-dump.mjs";
import { parseImportJson } from "../scripts/json-import-parse.mjs";

const file = process.argv[2];
if (!file) throw new Error("Usage: node tools/count-database-import.mjs <sql>");
const started = Date.now();
const bytes = fs.readFileSync(file);
const database = await readSqlDumpStream(textChunksFromBytes(bytes));
const records = recordsFromDatabase(database);
const parsed = parseImportJson({ records });
const withSchool = records.filter((record) => record.kind === "spell" && record.school).length;
const withLevel = records.filter((record) => record.kind === "spell" && record.spellLevel !== undefined).length;
console.log(JSON.stringify({
  drupal: database.drupal,
  tables: database.tables.size,
  records: records.length,
  documents: parsed.documents.length,
  errors: parsed.errors.length,
  counts: parsed.counts,
  spellsWithSchool: withSchool,
  spellsWithLevel: withLevel,
  ms: Date.now() - started,
}, null, 2));
