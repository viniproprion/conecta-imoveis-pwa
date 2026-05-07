import React from "react";
import { CrmItem, STATUS_COLOR, STATUS_LABEL, formatActionDate } from "../../types/crm";

interface VisitaCardProps {
  item: CrmItem;
  properties: Array<{ id: string; title: string }>;
  onDelete: (id: string) => void;
  deleting: boolean;
}

const VisitaCard = React.memo(function VisitaCard({ item, properties, onDelete, deleting }: VisitaCardProps) {
  const property = properties.find(p => p.id === item.property_id);
  const dateInfo = formatActionDate(item.next_action_date);

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-blue-100 overflow-hidden">
      <div className="h-1 w-full bg-blue-500" />
      <div className="p-3 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-blue-100 text-blue-700">
                🏠 Visita
              </span>
              {dateInfo && (
                <span className={`text-[11px] font-bold ${dateInfo.urgent ? "text-red-600" : "text-gray-500"}`}>
                  {dateInfo.urgent ? "⏰ " : "📅 "}{dateInfo.label}
                </span>
              )}
            </div>
            <p className="font-semibold text-gray-900 text-sm leading-snug">{item.title}</p>
            {property && (
              <p className="text-xs text-blue-600 font-medium mt-0.5 truncate">{property.title}</p>
            )}
            {item.correspondent && (
              <p className="text-xs text-gray-400 mt-0.5">{item.correspondent}</p>
            )}
          </div>
          <button
            onClick={() => onDelete(item.id)}
            disabled={deleting}
            className="flex-shrink-0 text-gray-300 hover:text-red-500 transition p-1 rounded-lg disabled:opacity-40"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
        </div>
        <div className="pt-1 border-t border-gray-50">
          <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${STATUS_COLOR[item.status]}`}>
            {STATUS_LABEL[item.status]}
          </span>
        </div>
      </div>
    </div>
  );
});

export default VisitaCard;
