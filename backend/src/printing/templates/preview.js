import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SLIP_WIDTH } from './format.js';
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
    if (line.length > SLIP_WIDTH) {
      throw new Error(`${name} line ${i + 1} exceeds ${SLIP_WIDTH} chars (${line.length}): ${line}`);
    }
    if (/[^\x20-\x7E]/.test(line)) {
      throw new Error(`${name} line ${i + 1} contains non-ASCII characters: ${line}`);
    }
  }
}

const extraSampleOrder = {
  id: 3,
  order_date: '2026-12-04',
  order_no: 3,
  order_type: 'delivery',
  customer_name: 'Bilal',
  customer_phone: '0300-1234567',
  delivery_address: 'House 12, Street 3, Near 482 Adda',
  cashier_name: 'Rabia',
  status: 'completed',
  subtotal: 4000.0,
  discount: 100.0,
  tax_percent: 5,
  tax_amount: 195.0,
  service_charge: 50.0,
  delivery_charge: 100.0,
  total: 4245.0,
  payment_method: 'cash',
  payment_status: 'paid',
  items: [
    {
      deal_id: 4,
      item_name: 'Deal 4',
      variant_name: 'Deal',
      qty: 1,
      unit_price: 2050.0,
      line_total: 2050.0,
      notes: 'Fajita and Tikka',
      deal_items: ['2 Medium Pizza', '1 Litre Drink'],
    },
    {
      variant_id: 999,
      item_name: 'Khan Dera Special Stuffed Crust Malai Boti Pizza',
      variant_name: 'XL',
      qty: 1,
      unit_price: 1950.0,
      line_total: 1950.0,
      notes: null,
    },
  ],
};

for (const order of [...orders, extraSampleOrder]) {
  const receipt = buildReceipt(order, settings);
  const kitchen = buildKitchenTicket(order);

  assertValidSlip(`Receipt #${order.order_no}`, receipt);
  assertValidSlip(`Kitchen #${order.order_no}`, kitchen);

  console.log(`\n=== CASHIER RECEIPT (Order #${order.order_no}) ===`);
  console.log(receipt.join('\n'));
  console.log(`\n=== KITCHEN TICKET (Order #${order.order_no}) ===`);
  console.log(kitchen.join('\n'));
}
