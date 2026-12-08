import { describe, expect, test } from 'bun:test';
import {
  evaluatePrinterStatus,
  resolveCashierPrinterName,
  resolveKitchenPrinterName,
  resolveWindowsPrinterName,
  shouldOpenDrawer,
} from './printers.js';

describe('printer name resolution and drawer gating', () => {
  test('kitchen resolution order: settings.kitchen_printer_name -> KITCHEN_PRINTER -> cashier name', () => {
    const cfg = {
      cashierPrinter: 'BIXOLON SRP-350plusIII',
      kitchenPrinter: 'BIXOLON Kitchen USB',
    };

    expect(
      resolveKitchenPrinterName({ kitchen_printer_name: 'Kitchen Override', cashier_printer: 'Cashier DB' }, cfg)
    ).toBe('Kitchen Override');

    expect(
      resolveKitchenPrinterName({ kitchen_printer: 'Kitchen Alt Override', cashier_printer: 'Cashier DB' }, cfg)
    ).toBe('Kitchen Alt Override');

    expect(
      resolveKitchenPrinterName({ cashier_printer: 'Cashier DB' }, cfg)
    ).toBe('BIXOLON Kitchen USB');

    const singlePrinterCfg = { cashierPrinter: 'BIXOLON SRP-350plusIII', kitchenPrinter: '' };
    expect(resolveKitchenPrinterName({}, singlePrinterCfg)).toBe('BIXOLON SRP-350plusIII');
    expect(resolveWindowsPrinterName('kitchen', { cashier_printer: 'Cashier DB' }, singlePrinterCfg)).toBe('Cashier DB');
  });

  test('keeps CASHIER_PRINTER_WINDOWS_NAME placeholder fallback for cashier and single-printer kitchen', () => {
    const cfg = { cashierPrinter: 'BIXOLON SRP-350plusIII', kitchenPrinter: '' };
    const settings = { cashier_printer: 'CASHIER_PRINTER_WINDOWS_NAME' };

    expect(resolveCashierPrinterName(settings, cfg)).toBe('BIXOLON SRP-350plusIII');
    expect(resolveKitchenPrinterName(settings, cfg)).toBe('BIXOLON SRP-350plusIII');
  });

  test('cashier printer name prioritizes valid DB setting then env CASHIER_PRINTER', () => {
    const cfg = { cashierPrinter: 'BIXOLON Env' };
    expect(resolveCashierPrinterName({ cashier_printer: 'BIXOLON Admin' }, cfg)).toBe('BIXOLON Admin');
    expect(resolveWindowsPrinterName('cashier', {}, cfg)).toBe('BIXOLON Env');
  });

  test('shouldOpenDrawer is true only for cashier slips, never kitchen slips', () => {
    const cfg = { openDrawer: true };
    expect(shouldOpenDrawer('cashier', cfg)).toBe(true);
    expect(shouldOpenDrawer('kitchen', cfg)).toBe(false);
    expect(shouldOpenDrawer('cashier', { openDrawer: false })).toBe(false);
    expect(shouldOpenDrawer('kitchen', { openDrawer: false })).toBe(false);
  });

  test('evaluatePrinterStatus fails only when enabled and clearly offline', () => {
    expect(evaluatePrinterStatus({ workOffline: true, printerStatus: 'Offline' }, false)).toEqual({
      ok: true,
      reason: null,
    });
    expect(evaluatePrinterStatus({ workOffline: true, printerStatus: 'Normal' }, true).ok).toBe(false);
    expect(evaluatePrinterStatus({ workOffline: false, printerStatus: 'Offline' }, true).ok).toBe(false);
    expect(evaluatePrinterStatus({ workOffline: false, printerStatus: 'Normal' }, true)).toEqual({
      ok: true,
      reason: null,
    });
    expect(evaluatePrinterStatus({ workOffline: false, printerStatus: 'Unknown' }, true)).toEqual({
      ok: true,
      reason: null,
    });
    expect(evaluatePrinterStatus(null, true)).toEqual({
      ok: true,
      reason: null,
    });
  });
});
