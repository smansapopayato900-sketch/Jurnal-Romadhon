export interface BarChartDatum {
  key: string;
  label: string;
  value: number;
}

interface BarChartProps {
  data: BarChartDatum[];
  unitLabel?: string;
}

export function BarChart({ data, unitLabel = 'siswa' }: BarChartProps) {
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  return (
    <div className="flex items-end justify-between gap-3 h-44 pt-4 px-2">
      {data.map((item) => {
        const isHighest = item.value === maxVal && item.value > 0;
        const heightPct = Math.max(10, Math.round((item.value / maxVal) * 100));
        return (
          <div key={item.key} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
            <span className="text-xs font-extrabold text-[#0A3D4D] tabular-nums">
              {item.value}
            </span>
            <div className="w-full max-w-[44px] flex-1 flex items-end bg-[#E8F8FB] rounded-[18px] p-1 clay-in">
              <div
                className={`w-full rounded-[14px] transition-all duration-200 ${
                  isHighest ? 'clay-yellow' : 'clay-cyan'
                }`}
                style={{ height: `${heightPct}%` }}
                title={`${item.label}: ${item.value} ${unitLabel}`}
              />
            </div>
            <span className="text-xs font-bold text-[#3F6B78] whitespace-nowrap">{item.label}</span>
          </div>
        );
      })}
    </div>
  );
}
