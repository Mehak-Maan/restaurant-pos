import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
  printMode: process.env.PRINT_MODE || 'file',
  cashierPrintMode: process.env.CASHIER_PRINT_MODE || '',
  kitchenPrintMode: process.env.KITCHEN_PRINT_MODE || '',
  cashierPrinter: process.env.CASHIER_PRINTER || '',
  kitchenPrinterIp: process.env.KITCHEN_PRINTER_IP || '',
  kitchenPrinterPort: Number(process.env.KITCHEN_PRINTER_PORT || 9100),
  openDrawer: process.env.OPEN_DRAWER === 'true',
  pgBin: process.env.PG_BIN || 'C:\\Program Files\\PostgreSQL\\18\\bin',
  backupDir: process.env.BACKUP_DIR || 'D:\\restaurant-pos-backups',
  backupHour: Number(process.env.BACKUP_HOUR ?? 3),
};
