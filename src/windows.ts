import { createServer, request, Server } from 'node:http';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Member } from './store';

interface Endpoint { id: string; port: number; token: string }
export interface LiveWindow { endpoint: Endpoint; member: Member }

export function memberWindows(member: Member, live: LiveWindow[]): LiveWindow[] {
  return live.filter(item => item.member.uri === member.uri);
}

export class Windows {
  private readonly id = randomUUID();
  private readonly token = randomUUID();
  private server?: Server;
  constructor(private directory: string, private current: () => Member | undefined, private close: () => void) {}
  async start() {
    await fs.mkdir(this.directory, { recursive: true, mode: 0o700 });
    const server = this.server = createServer((req, res) => {
      const member = this.current();
      if (req.headers.authorization !== this.token || !member) { res.writeHead(403).end(); return; }
      if (req.method === 'GET' && req.url === '/') { res.end(JSON.stringify(member)); return; }
      if (req.method === 'POST' && req.url === '/close' && req.headers['x-workspace'] === encodeURIComponent(member.uri)) {
        res.end('ok', () => { if (this.current()?.uri === member.uri) { this.close(); } }); return;
      }
      res.writeHead(409).end();
    });
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    const address = server.address();
    if (!address || typeof address === 'string') { throw new Error('无法登记窗口'); }
    await fs.writeFile(path.join(this.directory, this.id), JSON.stringify({id:this.id, port:address.port, token:this.token}), { mode: 0o600 });
  }
  async stop() { this.server?.close(); await fs.rm(path.join(this.directory, this.id), { force: true }); }
  private call(endpoint: Endpoint, member?: Member): Promise<string> {
    return new Promise((resolve, reject) => {
      const req = request({ hostname:'127.0.0.1', port:endpoint.port, method:member?'POST':'GET', path:member?'/close':'/',
        headers:{ authorization:endpoint.token, ...(member ? {'x-workspace':encodeURIComponent(member.uri)} : {}) } }, res => {
        let text = ''; res.setEncoding('utf8'); res.on('data', part => text += part);
        res.on('error', reject); res.on('end', () => res.statusCode === 200 ? resolve(text) : reject(new Error('窗口状态已改变')));
      });
      req.setTimeout(1500, () => req.destroy(new Error('窗口无响应'))); req.on('error', reject); req.end();
    });
  }
  async live(): Promise<LiveWindow[]> {
    const files = (await fs.readdir(this.directory)).filter(file => /^[a-f0-9-]{36}$/.test(file));
    const windows = await Promise.all(files.map(async file => {
      try {
        const endpoint: Endpoint = JSON.parse(await fs.readFile(path.join(this.directory,file),'utf8'));
        try { return { endpoint, member: JSON.parse(await this.call(endpoint)) as Member }; }
        catch (error) { if ((error as NodeJS.ErrnoException).code === 'ECONNREFUSED') { await fs.rm(path.join(this.directory,file), {force:true}); } }
      } catch { /* 忽略已退出窗口的登记记录 */ }
      return undefined;
    }));
    return windows.filter((item): item is LiveWindow => !!item);
  }
  async closeOutside(targets: LiveWindow[]) {
    const ordered = [...targets].sort((left,right) => Number(left.endpoint.id === this.id) - Number(right.endpoint.id === this.id));
    let skipped = 0;
    for (const target of ordered) { try { await this.call(target.endpoint,target.member); } catch { skipped++; } }
    return skipped;
  }
}