import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildReceipt } from './receipt.js';
import { buildKitchenTicket } from './kitchenTicket.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../../..');

const ordersPath = path.join(repoRoot, 'frontend/src/mock/orders.json');
const settingsPath = path.join(repoRoot, 'frontend/src/mock/settings.json');

const orders = JSON.parse(fs.readFileSync(ordersPath, 'utf8'));
const settings = fs.existsSync(settingsPath)
  ? JSON.parse(fs.readFileSync(settingsPath, 'utf8'))
  : {
      restaurant_name: 'Khan Dera Restaurant & Fast Food',
      address: 'Main Majhi Sultan Road, Near 482 Adda',
      phone: '0329-0187845',
      receipt_footer: 'Thank you! Home Delivery: 0329-0187845',
    };

function assertValidSlip(name, lines) {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length > 48) {
      throw new Error(`${name} line ${i + 1} exceeds 48 chars (${line.length}): ${line}`);
    }
    if (/[^\x20-\x7E]/.test(line)) {
      throw new Error(`${name} line ${i + 1} contains non-ASCII characters: ${line}`);
    }
  }
}

for (const order of orders) {
  const receipt = buildReceipt(order, settings);
  const kitchen = buildKitchenTicket(order);

  assertValidSlip(`Receipt #${order.order_no}`, receipt);
  assertValidSlip(`Kitchen #${order.order_no}`, kitchen);

  console.log(`\n=== CASHIER RECEIPT (Order #${order.order_no}) ===`);
  console.log(receipt.join('\n'));
  console.log(`\n=== KITCHEN TICKET (Order #${order.order_no}) ===`);
  console.log(kitchen.join('\n'));
}
