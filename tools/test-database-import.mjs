import assert from "node:assert/strict";
import { parseImportJson } from "../scripts/json-import-parse.mjs";
import { recordsFromDatabase } from "../scripts/database-records.mjs";
import { readSqlDump, readSqlDumpStream, textChunksFromBytes } from "../scripts/sql-dump.mjs";

const generic = readSqlDump(`
CREATE TABLE \`spells\` (
  \`name\` varchar(255) NOT NULL,
  \`level\` int NOT NULL,
  \`description\` text
);
INSERT INTO \`spells\` (\`name\`, \`level\`, \`description\`) VALUES
('Test Bolt', 2, 'A short bolt.');
`);
const genericDocs = parseImportJson({ records: recordsFromDatabase(generic) });
assert.equal(genericDocs.documents.length, 1);
assert.equal(genericDocs.documents[0].data.type, "spell");
assert.equal(genericDocs.documents[0].data.system.spellLevel, 2);
assert.match(genericDocs.documents[0].data.system.description, /short bolt/);

const drupal = readSqlDump(`
CREATE TABLE \`drupal_node_field_data\` (
  \`nid\` int NOT NULL,
  \`vid\` int NOT NULL,
  \`type\` varchar(32) NOT NULL,
  \`langcode\` varchar(12) NOT NULL,
  \`status\` tinyint NOT NULL,
  \`uid\` int NOT NULL,
  \`title\` varchar(255) NOT NULL
);
INSERT INTO \`drupal_node_field_data\` (\`nid\`, \`vid\`, \`type\`, \`langcode\`, \`status\`, \`uid\`, \`title\`) VALUES
(10, 10, 'dnd_spell', 'en', 1, 1, 'Test Ward'),
(20, 20, 'dnd_spell_school', 'en', 1, 1, 'Abjuration'),
(30, 30, 'dnd_character_class', 'en', 1, 1, 'Test Mage');
CREATE TABLE \`drupal_node__body\` (
  \`entity_id\` int NOT NULL,
  \`body_value\` longtext
);
INSERT INTO \`drupal_node__body\` (\`entity_id\`, \`body_value\`) VALUES
(10, 'Published spell rules text that must stay out.');
CREATE TABLE \`drupal_node__field_dnd_spell_school_id\` (
  \`entity_id\` int NOT NULL,
  \`deleted\` tinyint NOT NULL,
  \`delta\` int NOT NULL,
  \`field_dnd_spell_school_id_value\` int NOT NULL
);
INSERT INTO \`drupal_node__field_dnd_spell_school_id\` (\`entity_id\`, \`deleted\`, \`delta\`, \`field_dnd_spell_school_id_value\`) VALUES
(10, 0, 0, 20);
CREATE TABLE \`drupal_node__field_spell_character_class_lvl\` (
  \`entity_id\` int NOT NULL,
  \`deleted\` tinyint NOT NULL,
  \`delta\` int NOT NULL,
  \`field_spell_character_class_lvl_value\` int NOT NULL
);
INSERT INTO \`drupal_node__field_spell_character_class_lvl\` (\`entity_id\`, \`deleted\`, \`delta\`, \`field_spell_character_class_lvl_value\`) VALUES
(10, 0, 0, 3);
CREATE TABLE \`drupal_node__field_ref_dnd_char_class_id\` (
  \`entity_id\` int NOT NULL,
  \`deleted\` tinyint NOT NULL,
  \`delta\` int NOT NULL,
  \`field_ref_dnd_char_class_id_target_id\` int NOT NULL
);
INSERT INTO \`drupal_node__field_ref_dnd_char_class_id\` (\`entity_id\`, \`deleted\`, \`delta\`, \`field_ref_dnd_char_class_id_target_id\`) VALUES
(10, 0, 0, 30);
CREATE TABLE \`drupal_node__field_hit_die_size\` (
  \`entity_id\` int NOT NULL,
  \`deleted\` tinyint NOT NULL,
  \`delta\` int NOT NULL,
  \`field_hit_die_size_value\` int NOT NULL
);
INSERT INTO \`drupal_node__field_hit_die_size\` (\`entity_id\`, \`deleted\`, \`delta\`, \`field_hit_die_size_value\`) VALUES
(30, 0, 0, 4);
`);
const drupalRecords = recordsFromDatabase(drupal);
const spell = drupalRecords.find((record) => record.name === "Test Ward");
const mage = drupalRecords.find((record) => record.name === "Test Mage");
assert.equal(spell.kind, "spell");
assert.equal(spell.spellLevel, 3);
assert.equal(spell.school, "Abjuration");
assert.equal(spell.classLevels, "Test Mage 3");
assert.equal(spell.description, undefined);
assert.equal(mage.kind, "class");
assert.equal(mage.hitDie, "d4");
const drupalDocs = parseImportJson({ records: drupalRecords });
assert.equal(drupalDocs.documents.find((doc) => doc.data.name === "Test Ward").data.system.description, "");

const streamed = await readSqlDumpStream(textChunksFromBytes(new TextEncoder().encode(`
CREATE TABLE \`feats\` (
  \`name\` varchar(255) NOT NULL,
  \`kind\` varchar(32) NOT NULL
);
INSERT INTO \`feats\` (\`name\`, \`kind\`) VALUES
('Test Focus', 'feat');
`)));
assert.equal(recordsFromDatabase(streamed)[0].name, "Test Focus");

console.log("database import tests passed");
