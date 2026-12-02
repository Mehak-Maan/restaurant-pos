import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';

/**
 * Sends one slip to a printer.
 * @param {'cashier'|'kitchen'} printer
 * @param {string[]} lines  slip text, max 48 characters per line (80mm paper)
 * Throws on failure, so the print worker can mark the job 'failed' and retry.
 */
export async function printSlip(printer, lines) {
  switch (config.printMode) {
    case 'file':
      return printToFile(printer, lines);
    case 'windows':
      // TODO (Mehak): print to the Windows printer by name (config.cashierPrinter)
      throw new Error('windows mode not implemented yet');
    case 'network':
      // TODO (Mehak): ESC/POS over TCP to config.kitchenPrinterIp:config.kitchenPrinterPort
      throw new Error('network mode not implemented yet');
    default:
      throw new Error(`Unknown PRINT_MODE: ${config.printMode}`);
  }
}

// Development mode: no printer needed, slips are saved as text files
async function printToFile(printer, lines) {
  const dir = path.resolve('print-output');
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, `${Date.now()}-${printer}.txt`);
  await fs.writeFile(file, lines.join('\n') + '\n', 'utf8');
  return file;
}
