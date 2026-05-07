import React, { useState, useEffect } from "react";
import {
  CrmItem, CrmStatus,
  STATUS_COLOR, STATUS_DOT, STATUS_LABEL,
  MOTIVOS, MOTIVO_LABEL,
  parseFlags, normDate,
} from "../../types/crm";

interface CondicionalCardProps {
  item: CrmItem;
  deleting: boolean;
  pendingStatus: string | null;
  onFlagToggle: (id: string, motivo: string, currentFlags: string[]) => void;
  onQuickSchedule: (id: string, days: number, currentFlags: string[]) => void;
  onSetStatus: (item: CrmItem, status: CrmStatus) => void;
  onUpdateNotes: (id: string, notes: string) => void;
  onDelete: (id: string) => void;
}

const CondicionalCard = React.memo(function CondicionalCard({
  item, deleting, pendingStatus,
  onFlagToggle, onQuickSchedule, onSetStatus, onUpdateNotes, onDelete,
}: CondicionalCardProps) {
  const isReprovado = item.status === "reprovado";
  const currentFlags = parseFlags(item.reason_flags);
  const [scheduling, setScheduling] = useState<number | null>(null);
  const [notesValue, setNotesValue] = useState(item.notes ?? "");
  useEffect(() => { setNotesValue(item.notes ?? ""); }, [item.notes]);

  const isPending = pendingStatus === item.id;

  const accent = isReprovado
    ? { border: "border-red-200", pill: "bg-red-600 text-white border-red-600", pillInactive: "bg-white text-gray-500 border-gray-200", dot: "bg-red-500" }
    : { border: "border-orange-200", pill: "bg-orange-500 text-white border-orange-500", pillInactive: "bg-white text-gray-500 border-gray-200", dot: "bg-orange-500" };

  const handleSchedule = (d: number) => {
    setScheduling(d);
    onQuickSchedule(item.id, d, currentFlags);
    setTimeout(() => setScheduling(null), 1800);
  };

  const dateInfo = item.next_action_date
    ? (() => {
        const date = new Date(normDate(item.next_action_date) + "T00:00:00");
        return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
      })()
    : null;

  return (
    <div className={`bg-white rounded-2xl shadow-sm border overflow-hidden ${accent.border}`}>
      <div className={`h-1 w-full ${accent.dot}`} />

      <div className="p-4 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${STATUS_COLOR[item.status]}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[item.status]}`} />
                {STATUS_LABEL[item.status]}
              </span>
            </div>
            <p className="font-bold text-gray-900 text-base leading-snug">{item.title}</p>
            {item.correspondent && (
              <p className="text-xs text-gray-400 mt-0.5">{item.correspondent}</p>
            )}
          </div>
          <button
            onClick={() => onDelete(item.id)}
            disabled={deleting || isPending}
            title="Excluir"
            className="flex-shrink-0 text-gray-300 hover:text-red-500 transition p-1 rounded-lg disabled:opacity-40"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
        </div>

        <div>
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Motivo</p>
          <div className="flex flex-wrap gap-2">
            {MOTIVOS.map(m => {
              const selected = currentFlags.includes(m);
              return (
                <button
                  key={m}
                  onClick={() => onFlagToggle(item.id, m, currentFlags)}
                  disabled={isPending}
                  className={`text-xs px-3 py-1.5 rounded-full font-semibold transition active:scale-95 border disabled:cursor-not-allowed ${
                    selected ? accent.pill : accent.pillInactive
                  }`}
                >
                  {MOTIVO_LABEL[m]}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
            {isReprovado ? "🔁 Tentar novamente em" : "🔔 Lembrar em"}
          </p>
          <div className="flex gap-1.5">
            {[30, 60, 90].map(d => {
              const isScheduling = scheduling === d;
              return (
                <button
                  key={d}
                  onClick={() => handleSchedule(d)}
                  disabled={scheduling !== null || isPending}
                  className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold transition active:scale-95 border disabled:cursor-default ${
                    isScheduling
                      ? isReprovado
                        ? "bg-red-600 text-white border-red-600"
                        : "bg-orange-500 text-white border-orange-500"
                      : isReprovado
                        ? "bg-white text-red-600 border-red-200 hover:bg-red-50"
                        : "bg-white text-orange-600 border-orange-200 hover:bg-orange-50"
                  }`}
                >
                  {isScheduling ? "✓ " : ""}{d}d
                </button>
              );
            })}
          </div>
          {dateInfo && (
            <p className="text-xs text-gray-400 text-center mt-2">
              Retorno: {dateInfo}
            </p>
          )}
        </div>

        <textarea
          value={notesValue}
          onChange={e => setNotesValue(e.target.value)}
          onBlur={() => { if (notesValue !== (item.notes ?? "")) onUpdateNotes(item.id, notesValue); }}
          placeholder="Anotação..."
          rows={notesValue ? undefined : 1}
          className="w-full resize-none bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-600 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-blue-300 focus:bg-white transition"
        />

        <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-gray-100">
          <button
            onClick={() => onSetStatus(item, "lead")}
            disabled={isPending}
            className="py-2 rounded-xl text-xs font-bold text-gray-500 bg-gray-100 border border-gray-200 hover:bg-gray-200 transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            ← Clientes
          </button>
          <button
            onClick={() => onSetStatus(item, "aprovado")}
            disabled={isPending}
            className="py-2 rounded-xl text-xs font-bold text-green-700 bg-green-50 border border-green-200 hover:bg-green-100 transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {isPending ? "…" : "🟢 Aprovar"}
          </button>
          {isReprovado ? (
            <button
              onClick={() => onSetStatus(item, "condicionado")}
              disabled={isPending}
              className="py-2 rounded-xl text-xs font-bold text-orange-700 bg-orange-50 border border-orange-200 hover:bg-orange-100 transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isPending ? "…" : "🟠 Cond."}
            </button>
          ) : (
            <button
              onClick={() => onSetStatus(item, "reprovado")}
              disabled={isPending}
              className="py-2 rounded-xl text-xs font-bold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isPending ? "…" : "🔴 Reprovar"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
});

export default CondicionalCard;
