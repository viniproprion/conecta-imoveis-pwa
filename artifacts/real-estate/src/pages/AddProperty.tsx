import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { z } from "zod";
import { useAuth } from "@/context/useAuth";
import { api } from "@/lib/api";
import SectorAutocomplete from "@/components/SectorAutocomplete";

// ── Types ────────────────────────────────────────────────────────────────────

type UnitStatus = "available" | "reserved" | "sold";

interface UnitOverride {
  label: string;
  rooms: number;
  status: UnitStatus;
}

interface Tower {
  name: string;
  floors: number;
  unitsPerFloor: number;
  defaultRooms: number;
  defaultStatus: UnitStatus;
  units: UnitOverride[];
  expanded: boolean;
}

// ── Zod schemas ───────────────────────────────────────────────────────────────

const baseSchema = z.object({
  title:        z.string().min(1, "Título é obrigatório"),
  city:         z.string().min(1, "Cidade é obrigatória"),
  phone:        z.string().min(1, "Telefone é obrigatório"),
  propertyType: z.string().min(1, "Tipo é obrigatório"),
  condition:    z.string().min(1, "Condição é obrigatória"),
  status:       z.string().min(1, "Status da obra é obrigatório"),
});

const towerSchema = z.object({
  name:          z.string().min(1, "Nome da torre é obrigatório"),
  floors:        z.number().min(1, "Mínimo 1 pavimento"),
  unitsPerFloor: z.number().min(1, "Mínimo 1 unidade por andar"),
});

// ── Helpers ───────────────────────────────────────────────────────────────────

const STATUS_OPTIONS: { value: UnitStatus; label: string; color: string }[] = [
  { value: "available", label: "Disponível", color: "bg-green-100 text-green-700" },
  { value: "reserved",  label: "Reservado",  color: "bg-yellow-100 text-yellow-700" },
  { value: "sold",      label: "Vendido",    color: "bg-red-100 text-red-700" },
];

function statusColor(s: UnitStatus) {
  return STATUS_OPTIONS.find(o => o.value === s)?.color ?? "";
}

function statusLabel(s: UnitStatus) {
  return STATUS_OPTIONS.find(o => o.value === s)?.label ?? s;
}

function makeTowerUnits(tower: Tower): UnitOverride[] {
  const result: UnitOverride[] = [];
  for (let f = 1; f <= tower.floors; f++) {
    for (let u = 1; u <= tower.unitsPerFloor; u++) {
      const label = `${tower.name}${f}${u.toString().padStart(2, "0")}`;
      const existing = tower.units.find(x => x.label === label);
      result.push(existing ?? { label, rooms: tower.defaultRooms, status: tower.defaultStatus });
    }
  }
  return result;
}

function syncHouseUnits(
  prev: UnitOverride[],
  newCount: number,
  typeName: string,
  defaultRooms: number,
  defaultStatus: UnitStatus,
): UnitOverride[] {
  const next: UnitOverride[] = [];
  for (let i = 1; i <= newCount; i++) {
    next.push(prev[i - 1] ?? { label: `${typeName} ${i}`, rooms: defaultRooms, status: defaultStatus });
  }
  return next;
}

// ── Sub-components ────────────────────────────────────────────────────────────

interface UnitRowProps {
  unit: UnitOverride;
  onChange: (u: UnitOverride) => void;
}

