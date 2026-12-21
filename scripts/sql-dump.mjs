/**
 * Read selected tables from a MySQL/MariaDB or SQLite-style SQL dump.
 * Large text tables are skipped so a full site dump can be imported in Foundry.
 */

const DRUPAL_TABLES = new Set([
  "drupal_node_field_data",
  "drupal_taxonomy_term_field_data",
  "drupal_node__field_ability_str",
  "drupal_node__field_ability_dex",
  "drupal_node__field_ability_con",
  "drupal_node__field_ability_int",
  "drupal_node__field_ability_wis",
  "drupal_node__field_ability_cha",
  "drupal_node__field_base_attack_type",
  "drupal_node__field_base_fort_save_type",
  "drupal_node__field_base_reflex_save_type",
  "drupal_node__field_base_will_save_type",
  "drupal_node__field_challenge_rating",
  "drupal_node__field_challenge_rating_suffix",
  "drupal_node__field_dnd_alignment",
  "drupal_node__field_dnd_armor_class",
  "drupal_node__field_dnd_body_slot",
  "drupal_node__field_dnd_char_class_skill_point",
  "drupal_node__field_dnd_flatfooted_armor_class",
  "drupal_node__field_dnd_item_type",
  "drupal_node__field_dnd_natural_armor",
  "drupal_node__field_dnd_size",
  "drupal_node__field_dnd_speed",
  "drupal_node__field_dnd_spell_school_id",
  "drupal_node__field_ref_dnd_spell_school_id",
  "drupal_node__field_dnd_touch_armor_class",
  "drupal_node__field_hit_dice_string",
  "drupal_node__field_hit_die_size",
  "drupal_node__field_level_adjustment",
  "drupal_node__field_price_gp",
  "drupal_node__field_ref_dnd_char_class_id",
  "drupal_node__field_ref_rulebook_id",
  "drupal_node__field_requirement_text",
  "drupal_node__field_spell_casting_time",
  "drupal_node__field_spell_character_class_lvl",
  "drupal_node__field_spell_resistance",
  "drupal_node__field_dnd_range",
  "drupal_node__field_dnd_saving_throw",
  "drupal_node__field_weight",
  "drupal_node__field_skill_trained_only",
  "drupal_node__field_skill_armor_check_penalty",
  "drupal_node__field_dnd_base_skill",
]);

function unescapeSqlString(value) {
  return value
    .replace(/\\0/g, "\0")
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, "\t")
    .replace(/\\Z/g, "\x1a")
    .replace(/\\'/g, "'")
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, "\\");
}

export function parseSqlTuples(sql, startIndex = 0) {
  const rows = [];
  let i = startIndex;
  const length = sql.length;
  while (i < length) {
    while (i < length && /[\s,]/.test(sql[i])) i += 1;
    if (i >= length || sql[i] === ";") break;
    if (sql[i] !== "(") break;
    i += 1;
    const row = [];
    while (i < length) {
      while (i < length && /\s/.test(sql[i])) i += 1;
      if (sql[i] === ")") {
        i += 1;
        break;
      }
      if (sql.startsWith("NULL", i) && !/[A-Za-z0-9_]/.test(sql[i + 4] || "")) {
        row.push(null);
        i += 4;
      } else if (sql[i] === "'" || sql[i] === '"') {
        const quote = sql[i];
        i += 1;
        let value = "";
        while (i < length) {
          const ch = sql[i];
          if (ch === "\\") {
            value += ch + (sql[i + 1] ?? "");
            i += 2;
            continue;
          }
          if (ch === quote) {
            if (sql[i + 1] === quote) {
              value += quote;
              i += 2;
              continue;
            }
            i += 1;
            break;
          }
          value += ch;
          i += 1;
        }
        row.push(unescapeSqlString(value));
      } else {
        const start = i;
        while (i < length && sql[i] !== "," && sql[i] !== ")") i += 1;
        const raw = sql.slice(start, i).trim();
        const num = Number(raw);
        row.push(raw !== "" && Number.isFinite(num) && /^-?\d+(\.\d+)?$/.test(raw) ? num : raw);
      }
      while (i < length && /\s/.test(sql[i])) i += 1;
      if (sql[i] === ",") i += 1;
    }
    rows.push(row);
  }
  return rows;
}

