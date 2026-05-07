import { useState, useEffect, useRef } from "react";
import { useParams, useLocation } from "wouter";
import { api } from "@/lib/api";
import { useAuth } from "@/context/useAuth";

interface Unit {
  id: string;
  property_id: string;
  label: string;
  status: "available" | "reserved" | "sold";
  rooms?: number | null;
}

const UNIT_STATUS_LABELS: Record<string, string> = {
  available: "Disponível",
  reserved: "Reservado",
  sold: "Vendido",
};

const UNIT_STATUS_EMOJI: Record<string, string> = {
  available: "🟢",
  reserved:  "🟡",
  sold:      "🔴",
};

interface Property {
  id: string;
  title: string;
  price?: number | null;
  city: string;
  sector?: string;
  phone: string;
  owner_name: string;
  owner_id: string;
  rooms?: number;
  property_type?: string;
  condition?: string;
  status?: string;
  notes?: string;
  created_at: string;
  units_total?: number;
  units_available?: number;
  units_reserved?: number;
  units_sold?: number;
  is_sold_out?: number;
  updated_at?: string;
}

const TIPO: Record<string, string> = {
  apartment: "Apartamento", house: "Casa", duplex: "Duplex",
};
const CONDICAO: Record<string, string> = {
  new: "Novo", used: "Usado",
};
const STATUS_OBRA: Record<string, string> = {
  ready: "Imóvel pronto", laudo: "Aguardando laudo", plan: "Na planta", building: "Construindo", waiting: "Aguardando laudo",
};

function formatPrice(price?: number | null): string {
  if (price == null) return "Consultar valor";
  return price.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 0 });
}

