import { describe, expect, test } from 'bun:test';
import { buildEscPosBuffer } from './escpos.js';

describe('buildEscPosBuffer', () => {
  test('default buffer matches legacy bytes (ESC @, text, 4 feeds, GS V 66 0)', () => {
    const buf = buildEscPosBuffer(['Order #1']);
    const expected = Buffer.concat([
      Buffer.from([0x1b, 0x40]),
      Buffer.from('Order #1\n', 'ascii'),
      Buffer.from('\n\n\n\n', 'ascii'),
      Buffer.from([0x1d, 0x56, 66, 0]),
    ]);
    expect(buf.equals(expected)).toBe(true);
  });

  test('openDrawer appends default ESC p 0 25 250 pulse', () => {
    const buf = buildEscPosBuffer(['Order #1'], { openDrawer: true });
    const expected = Buffer.concat([
      Buffer.from([0x1b, 0x40]),
      Buffer.from('Order #1\n', 'ascii'),
      Buffer.from('\n\n\n\n', 'ascii'),
      Buffer.from([0x1d, 0x56, 66, 0]),
      Buffer.from([0x1b, 0x70, 0, 25, 250]),
    ]);
    expect(buf.equals(expected)).toBe(true);
  });

  test('uses custom drawerPin, drawerPulseOn, and drawerPulseOff', () => {
    const buf = buildEscPosBuffer(['Test'], {
      openDrawer: true,
      drawerPin: 1,
      drawerPulseOn: 30,
      drawerPulseOff: 200,
    });
    expect(buf.subarray(-5).equals(Buffer.from([0x1b, 0x70, 1, 30, 200]))).toBe(true);
  });

  test('falls back to defaults and logs a warning on invalid drawer/cut values', () => {
    const origWarn = console.warn;
    const warnings = [];
    console.warn = (...args) => warnings.push(args.join(' '));
    try {
      const buf = buildEscPosBuffer(['Test'], {
        openDrawer: true,
        drawerPin: 2,
        drawerPulseOn: 300,
        drawerPulseOff: 'bad',
        cutMode: 'invalid',
      });
      expect(warnings.length).toBe(1);
      expect(buf.subarray(-9).equals(Buffer.from([0x1d, 0x56, 66, 0, 0x1b, 0x70, 0, 25, 250]))).toBe(true);
    } finally {
      console.warn = origWarn;
    }
  });

  test('supports CUT_MODE full and none', () => {
    const fullBuf = buildEscPosBuffer(['Test'], { cutMode: 'full' });
    expect(fullBuf.subarray(-4).equals(Buffer.from([0x1d, 0x56, 65, 0]))).toBe(true);

    const noneBuf = buildEscPosBuffer(['Test'], { cutMode: 'none' });
    const expectedNone = Buffer.concat([
      Buffer.from([0x1b, 0x40]),
      Buffer.from('Test\n', 'ascii'),
      Buffer.from('\n\n\n\n', 'ascii'),
    ]);
    expect(noneBuf.equals(expectedNone)).toBe(true);
  });

  test('lines starting with ## print in double width/height', () => {
    const buf = buildEscPosBuffer(['##  ORDER #5']);
    const expected = Buffer.concat([
      Buffer.from([0x1b, 0x40]),
      Buffer.from([0x1d, 0x21, 0x11]),
      Buffer.from('ORDER #5\n', 'ascii'),
      Buffer.from([0x1d, 0x21, 0x00]),
      Buffer.from('\n\n\n\n', 'ascii'),
      Buffer.from([0x1d, 0x56, 66, 0]),
    ]);
    expect(buf.equals(expected)).toBe(true);
  });

  test('replaces non-ASCII characters with ?', () => {
    const buf = buildEscPosBuffer(['کم مرچ']);
    const textSlice = buf.subarray(2, 2 + 6);
    expect(textSlice.toString('ascii')).toBe('?? ???');
  });
});
