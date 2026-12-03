export default function Table({
  columns,
  data,
  keyField = 'id',
  emptyTitle = 'No records found',
  emptyDescription = '',
  onRowClick,
  footerRow,
}) {
  if (!data || data.length === 0) {
    return (
      <div className="py-10 px-4 text-center rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-card)]">
        <p className="text-sm font-bold text-[var(--pos-text)]">{emptyTitle}</p>
        {emptyDescription && (
          <p className="text-xs text-[var(--pos-muted)] mt-1">{emptyDescription}</p>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-card)] shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[var(--pos-surface)] border-b border-[var(--pos-border)]">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-[var(--pos-muted)] whitespace-nowrap ${
                    col.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--pos-border)] text-sm">
            {data.map((row, idx) => (
              <tr
                key={row[keyField] ?? idx}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={
                  onRowClick
                    ? 'hover:bg-[var(--pos-surface)]/80 cursor-pointer transition-colors'
                    : 'hover:bg-[var(--pos-surface)]/50 transition-colors'
                }
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-3 text-[var(--pos-text)] ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    } ${col.nowrap ? 'whitespace-nowrap' : ''}`}
                  >
                    {col.render ? col.render(row) : row[col.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {footerRow && (
            <tfoot className="bg-[var(--pos-surface)] border-t border-[var(--pos-border)] font-bold text-sm">
              {footerRow}
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
