import { describe, it, expect, vi, afterEach } from 'vitest';
import { getLocalDateString } from '../api/index.js';

describe('getLocalDateString (Asia/Karachi)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns YYYY-MM-DD for Asia/Karachi before PKT midnight (18:59:59 UTC = 23:59:59 PKT)', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T18:59:59.000Z'));

    const result = getLocalDateString();
    expect(result).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(result).toBe('2026-12-04');
  });

  it('rolls over to the next day at PKT midnight (19:00:00 UTC = 00:00:00 PKT)', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T19:00:00.000Z'));

    expect(getLocalDateString()).toBe('2026-12-05');
  });

  it('stays on the PKT date while UTC is still on the previous day (23:30:00 UTC = 04:30:00 PKT)', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-31T23:30:00.000Z'));

    expect(getLocalDateString()).toBe('2027-01-01');
  });
});
