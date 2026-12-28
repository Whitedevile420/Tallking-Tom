import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PROGRESS } from './config';
import {
  applyInteractionAction,
  computeEffectivePlaybackRate,
  computeLevelFromXp,
  computeRmsEnergy,
  cycleStudioMood,
  float32ToPcm16Bytes,
  getMoodLabel,
  mergeStoredProgress,
  normalizeSpectrumBars,
  pcm16BytesToFloat32,
  trimAndNormalizeSamples,
} from './rules';

test('computeEffectivePlaybackRate clamps and blends offsets accurately', () => {
  const classic = computeEffectivePlaybackRate('classic', 0, 0);
  assert.ok(classic > 1.25 && classic < 1.45);

  const high = computeEffectivePlaybackRate('chipmunk', 0.6, 0.5);
  assert.equal(high, 2.35);

  const low = computeEffectivePlaybackRate('giant', -0.4, -0.3);
  assert.equal(low, 0.5);
});

test('applyInteractionAction updates stats, coins, mimicCount, and level', () => {
  const base = { ...DEFAULT_PROGRESS.stats, coins: 100, xp: 110, mimicCount: 2, streak: 1, bestStreak: 1 };
  const afterMimic = applyInteractionAction(base, 'mimic', false);

  assert.equal(afterMimic.stats.mimicCount, 3);
  assert.equal(afterMimic.stats.coins, 112);
  assert.equal(afterMimic.stats.xp, 130);
  assert.equal(afterMimic.stats.level, 2);
  assert.equal(afterMimic.animation, 'talk');
  assert.equal(afterMimic.stats.bestStreak, 2);
});

test('sleep toggle restores energy and yields Resting mood', () => {
  const tired = { ...DEFAULT_PROGRESS.stats, energy: 20 };
  const res = applyInteractionAction(tired, 'sleep', false);
  assert.equal(res.animation, 'sleep');
  assert.ok(res.stats.energy > tired.energy);
  assert.equal(getMoodLabel(res.stats, true), 'Resting');
});

test('computeLevelFromXp calculates progression cleanly', () => {
  const lvl1 = computeLevelFromXp(0);
  assert.equal(lvl1.level, 1);
  assert.equal(lvl1.xpIntoLevel, 0);

  const lvl2 = computeLevelFromXp(145);
  assert.equal(lvl2.level, 2);
  assert.equal(lvl2.xpIntoLevel, 25);
});

test('mergeStoredProgress sanitizes invalid fields and preserves valid data', () => {
  const merged = mergeStoredProgress(
    {
      avatarId: 'luna',
      voiceId: 'invalid-voice',
      pitchOffset: 99,
      stats: { happiness: 140, coins: -5, xp: 250 },
    },
    DEFAULT_PROGRESS
  );

  assert.equal(merged.avatarId, 'luna');
  assert.equal(merged.voiceId, DEFAULT_PROGRESS.voiceId);
  assert.equal(merged.pitchOffset, 0.6);
  assert.equal(merged.stats.happiness, 100);
  assert.equal(merged.stats.coins, 0);
  assert.equal(merged.stats.level, 3);
});

test('PCM16 round-trip preserves signal polarity and amplitude', () => {
  const src = new Float32Array([0, 0.5, -0.5, 1, -1]);
  const bytes = float32ToPcm16Bytes(src);
  assert.equal(bytes.byteLength, 10);
  const back = pcm16BytesToFloat32(bytes);
  assert.equal(back.length, 5);
  assert.ok(Math.abs(back[0]) < 0.001);
  assert.ok(Math.abs(back[1] - 0.5) < 0.01);
  assert.ok(Math.abs(back[2] + 0.5) < 0.01);
});

test('trimAndNormalizeSamples removes leading/trailing silence and boosts quiet voice', () => {
  const quiet = new Float32Array(2000);
  for (let i = 700; i < 1300; i++) {
    quiet[i] = Math.sin(i * 0.1) * 0.15;
  }
  const clean = trimAndNormalizeSamples(quiet, 0.02, 0.85);
  assert.ok(clean.length < quiet.length);
  const rms = computeRmsEnergy(clean);
  assert.ok(rms > 0.25);
});

test('cycleStudioMood cycles cleanly through day, sunset, and night', () => {
  assert.equal(cycleStudioMood('day'), 'sunset');
  assert.equal(cycleStudioMood('sunset'), 'night');
  assert.equal(cycleStudioMood('night'), 'day');
});

test('normalizeSpectrumBars maps FFT bytes to bounded normalized visualizer bars', () => {
  const silent = normalizeSpectrumBars(new Uint8Array(14), 7);
  assert.equal(silent.length, 7);
  assert.ok(silent.every((v) => Math.abs(v - 0.08) < 0.001));

  const loud = normalizeSpectrumBars(new Uint8Array([0, 20, 105, 110, 250, 255, 50, 40]), 4);
  assert.equal(loud.length, 4);
  assert.ok(loud[2] > 0.95);
  assert.ok(loud[1] > loud[0]);
});
