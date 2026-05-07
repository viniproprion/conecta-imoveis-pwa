import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { useAuth } from "@/context/useAuth";
import { api } from "@/lib/api";
import BottomNav from "@/components/BottomNav";
import ConfirmModal from "@/components/ConfirmModal";

interface Agio {
  id: string;
  agent_id: string;
  agent_name: string;
  agent_phone: string | null;
  title: string;
  price: string;
  sector: string | null;
  bedrooms: number | null;
  has_balcony: boolean;
  property_type: string | null;
  description: string | null;
  image_url: string | null;
  created_at: string;
  updated_at: string | null;
}

function formatPrice(price: string): string {
  const n = parseFloat(price);
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 0 });
}

function buildWhatsAppUrl(phone: string, agioTitle: string): string {
  const digits = phone.replace(/\D/g, "");
  const withCountry = digits.startsWith("55") ? digits : `55${digits}`;
  const msg = encodeURIComponent(`Olá! Vi o ágio "${agioTitle}" e tenho interesse. Pode me dar mais detalhes?`);
  return `https://wa.me/${withCountry}?text=${msg}`;
}

function isNewItem(dateStr: string): boolean {
  return Date.now() - new Date(dateStr).getTime() < 86400000;
}

function formatRelativeTime(dateString: string): string {
  const diff = Date.now() - new Date(dateString.replace(" ", "T") + "Z").getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (minutes < 1) return "Agora";
  if (minutes < 60) return `${minutes} min atrás`;
  if (hours < 24) return `${hours}h atrás`;
  if (days === 1) return "Ontem";
  return `${days} dias atrás`;
}

const WA_ICON = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
    <path d="M12 0C5.373 0 0 5.373 0 12c0 2.123.554 4.118 1.528 5.855L.057 23.526a.75.75 0 00.918.918l5.671-1.471A11.943 11.943 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.907 0-3.7-.502-5.248-1.38l-.376-.217-3.868 1.003 1.003-3.868-.217-.376A9.953 9.953 0 012 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/>
  </svg>
);

