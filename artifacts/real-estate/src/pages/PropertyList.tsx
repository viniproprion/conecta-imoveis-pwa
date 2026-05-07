import { useState, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/context/useAuth";
import { api } from "@/lib/api";
import SectorAutocomplete from "@/components/SectorAutocomplete";
import BottomNav from "@/components/BottomNav";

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
  notes?: string;
  created_at: string;
  units_total?: number;
  units_available?: number;
  units_reserved?: number;
  units_sold?: number;
  avail_rooms_min?: number | null;
  avail_rooms_max?: number | null;
  is_sold_out?: number;
  updated_at?: string;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

function formatPrice(price?: number | null): string {
  if (price == null) return "Consultar valor";
  return price.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 0 });
}

function formatRelativeTime(dateString: string): string {
  const diff = Date.now() - new Date(dateString.replace(" ", "T") + "Z").getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (minutes < 1) return "Atualizado agora";
  if (minutes < 60) return `Atualizado há ${minutes} min`;
  if (hours < 24) return `Atualizado há ${hours}h`;
  if (days === 1) return "Atualizado ontem";
  return `Atualizado há ${days} dias`;
}

const TIPO: Record<string, string> = {
  apartment: "Apartamento", house: "Casa", duplex: "Duplex",
};

const ROLE_LABEL: Record<string, string> = {
  owner: "Construtor", agent: "Corretor", admin: "Admin",
};

function UnitsSummary({ p }: { p: Property }) {
  if ((p.units_total ?? 0) === 0) return null;
  return (
    <div className="flex gap-3 text-xs pt-0.5">
      <span className="text-green-600 font-medium">
        🟢 {p.units_available} disponíve{p.units_available !== 1 ? "is" : "l"}
        {(p.units_available ?? 0) > 0 && p.avail_rooms_min != null && p.avail_rooms_min === p.avail_rooms_max
          ? ` · ${p.avail_rooms_min} qto${p.avail_rooms_min !== 1 ? "s" : ""}`
          : ""}
      </span>
      <span className="text-yellow-600">🟡 {p.units_reserved}</span>
      <span className="text-red-500">🔴 {p.units_sold}</span>
    </div>
  );
}

