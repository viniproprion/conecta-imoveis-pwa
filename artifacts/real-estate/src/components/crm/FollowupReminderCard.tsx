import React from "react";
import { CrmItem, CrmStatus, TabKey, formatActionDate, parseFlags, MOTIVO_LABEL } from "../../types/crm";

interface FollowupReminderCardProps {
  item: CrmItem;
  onGoToTab: (tab: TabKey) => void;
  onSetStatus: (item: CrmItem, status: CrmStatus) => void;
  onDelete: (id: string) => void;
  deleting: boolean;
  pendingStatus: string | null;
}

const FollowupReminderCard = React.memo(function FollowupReminderCard({
  item, onGoToTab, onSetStatus, onDelete, deleting, pendingStatus,
}: FollowupReminderCardProps) {
  const isReprovado = item.status === "reprovado";
  const dateInfo = formatActionDate(item.next_action_date);
  const flags = parseFlags(item.reason_flags);
  const isUrgent = dateInfo !== null && dateInfo.urgent;
  const isPending = pendingStatus === item.id;

  return (
    <div className={`bg-white rounded-2xl shadow-sm border overflow-hidden ${
      isUrgent
        ? isReprovado ? "border-red-300" : "border-orange-300"
        : isReprovado ? "border-red-100" : "border-orange-100"
    }`}>
      <div className={`h-1 w-full ${isReprovado ? "bg-red-500" : "bg-orange-500"}`} />
      <div className="p-4 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold ${
                isReprovado ? "bg-red-100 text-red-700" : "bg-orange-100 text-orange-700"
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${isReprovado ? "bg-red-500" : "bg-orange-500"}`} />
                {isReprovado ? "Reprovado" : "Condicionado"}
              </span>
              {dateInfo && (
                <span className={`text-xs font-bold ${isUrgent ? "text-red-600" : "text-gray-500"}`}>
                  {isUrgent ? "⏰ " : "📅 "}{dateInfo.label}
                </span>
              )}
            </div>
            <p className="font-semibold text-gray-900 text-sm leading-snug">{item.title}</p>
            {item.correspondent && (
              <p className="text-xs text-gray-400 mt-0.5">{item.correspondent}</p>
            )}
          </div>
          <button
            onClick={() => onDelete(item.id)}
            disabled={deleting || isPending}
            className="flex-shrink-0 text-gray-300 hover:text-red-500 transition p-1 rounded-lg disabled:opacity-40"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
        </div>

        {flags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {flags.map(f => (
              <span key={f} className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                isReprovado ? "bg-red-100 text-red-700" : "bg-orange-100 text-orange-700"
              }`}>
                {MOTIVO_LABEL[f]}
              </span>
            ))}
          </div>
        )}

        <div className="flex gap-1.5 pt-0.5 border-t border-gray-100">
          <button
            onClick={() => onSetStatus(item, "lead")}
            disabled={isPending}
            className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold text-gray-500 bg-gray-100 border border-gray-200 hover:bg-gray-200 transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            ← Cliente
          </button>
          <button
            onClick={() => onGoToTab(isReprovado ? "reprovados" : "condicionados")}
            className={`flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition active:scale-95 border ${
              isReprovado
                ? "text-red-700 bg-red-50 border-red-200 hover:bg-red-100"
                : "text-orange-700 bg-orange-50 border-orange-200 hover:bg-orange-100"
            }`}
          >
            Detalhes
          </button>
          <button
            onClick={() => onSetStatus(item, "aprovado")}
            disabled={isPending}
            className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold text-green-700 bg-green-50 border border-green-200 hover:bg-green-100 transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span className="text-[10px]">🟢</span>
            {isPending ? "…" : "Aprovar"}
          </button>
        </div>
      </div>
    </div>
  );
});

export default FollowupReminderCard;
