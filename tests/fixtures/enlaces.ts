import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Si aquí se pueden crear enlaces simbólicos. En Windows piden un permiso que un equipo normal no da: sin él, las pruebas de enlaces se omiten.
 * En GitHub (LVDS_LINKS=required) no se pueden omitir: ver src/model/safeFsNewFile.test.ts. */
export const puedeEnlazar = (() => {
  const d = mkdtempSync(join(tmpdir(), 'lvds-link-'));
  try { symlinkSync(join(d, 'x'), join(d, 'y')); return true; } catch { return false; } finally { rmSync(d, { recursive: true, force: true }); }
})();
