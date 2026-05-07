import { useState, useEffect, useRef } from "react";
import { useParams, useLocation } from "wouter";
import { useAuth } from "@/context/useAuth";
import { toast } from "sonner";
import { api } from "@/lib/api";
import SectorAutocomplete from "@/components/SectorAutocomplete";
import ConfirmModal from "@/components/ConfirmModal";

interface Property {
  id: string;
  title: string;
  price?: number | null;
  city: string;
  sector?: string;
  phone: string;
  owner_name?: string;
  rooms?: number;
  property_type?: string;
  condition?: string;
  status?: string;
  notes?: string;
  owner_id: string;
}

interface Unit {
  id: string;
  property_id: string;
  label: string;
  status: "available" | "reserved" | "sold";
  rooms?: number | null;
}

const UNIT_STATUS_LABELS: Record<string, string> = {
  available: "Disponível",
  reserved:  "Reservado",
  sold:      "Vendido",
};

export default function EditProperty() {
  const { user, loading: authLoading } = useAuth();
  const { id } = useParams<{ id: string }>();
  const [, navigate] = useLocation();

  const [property, setProperty] = useState<Property | null>(null);

  const [title, setTitle] = useState("");
  const [city, setCity] = useState("");
  const [sector, setSector] = useState("");
  const [phone, setPhone] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [propertyType, setPropertyType] = useState("");
  const [condition, setCondition] = useState("");
  const [status, setStatus] = useState("");
  const [price, setPrice] = useState("");
  const [notes, setNotes] = useState("");

  const [units, setUnits] = useState<Unit[]>([]);
  const [addingUnit, setAddingUnit] = useState(false);
  const [savingUnits, setSavingUnits] = useState<Record<string, boolean>>({});

  const [quantidade, setQuantidade] = useState("1");
  const [quartosPorUnidade, setQuartosPorUnidade] = useState("2");
  const [towers, setTowers] = useState([{ name: "A", floors: 1, unitsPerFloor: 4 }]);
  const [genClear, setGenClear] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [showConfirmGenerate, setShowConfirmGenerate] = useState(false);
  const [pendingGenerateTotal, setPendingGenerateTotal] = useState(0);

  const [confirmDeleteUnitId, setConfirmDeleteUnitId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const labelRefs = useRef<Record<string, string>>({});

  useEffect(() => {
    if (!id) return;
    api.getProperty(id)
      .then((p: Property) => {
        setProperty(p);
        setTitle(p.title);
        setCity(p.city || "Águas Lindas");
        setSector(p.sector ?? "");
        setPrice(p.price ? String(p.price) : "");
        setPropertyType(p.property_type ?? "");
        setCondition(p.condition ?? "");
        setStatus(p.status ?? "");
        setNotes(p.notes ?? "");
      })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));

    api.getUnits(id)
      .then((u: Unit[]) => {
        setUnits(u);
        u.forEach(unit => { labelRefs.current[unit.id] = unit.label; });
      })
      .catch(() => {});
  }, [id]);

  useEffect(() => {
    if (!authLoading && user && property) {
      setPhone(prev => prev || property.phone || user.phone || "");
      setOwnerName(prev => prev || property.owner_name || user.name || "");
    }
  }, [authLoading, user, property]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    if (!propertyType || !condition || !status) {
      setError("Tipo, condição e status da obra são obrigatórios.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await api.updateProperty(id, {
        title, city, phone,
        price: price ? Number(price) : undefined,
        sector: sector || undefined,
        property_type: propertyType || undefined,
        condition: condition || undefined,
        status: status || undefined,
        notes: notes || undefined,
      });
      navigate(`/properties/${id}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const addTower = () => setTowers(prev => [
    ...prev,
    { name: String.fromCharCode(65 + prev.length), floors: 1, unitsPerFloor: 4 },
  ]);

  const updateTower = (index: number, field: "name" | "floors" | "unitsPerFloor", value: string) =>
    setTowers(prev => prev.map((t, i) =>
      i === index ? { ...t, [field]: field === "name" ? value : Number(value) } : t
    ));

  const removeTower = (index: number) =>
    setTowers(prev => prev.filter((_, i) => i !== index));

  const handleGenerateConfirmed = async () => {
    setShowConfirmGenerate(false);
    setGenerating(true);
    const id2 = id;
    if (!id2) return;
    const type = property?.property_type;
    const created: Unit[] = [];
    try {
      if (genClear && units.length > 0) {
        await api.deleteAllUnits(id2);
        setUnits([]);
        labelRefs.current = {};
      }
      if (type === "house" || type === "duplex") {
        const count = Number(quantidade) || 0;
        const roomsNum = Number(quartosPorUnidade) || 2;
        const typeName = type === "house" ? "Casa" : "Duplex";
        for (let i = 1; i <= count; i++) {
          const unit = await api.createUnit(id2, { label: `${typeName} ${i}`, status: "available", rooms: roomsNum }) as Unit;
          labelRefs.current[unit.id] = unit.label;
          created.push(unit);
        }
      } else {
        for (const tower of towers) {
          for (let f = 1; f <= tower.floors; f++) {
            for (let u = 1; u <= tower.unitsPerFloor; u++) {
              const label = `${tower.name}${f}${u.toString().padStart(2, "0")}`;
              const unit = await api.createUnit(id2, { label, status: "available", rooms: 2 }) as Unit;
              labelRefs.current[unit.id] = unit.label;
              created.push(unit);
            }
          }
        }
      }
      setUnits(prev => [...prev, ...created]);
    } catch (err: any) {
      toast.error(err.message || "Erro ao gerar unidades");
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerate = async () => {
    if (!id) return;
    const type = property?.property_type;

    let total = 0;
    if (type === "house" || type === "duplex") {
      total = Number(quantidade) || 0;
    } else {
      total = towers.reduce((sum, t) => sum + t.floors * t.unitsPerFloor, 0);
    }

    if (units.length > 0 && !genClear) {
      setPendingGenerateTotal(total);
      setShowConfirmGenerate(true);
      return;
    }

    void handleGenerateConfirmed();
  };

  const handleAddUnit = async () => {
    if (!id) return;
    setAddingUnit(true);
    try {
      const unit = await api.createUnit(id, { label: "Nova unidade", status: "available", rooms: 2 }) as Unit;
      labelRefs.current[unit.id] = unit.label;
      setUnits(prev => [...prev, unit]);
    } catch (err: any) {
      toast.error(err.message || "Erro ao adicionar unidade");
    } finally {
      setAddingUnit(false);
    }
  };

  const handleUnitLabelChange = (unitId: string, value: string) => {
    labelRefs.current[unitId] = value;
    setUnits(prev => prev.map(u => u.id === unitId ? { ...u, label: value } : u));
  };

  const handleUnitLabelBlur = async (unit: Unit) => {
    const label = labelRefs.current[unit.id] ?? unit.label;
    if (!label.trim()) return;
    setSavingUnits(prev => ({ ...prev, [unit.id]: true }));
    try {
      await api.updateUnit(unit.id, { label, status: unit.status, rooms: unit.rooms ?? undefined });
    } catch (err: any) {
      toast.error(err.message || "Erro ao salvar nome da unidade");
    } finally {
      setSavingUnits(prev => ({ ...prev, [unit.id]: false }));
    }
  };

  const handleUnitRoomsBlur = async (unit: Unit, value: string) => {
    const rooms = value !== "" ? Number(value) : undefined;
    setSavingUnits(prev => ({ ...prev, [unit.id]: true }));
    try {
      await api.updateUnit(unit.id, { rooms });
    } catch (err: any) {
      toast.error(err.message || "Erro ao salvar quartos");
    } finally {
      setSavingUnits(prev => ({ ...prev, [unit.id]: false }));
    }
  };

  const handleUnitStatusChange = async (unit: Unit, newStatus: string) => {
    setUnits(prev => prev.map(u => u.id === unit.id ? { ...u, status: newStatus as Unit["status"] } : u));
    setSavingUnits(prev => ({ ...prev, [unit.id]: true }));
    try {
      await api.updateUnit(unit.id, { label: unit.label, status: newStatus });
    } catch (err: any) {
      setUnits(prev => prev.map(u => u.id === unit.id ? { ...u, status: unit.status } : u));
      toast.error(err.message || "Erro ao atualizar status da unidade");
    } finally {
      setSavingUnits(prev => ({ ...prev, [unit.id]: false }));
    }
  };

  const handleDeleteUnit = (unitId: string) => {
    setConfirmDeleteUnitId(unitId);
  };

  const confirmDeleteUnit = async () => {
    if (!confirmDeleteUnitId) return;
    const unitId = confirmDeleteUnitId;
    setConfirmDeleteUnitId(null);
    try {
      await api.deleteUnit(unitId);
      setUnits(prev => prev.filter(u => u.id !== unitId));
      delete labelRefs.current[unitId];
    } catch (err: any) {
      toast.error(err.message || "Erro ao remover unidade");
    }
  };

  const inputCls = "w-full bg-gray-100 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";
  const labelCls = "block text-sm font-medium text-gray-700 mb-1.5";
  const sectionTitle = "text-xs font-bold text-gray-500 uppercase tracking-wider mb-3";
  const card = "bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-4";

  return (
    <div className="min-h-screen bg-gray-50 flex justify-center">
      <ConfirmModal
        open={showConfirmGenerate}
        title="Gerar unidades"
        message={`Isso vai adicionar ${pendingGenerateTotal} novas unidades às ${units.length} existentes. Deseja continuar?`}
        confirmLabel="Continuar"
        onConfirm={handleGenerateConfirmed}
        onCancel={() => setShowConfirmGenerate(false)}
      />
      <ConfirmModal
        open={!!confirmDeleteUnitId}
        title="Remover unidade"
        message="Tem certeza que deseja remover esta unidade? Esta ação não pode ser desfeita."
        confirmLabel="Remover"
        destructive
        onConfirm={confirmDeleteUnit}
        onCancel={() => setConfirmDeleteUnitId(null)}
      />
      <div className="w-full max-w-md">
      <header className="bg-white sticky top-0 z-10 border-b border-gray-100 px-4 py-3 flex items-center gap-3">
        <button onClick={() => navigate(`/properties/${id}`)} className="text-gray-400 hover:text-gray-600 transition active:scale-95 p-1">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <h1 className="text-lg font-bold text-gray-900">Editar Imóvel</h1>
      </header>

      <main className="px-4 py-4">
        {loading && <div className="text-center py-12 text-gray-400 text-sm">Carregando...</div>}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mb-4 text-sm">{error}</div>
        )}

        {!loading && (
          <form onSubmit={handleSubmit} className="space-y-4">

            <div className={card}>
              <h2 className={sectionTitle}>Informações do imóvel</h2>
              <div>
                <label className={labelCls}>Título *</label>
                <input type="text" value={title} onChange={e => setTitle(e.target.value)} required className={inputCls} placeholder="Ex: Apartamento com 3 quartos" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Cidade *</label>
                  <input type="text" value={city} onChange={e => setCity(e.target.value)} required className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Setor</label>
                  <SectorAutocomplete value={sector} onChange={setSector} placeholder="Ex: Centro" className={inputCls} />
                </div>
              </div>
              <div>
                <label className={labelCls}>Tipo *</label>
                <select value={propertyType} onChange={e => setPropertyType(e.target.value)} required className={inputCls}>
                  <option value="">Selecione...</option>
                  <option value="apartment">Apartamento</option>
                  <option value="house">Casa</option>
                  <option value="duplex">Duplex</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Condição *</label>
                  <select value={condition} onChange={e => setCondition(e.target.value)} required className={inputCls}>
                    <option value="">Selecione...</option>
                    <option value="new">Novo</option>
                    <option value="used">Usado</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Status da Obra *</label>
                  <select value={status} onChange={e => setStatus(e.target.value)} required className={inputCls}>
                    <option value="">Selecione...</option>
                    <option value="ready">Imóvel pronto</option>
                    <option value="laudo">Aguardando laudo</option>
                    <option value="plan">Na planta</option>
                    <option value="building">Construindo</option>
                  </select>
                </div>
              </div>
              <div>
                <label className={labelCls}>Preço (R$)</label>
                <input type="number" value={price} onChange={e => setPrice(e.target.value)} min="0" className={inputCls} placeholder="Opcional" />
              </div>
            </div>

            <div className={card}>
              <h2 className={sectionTitle}>Contato</h2>
              <div>
                <label className={labelCls}>Nome do construtor</label>
                <input type="text" value={ownerName} onChange={e => setOwnerName(e.target.value)} className={inputCls} placeholder="Nome do construtor" />
              </div>
              <div>
                <label className={labelCls}>Telefone *</label>
                <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} required className={inputCls} placeholder="+55 61 99999-9999" />
              </div>
            </div>

            <div className={card}>
              <div className="flex items-center justify-between">
                <h2 className={sectionTitle} style={{ marginBottom: 0 }}>Unidades</h2>
                <button
                  type="button"
                  onClick={handleAddUnit}
                  disabled={addingUnit || generating}
                  className="text-sm text-blue-600 font-semibold disabled:opacity-50 active:scale-95 transition"
                >
                  {addingUnit ? "Adicionando..." : "+ Adicionar"}
                </button>
              </div>

              {(() => {
                const type = property?.property_type;
                if (type === "house" || type === "duplex") {
                  return (
                    <div className="mb-4 bg-gray-50 border border-gray-200 rounded p-4 space-y-3">
                      <h3 className="text-sm font-semibold text-gray-700">Gerar unidades</h3>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className={labelCls}>Quantidade</label>
                          <input type="number" value={quantidade} onChange={e => setQuantidade(e.target.value)} min="1" className={inputCls} />
                        </div>
                        <div>
                          <label className={labelCls}>Quartos</label>
                          <input type="number" value={quartosPorUnidade} onChange={e => setQuartosPorUnidade(e.target.value)} min="1" className={inputCls} />
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <button type="button" onClick={handleGenerate} disabled={generating || addingUnit}
                          className="px-4 py-1.5 bg-blue-600 text-white text-sm font-medium rounded hover:bg-blue-700 disabled:opacity-50">
                          {generating ? "Gerando..." : "Gerar unidades"}
                        </button>
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <input type="checkbox" checked={genClear} onChange={e => setGenClear(e.target.checked)} className="rounded border-gray-300 text-blue-600" />
                          <span className="text-xs text-gray-500">Limpar antes de gerar</span>
                        </label>
                      </div>
                    </div>
                  );
                }
                if (type === "apartment") {
                  return (
                    <div className="mb-4 bg-gray-50 border border-gray-200 rounded p-4 space-y-3">
                      <h3 className="text-sm font-semibold text-gray-700">Gerar unidades por torre</h3>
                      {towers.map((tower, index) => (
                        <div key={index} className="bg-white border border-gray-200 rounded-xl p-3 space-y-2">
                          <div className="flex items-center justify-between">
                            <p className="text-sm font-semibold text-gray-700">Torre {tower.name}</p>
                            {towers.length > 1 && (
                              <button type="button" onClick={() => removeTower(index)}
                                className="text-xs text-red-400 hover:text-red-600 transition">
                                Remover
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            <div>
                              <label className={labelCls}>Nome</label>
                              <input type="text" value={tower.name} onChange={e => updateTower(index, "name", e.target.value)} className={inputCls} />
                            </div>
                            <div>
                              <label className={labelCls}>Pavimentos</label>
                              <input type="number" min="1" value={tower.floors} onChange={e => updateTower(index, "floors", e.target.value)} className={inputCls} />
                            </div>
                            <div>
                              <label className={labelCls}>Unid./andar</label>
                              <input type="number" min="1" value={tower.unitsPerFloor} onChange={e => updateTower(index, "unitsPerFloor", e.target.value)} className={inputCls} />
                            </div>
                          </div>
                        </div>
                      ))}
                      <button type="button" onClick={addTower}
                        className="w-full py-2 text-sm text-blue-600 border border-blue-200 rounded-xl hover:bg-blue-50 transition active:scale-95">
                        + Adicionar torre
                      </button>
                      <p className="text-xs text-gray-400">Ex: A101, A102… B201…</p>
                      <div className="flex items-center gap-3 pt-1">
                        <button type="button" onClick={handleGenerate} disabled={generating || addingUnit}
                          className="px-4 py-1.5 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 active:scale-95 transition">
                          {generating ? "Gerando..." : "Gerar unidades"}
                        </button>
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <input type="checkbox" checked={genClear} onChange={e => setGenClear(e.target.checked)} className="rounded border-gray-300 text-blue-600" />
                          <span className="text-xs text-gray-500">Limpar antes de gerar</span>
                        </label>
                      </div>
                    </div>
                  );
                }
                return null;
              })()}

              {units.length === 0 && (
                <p className="text-sm text-gray-400 italic">Nenhuma unidade cadastrada.</p>
              )}

              <div className="space-y-2">
                {(units ?? []).map(unit => (
                  <div key={unit.id} className="flex items-center gap-2 py-1 border-b border-gray-50 last:border-0">
                    <input
                      type="text"
                      value={unit.label}
                      onChange={e => handleUnitLabelChange(unit.id, e.target.value)}
                      onBlur={() => handleUnitLabelBlur(unit)}
                      placeholder="Ex: A101"
                      className="bg-gray-100 border border-gray-200 rounded-lg px-3 py-2 text-sm flex-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <input
                      type="number"
                      value={unit.rooms ?? 2}
                      onChange={e => setUnits(prev => prev.map(u => u.id === unit.id ? { ...u, rooms: e.target.value !== "" ? Number(e.target.value) : null } : u))}
                      onBlur={e => handleUnitRoomsBlur(unit, e.target.value)}
                      min="0"
                      placeholder="Qtos"
                      className="bg-gray-100 border border-gray-200 rounded-lg px-2 py-2 text-sm w-14 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <select
                      value={unit.status}
                      onChange={e => handleUnitStatusChange(unit, e.target.value)}
                      disabled={savingUnits[unit.id]}
                      className="bg-gray-100 border border-gray-200 rounded-lg px-2 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
                    >
                      {Object.entries(UNIT_STATUS_LABELS).map(([val, lbl]) => (
                        <option key={val} value={val}>{lbl}</option>
                      ))}
                    </select>
                    {savingUnits[unit.id] && <span className="text-xs text-gray-400">...</span>}
                    <button
                      type="button"
                      onClick={() => handleDeleteUnit(unit.id)}
                      disabled={savingUnits[unit.id]}
                      className="text-gray-300 hover:text-red-500 text-xl leading-none px-1 transition active:scale-95 disabled:opacity-40"
                      title="Remover unidade"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className={card}>
              <h2 className={sectionTitle}>Observações</h2>
              <textarea
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Notas internas visíveis apenas para corretores..."
                rows={3}
                className={inputCls}
              />
            </div>

            <div className="space-y-2 pb-6">
              <button type="submit" disabled={saving}
                className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold active:scale-95 transition disabled:opacity-50">
                {saving ? "Salvando..." : "Salvar alterações"}
              </button>
              <button type="button" onClick={() => navigate(`/properties/${id}`)}
                className="w-full bg-gray-100 text-gray-700 py-3 rounded-xl font-medium active:scale-95 transition">
                Cancelar
              </button>
            </div>

          </form>
        )}
      </main>
      </div>
    </div>
  );
}
