import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import { lock } from 'proper-lockfile';

export interface Member { uri: string; name: string; kind: 'folder' | 'workspace' }
export interface Group { id: string; version: number; name: string; members: Member[] }
type GroupVersion = Group | { id: string; version: number; deleted: true };

export class GroupStore {
  constructor(readonly directory: string) {}

  async list(): Promise<Group[]> {
    await fs.mkdir(this.directory, { recursive: true });
    const latest = new Map<string, number>();
    for (const file of await fs.readdir(this.directory)) {
      const match = /^([a-f0-9-]{36})\.(\d+)\.json$/.exec(file);
      if (match) { latest.set(match[1], Math.max(latest.get(match[1]) ?? 0, Number(match[2]))); }
    }
    const groups = await Promise.all(Array.from(latest, async ([id, version]): Promise<GroupVersion> =>
      JSON.parse(await fs.readFile(path.join(this.directory, `${id}.${version}.json`), 'utf8'))));
    return groups.filter((entry): entry is Group => !('deleted' in entry)).sort((left, right) => left.name.localeCompare(right.name));
  }

  async save(base: Group | undefined, name: string, members: Member[]): Promise<Group> {
    name = name.trim();
    if (!name || !members.length) { throw new Error('Please enter a group name and select at least one workspace.'); }
    const group = { id: base?.id ?? randomUUID(), version: (base?.version ?? 0) + 1, name,
      members: [...new Map(members.map(member => [member.uri, member])).values()] };
    await fs.mkdir(this.directory, { recursive: true });
    const release = await lock(this.directory, { retries: { retries: 20, minTimeout: 20, maxTimeout: 200 } });
    try {
      const key = name.normalize('NFC').toLowerCase();
      if ((await this.list()).some(other => other.id !== group.id && other.name.trim().normalize('NFC').toLowerCase() === key)) {
        throw new Error(`A group named “${name}” already exists. Choose a different name.`);
      }
      await this.publish(group);
      return group;
    } finally { await release(); }
  }

  async remove(group: Group): Promise<void> {
    await this.publish({ id: group.id, version: group.version + 1, deleted: true });
  }

  private async publish(group: GroupVersion): Promise<void> {
    const temp = path.join(this.directory, randomUUID());
    await fs.writeFile(temp, JSON.stringify(group), { flag: 'wx' });
    try {
      await fs.link(temp, path.join(this.directory, `${group.id}.${group.version}.json`));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') { throw new Error('This group was modified in another window. Reopen the editor and try again.'); }
      throw error;
    } finally { await fs.unlink(temp); }
  }
}