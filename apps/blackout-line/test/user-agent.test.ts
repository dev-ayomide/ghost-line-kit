import { describe, expect, it } from 'vitest';
import { blackoutConfig, type BlackoutConfig } from '../src/app.config.ts';
import { checkConfig } from '../src/check-config.ts';

describe('NWS User-Agent (P3, required)', () => {
  const ua = blackoutConfig.userAgent;

  it('is a generic app name and version', () => {
    expect(ua).toMatch(/^[A-Za-z]+\/\d+(\.\d+)* \([A-Za-z ]+\)$/);
  });

  it('contains no email, no long digit run and no link', () => {
    expect(ua).not.toContain('@');
    expect(ua).not.toMatch(/\d{7,}/);
    expect(ua.toLowerCase()).not.toContain('http');
  });
});

describe('checkConfig', () => {
  it('passes on the real config', () => {
    expect(() => checkConfig()).not.toThrow();
  });

  const bad = (patch: (c: BlackoutConfig) => void): BlackoutConfig => {
    const copy = structuredClone(blackoutConfig);
    patch(copy);
    return copy;
  };

  it('throws on a text that sends people to HELP for options', () => {
    const c = bad((x) => {
      x.processorCopy.unrecognized = 'Sorry, I did not get that. Send HELP for options.';
    });
    expect(() => checkConfig(c)).toThrow(/names HELP/);
  });

  it('throws on a curly quote', () => {
    const c = bad((x) => {
      x.copy.askZip = 'Send a 5-digit ZIP, it\u2019s easy. {official}';
    });
    expect(() => checkConfig(c)).toThrow(/not GSM-7/);
  });

  it('throws on a User-Agent with an email', () => {
    const c = bad((x) => {
      x.userAgent = 'BlackoutLine/1.0 (me@example.com)';
    });
    expect(() => checkConfig(c)).toThrow(/userAgent/);
  });

  it('throws when the source line is so long that no budget can keep the action', () => {
    const c = bad((x) => {
      x.sources.live.line = `Source: ${'US National Weather Service '.repeat(6)}`;
    });
    expect(() => checkConfig(c)).toThrow(/budget|below the minimum/);
  });
});
