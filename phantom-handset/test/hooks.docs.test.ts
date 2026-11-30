import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');
const read = (f: string): string => readFileSync(resolve(root, f), 'utf8');

describe('webhook docs', () => {
  it('.env.example lists the new names and the existing AT names, with no secret values', () => {
    const env = read('.env.example');
    for (const name of ['USSD_CODE_OJA_GHOST', 'USSD_CODE_BLACKOUT_LINE', 'AT_USERNAME', 'AT_API_KEY', 'AT_SHORTCODE', 'WEBHOOK_SECRET']) {
      expect(env).toMatch(new RegExp(`^${name}=`, 'm'));
    }
    expect(env).toMatch(/^AT_API_KEY=$/m);
    expect(env).toMatch(/^WEBHOOK_SECRET=$/m);
  });
  it('the README section exists, is short, and holds no long random-looking value', () => {
    const readme = read('README.md');
    const start = readme.indexOf("## Africa's Talking sandbox");
    expect(start).toBeGreaterThan(-1);
    const end = readme.indexOf('\n## ', start + 5);
    const section = readme.slice(start, end);
    expect(section.split('\n').length).toBeLessThanOrEqual(45);
    expect(section).toContain('/hook/sms/oja-ghost');
    expect(section).toContain('/hook/ussd/blackout-line');
    expect(section).toContain('*384#');
    expect(section).toContain('*385#');
    expect(section).toMatch(/no real phone is messaged/);
    expect(section).not.toMatch(/[A-Za-z0-9]{32,}/);
  });
});
