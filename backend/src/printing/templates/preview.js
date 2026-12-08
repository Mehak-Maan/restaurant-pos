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

const unitPriceSampleOrder = {
  id: 4,
  order_date: '2026-12-06',
  order_no: 4,
  order_type: 'dine_in',
  table_no: '9',
  cashier_name: 'Rabia',
  status: 'completed',
  subtotal: 11900.0,
  discount: 0,
  tax_percent: 0,
  tax_amount: 0,
  service_charge: 0,
  delivery_charge: 0,
  total: 11900.0,
  payment_method: 'cash',
  payment_status: 'paid',
  amount_received: 12000.0,
  items: [
    {
      variant_id: 80,
      item_name: 'Cold Drink',
      variant_name: '1.5 Litre',
      qty: 1,
      unit_price: 200.0,
      line_total: 200.0,
      notes: null,
    },
    {
      variant_id: 59,
      item_name: 'Zinger Burger',
      variant_name: 'Regular',
      qty: 2,
      unit_price: 350.0,
      line_total: 700.0,
      notes: null,
    },
    {
      variant_id: 102,
      item_name: 'Tikka Pizza',
      variant_name: 'Large',
      qty: 3,
      unit_price: 1000.0,
      line_total: 3000.0,
      notes: null,
    },
    {
      variant_id: 999,
      item_name: 'Khan Dera Special Stuffed Crust Malai Boti Pizza',
      variant_name: 'XL',
      qty: 2,
      unit_price: 1950.0,
      line_total: 3900.0,
      notes: null,
    },
    {
      deal_id: 4,
      item_name: 'Deal 4',
      variant_name: 'Deal',
      qty: 2,
      unit_price: 2050.0,
      line_total: 4100.0,
      notes: '1 Fajita, 1 Tikka',
      deal_items: ['2 Medium Pizza', '1 Litre Drink'],
    },
  ],
};

const onlineSampleOrder = {
  id: 5,
  order_date: '2026-12-08',
  order_no: 5,
  order_type: 'delivery',
  customer_name: 'Saad',
  customer_phone: '0301-5556677',
  delivery_address: 'Model Town, Block C',
  cashier_name: 'Rabia',
  status: 'completed',
  subtotal: 1400.0,
  discount: 0,
  tax_percent: 0,
  tax_amount: 0,
  service_charge: 0,
  delivery_charge: 0,
  total: 1400.0,
  payment_method: 'online',
  payment_status: 'paid',
  amount_received: null,
  items: [
    {
      variant_id: 59,
      item_name: 'Zinger Burger',
      variant_name: 'Regular',
      qty: 4,
      unit_price: 350.0,
      line_total: 1400.0,
      notes: 'pack separately',
    },
  ],
};

for (const order of [...orders, extraSampleOrder, unitPriceSampleOrder, onlineSampleOrder]) {
  const receipt = buildReceipt(order, settings);
  const kitchen = buildKitchenTicket(order);

  assertValidSlip(`Receipt #${order.order_no}`, receipt);
  assertValidSlip(`Kitchen #${order.order_no}`, kitchen);

  console.log(`\n=== CASHIER RECEIPT (Order #${order.order_no}) ===`);
  console.log(receipt.join('\n'));
  console.log(`\n=== KITCHEN TICKET (Order #${order.order_no}) ===`);
  console.log(kitchen.join('\n'));
}
