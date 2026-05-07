import React from "react";

interface CrmCalendarProps {
  month: Date;
  retornoDays: Set<string>;
  visitaDays: Set<string>;
  visitaGreenDays: Set<string>;
  selectedDay: string | null;
  todayStr: string;
  onSelectDay: (day: string | null) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
}

const CrmCalendar = React.memo(function CrmCalendar({
  month, retornoDays, visitaDays, visitaGreenDays,
  selectedDay, todayStr, onSelectDay, onPrevMonth, onNextMonth,
}: CrmCalendarProps) {
  const year = month.getFullYear();
  const monthIdx = month.getMonth();
  const monthName = month.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const firstDay = new Date(year, monthIdx, 1).getDay();
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 select-none">
      <div className="flex items-center justify-between mb-2">
        <button onClick={onPrevMonth} className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-500 text-lg transition">‹</button>
        <p className="text-xs font-bold text-gray-800 capitalize">{monthName}</p>
        <button onClick={onNextMonth} className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-500 text-lg transition">›</button>
      </div>

      <div className="grid grid-cols-7 mb-1">
        {["D","S","T","Q","Q","S","S"].map((d, i) => (
          <div key={i} className="text-center text-[10px] font-bold text-gray-300 py-1">{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-0.5">
        {cells.map((day, i) => {
          if (!day) return <div key={i} />;
          const dayStr = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const isToday    = dayStr === todayStr;
          const isSelected = dayStr === selectedDay;
          const hasRetorno     = retornoDays.has(dayStr);
          const hasVisita      = visitaDays.has(dayStr);
          const hasVisitaGreen = visitaGreenDays.has(dayStr);

          return (
            <button
              key={i}
              onClick={() => onSelectDay(isSelected ? null : dayStr)}
              className={`relative flex flex-col items-center py-1 rounded-lg text-[11px] font-semibold transition active:scale-95 ${
                isSelected
                  ? "bg-indigo-600 text-white"
                  : isToday
                  ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-300"
                  : "text-gray-700 hover:bg-gray-50"
              }`}
            >
              {day}
              {(hasRetorno || hasVisita || hasVisitaGreen) && (
                <div className="flex gap-0.5 mt-0.5">
                  {hasRetorno     && <span className={`w-2 h-2 rounded-full ${isSelected ? "bg-white/80" : "bg-orange-400"}`} />}
                  {hasVisita      && <span className={`w-2 h-2 rounded-full ${isSelected ? "bg-white/80" : "bg-blue-400"}`} />}
                  {hasVisitaGreen && <span className={`w-2 h-2 rounded-full ${isSelected ? "bg-white/80" : "bg-green-500"}`} />}
                </div>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-3 mt-2 pt-2 border-t border-gray-50 px-1 flex-wrap">
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-orange-400" />
          <span className="text-[10px] text-gray-400">Retorno</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-green-500" />
          <span className="text-[10px] text-gray-400">Visita</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-blue-400" />
          <span className="text-[10px] text-gray-400">Outro</span>
        </div>
        {selectedDay && (
          <button
            onClick={() => onSelectDay(null)}
            className="ml-auto text-[10px] text-indigo-600 font-semibold hover:text-indigo-800 transition"
          >
            × Limpar filtro
          </button>
        )}
      </div>
    </div>
  );
});

export default CrmCalendar;
