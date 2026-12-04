const ESC = 0x1b;
const GS = 0x1d;

const CMD_INIT = Buffer.from([ESC, 0x40]); // ESC @
const CMD_DOUBLE_ON = Buffer.from([GS, 0x21, 0x11]); // GS ! 0x11 (2x width & height)
const CMD_DOUBLE_OFF = Buffer.from([GS, 0x21, 0x00]); // GS ! 0x00 (normal size)
const CMD_FEED_4 = Buffer.from('\n\n\n\n', 'ascii');
const CMD_PARTIAL_CUT = Buffer.from([GS, 0x56, 66, 0]); // GS V 66 0
const CMD_OPEN_DRAWER = Buffer.from([ESC, 0x70, 0, 25, 250]); // ESC p 0 25 250

function toAsciiBytes(text) {
  const clean = String(text ?? '').replace(/\r/g, '');
  const out = Buffer.alloc(clean.length);
  for (let i = 0; i < clean.length; i += 1) {
    const code = clean.charCodeAt(i);
    // Keep printable ASCII + tab; replace non-ASCII/control chars with '?'
    out[i] = (code >= 0x20 && code <= 0x7e) || code === 0x09 ? code : 0x3f;
  }
  return out;
}

/**
 * Converts slip text lines into a raw ESC/POS buffer.
 * Lines starting with "##" print in double width/height.
 */
export function buildEscPosBuffer(lines, { openDrawer = false } = {}) {
  const chunks = [CMD_INIT];
  const nl = Buffer.from([0x0a]);

  for (const rawLine of lines) {
    const line = String(rawLine ?? '');
    if (line.startsWith('##')) {
      chunks.push(CMD_DOUBLE_ON, toAsciiBytes(line.slice(2).trimStart()), nl, CMD_DOUBLE_OFF);
    } else {
      chunks.push(toAsciiBytes(line), nl);
    }
  }

  chunks.push(CMD_FEED_4, CMD_PARTIAL_CUT);
  if (openDrawer) {
    chunks.push(CMD_OPEN_DRAWER);
  }

  return Buffer.concat(chunks);
}
