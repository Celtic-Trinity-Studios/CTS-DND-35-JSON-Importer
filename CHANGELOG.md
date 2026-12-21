# Changelog

## 1.2.0

- Deprecated: the importer now ships inside CTS 3.5e (0.14.125+).
- This module is a notice/API bridge only. Disable it after updating the system.

## 1.1.6

- Imported variant classes keep their parent class, so entries such as Cloistered Cleric and Paladin Variant nest under Cleric and Paladin.

## 1.1.5

- Large JSON and database imports write in batches, unlock each compendium once, and show progress while the file is read and the documents are created.
- Duplicate checks use the compendium index instead of loading every existing entry.

## 1.1.4

- Imported bestiary entries use the private art module portraits when that module is enabled and a matching image exists.

## 1.1.3

- Database import fills descriptions and the mechanics stored on each entry, including item price, weight, and slot, weapon and armor values when the file states them, class features, and monster hit points, AC, saves, initiative, and attacks.
- Weapons and armor from a database are created as weapon and armor items when the file marks that slot.

## 1.1.2

- Imported classes keep a class type and structured requirements so the character and level-up wizards can list them.
- After an import, compendium search is refreshed so the new entries can be found immediately.

## 1.1.1

- Rename the module to CTS 3.5 importer.

## 1.1.0

- Import JSON files, SQL dumps, gzipped SQL dumps, SQLite databases, and zip files that contain one of those.
- Name imported compendiums `3.5e` plus the category, such as `3.5e Features`.
- Rename earlier `JSON Import` compendiums to the same `3.5e` category labels.

## 1.0.0

- First release of the empty CTS 3.5e JSON importer.
- Builds Item and Actor documents from a JSON file at import time.
- Can write into the world, an existing compendium, or JSON Import compendiums created on import.