export default function AgioList() {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const [agios, setAgios] = useState<Agio[]>([]);
  const [filtered, setFiltered] = useState<Agio[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [propertyTypeFilter, setPropertyTypeFilter] = useState("");
  const [minPriceCents, setMinPriceCents] = useState(0);
  const [maxPriceCents, setMaxPriceCents] = useState(0);
  const [showFilter, setShowFilter] = useState(false);

  const formatBRL = (cents: number) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);

  const handleFilterPrice = (setter: (v: number) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/\D/g, "");
    setter(Number(digits));
  };

  const hasActiveFilter = !!(sectorFilter || propertyTypeFilter || minPriceCents || maxPriceCents);

  const clearFilters = () => {
    setSectorFilter(""); setPropertyTypeFilter(""); setMinPriceCents(0); setMaxPriceCents(0);
  };
  const [deleting, setDeleting] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showCreated, setShowCreated] = useState(false);
  const [addingToCrm, setAddingToCrm] = useState<string | null>(null);
  const [addedToCrm, setAddedToCrm] = useState<string | null>(null);
  const [tab, setTab] = useState<"todos" | "meus">("todos");

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("created") === "1") {
      setShowCreated(true);
      setTimeout(() => setShowCreated(false), 4000);
    }
    if (p.get("tab") === "meus") {
      setTab("meus");
    }
    window.history.replaceState({}, "", window.location.pathname);
  }, []);

  const handleAddToCrm = async (a: Agio) => {
    setAddingToCrm(a.id);
    try {
      await api.createCrmItem({ title: a.title, status: "contato" });
      setAddedToCrm(a.id);
      setTimeout(() => setAddedToCrm(id => id === a.id ? null : id), 3000);
    } catch (err: any) {
      toast.error(err.message || "Erro ao adicionar à agenda");
    } finally {
      setAddingToCrm(null);
    }
  };

  const load = () => {
    setLoading(true);
    setError("");
    api.listAgios()
      .then((data: Agio[]) => { setAgios(data); setFiltered(data); })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    let result = agios;
    if (sectorFilter.trim()) {
      const q = sectorFilter.toLowerCase();
      result = result.filter(a => a.sector?.toLowerCase().includes(q) || a.title.toLowerCase().includes(q));
    }
    if (propertyTypeFilter) {
      result = result.filter(a => a.property_type === propertyTypeFilter);
    }
    if (minPriceCents > 0) {
      result = result.filter(a => parseFloat(a.price) >= minPriceCents / 100);
    }
    if (maxPriceCents > 0) {
      result = result.filter(a => parseFloat(a.price) <= maxPriceCents / 100);
    }
    setFiltered(result);
  }, [sectorFilter, propertyTypeFilter, minPriceCents, maxPriceCents, agios]);

  const handleDelete = (id: string) => {
    setConfirmDeleteId(id);
  };

  const confirmDelete = async () => {
    if (!confirmDeleteId) return;
    const id = confirmDeleteId;
    setConfirmDeleteId(null);
    setDeleting(id);
    try {
      await api.deleteAgio(id);
      setAgios(prev => prev.filter(a => a.id !== id));
    } catch (err: any) {
      toast.error(err.message || "Erro ao remover ágio");
    } finally {
      setDeleting(null);
    }
  };

  const inp = "w-full bg-gray-100 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <div className="min-h-screen bg-gray-50 flex justify-center">
      <ConfirmModal
        open={!!confirmDeleteId}
        title="Remover ágio"
        message="Tem certeza que deseja remover este ágio? Esta ação não pode ser desfeita."
        confirmLabel="Remover"
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setConfirmDeleteId(null)}
      />
      <div className="w-full max-w-md">

        <header className="bg-white sticky top-0 z-10 border-b border-gray-100 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate("/properties")}
              className="text-gray-400 hover:text-gray-600 transition active:scale-95 p-1"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <div>
              <h1 className="text-lg font-bold text-gray-900">Ágios</h1>
              <p className="text-xs text-gray-400">Marketplace de corretores</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {tab === "todos" && (
              <button
                onClick={() => setShowFilter(v => !v)}
                className={`p-2 rounded-xl transition active:scale-95 ${showFilter ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-600"}`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2a1 1 0 01-.293.707L13 13.414V19a1 1 0 01-.553.894l-4 2A1 1 0 017 21v-7.586L3.293 6.707A1 1 0 013 6V4z" />
                </svg>
              </button>
            )}
            {user?.role === "agent" && (
              <button
                onClick={() => navigate("/agios/new")}
                className="bg-amber-500 text-white text-xs px-3 py-2 rounded-xl font-semibold active:scale-95 transition"
              >
                + Publicar
              </button>
            )}
          </div>
        </header>

        {/* ── Tabs (agents only) ─────────────────────────────────── */}
        {user?.role === "agent" && (
          <div className="bg-white border-b border-gray-100 px-4 flex gap-1 sticky top-[57px] z-10">
            {(["todos", "meus"] as const).map(t => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`py-2.5 px-4 text-sm font-semibold border-b-2 transition ${
                  tab === t
                    ? "border-amber-500 text-amber-600"
                    : "border-transparent text-gray-400 hover:text-gray-600"
                }`}
              >
                {t === "todos" ? "Todos" : "Meus Ágios"}
              </button>
            ))}
          </div>
        )}

        <main className="px-4 py-4 space-y-3">

          {showCreated && (
            <div className="bg-green-50 border border-green-200 rounded-2xl p-3 flex items-center gap-2">
              <span className="text-green-600 font-bold text-base">✓</span>
              <p className="text-sm font-semibold text-green-700">Ágio publicado com sucesso!</p>
            </div>
          )}

          {tab === "todos" && showFilter && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-gray-700">Filtrar</p>
                {hasActiveFilter && (
                  <button onClick={clearFilters} className="text-xs text-amber-600 font-semibold hover:text-amber-700">
                    Limpar tudo
                  </button>
                )}
              </div>

              {/* Setor / título */}
              <div>
                <label className="text-xs text-gray-500 font-medium mb-1.5 block">Setor ou título</label>
                <input
                  type="text"
                  value={sectorFilter}
                  onChange={e => setSectorFilter(e.target.value)}
                  placeholder="Ex: Setor Sul..."
                  className={inp}
                />
              </div>

              {/* Tipo de imóvel */}
              <div>
                <label className="text-xs text-gray-500 font-medium mb-2 block">Tipo de imóvel</label>
                <div className="flex flex-wrap gap-2">
                  {["", "Casa", "Apartamento", "Duplex", "Lote"].map(t => (
                    <button
                      key={t}
                      onClick={() => setPropertyTypeFilter(t)}
                      className={`text-xs px-3 py-1.5 rounded-full font-medium transition active:scale-95 ${
                        propertyTypeFilter === t
                          ? "bg-amber-500 text-white"
                          : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                      }`}
                    >
                      {t || "Todos"}
                    </button>
                  ))}
                </div>
              </div>

              {/* Faixa de valor */}
              <div>
                <label className="text-xs text-gray-500 font-medium mb-2 block">Faixa de valor</label>
                <div className="flex gap-2 items-center">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={minPriceCents ? formatBRL(minPriceCents) : ""}
                    onChange={handleFilterPrice(setMinPriceCents)}
                    placeholder="Mín"
                    className={`${inp} flex-1`}
                  />
                  <span className="text-gray-400 text-xs flex-shrink-0">até</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={maxPriceCents ? formatBRL(maxPriceCents) : ""}
                    onChange={handleFilterPrice(setMaxPriceCents)}
                    placeholder="Máx"
                    className={`${inp} flex-1`}
                  />
                </div>
              </div>
            </div>
          )}

          {loading && (
            <div className="text-center py-12 text-gray-400 text-sm">Carregando...</div>
          )}
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">{error}</div>
          )}

          {/* ── Meus Ágios view ────────────────────────────────────── */}
          {!loading && tab === "meus" && (
            <>
              {agios.filter(a => a.agent_id === user?.id).length === 0 ? (
                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center space-y-3">
                  <p className="text-3xl">🏷️</p>
                  <p className="text-gray-800 text-sm font-bold">Você ainda não publicou nenhum ágio</p>
                  <button
                    onClick={() => navigate("/agios/new")}
                    className="bg-amber-500 text-white px-6 py-3 rounded-xl font-semibold active:scale-95 transition text-sm"
                  >
                    Publicar primeiro ágio →
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {agios.filter(a => a.agent_id === user?.id).map(a => (
                    <div
                      key={a.id}
                      className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden"
                    >
                      {/* Image banner */}
                      {a.image_url ? (
                        <img
                          src={a.image_url}
                          alt={a.title}
                          className="w-full h-36 object-cover bg-gray-100"
                          onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
                        />
                      ) : (
                        <div className="w-full h-20 bg-gradient-to-r from-amber-50 to-amber-100 flex items-center justify-center">
                          <span className="text-3xl opacity-40">🏷️</span>
                        </div>
                      )}

                      {/* Body */}
                      <div className="px-4 pt-3 pb-4 space-y-3">
                        {/* Price + title */}
                        <div>
                          <p className="text-xl font-extrabold text-green-600 leading-none">
                            {formatPrice(a.price)}
                          </p>
                          <h3 className="text-sm font-semibold text-gray-900 mt-0.5 leading-snug">
                            {a.title}
                          </h3>
                        </div>

                        {/* Tags */}
                        <div className="flex flex-wrap gap-1.5">
                          {a.property_type && (
                            <span className="text-xs px-2 py-0.5 rounded-lg bg-amber-50 text-amber-700 font-semibold">
                              {a.property_type}
                            </span>
                          )}
                          {a.sector && (
                            <span className="text-xs px-2 py-0.5 rounded-lg bg-gray-100 text-gray-600 font-medium">
                              {a.sector}
                            </span>
                          )}
                          {a.bedrooms != null && (
                            <span className="text-xs px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 font-medium">
                              {a.bedrooms} quartos
                            </span>
                          )}
                          {a.has_balcony && (
                            <span className="text-xs px-2 py-0.5 rounded-lg bg-green-50 text-green-700 font-medium">
                              Varanda
                            </span>
                          )}
                          <span className="text-xs px-2 py-0.5 rounded-lg bg-gray-50 text-gray-400 font-medium ml-auto">
                            {formatRelativeTime(a.created_at)}
                          </span>
                        </div>

                        {/* Action buttons */}
                        <div className="flex gap-2 pt-1">
                          <button
                            onClick={() => navigate(`/agios/${a.id}/edit`)}
                            className="flex-1 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold py-2 rounded-lg active:scale-95 transition"
                          >
                            ✏️ Editar
                          </button>
                          <button
                            onClick={() => handleDelete(a.id)}
                            disabled={deleting === a.id}
                            className="flex-1 border border-red-200 text-red-500 hover:bg-red-50 text-xs font-semibold py-2 rounded-lg active:scale-95 transition disabled:opacity-40"
                          >
                            {deleting === a.id ? "Removendo…" : "🗑 Excluir"}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* ── Todos view ─────────────────────────────────────────── */}
          {tab === "todos" && !loading && filtered.length === 0 && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center space-y-3">
              <p className="text-3xl">🏷️</p>
              <p className="text-gray-800 text-sm font-bold">Nenhum ágio ainda</p>
              <p className="text-gray-400 text-xs">Seja o primeiro a publicar — leva menos de 30 segundos</p>
              {user?.role === "agent" && (
                <button
                  onClick={() => navigate("/agios/new")}
                  className="bg-amber-500 text-white px-6 py-3 rounded-xl font-semibold active:scale-95 transition text-sm"
                >
                  Publicar ágio →
                </button>
              )}
            </div>
          )}

          {tab === "todos" && filtered.map(a => (
            <div
              key={a.id}
              className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-2.5 hover:shadow-md transition-shadow"
            >
              {/* Image + price + title */}
              <div className="flex gap-3">
                {a.image_url && (
                  <img
                    src={a.image_url}
                    alt={a.title}
                    className="w-20 h-20 rounded-xl object-cover flex-shrink-0 bg-gray-100"
                    onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
                  />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-2xl font-extrabold text-green-600 leading-none">
                      {formatPrice(a.price)}
                    </p>
                    {isNewItem(a.created_at) && (
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 flex-shrink-0">
                        Novo
                      </span>
                    )}
                  </div>
                  <h2 className="font-semibold text-gray-900 text-sm leading-snug mt-0.5">
                    {a.title}
                  </h2>
                  <div className="flex gap-1.5 mt-1.5 flex-wrap">
                    {a.property_type && (
                      <span className="text-xs px-2 py-0.5 rounded-lg bg-amber-50 text-amber-700 font-semibold">
                        {a.property_type}
                      </span>
                    )}
                    {a.sector && (
                      <span className="text-xs px-2 py-0.5 rounded-lg bg-gray-100 text-gray-600 font-medium">
                        {a.sector}
                      </span>
                    )}
                    {a.bedrooms != null && (
                      <span className="text-xs px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 font-medium">
                        {a.bedrooms}Q
                      </span>
                    )}
                    {a.has_balcony && (
                      <span className="text-xs px-2 py-0.5 rounded-lg bg-green-50 text-green-700 font-medium">
                        Varanda
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {a.description && (
                <p className="text-xs text-gray-500 leading-relaxed"
                  style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                  {a.description}
                </p>
              )}

              {/* Agent + actions row */}
              <div className="flex items-center justify-between pt-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-700 text-xs font-bold flex items-center justify-center flex-shrink-0">
                    {a.agent_name.charAt(0).toUpperCase()}
                  </span>
                  <p className="text-xs text-gray-500 font-medium truncate">{a.agent_name}</p>
                  <p className="text-xs text-gray-300">·</p>
                  <p className="text-xs text-gray-400 flex-shrink-0">{formatRelativeTime(a.created_at)}</p>
                </div>
                <div className="flex items-center gap-2">
                  {user?.role === "agent" && user?.id !== a.agent_id && (
                    <button
                      onClick={() => handleAddToCrm(a)}
                      disabled={addingToCrm === a.id}
                      className={`text-xs font-semibold transition flex-shrink-0 disabled:opacity-50 ${
                        addedToCrm === a.id
                          ? "text-green-600"
                          : "text-blue-500 hover:text-blue-700"
                      }`}
                    >
                      {addedToCrm === a.id ? "✓ Na agenda" : addingToCrm === a.id ? "…" : "+ Agenda"}
                    </button>
                  )}
                </div>
              </div>

              {/* WhatsApp CTA — only for other agents/viewers */}
              {a.agent_phone && user?.id !== a.agent_id && (
                <a
                  href={buildWhatsAppUrl(a.agent_phone, a.title)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 w-full bg-green-500 hover:bg-green-600 text-white text-sm font-bold px-4 py-2.5 rounded-xl active:scale-95 transition shadow-sm"
                >
                  {WA_ICON}
                  Falar com {a.agent_name.split(" ")[0]} no WhatsApp
                </a>
              )}

            </div>
          ))}

          {tab === "todos" && !loading && filtered.length > 0 && (
            <p className="text-center text-xs text-gray-400 pb-2">
              {filtered.length} ágio{filtered.length !== 1 ? "s" : ""}
            </p>
          )}
        </main>
        <BottomNav />
      </div>
    </div>
  );
}
