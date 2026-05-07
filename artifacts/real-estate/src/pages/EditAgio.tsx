import { useState, useEffect } from "react";
import { useLocation, useParams } from "wouter";
import { useAuth } from "@/context/useAuth";
import { api } from "@/lib/api";

export default function EditAgio() {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const { id } = useParams<{ id: string }>();

  const [title, setTitle] = useState("");
  const [priceCents, setPriceCents] = useState(0);
  const [propertyType, setPropertyType] = useState("");
  const [sector, setSector] = useState("");
  const [bedrooms, setBedrooms] = useState("");
  const [hasBalcony, setHasBalcony] = useState(false);
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const formatBRL = (cents: number) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);

  const handlePriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/\D/g, "");
    setPriceCents(Number(digits));
  };

  useEffect(() => {
    api.getAgio(id)
      .then((data: any) => {
        setTitle(data.title);
        setPriceCents(Math.round(data.price * 100));
        setPropertyType(data.property_type ?? "");
        setSector(data.sector ?? "");
        setBedrooms(data.bedrooms != null ? String(data.bedrooms) : "");
        setHasBalcony(data.has_balcony);
        setDescription(data.description ?? "");
        setImageUrl(data.image_url ?? "");
      })
      .catch(() => setError("Ágio não encontrado."))
      .finally(() => setLoading(false));
  }, [id]);

  if (!user || user.role !== "agent") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-gray-600">Apenas corretores podem editar ágios.</p>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!priceCents || priceCents <= 0) {
      setError("Informe um valor de ágio válido.");
      return;
    }
    setSaving(true);
    try {
      await api.updateAgio(id, {
        title,
        price: priceCents / 100,
        property_type: propertyType || null,
        sector: sector || null,
        bedrooms: bedrooms ? Number(bedrooms) : null,
        has_balcony: hasBalcony,
        description: description || null,
        image_url: imageUrl || null,
      });
      setSaved(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (saved) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 w-full max-w-sm text-center space-y-5">
          <div className="w-16 h-16 bg-green-100 rounded-2xl flex items-center justify-center mx-auto">
            <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <div>
            <p className="text-lg font-bold text-gray-900">Ágio atualizado!</p>
            <p className="text-sm text-gray-500 mt-1">As alterações foram salvas com sucesso.</p>
          </div>
          <button
            onClick={() => navigate("/agios?tab=meus")}
            className="w-full bg-amber-500 text-white py-3 rounded-xl font-semibold active:scale-95 transition"
          >
            Ver Meus Ágios
          </button>
        </div>
      </div>
    );
  }

  const inp = "w-full bg-gray-100 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400";
  const lbl = "block text-sm font-medium text-gray-700 mb-1.5";
  const card = "bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-4";
  const sectionTitle = "text-xs font-bold text-gray-500 uppercase tracking-wider mb-3";

  return (
    <div className="min-h-screen bg-gray-50 flex justify-center">
      <div className="w-full max-w-md">

        <header className="bg-white sticky top-0 z-10 border-b border-gray-100 px-4 py-3 flex items-center gap-3">
          <button
            onClick={() => navigate("/agios")}
            className="text-gray-400 hover:text-gray-600 transition active:scale-95 p-1"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div>
            <h1 className="text-lg font-bold text-gray-900">Editar Ágio</h1>
            <p className="text-xs text-gray-400">Atualize as informações</p>
          </div>
        </header>

        {loading ? (
          <div className="text-center py-12 text-gray-400 text-sm">Carregando...</div>
        ) : (
          <main className="px-4 py-4">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm mb-4">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">

              <div className={card}>
                <p className={sectionTitle}>O essencial</p>

                <div>
                  <label className={lbl}>Título *</label>
                  <input
                    type="text"
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    required
                    placeholder="Ex: Ap 2Q Setor Sul — ágio urgente"
                    className={inp}
                  />
                </div>

                <div>
                  <label className={lbl}>Tipo de imóvel</label>
                  <div className="flex flex-wrap gap-2">
                    {["Casa", "Apartamento", "Duplex", "Lote"].map(t => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setPropertyType(v => v === t ? "" : t)}
                        className={`text-xs px-3 py-2 rounded-xl font-medium transition active:scale-95 ${
                          propertyType === t
                            ? "bg-amber-500 text-white"
                            : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className={lbl}>Valor do Ágio *</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={priceCents ? formatBRL(priceCents) : ""}
                    onChange={handlePriceChange}
                    placeholder="R$ 0,00"
                    className={inp}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={lbl}>Setor</label>
                    <input
                      type="text"
                      value={sector}
                      onChange={e => setSector(e.target.value)}
                      placeholder="Ex: Setor Sul"
                      className={inp}
                    />
                  </div>
                  <div>
                    <label className={lbl}>Quartos</label>
                    <input
                      type="number"
                      value={bedrooms}
                      onChange={e => setBedrooms(e.target.value)}
                      min="1"
                      placeholder="Ex: 2"
                      className={inp}
                    />
                  </div>
                </div>

                <label className="flex items-center gap-3 cursor-pointer select-none">
                  <div className="relative">
                    <input
                      type="checkbox"
                      checked={hasBalcony}
                      onChange={e => setHasBalcony(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-6 bg-gray-200 rounded-full peer peer-checked:bg-amber-500 transition-colors" />
                    <div className="absolute left-1 top-1 w-4 h-4 bg-white rounded-full shadow transition-transform peer-checked:translate-x-4" />
                  </div>
                  <span className="text-sm font-medium text-gray-700">Tem varanda</span>
                </label>
              </div>

              <div className={card}>
                <p className={sectionTitle}>Detalhes (opcional)</p>

                <div>
                  <label className={lbl}>Descrição</label>
                  <textarea
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    placeholder="Ex: Prestações em dia, documentação ok. Urgente!"
                    rows={3}
                    className={inp}
                  />
                </div>

                <div>
                  <label className={lbl}>URL da Imagem</label>
                  <input
                    type="url"
                    value={imageUrl}
                    onChange={e => setImageUrl(e.target.value)}
                    placeholder="https://..."
                    className={inp}
                  />
                  {imageUrl && (
                    <img
                      src={imageUrl}
                      alt="Preview"
                      className="mt-2 w-full h-40 object-cover rounded-xl bg-gray-100"
                      onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
                    />
                  )}
                </div>
              </div>

              <div className="space-y-2 pb-6">
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full bg-amber-500 text-white py-3 rounded-xl font-semibold active:scale-95 transition disabled:opacity-50"
                >
                  {saving ? "Salvando..." : "Salvar Alterações"}
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/agios?tab=meus")}
                  className="w-full bg-gray-100 text-gray-700 py-3 rounded-xl font-medium active:scale-95 transition"
                >
                  Cancelar
                </button>
              </div>

            </form>
          </main>
        )}
      </div>
    </div>
  );
}
