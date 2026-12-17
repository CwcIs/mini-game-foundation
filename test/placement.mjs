#!/usr/bin/env node
import assert from 'node:assert/strict';
import test from 'node:test';
import model from '../src/scenes/airplane-model.js';

const poses = Object.freeze([
  Object.freeze({ x: 0, y: 2, dir: 0 }),
  Object.freeze({ x: 9, y: 2, dir: 2 }),
  Object.freeze({ x: 2, y: 5, dir: 1 })
]);

test('边界布阵按传入顺序编号，机头、机身与空格判定正确', () => {
  const ordered = [poses[2], poses[0], poses[1]];
  const board = model.boardFromPlacements(ordered);
  assert.deepEqual(model.placements(board), ordered);
  assert.equal(board.grid.filter(Boolean).length, 30);
  assert.equal(board.nose.filter(Boolean).length, 3);
  for (const [i, { x, y, dir }] of ordered.entries()) {
    assert.equal(board.planes[i].id, i + 1);
    assert.equal(board.nose[model.index(x, y)], 1);
    for (const j of model.shape(x, y, dir)) assert.equal(board.grid[j], i + 1);
  }
  assert.equal(model.fire(board, 5, 5).state, 'miss');
  assert.deepEqual(model.fire(board, 1, 2), { ok: true, state: 'hit', plane: 1 });
  for (const [i, { x, y }] of ordered.entries()) {
    assert.deepEqual(model.fire(board, x, y), { ok: true, state: 'destroy', plane: i });
  }
  assert.equal(board.destroyed, 3);
  assert.equal(board.shots.filter(v => v === 3).length, 30);
  assert.deepEqual(model.placements(board), ordered);
});

test('坐标、编辑副本、新棋盘及战况相互独立', () => {
  const editable = structuredClone(poses);
  const first = model.boardFromPlacements(editable);
  const second = model.boardFromPlacements(poses);
  const copy = model.placements(first);
  editable[0].x = 4;
  copy[1].dir = 0;
  assert.deepEqual(model.placements(first), poses);
  model.fire(first, 0, 2);
  assert.equal(second.destroyed, 0);
  assert.ok(!second.shots.some(Boolean));
  assert.equal(second.planes[0].alive, true);
  for (const key of ['grid', 'nose', 'shots', 'planes']) assert.notEqual(first[key], second[key]);
  assert.notEqual(first.planes[0].cells, second.planes[0].cells);
  assert.deepEqual(model.boardFromPlacements(model.placements(first)), second);
});

test('缺失、多余、重复及局部重叠的飞机均拒绝，不返回部分棋盘', () => {
  const [a, b, c] = poses;
  const overlap = { x: 2, y: 3, dir: 0 };
  for (const bad of [
    null, undefined, {}, 'abc', [], [a], [a, b], [a, b, c, a], [a, , c], [a, b, null],
    [a, b, a], [a, b, overlap], [a, b, []], [a, b, {}], [a, b, { get x() { throw new Error(); } }]
  ]) assert.equal(model.boardFromPlacements(bad), null);
});

test('非法数字、出界机头、越界机翼与机尾均拒绝', () => {
  const [a, b, c] = poses;
  const invalid = [{ x: 0 }, { x: 8 }, { y: 7 }, { dir: 4 }, { dir: -1 }];
  for (const key of ['x', 'y', 'dir']) {
    for (const value of [-1, 10, 1.5, NaN, Infinity, undefined, null, true, String(c[key])]) {
      invalid.push({ [key]: value });
    }
  }
  for (const patch of invalid) {
    assert.equal(model.boardFromPlacements([a, b, { ...c, ...patch }]), null);
  }
});

test('随机布阵往返无损，固定种子的双方棋盘和随机序列保持不变', () => {
  const match = model.createMatch(2436);
  assert.deepEqual(model.placements(match.player), [
    { x: 6, y: 4, dir: 3 }, { x: 3, y: 3, dir: 1 }, { x: 8, y: 7, dir: 2 }
  ]);
  assert.deepEqual(model.placements(match.enemy), [
    { x: 2, y: 3, dir: 1 }, { x: 4, y: 6, dir: 0 }, { x: 7, y: 4, dir: 3 }
  ]);
  assert.deepEqual([match.rng(), match.rng(), match.rng()], [0.7856638601515442, 0.3728867219761014, 0.5069652430247515]);
  for (let seed = 1; seed <= 200; seed++) {
    const board = model.createBoard(model.createRng(seed));
    assert.deepEqual(model.boardFromPlacements(model.placements(board)), board);
  }
});
