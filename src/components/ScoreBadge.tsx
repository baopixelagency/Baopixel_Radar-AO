const TONES = [
  { min: 60, className: 'bg-violet text-white', label: 'Prioritaire' },
  { min: 35, className: 'bg-orange-l text-orange border border-orange/30', label: 'À regarder' },
  { min: 0, className: 'bg-violet-l text-gris', label: 'Faible' },
];

export function ScoreBadge({ score }: { score: number }) {
  const tone = TONES.find((entry) => score >= entry.min) ?? TONES[TONES.length - 1];

  return (
    <span
      title={`${tone.label} — score de pertinence ${score}/100`}
      className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-bold ${tone.className}`}
    >
      {score}
    </span>
  );
}
