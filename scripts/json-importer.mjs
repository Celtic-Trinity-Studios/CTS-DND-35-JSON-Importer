/**
 * Deprecated stub. The CTS 3.5 data importer now ships inside the cts-dnd-35 system.
 * This module remains installable so older worlds can update once and then disable it.
 */

const MODULE_ID = "cts-dnd-35-json-importer";
const SYSTEM_ID = "cts-dnd-35";

Hooks.once("ready", () => {
  const system = game.system?.id === SYSTEM_ID;
  const api = game.ctsdnd35;
  if (system && typeof api?.openJsonImport === "function") {
    // Keep a thin API bridge so macros that still call the module keep working.
    game.modules.get(MODULE_ID).api = {
      openJsonImport: () => api.openJsonImport(),
      parseImportJson: api.parseImportJson,
      parseImportFile: api.parseImportFile,
      importParsedDocuments: api.importParsedDocuments,
      clearImportedPacks: api.clearImportedPacks,
    };
  }
  if (!game.user?.isGM) return;
  ui.notifications.info(
    "CTS 3.5 importer is now built into the CTS 3.5e system. Use Import Data on the Items or Actors sidebar, then disable this module."
  );
  console.log(`${MODULE_ID} | Deprecated — importer lives in the ${SYSTEM_ID} system`);
});
