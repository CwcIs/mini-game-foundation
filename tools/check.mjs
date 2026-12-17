#!/usr/bin/env node
/**
 * 规范自检：把 SPEC.md 里可机器判定的条款变成 CI 门槛。
 * 任何一条 FAIL 都视为不可提交（SPEC 第 16 章 DoD）。
 *
 *   node tools/check.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderConfigData } from './config-data.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const results = [];

function pass(rule, message) {
  results.push({ ok: true, rule, message });
}

function fail(rule, message) {
  results.push({ ok: false, rule, message });
}

function check(rule, ok, message) {
  if (ok) pass(rule, message);
  else fail(rule, message);
  return ok;
}

function rel(p) {
  return path.relative(ROOT, p).split(path.sep).join('/');
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git' || name === 'dist') continue;
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) walk(full, out);
    else if (name.endsWith('.js')) out.push(full);
  }
  return out;
}

function stripComment(line) {
  const trimmed = line.trim();
  if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return '';
  const idx = line.indexOf('//');
  return idx >= 0 ? line.slice(0, idx) : line;
}

function dirSize(target) {
  if (!fs.existsSync(target)) return 0;
  const stat = fs.statSync(target);
  if (!stat.isDirectory()) return stat.size;
  let total = 0;
  for (const name of fs.readdirSync(target)) total += dirSize(path.join(target, name));
  return total;
}

/* ---------------- 1. 必需文件 ---------------- */

const REQUIRED = [
  'SPEC.md',
  'README.md',
  'game.js',
  'game.json',
  'project.config.json',
  'package.json',
  'src/main.js',
  'src/platform/index.js',
  'src/platform/wx.js',
  'src/platform/tt.js',
  'src/platform/h5.js',
  'src/platform/mock.js',
  'src/core/loop.js',
  'src/core/storage.js',
  'src/core/viewport.js',
  'src/core/input.js',
  'src/core/app.js',
  'src/services/save.js',
  'src/services/ad.js',
  'src/services/share.js',
  'src/services/account.js',
  'config/game.base.json',
  'config/platform.json',
  'config/ads.json',
  'config/share.json'
];

const missing = REQUIRED.filter((file) => !fs.existsSync(path.join(ROOT, file)));
check('R2.4', missing.length === 0, missing.length === 0 ? `必需文件齐全（${REQUIRED.length} 项）` : `缺少文件：${missing.join(', ')}`);

/* ---------------- 2. JSON 合法性 ---------------- */

const JSON_FILES = ['game.json', 'project.config.json', 'package.json', 'config/game.base.json', 'config/platform.json', 'config/ads.json', 'config/share.json', 'config/remote.json'];
for (const file of JSON_FILES) {
  const full = path.join(ROOT, file);
  if (!fs.existsSync(full)) continue;
  try {
    readJson(full);
    pass('R1.2', `${file} JSON 合法`);
  } catch (err) {
    fail('R1.2', `${file} JSON 解析失败：${err.message}`);
  }
}

/* ---------------- 3. game.json 关键字段 ---------------- */

let gameJson = null;
try {
  gameJson = readJson(path.join(ROOT, 'game.json'));
} catch (err) {
  gameJson = null;
}
check('R1.2', !!(gameJson && gameJson.deviceOrientation), 'game.json 必须声明 deviceOrientation（SPEC-R1.2）');

/* ---------------- 4. 源码扫描 ---------------- */

const sourceFiles = walk(path.join(ROOT, 'src')).concat([path.join(ROOT, 'game.js')]);
const leaks = [];
const es2020 = [];
const esm = [];
const evalUse = [];
const timers = [];
const consoles = [];
const badRequires = [];

const TIMER_SCOPE = ['src/core/', 'src/scenes/'];
const CONSOLE_ALLOW = ['src/platform/', 'src/core/logger.js'];

