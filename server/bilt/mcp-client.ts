// Minimal MCP client over Streamable HTTP for the Bilt Member MCP.
import { getAccessToken, MCP_URL } from './mcp-auth.ts';

const PROTOCOL_VERSION = '2025-06-18';

export interface McpTool {
  name: string;
  title?: string;
  description?: string;
  inputSchema?: unknown;
  outputSchema?: unknown;
  annotations?: Record<string, unknown>;
}

export interface McpToolResult {
  content?: Array<{ type: string; text?: string }>;
  structuredContent?: unknown;
  isError?: boolean;
}

export class BiltMcp {
  private sessionId: string | null = null;
  private protocolVersion = PROTOCOL_VERSION;
  private nextId = 1;
  private ready: Promise<unknown> | null = null;
  serverInfo: unknown;
  private interactive: boolean;

  constructor(opts: { interactive?: boolean } = {}) {
    this.interactive = opts.interactive ?? false;
  }

  private async post(message: Record<string, unknown>, retried = false): Promise<any> {
    const token = await getAccessToken({ interactive: this.interactive, forceRefresh: retried });
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    };
    if (this.sessionId) {
      headers['Mcp-Session-Id'] = this.sessionId;
      headers['MCP-Protocol-Version'] = this.protocolVersion;
    }
    const res = await fetch(MCP_URL, { method: 'POST', headers, body: JSON.stringify(message) });
    if (res.status === 401 && !retried) return this.post(message, true);
    if (!res.ok) throw new Error(`MCP HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    this.sessionId = res.headers.get('mcp-session-id') ?? this.sessionId;
    if (!('id' in message)) return null; // notification
    const text = await res.text();
    const reply = (res.headers.get('content-type') ?? '').includes('text/event-stream')
      ? parseSse(text, message.id)
      : JSON.parse(text);
    if (!reply) throw new Error('MCP: no response for request');
    if (reply.error) throw new Error(`MCP error ${reply.error.code}: ${reply.error.message}`);
    return reply.result;
  }

  private request(method: string, params?: unknown) {
    return this.post({ jsonrpc: '2.0', id: this.nextId++, method, ...(params ? { params } : {}) });
  }

  connect(): Promise<unknown> {
    this.ready ??= (async () => {
      const init = await this.request('initialize', {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: { name: 'eeghack-backend', version: '0.1.0' },
      });
      this.protocolVersion = init.protocolVersion ?? PROTOCOL_VERSION;
      this.serverInfo = init;
      await this.post({ jsonrpc: '2.0', method: 'notifications/initialized' });
      return init;
    })();
    return this.ready;
  }

  async listTools(): Promise<McpTool[]> {
    await this.connect();
    const tools: McpTool[] = [];
    let cursor: string | undefined;
    do {
      const page = await this.request('tools/list', cursor ? { cursor } : undefined);
      tools.push(...page.tools);
      cursor = page.nextCursor;
    } while (cursor);
    return tools;
  }

  async callTool(name: string, args: Record<string, unknown> = {}): Promise<McpToolResult> {
    await this.connect();
    return this.request('tools/call', { name, arguments: args });
  }
}

function parseSse(text: string, id: unknown) {
  for (const event of text.split(/\r?\n\r?\n/)) {
    const data = event
      .split(/\r?\n/)
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).trimStart())
      .join('\n');
    if (!data) continue;
    try {
      const msg = JSON.parse(data);
      if (msg.id === id) return msg;
    } catch {
      /* ignore non-JSON events */
    }
  }
  return null;
}
