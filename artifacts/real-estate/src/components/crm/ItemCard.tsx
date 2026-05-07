import React, { useState, useEffect } from "react";
import { useLocation } from "wouter";
import {
  CrmItem, CrmStatus,
  AGENDA_CYCLE, STATUS_COLOR, STATUS_DOT, STATUS_LABEL,
  formatActionDate,
} from "../../types/crm";

const inp2 = "w-full bg-gray-100 border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400";
const lbl2 = "block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide";

interface ItemCardProps {
  item: CrmItem;
  expanded: boolean;
  editForm: { title: string; correspondent: string; date: string; notes: string; property_id: string };
  editSaving: boolean;
  deleting: boolean;
  pendingStatus: string | null;
  properties: Array<{ id: string; title: string }>;
  onStatusCycle: (item: CrmItem) => void;
  onSetStatus: (item: CrmItem, status: CrmStatus) => void;
  onOpenEdit: (item: CrmItem) => void;
  onCloseEdit: () => void;
  onEditFormChange: (f: { title: string; correspondent: string; date: string; notes: string; property_id: string }) => void;
  onEditSave: () => void;
  onDelete: (id: string) => void;
  onResolve: (item: CrmItem) => void;
  onUpdateNotes: (id: string, notes: string) => void;
}

const ItemCard = React.memo(function ItemCard({
  item, expanded, editForm, editSaving, deleting, pendingStatus, properties,
  onStatusCycle, onSetStatus, onOpenEdit, onCloseEdit, onEditFormChange, onEditSave,
  onDelete, onResolve, onUpdateNotes,
}: ItemCardProps) {
  const [, navigate] = useLocation();
  const [notesValue, setNotesValue] = useState(item.notes ?? "");
  useEffect(() => { setNotesValue(item.notes ?? ""); }, [item.notes]);

  const dateInfo = formatActionDate(item.next_action_date);
  const isToday   = dateInfo !== null && dateInfo.label === "Hoje";
  const isOverdue = dateInfo !== null && dateInfo.urgent && !isToday;
  const inAgendaCycle = AGENDA_CYCLE.includes(item.status as CrmStatus);
  const isPending = pendingStatus === item.id;

  return (
    <div className={`bg-white rounded-2xl shadow-sm border transition hover:shadow-md overflow-hidden ${
      expanded    ? "border-blue-300"
      : isOverdue ? "border-red-300"
      : isToday   ? "border-amber-300"
      :             "border-gray-100"
    }`}>
      {isOverdue && <div className="h-1 w-full bg-red-500" />}
      {!isOverdue && isToday && <div className="h-1 w-full bg-amber-400" />}

      <div
        className={`p-4 space-y-2 cursor-pointer select-none ${
          isOverdue ? "bg-red-50/40" : isToday ? "bg-amber-50/30" : ""
        }`}
        onClick={() => expanded ? onCloseEdit() : onOpenEdit(item)}
      >
        <div className="flex items-start gap-2 justify-between">
          <div className="flex items-center gap-2 flex-1 min-w-0 flex-wrap">
            <button
              onClick={e => { e.stopPropagation(); if (!isPending) onStatusCycle(item); }}
              disabled={isPending}
              title="Toque para avançar status (Lead → Contato → Negociação)"
              className={`flex-shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition active:scale-95 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${STATUS_COLOR[item.status]}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[item.status]}`} />
              {isPending ? "…" : STATUS_LABEL[item.status]}
            </button>
            {isOverdue && (
              <span className="inline-flex items-center text-xs font-bold px-2 py-0.5 rounded-full bg-red-600 text-white">
                ⚠ Atrasado
              </span>
            )}
            {isToday && (
              <span className="inline-flex items-center text-xs font-bold px-2 py-0.5 rounded-full bg-amber-400 text-white">
                Hoje
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              onClick={e => { e.stopPropagation(); onDelete(item.id); }}
              disabled={deleting || isPending}
              title="Excluir item"
              className="text-gray-300 hover:text-red-500 transition disabled:opacity-40 p-1 rounded-lg hover:bg-red-50 active:scale-95"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
            <span className="text-gray-300 text-sm leading-none pt-0.5">{expanded ? "▴" : "▾"}</span>
          </div>
        </div>

        <p className="font-semibold text-gray-900 text-sm leading-snug">{item.title}</p>

        {item.property_id && item.property_title && (
          <button
            onClick={e => { e.stopPropagation(); navigate(`/properties/${item.property_id}`); }}
            className="inline-flex items-center gap-1 text-xs text-blue-600 font-semibold bg-blue-50 px-2 py-0.5 rounded-lg hover:bg-blue-100 transition"
          >
            🏠 {item.property_title}
          </button>
        )}

        <div className="flex items-center gap-3 text-xs text-gray-400 flex-wrap">
          {item.correspondent && <span className="text-gray-500">{item.correspondent}</span>}
          {dateInfo && (
            <span className={`font-medium ${isOverdue ? "text-red-600 font-bold" : isToday ? "text-amber-600 font-bold" : "text-gray-500"}`}>
              📅 {dateInfo.label}
            </span>
          )}
          {isOverdue && !expanded && (
            <button
              onClick={e => { e.stopPropagation(); onResolve(item); }}
              disabled={isPending}
              className="ml-auto flex-shrink-0 text-xs font-bold px-2.5 py-1 rounded-lg bg-red-600 text-white active:scale-95 transition hover:bg-red-700 disabled:opacity-50"
            >
              Resolver →
            </button>
          )}
        </div>

        {!expanded && (
          <div onClick={e => e.stopPropagation()}>
            <textarea
              value={notesValue}
              onChange={e => setNotesValue(e.target.value)}
              onBlur={() => { if (notesValue !== (item.notes ?? "")) onUpdateNotes(item.id, notesValue); }}
              placeholder="Anotação..."
              rows={notesValue ? undefined : 1}
              className="w-full resize-none bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-600 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-blue-300 focus:bg-white transition"
            />
          </div>
        )}

        {!expanded && inAgendaCycle && (
          <div className="flex gap-1.5 pt-1" onClick={e => e.stopPropagation()}>
            <button
              onClick={() => onSetStatus(item, "condicionado")}
              disabled={isPending}
              className="flex-1 py-2 rounded-xl text-xs font-bold text-orange-600 bg-orange-50 border border-orange-200 hover:bg-orange-100 transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isPending ? "…" : "Condicionar"}
            </button>
            <button
              onClick={() => onSetStatus(item, "reprovado")}
              disabled={isPending}
              className="flex-1 py-2 rounded-xl text-xs font-bold text-red-600 bg-red-50 border border-red-200 hover:bg-red-100 transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isPending ? "…" : "Reprovar"}
            </button>
            <button
              onClick={() => onSetStatus(item, "aprovado")}
              disabled={isPending}
              className="flex-1 py-2 rounded-xl text-xs font-bold text-green-700 bg-green-50 border border-green-200 hover:bg-green-100 transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isPending ? "…" : "Aprovar"}
            </button>
          </div>
        )}
      </div>

      {expanded && (
        <div className="border-t border-gray-100 p-4 space-y-3 bg-gray-50">
          <div>
            <label className={lbl2}>Título</label>
            <input
              type="text"
              value={editForm.title}
              onChange={e => onEditFormChange({ ...editForm, title: e.target.value })}
              className={inp2}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={lbl2}>Correspondente</label>
              <input
                type="text"
                value={editForm.correspondent}
                onChange={e => onEditFormChange({ ...editForm, correspondent: e.target.value })}
                placeholder="Nome do cliente"
                className={inp2}
              />
            </div>
            <div>
              <label className={lbl2}>Próxima ação</label>
              <input
                type="date"
                value={editForm.date}
                onChange={e => onEditFormChange({ ...editForm, date: e.target.value })}
                className={inp2}
              />
            </div>
          </div>
          <div>
            <label className={lbl2}>Imóvel vinculado</label>
            <select
              value={editForm.property_id}
              onChange={e => onEditFormChange({ ...editForm, property_id: e.target.value })}
              className={inp2}
            >
              <option value="">— Nenhum —</option>
              {properties.map(p => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={lbl2}>Notas</label>
            <textarea
              value={editForm.notes}
              onChange={e => onEditFormChange({ ...editForm, notes: e.target.value })}
              placeholder="Observações rápidas..."
              rows={2}
              className={inp2}
            />
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              onClick={onEditSave}
              disabled={editSaving}
              className="flex-1 bg-blue-600 text-white py-2.5 rounded-xl font-semibold text-sm active:scale-95 transition disabled:opacity-50"
            >
              {editSaving ? "Salvando..." : "Salvar"}
            </button>
            <button
              onClick={onCloseEdit}
              className="flex-1 bg-gray-100 text-gray-700 py-2.5 rounded-xl font-medium text-sm active:scale-95 transition"
            >
              Cancelar
            </button>
            <button
              onClick={() => onDelete(item.id)}
              disabled={deleting || isPending}
              className="text-red-400 hover:text-red-600 text-sm px-3 py-2.5 transition disabled:opacity-40"
            >
              {deleting ? "..." : "🗑"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
});

export default ItemCard;
