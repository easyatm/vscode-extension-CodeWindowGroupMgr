import { defineConfig } from '@vscode/test-cli';
delete process.env.VSCODE_PORTABLE;
delete process.env.VSCODE_IPC_HOOK_CLI;
export default defineConfig({ files: 'out/test/**/*.test.js', mocha: { ui: 'bdd' } });