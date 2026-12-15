#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import Audio from '../src/services/audio.js';

const cues = ['tap', 'miss', 'hit', 'destroy', 'win', 'scan', 'shield', 'cross', 'skip'];

function mockAudioPlatform() {
  return {
    capabilities: { audio: true },
    createAudio(src) {
      return {
        src, played: 0, paused: 0, stopped: 0,
        play() { this.played++; },
        pause() { this.paused++; },
        stop() { this.stopped++; },
        setVolume(volume) { this.volume = volume; }
      };
    }
  };
}

test('对局与卡牌音效均为短小的单声道 PCM，首尾无突变，峰值留有余量', () => {
  const platform = mockAudioPlatform();
  const audio = new Audio({ platform });
  for (const name of cues) {
    assert.ok(audio.cue(name));
    const { src, volume } = audio.registry['sfx-' + name];
    assert.equal(src, 'assets/sfx/' + name + '.wav');
    assert.ok(volume > 0 && volume < 1);
    const wav = fs.readFileSync(new URL('../' + src, import.meta.url));
    assert.ok(wav.length < 100 * 1024);
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
    assert.equal(wav.toString('ascii', 8, 16), 'WAVEfmt ');
    assert.equal(wav.readUInt16LE(20), 1);
    assert.equal(wav.readUInt16LE(22), 1);
    assert.equal(wav.readUInt16LE(34), 16);
    assert.equal(wav.readUInt32LE(40), wav.length - 44);
    assert.equal(wav.readInt16LE(44), 0);
    assert.equal(wav.readInt16LE(wav.length - 2), 0);
    let peak = 0;
    for (let i = 44; i < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
    assert.ok(peak > 4096 && peak < 16384, name + ' 的峰值异常');
  }
});

test('连点复用并重播，切后台暂停，取消静音不自动播放', () => {
  const audio = new Audio({ platform: mockAudioPlatform() });
  audio.setMuted(true);
  assert.equal(audio.cue('tap'), false);
  assert.equal(Object.keys(audio.registry).length, 0);
  audio.setMuted(false);
  assert.ok(audio.cue('tap'));
  const handle = audio.registry['sfx-tap'];
  let seek = null;
  handle.seek = time => { seek = time; };
  audio.pauseAll();
  assert.equal(handle.paused, 1);
  assert.ok(audio.cue('tap'));
  assert.equal(seek, 0);
  assert.equal(handle.played, 2);
  audio.setMuted(true);
  assert.equal(handle.stopped, 1);
  assert.equal(audio.cue('hit'), false);
  audio.setMuted(false);
  assert.equal(handle.played, 2);
  audio.destroy();
  assert.equal(Object.keys(audio.registry).length, 0);
});

test('缺失能力、不支持的音效、异常和资源加载失败均不阻塞后续播放', () => {
  const platform = mockAudioPlatform();
  const audio = new Audio({ platform });
  assert.equal(audio.cue('unknown'), false);
  platform.capabilities.audio = false;
  assert.equal(audio.cue('win'), false);
  platform.capabilities.audio = true;
  const create = platform.createAudio;
  platform.createAudio = () => null;
  assert.equal(audio.cue('win'), false);
  let fail;
  let end;
  const broken = () => { throw new Error('audio unavailable'); };
  platform.createAudio = src => ({
    ...create(src), play: broken, stop: broken,
    onError(cb) { fail = cb; },
    onEnded(cb) { end = cb; }
  });
  assert.equal(audio.cue('win'), false);
  const handle = audio.registry['sfx-win'];
  handle.play = () => {};
  assert.ok(audio.cue('win'));
  fail(new Error('decode failed'));
  assert.equal(audio.playing['sfx-win'], undefined);
  assert.ok(audio.cue('win'));
  end();
  assert.equal(audio.playing['sfx-win'], undefined);
  platform.createAudio = create;
  assert.ok(audio.cue('destroy'));
  audio.stopAll();
  assert.equal(audio.registry['sfx-destroy'].stopped, 1);
});
