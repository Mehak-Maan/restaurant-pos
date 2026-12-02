import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT || 4000),
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
  printMode: process.env.PRINT_MODE || 'file',
  cashierPrinter: process.env.CASHIER_PRINTER || '',
  kitchenPrinterIp: process.env.KITCHEN_PRINTER_IP || '',
  kitchenPrinterPort: Number(process.env.KITCHEN_PRINTER_PORT || 9100),
};
