import * as vscode from 'vscode';
import * as path from 'node:path';
import { watch } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { Group, GroupStore, Member } from './store';
import { Windows } from './windows';

function memberOf(uri: vscode.Uri, kind: Member['kind']): Member {
  return { uri: uri.toString(), name: path.posix.basename(uri.path) || uri.authority || uri.path, kind };
}
function current(): Member | undefined {
  const workspace = vscode.workspace.workspaceFile;
  if (workspace) { return workspace.scheme === 'untitled' ? undefined : memberOf(workspace, 'workspace'); }
  const folder = vscode.workspace.workspaceFolders?.[0];
  return folder && memberOf(folder.uri, 'folder');
}
export function displayLocation(value: string): string {
  const uri = vscode.Uri.parse(value);
  if (uri.scheme === 'file') { return uri.fsPath.replace(/^[a-z](?=:)/, drive => drive.toUpperCase()); }
  const remote = /^(wsl|ssh-remote)\+(.+)$/i.exec(uri.authority);
  const host = remote ? `${remote[1].toLowerCase() === 'wsl' ? 'WSL' : 'SSH'}: ${remote[2]}` : uri.authority || uri.scheme;
  return `${host} · ${uri.path}`;
}
function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]!));
}
let registry: Windows | undefined;
export async function deactivate() { await registry?.stop(); }

