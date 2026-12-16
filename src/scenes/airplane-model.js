'use strict';

/**
 * 飞机棋规则模型：纯逻辑、零平台依赖，可直接在 Node 里单测。
 * 几何口径见 docs/v0.1.0/rules.md：
 *   机身 4 格（含机头）、机翼 5 格（机头后一格、垂直机身）、机尾 3 格（机身末端），整机 10 格。
 * 坐标：0..9，索引 = y * 10 + x。SPEC-R2.1
 */

var SIZE = 10;
var TOTAL = SIZE * SIZE;
var DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
var POSES = null;

function index(x, y) {
  return y * SIZE + x;
}

/**
 * 线性同余随机源：可注入种子，测试可复现。
 */
function createRng(seed) {
  var state = (seed >>> 0) || 0x9e3779b9;
  return function () {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * 按「机头 + 朝向」生成 10 格；出界返回 null。
 * @param {number} noseX 0..9
 * @param {number} noseY 0..9
 * @param {number} dir 从机头到机尾：0 右 / 1 下 / 2 左 / 3 上
 * @returns {number[]|null}
 */
function shape(noseX, noseY, dir) {
  if (!Number.isInteger(noseX) || !Number.isInteger(noseY) ||
      !Number.isInteger(dir) || dir < 0 || dir >= DIRS.length) return null;
  var d = DIRS[dir];
  var px = -d[1];
  var py = d[0];
  var cells = [];
  var seen = {};
  var i;
  var cx;
  var cy;
  var key;

  function add(x, y) {
    if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) return false;
    key = y * SIZE + x;
    if (seen[key]) return true;
    seen[key] = 1;
    cells.push(key);
    return true;
  }

  for (i = 0; i < 4; i++) {
    if (!add(noseX + d[0] * i, noseY + d[1] * i)) return null;
  }
  cx = noseX + d[0];
  cy = noseY + d[1];
  for (i = -2; i <= 2; i++) {
    if (!add(cx + px * i, cy + py * i)) return null;
  }
  cx = noseX + d[0] * 3;
  cy = noseY + d[1] * 3;
  for (i = -1; i <= 1; i++) {
    if (!add(cx + px * i, cy + py * i)) return null;
  }
  return cells.length === 10 ? cells : null;
}

function allPoses() {
  if (POSES) return POSES;
  POSES = [];
  for (var dir = 0; dir < 4; dir++) {
    for (var y = 0; y < SIZE; y++) {
      for (var x = 0; x < SIZE; x++) {
        var cells = shape(x, y, dir);
        if (cells) POSES.push({ nose: index(x, y), cells: cells });
      }
    }
  }
  return POSES;
}

function shuffle(list, rng) {
  for (var i = list.length - 1; i > 0; i--) {
    var j = Math.floor(rng() * (i + 1));
    var tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

function overlaps(grid, cells) {
  for (var i = 0; i < cells.length; i++) {
    if (grid[cells[i]]) return true;
  }
  return false;
}

function newBoard() {
  return {
    grid: new Uint8Array(TOTAL),
    nose: new Uint8Array(TOTAL),
    shots: new Uint8Array(TOTAL),
    planes: [],
    shields: [], retries: [],
    destroyed: 0
  };
}

function placePlane(board, nose, cells) {
  if (overlaps(board.grid, cells)) return false;
  var id = board.planes.length + 1;
  for (var k = 0; k < cells.length; k++) board.grid[cells[k]] = id;
  board.nose[nose] = 1;
  board.planes.push({ id: id, nose: nose, cells: cells, alive: true });
  return true;
}

/* shape 最先沿机身顺序写入四格，前两格的偏移即机头到机尾的方向。 */
function placements(board) {
  return board.planes.map(function (plane) {
    var step = plane.cells[1] - plane.nose;
    var dir = DIRS.findIndex(function (d) { return index(d[0], d[1]) === step; });
    return { x: plane.nose % SIZE, y: Math.floor(plane.nose / SIZE), dir: dir };
  });
}

/* 每次从坐标重建，编辑中的数据及上一局的命中记录都不进入新棋盘。 */
function boardFromPlacements(poses) {
  try {
    if (!Array.isArray(poses) || poses.length !== 3) return null;
    var board = newBoard();
    for (var i = 0; i < 3; i++) {
      var pose = poses[i];
      if (!pose || typeof pose !== 'object' || Array.isArray(pose)) return null;
      var cells = shape(pose.x, pose.y, pose.dir);
      if (!cells || !placePlane(board, cells[0], cells)) return null;
    }
    return board;
  } catch (err) {
    /* 输入对象的字段可能无法读取，拒绝整组布阵。 */
    return null;
  }
}

/**
 * 随机摆放 3 架：洗牌全部合法姿态，逐个放，冲突跳过。
 */
function createBoard(rng) {
  var board = newBoard();
  var attempts = 0;
  while (board.planes.length < 3 && attempts < 80) {
    attempts += 1;
    board = newBoard();
    var poses = shuffle(allPoses().slice(), rng);
    for (var i = 0; i < poses.length && board.planes.length < 3; i++) {
      var pose = poses[i];
      placePlane(board, pose.nose, pose.cells);
    }
  }
  return board;
}

/**
 * 开火：0 未开火 / 1 未中 / 2 击中 / 3 击落（整机 10 格一并标记）。
 * @returns {{ok:boolean, state?:string, plane?:number, reason?:string}}
 */
function fire(board, x, y) {
  if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) return { ok: false, reason: 'bounds' };
  var i = index(x, y);
  var retry=board.retries.indexOf(i);
  if (board.shots[i] && retry<0) return { ok: false, reason: 'shot' };
  var slot=board.shields.indexOf(i), guarded=slot>=0;
  if (guarded) board.shields.splice(slot,1);
  if (retry>=0) board.retries.splice(retry,1);
  // 受保护的机头首次只记作击中，之后仍是合法目标。
  if (guarded && board.nose[i]) board.retries.push(i);
  var owner = board.grid[i];
  if (!owner) {
    board.shots[i] = 1;
    return { ok: true, state: 'miss' };
  }
  var plane = board.planes[owner - 1];
  if (!board.nose[i] || guarded) {
    board.shots[i] = 2;
    return { ok: true, state: 'hit', plane: owner - 1 };
  }
  for (var k = 0; k < plane.cells.length; k++) {
    var shield=board.shields.indexOf(plane.cells[k]);
    if (shield>=0) board.shields.splice(shield,1);
    board.shots[plane.cells[k]] = 3;
  }
  plane.alive = false;
  board.destroyed += 1;
  return { ok: true, state: 'destroy', plane: owner - 1 };
}

function addNeighbor(cand, seen, board, x, y) {
  if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) return;
  var i = index(x, y);
  if (seen[i] || board.shots[i]) return;
  seen[i] = 1;
  cand.push(i);
}

/**
 * AI 选点：优先补刀已击中格的四邻，否则在未打过的格里随机。
 * 仅使用已公开的射击记录和可重试标记。
 */
function aiCandidates(board) {
  var cand = [];
  var seen = {};
  var i;
  for (i = 0; i < TOTAL; i++) {
    if (board.shots[i] !== 2) continue;
    var x = i % SIZE;
    var y = (i - x) / SIZE;
    addNeighbor(cand, seen, board, x + 1, y);
    addNeighbor(cand, seen, board, x - 1, y);
    addNeighbor(cand, seen, board, x, y + 1);
    addNeighbor(cand, seen, board, x, y - 1);
  }
  // 护航拦截后的可重试点与相邻格一起参与抽选，避免它被拖到整盘搜完。
  if (board.retries.length) return cand.concat(board.retries);
  if (cand.length) return cand;
  var pool = [];
  for (i = 0; i < TOTAL; i++) {
    if (board.shots[i] === 0) pool.push(i);
  }
  return pool;
}

// 镜头只展示真实可选点。只抽一次随机数，暂停和渲染不影响局势。
function aiPlan(board,rng) {
  var pool=aiCandidates(board);
  if (!pool.length) return null;
  var n=pool.length, key=Math.floor(rng()*n);
  var path=[];
  if (n>2) path.push(pool[(key+Math.floor(n*.37))%n]);
  if (n>1) path.push(pool[(key+Math.floor(n*.67))%n]);
  path.push(pool[key]);
  return { path:path, index:pool[key], fired:false };
}

function aiPick(board,rng) {
  var plan=aiPlan(board,rng);
  return plan ? plan.index : -1;
}

function createMatch(seed) {
  var rng = createRng(seed);
  return { rng: rng, player: createBoard(rng), enemy: createBoard(rng) };
}

module.exports = {
  SIZE: SIZE,
  index: index,
  createRng: createRng,
  shape: shape,
  placements: placements,
  boardFromPlacements: boardFromPlacements,
  createBoard: createBoard,
  fire: fire,
  aiPick: aiPick,
  aiPlan: aiPlan,
  createMatch: createMatch
};
