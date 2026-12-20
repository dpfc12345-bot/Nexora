import { afterEach, describe, expect, it } from 'vitest';
import { appContent, appSettings, guestTrialCap, setGuestTrialUnlimited } from './state';

describe('guest trial cap', () => {
  afterEach(() => setGuestTrialUnlimited(false));

  it('uses the admin limit normally', () => {
    expect(guestTrialCap()).toBe(appSettings().operations.guestTrialLimit);
    expect(appContent().guestTrialUnlimited).toBeUndefined();
  });

  it('lifts the limit in testing, within the int4 column', () => {
    setGuestTrialUnlimited(true);
    expect(guestTrialCap()).toBeGreaterThan(1_000_000);
    expect(guestTrialCap()).toBeLessThanOrEqual(2_147_483_647);
    expect(appContent().guestTrialUnlimited).toBe(true);
  });
});
