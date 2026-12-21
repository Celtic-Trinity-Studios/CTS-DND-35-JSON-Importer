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
const withDescription = parsed.documents.filter((doc) => {
  const text = doc.documentName === "Actor" ? doc.data.system.details?.biography : doc.data.system?.description;
  return String(text || "").replace(/<[^>]+>/g, "").trim().length > 0;
}).length;
const weapons = parsed.documents.filter((doc) => doc.data.type === "weapon");
const itemsWithPrice = parsed.documents.filter((doc) => ["weapon", "armor", "equipment", "consumable"].includes(doc.data.type) && Number(doc.data.system.price) > 0).length;
const monsters = parsed.documents.filter((doc) => doc.documentName === "Actor");
console.log(JSON.stringify({
  drupal: database.drupal,
  tables: database.tables.size,
  records: records.length,
  documents: parsed.documents.length,
  errors: parsed.errors.length,
  counts: parsed.counts,
  spellsWithSchool: withSchool,
  spellsWithLevel: withLevel,
  withDescription,
  itemsWithPrice,
  weapons: weapons.length,
  weaponsWithDamage: weapons.filter((doc) => String(doc.data.system.damageFormula || "").trim()).length,
  monstersWithHp: monsters.filter((doc) => Number(doc.data.system.attributes?.hp?.value) > 0).length,
  monstersWithBab: monsters.filter((doc) => Number(doc.data.system.attributes?.bab?.effectBonus) !== 0 || Number(doc.data.system.attributes?.bab?.value) !== 0).length,
  ms: Date.now() - started,
}, null, 2));
