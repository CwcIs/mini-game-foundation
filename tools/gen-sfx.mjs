#!/usr/bin/env node
/**
 * 运行 node tools/gen-sfx.mjs 重新合成对局短音效。单声道 PCM，无采样素材。SPEC-R12.3
 */

import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const OUT = new URL('../assets/sfx/', import.meta.url);
const RATE = 22050;
const TAU = Math.PI * 2;

/* 每个音符依次为起拍和时长（毫秒）、MIDI 音高、力度、起音滑向主音的半音数。 */
const scores = {
  scan: [[0, 157, 81, .19, -1], [137, 242, 88, .17], [143, 140, 100, .035]],
  shield: [[0, 233, 57, .25, -2], [25, 260, 64, .21], [68, 280, 76, .15]],
  cross: [[0, 97, 43, .24, 16], [43, 100, 50, .2, 12], [82, 122, 43, .18, 8]],
  skip: [[0, 94, 55, .16, 7], [91, 148, 50, .22, 7], [96, 153, 62, .08]],
  tap: [[0, 104, 76, 0.30, -5], [14, 58, 83, 0.065]],
  miss: [[0, 154, 60, 0.23, 9], [13, 102, 55, 0.09, 5]],
  hit: [[0, 143, 72, 0.31, -3], [58, 156, 76, 0.30], [65, 97, 88, 0.055]],
  destroy: [
    [0, 176, 60, 0.16, -4], [0, 152, 67, 0.26, -2],
    [65, 155, 72, 0.30], [132, 245, 79, 0.31], [149, 193, 84, 0.10]
  ],
  win: [
    [0, 340, 60, 0.18], [0, 180, 72, 0.28], [94, 180, 76, 0.30],
    [187, 230, 79, 0.28], [280, 160, 81, 0.25], [353, 163, 79, 0.25],
    [446, 390, 67, 0.15], [446, 380, 76, 0.12], [456, 447, 84, 0.26]
  ]
};

function synthesize(notes) {
  const frames = ms => Math.round(ms * RATE / 1000);
  const length = Math.max(...notes.map(([start, duration]) => frames(start) + frames(duration)));
  const samples = new Float64Array(length);
  for (const [start, duration, pitch, gain, bend = 0] of notes) {
    const first = frames(start);
    const count = frames(duration);
    const hz = 440 * 2 ** ((pitch - 69) / 12);
    const glide = 2 ** (bend / 12) - 1;
    const decay = Math.min(duration / 5000, 0.032);
    for (let i = 0; i < count; i++) {
      const t = i / RATE;
      const u = i / (count - 1);
      const phase = TAU * hz * (t + glide * decay * (1 - Math.exp(-t / decay)));
      /* 软起音 + 指数衰减，尾部淡至零。高次泛音较早消失，避免耳机上过亮。 */
      const attack = Math.sin(Math.min(1, t / 0.004) * Math.PI / 2);
      const envelope = attack * attack * Math.exp(-3.8 * u) * Math.min(1, (1 - u) * 8);
      const overtones = 0.20 * Math.sin(2 * phase) + 0.12 * Math.sin(3.02 * phase);
      samples[first + i] += gain * envelope * (Math.sin(phase) + Math.exp(-8 * u) * overtones);
    }
  }
  return samples;
}

function encode(samples) {
  const bytes = samples.length * 2;
  const wav = Buffer.alloc(44 + bytes);
  wav.write('RIFF');
  wav.writeUInt32LE(36 + bytes, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(bytes, 40);
  samples.forEach((value, i) => wav.writeInt16LE(Math.round(32767 * value), 44 + 2 * i));
  return wav;
}

fs.mkdirSync(OUT, { recursive: true });
for (const [name, notes] of Object.entries(scores)) {
  const file = new URL(name + '.wav', OUT);
  const wav = encode(synthesize(notes));
  fs.writeFileSync(file, wav);
  console.log(`[sfx] ${fileURLToPath(file)} (${wav.length} bytes)`);
}
