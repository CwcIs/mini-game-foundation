'use strict';

/* 手动布阵。拖动只改预览，松手并通过边界、重叠检查才改草稿。SPEC-R7.2 R7.4 */
var model = require('./airplane-model');
var board = require('../render/board');
var ui = require('../render/ui');
var view = require('../render/placement-view');
var controls = require('./controls');
var state = null;

/* 用规则模型产生四套相对于机头的偏移，越界时仍能标红棋盘内的部分。 */
var OFFSETS = [0,1,2,3].map(function (dir) {
  return model.shape(4,4,dir).map(function (i) {
    return { x: i%10-4, y: Math.floor(i/10)-4 };
  });
});

function rebuild() {
  state.owners.fill(0);
  state.count = 0;
  state.poses.forEach(function (p,i) {
    if (!p) return;
    state.count++;
    state.dirs[i] = p.dir;
    model.shape(p.x,p.y,p.dir).forEach(function (cell) { state.owners[cell] = i+1; });
  });
}

function layout(g) {
  state.view = ui.view(g);
  state.layout = view.layout(g);
  state.preview = null;
}

function enter(g) {
  state = {
    poses: g.draft ? g.draft.slice() : [null,null,null],
    dirs: [1,1,1], owners: new Uint8Array(100), offsets: OFFSETS,
    selected: 0, count: 0, time: 0, preview: null, notice: '', ttl: 0
  };
  rebuild();
  state.selected = Math.max(0,state.poses.indexOf(null));
  layout(g);
}

function note(text,error) {
  state.notice = text;
  state.error = !!error;
  state.ttl = 1400;
}

function owner(p) {
  return p ? state.owners[model.index(p.x,p.y)]-1 : -1;
}

function slotAt(x,y) {
  var slots = state.layout.slots;
  for (var i=0; i<slots.length; i++) {
    if (ui.contains(slots[i],x,y)) return i;
  }
  return -1;
}

function validate(slot,p) {
  var cells = model.shape(p.x,p.y,p.dir);
  if (!cells) return '飞机超出棋盘';
  for (var i=0; i<cells.length; i++) {
    var id = state.owners[cells[i]];
    if (id && id !== slot+1) return '飞机不能重叠';
  }
  return '';
}

function candidate(pointer) {
  if (!pointer) return null;
  var box = state.layout.board;
  var end = board.cellAt(box,pointer.x,pointer.y);
  if (!end) return null;
  var x = pointer.startX === undefined ? pointer.x : pointer.startX;
  var y = pointer.startY === undefined ? pointer.y : pointer.startY;
  var start = board.cellAt(box,x,y);
  var slot = slotAt(x,y);
  if (!start && slot < 0) return null;
  var from = owner(start);
  if (from >= 0) {
    if (end.x === start.x && end.y === start.y) return { slot: from, select: true };
    slot = from;
    /* 抓住机翼或尾部移动时保持指尖在原来的部位。 */
    end.x += state.poses[slot].x-start.x;
    end.y += state.poses[slot].y-start.y;
  }
  if (slot < 0) slot = state.selected;
  end.dir = state.dirs[slot];
  return { slot: slot, pose: end, reason: validate(slot,end) };
}

function place(g,slot,pose) {
  var reason = validate(slot,pose);
  if (reason) {
    note(reason,true);
    return;
  }
  state.poses[slot] = pose;
  rebuild();
  state.selected = state.count < 3 ? state.poses.indexOf(null) : slot;
  state.ttl = 0;
  g.audio.cue('hit');
  controls.vibrate(g,'light');
}

function rotate() {
  var i = state.selected;
  var pose = state.poses[i];
  var dir = (state.dirs[i]+1)%4;
  if (pose) {
    var next = { x: pose.x, y: pose.y, dir: dir };
    var error = validate(i,next);
    if (error) {
      note(error+'，请先移动或收回',true);
      return;
    }
    state.poses[i] = next;
    rebuild();
  }
  state.dirs[i] = dir;
}

function handle(g,p) {
  var l=state.layout, i=state.selected;
  var hit = function (b) { return ui.clicked(b,p); };
  state.ttl = 0;
  if (hit(l.back)) {
    g.draft = state.poses.slice();
    g.app.setScene('home');
  } else if (hit(l.confirm)) {
    if (state.count !== 3) {
      note('请先放好 3 架飞机',true);
      return;
    }
    g.draft = state.poses.slice();
    g.app.setScene('battle',{ placements: state.poses });
  } else if (hit(l.rotate)) {
    rotate();
  } else if (hit(l.remove)) {
    if (!state.poses[i]) note('请先选中已放置的飞机',true);
    else state.poses[i] = null;
    rebuild();
  } else if (hit(l.clear)) {
    state.poses = [null,null,null];
    state.dirs = [1,1,1];
    state.selected = 0;
    rebuild();
  } else if (hit(l.random)) {
    state.poses = model.placements(model.createBoard(model.createRng(Math.floor(Math.random()*0xffffffff))));
    state.selected = 0;
    rebuild();
    note('已随机布阵，可继续调整');
  } else {
    var slot = slotAt(p.x,p.y);
    if (slot >= 0 && hit(l.slots[slot])) state.selected = slot;
    else {
      var choice = candidate(p);
      if (!choice) return;
      if (choice.select) state.selected = choice.slot;
      else {
        place(g,choice.slot,choice.pose);
        return;
      }
    }
  }
  g.audio.cue('tap');
}

function update(dt,g) {
  state.time += dt;
  state.ttl -= dt;
  var action = ui.action(g.input);
  if (action) {
    state.preview = null;
    handle(g,action);
    return;
  }
  state.preview = candidate(g.input.primary.down ? g.input.primary : g.input.hover);
}

module.exports = {
  id: 'placement', enter: enter, update: update, resize: layout, resume: layout,
  render: function () { view.render(state); },
  exit: function () { state = null; },
  debug: function () { return { state: state, layout: state.layout }; }
};