function tableNameFrom(statement, pattern) {
  const match = statement.match(pattern);
  return match ? match[1].replace(/`/g, "") : "";
}

function createColumns(statement) {
  const columns = [];
  const body = statement.slice(statement.indexOf("(") + 1);
  for (const line of body.split("\n")) {
    const match = line.match(/^\s*`([^`]+)`/);
    if (match) columns.push(match[1]);
  }
  return columns;
}

function insertColumns(statement) {
  const match = statement.match(/INSERT INTO\s+`?([A-Za-z0-9_]+)`?\s*\(([^)]+)\)\s*VALUES/i);
  if (!match) return null;
  return match[2].split(",").map((part) => part.replace(/`/g, "").trim());
}

function wantsTable(name, drupal) {
  if (drupal) return DRUPAL_TABLES.has(name);
  return true;
}

function applyStatement(statement, state) {
  const created = tableNameFrom(statement, /CREATE TABLE\s+`?([A-Za-z0-9_]+)`?/i);
  if (created) {
    if (created === "drupal_node_field_data") state.drupal = true;
    if (!state.tables.has(created)) state.tables.set(created, { name: created, columns: createColumns(statement), rows: [] });
    else state.tables.get(created).columns = createColumns(statement);
    return;
  }
  const inserted = tableNameFrom(statement, /INSERT INTO\s+`?([A-Za-z0-9_]+)`?/i);
  if (!inserted || !wantsTable(inserted, state.drupal)) return;
  const table = state.tables.get(inserted) || { name: inserted, columns: [], rows: [] };
  const columns = insertColumns(statement) || table.columns;
  if (columns.length) table.columns = columns;
  const valuesAt = statement.search(/VALUES/i);
  if (valuesAt < 0) return;
  for (const tuple of parseSqlTuples(statement, valuesAt + 6)) {
    const row = {};
    table.columns.forEach((column, index) => {
      row[column] = tuple[index] ?? null;
    });
    table.rows.push(row);
  }
  state.tables.set(inserted, table);
}

function statementTable(header) {
  return tableNameFrom(header, /(?:CREATE TABLE|INSERT INTO)\s+`?([A-Za-z0-9_]+)`?/i);
}

export async function readSqlDumpStream(chunks) {
  const state = { drupal: false, tables: new Map() };
  let buffer = "";
  let quote = "";
  let mode = "scan";
  let keeping = false;

  const flushStatement = (statement) => {
    if (keeping) applyStatement(statement, state);
    keeping = false;
    mode = "scan";
  };

  for await (const chunk of chunks) {
    buffer += chunk;
    let i = 0;
    while (i < buffer.length) {
      const ch = buffer[i];
      if (mode === "scan") {
        const rest = buffer.slice(i);
        const insertAt = rest.search(/INSERT INTO|CREATE TABLE/i);
        if (insertAt < 0) {
          buffer = buffer.slice(Math.max(0, buffer.length - 24));
          i = buffer.length;
          break;
        }
        i += insertAt;
        const header = buffer.slice(i, i + 180);
        const table = statementTable(header);
        const isCreate = /^CREATE TABLE/i.test(header);
        if (table.startsWith("drupal_")) state.drupal = true;
        keeping = isCreate || wantsTable(table, state.drupal);
        mode = "statement";
        if (!keeping) {
          // Drop skipped statement text as we go.
        }
        continue;
      }

      if (quote) {
        if (ch === "\\" && quote !== "`") {
          i += 2;
          continue;
        }
        if (ch === quote) {
          if (buffer[i + 1] === quote) i += 2;
          else {
            quote = "";
            i += 1;
          }
          continue;
        }
        i += 1;
        continue;
      }
      if (ch === "'" || ch === '"' || ch === "`") {
        quote = ch;
        i += 1;
        continue;
      }
      if (ch === ";") {
        const statement = keeping ? buffer.slice(0, i + 1) : "";
        flushStatement(statement);
        buffer = buffer.slice(i + 1);
        i = 0;
        continue;
      }
      i += 1;
      if (!keeping && i > 4096) {
        buffer = buffer.slice(i);
        i = 0;
      }
    }
    if (keeping) {
      // Keep the unfinished statement in buffer.
    } else if (mode === "statement") {
      buffer = quote ? buffer.slice(Math.max(0, i - 1)) : "";
      if (!quote) i = 0;
    }
  }
  if (keeping && buffer.trim()) applyStatement(buffer, state);
  return state;
}

export function readSqlDump(sql) {
  const state = { drupal: /CREATE TABLE\s+`?drupal_node_field_data`?/i.test(sql), tables: new Map() };
  let current = "";
  let quote = "";
  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    current += ch;
    if (quote) {
      if (ch === "\\" && quote !== "`") {
        current += sql[i + 1] ?? "";
        i += 1;
        continue;
      }
      if (ch === quote) {
        if (sql[i + 1] === quote) {
          current += sql[i + 1];
          i += 1;
        } else quote = "";
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === ";") {
      applyStatement(current, state);
      current = "";
    }
  }
  if (current.trim()) applyStatement(current, state);
  return state;
}

export function readSqliteDatabase(SQL, bytes) {
  const db = new SQL.Database(bytes);
  const tables = new Map();
  const listed = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
  const names = listed[0]?.values?.map((row) => String(row[0])) || [];
  const drupal = names.includes("drupal_node_field_data");
  for (const name of names) {
    if (!wantsTable(name, drupal)) continue;
    const result = db.exec(`SELECT * FROM "${name.replace(/"/g, '""')}"`);
    const columns = result[0]?.columns || [];
    const rows = (result[0]?.values || []).map((values) => {
      const row = {};
      columns.forEach((column, index) => {
        row[column] = values[index];
      });
      return row;
    });
    tables.set(name, { name, columns, rows });
  }
  db.close();
  return { drupal, tables };
}

export async function* textChunksFromBytes(bytes, size = 1024 * 256) {
  const decoder = new TextDecoder("utf-8");
  for (let offset = 0; offset < bytes.length; offset += size) {
    const slice = bytes.subarray(offset, Math.min(bytes.length, offset + size));
    yield decoder.decode(slice, { stream: offset + size < bytes.length });
  }
}

export async function* textChunksFromFile(file) {
  const reader = file.stream().getReader();
  const decoder = new TextDecoder("utf-8");
  while (true) {
    const { value, done } = await reader.read();
    if (done) {
      const tail = decoder.decode();
      if (tail) yield tail;
      break;
    }
    yield decoder.decode(value, { stream: true });
  }
}
