const ESC = 0x1b;
const GS = 0x1d;

const CMD_INIT = Buffer.from([ESC, 0x40]); // ESC @
const CMD_DOUBLE_ON = Buffer.from([GS, 0x21, 0x11]); // GS ! 0x11 (2x width & height)
const CMD_DOUBLE_OFF = Buffer.from([GS, 0x21, 0x00]); // GS ! 0x00 (normal size)
const CMD_FEED_4 = Buffer.from('\n\n\n\n', 'ascii');
const CMD_PARTIAL_CUT = Buffer.from([GS, 0x56, 66, 0]); // GS V 66 0
const CMD_FULL_CUT = Buffer.from([GS, 0x56, 65, 0]); // GS V 65 0

const DEFAULT_DRAWER_PIN = 0;
const DEFAULT_DRAWER_PULSE_ON = 25;
const DEFAULT_DRAWER_PULSE_OFF = 250;
const DEFAULT_CUT_MODE = 'partial';

function resolveEscPosOptions({
  openDrawer = false,
  drawerPin,
  drawerPulseOn,
  drawerPulseOff,
  cutMode,
} = {}) {
  const warnings = [];

  let pin = DEFAULT_DRAWER_PIN;
  if (drawerPin !== undefined && drawerPin !== '') {
    const n = typeof drawerPin === 'boolean' ? NaN : Number(drawerPin);
    if (Number.isInteger(n) && (n === 0 || n === 1)) {
      pin = n;
    } else {
      warnings.push(`drawerPin=${drawerPin}->${DEFAULT_DRAWER_PIN}`);
    }
  }

  let pulseOn = DEFAULT_DRAWER_PULSE_ON;
  if (drawerPulseOn !== undefined && drawerPulseOn !== '') {
    const n = typeof drawerPulseOn === 'boolean' ? NaN : Number(drawerPulseOn);
    if (Number.isInteger(n) && n >= 0 && n <= 255) {
      pulseOn = n;
    } else {
      warnings.push(`drawerPulseOn=${drawerPulseOn}->${DEFAULT_DRAWER_PULSE_ON}`);
    }
  }

  let pulseOff = DEFAULT_DRAWER_PULSE_OFF;
  if (drawerPulseOff !== undefined && drawerPulseOff !== '') {
    const n = typeof drawerPulseOff === 'boolean' ? NaN : Number(drawerPulseOff);
    if (Number.isInteger(n) && n >= 0 && n <= 255) {
      pulseOff = n;
    } else {
      warnings.push(`drawerPulseOff=${drawerPulseOff}->${DEFAULT_DRAWER_PULSE_OFF}`);
    }
  }

  let resolvedCut = DEFAULT_CUT_MODE;
  if (cutMode !== undefined && cutMode !== '') {
    const normalized = String(cutMode).trim().toLowerCase();
    if (normalized === 'partial' || normalized === 'full' || normalized === 'none') {
      resolvedCut = normalized;
    } else {
      warnings.push(`cutMode=${cutMode}->${DEFAULT_CUT_MODE}`);
    }
  }

  if (warnings.length > 0) {
    console.warn(`[escpos] Invalid printer options (${warnings.join(', ')}); using defaults`);
  }

  return {
    openDrawer: Boolean(openDrawer),
    drawerPin: pin,
    drawerPulseOn: pulseOn,
    drawerPulseOff: pulseOff,
    cutMode: resolvedCut,
  };
}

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
export function buildEscPosBuffer(lines, options = {}) {
  const opts = resolveEscPosOptions(options);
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

  chunks.push(CMD_FEED_4);
  if (opts.cutMode === 'partial') {
    chunks.push(CMD_PARTIAL_CUT);
  } else if (opts.cutMode === 'full') {
    chunks.push(CMD_FULL_CUT);
  }

  if (opts.openDrawer) {
    chunks.push(Buffer.from([ESC, 0x70, opts.drawerPin, opts.drawerPulseOn, opts.drawerPulseOff]));
  }

  return Buffer.concat(chunks);
}
