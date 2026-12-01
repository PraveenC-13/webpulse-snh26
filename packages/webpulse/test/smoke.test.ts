import { describe, expect, it } from 'vitest';
import { WEBPULSE_VERSION } from '../src/index.js';

describe('@webpulse/core package', () => {
  it('exports package version', () => {
    expect(WEBPULSE_VERSION).toBe('0.1.0');
  });
});
