'use strict';

/* 对战版面与坐标命中共享同一份布局。SPEC-R5.1 R5.3 R7.2 */
var draw = require('./draw');
var ui = require('./ui');
var art = require('./icons');
var board = require('./board');
var sky = require('./sky');
var T = draw.THEME;
var label = ui.label;
var fill = draw.fillRoundRect;
var OUTCOME = { hit: '击中', miss: '未中', destroy: '击落' };
var COLOR = { hit: '#AE5500', miss: T.sub, destroy: T.accentDeep };

function layout(g) {
  var vp = g.viewport;
  var room = 1334-vp.safeTop-vp.safeBottom;
  var cell = Math.min(64,Math.floor((room-606)/10));
  var top = Math.round(vp.safeTop + (room-cell*10-582)/2);
  var b = { x: 395-cell*5, y: top+210, cell: cell };
  var foot = b.y+cell*10+100;
  var own = { x: 49, y: foot+16, cell: 24 };
  b.cache = board.makeCache(g,b);
  own.cache = board.makeCache(g,own);
  return {
    top: top, board: b, own: own, foot: foot,
    pause: ui.rect(32,top,88,88),
    back: ui.rect(28,top,180,88)
  };
}

function header(v,s,l,review) {
  var c = v.c, y=l.top+44;
  var ai = s.phase === 'ai';
  var text = review ? '对局复盘' : s.over ? '对局结束' : ai ? '对手回合' : '你的回合';
  if (review) ui.button(v,l.back,'返回结算','light');
  else ui.button(v,l.pause,'','light','pause',s.over || s.modal);
  var stroke = ai ? '#415785' : '#2052A1';
  label(c,text,375,y+4,50,stroke,'bold','center',stroke,12);
  label(c,text,375,y,50,'#FFF','bold','center',stroke,10);
  if (!ai && !s.over) {
    art.spark(c,245,y,15,'#FFDD57','#FFF');
    art.spark(c,505,y,15,'#FFDD57','#FFF');
  }
  if (ai) {
    fill(c,296,y+38,158,8,4,'#3C70B6');
    fill(c,296,y+38,158*(1-s.aiTimer/s.aiDuration),8,4,'#FFE67F');
  }
  fill(c,540,y-30,182,60,30,'rgba(27,81,154,0.74)');
  art.icon(c,'clock',574,y,33,'#20558F');
  label(c,ui.formatTime(s.elapsed),649,y,30,'#FFF');
}

function legend(c,x,y,state,text) {
  board.drawCell(c,x,y-17,34,state);
  label(c,text,x+44,y,24,T.sub,'bold','left');
}

function legendRow(c,s,l,review) {
  var y = l.foot-65;
  if (s.noticeTtl > 0 && !review) {
    fill(c,106,y-27,538,54,27,T.accentSoft);
    label(c,s.notice,375,y,26,T.accentDeep);
  } else if (review) {
    legend(c,70,y,'n','机头');
    legend(c,200,y,'p','机身');
    legend(c,330,y,'m','未中');
    legend(c,460,y,'h','击中');
    legend(c,590,y,'k','击落');
  } else {
    legend(c,78,y,'u','未探明');
    legend(c,272,y,'m','未中');
    legend(c,434,y,'h','击中');
    legend(c,589,y,'k','击落');
  }
}

function enemy(v,s,l,review) {
  var c=v.c, b=l.board, y=l.top+147;
  var data = s.match.enemy;
  ui.panel(c,26,l.top+111,698,l.foot-l.top-137,40);
  art.icon(c,'plane',82,y,37,T.accent);
  label(c,'敌方空域',115,y,32,T.text,'bold','left');
  label(c,'已击落',385,y,25,T.sub,'bold','left');
  label(c,data.destroyed+' / 3',509,y,28,T.accentDeep);
  for (var j=0; j<3; j++) {
    art.icon(c,'plane',583+j*42,y,32,j<data.destroyed ? T.accent : '#CCD9EB');
  }
  var aim = !s.modal && s.phase === 'player' && s.aim;
  board.axes(c,b,aim);
  board.paint(c,b,data,false,review,s.clicks);
  if (aim) {
    board.aimAt(c,b,aim,data.shots[aim.y*10+aim.x],v.input.primary.down);
  } else if (!review) board.pulse(c,b,s.lastPlayer);
  legendRow(c,s,l,review);
}

function status(c,data,plane,x,y) {
  var hurt = false;
  for (var i=0; i<plane.cells.length; i++) {
    if (data.shots[plane.cells[i]] === 2) hurt = true;
  }
  var fleet = board.FLEET[plane.id-1];
  var color = plane.alive ? (hurt ? '#A05206' : fleet[1]) : '#546384';
  var bg = plane.alive ? (hurt ? '#FFF1CD' : fleet[2]) : '#E7EBF3';
  fill(c,x,y-22,111,44,19,bg);
  art.icon(c,'plane',x+24,y,24,plane.alive ? fleet[1] : color);
  label(c,plane.alive ? (hurt ? '受损' : '完好') : '坠毁',x+70,y,23,color);
}

function record(c,y,who,shot,waiting) {
  label(c,who,324,y,25,T.sub,'bold','left');
  if (!shot) {
    label(c,waiting ? '思考中…' : '等待开火',610,y,25,T.sub);
    return;
  }
  label(c,board.coord(shot),479,y,27);
  var col = COLOR[shot.state];
  label(c,OUTCOME[shot.state]+(shot.state === 'destroy' ? '一架' : ''),613,y,26,col);
}

function fleet(v,s,l,review) {
  var c=v.c, y=l.foot, b=l.own;
  var data=s.match.player;
  ui.panel(c,26,y,698,272,40);
  board.paint(c,b,data,true,false,s.aiClicks);
  if (!review) board.pulse(c,b,s.lastAi);
  label(c,'我方机群',320,y+41,31,T.text,'bold','left');
  label(c,'存活  '+(3-data.destroyed)+' / 3',680,y+41,26,T.blue,'bold','right');
  for (var i=0; i<3; i++) status(c,data,data.planes[i],321+i*126,y+94);
  if (!s.clicks) {
    label(c,'轻点上方棋格开火',503,y+164,29,T.blue);
    label(c,'也可按住滑动，移出棋盘取消',503,y+219,24,T.sub,'normal');
  } else {
    record(c,y+148,'我方',s.lastPlayer,false);
    record(c,y+190,'对手',s.lastAi,s.phase === 'ai');
    fill(c,323,y+215,358,2,1,'#DFEAF6');
    label(c,'开火  '+s.clicks+' 次',322,y+241,24,T.sub,'normal','left');
    label(c,'命中率  '+Math.round(s.hits*100/s.clicks)+'%',678,y+241,24,T.sub,'normal','right');
  }
}

function render(s) {
  var v = s.view, l=s.layout, review = s.modal === 'review';
  sky.environment(v,s.elapsed);
  header(v,s,l,review);
  enemy(v,s,l,review);
  fleet(v,s,l,review);
}

module.exports = { layout: layout, render: render };
