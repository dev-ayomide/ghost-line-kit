import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { normaliseBody, parseFormBody } from '../server/form-body.ts';

describe('parseFormBody', () => {
  it('P2: round-trips any record of strings', () => {
    fc.assert(
      fc.property(fc.dictionary(fc.string({ minLength: 1 }), fc.string({ unit: 'binary' })), (record) => {
        const clean = Object.fromEntries(Object.entries(record).filter(([k]) => k !== '__proto__'));
        expect(parseFormBody(new URLSearchParams(clean).toString())).toEqual(clean);
      }),
    );
  });
  it('round-trips the characters AT sends in USSD text', () => {
    const r = { text: '1*2*3', serviceCode: '*384#', phoneNumber: '+2348012345678', note: 'a b+c%d&e=f' };
    expect(parseFormBody(new URLSearchParams(r).toString())).toEqual(r);
  });
  // Edge case from reasoning, not found by a property test: a repeated key keeps the last value.
  it('edge case: a repeated key keeps the last value', () => {
    expect(parseFormBody('a=1&a=2')).toEqual({ a: '2' });
  });
});

describe('normaliseBody', () => {
  it('accepts JSON text, form text and objects; passes other values through', () => {
    expect(normaliseBody('{"a":"1"}')).toEqual({ a: '1' });
    expect(normaliseBody('a=1&b=2')).toEqual({ a: '1', b: '2' });
    expect(normaliseBody({ a: 1 })).toEqual({ a: 1 });
    expect(normaliseBody(undefined)).toBeUndefined();
    expect(normaliseBody('{bad')).toBeUndefined();
  });
});
