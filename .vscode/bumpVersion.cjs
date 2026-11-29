const { execFileSync } = require('node:child_process');
const { version } = require('../package.json');
const now = new Date();
const tag = [now.getFullYear() % 100, now.getMonth() + 1, now.getDate()].map(value => String(value).padStart(2, '0')).join('');
const prefix = `0.1.${tag}`;
const sequence = version.startsWith(prefix) ? Number(version.slice(prefix.length)) + 1 : 1;
if (!Number.isInteger(sequence) || sequence > 99) throw new Error('当天的两位打包序号已用尽或格式错误');
execFileSync(process.execPath, [process.env.npm_execpath, 'version', `${prefix}${String(sequence).padStart(2, '0')}`, '--no-git-tag-version', '--ignore-scripts'], { stdio: 'inherit' });