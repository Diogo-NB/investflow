import { lazy, Suspense, useState } from 'react';
import { formatMonth } from '../../dates/calendar-date';
import { formatMoney } from '../../decimals/format-decimal';
import type { MonthlyBalance } from '../models/simulation.types';

const CELL = 'px-3 py-2 text-right';

// Keeps the charting library out of the workspace chunk until the section opens.
const MonthlyBalanceChart = lazy(() =>
  import('./monthly-balance-chart').then((module) => ({
    default: module.MonthlyBalanceChart,
  })),
);

// Rows render only while the section is open.
export function MonthlyBalanceTable({
  months,
}: {
  readonly months: readonly MonthlyBalance[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <details
      className="border-t border-border"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="flex min-h-11 cursor-pointer items-center px-6 font-medium text-accent">
        Evolução do saldo ({months.length}{' '}
        {months.length === 1 ? 'mês' : 'meses'})
      </summary>
      {open && (
        <Suspense
          fallback={
            <p className="m-0 border-t border-border px-6 py-3 text-sm text-muted">
              Carregando o gráfico…
            </p>
          }
        >
          <MonthlyBalanceChart months={months} />
        </Suspense>
      )}
      {open && (
        <div className="overflow-x-auto border-t border-border">
          <table className="w-full border-collapse text-sm tabular-nums">
            <caption className="sr-only">
              Saldo bruto e rendimento por mês
            </caption>
            <thead>
              <tr className="border-b border-border text-muted">
                <th
                  scope="col"
                  className="py-2 pr-0 pl-4 text-left font-medium sm:pl-6"
                >
                  Mês
                </th>
                <th scope="col" className={`${CELL} font-medium`}>
                  Rendimento
                </th>
                <th
                  scope="col"
                  className={`${CELL} hidden font-medium md:table-cell`}
                >
                  Rendimento acumulado
                </th>
                <th
                  scope="col"
                  className="py-2 pr-4 pl-3 text-right font-medium sm:pr-6"
                >
                  Saldo bruto
                </th>
              </tr>
            </thead>
            <tbody>
              {months.map((month) => (
                <tr key={month.month} className="border-b border-border">
                  <th
                    scope="row"
                    className="py-2 pr-0 pl-4 text-left font-normal whitespace-nowrap sm:pl-6"
                  >
                    <span className="block font-medium first-letter:uppercase">
                      {formatMonth(month.month)}
                    </span>
                    <span className="block text-muted">
                      {month.businessDays}{' '}
                      {month.businessDays === 1 ? 'dia útil' : 'dias úteis'}
                    </span>
                  </th>
                  <td className={CELL}>
                    {formatMoney(month.monthGrossEarnings)}
                  </td>
                  <td className={`${CELL} hidden md:table-cell`}>
                    {formatMoney(month.accumulatedGrossEarnings)}
                  </td>
                  <td className="py-2 pr-4 pl-3 text-right font-medium sm:pr-6">
                    {formatMoney(month.closingGrossBalance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}
