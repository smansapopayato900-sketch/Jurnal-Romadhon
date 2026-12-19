export interface DayStripItem {
  day: number;
  date: string;
  state: 'done' | 'today' | 'upcoming';
}

interface DayStripProps {
  days: DayStripItem[];
  onSelectDay?: (item: DayStripItem) => void;
}

export function DayStrip({ days, onSelectDay }: DayStripProps) {
  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-2 pt-1">
      {days.map((item) => {
        const tone =
          item.state === 'today'
            ? 'clay-yellow text-[#06323F]'
            : item.state === 'done'
              ? 'clay-cyan text-[#06323F]'
              : 'bg-[#E8F8FB] text-[#3F6B78]';

        return (
          <button
            key={item.date}
            type="button"
            onClick={() => onSelectDay?.(item)}
            aria-label={`Hari ke-${item.day} (${item.date})`}
            aria-current={item.state === 'today' ? 'date' : undefined}
            title={`Hari ke-${item.day} (${item.date})`}
            className={`min-w-[44px] min-h-[48px] rounded-[16px] px-2.5 flex flex-col items-center justify-center shrink-0 transition-transform active:scale-95 ${
              onSelectDay ? 'cursor-pointer' : 'cursor-default'
            } ${tone}`}
          >
            <span className="text-[10px] font-bold leading-none">Hr</span>
            <span className="font-display text-sm font-bold tabular-nums leading-tight mt-0.5">
              {item.day}
            </span>
          </button>
        );
      })}
    </div>
  );
}
