# CTS 3.5 importer

In-game importer for the [CTS 3.5e](https://github.com/Celtic-Trinity-Studios/CTS-DND-35) Foundry system.

This module ships with no compendium content. A GM chooses a JSON file, SQL dump, or SQLite database in Foundry, and the importer builds the Item and Actor documents from that file.

## Install

In Foundry, open **Add-on Modules**, choose **Install Module**, and paste this manifest:

```
https://github.com/Celtic-Trinity-Studios/CTS-DND-35-JSON-Importer/releases/latest/download/module.json
```

Enable **CTS 3.5 importer** in a CTS 3.5e world.

## Import

1. Open the Items or Actors sidebar.
2. Click **Import Data**.
3. Choose a JSON file, `.sql` dump, `.sql.gz` dump, SQLite `.db` or `.sqlite` file, or a zip of one of those.
4. Pick a destination:
   - **3.5e category compendiums** creates world compendiums named `3.5e Features`, `3.5e Spells`, and the other categories, then fills them from the file.
   - **World** writes Items and Actors into the world.
   - Any existing Item or Actor compendium.
5. Click **Import**.

Imported compendium entries are picked up by CTS Search Compendiums and by the character and level-up wizards. The imported `3.5e` packs stay hidden in the Compendium tab with the other CTS packs.

If **CTS 3.5e Private AI Art** is enabled, imported monsters that match a portrait receive that image.

**Clear imported compendiums** deletes the documents this module created in its own JSON Import compendiums.

## JSON shapes

Foundry item and actor exports work. Simple records also work:

```json
{
  "spells": [
    { "name": "Example Spell", "level": 1, "school": "Evocation", "description": "Your text here." }
  ],
  "feats": [
    { "name": "Example Feat", "featType": "General", "prerequisites": "None" }
  ],
  "monsters": [
    { "name": "Example Creature", "hp": 11, "ac": 14, "cr": "1" }
  ]
}
```

A record needs a `name` and either a Foundry `type` or a `kind` such as `spell`, `feat`, `class`, `domain`, or `monster`.

A database table can use the same fields when it has a `name` or `title` column and a `kind` or `type` column. A Drupal rules database is read for names, descriptions, and mechanics such as level, school, armor class, hit dice, saves, price, and source book.

If those entries were imported earlier with blank descriptions, import the same file again and set duplicates to **Update**.

## Updates

Foundry checks the manifest URL above. New versions are published as GitHub releases.