export async function activate(context: vscode.ExtensionContext) {
  const root = context.globalStorageUri.fsPath;
  const groups = new GroupStore(path.join(root,'groups'));
  const windows = registry = new Windows(path.join(root,'sessions'), current, () => {
    void vscode.commands.executeCommand('workbench.action.closeWindow');
  });
  await windows.start(); await groups.list();
  const changed = new vscode.EventEmitter<void>();
  const watcher = watch(groups.directory, () => changed.fire());
  context.subscriptions.push(changed, { dispose: () => watcher.close() }, vscode.window.registerTreeDataProvider<Group>('windowGroups.list', {
    onDidChangeTreeData: changed.event, getChildren: () => groups.list(), getTreeItem: group => {
      const item = new vscode.TreeItem(group.name); item.id = group.id; item.description = `${group.members.length} 个工作区`;
      item.iconPath = new vscode.ThemeIcon('library'); item.command = {command:'windowGroups.view',title:'查看组',arguments:[group]}; return item;
    }
  }));

  const details = new Map<string, { panel: vscode.WebviewPanel; show: (group: Group, members: Member[]) => void }>();
  const edits = new Map<string, vscode.WebviewPanel>();
  async function editor(mode: 'create'|'edit'|'view', base?: Group) {
    let live = await windows.live();
    if (mode === 'edit' && base) {
      const existing = edits.get(base.id);
      if (existing) { existing.reveal(existing.viewColumn); return; }
    }
    if (mode === 'view' && base) {
      const existing = details.get(base.id);
      if (existing) { existing.show(base, live.map(item => item.member)); return; }
    }
    const online = new Set(live.map(item => item.member.uri));
    const candidates = new Map<string, Member>();
    for (const member of [...(base?.members ?? []), ...live.map(item => item.member)]) { candidates.set(member.uri, member); }
    const selected = new Set(base ? base.members.map(member => member.uri) : online);
    let name = base?.name ?? '';
    const panel = vscode.window.createWebviewPanel('windowGroups.editor', base?.name ?? '创建工作区组', vscode.ViewColumn.Active, {enableScripts:true,retainContextWhenHidden:true,localResourceRoots:[vscode.Uri.joinPath(context.extensionUri,'resources')]});
    function render() {
      const viewing = mode === 'view';
      const rows = [...candidates.values()].filter(member => !viewing || selected.has(member.uri)).map(member => {
        const folder = member.kind === 'folder';
        const isOnline = online.has(member.uri);
        const iconPath = folder ? 'M2 4h5l2 2h9v10H2z' : 'M4 2h8l4 4v12H4z M12 2v5h4 M7 10h6 M7 13h6';
        const icon = `<svg class="kind-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="${iconPath}"/></svg>`;
        return `<label class="row ${isOnline?'online':'offline'}" data-uri="${escapeHtml(member.uri)}">${viewing?'':`<input type="checkbox" value="${escapeHtml(member.uri)}" ${selected.has(member.uri)?'checked':''}>`}${icon}<span><strong>${escapeHtml(member.name)}</strong><small>${escapeHtml(displayLocation(member.uri))}</small></span><span class="status">${folder?'文件夹':'工作区文件'} · <b>${isOnline?'在线':'离线'}</b></span></label>`;
      }).join('');
      const nonce = randomUUID();
      const asset = (file: string) => panel.webview.asWebviewUri(vscode.Uri.joinPath(context.extensionUri,'resources',file)).toString();
      panel.title = viewing ? name : mode === 'edit' ? `修改：${name}` : '创建工作区组';
      const actions = viewing
        ? '<button data-action="open">打开组</button><button data-action="edit">修改组</button><button data-action="close">关闭组外窗口</button><button data-action="delete">删除组</button>'
        : '<button data-action="save">保存组</button><button data-action="folder">添加文件夹</button><button data-action="file">添加工作区文件</button>';
      panel.webview.html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${panel.webview.cspSource}; script-src 'nonce-${nonce}'"><link rel="stylesheet" href="${asset('editor.css')}"></head><body><main><header><small>工作区窗口组</small><h1>${escapeHtml(viewing?name:mode==='create'?'创建组':'修改组')}</h1></header>${viewing?'':`<label class="name">组名<input id="name" maxlength="120" value="${escapeHtml(name)}"></label>`}<section><h2>工作区 <small>${viewing?selected.size:candidates.size}</small></h2>${rows || '<p>没有可列出的工作区。</p>'}</section><footer>${actions}</footer><p role="status" id="status"></p></main><script nonce="${nonce}" src="${asset('editor.js')}"></script></body></html>`;
    }
    function registerDetails(group: Group) {
      const previous = details.get(group.id);
      if (previous && previous.panel !== panel) { previous.panel.dispose(); }
      details.set(group.id, {panel, show(latest, members) {
        base = latest; name = latest.name;
        online.clear(); members.forEach(member => online.add(member.uri));
        candidates.clear(); selected.clear();
        for (const member of latest.members) { candidates.set(member.uri,member); selected.add(member.uri); }
        render(); panel.reveal(panel.viewColumn);
      }});
    }
    if (base && mode === 'view') { registerDetails(base); }
    if (base && mode === 'edit') { edits.set(base.id,panel); }
    let probing = false;
    let disposed = false;
    let busy = false;
    const listener = panel.webview.onDidReceiveMessage(async message => {
      if (message.action === 'presence') {
        if (!panel.visible || probing) { return; }
        probing = true;
        try {
          const active = await windows.live();
          if (!disposed) {
            online.clear(); active.forEach(item => online.add(item.member.uri));
            await panel.webview.postMessage({type:'presence', uris:[...online]});
          }
        } catch { /* 下次探测时重试，保留已有状态 */ }
        finally { probing = false; }
        return;
      }
      if (busy) { return; } busy = true;
      try {
        if (mode !== 'view') {
          if (typeof message.name !== 'string' || !Array.isArray(message.selected)) { return; }
          name = message.name; selected.clear();
          for (const uri of message.selected) { if (candidates.has(uri)) { selected.add(uri); } }
          if (message.action === 'save') {
            base = await groups.save(base,name,[...selected].map(uri => candidates.get(uri)!)); name = base.name; mode = 'view'; edits.delete(base.id); registerDetails(base); changed.fire(); render();
          } else if (message.action === 'folder' || message.action === 'file') {
            const folder = message.action === 'folder';
            const picked = await vscode.window.showOpenDialog({canSelectMany:true,canSelectFiles:!folder,canSelectFolders:folder,filters:folder?undefined:{'工作区文件':['code-workspace']}});
            for (const uri of picked ?? []) { const member = memberOf(uri,folder?'folder':'workspace'); candidates.set(member.uri,member); selected.add(member.uri); }
            render();
          }
        } else if (base) {
          const latest = (await groups.list()).find(group => group.id === base?.id);
          if (latest?.version !== base.version) { throw new Error('组成员已更新，请从侧栏重新打开。'); }
          if (message.action === 'edit') { await editor('edit',base); panel.dispose(); return; }
          if (message.action === 'delete') {
            const target = latest;
            const answer = await vscode.window.showWarningMessage(`删除工作区组“${target.name}”？`, {modal:true,detail:'仅删除组记录，不会关闭窗口或删除工作区文件。'}, '删除组');
            if (answer === '删除组') {
              await groups.remove(target);
              changed.fire(); panel.dispose();
            }
            return;
          }
          live = await windows.live();
          if (message.action === 'open') {
            const missing = base.members.filter(member => !live.some(item => item.member.uri === member.uri));
            const failed: string[] = [];
            for (const member of missing) {
              try { await vscode.commands.executeCommand('vscode.openFolder',vscode.Uri.parse(member.uri),{forceNewWindow:true}); }
              catch { failed.push(member.name); }
            }
            await panel.webview.postMessage(`已请求打开 ${missing.length-failed.length} 个，已在线 ${base.members.length-missing.length} 个。${failed.length?'失败：'+failed.join('、'):''}`);
          } else if (message.action === 'close') {
            const targets = live.filter(item => !selected.has(item.member.uri));
            if (!targets.length) { await panel.webview.postMessage('没有需要关闭的组外窗口。'); return; }
            const answer = await vscode.window.showWarningMessage(`关闭 ${targets.length} 个组外窗口？`, {modal:true,detail:targets.map(item => displayLocation(item.member.uri)).join('\n')},'关闭窗口');
            if (answer) { const skipped = await windows.closeOutside(targets); await panel.webview.postMessage(`已请求关闭 ${targets.length-skipped} 个，跳过 ${skipped} 个。`); }
          }
        }
      } catch (error) { void vscode.window.showErrorMessage(String(error)); }
      finally { busy = false; }
    });
    panel.onDidDispose(() => {
      disposed = true;
      if (base && edits.get(base.id) === panel) { edits.delete(base.id); }
      listener.dispose();
      if (base && details.get(base.id)?.panel === panel) { details.delete(base.id); }
    }); render();
  }
  for (const mode of ['create','edit','view'] as const) {
    context.subscriptions.push(vscode.commands.registerCommand(`windowGroups.${mode}`, async (group?: Group) => {
      if (mode === 'create') { await editor(mode); return; }
      const all = await groups.list();
      const chosen = group ? all.find(item => item.id === group.id) : (await vscode.window.showQuickPick(all.map(item => ({label:item.name,item})),{placeHolder:'选择工作区组'}))?.item;
      if (chosen) { await editor(mode,chosen); }
    }));
  }
}