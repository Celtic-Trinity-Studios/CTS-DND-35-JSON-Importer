/**
 * Turn a user JSON file into CTS 3.5e Item and Actor documents.
 * No content is stored in this module. Documents are built at import time.
 */

import {
  ACTOR_TYPES,
  DEFAULT_ITEM_IMG,
  ITEM_TYPES,
  createDefaultActorSystem,
  createDefaultItemSystem,
  mergePlain,
} from "./document-defaults.mjs";

const KIND_MAP = {
  spell: { documentName: "Item", type: "spell" },
  spells: { documentName: "Item", type: "spell" },
  power: { documentName: "Item", type: "spell" },
  powers: { documentName: "Item", type: "spell" },
  feat: { documentName: "Item", type: "feat" },
  feats: { documentName: "Item", type: "feat" },
  class: { documentName: "Item", type: "class" },
  classes: { documentName: "Item", type: "class" },
  race: { documentName: "Item", type: "race" },
  races: { documentName: "Item", type: "race" },
  template: { documentName: "Item", type: "template" },
  templates: { documentName: "Item", type: "template" },
  feature: { documentName: "Item", type: "feature" },
  features: { documentName: "Item", type: "feature" },
  domain: { documentName: "Item", type: "feature", featureType: "domain" },
  domains: { documentName: "Item", type: "feature", featureType: "domain" },
  deity: { documentName: "Item", type: "feature", featureType: "deity" },
  deities: { documentName: "Item", type: "feature", featureType: "deity" },
  item: { documentName: "Item", type: "equipment" },
  items: { documentName: "Item", type: "equipment" },
  equipment: { documentName: "Item", type: "equipment" },
  weapon: { documentName: "Item", type: "weapon" },
  weapons: { documentName: "Item", type: "weapon" },
  armor: { documentName: "Item", type: "armor" },
  armors: { documentName: "Item", type: "armor" },
  consumable: { documentName: "Item", type: "consumable" },
  consumables: { documentName: "Item", type: "consumable" },
  buff: { documentName: "Item", type: "buff" },
  buffs: { documentName: "Item", type: "buff" },
  attack: { documentName: "Item", type: "attack" },
  attacks: { documentName: "Item", type: "attack" },
  skill: { documentName: "Item", type: "skill" },
  skills: { documentName: "Item", type: "skill" },
  faction: { documentName: "Item", type: "faction" },
  factions: { documentName: "Item", type: "faction" },
  actors: { documentName: "Actor", type: "npc" },
  monster: { documentName: "Actor", type: "npc" },
  monsters: { documentName: "Actor", type: "npc" },
  npc: { documentName: "Actor", type: "npc" },
  npcs: { documentName: "Actor", type: "npc" },
  character: { documentName: "Actor", type: "character" },
  characters: { documentName: "Actor", type: "character" },
};

const COLLECTION_KEYS = ["documents", "records", "entries", "items", "actors"];

