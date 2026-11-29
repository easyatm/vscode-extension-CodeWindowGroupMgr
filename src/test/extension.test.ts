import * as assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import * as vscode from 'vscode';
import { Group, GroupStore } from '../store';
import { displayLocation, fillEditorTemplate } from '../extension';

describe('扩展宿主', () => {
  it('编辑器模板使用本次渲染的 nonce 加载内嵌样式和脚本', () => {
    const extension = vscode.extensions.getExtension('easyatm.code-window-group-mgr')!;
    const template = readFileSync(extension.extensionPath + '/resources/editor.html', 'utf8');
    const html = fillEditorTemplate(template, { nonce: 'test', state: '{}' });
    assert.match(html, /style-src 'nonce-test'; script-src 'nonce-test'/);
    assert.match(html, /<style nonce="test">\s*\S/);
    const script = html.match(/<script nonce="test">([\s\S]+?)<\/script>/);
    assert.ok(script);
    assert.doesNotThrow(() => new Script(script[1]));
  });
  it('页面模板转义属性值，组名中的占位符保持原样', () => {
    const html = fillEditorTemplate('<body data-state="{{state}}"><script nonce="{{nonce}}">', {
      state: JSON.stringify({name: '<开发> & "{{nonce}}"'}), nonce: 'test'
    });
    assert.equal(html, '<body data-state="{&quot;name&quot;:&quot;&lt;开发&gt; &amp; \\&quot;{{nonce}}\\&quot;&quot;}"><script nonce="test">');
  });
  it('本机显示系统路径，远程显示连接目标并保留远程路径', () => {
    if (process.platform === 'win32') {
      assert.equal(displayLocation('file:///f%3A/My%20Project/out'),'F:\\My Project\\out');
      assert.equal(displayLocation('file://server/share/project'),'\\\\server\\share\\project');
    }
    assert.equal(displayLocation('vscode-remote://wsl+Ubuntu/home/me/project'),'WSL: Ubuntu · /home/me/project');
    assert.equal(displayLocation('vscode-remote://ssh-remote+dev/srv/my%20app'),'SSH: dev · /srv/my app');
  });
  for (const [action, prefix] of [['view',''], ['edit','修改：']]) {
  it(`${action} 重复打开同一组只保留一个标签，关闭后可重开`, async () => {
    await vscode.extensions.getExtension('easyatm.code-window-group-mgr')!.activate();
    const group: Group = {id:'test-detail', name:'详情复用测试', version:1, members:[]};
    const original = GroupStore.prototype.list;
    GroupStore.prototype.list = async () => [group];
    const tabs = () => vscode.window.tabGroups.all.flatMap(item => item.tabs).filter(tab => tab.label === prefix + group.name);
    const open = () => vscode.commands.executeCommand(`windowGroups.${action}`,group);
    const waitForTab = async () => {
      for (let attempt = 0; attempt < 25 && !tabs().length; attempt++) { await new Promise(resolve => setTimeout(resolve,50)); }
      assert.equal(tabs().length,1);
    };
    try {
      await Promise.all([open(),open()]); await waitForTab();
      await vscode.window.tabGroups.close(tabs()[0]);
      assert.equal(tabs().length,0);
      await open(); await waitForTab();
    } finally { GroupStore.prototype.list = original; if (tabs().length) { await vscode.window.tabGroups.close(tabs()); } }
  });
  }
  it('在桌面端激活并注册组管理命令', async () => {
    const extension = vscode.extensions.getExtension('easyatm.code-window-group-mgr');
    assert.ok(extension);
    await extension.activate();
    const commands = await vscode.commands.getCommands(true);
    for (const action of ['create','edit','view']) { assert.ok(commands.includes(`windowGroups.${action}`)); }
    await vscode.commands.executeCommand('windowGroups.create');
    const opened = () => vscode.window.tabGroups.all.some(group => group.tabs.some(tab => tab.label === '创建工作区组'));
    for (let attempt = 0; attempt < 25 && !opened(); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.ok(opened(), '创建组命令应打开编辑器标签页');
  });
});