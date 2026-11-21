const dayFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

/** The API's days are UTC calendar dates ("2026-11-21"). */
export const formatDay = (day: string) => dayFormat.format(new Date(`${day}T00:00:00Z`));
