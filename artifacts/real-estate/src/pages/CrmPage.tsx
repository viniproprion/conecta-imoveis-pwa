import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useAuth } from "@/context/useAuth";
import { toast } from "sonner";
import { api } from "@/lib/api";
import BottomNav from "@/components/BottomNav";
import ConfirmModal from "@/components/ConfirmModal";
import CrmCalendar from "@/components/crm/CrmCalendar";
import VisitaCard from "@/components/crm/VisitaCard";
import FollowupReminderCard from "@/components/crm/FollowupReminderCard";
import ClienteCard from "@/components/crm/ClienteCard";
import CondicionalCard from "@/components/crm/CondicionalCard";
import ItemCard from "@/components/crm/ItemCard";
import AprovadoCard from "@/components/crm/AprovadoCard";
import {
  CrmItem, CrmStatus, TabKey,
  AGENDA_CYCLE, normDate,
} from "@/types/crm";

export default function CrmPage() {
  const { user } = useAuth();
  const titleRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<TabKey>("clientes");
  const [items, setItems] = useState<CrmItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [addTitle, setAddTitle] = useState("");
  const [addExpanded, setAddExpanded] = useState(false);
  const [addStatus, setAddStatus] = useState<CrmStatus>("lead");
  const [addCorrespondent, setAddCorrespondent] = useState("");
  const [addDate, setAddDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [addedFlash, setAddedFlash] = useState(false);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ title: "", correspondent: "", date: "", notes: "", property_id: "" });
  const [editSaving, setEditSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [pendingStatus, setPendingStatus] = useState<string | null>(null);

  const [properties, setProperties] = useState<Array<{ id: string; title: string }>>([]);
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => new Date());
  const [selectedCalDay, setSelectedCalDay] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    api.listCrmItems()
      .then((data: CrmItem[]) => setItems(data))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!loading && items.length === 0) {
      setTimeout(() => titleRef.current?.focus(), 300);
    }
  }, [loading]);

  useEffect(() => {
    if (user?.role !== "agent") return;
    api.listPropertiesForSelect()
      .then((data: any) => {
        const list = Array.isArray(data) ? data : (data?.properties ?? []);
        setProperties(list.map((p: any) => ({ id: p.id, title: p.title })));
      })
      .catch(() => {});
  }, [user?.id]);

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleQuickAdd = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    const t = addTitle.trim();
    if (!t) return;
    setSaving(true);
    try {
      const newItem = await api.createCrmItem({
        title: t,
        status: addStatus,
        correspondent: addCorrespondent.trim() || undefined,
        next_action_date: addDate || undefined,
      }) as CrmItem;
      setAddTitle(""); setAddCorrespondent(""); setAddDate("");
      setAddStatus("lead"); setAddExpanded(false);
      setAddedFlash(true);
      setTimeout(() => setAddedFlash(false), 3000);
      if (newItem?.id) setItems(prev => [newItem, ...prev]);
      else load();
    } catch (err: any) {
      toast.error(err.message || "Erro ao adicionar cliente");
    } finally {
      setSaving(false);
    }
  }, [addTitle, addStatus, addCorrespondent, addDate, load]);

  const handleStatusCycle = useCallback(async (item: CrmItem) => {
    if (pendingStatus === item.id) return;
    const idx = AGENDA_CYCLE.indexOf(item.status as CrmStatus);
    const next = AGENDA_CYCLE[(idx + 1) % AGENDA_CYCLE.length];
    setPendingStatus(item.id);
    setItems(prev => prev.map(i => i.id === item.id ? { ...i, status: next } : i));
    try {
      await api.updateCrmItem(item.id, { status: next });
    } catch {
      setItems(prev => prev.map(i => i.id === item.id ? { ...i, status: item.status } : i));
      toast.error("Erro ao atualizar status");
    } finally {
      setPendingStatus(null);
    }
  }, [pendingStatus]);

  const handleSetStatus = useCallback(async (item: CrmItem, newStatus: CrmStatus) => {
    if (pendingStatus === item.id) return;
    setPendingStatus(item.id);
    setItems(prev => prev.map(i => i.id === item.id ? { ...i, status: newStatus } : i));
    try {
      await api.updateCrmItem(item.id, { status: newStatus });
    } catch {
      setItems(prev => prev.map(i => i.id === item.id ? { ...i, status: item.status } : i));
      toast.error("Erro ao atualizar status");
    } finally {
      setPendingStatus(null);
    }
  }, [pendingStatus]);

  const openEdit = useCallback((item: CrmItem) => {
    setExpandedId(item.id);
    setEditForm({
      title: item.title,
      correspondent: item.correspondent ?? "",
      date: item.next_action_date ? normDate(item.next_action_date) : "",
      notes: item.notes ?? "",
      property_id: item.property_id ?? "",
    });
  }, []);

  const closeEdit = useCallback(() => setExpandedId(null), []);

  const handleEditSave = useCallback(async () => {
    if (!expandedId) return;
    setEditSaving(true);
    try {
      const updated = await api.updateCrmItem(expandedId, {
        title:            editForm.title.trim() || undefined,
        correspondent:    editForm.correspondent.trim() || undefined,
        next_action_date: editForm.date || null,
        notes:            editForm.notes.trim() || undefined,
        property_id:      editForm.property_id || null,
      }) as CrmItem;
      if (updated?.id) {
        setItems(prev => prev.map(i => i.id === updated.id ? updated : i));
      }
      closeEdit();
    } catch (err: any) {
      toast.error(err.message || "Erro ao salvar");
    } finally {
      setEditSaving(false);
    }
  }, [expandedId, editForm, closeEdit]);

  const handleDelete = useCallback((id: string) => {
    setConfirmDeleteId(id);
  }, []);

  const confirmDelete = useCallback(async () => {
    if (!confirmDeleteId) return;
    const id = confirmDeleteId;
    setConfirmDeleteId(null);
    setDeleting(id);
    try {
      await api.deleteCrmItem(id);
      setItems(prev => prev.filter(i => i.id !== id));
      if (expandedId === id) closeEdit();
    } catch (err: any) {
      toast.error(err.message || "Erro ao remover item");
    } finally {
      setDeleting(null);
    }
  }, [confirmDeleteId, expandedId, closeEdit]);

  const handleResolve = useCallback(async (item: CrmItem) => {
    if (pendingStatus === item.id) return;
    const today = new Date().toISOString().split("T")[0];
    const idx = AGENDA_CYCLE.indexOf(item.status as CrmStatus);
    const next = AGENDA_CYCLE[(idx + 1) % AGENDA_CYCLE.length];
    setPendingStatus(item.id);
    setItems(prev => prev.map(i => i.id === item.id ? { ...i, status: next, next_action_date: today } : i));
    try {
      await api.updateCrmItem(item.id, { status: next, next_action_date: today });
    } catch {
      setItems(prev => prev.map(i => i.id === item.id ? { ...i, status: item.status, next_action_date: item.next_action_date } : i));
      toast.error("Erro ao resolver item");
    } finally {
      setPendingStatus(null);
    }
  }, [pendingStatus]);

  const handleFlagToggle = useCallback(async (id: string, motivo: string, currentFlags: string[]) => {
    const originalFlagsJson = items.find(i => i.id === id)?.reason_flags ?? null;
    const newFlags = currentFlags.includes(motivo)
      ? currentFlags.filter(f => f !== motivo)
      : [...currentFlags, motivo];
    const flagsJson = JSON.stringify(newFlags);
    setItems(prev => prev.map(i => i.id === id ? { ...i, reason_flags: flagsJson } : i));
    try {
      await api.updateCrmItem(id, { reason_flags: flagsJson });
    } catch {
      setItems(prev => prev.map(i => i.id === id ? { ...i, reason_flags: originalFlagsJson } : i));
      toast.error("Erro ao salvar motivo");
    }
  }, [items]);

  const handleQuickSchedule = useCallback(async (id: string, days: number, currentFlags: string[]) => {
    const originalItem = items.find(i => i.id === id);
    const target = new Date();
    target.setDate(target.getDate() + days);
    const dateStr = target.toISOString().split("T")[0];
    const flagsJson = JSON.stringify(currentFlags);
    setItems(prev => prev.map(i => i.id === id
      ? { ...i, next_action_date: dateStr, reason_flags: flagsJson }
      : i));
    try {
      await api.updateCrmItem(id, { next_action_date: dateStr, reason_flags: flagsJson });
    } catch {
      setItems(prev => prev.map(i => i.id === id
        ? { ...i, next_action_date: originalItem?.next_action_date ?? null, reason_flags: originalItem?.reason_flags ?? null }
        : i));
      toast.error("Erro ao agendar retorno");
    }
  }, [items]);

  const handleUpdateCorrespondent = useCallback(async (id: string, correspondent: string) => {
    const original = items.find(i => i.id === id)?.correspondent ?? null;
    setItems(prev => prev.map(i => i.id === id ? { ...i, correspondent } : i));
    try {
      await api.updateCrmItem(id, { correspondent });
    } catch {
      setItems(prev => prev.map(i => i.id === id ? { ...i, correspondent: original } : i));
      toast.error("Erro ao salvar correspondente");
    }
  }, [items]);

  const handleUpdateNotes = useCallback(async (id: string, notes: string) => {
    const original = items.find(i => i.id === id)?.notes ?? null;
    setItems(prev => prev.map(i => i.id === id ? { ...i, notes } : i));
    try {
      await api.updateCrmItem(id, { notes });
    } catch {
      setItems(prev => prev.map(i => i.id === id ? { ...i, notes: original } : i));
      toast.error("Erro ao salvar anotação");
    }
  }, [items]);

  const handleUpdateVisitDate = useCallback(async (id: string, date: string | null, time?: string | null) => {
    const originalItem = items.find(i => i.id === id);
    setItems(prev => prev.map(i => i.id === id ? { ...i, next_action_date: date, ...(time !== undefined ? { visit_time: time } : {}) } : i));
    try {
      await api.updateCrmItem(id, { next_action_date: date, ...(time !== undefined ? { visit_time: time } : {}) });
    } catch {
      setItems(prev => prev.map(i => i.id === id
        ? { ...i, next_action_date: originalItem?.next_action_date ?? null, visit_time: originalItem?.visit_time ?? null }
        : i));
      toast.error("Erro ao salvar data de visita");
    }
  }, [items]);

  const handleSaveFinancials = useCallback(async (
    id: string,
    data: { approved_value?: number | null; negotiated_value?: number | null; commission?: number | null; imovel_tipo?: string | null; imovel_condicao?: string | null }
  ) => {
    const originalItem = items.find(i => i.id === id);
    setItems(prev => prev.map(i => i.id === id ? {
      ...i,
      approved_value:   data.approved_value  != null ? String(data.approved_value)  : i.approved_value,
      negotiated_value: data.negotiated_value != null ? String(data.negotiated_value) : i.negotiated_value,
      commission:       data.commission       != null ? String(data.commission)       : i.commission,
      imovel_tipo:     'imovel_tipo'     in data ? (data.imovel_tipo     ?? null) : i.imovel_tipo,
      imovel_condicao: 'imovel_condicao' in data ? (data.imovel_condicao ?? null) : i.imovel_condicao,
    } : i));
    try {
      await api.updateCrmItem(id, data);
      toast.success("Dados salvos");
    } catch (err: any) {
      setItems(prev => prev.map(i => i.id === id ? { ...i, ...originalItem } : i));
      toast.error(err.message || "Erro ao salvar dados");
    }
  }, [items]);

  const handleUpdateClientProfile = useCallback(async (
    id: string,
    data: { imovel_tipo?: string | null; imovel_condicao?: string | null }
  ) => {
    const originalItem = items.find(i => i.id === id);
    setItems(prev => prev.map(i => i.id === id ? { ...i, ...data } : i));
    try {
      await api.updateCrmItem(id, data);
    } catch {
      setItems(prev => prev.map(i => i.id === id ? { ...i, ...originalItem } : i));
      toast.error("Erro ao salvar preferências do cliente");
    }
  }, [items]);

  if (!user || user.role !== "agent") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-gray-500 text-sm">Acesso apenas para corretores.</p>
      </div>
    );
  }

  // ── Derived lists (memoized) ──────────────────────────────────────────────

  const todayStr = useMemo(() => new Date().toISOString().split("T")[0], []);
  const weekStr  = useMemo(() => new Date(Date.now() +  7 * 86400000).toISOString().split("T")[0], []);
  const monthStr = useMemo(() => new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0], []);

  const clienteItems = useMemo(
    () => items.filter(i => i.status === "lead"),
    [items]
  );

  const agendaStatuses: CrmStatus[] = useMemo(() => ["contato", "negociacao"], []);

  const agendaUrgent = useMemo(
    () => items
      .filter(i => agendaStatuses.includes(i.status) && !!i.next_action_date && normDate(i.next_action_date) <= todayStr)
      .sort((a, b) => normDate(a.next_action_date!).localeCompare(normDate(b.next_action_date!))),
    [items, agendaStatuses, todayStr]
  );

  const agendaUpcoming = useMemo(
    () => items
      .filter(i => agendaStatuses.includes(i.status) && (!i.next_action_date || normDate(i.next_action_date) > todayStr))
      .sort((a, b) => normDate(a.next_action_date ?? "zzz").localeCompare(normDate(b.next_action_date ?? "zzz"))),
    [items, agendaStatuses, todayStr]
  );

  const retornoStatuses: CrmStatus[] = useMemo(() => ["condicionado", "reprovado"], []);

  const followupToday = useMemo(
    () => items
      .filter(i => retornoStatuses.includes(i.status) && !!i.next_action_date && normDate(i.next_action_date) <= todayStr)
      .sort((a, b) => normDate(a.next_action_date!).localeCompare(normDate(b.next_action_date!))),
    [items, retornoStatuses, todayStr]
  );

  const followupWeek = useMemo(
    () => items
      .filter(i => retornoStatuses.includes(i.status) && !!i.next_action_date
        && normDate(i.next_action_date) > todayStr && normDate(i.next_action_date) <= weekStr)
      .sort((a, b) => normDate(a.next_action_date!).localeCompare(normDate(b.next_action_date!))),
    [items, retornoStatuses, todayStr, weekStr]
  );

  const followupMonth = useMemo(
    () => items
      .filter(i => retornoStatuses.includes(i.status) && !!i.next_action_date
        && normDate(i.next_action_date) > weekStr && normDate(i.next_action_date) <= monthStr)
      .sort((a, b) => normDate(a.next_action_date!).localeCompare(normDate(b.next_action_date!))),
    [items, retornoStatuses, weekStr, monthStr]
  );

  const visitaItems = useMemo(
    () => items
      .filter(i => !!i.property_id && !!i.next_action_date)
      .sort((a, b) => normDate(a.next_action_date!).localeCompare(normDate(b.next_action_date!))),
    [items]
  );

  const retornoDays = useMemo(
    () => new Set<string>([...followupToday, ...followupWeek, ...followupMonth].map(i => normDate(i.next_action_date!))),
    [followupToday, followupWeek, followupMonth]
  );

  const visitaGreenDays = useMemo(
    () => new Set<string>(
      items
        .filter(i => (i.status === "aprovado" || i.status === "fechado") && !!i.next_action_date)
        .map(i => normDate(i.next_action_date!))
    ),
    [items]
  );

  const visitaDays = useMemo(
    () => new Set<string>(
      visitaItems
        .filter(i => i.status !== "aprovado" && i.status !== "fechado")
        .map(i => normDate(i.next_action_date!))
    ),
    [visitaItems]
  );

  const selectedDayRetorno = useMemo(
    () => selectedCalDay
      ? items.filter(i => retornoStatuses.includes(i.status) && !!i.next_action_date && normDate(i.next_action_date) === selectedCalDay)
      : [],
    [selectedCalDay, items, retornoStatuses]
  );

  const selectedDayVisitas = useMemo(
    () => selectedCalDay ? visitaItems.filter(i => normDate(i.next_action_date!) === selectedCalDay) : [],
    [selectedCalDay, visitaItems]
  );

  const selectedDayAprovados = useMemo(
    () => selectedCalDay
      ? items.filter(i => (i.status === "aprovado" || i.status === "fechado") && !!i.next_action_date && normDate(i.next_action_date) === selectedCalDay)
      : [],
    [selectedCalDay, items]
  );

  const condicionadoItems = useMemo(() => items.filter(i => i.status === "condicionado"), [items]);
  const reprovadoItems    = useMemo(() => items.filter(i => i.status === "reprovado"), [items]);
  const aprovadoActive    = useMemo(() => items.filter(i => i.status === "aprovado"), [items]);
  const aprovadoFechado   = useMemo(() => items.filter(i => i.status === "fechado"), [items]);
  const aprovadoItems     = useMemo(() => [...aprovadoActive, ...aprovadoFechado], [aprovadoActive, aprovadoFechado]);

  const totalUrgent = agendaUrgent.length + followupToday.length;

  const TABS: { key: TabKey; label: string; count?: number; color: string }[] = [
    { key: "clientes",      label: "Clientes",     count: clienteItems.length || undefined,      color: "blue"   },
    { key: "agenda",        label: "Agenda",        count: totalUrgent || undefined,              color: "indigo" },
    { key: "condicionados", label: "Condicionados", count: condicionadoItems.length || undefined, color: "orange" },
    { key: "reprovados",    label: "Reprovados",    count: reprovadoItems.length || undefined,    color: "red"    },
    { key: "aprovados",     label: "Aprovados",     count: aprovadoItems.length || undefined,     color: "green"  },
  ];

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-gray-50 flex justify-center">
      <ConfirmModal
        open={!!confirmDeleteId}
        title="Remover item"
        message="Tem certeza que deseja remover este item da agenda? Esta ação não pode ser desfeita."
        confirmLabel="Remover"
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setConfirmDeleteId(null)}
      />
      <div className="w-full max-w-md">

        <header className="bg-white sticky top-0 z-10 border-b border-gray-100">
          <div className="px-4 pt-3 pb-0">
            <h1 className="text-lg font-bold text-gray-900">CRM</h1>
            <p className="text-xs text-gray-400 mb-2">{user.name}</p>
          </div>

          <div className="flex border-b border-gray-100">
            {TABS.map(t => {
              const isActive = tab === t.key;
              const activeClass =
                t.color === "orange" ? "border-orange-500 text-orange-600"
                : t.color === "red"   ? "border-red-500 text-red-600"
                : t.color === "green" ? "border-green-600 text-green-700"
                : t.color === "indigo" ? "border-indigo-500 text-indigo-700"
                : "border-blue-600 text-blue-700";
              const badgeClass =
                t.color === "orange" ? "bg-orange-100 text-orange-700"
                : t.color === "red"   ? "bg-red-100 text-red-700"
                : t.color === "green" ? "bg-green-100 text-green-800"
                : t.color === "indigo" ? "bg-indigo-100 text-indigo-700"
                : "bg-blue-100 text-blue-700";
              return (
                <button
                  key={t.key}
                  onClick={() => setTab(t.key)}
                  className={`flex-1 px-1 py-2 text-[11px] font-semibold transition border-b-2 ${
                    isActive ? activeClass : "border-transparent text-gray-400"
                  }`}
                >
                  <span className="flex items-center justify-center gap-1">
                    <span className="truncate">{t.label}</span>
                    {t.count !== undefined && (
                      <span className={`flex-shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded-full ${badgeClass}`}>
                        {t.count}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </header>

        <main className="px-4 py-4 space-y-3 pb-24">

          {/* ════ TAB: CLIENTES ════ */}
          {tab === "clientes" && (
            <>
              <form onSubmit={handleQuickAdd} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-3">
                <div className="flex gap-2">
                  <input
                    ref={titleRef}
                    type="text"
                    value={addTitle}
                    onChange={e => setAddTitle(e.target.value)}
                    placeholder="Nome do cliente..."
                    className="flex-1 bg-gray-100 border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                  />
                  <button
                    type="submit"
                    disabled={saving || !addTitle.trim()}
                    className="bg-blue-600 text-white px-4 py-2.5 rounded-xl font-bold text-sm active:scale-95 transition disabled:opacity-40"
                  >
                    {saving ? "…" : "+"}
                  </button>
                </div>

                {addExpanded && (
                  <div className="space-y-2 pt-1">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={addCorrespondent}
                        onChange={e => setAddCorrespondent(e.target.value)}
                        placeholder="Correspondente (opcional)"
                        className="flex-1 bg-gray-100 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                      />
                      <input
                        type="date"
                        value={addDate}
                        onChange={e => setAddDate(e.target.value)}
                        className="bg-gray-100 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                      />
                    </div>
                    <div className="flex gap-1.5 flex-wrap">
                      {(["lead", "contato", "negociacao"] as CrmStatus[]).map(s => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setAddStatus(s)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                            addStatus === s ? "bg-blue-600 text-white border-blue-600" : "bg-white text-gray-500 border-gray-200 hover:border-blue-300"
                          }`}
                        >
                          {s === "lead" ? "Lead" : s === "contato" ? "Contato" : "Negociação"}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setAddExpanded(v => !v)}
                    className="text-xs text-gray-400 hover:text-blue-600 transition font-semibold"
                  >
                    {addExpanded ? "▲ Menos opções" : "▼ Mais opções"}
                  </button>
                </div>
                {addedFlash && (
                  <div className="flex items-center gap-2 text-green-600 text-sm font-semibold">
                    <span>✓</span> Cliente adicionado!
                  </div>
                )}
              </form>

              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">{error}</div>
              )}
              {loading && <div className="text-center py-8 text-gray-400 text-sm">Carregando...</div>}
              {!loading && clienteItems.length === 0 && (
                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center space-y-2">
                  <p className="text-3xl">👤</p>
                  <p className="text-gray-800 text-sm font-bold">Nenhum cliente ainda</p>
                  <p className="text-gray-400 text-xs">Adicione um cliente acima para começar ↑</p>
                </div>
              )}
              {clienteItems.map(item => (
                <ClienteCard
                  key={item.id}
                  item={item}
                  deleting={deleting === item.id}
                  pendingStatus={pendingStatus}
                  onSetStatus={handleSetStatus}
                  onUpdateNotes={handleUpdateNotes}
                  onUpdateCorrespondent={handleUpdateCorrespondent}
                  onUpdateClientProfile={handleUpdateClientProfile}
                  onDelete={handleDelete}
                />
              ))}
            </>
          )}

          {/* ════ TAB: AGENDA ════ */}
          {tab === "agenda" && (
            <>
              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">{error}</div>
              )}

              {loading && <div className="text-center py-8 text-gray-400 text-sm">Carregando...</div>}

              {!loading && (
                <CrmCalendar
                  month={calendarMonth}
                  retornoDays={retornoDays}
                  visitaDays={visitaDays}
                  visitaGreenDays={visitaGreenDays}
                  selectedDay={selectedCalDay}
                  todayStr={todayStr}
                  onSelectDay={setSelectedCalDay}
                  onPrevMonth={() => setCalendarMonth(m => new Date(m.getFullYear(), m.getMonth() - 1, 1))}
                  onNextMonth={() => setCalendarMonth(m => new Date(m.getFullYear(), m.getMonth() + 1, 1))}
                />
              )}

              {!loading && selectedCalDay && (
                <>
                  <div className="flex items-center gap-2 pt-1">
                    <span className="text-sm font-bold text-indigo-700">
                      📍 {new Date(selectedCalDay + "T00:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" })}
                    </span>
                    <span className="bg-indigo-100 text-indigo-700 text-xs font-bold px-2 py-0.5 rounded-full">
                      {selectedDayRetorno.length + selectedDayVisitas.length + selectedDayAprovados.length}
                    </span>
                  </div>

                  {selectedDayRetorno.length === 0 && selectedDayVisitas.length === 0 && selectedDayAprovados.length === 0 && (
                    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 text-center">
                      <p className="text-gray-400 text-sm">Nenhum evento neste dia</p>
                    </div>
                  )}

                  {selectedDayAprovados.map(item => (
                    <div key={item.id} className="bg-white rounded-2xl shadow-sm border border-green-200 overflow-hidden">
                      <div className="h-1 w-full bg-green-500" />
                      <div className="p-3 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-green-100 text-green-700">
                            🗓️ Visita aprovado
                          </span>
                          {item.visit_time && (
                            <span className="text-[11px] font-bold text-green-700 bg-green-50 border border-green-200 px-2 py-0.5 rounded-lg">
                              ⏰ {item.visit_time}
                            </span>
                          )}
                          {item.status === "fechado" && (
                            <span className="text-[11px] font-semibold text-emerald-600">✓ Fechado</span>
                          )}
                        </div>
                        <p className="font-semibold text-gray-900 text-sm leading-snug">{item.title}</p>
                        {item.imovel_tipo && <p className="text-xs text-green-700 font-medium">🏠 {item.imovel_tipo}</p>}
                        {item.correspondent && <p className="text-xs text-gray-400">{item.correspondent}</p>}
                      </div>
                    </div>
                  ))}

                  {selectedDayVisitas.map(item => (
                    <VisitaCard key={item.id} item={item} properties={properties} onDelete={handleDelete} deleting={deleting === item.id} />
                  ))}

                  {selectedDayRetorno.map(item => (
                    <FollowupReminderCard
                      key={item.id}
                      item={item}
                      onGoToTab={setTab}
                      onSetStatus={handleSetStatus}
                      onDelete={handleDelete}
                      deleting={deleting === item.id}
                      pendingStatus={pendingStatus}
                    />
                  ))}
                </>
              )}

              {!loading && !selectedCalDay && (
                <>
                  {visitaItems.filter(i => normDate(i.next_action_date!) >= todayStr).length > 0 && (
                    <>
                      <div className="flex items-center gap-2 pt-1">
                        <span className="text-sm font-bold text-blue-700">🏠 Visitas agendadas</span>
                        <span className="bg-blue-100 text-blue-700 text-xs font-bold px-2 py-0.5 rounded-full">
                          {visitaItems.filter(i => normDate(i.next_action_date!) >= todayStr).length}
                        </span>
                      </div>
                      {visitaItems
                        .filter(i => normDate(i.next_action_date!) >= todayStr)
                        .map(item => (
                          <VisitaCard key={item.id} item={item} properties={properties} onDelete={handleDelete} deleting={deleting === item.id} />
                        ))}
                    </>
                  )}

                  {followupToday.length === 0 && followupWeek.length === 0 && followupMonth.length === 0 && visitaItems.length === 0 && (
                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center space-y-2">
                      <p className="text-3xl">📅</p>
                      <p className="text-gray-800 text-sm font-bold">Nenhum retorno agendado</p>
                      <p className="text-gray-400 text-xs">Marque 30, 60 ou 90 dias nos cards de Condicionados ou Reprovados para aparecer aqui</p>
                      <button
                        onClick={() => setTab("clientes")}
                        className="mt-2 text-xs font-bold text-blue-600 hover:text-blue-800 transition"
                      >
                        → Ir para Clientes
                      </button>
                    </div>
                  )}

                  {(followupToday.length > 0 || followupWeek.length > 0 || followupMonth.length > 0) && (
                    <div className={`rounded-2xl px-4 py-3 border ${
                      followupToday.length > 0 ? "bg-red-50 border-red-200" : "bg-indigo-50 border-indigo-100"
                    }`}>
                      <div className="flex items-center justify-between">
                        <div>
                          <p className={`text-xs font-bold uppercase tracking-wide ${followupToday.length > 0 ? "text-red-700" : "text-indigo-700"}`}>
                            Retornos agendados
                          </p>
                          <p className={`text-lg font-black ${followupToday.length > 0 ? "text-red-800" : "text-indigo-800"}`}>
                            {followupToday.length > 0
                              ? `${followupToday.length} cliente${followupToday.length !== 1 ? "s" : ""} para hoje`
                              : `${followupWeek.length + followupMonth.length} agendado${followupWeek.length + followupMonth.length !== 1 ? "s" : ""}`}
                          </p>
                        </div>
                        <div className="text-right space-y-0.5">
                          {followupWeek.length > 0 && <p className="text-xs text-indigo-600 font-semibold">📅 {followupWeek.length} esta semana</p>}
                          {followupMonth.length > 0 && <p className="text-xs text-indigo-500 font-semibold">📆 {followupMonth.length} este mês</p>}
                        </div>
                      </div>
                    </div>
                  )}

                  {followupToday.length > 0 && (
                    <>
                      <div className="flex items-center gap-2 pt-1">
                        <span className="text-sm font-bold text-red-700">🔥 Hoje</span>
                        <span className="bg-red-100 text-red-700 text-xs font-bold px-2 py-0.5 rounded-full">{followupToday.length}</span>
                      </div>
                      {followupToday.map(item => (
                        <FollowupReminderCard key={item.id} item={item} onGoToTab={setTab} onSetStatus={handleSetStatus} onDelete={handleDelete} deleting={deleting === item.id} pendingStatus={pendingStatus} />
                      ))}
                    </>
                  )}

                  {followupWeek.length > 0 && (
                    <>
                      <div className="flex items-center gap-2 pt-1">
                        <span className="text-sm font-bold text-indigo-700">📅 Esta semana</span>
                        <span className="bg-indigo-100 text-indigo-700 text-xs font-bold px-2 py-0.5 rounded-full">{followupWeek.length}</span>
                      </div>
                      {followupWeek.map(item => (
                        <FollowupReminderCard key={item.id} item={item} onGoToTab={setTab} onSetStatus={handleSetStatus} onDelete={handleDelete} deleting={deleting === item.id} pendingStatus={pendingStatus} />
                      ))}
                    </>
                  )}

                  {followupMonth.length > 0 && (
                    <>
                      <div className="flex items-center gap-2 pt-1">
                        <span className="text-sm font-bold text-gray-600">📆 Este mês</span>
                        <span className="bg-gray-100 text-gray-600 text-xs font-bold px-2 py-0.5 rounded-full">{followupMonth.length}</span>
                      </div>
                      {followupMonth.map(item => (
                        <FollowupReminderCard key={item.id} item={item} onGoToTab={setTab} onSetStatus={handleSetStatus} onDelete={handleDelete} deleting={deleting === item.id} pendingStatus={pendingStatus} />
                      ))}
                    </>
                  )}

                  {/* Agenda items (contato/negociacao) */}
                  {agendaUrgent.length > 0 && (
                    <>
                      <div className="flex items-center gap-2 pt-1">
                        <span className="text-sm font-bold text-red-700">⚠ Vencidos / Hoje</span>
                        <span className="bg-red-100 text-red-700 text-xs font-bold px-2 py-0.5 rounded-full">{agendaUrgent.length}</span>
                      </div>
                      {agendaUrgent.map(item => (
                        <ItemCard
                          key={item.id}
                          item={item}
                          expanded={expandedId === item.id}
                          editForm={editForm}
                          editSaving={editSaving}
                          deleting={deleting === item.id}
                          pendingStatus={pendingStatus}
                          properties={properties}
                          onStatusCycle={handleStatusCycle}
                          onSetStatus={handleSetStatus}
                          onOpenEdit={openEdit}
                          onCloseEdit={closeEdit}
                          onEditFormChange={setEditForm}
                          onEditSave={handleEditSave}
                          onDelete={handleDelete}
                          onResolve={handleResolve}
                          onUpdateNotes={handleUpdateNotes}
                        />
                      ))}
                    </>
                  )}

                  {agendaUpcoming.length > 0 && (
                    <>
                      <div className="flex items-center gap-2 pt-1">
                        <span className="text-sm font-bold text-indigo-700">📋 Próximos</span>
                        <span className="bg-indigo-100 text-indigo-700 text-xs font-bold px-2 py-0.5 rounded-full">{agendaUpcoming.length}</span>
                      </div>
                      {agendaUpcoming.map(item => (
                        <ItemCard
                          key={item.id}
                          item={item}
                          expanded={expandedId === item.id}
                          editForm={editForm}
                          editSaving={editSaving}
                          deleting={deleting === item.id}
                          pendingStatus={pendingStatus}
                          properties={properties}
                          onStatusCycle={handleStatusCycle}
                          onSetStatus={handleSetStatus}
                          onOpenEdit={openEdit}
                          onCloseEdit={closeEdit}
                          onEditFormChange={setEditForm}
                          onEditSave={handleEditSave}
                          onDelete={handleDelete}
                          onResolve={handleResolve}
                          onUpdateNotes={handleUpdateNotes}
                        />
                      ))}
                    </>
                  )}
                </>
              )}
            </>
          )}

          {/* ════ TAB: CONDICIONADOS ════ */}
          {tab === "condicionados" && (
            <>
              <div className="flex items-center justify-between pt-1">
                <p className="text-xs font-bold text-orange-600 uppercase tracking-widest">🟠 Em análise · {condicionadoItems.length}</p>
                <p className="text-xs text-gray-400">Clientes condicionados</p>
              </div>
              {loading && <div className="text-center py-8 text-gray-400 text-sm">Carregando...</div>}
              {!loading && condicionadoItems.length === 0 && (
                <div className="bg-white rounded-2xl border border-orange-100 shadow-sm p-8 text-center space-y-2">
                  <p className="text-3xl">🟠</p>
                  <p className="text-gray-800 text-sm font-bold">Nenhum cliente condicionado</p>
                  <p className="text-gray-400 text-xs">Clientes condicionados aparecem aqui quando você avança o status na Agenda</p>
                </div>
              )}
              {condicionadoItems.map(item => (
                <CondicionalCard
                  key={item.id}
                  item={item}
                  deleting={deleting === item.id}
                  pendingStatus={pendingStatus}
                  onFlagToggle={handleFlagToggle}
                  onQuickSchedule={handleQuickSchedule}
                  onSetStatus={handleSetStatus}
                  onUpdateNotes={handleUpdateNotes}
                  onDelete={handleDelete}
                />
              ))}
            </>
          )}

          {/* ════ TAB: REPROVADOS ════ */}
          {tab === "reprovados" && (
            <>
              <div className="flex items-center justify-between pt-1">
                <p className="text-xs font-bold text-red-600 uppercase tracking-widest">🔴 Reprovados · {reprovadoItems.length}</p>
                <p className="text-xs text-gray-400">Tentativa futura</p>
              </div>
              {loading && <div className="text-center py-8 text-gray-400 text-sm">Carregando...</div>}
              {!loading && reprovadoItems.length === 0 && (
                <div className="bg-white rounded-2xl border border-red-100 shadow-sm p-8 text-center space-y-2">
                  <p className="text-3xl">🔴</p>
                  <p className="text-gray-800 text-sm font-bold">Nenhum cliente reprovado</p>
                  <p className="text-gray-400 text-xs">Clientes reprovados aparecem aqui quando você avança o status na Agenda</p>
                </div>
              )}
              {reprovadoItems.map(item => (
                <CondicionalCard
                  key={item.id}
                  item={item}
                  deleting={deleting === item.id}
                  pendingStatus={pendingStatus}
                  onFlagToggle={handleFlagToggle}
                  onQuickSchedule={handleQuickSchedule}
                  onSetStatus={handleSetStatus}
                  onUpdateNotes={handleUpdateNotes}
                  onDelete={handleDelete}
                />
              ))}
            </>
          )}

          {/* ════ TAB: APROVADOS ════ */}
          {tab === "aprovados" && (
            <>
              {!loading && aprovadoActive.length > 0 && (() => {
                const totalAprovado  = aprovadoActive.reduce((s, i) => s + (parseFloat(i.approved_value   ?? "0") || 0), 0);
                const totalNegociado = aprovadoActive.reduce((s, i) => s + (parseFloat(i.negotiated_value ?? "0") || 0), 0);
                const fmtBRL = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
                return (
                  <div className="bg-green-50 border border-green-200 rounded-2xl px-4 py-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-green-800 uppercase tracking-wide">Em fechamento</p>
                        <p className="text-lg font-black text-green-700">{aprovadoActive.length} negócio{aprovadoActive.length !== 1 ? "s" : ""}</p>
                      </div>
                      {totalAprovado > 0 && (
                        <div className="text-right">
                          <p className="text-[10px] text-green-600 font-semibold uppercase tracking-wide">Total aprovado</p>
                          <p className="text-sm font-bold text-green-800">{fmtBRL(totalAprovado)}</p>
                        </div>
                      )}
                    </div>
                    {totalNegociado > 0 && (
                      <div className="flex items-center justify-between border-t border-green-200 pt-2">
                        <p className="text-[10px] text-green-600 font-semibold uppercase tracking-wide">Total em negociação</p>
                        <p className="text-xs font-bold text-green-700">{fmtBRL(totalNegociado)}</p>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="flex items-center justify-between pt-1">
                <p className="text-xs font-bold text-green-700 uppercase tracking-widest">🟢 Aprovados · {aprovadoActive.length}</p>
                <p className="text-xs text-gray-400">Em fechamento</p>
              </div>

              {loading && <div className="text-center py-8 text-gray-400 text-sm">Carregando...</div>}

              {!loading && aprovadoActive.length === 0 && (
                <div className="bg-white rounded-2xl border border-green-100 shadow-sm p-8 text-center space-y-2">
                  <p className="text-3xl">🟢</p>
                  <p className="text-gray-800 text-sm font-bold">Nenhum negócio aprovado ainda</p>
                  <p className="text-gray-400 text-xs">Negócios aprovados aparecem aqui quando você avança o status</p>
                </div>
              )}

              {aprovadoActive.map(item => (
                <AprovadoCard
                  key={item.id}
                  item={item}
                  deleting={deleting === item.id}
                  pendingStatus={pendingStatus}
                  properties={properties}
                  onStatusChange={i => handleSetStatus(i, i.status === "aprovado" ? "fechado" : "aprovado")}
                  onSetStatus={handleSetStatus}
                  onSaveFinancials={handleSaveFinancials}
                  onUpdateNotes={handleUpdateNotes}
                  onUpdateVisitDate={handleUpdateVisitDate}
                  onDelete={handleDelete}
                />
              ))}

              {!loading && aprovadoFechado.length > 0 && (
                <>
                  <p className="text-xs font-bold text-emerald-700 uppercase tracking-widest pt-3 px-1">✅ Fechados · {aprovadoFechado.length}</p>
                  {aprovadoFechado.map(item => (
                    <AprovadoCard
                      key={item.id}
                      item={item}
                      deleting={deleting === item.id}
                      pendingStatus={pendingStatus}
                      properties={properties}
                      onStatusChange={i => handleSetStatus(i, i.status === "aprovado" ? "fechado" : "aprovado")}
                      onSetStatus={handleSetStatus}
                      onSaveFinancials={handleSaveFinancials}
                      onUpdateNotes={handleUpdateNotes}
                      onUpdateVisitDate={handleUpdateVisitDate}
                      onDelete={handleDelete}
                    />
                  ))}
                </>
              )}
            </>
          )}

        </main>
        <BottomNav />
      </div>
    </div>
  );
}
