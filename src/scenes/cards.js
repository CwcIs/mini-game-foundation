'use strict';

var model = require('./airplane-model');
var N = model.SIZE;
var cards = [
  { id:'shield', weight:10, name:'护航', effect:'抵挡击落', hint:'选我方一格 · 机头首次被击只算击中' },
  { id:'cross', weight:15, name:'十字', effect:'扩散五格', hint:'选敌方中心格 · 同时攻击上下左右' },
  { id:'scan', weight:45, name:'侦察', effect:'查看一格', hint:'选敌方一格 · 查看后仍可开火' },
  { id:'skip', weight:30, name:'禁飞', effect:'跳过对手', hint:'选择开火点 · 对手跳过下一回合' }
];

function hand() {
  var counts={};
  for (var i=0;i<cards.length;i++) counts[cards[i].id]=1;
  return {counts:counts,selected:null,drag:null,peek:null,held:0,intel:[],fx:null,supply:null};
}

function draw(rng) {
  var roll=rng()*100;
  for (var i=0;i<cards.length;i++) {
    roll-=cards[i].weight;
    if (roll<0) return cards[i];
  }
  return cards[cards.length-1];
}

function supply(h,card) {
  h.counts[card.id]++;
  h.supply={card:card,age:0};
  return card;
}

function invalid(h,board,id,i) {
  if (id==='cross') return '';
  if (board.shots[i]) return '已点过，换个格子吧';
  if (id==='shield' && board.shields.indexOf(i)>=0) return '已受保护';
  if (id==='scan' && h.intel.some(function (p) { return model.index(p.x,p.y)===i; })) return '已侦察';
  return '';
}

function inspect(board, cell) {
  var i = model.index(cell.x,cell.y);
  return { x:cell.x, y:cell.y, type:board.nose[i] ? '机头' : board.grid[i] ? '机身' : '空域' };
}

var STEPS = [[0,0],[0,-1],[0,1],[-1,0],[1,0]];
function area(board,cell) {
  var cells = [];
  for (var i=0; i<STEPS.length; i++) {
    var x=cell.x+STEPS[i][0], y=cell.y+STEPS[i][1];
    if (x<0 || y<0 || x>=N || y>=N || board.shots[model.index(x,y)]) continue;
    cells.push({ x:x, y:y });
  }
  return cells;
}

// 同时结算：先记所有机身命中，再标记击落，避免机头吞掉同一轮的其余落点。
function spread(board,cell) {
  var cells = area(board,cell);
  var hits=0, down=0;
  for (var pass=0; pass<2; pass++) {
    for (var i=0; i<cells.length; i++) {
      var p=cells[i];
      if (board.nose[model.index(p.x,p.y)] !== pass) continue;
      var result=model.fire(board,p.x,p.y);
      if (result.state !== 'miss') hits++;
      if (result.state === 'destroy') down++;
    }
  }
  return { count:cells.length, hits:hits, down:down,
    state:down ? 'destroy' : hits ? 'hit' : 'miss' };
}

module.exports = { draw:draw, invalid:invalid, supply:supply, duration:850, list:cards, hand:hand, inspect:inspect, area:area, spread:spread };
