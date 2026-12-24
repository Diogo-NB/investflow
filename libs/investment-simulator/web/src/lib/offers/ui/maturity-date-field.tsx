import type { ComponentProps } from 'react';
import { acceptedDates } from '../../business-calendar/business-calendar';
import { BusinessDateField } from '../../business-calendar/business-date-field';
import { todayInSaoPaulo } from '../../dates/calendar-date';
import { DateField } from '../../ui/date-field';

type MaturityDateFieldProps = Omit<
  ComponentProps<typeof DateField>,
  'isDateUnavailable' | 'min' | 'max'
> & {
  // The day of the month the title always matures on, a business day or not;
  // null when it matures on any business day.
  readonly maturityDay: number | null;
};

export function MaturityDateField({
  maturityDay,
  ...props
}: MaturityDateFieldProps) {
  if (maturityDay === null) return <BusinessDateField {...props} />;
  const { first, last } = acceptedDates(todayInSaoPaulo());
  return (
    <DateField
      {...props}
      min={first}
      max={last}
      isDateUnavailable={(isoDate) => Number(isoDate.slice(8)) !== maturityDay}
    />
  );
}
