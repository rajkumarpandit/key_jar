import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { maskText, updateRevealTimes } from './maskedText.ts';

describe('typed-character masking', () => {
  it('masks each typed character on its own timer', () => {
    let times = updateRevealTimes('', [], 'A', 1, 2000);
    times = updateRevealTimes('A', times, 'AB', 2, 3000);
    assert.equal(maskText('AB', times, 1500), 'AB');
    assert.equal(maskText('AB', times, 2500), '•B');
    assert.equal(maskText('AB', times, 3000), '••');
  });

  it('reveals only the character inserted in the middle of repeated ones', () => {
    const times = updateRevealTimes('111', [], '1111', 2, 2000);
    assert.deepEqual(times, [0, 2000, 0, 0]);
  });

  it('does not reveal existing characters after a deletion', () => {
    const times = updateRevealTimes('ABCD', [], 'ACD', 1, 2000);
    assert.equal(maskText('ACD', times, 0), '•••');
  });
});