function DeleteModal({
  onCancel,
  onConfirm,
  deleting,
  deleteError,
}: {
  onCancel: () => void;
  onConfirm: (password: string) => void;
  deleting: boolean;
  deleteError: string;
}) {
  const [password, setPassword] = useState("");
  const [localError, setLocalError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => { if (deleteError) setLocalError(deleteError); }, [deleteError]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) { setLocalError("Digite sua senha."); return; }
    setLocalError("");
    onConfirm(password);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 px-4 pb-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
            <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </div>
          <div>
            <h2 className="text-base font-semibold text-gray-800">Excluir Imóvel</h2>
            <p className="text-sm text-gray-500">Esta ação não pode ser desfeita.</p>
          </div>
        </div>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              Sua senha para confirmar
            </label>
            <input
              ref={inputRef}
              type="password"
              value={password}
              onChange={e => { setPassword(e.target.value); setLocalError(""); }}
              disabled={deleting}
              className="w-full bg-gray-100 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 disabled:opacity-50"
              placeholder="••••••••"
            />
            {localError && <p className="text-red-600 text-xs mt-1">{localError}</p>}
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onCancel} disabled={deleting}
              className="flex-1 bg-gray-100 text-gray-700 py-3 rounded-xl font-medium active:scale-95 transition disabled:opacity-50 text-sm">
              Cancelar
            </button>
            <button type="submit" disabled={deleting || !password}
              className="flex-1 bg-red-600 text-white py-3 rounded-xl font-semibold active:scale-95 transition disabled:opacity-50 text-sm">
              {deleting ? "Excluindo..." : "Excluir"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function PropertyDetail() {
  const { id } = useParams<{ id: string }>();
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const [property, setProperty] = useState<Property | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const [units, setUnits] = useState<Unit[]>([]);
  const [pendingUnit, setPendingUnit] = useState<{ id: string; status: string } | null>(null);
  const [updatingUnit, setUpdatingUnit] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [highlightedUnit, setHighlightedUnit] = useState<{ id: string; status: string } | null>(null);

  useEffect(() => {
    if (!id) return;
    api.getProperty(id)
      .then(setProperty)
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
    api.getUnits(id).then((u: Unit[]) => setUnits(u)).catch(() => {});
  }, [id]);

  const handleDeleteConfirm = async (password: string) => {
    if (!property) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await api.deleteProperty(property.id, password);
      navigate("/properties");
    } catch (err: any) {
      setDeleteError(err.message);
      setDeleting(false);
    }
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const confirmUnitStatus = async () => {
    if (!pendingUnit || updatingUnit) return;
    const unit = units.find(u => u.id === pendingUnit.id);
    if (!unit) return;
    setUpdatingUnit(true);
    try {
      const updated = await api.updateUnit(unit.id, { label: unit.label, status: pendingUnit.status }) as Unit;
      const nextUnits = units.map(u => u.id === updated.id ? updated : u);
      setUnits(nextUnits);
      setPendingUnit(null);
      setHighlightedUnit({ id: updated.id, status: updated.status });
      setTimeout(() => setHighlightedUnit(null), 500);
      const allSold = nextUnits.length > 0 && nextUnits.every(u => u.status === "sold");
      if (allSold) {
        showToast("Todas as unidades foram vendidas — considere remover este imóvel.");
      }
    } catch {
    } finally {
      setUpdatingUnit(false);
    }
  };

  const isOwner = user?.role === "owner" && user?.id === property?.owner_id;
  // Derived live from units state — never stale like property.is_sold_out
  const isSoldOut = units.length > 0 && units.every(u => u.status === "sold");

  const unitStatusColor: Record<string, string> = {
    available: "bg-green-100 text-green-700",
    reserved:  "bg-yellow-100 text-yellow-700",
    sold:      "bg-gray-100 text-gray-500",
  };

  return (
    <div className="min-h-screen bg-gray-50 flex justify-center">
      <div className="w-full max-w-md">
        {showDeleteModal && (
          <DeleteModal
            onCancel={() => { setShowDeleteModal(false); setDeleteError(""); }}
            onConfirm={handleDeleteConfirm}
            deleting={deleting}
            deleteError={deleteError}
          />
        )}

        {/* Toast */}
        {toast && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-sm">
            <div className="bg-gray-900 text-white text-sm font-medium px-4 py-3 rounded-2xl shadow-xl flex items-start gap-3">
              <span className="text-base leading-none mt-0.5">🔴</span>
              <span className="flex-1">{toast}</span>
              <button onClick={() => setToast(null)} className="text-gray-400 hover:text-white text-lg leading-none ml-1">×</button>
            </div>
          </div>
        )}

        <header className="bg-white sticky top-0 z-10 border-b border-gray-100 px-4 py-3 flex items-center gap-3">
          <button onClick={() => navigate("/properties")} className="text-gray-400 hover:text-gray-600 transition active:scale-95 p-1">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <h1 className="text-lg font-bold text-gray-900">Detalhes do Imóvel</h1>
        </header>

        <main className="px-4 py-4 space-y-4">
          {loading && <div className="text-center py-12 text-gray-400 text-sm">Carregando...</div>}
          {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">{error}</div>}

          {property && (
            <>
              {/* Sold-out alert — owner only */}
              {isOwner && isSoldOut && (
                <div className="bg-red-50 border border-red-200 rounded-2xl p-4 space-y-2">
                  <p className="text-sm font-semibold text-red-700">🔴 Todas as unidades foram vendidas</p>
                  <p className="text-xs text-red-600">Recomendamos remover este imóvel da lista para manter sua carteira atualizada.</p>
                  <button
                    onClick={() => { setDeleteError(""); setShowDeleteModal(true); }}
                    className="w-full bg-red-600 text-white py-2.5 rounded-xl text-sm font-semibold active:scale-95 transition mt-1"
                  >
                    Remover imóvel
                  </button>
                </div>
              )}

              {/* Main info card */}
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 space-y-3">
                {property.updated_at && (
                  <p className="text-xs text-gray-400">
                    Última atualização: {(() => {
                      const d = new Date(property.updated_at!.replace(" ", "T") + "Z");
                      return d.toLocaleString("pt-BR", {
                        day: "2-digit", month: "2-digit", year: "numeric",
                        hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo"
                      });
                    })()}
                  </p>
                )}
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-xl font-bold text-gray-900 leading-snug flex-1">{property.title}</h2>
                  {property.property_type && (
                    <span className="text-xs px-2.5 py-1 rounded-lg bg-blue-100 text-blue-700 font-semibold flex-shrink-0">
                      {TIPO[property.property_type] ?? property.property_type}
                    </span>
                  )}
                </div>

                <p className={`text-xl font-bold ${property.price == null ? "text-gray-400 italic text-sm font-normal" : "text-blue-600"}`}>
                  {formatPrice(property.price)}
                </p>

                {(property.units_total ?? 0) > 0 && (
                  <div className="flex gap-4 text-sm">
                    <span className="text-green-600 font-semibold">🟢 {property.units_available} disponíve{property.units_available !== 1 ? "is" : "l"}</span>
                    <span className="text-yellow-600 font-semibold">🟡 {property.units_reserved} reservada{property.units_reserved !== 1 ? "s" : ""}</span>
                    <span className="text-red-500 font-semibold">🔴 {property.units_sold} vendida{property.units_sold !== 1 ? "s" : ""}</span>
                  </div>
                )}

                <div className="border-t border-gray-50 pt-3 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                  {property.city && (
                    <div>
                      <p className="text-xs text-gray-400 font-medium uppercase tracking-wide">Cidade</p>
                      <p className="text-gray-800 mt-0.5">{property.city}</p>
                    </div>
                  )}
                  {property.sector && (
                    <div>
                      <p className="text-xs text-gray-400 font-medium uppercase tracking-wide">Setor</p>
                      <p className="text-gray-800 mt-0.5">{property.sector}</p>
                    </div>
                  )}
                  {property.condition && (
                    <div>
                      <p className="text-xs text-gray-400 font-medium uppercase tracking-wide">Condição</p>
                      <p className="text-gray-800 mt-0.5">{CONDICAO[property.condition] ?? property.condition}</p>
                    </div>
                  )}
                  {property.status && (
                    <div>
                      <p className="text-xs text-gray-400 font-medium uppercase tracking-wide">Status da Obra</p>
                      <p className="text-gray-800 mt-0.5">{STATUS_OBRA[property.status] ?? property.status}</p>
                    </div>
                  )}
                  <div>
                    <p className="text-xs text-gray-400 font-medium uppercase tracking-wide">Publicado em</p>
                    <p className="text-gray-800 mt-0.5">{new Date(property.created_at).toLocaleDateString("pt-BR")}</p>
                  </div>
                </div>

                {user?.role === "agent" && property.notes && (
                  <div className="border-t border-gray-50 pt-3">
                    <p className="text-xs text-gray-400 font-medium uppercase tracking-wide mb-1">Observações</p>
                    <p className="text-gray-700 text-sm whitespace-pre-wrap">{property.notes}</p>
                  </div>
                )}
              </div>

              {/* Contact card */}
              {user?.id !== property.owner_id && (property.owner_name || property.phone) && (
                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-3">
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Contato</p>
                  {property.owner_name && <p className="text-gray-800 font-semibold">{property.owner_name}</p>}
                  {property.phone && (
                    <a
                      href={`https://wa.me/${property.phone.replace(/\D/g, "")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-2 w-full bg-green-500 text-white py-3 rounded-xl font-semibold active:scale-95 transition"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
                        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
                        <path d="M12 0C5.373 0 0 5.373 0 12c0 2.123.554 4.118 1.528 5.855L.057 23.526a.75.75 0 00.918.918l5.671-1.471A11.943 11.943 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.907 0-3.7-.502-5.248-1.38l-.376-.217-3.868 1.003 1.003-3.868-.217-.376A9.953 9.953 0 012 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/>
                      </svg>
                      Chamar no WhatsApp
                    </a>
                  )}
                </div>
              )}

              {/* Units card */}
              {units.length > 0 && (
                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-3">
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Unidades</p>
                  <div className="space-y-1">
                    {(units ?? []).map(unit => {
                      const isPending = pendingUnit?.id === unit.id;
                      const isAnyPending = pendingUnit !== null;
                      const isHighlighted = highlightedUnit?.id === unit.id;
                      const highlightBg = isHighlighted
                        ? highlightedUnit!.status === "available" ? "bg-green-100 scale-[1.02]"
                        : highlightedUnit!.status === "reserved"  ? "bg-yellow-100 scale-[1.02]"
                        : "bg-red-100 scale-[1.02]"
                        : "";

                      return (
                        <div key={unit.id} className={`flex items-center gap-2 py-2 border-b border-gray-50 last:border-0 rounded-lg transform transition-all duration-300 ${highlightBg}`}>
                          <span className="text-base">{UNIT_STATUS_EMOJI[unit.status] ?? "⚪"}</span>
                          <span className="text-sm font-semibold text-gray-800 w-16 shrink-0">{unit.label}</span>
                          {unit?.rooms != null && (
                            <span className="text-xs text-gray-400 shrink-0">
                              {unit.rooms} qto{unit.rooms !== 1 ? "s" : ""}
                            </span>
                          )}

                          {isPending ? (
                            <div className="flex items-center gap-2 flex-1">
                              <span className="text-xs text-gray-500 flex-1">
                                → <strong>{UNIT_STATUS_LABELS[pendingUnit.status]}</strong>?
                              </span>
                              <button onClick={confirmUnitStatus} disabled={updatingUnit}
                                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold active:scale-95 transition disabled:opacity-50">
                                {updatingUnit ? "..." : "Confirmar"}
                              </button>
                              <button onClick={() => setPendingUnit(null)} disabled={updatingUnit}
                                className="px-3 py-1.5 rounded-lg bg-gray-100 text-gray-600 text-xs font-medium active:scale-95 transition disabled:opacity-50">
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 flex-1 justify-between">
                              <span className={`text-xs px-2.5 py-1 rounded-lg font-semibold ${unitStatusColor[unit.status] ?? "bg-gray-100 text-gray-500"}`}>
                                {UNIT_STATUS_LABELS[unit.status]}
                              </span>
                              {isOwner && (
                                <div className="flex gap-1.5">
                                  {unit.status === "available" && (
                                    <>
                                      <button onClick={() => setPendingUnit({ id: unit.id, status: "reserved" })} disabled={isAnyPending}
                                        className="px-2.5 py-1 text-xs rounded-lg bg-yellow-100 text-yellow-700 font-semibold active:scale-95 transition disabled:opacity-30">
                                        Reservar
                                      </button>
                                      <button onClick={() => setPendingUnit({ id: unit.id, status: "sold" })} disabled={isAnyPending}
                                        className="px-2.5 py-1 text-xs rounded-lg bg-red-100 text-red-700 font-semibold active:scale-95 transition disabled:opacity-30">
                                        Vender
                                      </button>
                                    </>
                                  )}
                                  {unit.status === "reserved" && (
                                    <>
                                      <button onClick={() => setPendingUnit({ id: unit.id, status: "available" })} disabled={isAnyPending}
                                        className="px-2.5 py-1 text-xs rounded-lg bg-green-100 text-green-700 font-semibold active:scale-95 transition disabled:opacity-30">
                                        Disponível
                                      </button>
                                      <button onClick={() => setPendingUnit({ id: unit.id, status: "sold" })} disabled={isAnyPending}
                                        className="px-2.5 py-1 text-xs rounded-lg bg-red-100 text-red-700 font-semibold active:scale-95 transition disabled:opacity-30">
                                        Vender
                                      </button>
                                    </>
                                  )}
                                  {unit.status === "sold" && (
                                    <>
                                      <button onClick={() => setPendingUnit({ id: unit.id, status: "available" })} disabled={isAnyPending}
                                        className="px-2.5 py-1 text-xs rounded-lg bg-green-100 text-green-700 font-semibold active:scale-95 transition disabled:opacity-30">
                                        Disponível
                                      </button>
                                      <button onClick={() => setPendingUnit({ id: unit.id, status: "reserved" })} disabled={isAnyPending}
                                        className="px-2.5 py-1 text-xs rounded-lg bg-yellow-100 text-yellow-700 font-semibold active:scale-95 transition disabled:opacity-30">
                                        Reservar
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Owner actions */}
              {isOwner && (
                <div className="space-y-2 pb-6">
                  <button onClick={() => navigate(`/properties/${property.id}/edit`)}
                    className="w-full bg-gray-100 text-gray-700 py-3 rounded-xl font-semibold active:scale-95 transition">
                    Editar Imóvel
                  </button>
                  <button onClick={() => { setDeleteError(""); setShowDeleteModal(true); }}
                    className="w-full bg-red-600 text-white py-3 rounded-xl font-semibold active:scale-95 transition">
                    Excluir Imóvel
                  </button>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
