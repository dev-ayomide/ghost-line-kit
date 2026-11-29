import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { handsetConfig } from '../src/config/handset-config';
import { Stat } from '../src/landing/Landing';

const stats = handsetConfig.copy.landing.stats;

describe('landing statistic source', () => {
  it('the numbers in the sentence equal ownPercent and usePercent', () => {
    const found = [...stats.text.matchAll(/(\d+)%/g)].map((m) => Number(m[1]));
    expect(found).toEqual([stats.ownPercent, stats.usePercent]);
    expect([stats.ownPercent, stats.usePercent]).toEqual([63, 37]);
  });
  it('sourceUrl is an https link on www.itu.int', () => {
    const url = new URL(stats.sourceUrl);
    expect(url.protocol).toBe('https:');
    expect(url.hostname).toBe('www.itu.int');
  });
  it('renders the source label as a link to sourceUrl', () => {
    const html = renderToStaticMarkup(Stat());
    expect(html).toContain(`<a href="${stats.sourceUrl}">${stats.source}</a>`);
  });
});
