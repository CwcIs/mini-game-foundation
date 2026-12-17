'use strict';

var cards=require('./cards');
var model=require('./airplane-model');

function point(i) { return {x:i%10,y:Math.floor(i/10)}; }

function choose(s,options) {
  var h=s.fox;
  function value(card) {
    var weight={cross:5,shield:4,skip:3,scan:2,radar:1};
    return weight[card.id]-h.counts[card.id]*3;
  }
  return options.slice().sort(function (a,b) { return value(b)-value(a); })[0];
}

function loot(s,n) {
  var rewards=[];
  for (var i=0;i<n;i++) {
    var options=cards.offer(s.foxDraw,s.match.enemy.destroyed-n+i+1);
    var pick=choose(s,options);
    if (cards.supply(s.fox,pick)) rewards.push(pick.name);
  }
  s.fox.loot={names:rewards.join('、') || '手牌已满',age:0};
}

// 只用公开候选点调整射击计划。探测无结果时移出已排除的区域。
function redirect(plan,board,r) {
  function outside(i) {
    var p=point(i);
    return p.x<r.x || p.y<r.y || p.x>=r.x+r.w || p.y>=r.y+r.h;
  }
  var pool=plan.path.filter(outside);
  if (!pool.length) {
    for (var i=0;i<100;i++) {
      if (!board.shots[i] && outside(i)) { pool.push(i); break; }
    }
  }
  if (pool.length) {
    plan.path=pool;
    plan.index=pool[pool.length-1];
  }
}

function prepare(s) {
  var target=s.match.player, own=s.match.enemy, h=s.fox;
  var plan=model.aiPlan(target,s.match.rng);
  if (!plan) return null;
  var n=h.counts, p=point(plan.index), id;
  var safe=own.planes.filter(function (a) {
    return a.alive && !own.shots[a.nose] && own.shields.indexOf(a.nose)<0;
  });
  if (n.radar && !s.aiClicks) id='radar';
  else if (n.scan && !target.shots[plan.index]) id='scan';
  else if (n.cross && cards.area(target,p).length>=2) id='cross';
  else if (n.shield && safe.length) id='shield';
  else if (n.skip && !(s.lastAi && s.lastAi.skipped)) id='skip';
  else if (n.radar) id='radar';
  else if (n.cross) id='cross';
  if (!id) return plan;
  plan.card=cards.list.filter(function (c) { return c.id===id; })[0];
  n[id]--;
  if (id==='radar' || id==='scan') {
    var r=id==='radar' ? {x:Math.min(p.x,8),y:Math.min(p.y,8),w:2,h:2} :
      {x:p.x,y:p.y,w:1,h:1};
    plan.region=r;
    plan.found=id==='radar' ? cards.detect(target,r) : cards.inspect(target,p).type!=='空域';
    if (!plan.found) redirect(plan,target,r);
  } else if (id==='shield') {
    own.shields.push(safe[Math.floor(s.foxRng()*safe.length)].nose);
  }
  return plan;
}

module.exports={choose:choose,loot:loot,prepare:prepare};
