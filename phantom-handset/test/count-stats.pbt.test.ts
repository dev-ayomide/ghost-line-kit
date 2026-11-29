import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { countRequirements, countStats, countTestCalls } from '../src/stats/countStats.mjs';

const NUM_RUNS = Number(process.env.FC_NUM_RUNS ?? 100);

const words = fc.stringMatching(/^[A-Za-z ]{0,12}$/);

/** A requirements.md with `real` headings that count and decoys that must not. */
const genRequirementsDoc = fc
  .record({
    real: fc.nat({ max: 8 }),
    fenced: fc.nat({ max: 3 }),
    otherLevel: fc.nat({ max: 3 }),
    title: words,
  })
  .map(({ real, fenced, otherLevel, title }) => {
    const lines: string[] = ['# Requirements Document', '## Requirements'];
    for (let i = 1; i <= real; i++) lines.push(`### Requirement ${i}: ${title}`, 'text');
    for (let i = 0; i < fenced; i++) lines.push('```md', `### Requirement ${90 + i}: x`, '```');
    for (let i = 0; i < otherLevel; i++) lines.push(`#### Requirement ${i}: x`, `## Requirement ${i}: x`);
    return { doc: lines.join('\n'), real };
  });

/** A test file with `real` call sites and decoys (comments, strings, member calls) that must not count. */
const genTestFile = fc
  .record({
    real: fc.nat({ max: 8 }),
    flavours: fc.array(fc.constantFrom('it', 'test', 'it.only', 'it.each([1])', 'test.each([1])'), { maxLength: 8 }),
    lineComments: fc.nat({ max: 3 }),
    blockComments: fc.nat({ max: 3 }),
    strings: fc.nat({ max: 3 }),
    members: fc.nat({ max: 3 }),
  })
  .map((c) => {
    const lines = ["import { describe, expect, it, test } from 'vitest';", "describe('x', () => {"];
    let real = 0;
    for (let i = 0; i < c.real; i++) {
      const f = c.flavours[i % Math.max(1, c.flavours.length)] ?? 'it';
      lines.push(`  ${f}('case ${i}', () => { expect(1).toBe(1); });`);
      real++;
    }
    for (let i = 0; i < c.lineComments; i++) lines.push("  // it('commented out', () => {});");
    for (let i = 0; i < c.blockComments; i++) lines.push("  /* test('also commented', () => {}); */");
    for (let i = 0; i < c.strings; i++) lines.push("  const s = \"it('in a string')\"; void s;");
    for (let i = 0; i < c.members; i++) lines.push('  /abc/.test("abc"); const submit = (x: number) => x; submit(1);');
    lines.push('});');
    return { source: lines.join('\n'), real };
  });

describe('countStats (property)', () => {
  it('counts requirement headings and ignores fenced and other-level headings', () => {
    fc.assert(
      fc.property(genRequirementsDoc, ({ doc, real }) => {
        expect(countRequirements(doc)).toBe(real);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('counts test call sites and ignores comments, strings and member calls', () => {
    fc.assert(
      fc.property(genTestFile, ({ source, real }) => {
        expect(countTestCalls(source)).toBe(real);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('counts only folders that have a requirements.md, and adds up the files', () => {
    fc.assert(
      fc.property(
        fc.array(fc.option(genRequirementsDoc, { nil: undefined }), { maxLength: 6 }),
        fc.array(genTestFile, { maxLength: 6 }),
        (docs, files) => {
          const result = countStats({
            specs: docs.map((d, i) => ({ name: `s${i}`, requirements: d?.doc })),
            testFiles: files.map((f) => f.source),
          });
          expect(result.specs).toBe(docs.filter((d) => d !== undefined).length);
          expect(result.requirements).toBe(docs.reduce((n, d) => n + (d?.real ?? 0), 0));
          expect(result.tests).toBe(files.reduce((n, f) => n + f.real, 0));
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  // Edge case written from reasoning, not found by a property test.
  it('does not stop at a URL in a string, and still counts a call on the same line', () => {
    expect(countTestCalls("const u = 'https://example.com'; it('a', () => {});")).toBe(1);
  });
});