const ITEM_FIELD_ALIASES = {
  spell: {
    level: "spellLevel",
    spellLevel: "spellLevel",
    school: "school",
    classLevels: "classLevels",
    classes: "classLevels",
    castingTime: "castingTime",
    spellResistance: "spellResistance",
    casterClass: "casterClass",
  },
  feat: {
    featType: "featType",
    typeLabel: "featType",
    prerequisites: "prerequisites",
    prereqs: "prerequisites",
    prerequisite: "prerequisites",
  },
  class: {
    hitDie: "hitDie",
    hd: "hitDie",
    bab: "bab",
    skillRanksPerLevel: "skillRanksPerLevel",
    skillPoints: "skillRanksPerLevel",
    classSkills: "classSkills",
    classType: "classType",
    requirements: "requirements",
    startingGold: "startingGold",
    variantOf: "variantOf",
    isVariant: "isVariant",
  },
  feature: {
    featureType: "featureType",
    source: "source",
    classSource: "classSource",
    domainSpells: "domainSpells",
    grantedPower: "grantedPower",
  },
  weapon: {
    damageFormula: "damageFormula",
    damageType: "damageType",
    enhancement: "enhancement",
  },
  armor: {
    acBonus: "acBonus",
    enhancement: "enhancement",
    maxDex: "maxDex",
    checkPenalty: "checkPenalty",
    arcaneSpellFailure: "arcaneSpellFailure",
  },
  race: {
    size: "size",
    speed: "speed",
    levelAdjustment: "levelAdjustment",
    racialHitDice: "racialHitDice",
    favoredClass: "favoredClass",
    automaticLanguages: "automaticLanguages",
    bonusLanguages: "bonusLanguages",
  },
  template: {
    templateKind: "templateKind",
    crAdjustment: "crAdjustment",
    levelAdjustment: "levelAdjustment",
  },
};

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function textToHtml(value) {
  if (value && typeof value === "object") {
    value = value.value ?? value.content ?? value.html ?? value.text ?? "";
  }
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const withoutScripts = raw.replace(/<script[\s\S]*?<\/script>/gi, "");
  if (/<[a-z][\s\S]*>/i.test(withoutScripts)) return withoutScripts;
  return withoutScripts
    .split(/\n{2,}/)
    .map((part) => `<p>${escapeHtml(part.trim()).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

function kindInfo(kind) {
  return KIND_MAP[String(kind || "").trim().toLowerCase()] || null;
}

function looksLikeFoundryDocument(record) {
  if (!record || typeof record !== "object") return false;
  const type = String(record.type || "");
  return (ITEM_TYPES.has(type) || ACTOR_TYPES.has(type)) && Boolean(record.system || record.name);
}

function descriptionOf(record) {
  return record.description ?? record.system?.description ?? record.text ?? record.notes ?? record.benefit ?? "";
}

const SIZE_ATTACK = { fine: 8, dim: 4, tiny: 2, sm: 1, med: 0, lg: -1, huge: -2, grg: -4, col: -8 };
const SIZE_GRAPPLE = { fine: -16, dim: -12, tiny: -8, sm: -4, med: 0, lg: 4, huge: 8, grg: 12, col: 16 };

function abilityMod(score) {
  return Math.floor((Number(score) - 10) / 2);
}

function averageHitPoints(formula) {
  const text = String(formula || "");
  const dice = [...text.matchAll(/(\d+)\s*d\s*(\d+)/gi)];
  if (!dice.length) return null;
  let total = 0;
  for (const match of dice) total += Number(match[1]) * (Number(match[2]) + 1) / 2;
  const bonus = text.match(/([+-]\s*\d+)\s*$/);
  if (bonus) total += Number(bonus[1].replace(/\s+/g, ""));
  return Math.max(1, Math.floor(total));
}

function asText(value) {
  if (value == null) return "";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(asText).filter(Boolean).join(", ");
  if (typeof value === "object") {
    return Object.entries(value)
      .map(([key, entry]) => `${key} ${asText(entry)}`.trim())
      .join(", ");
  }
  return "";
}

function applyItemAliases(record, type, system, incoming) {
  const aliases = ITEM_FIELD_ALIASES[type] || {};
  for (const [from, to] of Object.entries(aliases)) {
    if (record[from] === undefined || record[from] === null || record[from] === "") continue;
    if (incoming[to] !== undefined && incoming[to] !== null && incoming[to] !== "") continue;
    if (to === "requirements" && record[from] && typeof record[from] === "object" && !Array.isArray(record[from])) {
      system[to] = record[from];
    } else if (to === "classSkills" && Array.isArray(record[from])) {
      system[to] = record[from];
    } else if (to === "domainSpells" && record[from] && typeof record[from] === "object") {
      system[to] = record[from];
    } else {
      system[to] = typeof record[from] === "object" ? asText(record[from]) || record[from] : record[from];
    }
  }
  for (const key of ["price", "weight", "quantity", "slot", "source"]) {
    if (record[key] === undefined) continue;
    if (incoming[key] !== undefined && incoming[key] !== null && incoming[key] !== "") continue;
    system[key] = record[key];
  }
  if (type === "spell") {
    if (record.level !== undefined && (system.spellLevel === undefined || system.spellLevel === 0)) {
      system.spellLevel = Number(record.level) || 0;
    }
    system.spellLevel = Math.max(0, Math.floor(Number(system.spellLevel) || 0));
    if (typeof system.range === "string") system.range = { value: system.range };
    if (record.range && !system.range?.value) {
      system.range = { value: typeof record.range === "string" ? record.range : String(record.range.value || "") };
    }
    if (system.classLevels && typeof system.classLevels !== "string") system.classLevels = asText(system.classLevels);
    const saveText = String(system.save?.ability || record.save || "").toLowerCase();
    if (saveText && !["fort", "ref", "will", "none"].includes(saveText)) {
      if (saveText.includes("fort")) system.save.ability = "fort";
      else if (saveText.includes("ref")) system.save.ability = "ref";
      else if (saveText.includes("will")) system.save.ability = "will";
      else if (saveText.includes("none")) system.save.ability = "none";
    }
    if (/\bhalf\b/.test(saveText)) system.save.half = true;
  }
  if (type === "class") {
    if (system.hitDie != null) system.hitDie = String(system.hitDie);
    const classType = String(record.classType || system.classType || "").trim().toLowerCase();
    if (classType.includes("prestige")) system.classType = "prestige";
    else if (classType.includes("epic")) system.classType = classType;
    else if (classType) system.classType = classType;
    else system.classType = "base";
    if (system.requirements && typeof system.requirements !== "object") {
      const text = String(system.requirements).trim();
      system.requirements = text && text.toLowerCase() !== "none" ? { req_special: text } : {};
    } else if (!system.requirements || typeof system.requirements !== "object") {
      system.requirements = {};
    }
  }
  if (type === "feat" && system.prerequisites && typeof system.prerequisites !== "string") {
    system.prerequisites = asText(system.prerequisites);
  }
  return system;
}

function buildItemSystem(record, type, featureType) {
  const incoming = record.system && typeof record.system === "object" ? record.system : {};
  const system = mergePlain(createDefaultItemSystem(type), incoming);
  applyItemAliases(record, type, system, incoming);
  const description = textToHtml(descriptionOf(record) || system.description);
  if (description) system.description = description;
  if (record.featureType) system.featureType = String(record.featureType);
  else if (featureType && !incoming.featureType) system.featureType = featureType;
  if (record.source && !system.source) system.source = String(record.source);
  if (type === "class") stampClassVariant(record, system);
  return system;
}

const SRD_VARIANT_PARENTS = {
  "cloistered cleric": "Cleric",
  "paladin of freedom": "Paladin",
  "paladin of slaughter": "Paladin",
  "paladin of tyranny": "Paladin",
  "urban ranger": "Ranger",
  "battle sorcerer": "Sorcerer",
  "bardic sage": "Bard",
  "divine bard": "Bard",
  "savage bard": "Bard",
  thug: "Fighter",
  "martial rogue": "Rogue",
  "wilderness rogue": "Rogue",
  "martial wizard": "Wizard",
  "domain wizard": "Wizard",
  "totem barbarian": "Barbarian",
  "druidic avenger": "Druid",
};

function inferClassVariantParent(name, description = "") {
  const known = SRD_VARIANT_PARENTS[String(name || "").trim().toLowerCase()];
  if (known) return known;
  const plain = String(description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const described = plain.match(/\bvariant(?:\s+character)?\s+class\s+of\s+(?:the\s+)?([A-Za-z][A-Za-z'\/ -]{1,40})/i)
    || plain.match(/\bvariant\s+of\s+(?:the\s+)?([A-Za-z][A-Za-z'\/ -]{1,40})/i);
  if (described) {
    const parent = described[1].replace(/\s+(class|from|in|for)\b.*$/i, "").trim();
    if (parent) return parent;
  }
  const raw = String(name || "").trim();
  const variantName = raw.match(/^(.+?)\s+Variant(?:\s*:.*)?$/i);
  if (variantName) {
    const parent = variantName[1].trim();
    if (/^sorcerer\s*\/\s*wizard$/i.test(parent)) return "Wizard";
    return parent;
  }
  const labeled = raw.match(/^.+\s+\(variant\s+([^)]+)\)$/i);
  if (labeled) return labeled[1].trim();
  return "";
}

function stampClassVariant(record, system) {
  const classType = String(system.classType || "");
  const explicit = String(record.variantOf || system.variantOf || "").trim();
  if (/\bprestige\b/i.test(classType) && !explicit) return;
  const parent = explicit || inferClassVariantParent(record.name, system.description || record.description || "");
  if (!parent) {
    if (record.isVariant === true || system.isVariant === true || /\bvariant\b/i.test(classType)) system.isVariant = true;
    return;
  }
  system.variantOf = parent;
  system.isVariant = true;
  if (!/\bvariant\b/i.test(classType) && !/\bprestige\b/i.test(classType)) {
    system.classType = classType ? `${classType}, variant` : "base, variant";
  }
}

function abilityScore(value) {
  if (value && typeof value === "object") return Number(value.value);
  return Number(value);
}

function buildActorSystem(record) {
  const incoming = record.system && typeof record.system === "object" ? record.system : {};
  const system = mergePlain(createDefaultActorSystem(), incoming);

  const abilities = record.abilities || incoming.abilities;
  if (abilities && typeof abilities === "object") {
    for (const key of ["str", "dex", "con", "int", "wis", "cha"]) {
      const score = abilityScore(abilities[key]);
      if (Number.isFinite(score)) system.abilities[key].value = score;
    }
  }

  const hitDice = record.hitDice || record.hd || incoming.attributes?.hp?.formula;
  if (hitDice) system.attributes.hp.formula = String(hitDice);
  const hp = Number(record.hp ?? incoming.attributes?.hp?.value);
  const resolvedHp = Number.isFinite(hp) && hp > 0 ? hp : averageHitPoints(system.attributes.hp.formula);
  if (Number.isFinite(resolvedHp)) {
    system.attributes.hp.value = resolvedHp;
    system.attributes.hp.max = Number(record.hpMax ?? incoming.attributes?.hp?.max) || resolvedHp;
  }

  if (record.size) system.traits.size = String(record.size);
  const sizeKey = String(system.traits.size || "med");
  const sizeAttack = SIZE_ATTACK[sizeKey] ?? 0;
  const sizeGrapple = SIZE_GRAPPLE[sizeKey] ?? 0;
  const dexMod = abilityMod(system.abilities.dex?.value ?? 10);
  const strMod = abilityMod(system.abilities.str?.value ?? 10);
  const conMod = abilityMod(system.abilities.con?.value ?? 10);
  const wisMod = abilityMod(system.abilities.wis?.value ?? 10);

  const natural = Number(record.naturalArmor ?? incoming.attributes?.ac?.naturalArmor);
  if (Number.isFinite(natural)) system.attributes.ac.naturalArmor = natural;
  const ac = Number(record.ac ?? incoming.attributes?.ac?.normal);
  const touch = Number(record.touch ?? record.touchAc ?? incoming.attributes?.ac?.touch);
  const flat = Number(record.flatFooted ?? record.flatFootedAc ?? incoming.attributes?.ac?.flatFooted);
  if (Number.isFinite(ac) || Number.isFinite(touch)) {
    system.attributes.ac.bonuses ??= {};
    const touchBase = 10 + dexMod + sizeAttack;
    if (Number.isFinite(touch)) system.attributes.ac.bonuses.misc = touch - touchBase;
    const naturalNow = Number(system.attributes.ac.naturalArmor) || 0;
    const misc = Number(system.attributes.ac.bonuses.misc) || 0;
    if (Number.isFinite(ac)) {
      const derived = 10 + dexMod + sizeAttack + naturalNow + misc;
      system.attributes.ac.naturalArmor = naturalNow + (ac - derived);
      system.attributes.ac.normal = ac;
    }
    if (Number.isFinite(touch)) system.attributes.ac.touch = touch;
    if (Number.isFinite(flat)) system.attributes.ac.flatFooted = flat;
  }

  if (record.speed !== undefined || record.landSpeed !== undefined) {
    const speed = Number(record.landSpeed ?? record.speed);
    if (Number.isFinite(speed)) {
      system.attributes.speed.land.base = speed;
      system.attributes.speed.land.total = speed;
    }
  }
  const speeds = record.speeds || {};
  for (const mode of ["fly", "swim", "climb", "burrow"]) {
    const value = Number(speeds[mode]);
    if (!Number.isFinite(value)) continue;
    system.attributes.speed[mode].base = value;
    system.attributes.speed[mode].total = value;
  }
  if (speeds.maneuverability) system.attributes.speed.fly.maneuverability = String(speeds.maneuverability);

  const initiative = Number(record.initiative ?? record.init);
  if (Number.isFinite(initiative)) system.attributes.init.bonus = initiative - dexMod;

  const bab = Number(record.bab ?? incoming.attributes?.bab?.value);
  if (Number.isFinite(bab)) {
    system.attributes.bab.value = bab;
    system.attributes.bab.effectBonus = bab;
    system.attributes.bab.total = bab;
  }
  const grapple = Number(record.grapple);
  if (Number.isFinite(grapple)) {
    const babNow = Number(system.attributes.bab.total) || 0;
    system.attributes.grapple.effectBonus = grapple - (babNow + strMod + sizeGrapple);
    system.attributes.grapple.value = grapple;
    system.attributes.grapple.total = grapple;
  }
  const sr = Number(record.sr ?? record.spellResistance);
  if (Number.isFinite(sr)) system.attributes.sr.value = sr;
  if (record.reach !== undefined && record.reach !== "") system.traits.reachOverride = Number(record.reach);

  const printedSaves = { fort: record.fort, ref: record.ref, will: record.will };
  const saveMods = { fort: conMod, ref: dexMod, will: wisMod };
  for (const key of ["fort", "ref", "will"]) {
    const printed = Number(printedSaves[key]);
    if (!Number.isFinite(printed)) continue;
    system.attributes.savingThrows[key].base = printed - saveMods[key];
    system.attributes.savingThrows[key].total = printed;
  }

  if (record.cr !== undefined) system.details.cr = String(record.cr);
  if (record.source) system.details.source = String(record.source);
  if (record.alignment) system.details.alignment = String(record.alignment);
  if (record.creatureType || record.typeLabel) system.details.creatureType = String(record.creatureType || record.typeLabel);
  const biography = textToHtml(descriptionOf(record) || system.details.biography);
  if (biography) system.details.biography = biography;
  return system;
}

function normalizeEmbeddedItems(items) {
  if (!Array.isArray(items)) return [];
  const embedded = [];
  for (const item of items) {
    const parsed = normalizeRecord(item, item?.kind || "");
    if (!parsed.error && parsed.documentName === "Item") embedded.push(parsed.data);
  }
  return embedded;
}

function normalizeRecord(record, forcedKind = "") {
  if (!record || typeof record !== "object") return { error: "Record is not an object." };
  const name = String(record.name || record.title || "").trim();
  if (!name) return { error: "Record is missing a name." };

  const foundryType = String(record.type || "");
  const useFoundryShape = looksLikeFoundryDocument(record) && !forcedKind;

  if (useFoundryShape && ACTOR_TYPES.has(foundryType)) {
    return {
      documentName: "Actor",
      data: {
        name,
        type: foundryType,
        img: record.img || "icons/svg/mystery-man.svg",
        system: buildActorSystem(record),
        items: normalizeEmbeddedItems(record.items),
        flags: record.flags && typeof record.flags === "object" ? record.flags : undefined,
      },
    };
  }

  if (useFoundryShape && ITEM_TYPES.has(foundryType)) {
    return {
      documentName: "Item",
      data: {
        name,
        type: foundryType,
        img: record.img || DEFAULT_ITEM_IMG[foundryType],
        system: buildItemSystem(record, foundryType),
        flags: record.flags && typeof record.flags === "object" ? record.flags : undefined,
      },
    };
  }

  const info = kindInfo(forcedKind || record.kind || record.type);
  if (!info) return { error: `${name}: unknown kind or type.` };

  if (info.documentName === "Actor") {
    return {
      documentName: "Actor",
      data: {
        name,
        type: info.type,
        img: record.img || "icons/svg/mystery-man.svg",
        system: buildActorSystem(record),
        items: normalizeEmbeddedItems(record.items),
      },
    };
  }

  return {
    documentName: "Item",
    data: {
      name,
      type: info.type,
      img: record.img || DEFAULT_ITEM_IMG[info.type],
      system: buildItemSystem(record, info.type, info.featureType),
    },
  };
}

function collectRecords(payload) {
  const rows = [];
  if (Array.isArray(payload)) {
    for (const record of payload) rows.push({ record, kind: "" });
    return rows;
  }
  if (!payload || typeof payload !== "object") return rows;

  if (looksLikeFoundryDocument(payload) || payload.kind || payload.name) {
    rows.push({ record: payload, kind: payload.kind || "" });
    return rows;
  }

  for (const key of COLLECTION_KEYS) {
    if (!Array.isArray(payload[key])) continue;
    for (const record of payload[key]) {
      const kind = record?.kind || (looksLikeFoundryDocument(record) ? "" : key === "actors" ? "actors" : "");
      rows.push({ record, kind });
    }
  }

  for (const [key, value] of Object.entries(payload)) {
    if (!Array.isArray(value) || COLLECTION_KEYS.includes(key)) continue;
    if (!kindInfo(key)) continue;
    for (const record of value) rows.push({ record, kind: key });
  }
  return rows;
}

export function parseImportJson(payload) {
  const documents = [];
  const errors = [];
  const rows = collectRecords(payload);
  if (!rows.length) errors.push("No importable records were found in this JSON.");
  rows.forEach((row, index) => {
    const parsed = normalizeRecord(row.record, row.kind);
    if (parsed.error) errors.push(`Record ${index + 1}: ${parsed.error}`);
    else documents.push(parsed);
  });
  const counts = {};
  for (const doc of documents) {
    const key = `${doc.documentName}:${doc.data.type}`;
    counts[key] = (counts[key] || 0) + 1;
  }
  return { documents, errors, counts };
}
