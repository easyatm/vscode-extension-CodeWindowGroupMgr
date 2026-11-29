const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');

async function openWindow() {
  const root = path.resolve(__dirname, '..');
  const executable = process.argv[2];
  if (!executable) throw new Error('任务未提供当前 VS Code 的路径');
  const cache = path.join(root, '.vscode-test', 'dev-entries');
  await fs.mkdir(cache, {recursive:true});
  const entry = await fs.mkdtemp(path.join(cache, 'window-'));
  for (const file of ['package.json','package.nls.json','package.nls.zh-cn.json']) {
    await fs.copyFile(path.join(root,file), path.join(entry,file));
  }
  for (const directory of ['out','resources','node_modules',require('../package.json').l10n]) {
    await fs.symlink(path.join(root,directory), path.join(entry,directory), 'junction');
  }
  const env = {...process.env};
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(executable, ['--new-window','--disable-extensions',`--extensionDevelopmentPath=${entry}`,path.join(root,'README.md')], {env, detached:true, stdio:'ignore'});
  await new Promise((resolve,reject) => { child.once('spawn',resolve); child.once('error',reject); });
  child.unref();
}
openWindow().catch(error => { console.error('无法打开测试窗口：',error.message); process.exitCode = 1; });