function UnitRow({ unit, onChange }: UnitRowProps) {
  const miniInp = "bg-gray-100 border border-gray-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-500";
  return (
    <div className="grid grid-cols-[1fr_52px_108px] gap-1.5 items-center py-1.5 border-b border-gray-100 last:border-0">
      <span className="text-xs text-gray-700 font-medium truncate pl-0.5">{unit.label}</span>
      <input
        type="number" min="0" value={unit.rooms}
        onChange={e => onChange({ ...unit, rooms: Math.max(0, Number(e.target.value)) })}
        className={`${miniInp} w-full px-2 py-1.5 text-center`}
        title="Quartos"
      />
      <select
        value={unit.status}
        onChange={e => onChange({ ...unit, status: e.target.value as UnitStatus })}
        className={`${miniInp} w-full px-1.5 py-1.5`}
      >
        {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function AddProperty() {
  const { user } = useAuth();
  const [, navigate] = useLocation();

  // Property fields
  const [title, setTitle]             = useState("");
  const [price, setPrice]             = useState("");
  const [city, setCity]               = useState("Águas Lindas");
  const [phone, setPhone]             = useState("");
  const [ownerName, setOwnerName]     = useState("");
  const [sector, setSector]           = useState("");
  const [propertyType, setPropertyType] = useState("");
  const [condition, setCondition]     = useState("");
  const [status, setStatus]           = useState("");
  const [saleStatus, setSaleStatus]   = useState("");
  const [rooms, setRooms]             = useState("");
  const [hasBalcony, setHasBalcony]   = useState(false);
  const [notes, setNotes]             = useState("");

  // House / duplex: individual units
  const [houseCount, setHouseCount]             = useState(1);
  const [houseDefaultRooms, setHouseDefaultRooms] = useState(2);
  const [houseDefaultStatus, setHouseDefaultStatus] = useState<UnitStatus>("available");
  const [houseUnits, setHouseUnits]             = useState<UnitOverride[]>([
    { label: "Casa 1", rooms: 2, status: "available" },
  ]);

  // Apartment towers with individual units
  const [towers, setTowers] = useState<Tower[]>([
    {
      name: "A", floors: 1, unitsPerFloor: 4,
      defaultRooms: 2, defaultStatus: "available",
      units: [
        { label: "A101", rooms: 2, status: "available" },
        { label: "A102", rooms: 2, status: "available" },
        { label: "A103", rooms: 2, status: "available" },
        { label: "A104", rooms: 2, status: "available" },
      ],
      expanded: false,
    },
  ]);

  const [saving, setSaving]   = useState(false);
  const [saved, setSaved]     = useState(false);
  const [error, setError]     = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (user) {
      setPhone(prev => prev || user.phone || "");
      setOwnerName(prev => prev || user.name || "");
    }
  }, [user]);

  // ── Property type reset ────────────────────────────────────────────────────

  const handlePropertyTypeChange = (newType: string) => {
    setPropertyType(newType);
    if (newType === "house" || newType === "duplex") {
      const typeName = newType === "house" ? "Casa" : "Duplex";
      setHouseCount(1);
      setHouseUnits([{ label: `${typeName} 1`, rooms: houseDefaultRooms, status: "available" }]);
    }
  };

  // ── House unit helpers ────────────────────────────────────────────────────

  const handleHouseCountChange = (n: number) => {
    const count = Math.max(1, n);
    setHouseCount(count);
    const typeName = propertyType === "house" ? "Casa" : "Duplex";
    if (count === 1) {
      setHouseUnits([{ label: `${typeName} 1`, rooms: houseDefaultRooms, status: "available" }]);
    } else {
      setHouseUnits(prev => syncHouseUnits(prev, count, typeName, houseDefaultRooms, houseDefaultStatus));
    }
  };

  const applyDefaultsToAll = () => {
    setHouseUnits(prev =>
      prev.map(u => ({ ...u, rooms: houseDefaultRooms, status: houseDefaultStatus })),
    );
  };

  const updateHouseUnit = (index: number, u: UnitOverride) =>
    setHouseUnits(prev => prev.map((x, i) => (i === index ? u : x)));

  // ── Tower helpers ─────────────────────────────────────────────────────────

  const addTower = () => {
    const name = String.fromCharCode(65 + towers.length);
    const tower: Tower = {
      name, floors: 1, unitsPerFloor: 4,
      defaultRooms: 2, defaultStatus: "available",
      units: [], expanded: false,
    };
    setTowers(prev => [...prev, { ...tower, units: makeTowerUnits(tower) }]);
  };

  const removeTower = (index: number) =>
    setTowers(prev => prev.filter((_, i) => i !== index));

  const updateTowerField = (
    index: number,
    field: keyof Omit<Tower, "units" | "expanded">,
    raw: string,
  ) => {
    setTowers(prev =>
      prev.map((t, i) => {
        if (i !== index) return t;
        const updated: Tower = {
          ...t,
          [field]: field === "name" || field === "defaultStatus" ? raw : Number(raw),
        };
        return { ...updated, units: makeTowerUnits(updated) };
      }),
    );
  };

  const toggleTowerExpanded = (index: number) =>
    setTowers(prev =>
      prev.map((t, i) => (i === index ? { ...t, expanded: !t.expanded } : t)),
    );

  const updateTowerUnit = (towerIdx: number, unitIdx: number, u: UnitOverride) =>
    setTowers(prev =>
      prev.map((t, i) =>
        i === towerIdx
          ? { ...t, units: t.units.map((x, j) => (j === unitIdx ? u : x)) }
          : t,
      ),
    );

  const applyDefaultsToTower = (towerIdx: number) =>
    setTowers(prev =>
      prev.map((t, i) =>
        i !== towerIdx
          ? t
          : {
              ...t,
              units: t.units.map(u => ({
                ...u,
                rooms: t.defaultRooms,
                status: t.defaultStatus,
              })),
            },
      ),
    );

  // ── Validation ─────────────────────────────────────────────────────────────

  function validate(): boolean {
    const errs: Record<string, string> = {};

    const base = baseSchema.safeParse({ title, city, phone, propertyType, condition, status });
    if (!base.success) {
      base.error.errors.forEach(e => { errs[e.path[0] as string] = e.message; });
    }

    if (propertyType === "house" || propertyType === "duplex") {
      if (houseUnits.length === 0) errs["houseCount"] = "Adicione pelo menos 1 unidade";
    }

    if (propertyType === "apartment") {
      towers.forEach((t, i) => {
        const res = towerSchema.safeParse({ name: t.name, floors: t.floors, unitsPerFloor: t.unitsPerFloor });
        if (!res.success) {
          res.error.errors.forEach(e => { errs[`tower_${i}_${e.path[0]}`] = e.message; });
        }
      });
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  // ── Submit ─────────────────────────────────────────────────────────────────

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!validate()) {
      setError("Corrija os campos em vermelho antes de continuar.");
      return;
    }

    setSaving(true);
    try {
      const property = await api.createProperty({
        title,
        price:         price ? Number(price) : undefined,
        city,
        phone,
        owner_name:    ownerName || undefined,
        sector:        sector || undefined,
        property_type: propertyType || undefined,
        condition:     condition || undefined,
        status:        status || undefined,
        sale_status:   saleStatus || undefined,
        rooms:         rooms ? Number(rooms) : undefined,
        has_balcony:   hasBalcony,
        notes:         notes || undefined,
      }) as { id: string };

      if (propertyType === "house" || propertyType === "duplex") {
        for (const unit of houseUnits) {
          try {
            await api.createUnit(property.id, { label: unit.label, status: unit.status, rooms: unit.rooms });
          } catch { /* non-blocking */ }
        }
      } else if (propertyType === "apartment") {
        for (const tower of towers) {
          for (const unit of tower.units) {
            try {
              await api.createUnit(property.id, { label: unit.label, status: unit.status, rooms: unit.rooms });
            } catch { /* non-blocking */ }
          }
        }
      }

      setSaved(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao salvar imóvel.");
    } finally {
      setSaving(false);
    }
  };

  // ── Guard ──────────────────────────────────────────────────────────────────

  if (!user) return null;

  if (user.role !== "owner") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-gray-600">Apenas construtores podem adicionar imóveis.</p>
      </div>
    );
  }

  if (saved) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 w-full max-w-sm text-center space-y-5">
          <div className="w-16 h-16 bg-blue-100 rounded-2xl flex items-center justify-center mx-auto">
            <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <div>
            <p className="text-lg font-bold text-gray-900">Imóvel cadastrado!</p>
            <p className="text-sm text-gray-500 mt-1">Já está visível para os corretores da região.</p>
          </div>
          <button
            onClick={() => navigate("/properties?success=1")}
            className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold active:scale-95 transition"
          >
            Ver meus imóveis →
          </button>
        </div>
      </div>
    );
  }

  // ── Style tokens ───────────────────────────────────────────────────────────

  const inp  = "w-full bg-gray-100 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";
  const inpE = "w-full bg-red-50 border border-red-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-red-400";
  const lbl  = "block text-xs font-medium text-gray-600 mb-1";
  const card = "bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-4";
  const sectionTitle = "text-xs font-bold text-gray-500 uppercase tracking-wider mb-3";

  const field = (key: string) => ({
    inputClass: fieldErrors[key] ? inpE : inp,
    error: fieldErrors[key],
  });

  const totalAptUnits = towers.reduce((sum, t) => sum + t.floors * t.unitsPerFloor, 0);

  return (
    <div className="min-h-screen bg-gray-50 flex justify-center">
      <div className="w-full max-w-md">

        <header className="bg-white sticky top-0 z-10 border-b border-gray-100 px-4 py-3 flex items-center gap-3">
          <button onClick={() => navigate("/properties")} className="text-gray-400 hover:text-gray-600 transition active:scale-95 p-1">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <h1 className="text-lg font-bold text-gray-900">Adicionar Imóvel</h1>
        </header>

        <main className="px-4 py-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm mb-4">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>

            {/* ── 1. Informações ──────────────────────────────────────────── */}
            <div className={card}>
              <p className={sectionTitle}>Informações do imóvel</p>

              <div>
                <label className={lbl}>Título *</label>
                <input
                  type="text" value={title} onChange={e => setTitle(e.target.value)}
                  placeholder="Ex: Apartamento 2 quartos com varanda"
                  className={field("title").inputClass}
                />
                {field("title").error && <p className="text-xs text-red-500 mt-1">{field("title").error}</p>}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={lbl}>Cidade *</label>
                  <input type="text" value={city} onChange={e => setCity(e.target.value)} className={field("city").inputClass} />
                  {field("city").error && <p className="text-xs text-red-500 mt-1">{field("city").error}</p>}
                </div>
                <div>
                  <label className={lbl}>Setor</label>
                  <SectorAutocomplete value={sector} onChange={setSector} placeholder="Centro" className={inp} />
                </div>
              </div>

              <div>
                <label className={lbl}>Tipo *</label>
                <select
                  value={propertyType}
                  onChange={e => handlePropertyTypeChange(e.target.value)}
                  className={field("propertyType").inputClass}
                >
                  <option value="">Selecione...</option>
                  <option value="apartment">Apartamento</option>
                  <option value="house">Casa</option>
                  <option value="duplex">Duplex</option>
                </select>
                {field("propertyType").error && <p className="text-xs text-red-500 mt-1">{field("propertyType").error}</p>}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={lbl}>Condição *</label>
                  <select value={condition} onChange={e => setCondition(e.target.value)} className={field("condition").inputClass}>
                    <option value="">Selecione...</option>
                    <option value="new">Novo</option>
                    <option value="used">Usado</option>
                  </select>
                  {field("condition").error && <p className="text-xs text-red-500 mt-1">{field("condition").error}</p>}
                </div>
                <div>
                  <label className={lbl}>Status da Obra *</label>
                  <select value={status} onChange={e => setStatus(e.target.value)} className={field("status").inputClass}>
                    <option value="">Selecione...</option>
                    <option value="ready">Imóvel pronto</option>
                    <option value="laudo">Aguardando laudo</option>
                    <option value="plan">Na planta</option>
                    <option value="building">Construindo</option>
                  </select>
                  {field("status").error && <p className="text-xs text-red-500 mt-1">{field("status").error}</p>}
                </div>
              </div>


              <label className="flex items-center gap-3 cursor-pointer select-none">
                <div className="relative">
                  <input type="checkbox" checked={hasBalcony} onChange={e => setHasBalcony(e.target.checked)} className="sr-only peer" />
                  <div className="w-10 h-6 bg-gray-200 rounded-full peer peer-checked:bg-blue-600 transition-colors" />
                  <div className="absolute left-1 top-1 w-4 h-4 bg-white rounded-full shadow transition-transform peer-checked:translate-x-4" />
                </div>
                <span className="text-sm font-medium text-gray-700">Tem varanda</span>
              </label>

              <div>
                <label className={lbl}>Preço (R$)</label>
                <input type="number" value={price} onChange={e => setPrice(e.target.value)} min="0" placeholder="Opcional" className={inp} />
              </div>
            </div>

            {/* ── 2. Contato ───────────────────────────────────────────────── */}
            <div className={card}>
              <p className={sectionTitle}>Contato</p>
              <div>
                <label className={lbl}>Nome do construtor</label>
                <input type="text" value={ownerName} onChange={e => setOwnerName(e.target.value)} placeholder="Nome do construtor" className={inp} />
              </div>
              <div>
                <label className={lbl}>Telefone *</label>
                <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+55 61 99999-9999" className={field("phone").inputClass} />
                {field("phone").error && <p className="text-xs text-red-500 mt-1">{field("phone").error}</p>}
              </div>
            </div>

            {/* ── 3. Unidades ──────────────────────────────────────────────── */}
            {propertyType && (
              <div className={card}>
                <p className={sectionTitle}>Unidades</p>

                {/* ── CASA / DUPLEX ─────────────────────────────────────── */}
                {(propertyType === "house" || propertyType === "duplex") && (() => {
                  const typeName = propertyType === "house" ? "Casa" : "Duplex";
                  return (
                    <div className="space-y-3">
                      {houseCount === 1 ? (
                        /* ── Unidade única: layout simplificado, auto-disponível ── */
                        <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-3">
                          <div className="flex items-center justify-between">
                            <h3 className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Unidade única</h3>
                            <button
                              type="button"
                              onClick={() => handleHouseCountChange(2)}
                              className="text-xs text-blue-600 font-medium active:opacity-70 transition"
                            >
                              + Mais unidades
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className={lbl}>Quartos</label>
                              <input
                                type="number" min="0" value={houseDefaultRooms}
                                onChange={e => {
                                  const r = Math.max(0, Number(e.target.value));
                                  setHouseDefaultRooms(r);
                                  setHouseUnits([{ label: `${typeName} 1`, rooms: r, status: "available" }]);
                                }}
                                className={inp}
                              />
                            </div>
                            <div className="flex flex-col justify-end">
                              <span className="text-xs font-semibold text-green-700 bg-green-100 border border-green-200 px-3 py-3 rounded-xl text-center">
                                ✓ Disponível
                              </span>
                            </div>
                          </div>
                        </div>
                      ) : (
                        /* ── Múltiplas unidades: configuração padrão + lista individual ── */
                        <>
                          <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-3">
                            <h3 className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Configuração padrão</h3>
                            <div className="grid grid-cols-3 gap-2">
                              <div>
                                <label className={lbl}>Quantidade</label>
                                <input
                                  type="number" min="1" value={houseCount}
                                  onChange={e => handleHouseCountChange(Number(e.target.value))}
                                  className={fieldErrors["houseCount"] ? inpE : inp}
                                />
                                {fieldErrors["houseCount"] && (
                                  <p className="text-xs text-red-500 mt-1">{fieldErrors["houseCount"]}</p>
                                )}
                              </div>
                              <div>
                                <label className={lbl}>Quartos padrão</label>
                                <input
                                  type="number" min="0" value={houseDefaultRooms}
                                  onChange={e => setHouseDefaultRooms(Math.max(0, Number(e.target.value)))}
                                  className={inp}
                                />
                              </div>
                              <div>
                                <label className={lbl}>Status padrão</label>
                                <select
                                  value={houseDefaultStatus}
                                  onChange={e => setHouseDefaultStatus(e.target.value as UnitStatus)}
                                  className={inp}
                                >
                                  {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                                </select>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={applyDefaultsToAll}
                              className="text-xs text-blue-600 underline underline-offset-2 active:opacity-70"
                            >
                              Aplicar padrão a todas as unidades
                            </button>
                          </div>

                          <div className="bg-gray-50 border border-gray-200 rounded-xl overflow-hidden">
                            <div className="grid grid-cols-[1fr_52px_108px] gap-1.5 px-3 py-2 border-b border-gray-200 bg-gray-100">
                              <span className="text-[10px] font-semibold text-gray-500 uppercase">Unidade</span>
                              <span className="text-[10px] font-semibold text-gray-500 uppercase text-center">Qtos</span>
                              <span className="text-[10px] font-semibold text-gray-500 uppercase text-center">Status</span>
                            </div>
                            <div className="px-3 max-h-72 overflow-y-auto">
                              {houseUnits.map((unit, idx) => (
                                <UnitRow key={unit.label} unit={unit} onChange={u => updateHouseUnit(idx, u)} />
                              ))}
                            </div>
                          </div>

                          <p className="text-xs text-gray-400 text-center">
                            {houseUnits.length} unidade{houseUnits.length !== 1 ? "s" : ""} configurada{houseUnits.length !== 1 ? "s" : ""} individualmente
                          </p>
                        </>
                      )}
                    </div>
                  );
                })()}

                {/* ── APARTAMENTO ─────────────────────────────────────── */}
                {propertyType === "apartment" && (
                  <div className="space-y-3">
                    {towers.map((tower, tIdx) => {
                      const towerUnitCount = tower.floors * tower.unitsPerFloor;
                      return (
                        <div key={tIdx} className="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-3">

                          {/* Tower header */}
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-gray-700">Torre {tower.name}</span>
                            {towers.length > 1 && (
                              <button type="button" onClick={() => removeTower(tIdx)}
                                className="text-xs text-red-400 hover:text-red-600 transition active:scale-95 font-medium">
                                Remover
                              </button>
                            )}
                          </div>

                          {/* Structure row */}
                          <div className="grid grid-cols-3 gap-2">
                            <div>
                              <label className={lbl}>Nome</label>
                              <input
                                type="text" value={tower.name}
                                onChange={e => updateTowerField(tIdx, "name", e.target.value)}
                                className={fieldErrors[`tower_${tIdx}_name`] ? inpE : inp}
                              />
                            </div>
                            <div>
                              <label className={lbl}>Pavimentos</label>
                              <input
                                type="number" min="1" value={tower.floors}
                                onChange={e => updateTowerField(tIdx, "floors", e.target.value)}
                                className={fieldErrors[`tower_${tIdx}_floors`] ? inpE : inp}
                              />
                            </div>
                            <div>
                              <label className={lbl}>Unid./andar</label>
                              <input
                                type="number" min="1" value={tower.unitsPerFloor}
                                onChange={e => updateTowerField(tIdx, "unitsPerFloor", e.target.value)}
                                className={fieldErrors[`tower_${tIdx}_unitsPerFloor`] ? inpE : inp}
                              />
                            </div>
                          </div>

                          {/* Default rooms + status row */}
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className={lbl}>Quartos padrão</label>
                              <input
                                type="number" min="0" value={tower.defaultRooms}
                                onChange={e => updateTowerField(tIdx, "defaultRooms", e.target.value)}
                                placeholder="Ex: 2"
                                className={inp}
                              />
                            </div>
                            <div>
                              <label className={lbl}>Status padrão</label>
                              <select
                                value={tower.defaultStatus}
                                onChange={e => updateTowerField(tIdx, "defaultStatus", e.target.value)}
                                className={`${inp} appearance-none`}
                              >
                                {STATUS_OPTIONS.map(o => (
                                  <option key={o.value} value={o.value}>{o.label}</option>
                                ))}
                              </select>
                            </div>
                          </div>

                          {/* Summary + toggle */}
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-gray-400">
                                {towerUnitCount} unidades · {tower.defaultRooms} qtos
                              </span>
                              <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${statusColor(tower.defaultStatus)}`}>
                                {statusLabel(tower.defaultStatus)}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleTowerExpanded(tIdx)}
                              className="text-xs text-blue-600 font-medium active:opacity-70 transition"
                            >
                              {tower.expanded ? "▲ Ocultar" : `▼ Editar unidades (${towerUnitCount})`}
                            </button>
                          </div>

                          {/* Individual units (collapsible) */}
                          {tower.expanded && (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">
                                  Unidades individuais
                                </span>
                                <button
                                  type="button"
                                  onClick={() => applyDefaultsToTower(tIdx)}
                                  className="text-[10px] text-blue-600 underline underline-offset-2 active:opacity-70"
                                >
                                  Aplicar padrão a todas
                                </button>
                              </div>
                              <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
                                <div className="grid grid-cols-[1fr_52px_108px] gap-1.5 px-3 py-2 border-b border-gray-200 bg-gray-50">
                                  <span className="text-[10px] font-semibold text-gray-500 uppercase">Unidade</span>
                                  <span className="text-[10px] font-semibold text-gray-500 uppercase text-center">Qtos</span>
                                  <span className="text-[10px] font-semibold text-gray-500 uppercase text-center">Status</span>
                                </div>
                                <div className="px-3 max-h-64 overflow-y-auto">
                                  {tower.units.map((unit, uIdx) => (
                                    <UnitRow
                                      key={unit.label}
                                      unit={unit}
                                      onChange={u => updateTowerUnit(tIdx, uIdx, u)}
                                    />
                                  ))}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    <button type="button" onClick={addTower}
                      className="w-full py-2.5 text-sm text-blue-600 border border-blue-200 bg-blue-50 rounded-xl hover:bg-blue-100 transition active:scale-95 font-medium">
                      + Adicionar torre
                    </button>

                    <p className="text-xs text-gray-400 text-center">
                      Total: <strong className="text-gray-600">{totalAptUnits}</strong> unidades
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* ── 4. Observações ───────────────────────────────────────────── */}
            <div className={card}>
              <p className={sectionTitle}>Observações</p>
              <textarea
                value={notes} onChange={e => setNotes(e.target.value)}
                placeholder="Notas internas visíveis apenas para corretores..."
                rows={3} className={inp}
              />
            </div>

            {/* ── Botões ───────────────────────────────────────────────────── */}
            <div className="space-y-2 pb-6">
              <button
                type="submit" disabled={saving}
                className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold active:scale-95 transition disabled:opacity-50"
              >
                {saving ? "Salvando..." : "Adicionar Imóvel"}
              </button>
              <button
                type="button" onClick={() => navigate("/properties")}
                className="w-full bg-gray-100 text-gray-700 py-3 rounded-xl font-medium active:scale-95 transition"
              >
                Cancelar
              </button>
            </div>

          </form>
        </main>
      </div>
    </div>
  );
}
