import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceWordLevel, matchesSelectedLevel } from '../src/lib/sourceWordLevel.js';

test('a B2 word lowered to B1 disappears from a B2-only filter', () => {
    const word = { id: 12, level: 4 };
    const selected = new Set([4]);
    assert.equal(matchesSelectedLevel(sourceWordLevel(word, {}), selected), true);
    assert.equal(matchesSelectedLevel(sourceWordLevel(word, { 12: 3 }), selected), false);
});

test('zero is a valid personal level and null falls back to the public level', () => {
    const word = { id: 12, level: 4 };
    assert.equal(sourceWordLevel(word, { 12: 0 }), 0);
    assert.equal(matchesSelectedLevel(sourceWordLevel(word, { 12: 0 }), new Set([4])), false);
    assert.equal(sourceWordLevel(word, { 12: null }), 4);
});
