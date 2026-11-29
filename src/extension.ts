import * as vscode from 'vscode';
import * as path from 'node:path';
import { readFileSync, watch } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { Group, GroupStore, Member } from './store';
import { memberWindows, Windows } from './windows';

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
export function fillEditorTemplate(template: string, tokens: Record<string, string>) {
  const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => tokens[key].replace(/[&<>"']/g, character => entities[character]));
}
export function createTranslator(context: Pick<vscode.ExtensionContext, 'asAbsolutePath'>, language = vscode.env.language) {
  const useChinese = /^zh(?:-cn|-hans(?:-cn)?)?$/i.test(language);
  const catalog: Record<string, string> = useChinese
    ? JSON.parse(readFileSync(context.asAbsolutePath('l10n/bundle.l10n.zh-cn.json'), 'utf8'))
    : {};
  return (message: string, ...args: (string | number)[]) => {
    const translated = Object.hasOwn(catalog, message) ? catalog[message] : message;
    return translated.replace(/\{(\d+)\}/g, (placeholder, index: string) => args[Number(index)]?.toString() ?? placeholder);
  };
}
export function renderEditorHtml(template: string, state: { mode: string; name: string; members: Member[] },
  t: ReturnType<typeof createTranslator>, language = vscode.env.language) {
  const nonce = randomUUID();
  const messages = {
    'Workspace Window Groups': t('Workspace Window Groups'),
    'Group name': t('Group name'), Workspaces: t('Workspaces'),
    'No workspaces to display.': t('No workspaces to display.'),
    'Save group': t('Save group'), 'Add folder': t('Add folder'),
    'Add workspace file': t('Add workspace file'), 'Open group': t('Open group'),
    'Edit group': t('Edit group'), 'Close windows outside the group': t('Close windows outside the group'),
    'Delete group': t('Delete group'), Online: t('Online'), Offline: t('Offline'),
    Close: t('Close'), Open: t('Open'), 'Create group': t('Create group'),
    Folder: t('Folder'), 'Workspace file': t('Workspace file')
  };
  const tokens = { nonce, state: JSON.stringify(state), messages: JSON.stringify(messages), language };
  return fillEditorTemplate(template, tokens);
}
let registry: Windows | undefined;
export async function deactivate() { await registry?.stop(); }

export async function activate(context: vscode.ExtensionContext) {
  const editorTemplate = readFileSync(context.asAbsolutePath('resources/editor.html'), 'utf8');
  const t = createTranslator(context);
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
      const item = new vscode.TreeItem(group.name);
      item.id = group.id;
      item.description = t('{0} workspaces', group.members.length);
      item.iconPath = new vscode.ThemeIcon('library');
      item.command = { command: 'windowGroups.view', title: t('View group'), arguments: [group] };
      return item;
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
    const panel = vscode.window.createWebviewPanel('windowGroups.editor', base?.name ?? t('Create workspace group'), vscode.ViewColumn.Active, {enableScripts:true,retainContextWhenHidden:true,localResourceRoots:[vscode.Uri.joinPath(context.extensionUri,'resources')]});
    function render() {
      const viewing = mode === 'view';
      const members = [...candidates.values()].filter(member => !viewing || selected.has(member.uri)).map(member => ({
        ...member, location: displayLocation(member.uri), selected: selected.has(member.uri), online: online.has(member.uri)
      }));
      const nonce = randomUUID();
      const editTitle = t('Edit: {0}', name);
      const createTitle = t('Create workspace group');
      panel.title = viewing ? name : mode === 'edit' ? editTitle : createTitle;
      panel.webview.html = renderEditorHtml(editorTemplate, { mode, name, members }, t);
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
            const picked = await vscode.window.showOpenDialog({canSelectMany:true,canSelectFiles:!folder,canSelectFolders:folder,filters:folder?undefined:{[t('Workspace files')]:['code-workspace']}});
            for (const uri of picked ?? []) { const member = memberOf(uri,folder?'folder':'workspace'); candidates.set(member.uri,member); selected.add(member.uri); }
            render();
          }
        } else if (base) {
          const latest = (await groups.list()).find(group => group.id === base?.id);
          if (latest?.version !== base.version) { throw new Error(t('Group members changed. Reopen it from the sidebar.')); }
          if (message.action === 'edit') { await editor('edit',base); panel.dispose(); return; }
          if (message.action === 'delete') {
            const target = latest;
            const answer = await vscode.window.showWarningMessage(t('Delete workspace group “{0}”?', target.name), {modal:true,detail:t('Only the group record will be deleted. Windows and workspace files will not be affected.')}, t('Delete group'));
            if (answer === t('Delete group')) {
              await groups.remove(target);
              changed.fire(); panel.dispose();
            }
            return;
          }
          live = await windows.live();
          if (message.action === 'openMember' || message.action === 'closeMember') {
            const member = latest.members.find(item => item.uri === message.uri);
            if (!member) { return; }
            const targets = memberWindows(member, live);
            if (message.action === 'openMember') {
              if (targets.length) { await panel.webview.postMessage(t('This workspace is already online.')); return; }
              await vscode.commands.executeCommand('vscode.openFolder',vscode.Uri.parse(member.uri),{forceNewWindow:true});
              await panel.webview.postMessage(t('Requested opening “{0}”.', member.name));
            } else {
              if (!targets.length) { await panel.webview.postMessage(t('This workspace is already offline.')); return; }
              const answer = await vscode.window.showWarningMessage(t('Close {0} window(s) for “{1}”?', targets.length, member.name), {modal:true,detail:displayLocation(member.uri)}, t('Close windows'));
              if (answer !== t('Close windows')) { return; }
              const skipped = await windows.closeOutside(targets);
              await panel.webview.postMessage(t('Requested closing {0} window(s); skipped {1}.', targets.length-skipped, skipped));
            }
          } else if (message.action === 'open') {
            const missing = base.members.filter(member => !live.some(item => item.member.uri === member.uri));
            const failed: string[] = [];
            for (const member of missing) {
              try { await vscode.commands.executeCommand('vscode.openFolder',vscode.Uri.parse(member.uri),{forceNewWindow:true}); }
              catch { failed.push(member.name); }
            }
            await panel.webview.postMessage(t('Requested opening {0}; already online {1}.{2}', missing.length-failed.length, base.members.length-missing.length, failed.length ? t(' Failed: {0}', failed.join(', ')) : ''));
          } else if (message.action === 'close') {
            const targets = live.filter(item => !selected.has(item.member.uri));
            if (!targets.length) { await panel.webview.postMessage(t('There are no windows outside the group to close.')); return; }
            const answer = await vscode.window.showWarningMessage(t('Close {0} window(s) outside the group?', targets.length), { modal: true, detail: targets.map(item => displayLocation(item.member.uri)).join('\n') }, t('Close windows'));
            if (answer === t('Close windows')) {
              const skipped = await windows.closeOutside(targets);
              await panel.webview.postMessage(t('Requested closing {0} window(s); skipped {1}.', targets.length - skipped, skipped));
            }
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
      const chosen = group ? all.find(item => item.id === group.id) : (await vscode.window.showQuickPick(all.map(item => ({label:item.name,item})),{placeHolder:t('Select a workspace group')}))?.item;
      if (chosen) { await editor(mode,chosen); }
    }));
  }
}