#!/usr/bin/env node
/**
 * 构建脚本（零依赖）。
 *
 *   node tools/build.mjs           # 生成微信工程根配置（game.json / project.config.json）
 *   node tools/build.mjs --wx      # 额外产出 dist/wx（微信小游戏独立导入目录）
 *   node tools/build.mjs --tt      # 额外产出 dist/tt（抖音小游戏）
 *   node tools/build.mjs --h5      # 额外产出 dist/h5（浏览器预览，含 CommonJS 打包）
 *
 * 规范依据：SPEC-R1.2 R1.4 R2.4 R2.5
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderConfigData } from './config-data.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARGS = process.argv.slice(2);
const LIMITS = { main: 4 * 1024 * 1024, total: 20 * 1024 * 1024 };
const PACKAGE_ENTRIES = ['game.js', 'game.json', 'src', 'config', 'assets'];

/* 小游戏运行时不能 require('*.json')，构建期把 config 渲染成 src/config-data.js */
fs.writeFileSync(path.join(ROOT, 'src', 'config-data.js'), renderConfigData(ROOT));

function has(flag) {
  return ARGS.includes(flag);
}

function readJson(file) {
  /* Windows 编辑器可能写入 BOM，统一剥掉，避免 JSON.parse 失败 */
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
}

function rmrf(target) {
  fs.rmSync(target, { recursive: true, force: true });
}

function copyRecursive(src, dst) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const name of fs.readdirSync(src)) copyRecursive(path.join(src, name), path.join(dst, name));
    return;
  }
  if (path.basename(src) === '.DS_Store') return;
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}

function dirSize(target) {
  if (!fs.existsSync(target)) return 0;
  const stat = fs.statSync(target);
  if (!stat.isDirectory()) return stat.size;
  let total = 0;
  for (const name of fs.readdirSync(target)) total += dirSize(path.join(target, name));
  return total;
}

function packageSize(baseDir) {
  let total = 0;
  for (const entry of PACKAGE_ENTRIES) total += dirSize(path.join(baseDir, entry));
  return total;
}

function kb(bytes) {
  return (bytes / 1024).toFixed(1) + ' KB';
}

function gameJsonFor(platformConfig, base) {
  return Object.assign({}, base, platformConfig.game || {});
}

function projectConfigFor(platformConfig, platformName, previousAppid) {
  const config = JSON.parse(JSON.stringify(platformConfig.projectConfig || {}));
  const envKey = platformName === 'wx' ? 'MG_WX_APPID' : 'MG_TT_APPID';
  if (process.env[envKey]) config.appid = process.env[envKey];
  else if (!config.appid && previousAppid) config.appid = previousAppid;
  if (typeof config.appid !== 'string') config.appid = '';
  return config;
}

/* ---------------- H5 打包（最小 CommonJS 运行时，零依赖） ---------------- */

function resolveModuleId(fromId, spec) {
  if (!spec.startsWith('.')) {
    throw new Error(`[build] 只允许相对路径依赖：${fromId} -> ${spec}（SPEC-R2.5）`);
  }
  const joined = path.posix.normalize(path.posix.join(path.posix.dirname(fromId), spec));
  const candidates = [joined, joined + '.js', joined + '.json', joined + '/index.js'];
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(ROOT, candidate))) {
      const stat = fs.statSync(path.join(ROOT, candidate));
      if (stat.isFile()) return candidate;
    }
  }
  throw new Error(`[build] 无法解析模块：${fromId} -> ${spec}`);
}

