'use strict';

var model = require('./airplane-model');
var N = model.SIZE;
var cards = [
  { id:'shield', weight:15, name:'护航', effect:'护住机头一次', hint:'选我方一格 · 机头首次被击只算击中' },
  { id:'cross', weight:20, name:'十字', effect:'十字轰炸最多五格', hint:'选敌方中心格 · 同时攻击上下左右' },
  { id:'scan', weight:30, name:'侦察', effect:'看一格，再开火', hint:'选敌方一格 · 查看后仍可开火' },
  { id:'skip', weight:10, name:'禁飞', effect:'让对手停一回合', hint:'选择开火点 · 对手跳过下一回合' },
  { id:'radar', weight:25, name:'雷达', effect:'探敌范围最大 4×4', hint:'最多框选 4×4 格 · 只报有无敌机' }
];
var RADAR_LIMIT=4;

function hand() {
  var counts={};
  for (var i=0;i<cards.length;i++) counts[cards[i].id]=+(cards[i].id==='scan' || cards[i].id==='cross');
  return {counts:counts,used:false,selected:null,drag:null,peek:null,held:0,intel:[],fx:null,supply:null,
    region:null,preview:null,report:null};
}

function draw(rng,pool) {
  pool=pool || cards;
  var total=pool.reduce(function (sum,c) { return sum+c.weight; },0);
  var roll=rng()*total;
  for (var i=0;i<pool.length;i++) {
    roll-=pool[i].weight;
    if (roll<0) return pool[i];
  }
  return pool[pool.length-1];
}

function total(h) {
  return cards.reduce(function (sum,c) { return sum+h.counts[c.id]; },0);
}

// 双方分别按损失序号使用同一串随机数，候选不受选牌和操作速度影响。
function offer(rng,loss) {
  var pool=cards.slice(), options=[];
  while (options.length<(loss===2 ? 3 : 2)) {
    var card=draw(rng,pool);
    options.push(card);
    pool.splice(pool.indexOf(card),1);
  }
  return options;
}

// 十次独立公平试验，尾部各占 56/1024。稀有组合后插入一轮混合补给。
function untilDrop(shots) {
  return (7-shots%10+10)%10;
}

function scheduled(previous) {
  return [cards[0],cards[3],cards[1]][(previous ? previous.round : 0)%3];
}

function airDrop(rng,previous) {
  var score=0;
  for (var i=0;i<10;i++) if (rng()<.5) score++;
  var tier=previous && previous.tier ? 0 : score<3 ? -1 : score>7 ? 1 : 0;
  var intel=[cards[2],cards[4]], tactical=[cards[0],cards[1],cards[3]];
  var first=draw(rng,tier===1 ? tactical : intel);
  var pool=tier===-1 ? intel : tier===1 ? tactical : [scheduled(previous)];
  var second=draw(rng,pool.filter(function (c) {return c!==first;}));
  return {round:(previous ? previous.round : 0)+1,score:score,tier:tier,options:[first,second]};
}

function supply(h,card) {
  if (total(h)>=4) return null;
  h.counts[card.id]++;
  h.supply={card:card,age:0};
  return card;
}

function invalid(h,board,id,i) {
  if (id==='cross') return '';
  if (board.shots[i] && (board.retries.indexOf(i)<0 || id==='shield' || id==='scan')) return '已点过，换个格子吧';
  if (id==='shield' && board.shields.indexOf(i)>=0) return '已受保护';
  if (id==='scan' && h.intel.some(function (p) { return model.index(p.x,p.y)===i; })) return '已侦察';
  return '';
}

function inspect(board, cell) {
  var i = model.index(cell.x,cell.y);
  return { x:cell.x, y:cell.y, type:board.nose[i] ? '机头' : board.grid[i] ? '机身' : '空域' };
}

// 宽高独立，包含起止格。反向拖动时仍以手指按下的格子为锚点。
function radarRegion(start,end) {
  var span=RADAR_LIMIT-1;
  var dx=Math.max(-span,Math.min(span,end.x-start.x));
  var dy=Math.max(-span,Math.min(span,end.y-start.y));
  return {x:start.x+Math.min(dx,0),y:start.y+Math.min(dy,0),w:Math.abs(dx)+1,h:Math.abs(dy)+1};
}

// 只在确认后查询。已击落的飞机仍占用 grid，不能把残骸算作敌机。
function detect(board,r) {
  if (!r || !Number.isInteger(r.x) || !Number.isInteger(r.y) ||
      !Number.isInteger(r.w) || !Number.isInteger(r.h) ||
      r.w<1 || r.h<1 || r.w>RADAR_LIMIT || r.h>RADAR_LIMIT ||
      r.x<0 || r.y<0 || r.x+r.w>N || r.y+r.h>N) return null;
  for (var y=r.y;y<r.y+r.h;y++) {
    for (var x=r.x;x<r.x+r.w;x++) {
      var owner=board.grid[model.index(x,y)];
      if (owner && board.planes[owner-1].alive) return true;
    }
  }
  return false;
}

var STEPS = [[0,0],[0,-1],[0,1],[-1,0],[1,0]];
function area(board,cell) {
  var cells = [];
  for (var i=0; i<STEPS.length; i++) {
    var x=cell.x+STEPS[i][0], y=cell.y+STEPS[i][1];
    if (x<0 || y<0 || x>=N || y>=N) continue;
    var index=model.index(x,y);
    if (board.shots[index] && board.retries.indexOf(index)<0) continue;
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

module.exports = { untilDrop:untilDrop, scheduled:scheduled, total:total, airDrop:airDrop, draw:draw, offer:offer, invalid:invalid, supply:supply, duration:850, list:cards, hand:hand,
  inspect:inspect, area:area, spread:spread, radarLimit:RADAR_LIMIT, radarRegion:radarRegion, detect:detect };
