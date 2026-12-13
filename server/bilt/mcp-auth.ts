// OAuth 2.1 + PKCE for the Bilt Member MCP (public client, no secret).
// Tokens live in .secrets/ (gitignored), or in DATA_DIR when it is set, and are never logged.
import { createServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { dirname } from 'node:path';
import { BILT_TOKEN_FILE } from '../paths.ts';

export const MCP_URL = 'https://mcp.bilt.com/mcp';
const AUTH_ENDPOINT = 'https://www.bilt.com/realms/BILT/protocol/openid-connect/auth';
const TOKEN_ENDPOINT = 'https://www.bilt.com/realms/BILT/protocol/openid-connect/token';
const CLIENT_ID = 'hackathon-connector';
const REDIRECT_URI = 'http://localhost:45454/callback';
const CALLBACK_PORT = 45454;
const SCOPE = 'member:account:manage';
const TOKEN_FILE = BILT_TOKEN_FILE;
const EXPIRY_SKEW_MS = 60_000;

interface StoredTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number; // epoch ms
  refreshExpiresAt?: number;
}

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  refresh_expires_in?: number;
}

const b64url = (buf: Buffer) => buf.toString('base64url');

async function load(): Promise<StoredTokens | null> {
  try {
    return JSON.parse(await readFile(TOKEN_FILE, 'utf8')) as StoredTokens;
  } catch {
    return null;
  }
}

async function save(res: TokenResponse, previous?: StoredTokens | null): Promise<StoredTokens> {
  const now = Date.now();
  const tokens: StoredTokens = {
    accessToken: res.access_token,
    refreshToken: res.refresh_token ?? previous?.refreshToken,
    expiresAt: now + res.expires_in * 1000,
    refreshExpiresAt: res.refresh_expires_in ? now + res.refresh_expires_in * 1000 : previous?.refreshExpiresAt,
  };
  await mkdir(dirname(TOKEN_FILE), { recursive: true });
  await writeFile(TOKEN_FILE, JSON.stringify(tokens), { mode: 0o600 });
  return tokens;
}

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, ...params }),
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(`Token endpoint ${res.status}: ${body.error ?? 'unknown'} ${body.error_description ?? ''}`);
  }
  return body as unknown as TokenResponse;
}

/** Opens the browser for member sign-in and waits for the redirect on localhost:45454. */
export async function interactiveLogin(): Promise<StoredTokens> {
  const verifier = b64url(randomBytes(48));
  const challenge = b64url(createHash('sha256').update(verifier).digest());
  const state = b64url(randomBytes(16));

  const authUrl = new URL(AUTH_ENDPOINT);
  authUrl.search = new URLSearchParams({
    response_type: 'code',
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    scope: SCOPE,
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    resource: MCP_URL,
  }).toString();

  const code = await new Promise<string>((resolveCode, reject) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url ?? '/', REDIRECT_URI);
      if (url.pathname !== '/callback') {
        res.writeHead(404).end();
        return;
      }
      const err = url.searchParams.get('error');
      const got = url.searchParams.get('code');
      const ok = !err && got && url.searchParams.get('state') === state;
      res.writeHead(ok ? 200 : 400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><meta charset="utf-8"><body style="font:16px system-ui;padding:40px">${
        ok ? 'Bilt connected. You can close this tab.' : 'Bilt sign-in failed. Check the terminal.'
      }</body>`);
      server.close();
      if (ok) resolveCode(got);
      else reject(new Error(`Authorization failed: ${err ?? 'state mismatch or missing code'} ${url.searchParams.get('error_description') ?? ''}`));
    });
    server.on('error', reject);
    server.listen(CALLBACK_PORT, '127.0.0.1', () => {
      console.log(`Sign in to Bilt in the browser window that just opened.\nIf it did not open, visit:\n${authUrl}\n`);
      execFile('open', [authUrl.toString()], () => {});
    });
    setTimeout(() => {
      server.close();
      reject(new Error('Timed out waiting for Bilt sign-in (10 min).'));
    }, 10 * 60_000).unref();
  });

  return save(
    await tokenRequest({
      grant_type: 'authorization_code',
      code,
      redirect_uri: REDIRECT_URI,
      code_verifier: verifier,
    }),
  );
}

let inflight: Promise<string> | null = null;

/** Returns a valid access token, refreshing (or, if allowed, re-prompting) as needed. */
export function getAccessToken(opts: { interactive?: boolean; forceRefresh?: boolean } = {}): Promise<string> {
  inflight ??= (async () => {
    const stored = await load();
    if (stored && !opts.forceRefresh && stored.expiresAt - EXPIRY_SKEW_MS > Date.now()) {
      return stored.accessToken;
    }
    if (stored?.refreshToken) {
      try {
        const refreshed = await save(
          await tokenRequest({ grant_type: 'refresh_token', refresh_token: stored.refreshToken }),
          stored,
        );
        return refreshed.accessToken;
      } catch (e) {
        console.warn(`Bilt token refresh failed (${(e as Error).message.trim()}); sign-in required.`);
      }
    }
    if (!opts.interactive) throw new Error('Bilt MCP sign-in required: run `npm run mcp:tools`.');
    return (await interactiveLogin()).accessToken;
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}