function bundleH5(entryId) {
  const modules = new Map();
  const queue = [entryId];
  while (queue.length > 0) {
    const id = queue.shift();
    if (modules.has(id)) continue;
    const abs = path.join(ROOT, id);
    if (id.endsWith('.json')) {
      modules.set(id, 'module.exports = ' + JSON.stringify(readJson(abs)) + ';');
      continue;
    }
    let code = fs.readFileSync(abs, 'utf8');
    code = code.replace(/require\(\s*(['"])([^'"]+)\1\s*\)/g, (match, quote, spec) => {
      const dep = resolveModuleId(id, spec);
      queue.push(dep);
      return `require(${JSON.stringify(dep)})`;
    });
    modules.set(id, code);
  }

  const parts = [];
  parts.push('(function(){\n"use strict";\nvar __registry = Object.create(null);');
  parts.push('var __cache = Object.create(null);');
  parts.push('function __require(id){');
  parts.push('  if (__cache[id]) return __cache[id].exports;');
  parts.push('  var factory = __registry[id];');
  parts.push('  if (!factory) throw new Error("[bundle] module not found: " + id);');
  parts.push('  var module = { exports: {} };');
  parts.push('  __cache[id] = module;');
  parts.push('  factory(module, module.exports, __require);');
  parts.push('  return module.exports;');
  parts.push('}');
  for (const [id, code] of modules) {
    parts.push(`__registry[${JSON.stringify(id)}] = function(module, exports, require){\n${code}\n};`);
  }
  // Pages 的图片请求可能晚于首帧，关键插画随脚本送达并在启动前解码。
  const cover = {};
  for (const file of ['cards.png','radar.jpg','cabin.jpg','title.png','duel.png','chest.png']) {
    const mime = file.endsWith('.jpg') ? 'jpeg' : 'png';
    const data = fs.readFileSync(path.join(ROOT,'assets',file)).toString('base64');
    cover[path.parse(file).name] = 'data:image/'+mime+';base64,'+data;
  }
  parts.push('var __coverImages = {};');
  parts.push('var artwork = '+JSON.stringify(cover)+';');
  parts.push(`Promise.all(Object.keys(artwork).map(function(key){
    return new Promise(function(done){
      var image=new Image();
      image.onload=function(){ __coverImages[key]=image; done(); };
      image.onerror=function(){ done(); };
      image.src=artwork[key];
    });
  })).then(function(){ __require(${JSON.stringify(entryId)}); });`);
  parts.push('})();');
  return { code: parts.join('\n'), moduleCount: modules.size };
}

const H5_HTML = [
  '<!doctype html>',
  '<html lang="zh-CN">',
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">',
  '<title>起飞吧！机长</title>',
  '<style>html,body{margin:0;height:100%;background:#082D31;overflow:hidden}canvas{display:block;user-select:none;-webkit-touch-callout:none}</style>',
  '</head>',
  '<body>',
  '<script src="./bundle.js"></script>',
  '</body>',
  '</html>',
  ''
].join('\n');

/* ---------------- 主流程 ---------------- */

const base = readJson(path.join(ROOT, 'config', 'game.base.json'));
const platformTable = readJson(path.join(ROOT, 'config', 'platform.json'));

const report = [];

/* 1) 微信工程：就地生成根配置，开发者工具可直接打开本仓库 */
const wxConfig = platformTable.wx || {};
const wxProjectPath = path.join(ROOT, 'project.config.json');
let previousWxAppid = '';
if (fs.existsSync(wxProjectPath)) {
  try {
    previousWxAppid = readJson(wxProjectPath).appid || '';
  } catch (err) {
    previousWxAppid = '';
  }
}
writeJson(path.join(ROOT, 'game.json'), gameJsonFor(wxConfig, base));
writeJson(wxProjectPath, projectConfigFor(wxConfig, 'wx', previousWxAppid));
report.push(['wx', '根目录已生成 game.json + project.config.json', packageSize(ROOT)]);

/* 独立导入目录只拷贝运行文件。避免把文档、测试、其他平台产物及本地预览文件带入微信包。 */
if (has('--wx')) {
  const outDir = path.join(ROOT, 'dist', 'wx');
  fs.mkdirSync(outDir, { recursive: true });
  for (const entry of ['game.js', 'game.json', 'src', 'assets', 'project.config.json']) {
    const target = path.join(outDir, entry);
    if (entry === 'src' || entry === 'assets') rmrf(target);
    copyRecursive(path.join(ROOT, entry), target);
  }
  report.push(['wx', '已产出 dist/wx', packageSize(outDir)]);
}

/* 2) 抖音工程：dist/tt 独立代码包 */
if (has('--tt')) {
  const ttConfig = platformTable.tt || {};
  const outDir = path.join(ROOT, 'dist', 'tt');
  rmrf(outDir);
  fs.mkdirSync(outDir, { recursive: true });
  for (const entry of PACKAGE_ENTRIES) {
    const src = path.join(ROOT, entry);
    if (fs.existsSync(src)) copyRecursive(src, path.join(outDir, entry));
  }
  writeJson(path.join(outDir, 'game.json'), gameJsonFor(ttConfig, base));
  writeJson(path.join(outDir, 'project.config.json'), projectConfigFor(ttConfig, 'tt', ''));
  report.push(['tt', '已产出 dist/tt', packageSize(outDir)]);
}

/* 3) H5 预览：dist/h5 */
if (has('--h5')) {
  const outDir = path.join(ROOT, 'dist', 'h5');
  rmrf(outDir);
  fs.mkdirSync(outDir, { recursive: true });
  const bundled = bundleH5('game.js');
  copyRecursive(path.join(ROOT, 'assets'), path.join(outDir, 'assets'));
  fs.writeFileSync(path.join(outDir, 'bundle.js'), bundled.code + '\n');
  fs.writeFileSync(path.join(outDir, 'index.html'), H5_HTML);
  report.push(['h5', `已产出 dist/h5（${bundled.moduleCount} 个模块）`, dirSize(outDir)]);
}

/* 4) 预算校验 SPEC-R1.4 */
let failed = false;
for (const [name, note, bytes] of report) {
  const overMain = bytes > LIMITS.main;
  if (name !== 'h5' && overMain) failed = true;
  console.log(`[build] ${name.padEnd(3)} ${note}  包体=${kb(bytes)}${name === 'h5' ? '' : `  主包上限=${kb(LIMITS.main)}`}${name !== 'h5' && overMain ? '  ❌ 超出主包上限' : ''}`);
}

if (failed) {
  console.error('[build] 包体超出 SPEC-R1.4 预算，请拆分分包或压缩资源。');
  process.exit(1);
}

console.log('[build] 完成。微信开发者工具直接「导入项目」选择本目录即可。');
