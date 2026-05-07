import React, { useState, useEffect } from "react";
import { CrmItem, CrmStatus, normDate, TIPO_IMOVEL, CONDICAO_IMOVEL } from "../../types/crm";

interface AprovadoCardProps {
  item: CrmItem;
  deleting: boolean;
  pendingStatus: string | null;
  properties: Array<{ id: string; title: string }>;
  onStatusChange: (item: CrmItem) => void;
  onSetStatus: (item: CrmItem, status: CrmStatus) => void;
  onSaveFinancials: (
    id: string,
    data: { approved_value?: number | null; negotiated_value?: number | null; commission?: number | null; imovel_tipo?: string | null; imovel_condicao?: string | null }
  ) => void;
  onUpdateNotes: (id: string, notes: string) => void;
  onUpdateVisitDate: (id: string, date: string | null, time?: string | null) => void;
  onDelete: (id: string) => void;
}

const AprovadoCard = React.memo(function AprovadoCard({
  item, deleting, pendingStatus, properties: _properties,
  onStatusChange, onSetStatus, onSaveFinancials, onUpdateNotes, onUpdateVisitDate, onDelete,
}: AprovadoCardProps) {
  const isFechado = item.status === "fechado";
  const isPending = pendingStatus === item.id;

  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notesValue, setNotesValue] = useState(item.notes ?? "");
  useEffect(() => { setNotesValue(item.notes ?? ""); }, [item.notes]);

  const [visitDate, setVisitDate] = useState(item.next_action_date ? normDate(item.next_action_date) : "");
  const [visitTime, setVisitTime] = useState(item.visit_time ?? "");
  const [showVisitInput, setShowVisitInput] = useState(false);
  useEffect(() => { setVisitDate(item.next_action_date ? normDate(item.next_action_date) : ""); }, [item.next_action_date]);
  useEffect(() => { setVisitTime(item.visit_time ?? ""); }, [item.visit_time]);

  const [form, setForm] = useState({
    approved_value:   item.approved_value   ?? "",
    negotiated_value: item.negotiated_value ?? "",
    commission:       item.commission       ?? "",
    imovel_tipo:      item.imovel_tipo      ?? "",
    imovel_condicao:  item.imovel_condicao  ?? "",
  });
  useEffect(() => {
    setForm({
      approved_value:   item.approved_value   ?? "",
      negotiated_value: item.negotiated_value ?? "",
      commission:       item.commission       ?? "",
      imovel_tipo:      item.imovel_tipo      ?? "",
      imovel_condicao:  item.imovel_condicao  ?? "",
    });
  }, [item.approved_value, item.negotiated_value, item.commission, item.imovel_tipo, item.imovel_condicao]);

  const parseNum = (v: string) => {
    const cleaned = v.trim().replace(/\./g, "").replace(",", ".");
    const n = parseFloat(cleaned);
    return isNaN(n) ? null : n;
  };

  const handleSave = async () => {
    setSaving(true);
    await onSaveFinancials(item.id, {
      approved_value:   parseNum(form.approved_value),
      negotiated_value: parseNum(form.negotiated_value),
      commission:       parseNum(form.commission),
      imovel_tipo:      form.imovel_tipo || null,
      imovel_condicao:  form.imovel_condicao || null,
    });
    setSaving(false);
    setExpanded(false);
  };

  const fmtBRL = (raw: string | null) => {
    const n = parseFloat(raw ?? "");
    if (isNaN(n)) return null;
    return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  };

  const borderColor = isFechado ? "border-emerald-200" : "border-green-200";
  const barColor    = isFechado ? "bg-emerald-500"     : "bg-green-400";

  return (
    <div className={`bg-white rounded-2xl shadow-sm border overflow-hidden ${borderColor}`}>
      <div className={`h-1.5 w-full ${barColor}`} />

      <div className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <button
                onClick={() => onStatusChange(item)}
                disabled={isPending}
                title="Toque para marcar como Fechado"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed ${
                  isFechado ? "bg-emerald-600 text-white" : "bg-green-500 text-white"
                }`}
              >
                {isPending ? "…" : isFechado ? "✓ Fechado" : "● Aprovado"}
              </button>
              {item.correspondent && (
                <span className="text-xs text-gray-400">{item.correspondent}</span>
              )}
            </div>
            <p className="font-bold text-gray-900 text-base leading-snug">{item.title}</p>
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

        {(item.imovel_tipo || item.imovel_condicao) && !expanded && (
          <div className="flex flex-wrap gap-1.5">
            {item.imovel_tipo && (
              <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg border ${
                isFechado ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-green-50 text-green-700 border-green-200"
              }`}>
                🏠 {item.imovel_tipo}
              </span>
            )}
            {item.imovel_condicao && (
              <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg border ${
                isFechado ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-green-50 text-green-700 border-green-200"
              }`}>
                {item.imovel_condicao === "Novo" ? "✨" : "🔄"} {item.imovel_condicao}
              </span>
            )}
          </div>
        )}

        {!expanded && (
          <div className="flex items-center gap-2">
            {visitDate && !showVisitInput ? (
              <>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-green-100 text-green-800 border border-green-200">
                  🗓️ {new Date(visitDate + "T00:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}
                  {visitTime && <span className="text-green-600">· {visitTime}</span>}
                </span>
                <button
                  onClick={() => setShowVisitInput(true)}
                  className="text-[10px] text-gray-400 hover:text-indigo-600 transition font-semibold"
                >
                  editar
                </button>
                <button
                  onClick={() => { setVisitDate(""); setVisitTime(""); onUpdateVisitDate(item.id, null, null); }}
                  className="text-gray-300 hover:text-red-500 transition text-sm leading-none"
                >
                  ×
                </button>
              </>
            ) : showVisitInput ? (
              <div className="space-y-1.5 flex-1">
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={visitDate}
                    onChange={e => setVisitDate(e.target.value)}
                    className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-green-300"
                  />
                  <input
                    type="time"
                    value={visitTime}
                    onChange={e => setVisitTime(e.target.value)}
                    className="w-24 bg-gray-50 border border-gray-200 rounded-xl px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-green-300"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => { onUpdateVisitDate(item.id, visitDate || null, visitTime || null); setShowVisitInput(false); }}
                    className="flex-1 py-1.5 rounded-xl text-xs font-semibold bg-green-600 text-white hover:bg-green-700 transition active:scale-95"
                  >
                    Salvar
                  </button>
                  <button
                    onClick={() => { setShowVisitInput(false); setVisitDate(item.next_action_date ? normDate(item.next_action_date) : ""); setVisitTime(item.visit_time ?? ""); }}
                    className="text-gray-400 hover:text-gray-600 transition text-sm px-2"
                  >
                    ×
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setShowVisitInput(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-green-700 bg-green-50 border border-green-200 hover:bg-green-100 transition active:scale-95"
              >
                🗓️ Marcar visita
              </button>
            )}
          </div>
        )}

        {!expanded && (
          <div className="space-y-2 cursor-pointer" onClick={() => setExpanded(true)}>
            <div className={`rounded-xl p-3 border ${isFechado ? "bg-emerald-50 border-emerald-100" : "bg-green-50 border-green-100"}`}>
              <p className={`text-[10px] font-bold uppercase tracking-wide mb-0.5 ${isFechado ? "text-emerald-600" : "text-green-600"}`}>Valor Aprovado</p>
              <p className={`text-xl font-black ${fmtBRL(item.approved_value) ? isFechado ? "text-emerald-800" : "text-green-800" : "text-gray-300"}`}>
                {fmtBRL(item.approved_value) ?? "—"}
              </p>
            </div>
          </div>
        )}

        {!expanded && (
          <textarea
            value={notesValue}
            onChange={e => setNotesValue(e.target.value)}
            onBlur={() => { if (notesValue !== (item.notes ?? "")) onUpdateNotes(item.id, notesValue); }}
            placeholder="Anotação..."
            rows={notesValue ? undefined : 1}
            className="w-full resize-none bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-600 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-green-300 focus:bg-white transition"
          />
        )}

        {!expanded && (
          <div className="space-y-2 pt-1 border-t border-gray-100">
            <div className="grid grid-cols-3 gap-1.5">
              <button
                onClick={() => onSetStatus(item, "lead")}
                disabled={isPending}
                className="py-2 rounded-xl text-xs font-bold text-gray-500 bg-gray-100 border border-gray-200 hover:bg-gray-200 transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                ← Clientes
              </button>
              <button
                onClick={() => onSetStatus(item, "reprovado")}
                disabled={isPending}
                className="py-2 rounded-xl text-xs font-bold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isPending ? "…" : "🔴 Reprovar"}
              </button>
              <button
                onClick={() => onSetStatus(item, "condicionado")}
                disabled={isPending}
                className="py-2 rounded-xl text-xs font-bold text-orange-700 bg-orange-50 border border-orange-200 hover:bg-orange-100 transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isPending ? "…" : "🟠 Cond."}
              </button>
            </div>
            <button
              onClick={() => setExpanded(true)}
              className="w-full text-xs text-gray-400 hover:text-green-600 font-semibold py-1 transition"
            >
              ✏️ Editar
            </button>
          </div>
        )}

        {expanded && (
          <div className="space-y-3 pt-2 border-t border-gray-100">
            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-2 uppercase tracking-wide">Tipo de Imóvel</label>
              <div className="flex flex-wrap gap-1.5">
                {TIPO_IMOVEL.map(tipo => {
                  const selected = form.imovel_tipo.split(",").map(s => s.trim()).filter(Boolean).includes(tipo);
                  return (
                    <button
                      key={tipo}
                      type="button"
                      onClick={() => {
                        const cur = form.imovel_tipo.split(",").map(s => s.trim()).filter(Boolean);
                        const next = selected ? cur.filter(t => t !== tipo) : [...cur, tipo];
                        setForm(f => ({ ...f, imovel_tipo: next.join(", ") }));
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition active:scale-95 ${
                        selected
                          ? "bg-green-600 text-white border-green-600 shadow-sm"
                          : "bg-gray-50 text-gray-600 border-gray-200 hover:border-green-400 hover:text-green-700"
                      }`}
                    >
                      {tipo}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-2 uppercase tracking-wide">
                Condição <span className="text-red-400">*</span>
              </label>
              <div className="flex gap-1.5">
                {CONDICAO_IMOVEL.map(c => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm(f => ({ ...f, imovel_condicao: f.imovel_condicao === c ? "" : c }))}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition active:scale-95 ${
                      form.imovel_condicao === c
                        ? "bg-green-600 text-white border-green-600 shadow-sm"
                        : "bg-gray-50 text-gray-600 border-gray-200 hover:border-green-400 hover:text-green-700"
                    }`}
                  >
                    {c === "Novo" ? "✨ Novo" : "🔄 Usado"}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Valor Aprovado (R$)</label>
              <input
                type="text"
                inputMode="numeric"
                value={form.approved_value}
                onChange={e => setForm(f => ({ ...f, approved_value: e.target.value }))}
                placeholder="180.000,00"
                className="w-full bg-green-50 border border-green-200 rounded-xl px-3 py-3 text-base font-bold text-green-800 placeholder-green-200 focus:outline-none focus:ring-2 focus:ring-green-400"
              />
            </div>

            <div className="flex gap-2">
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex-1 bg-green-600 text-white py-2.5 rounded-xl font-semibold text-sm active:scale-95 transition disabled:opacity-50"
              >
                {saving ? "Salvando..." : "Salvar"}
              </button>
              <button
                onClick={() => setExpanded(false)}
                className="flex-1 bg-gray-100 text-gray-700 py-2.5 rounded-xl font-medium text-sm active:scale-95 transition"
              >
                Cancelar
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 border-t border-gray-100">
              <button
                onClick={() => { onSetStatus(item, "lead"); setExpanded(false); }}
                disabled={isPending}
                className="py-2 rounded-xl text-xs font-bold text-gray-500 bg-gray-100 border border-gray-200 hover:bg-gray-200 transition active:scale-95 disabled:opacity-40"
              >
                ← Clientes
              </button>
              <button
                onClick={() => { onSetStatus(item, "reprovado"); setExpanded(false); }}
                disabled={isPending}
                className="py-2 rounded-xl text-xs font-bold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 transition active:scale-95 disabled:opacity-40"
              >
                🔴 Reprovar
              </button>
              <button
                onClick={() => { onSetStatus(item, "condicionado"); setExpanded(false); }}
                disabled={isPending}
                className="py-2 rounded-xl text-xs font-bold text-orange-700 bg-orange-50 border border-orange-200 hover:bg-orange-100 transition active:scale-95 disabled:opacity-40"
              >
                🟠 Cond.
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

export default AprovadoCard;
