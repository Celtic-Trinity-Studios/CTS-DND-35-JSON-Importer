/**
 * Turn database tables into import records.
 * Drupal rules databases contribute names and structured mechanics.
 * Published rules prose fields are left unread.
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

const BAB_BY_CODE = { FIG: "high", CLR: "med", WIZ: "low", high: "high", med: "med", low: "low" };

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

function shortText(value, limit = 180) {
  const text = String(value ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (!text || text.length > limit) return "";
  return text;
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

function drupalRecords(tables) {
  const records = [];
  const names = catalogNames(tables);
  const nodes = tables.get("drupal_node_field_data")?.rows || [];

  const school = fieldMap(tables, "drupal_node__field_ref_dnd_spell_school_id", ["field_ref_dnd_spell_school_id_target_id"]);
  const schoolCode = fieldMap(tables, "drupal_node__field_dnd_spell_school_id", ["field_dnd_spell_school_id_value"]);
  const cast = fieldMap(tables, "drupal_node__field_spell_casting_time", ["field_spell_casting_time_value"]);
  const range = fieldMap(tables, "drupal_node__field_dnd_range", ["field_dnd_range_value"]);
  const save = fieldMap(tables, "drupal_node__field_dnd_saving_throw", ["field_dnd_saving_throw_value"]);
  const sr = fieldMap(tables, "drupal_node__field_spell_resistance", ["field_spell_resistance_value"]);
  const classRef = fieldMap(tables, "drupal_node__field_ref_dnd_char_class_id", ["field_ref_dnd_char_class_id_target_id"]);
  const classLevel = fieldMap(tables, "drupal_node__field_spell_character_class_lvl", ["field_spell_character_class_lvl_value"]);
  const book = fieldMap(tables, "drupal_node__field_ref_rulebook_id", ["field_ref_rulebook_id_target_id"]);
  const prereq = fieldMap(tables, "drupal_node__field_requirement_text", ["field_requirement_text_value"]);
  const hitDie = fieldMap(tables, "drupal_node__field_hit_die_size", ["field_hit_die_size_value"]);
  const bab = fieldMap(tables, "drupal_node__field_base_attack_type", ["field_base_attack_type_value"]);
  const skillPoints = fieldMap(tables, "drupal_node__field_dnd_char_class_skill_point", ["field_dnd_char_class_skill_point_value"]);
  const fort = fieldMap(tables, "drupal_node__field_base_fort_save_type", ["field_base_fort_save_type_value"]);
  const ref = fieldMap(tables, "drupal_node__field_base_reflex_save_type", ["field_base_reflex_save_type_value"]);
  const will = fieldMap(tables, "drupal_node__field_base_will_save_type", ["field_base_will_save_type_value"]);
  const price = fieldMap(tables, "drupal_node__field_price_gp", ["field_price_gp_value"]);
  const weight = fieldMap(tables, "drupal_node__field_weight", ["field_weight_value"]);
  const itemType = fieldMap(tables, "drupal_node__field_dnd_item_type", ["field_dnd_item_type_value"]);
  const ac = fieldMap(tables, "drupal_node__field_dnd_armor_class", ["field_dnd_armor_class_value"]);
  const touch = fieldMap(tables, "drupal_node__field_dnd_touch_armor_class", ["field_dnd_touch_armor_class_value"]);
  const flat = fieldMap(tables, "drupal_node__field_dnd_flatfooted_armor_class", ["field_dnd_flatfooted_armor_class_value"]);
  const hd = fieldMap(tables, "drupal_node__field_hit_dice_string", ["field_hit_dice_string_value"]);
  const cr = fieldMap(tables, "drupal_node__field_challenge_rating", ["field_challenge_rating_value"]);
  const crSuffix = fieldMap(tables, "drupal_node__field_challenge_rating_suffix", ["field_challenge_rating_suffix_value"]);
  const size = fieldMap(tables, "drupal_node__field_dnd_size", ["field_dnd_size_value"]);
  const speed = fieldMap(tables, "drupal_node__field_dnd_speed", ["field_dnd_speed_value"]);
  const alignment = fieldMap(tables, "drupal_node__field_dnd_alignment", ["field_dnd_alignment_value"]);
  const la = fieldMap(tables, "drupal_node__field_level_adjustment", ["field_level_adjustment_value"]);
  const trained = fieldMap(tables, "drupal_node__field_skill_trained_only", ["field_skill_trained_only_value"]);
  const acp = fieldMap(tables, "drupal_node__field_skill_armor_check_penalty", ["field_skill_armor_check_penalty_value"]);
  const skillAbility = fieldMap(tables, "drupal_node__field_dnd_base_skill", ["field_dnd_base_skill_value"]);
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
      if (firstValue(cast, id)) record.castingTime = String(firstValue(cast, id));
      if (firstValue(range, id)) record.range = String(firstValue(range, id));
      if (firstValue(save, id)) record.system = { save: { ability: String(firstValue(save, id)) } };
      if (firstValue(sr, id) !== undefined) record.spellResistance = firstValue(sr, id);
    }

    if (kind === "feat") {
      const requirement = shortText(firstValue(prereq, id));
      if (requirement) record.prerequisites = requirement;
    }

    if (kind === "class") {
      if (firstValue(hitDie, id)) record.hitDie = `d${firstValue(hitDie, id)}`;
      if (firstValue(bab, id)) record.bab = BAB_BY_CODE[String(firstValue(bab, id))] || String(firstValue(bab, id));
      if (firstValue(skillPoints, id) !== undefined) record.skillRanksPerLevel = Number(firstValue(skillPoints, id));
      record.system = {
        saves: {
          fort: Number(firstValue(fort, id)) === 1 ? "high" : "low",
          ref: Number(firstValue(ref, id)) === 1 ? "high" : "low",
          will: Number(firstValue(will, id)) === 1 ? "high" : "low",
        },
      };
      const requirement = shortText(firstValue(prereq, id));
      if (requirement) record.requirements = requirement;
    }

    if (kind === "item") {
      if (firstValue(price, id) !== undefined) record.price = Number(firstValue(price, id));
      if (firstValue(weight, id) !== undefined) record.weight = Number(firstValue(weight, id));
      const typeCode = String(firstValue(itemType, id) || "");
      if (typeCode) record.system = { ...(record.system || {}), itemType: typeCode };
    }

    if (kind === "monster") {
      if (firstValue(ac, id) !== undefined) record.ac = Number(firstValue(ac, id));
      if (firstValue(touch, id) !== undefined) record.touch = Number(firstValue(touch, id));
      if (firstValue(flat, id) !== undefined) record.flatFooted = Number(firstValue(flat, id));
      if (firstValue(hd, id)) record.hitDice = String(firstValue(hd, id));
      if (firstValue(cr, id) !== undefined) {
        record.cr = `${firstValue(cr, id)}${firstValue(crSuffix, id) ? ` ${firstValue(crSuffix, id)}` : ""}`;
      }
      if (firstValue(size, id) !== undefined) record.size = SIZE_BY_CODE[Number(firstValue(size, id))] || String(firstValue(size, id));
      if (firstValue(speed, id) !== undefined) record.speed = Number(firstValue(speed, id));
      if (firstValue(alignment, id)) record.alignment = String(firstValue(alignment, id));
      const scores = {};
      for (const [key, map] of Object.entries(abilities)) {
        if (firstValue(map, id) !== undefined) scores[key] = Number(firstValue(map, id));
      }
      if (Object.keys(scores).length) record.abilities = scores;
    }

    if (kind === "race") {
      if (firstValue(size, id) !== undefined) record.size = SIZE_BY_CODE[Number(firstValue(size, id))] || String(firstValue(size, id));
      if (firstValue(speed, id) !== undefined) record.speed = Number(firstValue(speed, id));
      if (firstValue(la, id) !== undefined) record.levelAdjustment = firstValue(la, id);
    }

    if (kind === "skill") {
      record.system = {
        ability: String(firstValue(skillAbility, id) || ""),
        trainedOnly: Boolean(Number(firstValue(trained, id))),
        armorCheck: Boolean(Number(firstValue(acp, id))),
      };
    }

    if (kind === "deity" || kind === "domain") {
      record.featureType = kind;
    }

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
