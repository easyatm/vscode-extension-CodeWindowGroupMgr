import * as assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { GroupStore, Member } from '../store';
import { memberWindows, Windows } from '../windows';

const folder: Member = {kind:'folder', name:'项目', uri:'file:///C:/project'};
const remote: Member = {kind:'workspace', name:'远程项目', uri:'vscode-remote://wsl+Ubuntu/home/me/project.code-workspace'};
describe('工作区组', () => {
  let directory: string;
  beforeEach(async () => { directory = await fs.mkdtemp(path.join(os.tmpdir(),'window-groups-')); });
  afterEach(async () => { await fs.rm(directory,{force:true,recursive:true}); });
  it('保留远程身份、去重，并持久保存成员增删', async () => {
    const store = new GroupStore(directory);
    const created = await store.save(undefined,'开发',[folder,folder,remote]);
    assert.deepEqual(created.members,[folder,remote]);
    const edited = await store.save(created,'远程',[remote]);
    assert.deepEqual(await new GroupStore(directory).list(),[edited]);
    await assert.rejects(store.save(edited,'空',[]));
  });
  it('同一版本只允许一个窗口提交修改', async () => {
    const store = new GroupStore(directory);
    const group = await store.save(undefined,'原始',[folder]);
    const result = await Promise.allSettled(['甲','乙'].map(name => store.save(group,name,[remote])));
    assert.equal(result.filter(item => item.status === 'fulfilled').length,1);
    assert.equal((await store.list())[0].version,2);
  });
  it('删除只影响指定组，旧页面不能删除新版本或恢复已删除的组', async () => {
    const store = new GroupStore(directory);
    const group = await store.save(undefined,'原始',[folder]);
    const other = await store.save(undefined,'保留',[folder]);
    const latest = await store.save(group,'修改后',[remote]);
    await assert.rejects(store.remove(group), /modified in another window/i);
    await store.remove(latest);
    assert.deepEqual(await new GroupStore(directory).list(),[other]);
    await assert.rejects(store.save(latest,'旧编辑页',[folder]), /modified in another window/i);
    assert.notEqual((await store.save(undefined,'修改后',[folder])).id, latest.id);
  });
  it('并发创建与改名都不能占用其他组的名称', async () => {
    const store = new GroupStore(directory);
    const result = await Promise.allSettled([' Dev ','dev'].map(name => new GroupStore(directory).save(undefined,name,[folder])));
    assert.equal(result.filter(item => item.status === 'fulfilled').length,1);
    const other = await store.save(undefined,'其他',[remote]);
    await assert.rejects(store.save(other,'DEV',[remote]),/already exists/i);
    await store.save(other,'其他',[folder]);
  });
  it('单成员操作仅匹配该 URI，不影响另一主机的同名成员', () => {
    const peer = {...remote, uri:remote.uri.replace('wsl+Ubuntu','ssh-remote+dev')};
    const live = [remote,peer,remote].map((member,index) => ({member, endpoint:{port:1,token:'test',id:String(index)}}));
    assert.deepEqual(memberWindows(remote,live),[live[0],live[2]]);
    assert.deepEqual(memberWindows(folder,live),[]);
  });
  it('实时发现其他窗口，拒绝过期关闭请求，忽略空窗口', async () => {
    let current: Member | undefined = remote;
    let closed = 0;
    const first = new Windows(directory,() => folder,() => assert.fail('不应关闭组内窗口'));
    const second = new Windows(directory,() => current,() => { closed++; });
    try {
      await first.start(); await second.start();
      const live = await first.live(); assert.equal(live.length,2);
      const targets = live.filter(item => item.member.uri !== folder.uri);
      current = folder; assert.equal(await first.closeOutside(targets),1); assert.equal(closed,0);
      current = remote; assert.equal(await first.closeOutside(targets),0); assert.equal(closed,1);
      current = undefined; assert.equal((await first.live()).length,1);
    } finally { await second.stop(); await first.stop(); }
  });
});