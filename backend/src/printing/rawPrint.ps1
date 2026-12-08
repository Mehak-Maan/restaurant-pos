param(
  [Parameter(Mandatory = $true)][string]$PrinterName,
  [Parameter(Mandatory = $true)][string]$FilePath,
  [switch]$CheckStatus
)

$ErrorActionPreference = 'Stop'

if ($CheckStatus) {
  try {
    $printer = Get-Printer -Name $PrinterName -ErrorAction SilentlyContinue
    if ($null -ne $printer) {
      $statusStr = if ($null -ne $printer.PrinterStatus) { $printer.PrinterStatus.ToString() } else { '' }
      if ($printer.WorkOffline -eq $true -or $statusStr -match '\bOffline\b') {
        throw "Printer '$PrinterName' is offline (WorkOffline=$($printer.WorkOffline), PrinterStatus=$statusStr)"
      }
    }
  } catch {
    if ($_.Exception.Message -like "Printer '*is offline*") {
      throw
    }
    # Conservative: never fail on unknown or unsupported Get-Printer errors
  }
}

Add-Type -TypeDefinition @"
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;

public static class RawPrinterHelper {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public class DOCINFO {
    [MarshalAs(UnmanagedType.LPWStr)] public string pDocName;
    [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile;
    [MarshalAs(UnmanagedType.LPWStr)] public string pDataType;
  }

  [DllImport("winspool.drv", EntryPoint = "OpenPrinterW", SetLastError = true, CharSet = CharSet.Unicode)]
  public static extern bool OpenPrinter(string szPrinter, out IntPtr hPrinter, IntPtr pd);

  [DllImport("winspool.drv", SetLastError = true)]
  public static extern bool ClosePrinter(IntPtr hPrinter);

  [DllImport("winspool.drv", EntryPoint = "StartDocPrinterW", SetLastError = true, CharSet = CharSet.Unicode)]
  public static extern bool StartDocPrinter(IntPtr hPrinter, int level, [In] DOCINFO di);

  [DllImport("winspool.drv", SetLastError = true)]
  public static extern bool EndDocPrinter(IntPtr hPrinter);

  [DllImport("winspool.drv", SetLastError = true)]
  public static extern bool StartPagePrinter(IntPtr hPrinter);

  [DllImport("winspool.drv", SetLastError = true)]
  public static extern bool EndPagePrinter(IntPtr hPrinter);

  [DllImport("winspool.drv", SetLastError = true)]
  public static extern bool WritePrinter(IntPtr hPrinter, byte[] pBytes, int dwCount, out int dwWritten);

  public static void SendBytesToPrinter(string printerName, byte[] bytes) {
    IntPtr hPrinter = IntPtr.Zero;
    if (!OpenPrinter(printerName, out hPrinter, IntPtr.Zero)) {
      throw new Win32Exception(Marshal.GetLastWin32Error(), "OpenPrinter failed for '" + printerName + "'");
    }
    try {
      DOCINFO di = new DOCINFO();
      di.pDocName = "Khan Dera POS Slip";
      di.pDataType = "RAW";

      if (!StartDocPrinter(hPrinter, 1, di)) {
        throw new Win32Exception(Marshal.GetLastWin32Error(), "StartDocPrinter failed");
      }
      try {
        if (!StartPagePrinter(hPrinter)) {
          throw new Win32Exception(Marshal.GetLastWin32Error(), "StartPagePrinter failed");
        }
        try {
          int written = 0;
          if (!WritePrinter(hPrinter, bytes, bytes.Length, out written) || written != bytes.Length) {
            throw new Win32Exception(Marshal.GetLastWin32Error(), "WritePrinter failed");
          }
        } finally {
          EndPagePrinter(hPrinter);
        }
      } finally {
        EndDocPrinter(hPrinter);
      }
    } finally {
      ClosePrinter(hPrinter);
    }
  }
}
"@

$bytes = [System.IO.File]::ReadAllBytes($FilePath)
[RawPrinterHelper]::SendBytesToPrinter($PrinterName, $bytes)
