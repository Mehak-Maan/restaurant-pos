import 'dotenv/config';

const VALID_CUT_MODES = ['partial', 'full', 'none'];

function parseDrawerPin(raw) {
  if (raw === undefined || raw === '') return 0;
  const num = Number(raw);
  if (Number.isInteger(num) && (num === 0 || num === 1)) return num;
  console.warn(`[config] Invalid DRAWER_PIN "${raw}"; falling back to 0`);
  return 0;
}

function parsePulseByte(raw, name, fallback) {
  if (raw === undefined || raw === '') return fallback;
  const num = Number(raw);
  if (Number.isInteger(num) && num >= 0 && num <= 255) return num;
  console.warn(`[config] Invalid ${name} "${raw}"; falling back to ${fallback}`);
  return fallback;
}

function parseCutMode(raw) {
  if (raw === undefined || raw === '') return 'partial';
  const normalized = String(raw).trim().toLowerCase();
  if (VALID_CUT_MODES.includes(normalized)) return normalized;
  console.warn(`[config] Invalid CUT_MODE "${raw}"; falling back to "partial"`);
  return 'partial';
}

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
  printMode: process.env.PRINT_MODE || 'file',
  cashierPrintMode: process.env.CASHIER_PRINT_MODE || '',
  kitchenPrintMode: process.env.KITCHEN_PRINT_MODE || '',
  cashierPrinter: process.env.CASHIER_PRINTER || '',
  kitchenPrinter: process.env.KITCHEN_PRINTER || '',
  kitchenPrinterIp: process.env.KITCHEN_PRINTER_IP || '',
  kitchenPrinterPort: Number(process.env.KITCHEN_PRINTER_PORT || 9100),
  openDrawer: process.env.OPEN_DRAWER === 'true',
  drawerPin: parseDrawerPin(process.env.DRAWER_PIN),
  drawerPulseOn: parsePulseByte(process.env.DRAWER_PULSE_ON, 'DRAWER_PULSE_ON', 25),
  drawerPulseOff: parsePulseByte(process.env.DRAWER_PULSE_OFF, 'DRAWER_PULSE_OFF', 250),
  cutMode: parseCutMode(process.env.CUT_MODE),
  pgBin: process.env.PG_BIN || 'C:\\Program Files\\PostgreSQL\\18\\bin',
  backupDir: process.env.BACKUP_DIR || 'D:\\restaurant-pos-backups',
  backupHour: Number(process.env.BACKUP_HOUR ?? 3),
};