for (const file of sourceFiles) {
  const relative = rel(file);
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((raw, index) => {
    const line = stripComment(raw);
    if (!line) return;
    const where = `${relative}:${index + 1}`;

    if (!relative.startsWith('src/platform/')) {
      const leak = line.match(/(^|[^.\w$])(wx|tt)\.[A-Za-z_$]/);
      if (leak) leaks.push(`${where}  ${raw.trim()}`);
    }

    if (/\?\.[A-Za-z_$[(]/.test(line) || /\?\?/.test(line)) es2020.push(`${where}  ${raw.trim()}`);
    if (/^\s*(import|export)\s+[\w{*]/.test(line)) esm.push(`${where}  ${raw.trim()}`);
    if (/\beval\s*\(/.test(line) || /\bnew\s+Function\s*\(/.test(line)) evalUse.push(`${where}  ${raw.trim()}`);
    if (TIMER_SCOPE.some((prefix) => relative.startsWith(prefix)) && /\b(setTimeout|setInterval)\s*\(/.test(line)) {
      timers.push(`${where}  ${raw.trim()}`);
    }
    if (!CONSOLE_ALLOW.some((prefix) => relative.startsWith(prefix)) && /console\.(log|info|warn|error|debug)\s*\(/.test(line)) {
      consoles.push(`${where}  ${raw.trim()}`);
    }

    const requires = line.matchAll(/require\(\s*(['"])([^'"]+)\1\s*\)/g);
    for (const match of requires) {
      const spec = match[2];
      if (!spec.startsWith('.')) {
        badRequires.push(`${where} 非相对依赖：${spec}`);
        continue;
      }
      const base = path.dirname(file);
      const target = path.resolve(base, spec);
      /* 小程序/小游戏运行时不做目录 index 解析，require('./x') 会直接报 module not defined */
      if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
        badRequires.push(`${where} 目录 import（小游戏不支持）：${spec}`);
        continue;
      }
      const candidates = [spec, spec + '.js', spec + '.json', path.join(spec, 'index.js')];
      if (!candidates.some((candidate) => fs.existsSync(path.resolve(base, candidate)))) {
        badRequires.push(`${where} 依赖不存在：${spec}`);
      }
    }
  });
}

check('R2.3', leaks.length === 0, leaks.length === 0 ? '业务代码无越层的 wx./tt. 调用' : `越层调用：\n    ${leaks.join('\n    ')}`);
check('R3.2', es2020.length === 0, es2020.length === 0 ? '未使用 ES2020+ 语法（?. / ??）' : `ES2020+ 语法：\n    ${es2020.join('\n    ')}`);
check('R3.1', esm.length === 0, esm.length === 0 ? '统一 CommonJS，无 import/export' : `发现 ESM 语法：\n    ${esm.join('\n    ')}`);
check('R3.3', evalUse.length === 0, evalUse.length === 0 ? '无 eval / new Function' : `动态代码：\n    ${evalUse.join('\n    ')}`);
check('R6.5', timers.length === 0, timers.length === 0 ? 'core/scenes 未使用 setTimeout/setInterval' : `定时器驱动逻辑：\n    ${timers.join('\n    ')}`);
check('R3.6', consoles.length === 0, consoles.length === 0 ? '无裸 console（统一走 logger）' : `裸 console：\n    ${consoles.join('\n    ')}`);
check('R2.5', badRequires.length === 0, badRequires.length === 0 ? '依赖全部为存在且相对的模块' : `依赖问题：\n    ${badRequires.join('\n    ')}`);

/* ---------------- 5. SPEC 规则引用完整性 ---------------- */

const specText = fs.readFileSync(path.join(ROOT, 'SPEC.md'), 'utf8');
const defined = new Set();
for (const match of specText.matchAll(/\*\*R(\d+\.\d+)\*\*/g)) defined.add(match[1]);
const referenced = new Map();
for (const file of sourceFiles) {
  const text = fs.readFileSync(file, 'utf8');
  for (const match of text.matchAll(/SPEC-R(\d+\.\d+)/g)) {
    if (!referenced.has(match[1])) referenced.set(match[1], rel(file));
  }
}
const dangling = [...referenced.entries()].filter(([rule]) => !defined.has(rule));
check('R3.7', dangling.length === 0, dangling.length === 0
  ? `SPEC 规则引用全部可解析（${referenced.size} 条）`
  : `引用了不存在的规则：${dangling.map(([rule, file]) => `R${rule} @ ${file}`).join(', ')}`);

/* ---------------- 6. 包体预算 ---------------- */

let mainBytes = 0;
for (const entry of ['game.js', 'game.json', 'src', 'config', 'assets']) mainBytes += dirSize(path.join(ROOT, entry));
check('R1.4', mainBytes <= 4 * 1024 * 1024, `主包 ${(mainBytes / 1024).toFixed(1)} KB / 上限 4096 KB`);

/* ---------------- 7. 存档版本与配置落地 ---------------- */

const saveText = fs.readFileSync(path.join(ROOT, 'src/services/save.js'), 'utf8');
check('R8.3', /SCHEMA_VERSION\s*=/.test(saveText) && /MIGRATIONS/.test(saveText), '存档具备 schema 版本与迁移表');

const adsJson = readJson(path.join(ROOT, 'config/ads.json'));
check('R10.1', adsJson.wx && adsJson.tt, '广告位配置两端齐备（可为空表示未开通）');

/* 配置渲染产物必须与 config/*.json 同步，否则运行时读到旧配置 */
let configFresh = false;
try {
  const generated = fs.readFileSync(path.join(ROOT, 'src/config-data.js'), 'utf8').replace(/\r\n/g, '\n').trim();
  configFresh = generated === renderConfigData(ROOT).replace(/\r\n/g, '\n').trim();
} catch (err) {
  configFresh = false;
}
check('R2.4', configFresh, configFresh
  ? 'src/config-data.js 与 config/*.json 同步'
  : 'src/config-data.js 缺失或过期，请运行 node tools/build.mjs');

const pkg = readJson(path.join(ROOT, 'package.json'));
const depCount = Object.keys(pkg.dependencies || {}).length;
check('R2.5', depCount === 0, depCount === 0 ? '运行时零第三方依赖' : `存在运行时依赖：${depCount} 个`);

/* ---------------- 汇总 ---------------- */

const failures = results.filter((item) => !item.ok);
console.log('\n规范自检（SPEC.md）\n' + '='.repeat(72));
for (const item of results) {
  console.log(`${item.ok ? '✓' : '✗'} [${item.rule}] ${item.message}`);
}
console.log('='.repeat(72));
console.log(`${results.length - failures.length}/${results.length} 通过`);

if (failures.length > 0) {
  console.error(`\n有 ${failures.length} 项不合规，禁止提交/提审（SPEC 第 16 章）。`);
  process.exit(1);
}
console.log('全部通过。');
