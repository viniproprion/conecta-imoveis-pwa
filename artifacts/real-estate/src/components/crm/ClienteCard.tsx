import React, { useState, useEffect } from "react";
import { CrmItem, CrmStatus, TIPO_IMOVEL, CONDICAO_IMOVEL } from "../../types/crm";

interface ClienteCardProps {
  item: CrmItem;
  deleting: boolean;
  pendingStatus: string | null;
  onSetStatus: (item: CrmItem, status: CrmStatus) => void;
  onUpdateNotes: (id: string, notes: string) => void;
  onUpdateCorrespondent: (id: string, correspondent: string) => void;
  onUpdateClientProfile: (id: string, data: { imovel_tipo?: string | null; imovel_condicao?: string | null }) => void;
  onDelete: (id: string) => void;
}

const ClienteCard = React.memo(function ClienteCard({
  item, deleting, pendingStatus, onSetStatus, onUpdateNotes, onUpdateCorrespondent, onUpdateClientProfile, onDelete,
}: ClienteCardProps) {
  const [notesValue, setNotesValue] = useState(item.notes ?? "");
  useEffect(() => { setNotesValue(item.notes ?? ""); }, [item.notes]);
  const [corrValue, setCorrValue] = useState(item.correspondent ?? "");
  useEffect(() => { setCorrValue(item.correspondent ?? ""); }, [item.correspondent]);

  const isPending = pendingStatus === item.id;
  const dateCreated = new Date(item.created_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });

  const currentTipos = (item.imovel_tipo ?? "").split(",").map(s => s.trim()).filter(Boolean);

  const toggleTipo = (tipo: string) => {
    const next = currentTipos.includes(tipo)
      ? currentTipos.filter(t => t !== tipo)
      : [...currentTipos, tipo];
    onUpdateClientProfile(item.id, { imovel_tipo: next.join(", ") || null });
  };

  const toggleCondicao = (c: string) => {
    onUpdateClientProfile(item.id, { imovel_condicao: item.imovel_condicao === c ? null : c });
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="h-1.5 w-full bg-blue-200" />
      <div className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <p className="font-bold text-gray-900 text-base leading-snug">{item.title}</p>
            <p className="text-xs text-gray-400 mt-0.5">Desde {dateCreated}</p>
          </div>
          <button
            onClick={() => onDelete(item.id)}
            disabled={deleting || isPending}
            className="flex-shrink-0 text-gray-300 hover:text-red-500 transition p-1 rounded-lg disabled:opacity-40"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
        </div>

        <input
          type="text"
          value={corrValue}
          onChange={e => setCorrValue(e.target.value)}
          onBlur={() => { if (corrValue !== (item.correspondent ?? "")) onUpdateCorrespondent(item.id, corrValue); }}
          placeholder="Correspondente..."
          className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-600 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-blue-300 focus:bg-white transition"
        />

        <textarea
          value={notesValue}
          onChange={e => setNotesValue(e.target.value)}
          onBlur={() => { if (notesValue !== (item.notes ?? "")) onUpdateNotes(item.id, notesValue); }}
          placeholder="Anotação..."
          rows={notesValue ? undefined : 1}
          className="w-full resize-none bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-600 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-blue-300 focus:bg-white transition"
        />

        <div className="space-y-2 pt-1 border-t border-gray-100">
          <div>
            <p className="text-[10px] font-bold uppercase text-gray-400 tracking-wide mb-1.5">Tipo de imóvel</p>
            <div className="flex flex-wrap gap-1.5">
              {TIPO_IMOVEL.map(tipo => {
                const selected = currentTipos.includes(tipo);
                return (
                  <button
                    key={tipo}
                    type="button"
                    onClick={() => toggleTipo(tipo)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition active:scale-95 ${
                      selected
                        ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                        : "bg-white text-gray-500 border-gray-200 hover:border-blue-300 hover:text-blue-600"
                    }`}
                  >
                    {tipo}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-[10px] font-bold uppercase text-gray-400 tracking-wide mb-1.5">
              Condição <span className="text-red-400">*</span>
            </p>
            <div className="flex gap-1.5">
              {CONDICAO_IMOVEL.map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => toggleCondicao(c)}
                  className={`flex-1 py-1.5 rounded-xl text-[11px] font-semibold border transition active:scale-95 ${
                    item.imovel_condicao === c
                      ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                      : "bg-white text-gray-500 border-gray-200 hover:border-blue-300 hover:text-blue-600"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex gap-1.5 pt-1 border-t border-gray-100">
          <button
            onClick={() => onSetStatus(item, "condicionado")}
            disabled={isPending}
            className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold text-orange-700 bg-orange-50 border border-orange-200 hover:bg-orange-100 active:scale-95 transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span className="text-[10px] leading-none">🟠</span>
            <span>{isPending ? "…" : "Cond."}</span>
          </button>
          <button
            onClick={() => onSetStatus(item, "reprovado")}
            disabled={isPending}
            className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 active:scale-95 transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span className="text-[10px] leading-none">🔴</span>
            <span>{isPending ? "…" : "Reprov."}</span>
          </button>
          <button
            onClick={() => onSetStatus(item, "aprovado")}
            disabled={isPending}
            className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold text-green-700 bg-green-50 border border-green-200 hover:bg-green-100 active:scale-95 transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span className="text-[10px] leading-none">🟢</span>
            <span>{isPending ? "…" : "Aprovar"}</span>
          </button>
        </div>
      </div>
    </div>
  );
});

export default ClienteCard;
