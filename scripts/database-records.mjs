/**
 * Turn database tables into import records.
 * A Drupal rules database contributes names, mechanics, and the text stored on each entry.
 */

const KIND_BY_TABLE = {
  spell: "spell",
  spells: "spell",
  power: "power",
  powers: "power",
  feat: "feat",
  feats: "feat",
  class: "class",
  classes: "class",
  race: "race",
  races: "race",
  template: "template",
  templates: "template",
  feature: "feature",
  features: "feature",
  domain: "domain",
  domains: "domain",
  deity: "deity",
  deities: "deity",
  item: "item",
  items: "item",
  equipment: "equipment",
  weapon: "weapon",
  weapons: "weapon",
  armor: "armor",
  monster: "monster",
  monsters: "monster",
  npc: "npc",
  skill: "skill",
  skills: "skill",
};

const NODE_KIND = {
  dnd_spell: "spell",
  dnd_feat: "feat",
  dnd_monster_npc: "monster",
  dnd_character_class: "class",
  dnd_item: "item",
  dnd_deities: "deity",
  dnd_spell_domain: "domain",
  dnd_race: "race",
  dnd_skill: "skill",
};

const SIZE_BY_CODE = {
  1: "fine",
  2: "dim",
  3: "tiny",
  4: "sm",
  5: "med",
  6: "lg",
  7: "huge",
  8: "grg",
  9: "col",
  10: "col",
};

const SLOT_BY_CODE = {
  1: "body",
  2: "armor",
  3: "armor",
  4: "held",
  5: "ring",
  6: "ammunition",
  7: "weapon",
  8: "arms",
  9: "face",
  10: "feet",
  11: "hands",
  12: "head",
  13: "shoulders",
  14: "throat",
  15: "torso",
  16: "waist",
  17: "other",
};

const BAB_BY_CODE = { FIG: "high", CLR: "med", WIZ: "low", high: "high", med: "med", low: "low" };

const ABILITY_WORDS = {
  strength: "str",
  dexterity: "dex",
  constitution: "con",
  intelligence: "int",
  wisdom: "wis",
  charisma: "cha",
};

function column(row, names) {
  for (const name of names) {
    if (row[name] !== undefined && row[name] !== null && row[name] !== "") return row[name];
    const found = Object.keys(row).find((key) => key.toLowerCase() === name.toLowerCase());
    if (found && row[found] !== undefined && row[found] !== null && row[found] !== "") return row[found];
  }
  return undefined;
}

function fieldMap(tables, tableName, valueColumns) {
  const map = new Map();
  const table = tables.get(tableName);
  if (!table) return map;
  for (const row of table.rows) {
    if (Number(row.deleted) === 1) continue;
    const id = Number(row.entity_id);
    if (!Number.isFinite(id)) continue;
    const value = column(row, valueColumns);
    if (value === undefined) continue;
    if (!map.has(id)) map.set(id, []);
    map.get(id).push({ delta: Number(row.delta) || 0, value });
  }
  for (const list of map.values()) list.sort((a, b) => a.delta - b.delta);
  return map;
}

function firstValue(map, id) {
  return map.get(id)?.[0]?.value;
}

function allValues(map, id) {
  return (map.get(id) || []).map((entry) => entry.value);
}

