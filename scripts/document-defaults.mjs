/**
 * CTS 3.5e document defaults used when a JSON record is turned into a Foundry document.
 * The importer ships with no content records; these are only empty field shapes.
 */

export const ITEM_TYPES = new Set([
  "weapon", "armor", "equipment", "consumable", "feat", "feature", "spell",
  "class", "race", "template", "buff", "attack", "faction", "skill",
]);

export const ACTOR_TYPES = new Set(["character", "npc"]);

export const DEFAULT_ITEM_IMG = {
  weapon: "icons/svg/sword.svg",
  armor: "icons/svg/shield.svg",
  equipment: "icons/svg/item-bag.svg",
  consumable: "icons/svg/potion.svg",
  spell: "icons/svg/book.svg",
  feat: "icons/svg/upgrade.svg",
  feature: "icons/svg/aura.svg",
  buff: "icons/svg/light.svg",
  attack: "icons/svg/combat.svg",
  class: "icons/svg/tower.svg",
  race: "icons/svg/mystery-man.svg",
  template: "icons/svg/upgrade.svg",
  skill: "icons/svg/book.svg",
  faction: "icons/svg/star.svg",
};

export function createDefaultItemSystem(type) {
  switch (type) {
    case "weapon":
      return {
        description: "",
        quantity: 1,
        weight: 0,
        price: 0,
        weaponSubtype: "melee",
        weaponType: "simple",
        damageFormula: "1d6",
        damageType: "",
        enhancement: 0,
        attackMisc: 0,
        ability: "",
        rangeIncrements: 1,
        weaponSize: "med",
        damageSize: "med",
        sizeSteps: 0,
        material: "",
        alignment: "",
        properties: "",
        ammoDamage: "",
        critRange: 20,
        critMultiplier: 2,
        masterwork: false,
        double: false,
        returning: false,
        keen: false,
        magic: false,
        nonlethal: false,
        consumeAmmo: false,
        proficient: true,
        finesse: false,
        twoHanded: false,
        offHand: false,
        secondary: false,
        light: "",
      };
    case "armor":
      return {
        description: "",
        quantity: 1,
        weight: 0,
        price: 0,
        equipped: false,
        slot: "armor",
        armorType: "light",
        acBonus: 0,
        enhancement: 0,
        maxDex: null,
        speedPenalty: null,
        checkPenalty: 0,
        arcaneSpellFailure: 0,
      };
    case "equipment":
      return {
        description: "",
        quantity: 1,
        weight: 0,
        price: 0,
        slot: "",
        equipped: false,
        lightSource: { enabled: false, bright: 0, dim: 0, angle: 360 },
      };
    case "consumable":
      return { description: "", quantity: 1, weight: 0, price: 0 };
    case "spell":
      return {
        description: "",
        spellLevel: 0,
        school: "",
        casterClass: "",
        classLevels: "",
        castingTime: "1 standard action",
        range: { value: "" },
        save: { ability: "", dc: null, half: false },
        prepared: 0,
        metamagic: {
          heighten: 0,
          empower: "false",
          extend: "false",
          still: "false",
          silent: "false",
          quicken: "false",
        },
      };
    case "feat":
      return { description: "", featType: "General", prerequisites: "", selection: "" };
    case "feature":
      return { description: "", featureType: "class", classSource: "", source: "" };
    case "buff":
      return {
        description: "",
        active: false,
        modifiers: {
          ac: 0, dodge: 0, deflection: 0, fort: 0, ref: 0, will: 0,
          init: 0, bab: 0, grapple: 0, landSpeed: 0, allSkills: 0,
        },
      };
    case "attack":
      return {
        description: "",
        weaponSubtype: "melee",
        damageFormula: "1d6",
        damageType: "",
        attackMisc: 0,
        enhancement: 0,
      };
    case "class":
      return {
        description: "",
        level: 1,
        hitDie: "d8",
        skillRanksPerLevel: 2,
        bab: "med",
        saves: { fort: "low", ref: "low", will: "low" },
        spellcasting: { type: "", ability: "", spellLists: "", customSpells: [] },
        classType: "base",
        isVariant: false,
        variantOf: "",
        requirements: {},
      };
    case "race":
      return {
        description: "",
        size: "med",
        speed: 30,
        levelAdjustment: 0,
        racialHitDice: 0,
        abilities: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
      };
    case "template":
      return {
        description: "",
        templateKind: "inherited",
        crAdjustment: "",
        crDelta: 0,
        levelAdjustment: "",
        creatureType: "",
        naturalArmor: 0,
      };
    case "skill":
      return {
        description: "",
        source: "",
        skillKey: "",
        ability: "",
        trainedOnly: false,
        armorCheck: false,
        noCheck: false,
      };
    case "faction":
      return { description: "", gearPct: 0 };
    default:
      return { description: "" };
  }
}

export function createDefaultActorSystem() {
  const abilities = {};
  for (const key of ["str", "dex", "con", "int", "wis", "cha"]) {
    abilities[key] = { value: 10, mod: 0, bonus: 0, damage: 0, drain: 0, aging: 0 };
  }
  return {
    abilities,
    attributes: {
      hp: { value: 0, max: 0, temp: 0, nonlethal: 0, formula: "", tempSources: [] },
      negativeLevels: 0,
      ac: { normal: 10, touch: 10, flatFooted: 10, naturalArmor: 0, bonuses: {} },
      init: { value: 0, bonus: 0, effectBonus: 0, total: 0 },
      bab: { value: 0, total: 0, attackPenalty: 0, effectBonus: 0 },
      grapple: { value: 0, total: 0, effectBonus: 0 },
      sr: { value: 0, formula: "" },
      speed: {
        land: { base: 30, total: 30, effectBonus: 0 },
        fly: { base: 0, total: 0, maneuverability: "average" },
        swim: { base: 0, total: 0 },
        climb: { base: 0, total: 0 },
        burrow: { base: 0, total: 0 },
      },
      savingThrows: {
        fort: { base: 0, ability: "con", bonus: 0, effectBonus: 0, total: 0 },
        ref: { base: 0, ability: "dex", bonus: 0, effectBonus: 0, total: 0 },
        will: { base: 0, ability: "wis", bonus: 0, effectBonus: 0, total: 0 },
      },
    },
    details: {
      level: { value: 0, xp: 0, xpNext: 0 },
      race: "",
      alignment: "",
      deity: "",
      biography: "",
      notes: "",
      creatureType: "",
      creatureSubtype: "",
      cr: "",
      source: "",
    },
    traits: { size: "med" },
  };
}

export function mergePlain(base, extra) {
  if (!extra || typeof extra !== "object" || Array.isArray(extra)) return clone(base);
  const out = clone(base) ?? {};
  for (const [key, value] of Object.entries(extra)) {
    if (value && typeof value === "object" && !Array.isArray(value) && out[key] && typeof out[key] === "object" && !Array.isArray(out[key])) {
      out[key] = mergePlain(out[key], value);
    } else if (value !== undefined) {
      out[key] = clone(value);
    }
  }
  return out;
}

export function clone(value) {
  if (value === undefined) return undefined;
  return JSON.parse(JSON.stringify(value));
}
