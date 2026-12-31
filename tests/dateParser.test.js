import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseUserBirthInput,
  encodeCompactDate,
  decodeCompactDate,
} from '../src/utils/dateParser.js';

describe('dateParser', () => {
  it('корректно парсит дату без времени и подставляет 12:00', () => {
    const res = parseUserBirthInput('15.04.1995');
    assert.deepEqual(res, {
      year: 1995,
      month: 4,
      day: 15,
      hour: 12,
      minute: 0,
      hasTime: false,
    });
  });

  it('корректно парсит дату со временем', () => {
    const res = parseUserBirthInput('1995-04-15 08:45');
    assert.equal(res.hour, 8);
    assert.equal(res.minute, 45);
    assert.equal(res.hasTime, true);
  });

  it('отклоняет несуществующие даты и даты вне диапазона 1800-2050', () => {
    assert.equal(parseUserBirthInput('31.02.1995'), null);
    assert.equal(parseUserBirthInput('15.04.1750'), null);
    assert.equal(parseUserBirthInput('привет'), null);
  });

  it('упаковывает и распаковывает дату для callback_data', () => {
    const parsed = parseUserBirthInput('05.09.2001 07:05');
    const packed = encodeCompactDate(parsed);
    assert.equal(packed, '200109050705');
    assert.deepEqual(decodeCompactDate(packed), parsed);
  });
});
