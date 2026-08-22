import { daysUntil, deadlineLabel, formatFrDate } from '@/lib/dates';

export function DeadlinePill({ deadline }: { deadline: string | null }) {
  const days = daysUntil(deadline);

  const tone =
    days === null
      ? 'text-gris'
      : days < 0
        ? 'text-rouge'
        : days <= 7
          ? 'text-orange font-semibold'
          : 'text-gris';

  return (
    <span className={`text-xs ${tone}`}>
      {deadlineLabel(deadline)}
      {deadline ? ` · ${formatFrDate(deadline)}` : ''}
    </span>
  );
}
