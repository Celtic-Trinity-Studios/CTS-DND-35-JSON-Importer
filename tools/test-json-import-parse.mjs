import assert from "node:assert/strict";
import { parseImportJson } from "../scripts/json-import-parse.mjs";

const grouped = parseImportJson({
  spells: [{ name: "Test Bolt", description: "A short bolt.", level: 2, classLevels: "Wizard 2" }],
  feats: [{ name: "Test Focus", featType: "general", prerequisites: "None" }],
  monsters: [{ name: "Test Beast", hp: 11, ac: 14, cr: "1", abilities: { str: 15 } }],
});
assert.equal(grouped.errors.length, 0);
assert.equal(grouped.documents.length, 3);
assert.equal(grouped.documents[0].data.type, "spell");
assert.equal(grouped.documents[0].data.system.spellLevel, 2);
assert.equal(grouped.documents[0].data.system.castingTime, "1 standard action");
assert.equal(grouped.documents[0].data.system.metamagic.empower, "false");
assert.match(grouped.documents[0].data.system.description, /short bolt/);
assert.equal(grouped.documents[1].data.system.featType, "general");
assert.equal(grouped.documents[2].documentName, "Actor");
assert.equal(grouped.documents[2].data.system.attributes.ac.normal, 14);
assert.equal(grouped.documents[2].data.system.attributes.hp.value, 11);
assert.equal(grouped.documents[2].data.system.abilities.str.value, 15);
assert.equal(grouped.documents[2].data.system.abilities.dex.value, 10);

const foundryDoc = parseImportJson([{ name: "Plate", type: "armor", system: { description: "<p>Heavy.</p>", acBonus: 8 } }]);
assert.equal(foundryDoc.documents[0].data.type, "armor");
assert.equal(foundryDoc.documents[0].data.system.acBonus, 8);
assert.equal(foundryDoc.documents[0].data.system.quantity, 1);
assert.equal(foundryDoc.documents[0].data.system.slot, "armor");

const prestige = parseImportJson({
  classes: [{ name: "Test Prestige", classType: "Prestige", requirements: "Base attack bonus +5", hitDie: "d10" }],
});
assert.equal(prestige.documents[0].data.system.classType, "prestige");
assert.equal(prestige.documents[0].data.system.requirements.req_special, "Base attack bonus +5");
assert.equal(prestige.documents[0].data.system.hitDie, "d10");
assert.equal(prestige.documents[0].data.system.variantOf || "", "");

const variantClass = parseImportJson({
  classes: [{ name: "Cloistered Cleric", classType: "base", description: "Variant of Cleric. Studies in a cloister." }],
});
assert.equal(variantClass.documents[0].data.system.variantOf, "Cleric");
assert.equal(variantClass.documents[0].data.system.isVariant, true);
assert.match(variantClass.documents[0].data.system.classType, /variant/);

const namedVariant = parseImportJson({
  classes: [{ name: "Paladin Variant", classType: "base" }],
});
assert.equal(namedVariant.documents[0].data.system.variantOf, "Paladin");

const records = parseImportJson({
  records: [{ kind: "domains", name: "Test Domain", description: "Domain notes.", domainSpells: { 1: "Bless" } }],
});
assert.equal(records.documents[0].data.type, "feature");
assert.equal(records.documents[0].data.system.featureType, "domain");
assert.equal(records.documents[0].data.system.source, "");

const bad = parseImportJson({ spells: [{ description: "No name" }] });
assert.equal(bad.documents.length, 0);
assert.ok(bad.errors.length);

const empty = parseImportJson({ spells: [] });
assert.equal(empty.documents.length, 0);

console.log("json import parser tests passed");
