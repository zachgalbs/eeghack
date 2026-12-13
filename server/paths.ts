// Where the files the server writes live. Locally they sit in the repository (.data/ and .secrets/,
// both gitignored). A host that gives the server one persistent disk sets DATA_DIR to it, and both
// files go there.
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dir = process.env.DATA_DIR;

/** Research per restaurant and how far each pitch has got. */
export const STATE_FILE = dir ? resolve(dir, 'state.json') : resolve(root, '.data/state.json');
/** The Bilt Member MCP sign-in. Never logged. */
export const BILT_TOKEN_FILE = dir ? resolve(dir, 'bilt-mcp-tokens.json') : resolve(root, '.secrets/bilt-mcp-tokens.json');
