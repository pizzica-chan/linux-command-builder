/*
 * 種を決めて、毎回同じ順に出る乱数。でたらめな入力を作るテストは、どれもこれを使う。
 *   const roll = require('../shared/random.js')(種);  roll(5) は 0 から 4 のどれか
 * 数を掛けるだけの作り方では、JavaScript の数の丸めのせいで、1 万個ほどで同じ並びに戻っていた。種を変えても、同じ入力ばかりを試すことになる
 */
'use strict';
module.exports = (/** @type {number} */ seed) => {
  // 近い種でも、はじめから違う並びにする
  let state = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) | 0;
  return (/** @type {number} */ n) => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ state >>> 15, 1 | state);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return Math.floor(((t ^ t >>> 14) >>> 0) / 4294967296 * n);
  };
};
