import { describe, expect, it } from 'vitest';
import { WEBPULSE_VERSION } from '../src/index.js';

describe('@webpulse/core package', () => {
  it('exports valid semver package version', () => {
    expect(WEBPULSE_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
