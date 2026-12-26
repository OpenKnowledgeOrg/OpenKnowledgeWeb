const HEIGHT = 48;
const STEP = 12;

/** Papers per year as small bars, including years without any. The label holds every number. */
export function YearBars({ years }: { years: { year: number; count: number }[] }) {
  const counts = new Map(years.map(({ year, count }) => [year, count]));
  const first = Math.min(...counts.keys());
  const last = Math.max(...counts.keys());
  const span = last - first + 1;
  const most = Math.max(...counts.values());
  const listed = [...counts].filter(([, count]) => count > 0).sort(([a], [b]) => a - b);
  const width = { width: span * STEP, maxWidth: "100%" };
  return (
    <figure className="space-y-1">
      <figcaption className="text-xs font-semibold text-ink">Papers per year</figcaption>
      <svg
        role="img"
        aria-label={`Papers per year. ${listed.map(([year, count]) => `${year}: ${count}`).join(", ")}.`}
        viewBox={`0 0 ${span * STEP} ${HEIGHT}`}
        preserveAspectRatio="none"
        height={HEIGHT}
        className="block"
        style={width}
      >
        {listed.map(([year, count]) => {
          const height = Math.max(2, (count / most) * HEIGHT);
          return (
            <g key={year} className="group">
              <title>{`${year}: ${count.toLocaleString()} ${count === 1 ? "paper" : "papers"}`}</title>
              <rect x={(year - first) * STEP} width={STEP} height={HEIGHT} fill="transparent" />
              <rect x={(year - first) * STEP + 1} y={HEIGHT - height} width={STEP - 2} height={height}
                fill="var(--accent-primary)" className="group-hover:opacity-70" />
            </g>
          );
        })}
      </svg>
      <div aria-hidden="true" className="flex justify-between gap-2 whitespace-nowrap font-mono-metric text-[11px] text-sec" style={{ ...width, minWidth: "min-content" }}>
        <span>{first}</span>
        {last > first && <span>{last}</span>}
      </div>
    </figure>
  );
}
