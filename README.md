# CTS DND 3.5 JSON Importer

In-game JSON importer for the [CTS 3.5e](https://github.com/Celtic-Trinity-Studios/CTS-DND-35) Foundry system.

This module ships with no compendium content. A GM chooses a JSON file in Foundry, and the importer builds the Item and Actor documents from that file.

## Install

In Foundry, open **Add-on Modules**, choose **Install Module**, and paste this manifest:

```
https://github.com/Celtic-Trinity-Studios/CTS-DND-35-JSON-Importer/releases/latest/download/module.json
```

Enable **CTS DND 3.5 JSON Importer** in a CTS 3.5e world.

## Import

1. Open the Items or Actors sidebar.
2. Click **Import JSON**.
3. Choose a JSON file.
4. Pick a destination:
   - **JSON Import compendiums** creates empty world compendiums on first import and fills them from the file.
   - **World** writes Items and Actors into the world.
   - Any existing Item or Actor compendium.
5. Click **Import**.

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

## Updates

Foundry checks the manifest URL above. New versions are published as GitHub releases.
