// Types of what the command line, the MCP server and the local API use from safeFs.cjs (src/headless).
export function isLink(full: string): boolean;
/** A new file open for writing; throws EEXIST when anything has that name, a link included, wherever it leads. */
export function openNewFile(full: string, mode?: number, flags?: 'wx' | 'ax'): number;
/** A file open to add at its end, made when missing; throws when its name is a link or not a file. */
export function openToAppend(full: string, mode?: number): number;
/** A new file, readable by this user only unless `mode` says. */
export function writeNewFile(full: string, data: string | Uint8Array, mode?: number): void;
/** A file replaced whole: a new one beside it, renamed over it. 'public' keeps the permissions it had. */
export function replaceFile(full: string, data: string | Uint8Array, options?: { mode?: 'private' | 'public' }): void;