function plainText(value) {
  return String(value ?? "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function htmlText(value) {
  return String(value ?? "").trim();
}

function section(title, value) {
  const html = htmlText(value);
  if (!html) return "";
  if (!title) return html;
  return `<h3>${title}</h3>${html}`;
}

function joinHtml(parts) {
  return parts.map((part) => String(part || "").trim()).filter(Boolean).join("");
}

function includesPlain(haystack, needle) {
  const outer = plainText(haystack).toLowerCase();
  const inner = plainText(needle).toLowerCase();
  return Boolean(inner) && outer.includes(inner);
}

function catalogNames(tables) {
  const names = new Map();
  const nodes = tables.get("drupal_node_field_data");
  for (const row of nodes?.rows || []) {
    if (Number(row.status) === 0) continue;
    names.set(Number(row.nid), String(row.title || "").trim());
  }
  const terms = tables.get("drupal_taxonomy_term_field_data");
  for (const row of terms?.rows || []) {
    names.set(`term:${Number(row.tid)}`, String(row.name || "").trim());
    if (!names.has(Number(row.tid))) names.set(Number(row.tid), String(row.name || "").trim());
  }
  return names;
}

function lookupName(names, id) {
  const key = Number(id);
  return names.get(key) || names.get(`term:${key}`) || "";
}

function lookupNames(names, map, id) {
  return allValues(map, id).map((value) => lookupName(names, value)).filter(Boolean);
}

function numberOrUndefined(value) {
  if (value === undefined || value === null || value === "") return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function hitDiceParts(value) {
  const text = String(value ?? "").replace(/\u00a0/g, " ").trim();
  const hpMatch = text.match(/\((\d+)\s*hp\)/i);
  const formula = text.split("(")[0].replace(/\s+/g, "").trim();
  return {
    formula: formula || text,
    hp: hpMatch ? Number(hpMatch[1]) : undefined,
  };
}

function parseSpeedExtra(value) {
  const text = plainText(value).toLowerCase();
  const speeds = {};
  for (const mode of ["fly", "swim", "climb", "burrow"]) {
    const match = text.match(new RegExp(`${mode}\\s*(\\d+)\\s*(?:ft|feet)?`));
    if (match) speeds[mode] = Number(match[1]);
  }
  const maneuver = text.match(/\((perfect|good|average|poor|clumsy)\)/);
  if (maneuver && speeds.fly !== undefined) speeds.maneuverability = maneuver[1];
  return speeds;
}

function parseAbilityAdjustments(text) {
  const abilities = {};
  const pattern = /([+-]\d+)\s+(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)\b/gi;
  let match = pattern.exec(text);
  while (match) {
    abilities[ABILITY_WORDS[match[2].toLowerCase()]] = Number(match[1]);
    match = pattern.exec(text);
  }
  return abilities;
}

function parseWeaponStats(text) {
  const stats = {};
  const damage = text.match(/\bDamage\b\s*[:\-]?\s*(\d+d\d+(?:\s*[+-]\s*\d+)?)/i);
  if (damage) stats.damageFormula = damage[1].replace(/\s+/g, "");
  else {
    const formulas = [...text.matchAll(/\b(\d+d\d+(?:\s*[+-]\s*\d+)?)\b/gi)].map((match) => match[1].replace(/\s+/g, ""));
    const unique = [...new Set(formulas)];
    if (unique.length === 1) stats.damageFormula = unique[0];
  }
  const damageType = text.match(/\b(bludgeoning|piercing|slashing)(?:\s+(?:and|or)\s+(bludgeoning|piercing|slashing))?/i);
  if (damageType) stats.damageType = damageType[0].toLowerCase();
  const critical = text.match(/\b(?:Critical|Crit)\b[^0-9]{0,16}(\d+)\s*[-–]\s*20(?:\s*\/\s*[x×]\s*(\d+))?/i)
    || text.match(/\b(19|18)\s*[-–]\s*20\s*\/\s*[x×]\s*([234])/);
  if (critical) {
    stats.critRange = Number(critical[1]);
    if (critical[2]) stats.critMultiplier = Number(critical[2]);
  } else {
    const multiplier = text.match(/\bCritical\b[^x×\n]{0,24}[x×]\s*(\d+)/i);
    if (multiplier) stats.critMultiplier = Number(multiplier[1]);
  }
  return stats;
}

function parseArmorStats(text) {
  const stats = {};
  const armor = text.match(/\bArmor Bonus\b\s*[:\-]?\s*\+?(\d+)/i);
  const shield = text.match(/\bShield Bonus\b\s*[:\-]?\s*\+?(\d+)/i);
  if (armor) stats.acBonus = Number(armor[1]);
  else if (shield) {
    stats.acBonus = Number(shield[1]);
    stats.armorType = "shield";
    stats.slot = "shield";
  }
  const maxDex = text.match(/\b(?:Maximum|Max)\s*Dex(?:terity)?(?:\s*Bonus)?\b\s*[:\-]?\s*\+?(\d+)/i);
  if (maxDex) stats.maxDex = Number(maxDex[1]);
  const check = text.match(/\bArmor Check Penalty\b\s*[:\-]?\s*-?(\d+)/i);
  if (check) stats.checkPenalty = Number(check[1]);
  const failure = text.match(/\bArcane Spell Failure\b\s*[:\-]?\s*(\d+)\s*%?/i);
  if (failure) stats.arcaneSpellFailure = Number(failure[1]);
  const enhancement = text.match(/\+(\d+)\s+(?:[a-z]+\s+){0,3}(?:armor|shield)\b/i)
    || text.match(/\b(?:armor|shield)\s+\+(\d+)\b/i);
  if (enhancement) stats.enhancement = Number(enhancement[1]);
  if (/\bheavy armor\b/i.test(text)) stats.armorType = "heavy";
  else if (/\bmedium armor\b/i.test(text)) stats.armorType = "medium";
  else if (/\blight armor\b/i.test(text)) stats.armorType = "light";
  return stats;
}

function itemKind(slotCode, typeCode, name) {
  if (slotCode === 7) return "weapon";
  if (slotCode === 2 || slotCode === 3) return "armor";
  if (typeCode === "ALC") return "consumable";
  if (slotCode === 3 && /shield/i.test(name)) return "armor";
  return "item";
}

function spellSave(text) {
  const plain = plainText(text);
  const lower = plain.toLowerCase();
  let ability = "";
  if (/\bnone\b/.test(lower) || lower === "no") ability = "none";
  else if (lower.includes("fort")) ability = "fort";
  else if (lower.includes("ref")) ability = "ref";
  else if (lower.includes("will")) ability = "will";
  return { ability, half: /\bhalf\b/.test(lower), text: plain };
}

function domainSpellMap(tables, names) {
  const domains = fieldMap(tables, "drupal_node__field_ref_spell_domain_id", ["field_ref_spell_domain_id_target_id"]);
  const levels = fieldMap(tables, "drupal_node__field_spell_domain_level", ["field_spell_domain_level_value"]);
  const byDomain = new Map();
  const nodes = tables.get("drupal_node_field_data")?.rows || [];
  for (const node of nodes) {
    if (String(node.type) !== "dnd_spell" || Number(node.status) === 0) continue;
    const id = Number(node.nid);
    const refs = domains.get(id) || [];
    const lvls = levels.get(id) || [];
    refs.forEach((entry, index) => {
      const domainId = Number(entry.value);
      const level = Number(lvls[index]?.value ?? lvls[0]?.value);
      if (!Number.isFinite(domainId) || !Number.isFinite(level)) return;
      if (!byDomain.has(domainId)) byDomain.set(domainId, {});
      const spells = byDomain.get(domainId);
      if (!spells[level]) spells[level] = String(node.title || "").trim();
    });
  }
  return byDomain;
}

function drupalRecords(tables) {
  const records = [];
  const names = catalogNames(tables);
  const nodes = tables.get("drupal_node_field_data")?.rows || [];
  const domainSpells = domainSpellMap(tables, names);

  const school = fieldMap(tables, "drupal_node__field_ref_dnd_spell_school_id", ["field_ref_dnd_spell_school_id_target_id"]);
  const schoolCode = fieldMap(tables, "drupal_node__field_dnd_spell_school_id", ["field_dnd_spell_school_id_value"]);
  const cast = fieldMap(tables, "drupal_node__field_spell_casting_time", ["field_spell_casting_time_value"]);
  const range = fieldMap(tables, "drupal_node__field_dnd_range", ["field_dnd_range_value"]);
  const save = fieldMap(tables, "drupal_node__field_dnd_saving_throw", ["field_dnd_saving_throw_value"]);
  const sr = fieldMap(tables, "drupal_node__field_spell_resistance", ["field_spell_resistance_value"]);
  const duration = fieldMap(tables, "drupal_node__field_spell_duration", ["field_spell_duration_value"]);
  const components = fieldMap(tables, "drupal_node__field_spell_components", ["field_spell_components_value"]);
  const area = fieldMap(tables, "drupal_node__field_dnd_area", ["field_dnd_area_value"]);
  const effect = fieldMap(tables, "drupal_node__field_spell_effect", ["field_spell_effect_value"]);
  const target = fieldMap(tables, "drupal_node__field_dnd_target_type", ["field_dnd_target_type_value"]);
  const classRef = fieldMap(tables, "drupal_node__field_ref_dnd_char_class_id", ["field_ref_dnd_char_class_id_target_id"]);
  const classLevel = fieldMap(tables, "drupal_node__field_spell_character_class_lvl", ["field_spell_character_class_lvl_value"]);
  const book = fieldMap(tables, "drupal_node__field_ref_rulebook_id", ["field_ref_rulebook_id_target_id"]);
  const prereq = fieldMap(tables, "drupal_node__field_requirement_text", ["field_requirement_text_value"]);
  const rulePrereq = fieldMap(tables, "drupal_node__field_rule_prerequisite", ["field_rule_prerequisite_value"]);
  const description = fieldMap(tables, "drupal_node__field_description", ["field_description_value"]);
  const benefit = fieldMap(tables, "drupal_node__field_rule_benefit", ["field_rule_benefit_value"]);
  const special = fieldMap(tables, "drupal_node__field_rule_special", ["field_rule_special_value"]);
  const normal = fieldMap(tables, "drupal_node__field_rule_normal", ["field_rule_normal_value"]);
  const check = fieldMap(tables, "drupal_node__field_rule_check", ["field_rule_check_value"]);
  const action = fieldMap(tables, "drupal_node__field_rule_action", ["field_rule_action_value"]);
  const featCategory = fieldMap(tables, "drupal_node__field_ref_featcategory_id", ["field_ref_featcategory_id_target_id"]);
  const hitDie = fieldMap(tables, "drupal_node__field_hit_die_size", ["field_hit_die_size_value"]);
  const babType = fieldMap(tables, "drupal_node__field_base_attack_type", ["field_base_attack_type_value"]);
  const skillPoints = fieldMap(tables, "drupal_node__field_dnd_char_class_skill_point", ["field_dnd_char_class_skill_point_value"]);
  const fortType = fieldMap(tables, "drupal_node__field_base_fort_save_type", ["field_base_fort_save_type_value"]);
  const refType = fieldMap(tables, "drupal_node__field_base_reflex_save_type", ["field_base_reflex_save_type_value"]);
  const willType = fieldMap(tables, "drupal_node__field_base_will_save_type", ["field_base_will_save_type_value"]);
  const prestige = fieldMap(tables, "drupal_node__field_is_prestige_class", ["field_is_prestige_class_value"]);
  const classSkills = fieldMap(tables, "drupal_node__field_ref_dnd_char_class_skills", ["field_ref_dnd_char_class_skills_target_id"]);
  const startingGold = fieldMap(tables, "drupal_node__field_starting_gold", ["field_starting_gold_value"]);
  const classFeatures = fieldMap(tables, "drupal_node__field_dnd_char_class_features", ["field_dnd_char_class_features_value"]);
  const classAdvancement = fieldMap(tables, "drupal_node__field_dnd_char_class_advancement", ["field_dnd_char_class_advancement_value"]);
  const reqBab = fieldMap(tables, "drupal_node__field_req_base_attack_bonus", ["field_req_base_attack_bonus_value"]);
  const reqSpecial = fieldMap(tables, "drupal_node__field_req_special_prerequisite", ["field_req_special_prerequisite_value"]);
  const price = fieldMap(tables, "drupal_node__field_price_gp", ["field_price_gp_value"]);
  const weight = fieldMap(tables, "drupal_node__field_weight", ["field_weight_value"]);
  const itemType = fieldMap(tables, "drupal_node__field_dnd_item_type", ["field_dnd_item_type_value"]);
  const bodySlot = fieldMap(tables, "drupal_node__field_dnd_body_slot", ["field_dnd_body_slot_value"]);
  const casterLevel = fieldMap(tables, "drupal_node__field_caster_level", ["field_caster_level_value"]);
  const itemLevel = fieldMap(tables, "drupal_node__field_item_level", ["field_item_level_value"]);
  const priceBonus = fieldMap(tables, "drupal_node__field_item_price_bonus", ["field_item_price_bonus_value"]);
  const construction = fieldMap(tables, "drupal_node__field_dnd_construction", ["field_dnd_construction_value"]);
  const ac = fieldMap(tables, "drupal_node__field_dnd_armor_class", ["field_dnd_armor_class_value"]);
  const touch = fieldMap(tables, "drupal_node__field_dnd_touch_armor_class", ["field_dnd_touch_armor_class_value"]);
  const flat = fieldMap(tables, "drupal_node__field_dnd_flatfooted_armor_class", ["field_dnd_flatfooted_armor_class_value"]);
  const hd = fieldMap(tables, "drupal_node__field_hit_dice_string", ["field_hit_dice_string_value"]);
  const cr = fieldMap(tables, "drupal_node__field_challenge_rating", ["field_challenge_rating_value"]);
  const crSuffix = fieldMap(tables, "drupal_node__field_challenge_rating_suffix", ["field_challenge_rating_suffix_value"]);
  const size = fieldMap(tables, "drupal_node__field_dnd_size", ["field_dnd_size_value"]);
  const speed = fieldMap(tables, "drupal_node__field_dnd_speed", ["field_dnd_speed_value"]);
  const speedExtra = fieldMap(tables, "drupal_node__field_dnd_speed_extra", ["field_dnd_speed_extra_value"]);
  const alignment = fieldMap(tables, "drupal_node__field_dnd_alignment", ["field_dnd_alignment_value"]);
  const la = fieldMap(tables, "drupal_node__field_level_adjustment", ["field_level_adjustment_value"]);
  const trained = fieldMap(tables, "drupal_node__field_skill_trained_only", ["field_skill_trained_only_value"]);
  const acp = fieldMap(tables, "drupal_node__field_skill_armor_check_penalty", ["field_skill_armor_check_penalty_value"]);
  const skillAbility = fieldMap(tables, "drupal_node__field_dnd_base_skill", ["field_dnd_base_skill_value"]);
  const initiative = fieldMap(tables, "drupal_node__field_initiative", ["field_initiative_value"]);
  const monsterBab = fieldMap(tables, "drupal_node__field_base_attack_bonus", ["field_base_attack_bonus_value"]);
  const fortSave = fieldMap(tables, "drupal_node__field_fortitude_save", ["field_fortitude_save_value"]);
  const refSave = fieldMap(tables, "drupal_node__field_reflex_save", ["field_reflex_save_value"]);
  const willSave = fieldMap(tables, "drupal_node__field_will_save", ["field_will_save_value"]);
  const naturalArmor = fieldMap(tables, "drupal_node__field_dnd_natural_armor", ["field_dnd_natural_armor_value"]);
  const monsterSr = fieldMap(tables, "drupal_node__field_dnd_sr", ["field_dnd_sr_value"]);
  const grapple = fieldMap(tables, "drupal_node__field_grapple_bonus", ["field_grapple_bonus_value"]);
  const reach = fieldMap(tables, "drupal_node__field_dnd_reach", ["field_dnd_reach_value"]);
  const monsterAbilities = fieldMap(tables, "drupal_node__field_abilities", ["field_abilities_value"]);
  const combat = fieldMap(tables, "drupal_node__field_dnd_combat", ["field_dnd_combat_value"]);
  const attack = fieldMap(tables, "drupal_node__field_attack_string", ["field_attack_string_value"]);
  const fullAttack = fieldMap(tables, "drupal_node__field_full_attack_string", ["field_full_attack_string_value"]);
  const raceType = fieldMap(tables, "drupal_node__field_ref_dnd_racetype_id", ["field_ref_dnd_racetype_id_target_id"]);
  const racialTraits = fieldMap(tables, "drupal_node__field_dnd_racial_traits", ["field_dnd_racial_traits_value"]);
  const racialHd = fieldMap(tables, "drupal_node__field_racial_hit_dice_count", ["field_racial_hit_dice_count_value"]);
  const languages = fieldMap(tables, "drupal_node__field_ref_dnd_language_id", ["field_ref_dnd_language_id_target_id"]);
  const bonusLanguages = fieldMap(tables, "drupal_node__field_ref_dnd_language_id_bonus", ["field_ref_dnd_language_id_bonus_target_id"]);
  const domainPower = fieldMap(tables, "drupal_node__field_dnd_spell_domain_power", ["field_dnd_spell_domain_power_value"]);
  const dogma = fieldMap(tables, "drupal_node__field_dogma", ["field_dogma_value"]);
  const clergy = fieldMap(tables, "drupal_node__field_deity_clergy_and_temples", ["field_deity_clergy_and_temples_value"]);
  const portfolio = fieldMap(tables, "drupal_node__field_deity_portfolio_extra", ["field_deity_portfolio_extra_value"]);
  const symbol = fieldMap(tables, "drupal_node__field_symbol", ["field_symbol_value"]);
  const clericAlignment = fieldMap(tables, "drupal_node__field_deity_cleric_alignment", ["field_deity_cleric_alignment_value"]);
  const abilities = {
    str: fieldMap(tables, "drupal_node__field_ability_str", ["field_ability_str_value"]),
    dex: fieldMap(tables, "drupal_node__field_ability_dex", ["field_ability_dex_value"]),
    con: fieldMap(tables, "drupal_node__field_ability_con", ["field_ability_con_value"]),
    int: fieldMap(tables, "drupal_node__field_ability_int", ["field_ability_int_value"]),
    wis: fieldMap(tables, "drupal_node__field_ability_wis", ["field_ability_wis_value"]),
    cha: fieldMap(tables, "drupal_node__field_ability_cha", ["field_ability_cha_value"]),
  };

  for (const node of nodes) {
    if (Number(node.status) === 0) continue;
    const kind = NODE_KIND[String(node.type || "")];
    const name = String(node.title || "").trim();
    if (!kind || !name) continue;
    const id = Number(node.nid);
    const record = { kind, name };
    const source = lookupName(names, firstValue(book, id));
    if (source) record.source = source;
    const body = htmlText(firstValue(description, id));

    if (kind === "spell") {
      const levels = classLevel.get(id) || [];
      const refs = classRef.get(id) || [];
      const parts = [];
      let lowest = null;
      levels.forEach((entry, index) => {
        const level = Number(entry.value);
        if (Number.isFinite(level)) lowest = lowest == null ? level : Math.min(lowest, level);
        const className = lookupName(names, refs[index]?.value ?? refs[0]?.value);
        if (className && Number.isFinite(level)) parts.push(`${className} ${level}`);
      });
      if (lowest != null) record.spellLevel = lowest;
      if (parts.length) record.classLevels = parts.join(", ");
      const schoolName = lookupName(names, firstValue(school, id) ?? firstValue(schoolCode, id));
      if (schoolName) record.school = schoolName;
      if (firstValue(cast, id)) record.castingTime = plainText(firstValue(cast, id));
      if (firstValue(range, id)) record.range = plainText(firstValue(range, id));
      const saveInfo = spellSave(firstValue(save, id));
      if (saveInfo.ability || saveInfo.text) {
        record.system = { save: { ability: saveInfo.ability, half: saveInfo.half } };
      }
      if (firstValue(sr, id) !== undefined) record.spellResistance = plainText(firstValue(sr, id));
      const header = [];
      if (plainText(firstValue(duration, id))) header.push(`<p><strong>Duration:</strong> ${plainText(firstValue(duration, id))}</p>`);
      if (plainText(firstValue(components, id))) header.push(`<p><strong>Components:</strong> ${plainText(firstValue(components, id))}</p>`);
      if (plainText(firstValue(area, id))) header.push(`<p><strong>Area:</strong> ${plainText(firstValue(area, id))}</p>`);
      if (plainText(firstValue(effect, id))) header.push(`<p><strong>Effect:</strong> ${plainText(firstValue(effect, id))}</p>`);
      if (plainText(firstValue(target, id))) header.push(`<p><strong>Target:</strong> ${plainText(firstValue(target, id))}</p>`);
      if (saveInfo.text) header.push(`<p><strong>Saving Throw:</strong> ${saveInfo.text}</p>`);
      if (record.spellResistance) header.push(`<p><strong>Spell Resistance:</strong> ${record.spellResistance}</p>`);
      record.description = joinHtml([...header, body]);
    }

    if (kind === "feat") {
      const requirement = plainText(firstValue(prereq, id) || firstValue(rulePrereq, id));
      if (requirement) record.prerequisites = requirement;
      const categories = lookupNames(names, featCategory, id);
      if (categories.length) record.featType = categories.join(", ");
      const benefitHtml = htmlText(firstValue(benefit, id));
      const specialHtml = htmlText(firstValue(special, id));
      const normalHtml = htmlText(firstValue(normal, id));
      record.description = joinHtml([
        body,
        benefitHtml && !includesPlain(body, benefitHtml) ? section("Benefit", benefitHtml) : "",
        normalHtml && !includesPlain(body, normalHtml) ? section("Normal", normalHtml) : "",
        specialHtml && !includesPlain(`${body}${benefitHtml}`, specialHtml) ? section("Special", specialHtml) : "",
      ]);
    }

    if (kind === "class") {
      if (firstValue(hitDie, id)) record.hitDie = `d${firstValue(hitDie, id)}`;
      if (firstValue(babType, id)) record.bab = BAB_BY_CODE[String(firstValue(babType, id))] || String(firstValue(babType, id));
      if (firstValue(skillPoints, id) !== undefined) record.skillRanksPerLevel = Number(firstValue(skillPoints, id));
      record.classType = Number(firstValue(prestige, id)) === 1 ? "prestige" : "base";
      const skills = lookupNames(names, classSkills, id);
      if (skills.length) record.classSkills = skills;
      const gold = plainText(firstValue(startingGold, id));
      if (gold) record.startingGold = gold;
      const requirements = {};
      const babReq = numberOrUndefined(firstValue(reqBab, id));
      if (babReq !== undefined) requirements.req_bab = babReq;
      const specialReq = plainText(firstValue(reqSpecial, id) || firstValue(prereq, id));
      if (specialReq && specialReq.toLowerCase() !== "none") requirements.req_special = specialReq;
      if (Object.keys(requirements).length) record.requirements = requirements;
      record.system = {
        saves: {
          fort: Number(firstValue(fortType, id)) === 1 ? "high" : "low",
          ref: Number(firstValue(refType, id)) === 1 ? "high" : "low",
          will: Number(firstValue(willType, id)) === 1 ? "high" : "low",
        },
      };
      record.description = joinHtml([
        section("Advancement", firstValue(classAdvancement, id)),
        section("Class Features", firstValue(classFeatures, id)),
        body,
      ]);
    }

    if (kind === "item") {
      const typeCode = String(firstValue(itemType, id) || "");
      const slotCode = numberOrUndefined(firstValue(bodySlot, id));
      record.kind = itemKind(slotCode, typeCode, name);
      if (firstValue(price, id) !== undefined) record.price = Number(firstValue(price, id));
      if (firstValue(weight, id) !== undefined) record.weight = Number(firstValue(weight, id));
      const slot = SLOT_BY_CODE[slotCode] || "";
      if (slot) record.slot = slot;
      const text = plainText(body);
      const system = {};
      if (typeCode) system.itemType = typeCode;
      if (record.kind === "weapon") {
        Object.assign(system, parseWeaponStats(text));
        if (!system.damageFormula) system.damageFormula = "";
        const bonus = numberOrUndefined(firstValue(priceBonus, id));
        if (bonus !== undefined && bonus > 0 && bonus <= 10) {
          system.enhancement = bonus;
          system.magic = true;
        }
      } else if (record.kind === "armor") {
        Object.assign(system, parseArmorStats(text));
        if (slotCode === 3 && /shield/i.test(name)) {
          system.armorType = "shield";
          system.slot = "shield";
        }
        const bonus = numberOrUndefined(firstValue(priceBonus, id));
        if (bonus !== undefined && bonus > 0 && bonus <= 10) system.enhancement = bonus;
      } else {
        if (slot === "ring") system.equipmentType = "ring";
        else if (typeCode === "MAG" || typeCode === "PSI" || typeCode === "ART") system.equipmentType = "wondrous";
      }
      if (Object.keys(system).length) record.system = system;
      const header = [];
      const cl = numberOrUndefined(firstValue(casterLevel, id));
      const il = numberOrUndefined(firstValue(itemLevel, id));
      if (cl !== undefined) header.push(`<p><strong>Caster Level:</strong> ${cl}</p>`);
      if (il !== undefined) header.push(`<p><strong>Item Level:</strong> ${il}</p>`);
      record.description = joinHtml([...header, body, section("Construction", firstValue(construction, id))]);
    }

    if (kind === "monster") {
      if (firstValue(ac, id) !== undefined) record.ac = Number(firstValue(ac, id));
      if (firstValue(touch, id) !== undefined) record.touch = Number(firstValue(touch, id));
      if (firstValue(flat, id) !== undefined) record.flatFooted = Number(firstValue(flat, id));
      const dice = hitDiceParts(firstValue(hd, id));
      if (dice.formula) record.hitDice = dice.formula;
      if (dice.hp !== undefined) record.hp = dice.hp;
      if (firstValue(cr, id) !== undefined) {
        record.cr = `${firstValue(cr, id)}${firstValue(crSuffix, id) ? ` ${firstValue(crSuffix, id)}` : ""}`;
      }
      if (firstValue(size, id) !== undefined) record.size = SIZE_BY_CODE[Number(firstValue(size, id))] || String(firstValue(size, id));
      if (firstValue(speed, id) !== undefined) record.speed = Number(firstValue(speed, id));
      if (firstValue(alignment, id)) record.alignment = String(firstValue(alignment, id));
      const typeName = lookupName(names, firstValue(raceType, id));
      if (typeName) record.creatureType = typeName;
      if (firstValue(initiative, id) !== undefined) record.initiative = Number(firstValue(initiative, id));
      if (firstValue(monsterBab, id) !== undefined) record.bab = Number(firstValue(monsterBab, id));
      if (firstValue(fortSave, id) !== undefined) record.fort = Number(firstValue(fortSave, id));
      if (firstValue(refSave, id) !== undefined) record.ref = Number(firstValue(refSave, id));
      if (firstValue(willSave, id) !== undefined) record.will = Number(firstValue(willSave, id));
      if (firstValue(naturalArmor, id) !== undefined) record.naturalArmor = Number(firstValue(naturalArmor, id));
      if (firstValue(monsterSr, id) !== undefined) record.sr = Number(firstValue(monsterSr, id));
      if (firstValue(grapple, id) !== undefined) record.grapple = Number(firstValue(grapple, id));
      if (firstValue(reach, id) !== undefined) record.reach = Number(firstValue(reach, id));
      const extra = parseSpeedExtra(firstValue(speedExtra, id));
      if (Object.keys(extra).length) record.speeds = extra;
      const scores = {};
      for (const [key, map] of Object.entries(abilities)) {
        if (firstValue(map, id) !== undefined) scores[key] = Number(firstValue(map, id));
      }
      if (Object.keys(scores).length) record.abilities = scores;
      record.description = joinHtml([
        body,
        section("Combat", firstValue(combat, id)),
        plainText(firstValue(attack, id)) ? `<p><strong>Attack:</strong> ${plainText(firstValue(attack, id))}</p>` : "",
        plainText(firstValue(fullAttack, id)) ? `<p><strong>Full Attack:</strong> ${plainText(firstValue(fullAttack, id))}</p>` : "",
        htmlText(firstValue(monsterAbilities, id)) && !includesPlain(body, firstValue(monsterAbilities, id))
          ? section("Abilities", firstValue(monsterAbilities, id))
          : "",
      ]);
    }

    if (kind === "race") {
      if (firstValue(size, id) !== undefined) record.size = SIZE_BY_CODE[Number(firstValue(size, id))] || String(firstValue(size, id));
      if (firstValue(speed, id) !== undefined) record.speed = Number(firstValue(speed, id));
      if (firstValue(la, id) !== undefined) record.levelAdjustment = firstValue(la, id);
      if (firstValue(racialHd, id) !== undefined) record.racialHitDice = Number(firstValue(racialHd, id));
      const traits = htmlText(firstValue(racialTraits, id));
      const adjustments = parseAbilityAdjustments(`${plainText(body)} ${plainText(traits)}`);
      if (Object.keys(adjustments).length) record.system = { abilities: adjustments };
      const spoken = lookupNames(names, languages, id);
      const bonus = lookupNames(names, bonusLanguages, id);
      if (spoken.length) record.system = { ...(record.system || {}), automaticLanguages: spoken.join(", ") };
      if (bonus.length) record.system = { ...(record.system || {}), bonusLanguages: bonus.join(", ") };
      record.description = joinHtml([
        body,
        traits && !includesPlain(body, traits) ? section("Racial Traits", traits) : "",
      ]);
    }

    if (kind === "skill") {
      record.system = {
        ability: String(firstValue(skillAbility, id) || ""),
        trainedOnly: Boolean(Number(firstValue(trained, id))),
        armorCheck: Boolean(Number(firstValue(acp, id))),
      };
      record.description = joinHtml([
        body,
        section("Check", firstValue(check, id)),
        section("Action", firstValue(action, id)),
        section("Special", firstValue(special, id)),
      ]);
    }

    if (kind === "deity" || kind === "domain") {
      record.featureType = kind;
    }

    if (kind === "domain") {
      const power = htmlText(firstValue(domainPower, id));
      if (power) record.grantedPower = plainText(power);
      const spells = domainSpells.get(id);
      if (spells) record.domainSpells = spells;
      record.description = joinHtml([body, power && !includesPlain(body, power) ? section("Granted Power", power) : power && !body ? power : ""]);
    }

    if (kind === "deity") {
      const align = plainText(firstValue(clericAlignment, id) || firstValue(alignment, id));
      record.description = joinHtml([
        body,
        align ? `<p><strong>Cleric Alignment:</strong> ${align}</p>` : "",
        plainText(firstValue(symbol, id)) ? `<p><strong>Symbol:</strong> ${plainText(firstValue(symbol, id))}</p>` : "",
        section("Portfolio", firstValue(portfolio, id)),
        section("Dogma", firstValue(dogma, id)),
        section("Clergy and Temples", firstValue(clergy, id)),
      ]);
    }

    if (!record.description && body) record.description = body;
    records.push(record);
  }
  return records;
}

function genericRecords(tables) {
  const records = [];
  for (const table of tables.values()) {
    const tableKind = KIND_BY_TABLE[table.name.toLowerCase()];
    const hasName = table.columns.some((name) => /^(name|title)$/i.test(name));
    if (!hasName) continue;
    for (const row of table.rows) {
      const name = String(column(row, ["name", "title"]) || "").trim();
      if (!name) continue;
      const kind = String(column(row, ["kind", "type", "recordType"]) || tableKind || "").trim();
      if (!kind) continue;
      const record = { ...row, name, kind };
      records.push(record);
    }
  }
  return records;
}

export function recordsFromDatabase(database) {
  if (database?.drupal) return drupalRecords(database.tables);
  return genericRecords(database?.tables || new Map());
}
