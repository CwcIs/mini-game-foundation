'use strict';

/* 原生 Canvas 图标，尺寸按外接框指定，避免各平台 emoji 字形差异。 */
var draw = require('./draw');
var round = draw.fillRoundRect;

function disk(c, x, y, r, color) {
  c.beginPath();
  c.arc(x, y, r, 0, 2 * Math.PI);
  c.fillStyle = color;
  c.fill();
}

function line(c, x, y, tx, ty, width, color) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(tx, ty);
  c.lineWidth = width;
  c.lineCap = 'round';
  c.strokeStyle = color;
  c.stroke();
}

function polygon(c, x, y, scale, points, fill, stroke, width) {
  c.beginPath();
  c.moveTo(x + points[0] * scale, y + points[1] * scale);
  for (var i = 2; i < points.length; i += 2) {
    c.lineTo(x + points[i] * scale, y + points[i + 1] * scale);
  }
  c.closePath();
  c.lineJoin = 'round';
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.lineWidth = width;
    c.strokeStyle = stroke;
    c.stroke();
  }
}

var SPARK = [0,-1, .28,-.29, 1,0, .28,.29, 0,1, -.28,.29, -1,0, -.28,-.29];
var STAR = [0,-1, .34,-.36, 1,-.24, .52,.26, .64,.94, 0,.61, -.64,.94, -.52,.26, -1,-.24, -.34,-.36];
var PLANE = [0,-10, 1.5,-8, 1.5,-3, 9,1, 9,3, 1.5,1.4, 1.3,6, 4,8, 4,9, 0,8.4, -4,9, -4,8, -1.3,6, -1.5,1.4, -9,3, -9,1, -1.5,-3, -1.5,-8];
var PLAY = [-6,-9, 9,0, -6,9];
var SPEAKER = [-9,-3, -5,-3, 0,-8, 0,8, -5,3, -9,3];
var CUP = [-6,-7, 6,-7, 5,0, 3,3, 0,4, -3,3, -5,0];
var BOOK = [-9,-7, -4,-7, 0,-5, 4,-7, 9,-7, 9,6, 4,6, 0,8, -4,6, -9,6];

function spark(c, x, y, r, color, border) {
  polygon(c, x, y, r, SPARK, color, border, r * 0.14);
}

function star(c, x, y, r) {
  polygon(c, x, y + r * .12, r, STAR, '#E77B29', '#D16D31', r * .16);
  polygon(c, x, y, r, STAR, '#FFD040', '#FFF8C6', r * .12);
  disk(c, x - r * .22, y - r * .21, r * .14, '#FFF');
}

function icon(c, name, x, y, size, color) {
  var k = size / 20;
  var fg = color || draw.THEME.text;
  function bar(a, b, d, e, w, col) {
    line(c, x + a*k, y + b*k, x + d*k, y + e*k, w*k, col || fg);
  }
  function box(a, b, w, h, r, col) {
    round(c, x + a*k, y + b*k, w*k, h*k, r*k, col || fg);
  }
  if (name === 'back') {
    bar(4,-8,-5,0,3.4);
    bar(-5,0,4,8,3.4);
  } else if (name === 'grid') {
    box(-9,-9,8,8,2);
    box(-9,1,8,8,2);
    box(1,1,8,8,2);
    box(1,-9,8,8,2,'#FFAE20');
  } else if (name === 'plane') {
    polygon(c, x, y, k, PLANE, fg, fg, 1.4*k);
  } else if (name === 'play') {
    polygon(c, x, y, .85*k, PLAY, fg, fg, 2.6*k);
  } else if (name === 'pause') {
    box(-7,-8,5,16,2);
    box(2,-8,5,16,2);
  } else if (name === 'close') {
    bar(-6,-6,6,6,3);
    bar(6,-6,-6,6,3);
  } else if (name === 'clock') {
    disk(c, x, y, 9*k, fg);
    disk(c, x, y, 6.5*k, '#FFF');
    bar(0,-4,0,.3,1.9);
    bar(0,.3,3,2,1.9);
  } else if (name === 'cup') {
    draw.strokeRoundRect(c, x - 9*k, y - 6*k, 18*k, 7*k, 3*k, '#E99016', 2*k);
    bar(0,3,0,8,3,'#E99016');
    box(-5,7,10,2.8,1,'#C36A22');
    polygon(c, x, y, k, CUP, '#FFBB28', '#E99016', 1.3*k);
    box(-7,-9,14,2.5,1,'#FFD455');
    spark(c,x,y-2*k,3.6*k,'#FFFDE6');
  } else if (name === 'target') {
    c.beginPath();
    c.arc(x,y,8*k,0,Math.PI*2);
    c.strokeStyle = fg;
    c.lineWidth = 2*k;
    c.stroke();
    disk(c,x,y,3.3*k,fg);
    bar(0,0,8,-8,1.6);
    bar(5,-8,5,-5,1.8);
    bar(5,-5,8,-5,1.8);
  } else if (name === 'book') {
    polygon(c, x, y, k, BOOK, '#154849', fg, 1.8*k);
    bar(0,-5,0,7,1.8);
    bar(-6,-3,-3,-2,1.4);
    bar(3,-2,6,-3,1.4);
    bar(-6,1,-3,2,1.4);
    bar(3,2,6,1,1.4);
  } else if (name === 'sound' || name === 'muted') {
    polygon(c, x, y, k, SPEAKER, fg, fg, 1.5*k);
    if (name === 'muted') {
      bar(4,-3,9,3,2.2);
      bar(9,-3,4,3,2.2);
    } else {
      for (var j = 0; j < 2; j++) {
        c.beginPath();
        c.arc(x, y, (4 + j*4.4)*k, -.88, .88);
        c.lineCap = 'round';
        c.strokeStyle = fg;
        c.lineWidth = 2*k;
        c.stroke();
      }
    }
  } else if (name === 'vibrate' || name === 'still') {
    draw.strokeRoundRect(c, x-5*k, y-8*k, 10*k, 16*k, 2*k, fg, 2*k);
    disk(c, x, y+5*k, k, fg);
    if (name === 'still') bar(-8,-8,8,8,2.3);
    else {
      bar(-9,-3,-9,3,2);
      bar(9,-3,9,3,2);
    }
  }
}

module.exports = { disk: disk, line: line, polygon: polygon, spark: spark, star: star, icon: icon };
