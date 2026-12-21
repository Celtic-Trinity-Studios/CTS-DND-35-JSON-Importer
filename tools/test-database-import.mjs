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
(30, 30, 'dnd_character_class', 'en', 1, 1, 'Test Mage'),
(40, 40, 'dnd_item', 'en', 1, 1, 'Test Blade'),
(50, 50, 'dnd_monster_npc', 'en', 1, 1, 'Test Brute'),
(60, 60, 'dnd_feat', 'en', 1, 1, 'Test Guard');
CREATE TABLE \`drupal_node__field_description\` (
  \`entity_id\` int NOT NULL,
  \`deleted\` tinyint NOT NULL,
  \`delta\` int NOT NULL,
  \`field_description_value\` longtext
);
INSERT INTO \`drupal_node__field_description\` (\`entity_id\`, \`deleted\`, \`delta\`, \`field_description_value\`) VALUES
(10, 0, 0, '<p>A short ward.</p>'),
(40, 0, 0, '<p>Damage 1d8. Critical 19-20/x2.</p>'),
(50, 0, 0, '<p>A large brute.</p>'),
(60, 0, 0, '<p>You watch the door.</p>');
CREATE TABLE \`drupal_node__field_rule_benefit\` (
  \`entity_id\` int NOT NULL,
  \`deleted\` tinyint NOT NULL,
  \`delta\` int NOT NULL,
  \`field_rule_benefit_value\` longtext
);
INSERT INTO \`drupal_node__field_rule_benefit\` (\`entity_id\`, \`deleted\`, \`delta\`, \`field_rule_benefit_value\`) VALUES
(60, 0, 0, '<p>Gain a +1 bonus on the test check.</p>');
CREATE TABLE \`drupal_node__field_spell_duration\` (
  \`entity_id\` int NOT NULL,
  \`deleted\` tinyint NOT NULL,
  \`delta\` int NOT NULL,
  \`field_spell_duration_value\` varchar(255) NOT NULL
);
INSERT INTO \`drupal_node__field_spell_duration\` (\`entity_id\`, \`deleted\`, \`delta\`, \`field_spell_duration_value\`) VALUES
(10, 0, 0, '1 round');
CREATE TABLE \`drupal_node__field_dnd_body_slot\` (
  \`entity_id\` int NOT NULL,
  \`deleted\` tinyint NOT NULL,
  \`delta\` int NOT NULL,
  \`field_dnd_body_slot_value\` int NOT NULL
);
INSERT INTO \`drupal_node__field_dnd_body_slot\` (\`entity_id\`, \`deleted\`, \`delta\`, \`field_dnd_body_slot_value\`) VALUES
(40, 0, 0, 7);
CREATE TABLE \`drupal_node__field_price_gp\` (
  \`entity_id\` int NOT NULL,
  \`deleted\` tinyint NOT NULL,
  \`delta\` int NOT NULL,
  \`field_price_gp_value\` int NOT NULL
);
INSERT INTO \`drupal_node__field_price_gp\` (\`entity_id\`, \`deleted\`, \`delta\`, \`field_price_gp_value\`) VALUES
(40, 0, 0, 15);
CREATE TABLE \`drupal_node__field_weight\` (
  \`entity_id\` int NOT NULL,
  \`deleted\` tinyint NOT NULL,
  \`delta\` int NOT NULL,
  \`field_weight_value\` int NOT NULL
);
INSERT INTO \`drupal_node__field_weight\` (\`entity_id\`, \`deleted\`, \`delta\`, \`field_weight_value\`) VALUES
(40, 0, 0, 4);
CREATE TABLE \`drupal_node__field_dnd_armor_class\` (
  \`entity_id\` int NOT NULL,
  \`deleted\` tinyint NOT NULL,
  \`delta\` int NOT NULL,
  \`field_dnd_armor_class_value\` int NOT NULL
);
INSERT INTO \`drupal_node__field_dnd_armor_class\` (\`entity_id\`, \`deleted\`, \`delta\`, \`field_dnd_armor_class_value\`) VALUES
(50, 0, 0, 16);
CREATE TABLE \`drupal_node__field_dnd_touch_armor_class\` (
  \`entity_id\` int NOT NULL,
  \`deleted\` tinyint NOT NULL,
  \`delta\` int NOT NULL,
  \`field_dnd_touch_armor_class_value\` int NOT NULL
);
INSERT INTO \`drupal_node__field_dnd_touch_armor_class\` (\`entity_id\`, \`deleted\`, \`delta\`, \`field_dnd_touch_armor_class_value\`) VALUES
(50, 0, 0, 11);
CREATE TABLE \`drupal_node__field_hit_dice_string\` (
  \`entity_id\` int NOT NULL,
  \`deleted\` tinyint NOT NULL,
  \`delta\` int NOT NULL,
  \`field_hit_dice_string_value\` varchar(64) NOT NULL
);
INSERT INTO \`drupal_node__field_hit_dice_string\` (\`entity_id\`, \`deleted\`, \`delta\`, \`field_hit_dice_string_value\`) VALUES
(50, 0, 0, '2d8+4 (13 hp)');
CREATE TABLE \`drupal_node__field_initiative\` (
  \`entity_id\` int NOT NULL,
  \`deleted\` tinyint NOT NULL,
  \`delta\` int NOT NULL,
  \`field_initiative_value\` int NOT NULL
);
INSERT INTO \`drupal_node__field_initiative\` (\`entity_id\`, \`deleted\`, \`delta\`, \`field_initiative_value\`) VALUES
(50, 0, 0, 5);
CREATE TABLE \`drupal_node__field_base_attack_bonus\` (
  \`entity_id\` int NOT NULL,
  \`deleted\` tinyint NOT NULL,
  \`delta\` int NOT NULL,
  \`field_base_attack_bonus_value\` int NOT NULL
);
INSERT INTO \`drupal_node__field_base_attack_bonus\` (\`entity_id\`, \`deleted\`, \`delta\`, \`field_base_attack_bonus_value\`) VALUES
(50, 0, 0, 3);
CREATE TABLE \`drupal_node__field_fortitude_save\` (
  \`entity_id\` int NOT NULL,
  \`deleted\` tinyint NOT NULL,
  \`delta\` int NOT NULL,
  \`field_fortitude_save_value\` int NOT NULL
);
INSERT INTO \`drupal_node__field_fortitude_save\` (\`entity_id\`, \`deleted\`, \`delta\`, \`field_fortitude_save_value\`) VALUES
(50, 0, 0, 6);
CREATE TABLE \`drupal_node__field_ability_dex\` (
  \`entity_id\` int NOT NULL,
  \`deleted\` tinyint NOT NULL,
  \`delta\` int NOT NULL,
  \`field_ability_dex_value\` int NOT NULL
);
INSERT INTO \`drupal_node__field_ability_dex\` (\`entity_id\`, \`deleted\`, \`delta\`, \`field_ability_dex_value\`) VALUES
(50, 0, 0, 12);
CREATE TABLE \`drupal_node__field_ability_con\` (
  \`entity_id\` int NOT NULL,
  \`deleted\` tinyint NOT NULL,
  \`delta\` int NOT NULL,
  \`field_ability_con_value\` int NOT NULL
);
INSERT INTO \`drupal_node__field_ability_con\` (\`entity_id\`, \`deleted\`, \`delta\`, \`field_ability_con_value\`) VALUES
(50, 0, 0, 14);
CREATE TABLE \`drupal_node__field_dnd_char_class_features\` (
  \`entity_id\` int NOT NULL,
  \`deleted\` tinyint NOT NULL,
  \`delta\` int NOT NULL,
  \`field_dnd_char_class_features_value\` longtext
);
INSERT INTO \`drupal_node__field_dnd_char_class_features\` (\`entity_id\`, \`deleted\`, \`delta\`, \`field_dnd_char_class_features_value\`) VALUES
(30, 0, 0, '<p>A test class feature.</p>');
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
const blade = drupalRecords.find((record) => record.name === "Test Blade");
const brute = drupalRecords.find((record) => record.name === "Test Brute");
const guard = drupalRecords.find((record) => record.name === "Test Guard");
assert.equal(spell.kind, "spell");
assert.equal(spell.spellLevel, 3);
assert.equal(spell.school, "Abjuration");
assert.equal(spell.classLevels, "Test Mage 3");
assert.match(spell.description, /short ward/);
assert.match(spell.description, /1 round/);
assert.equal(mage.kind, "class");
assert.equal(mage.hitDie, "d4");
assert.match(mage.description, /test class feature/);
assert.equal(blade.kind, "weapon");
assert.equal(blade.price, 15);
assert.equal(blade.weight, 4);
assert.equal(blade.system.damageFormula, "1d8");
assert.equal(blade.system.critRange, 19);
assert.equal(brute.hp, 13);
assert.equal(brute.hitDice, "2d8+4");
assert.equal(brute.initiative, 5);
assert.equal(brute.bab, 3);
assert.match(guard.description, /watch the door/);
assert.match(guard.description, /\+1 bonus/);
const drupalDocs = parseImportJson({ records: drupalRecords });
const wardDoc = drupalDocs.documents.find((doc) => doc.data.name === "Test Ward");
const bladeDoc = drupalDocs.documents.find((doc) => doc.data.name === "Test Blade");
const bruteDoc = drupalDocs.documents.find((doc) => doc.data.name === "Test Brute");
assert.match(wardDoc.data.system.description, /short ward/);
assert.equal(bladeDoc.data.type, "weapon");
assert.equal(bladeDoc.data.system.price, 15);
assert.equal(bladeDoc.data.system.damageFormula, "1d8");
assert.equal(bruteDoc.data.system.attributes.hp.value, 13);
assert.equal(bruteDoc.data.system.attributes.hp.formula, "2d8+4");
assert.equal(bruteDoc.data.system.attributes.ac.normal, 16);
assert.equal(bruteDoc.data.system.attributes.init.bonus, 4);
assert.equal(bruteDoc.data.system.attributes.bab.effectBonus, 3);
assert.equal(bruteDoc.data.system.attributes.savingThrows.fort.base, 4);
assert.match(bruteDoc.data.system.details.biography, /large brute/);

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