export default function PropertyList() {
  const { user, logout } = useAuth();
  const [, navigate] = useLocation();
  const [properties, setProperties] = useState<Property[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [isPulling, setIsPulling] = useState(false);
  const [startY, setStartY] = useState(0);
  const [pullDistance, setPullDistance] = useState(0);

  const [city, setCity] = useState("Águas Lindas");
  const [sector, setSector] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [roomsFilter, setRoomsFilter] = useState("");
  const [propertyType, setPropertyType] = useState("");
  const [condition, setCondition] = useState("");
  const [status, setStatus] = useState("");
  const [hasAgios, setHasAgios] = useState<boolean | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);

  // Keep active filters in a ref so handleLoadMore can access them
  const activeFilters = useRef<Record<string, string>>({ city: "Águas Lindas" });

  function buildParams(f: Record<string, string>, pageNum: number) {
    const params = new URLSearchParams();
    if (f.city)         params.set("city", f.city);
    if (f.sector)       params.set("sector", f.sector);
    if (f.ownerName)    params.set("owner_name", f.ownerName);
    if (f.rooms)        params.set("rooms", f.rooms);
    if (f.propertyType) params.set("property_type", f.propertyType);
    if (f.condition)    params.set("condition", f.condition);
    if (f.status)       params.set("status", f.status);
    params.set("page", String(pageNum));
    params.set("limit", "20");
    return params;
  }

  function fetchProperties(f?: Record<string, string>, pageNum = 1) {
    const filters = f ?? activeFilters.current;
    if (f) activeFilters.current = f;

    if (pageNum === 1) { setLoading(true); setError(""); }
    else setLoadingMore(true);

    fetch(`/api/properties?${buildParams(filters, pageNum).toString()}`, { credentials: "include" })
      .then(r => r.json())
      .then(result => {
        if (!result.success) throw new Error(result.error || "Erro ao buscar imóveis");
        setProperties(prev => pageNum === 1 ? result.data : [...prev, ...result.data]);
        setPagination(result.pagination);
      })
      .catch(err => { if (pageNum === 1) setError(err.message); })
      .finally(() => {
        if (pageNum === 1) setLoading(false);
        else setLoadingMore(false);
      });
  }

  useEffect(() => { fetchProperties(); }, []);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("success") === "1") {
      setShowSuccess(true);
      window.history.replaceState({}, "", window.location.pathname);
      setTimeout(() => setShowSuccess(false), 4000);
    }
  }, []);

  useEffect(() => {
    if (user?.role !== "agent") return;
    api.listAgios()
      .then((data: any[]) => setHasAgios(data.some((a: any) => a.agent_id === user?.id)))
      .catch(() => setHasAgios(true));
  }, [user?.id]);

  const handleFilter = (e: React.FormEvent) => {
    e.preventDefault();
    const f = { city, sector, ownerName, rooms: roomsFilter, propertyType, condition, status };
    fetchProperties(f, 1);
    setShowFilters(false);
  };

  const handleClear = () => {
    setCity("Águas Lindas"); setSector(""); setOwnerName("");
    setRoomsFilter(""); setPropertyType(""); setCondition(""); setStatus("");
    fetchProperties({ city: "Águas Lindas" }, 1);
  };

  const handleLoadMore = () => {
    if (!pagination || loadingMore) return;
    fetchProperties(undefined, pagination.page + 1);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (window.scrollY === 0) setStartY(e.touches[0].clientY);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!startY) return;
    const distance = e.touches[0].clientY - startY;
    if (distance > 0) { setIsPulling(true); setPullDistance(distance); }
  };

  const handleTouchEnd = async () => {
    if (pullDistance > 80) {
      fetchProperties(undefined, 1);
    }
    setIsPulling(false); setPullDistance(0); setStartY(0);
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const hasMore = pagination ? pagination.page < pagination.totalPages : false;

  const inp = "w-full bg-gray-100 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";
  const lbl = "block text-xs font-semibold text-gray-500 mb-1.5 uppercase tracking-wide";

  return (
    <div className="min-h-screen bg-gray-50 flex justify-center">
      <div className="w-full max-w-md">

        <header className="bg-white sticky top-0 z-10 border-b border-gray-100 px-4 py-3 flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-gray-900">Imóveis</h1>
            <p className="text-xs text-gray-400">
              {user?.name} · <span className="text-blue-600">{user?.role ? (ROLE_LABEL[user.role] ?? user.role) : ""}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            {user?.role === "agent" && (
              <button
                onClick={() => setShowFilters(v => !v)}
                className={`p-2 rounded-xl text-sm font-medium transition active:scale-95 ${showFilters ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-600"}`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2a1 1 0 01-.293.707L13 13.414V19a1 1 0 01-.553.894l-4 2A1 1 0 017 21v-7.586L3.293 6.707A1 1 0 013 6V4z" />
                </svg>
              </button>
            )}
            {user?.role === "admin" && (
              <button onClick={() => navigate("/admin")} className="bg-purple-600 text-white text-xs px-3 py-2 rounded-xl font-semibold active:scale-95 transition">
                Admin
              </button>
            )}
            {user?.role === "owner" && (
              <button onClick={() => navigate("/properties/new")} className="bg-blue-600 text-white text-xs px-3 py-2 rounded-xl font-semibold active:scale-95 transition">
                + Imóvel
              </button>
            )}
            <button onClick={() => navigate("/about")} className="bg-gray-100 text-gray-600 text-xs px-3 py-2 rounded-xl font-medium active:scale-95 transition">
              Sobre
            </button>
            <button onClick={handleLogout} className="bg-gray-100 text-gray-600 text-xs px-3 py-2 rounded-xl font-medium active:scale-95 transition">
              Sair
            </button>
          </div>
        </header>

        <main
          className="px-4 py-4 space-y-4 pb-20"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          style={{
            transform: isPulling ? `translateY(${Math.min(pullDistance * 0.4, 60)}px)` : "translateY(0)",
            transition: isPulling ? "none" : "transform 0.2s ease",
          }}
        >
          {isPulling && (
            <div className="text-center text-xs text-gray-400 py-1 -mt-2">
              {pullDistance > 80 ? "↑ Solte para atualizar" : "↓ Puxe para atualizar"}
            </div>
          )}

          {user?.role === "agent" && hasAgios === false && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-amber-800">Publique seu primeiro ágio!</p>
                <p className="text-xs text-amber-600 mt-0.5">Menos de 30 segundos · resolve no WhatsApp</p>
              </div>
              <button
                onClick={() => navigate("/agios/new")}
                className="bg-amber-500 text-white text-xs font-bold px-4 py-2.5 rounded-xl active:scale-95 transition flex-shrink-0"
              >
                Publicar →
              </button>
            </div>
          )}

          {user?.role === "owner" && !loading && properties.length === 0 && (
            <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-blue-800">Cadastre seu primeiro imóvel</p>
                <p className="text-xs text-blue-600 mt-0.5">Apareça para os corretores da região</p>
              </div>
              <button
                onClick={() => navigate("/properties/new")}
                className="bg-blue-600 text-white text-xs font-bold px-4 py-2.5 rounded-xl active:scale-95 transition flex-shrink-0"
              >
                Adicionar →
              </button>
            </div>
          )}

          {showSuccess && (
            <div className="bg-green-50 border border-green-200 rounded-2xl p-3 flex items-center gap-2">
              <span className="text-green-600 font-bold text-base">✓</span>
              <p className="text-sm font-semibold text-green-700">Imóvel cadastrado com sucesso!</p>
            </div>
          )}

          {user?.role === "agent" && showFilters && (
            <form onSubmit={handleFilter} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-3">
              <p className="text-sm font-semibold text-gray-700">Filtros</p>
              <div>
                <label className={lbl}>Cidade</label>
                <input type="text" value={city} onChange={e => setCity(e.target.value)} placeholder="Ex: São Paulo" className={inp} />
              </div>
              <div>
                <label className={lbl}>Setor</label>
                <SectorAutocomplete value={sector} onChange={setSector} placeholder="Ex: Centro" className={inp} />
              </div>
              <div>
                <label className={lbl}>Nome do Construtor</label>
                <input type="text" value={ownerName} onChange={e => setOwnerName(e.target.value)} placeholder="Ex: João" className={inp} />
              </div>
              <div>
                <label className={lbl}>Quartos disponíveis</label>
                <select value={roomsFilter} onChange={e => setRoomsFilter(e.target.value)} className={inp}>
                  <option value="">Todos</option>
                  <option value="1">1 quarto</option>
                  <option value="2">2 quartos</option>
                  <option value="3">3 quartos</option>
                  <option value="4+">4+ quartos</option>
                </select>
              </div>
              <div>
                <label className={lbl}>Tipo</label>
                <select value={propertyType} onChange={e => setPropertyType(e.target.value)} className={inp}>
                  <option value="">Todos</option>
                  <option value="apartment">Apartamento</option>
                  <option value="house">Casa</option>
                  <option value="duplex">Duplex</option>
                </select>
              </div>
              <div>
                <label className={lbl}>Condição</label>
                <select value={condition} onChange={e => setCondition(e.target.value)} className={inp}>
                  <option value="">Todos</option>
                  <option value="new">Novo</option>
                  <option value="used">Usado</option>
                </select>
              </div>
              <div>
                <label className={lbl}>Status da Obra</label>
                <select value={status} onChange={e => setStatus(e.target.value)} className={inp}>
                  <option value="">Todos</option>
                  <option value="ready">Imóvel pronto</option>
                  <option value="laudo">Aguardando laudo</option>
                  <option value="plan">Na planta</option>
                  <option value="building">Construindo</option>
                </select>
              </div>
              <div className="flex gap-2 pt-1">
                <button type="submit" className="flex-1 bg-blue-600 text-white py-3 rounded-xl font-semibold active:scale-95 transition text-sm">
                  Filtrar
                </button>
                <button type="button" onClick={handleClear} className="flex-1 bg-gray-100 text-gray-700 py-3 rounded-xl font-medium active:scale-95 transition text-sm">
                  Limpar
                </button>
              </div>
            </form>
          )}

          {loading && (
            <div className="text-center py-12 text-gray-400 text-sm">Carregando...</div>
          )}
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">{error}</div>
          )}

          {!loading && properties.length === 0 && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center space-y-3">
              <p className="text-3xl">🏠</p>
              {user?.role === "owner" ? (
                <>
                  <p className="text-gray-800 text-sm font-bold">Nenhum imóvel cadastrado ainda</p>
                  <p className="text-gray-400 text-xs">Adicione seu primeiro imóvel e apareça para os corretores</p>
                  <button
                    onClick={() => navigate("/properties/new")}
                    className="bg-blue-600 text-white px-6 py-3 rounded-xl font-semibold active:scale-95 transition text-sm"
                  >
                    Adicionar imóvel →
                  </button>
                </>
              ) : (
                <>
                  <p className="text-gray-700 text-sm font-bold">Nenhum imóvel encontrado</p>
                  <p className="text-gray-400 text-xs">Tente ajustar os filtros acima</p>
                </>
              )}
            </div>
          )}

          <div className="space-y-3">
            {properties.map(p => (
              <div
                key={p.id}
                onClick={() => navigate(`/properties/${p.id}`)}
                className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 cursor-pointer hover:shadow-md transition active:scale-[0.99] space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-semibold text-gray-900 text-sm leading-snug flex-1">{p.title}</h2>
                  <div className="flex gap-1.5 flex-shrink-0">
                    {p.is_sold_out === 1 && (
                      <span className="text-xs px-2 py-0.5 rounded-lg bg-red-100 text-red-700 font-semibold">
                        Esgotado
                      </span>
                    )}
                    {p.property_type && (
                      <span className="text-xs px-2 py-0.5 rounded-lg bg-blue-100 text-blue-700 font-medium">
                        {TIPO[p.property_type] ?? p.property_type}
                      </span>
                    )}
                  </div>
                </div>

                <p className={`text-base font-bold ${p.price == null ? "text-gray-400 italic text-sm font-normal" : "text-blue-600"}`}>
                  {formatPrice(p.price)}
                </p>

                <p className="text-xs text-gray-500">
                  {p.city}{p.sector ? ` · ${p.sector}` : ""}
                </p>

                <UnitsSummary p={p} />

                {p.owner_name && (
                  <p className="text-xs text-gray-400">{p.owner_name}</p>
                )}

                {user?.role === "agent" && p.notes && (
                  <p className="text-xs text-gray-400 italic border-t border-gray-50 pt-2">
                    {p.notes.length > 80 ? p.notes.slice(0, 80) + "…" : p.notes}
                  </p>
                )}

                {p.updated_at && (
                  <p className="text-xs text-gray-400">{formatRelativeTime(p.updated_at)}</p>
                )}

                {p.phone && user?.id !== p.owner_id && (
                  <div className="flex justify-end pt-1">
                    <a
                      href={`https://wa.me/${p.phone.replace(/\D/g, "")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={e => e.stopPropagation()}
                      className="inline-flex items-center gap-1.5 bg-green-500 text-white text-xs font-semibold px-3 py-1.5 rounded-xl active:scale-95 transition"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5">
                        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
                        <path d="M12 0C5.373 0 0 5.373 0 12c0 2.123.554 4.118 1.528 5.855L.057 23.526a.75.75 0 00.918.918l5.671-1.471A11.943 11.943 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.907 0-3.7-.502-5.248-1.38l-.376-.217-3.868 1.003 1.003-3.868-.217-.376A9.953 9.953 0 012 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/>
                      </svg>
                      WhatsApp
                    </a>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Pagination: load more */}
          {!loading && hasMore && (
            <button
              onClick={handleLoadMore}
              disabled={loadingMore}
              className="w-full py-3 rounded-2xl border border-gray-200 bg-white text-sm font-medium text-gray-600 hover:bg-gray-50 active:scale-[0.99] transition disabled:opacity-50"
            >
              {loadingMore ? "Carregando..." : `Carregar mais · ${pagination!.total - properties.length} restantes`}
            </button>
          )}

          {pagination && pagination.total > 0 && (
            <p className="text-center text-xs text-gray-400 pb-2">
              {properties.length} de {pagination.total} imóveis
            </p>
          )}
        </main>
        <BottomNav />
      </div>
    </div>
  );
}
