import { useEffect, useState, useMemo } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { useAuth } from "@/context/useAuth";
import { api } from "@/lib/api";
import ConfirmModal from "@/components/ConfirmModal";

interface SiteSettings {
  hero_title: string;
  hero_subtitle: string;
  cta_text: string;
  about_text: string;
}

const SETTINGS_DEFAULTS: SiteSettings = {
  hero_title:    "A plataforma do corretor moderno",
  hero_subtitle: "Corretores e construtores — publique imóveis e ágios, e feche negócios mais rápido.",
  cta_text:      "Criar conta grátis",
  about_text:    "",
};

interface UserRow {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  status: string;
  created_at: string;
  property_count: number;
}

const STATUS_COLORS: Record<string, string> = {
  active:  "bg-green-100 text-green-700",
  pending: "bg-yellow-100 text-yellow-700",
  blocked: "bg-red-100 text-red-700",
};

interface SectorRow {
  id: string;
  name: string;
}

interface ConfirmAction {
  message: string;
  title?: string;
  destructive?: boolean;
  onConfirm: () => void;
}

export default function AdminPanel() {
  const { user, logout } = useAuth();
  const [, navigate] = useLocation();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<"owner" | "agent">("owner");
  const [searchQuery, setSearchQuery] = useState("");
  const [editingPhone, setEditingPhone] = useState<string | null>(null);
  const [editPhoneValue, setEditPhoneValue] = useState("");
  const [editingName, setEditingName] = useState<string | null>(null);
  const [editNameValue, setEditNameValue] = useState("");

  const [sectors, setSectors] = useState<SectorRow[]>([]);
  const [newSector, setNewSector] = useState("");
  const [sectorMsg, setSectorMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [sectorLoading, setSectorLoading] = useState(false);
  const [confirmDeleteSectorId, setConfirmDeleteSectorId] = useState<string | null>(null);
  const [deletingSectorId, setDeletingSectorId] = useState<string | null>(null);

  const [pendingStatusId, setPendingStatusId] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwdMsg, setPwdMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [pwdLoading, setPwdLoading] = useState(false);

  const [newEmail, setNewEmail] = useState("");
  const [emailMsg, setEmailMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [emailLoading, setEmailLoading] = useState(false);

  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);

  const [siteSettings, setSiteSettings] = useState<SiteSettings>(SETTINGS_DEFAULTS);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  function fetchSettings() {
    api.adminGetSettings()
      .then((data: any) => {
        setSiteSettings({
          hero_title:    data?.hero_title    ?? SETTINGS_DEFAULTS.hero_title,
          hero_subtitle: data?.hero_subtitle ?? SETTINGS_DEFAULTS.hero_subtitle,
          cta_text:      data?.cta_text      ?? SETTINGS_DEFAULTS.cta_text,
          about_text:    data?.about_text    ?? SETTINGS_DEFAULTS.about_text,
        });
      })
      .catch(() => {});
  }

  function fetchUsers() {
    setLoading(true);
    api.adminListUsers()
      .then((data: any) => {
        setUsers(Array.isArray(data) ? data : (data?.users ?? []));
        setLoading(false);
      })
      .catch(() => { setError("Erro ao carregar usuários"); setLoading(false); });
  }

  function fetchSectors() {
    api.adminListSectors()
      .then((data: any) => setSectors(Array.isArray(data) ? data : (data?.sectors ?? [])))
      .catch(() => {});
  }

  useEffect(() => { fetchUsers(); fetchSectors(); fetchSettings(); }, []);

  const filteredUsers = useMemo(() => {
    return users.filter(u => {
      if (u.role !== activeTab) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || (u.phone ?? "").toLowerCase().includes(q);
    });
  }, [users, activeTab, searchQuery]);

  const handleAddSector = async (e: React.FormEvent) => {
    e.preventDefault();
    setSectorMsg(null);
    setSectorLoading(true);
    try {
      await api.adminAddSector(newSector);
      setNewSector("");
      fetchSectors();
    } catch (err: any) {
      setSectorMsg({ type: "error", text: err.message || "Erro ao adicionar setor" });
    } finally {
      setSectorLoading(false);
    }
  };

  const handleDeleteSector = (id: string) => {
    setConfirmDeleteSectorId(id);
  };

  const confirmDeleteSector = async () => {
    if (!confirmDeleteSectorId) return;
    const id = confirmDeleteSectorId;
    setConfirmDeleteSectorId(null);
    setDeletingSectorId(id);
    try {
      await api.adminDeleteSector(id);
      fetchSectors();
    } catch (err: any) {
      toast.error(err.message || "Erro ao remover setor");
    } finally {
      setDeletingSectorId(null);
    }
  };

  const saveName = async (id: string) => {
    const trimmed = editNameValue.trim();
    if (!trimmed) return;
    try {
      await api.adminSaveName(id, trimmed);
      setUsers(prev => prev.map(u => u.id === id ? { ...u, name: trimmed } : u));
    } catch (err: any) {
      toast.error(err.message || "Erro ao salvar nome");
    } finally {
      setEditingName(null);
    }
  };

  const savePhone = async (id: string) => {
    const trimmed = editPhoneValue.trim();
    if (!trimmed) return;
    try {
      await api.adminSavePhone(id, trimmed);
      setUsers(prev => prev.map(u => u.id === id ? { ...u, phone: trimmed } : u));
    } catch (err: any) {
      toast.error(err.message || "Erro ao salvar telefone");
    } finally {
      setEditingPhone(null);
    }
  };

  async function setStatus(id: string, status: string) {
    if (pendingStatusId === id) return;
    setPendingStatusId(id);
    try {
      await api.adminSetStatus(id, status);
      fetchUsers();
    } catch (err: any) {
      toast.error(err.message || "Erro ao atualizar status");
    } finally {
      setPendingStatusId(null);
    }
  }

  async function resetPassword(id: string, name: string) {
    setConfirmAction({
      title: "Resetar senha",
      message: `Resetar a senha de "${name}"? Uma senha temporária será gerada.`,
      onConfirm: async () => {
        setConfirmAction(null);
        try {
          const result = await api.adminResetPassword(id) as any;
          const tempPwd = result?.tempPassword ?? result?.data?.tempPassword;
          if (tempPwd) {
            toast.success(`Nova senha de ${name}: ${tempPwd}`, { duration: 15000 });
          } else {
            toast.success("Senha resetada com sucesso");
          }
        } catch (err: any) {
          toast.error(err.message || "Erro ao resetar senha");
        }
      },
    });
  }

  async function deleteUser(id: string, name: string) {
    setConfirmAction({
      title: "Eliminar usuário",
      message: `Isso irá apagar o usuário "${name}" e TODOS os imóveis dele permanentemente. Esta ação não pode ser desfeita.`,
      destructive: true,
      onConfirm: async () => {
        setConfirmAction(null);
        try {
          await api.adminDeleteUser(id);
          fetchUsers();
        } catch (err: any) {
          toast.error(err.message || "Erro ao eliminar usuário");
        }
      },
    });
  }

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsMsg(null);
    setSettingsLoading(true);
    try {
      await api.adminSaveSettings(siteSettings);
      setSettingsMsg({ type: "success", text: "Configurações salvas com sucesso!" });
    } catch (err: any) {
      setSettingsMsg({ type: "error", text: err.message || "Erro ao salvar configurações" });
    } finally {
      setSettingsLoading(false);
    }
  };

  const handleLogout = async () => { await logout(); navigate("/login"); };

  const handleChangeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailMsg(null);
    setEmailLoading(true);
    try {
      const result = await api.authChangeEmail(newEmail) as any;
      setEmailMsg({ type: "success", text: `Email atualizado para ${result?.email ?? newEmail}` });
      setNewEmail("");
    } catch (err: any) {
      setEmailMsg({ type: "error", text: err.message || "Erro ao atualizar email" });
    } finally {
      setEmailLoading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMsg(null);
    if (newPassword !== confirmPassword) {
      setPwdMsg({ type: "error", text: "As senhas não coincidem" });
      return;
    }
    setPwdLoading(true);
    try {
      await api.authChangePassword(currentPassword, newPassword);
      setPwdMsg({ type: "success", text: "Senha atualizada com sucesso!" });
      setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
    } catch (err: any) {
      setPwdMsg({ type: "error", text: err.message || "Erro ao atualizar senha" });
    } finally {
      setPwdLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <ConfirmModal
        open={!!confirmAction}
        title={confirmAction?.title}
        message={confirmAction?.message ?? ""}
        destructive={confirmAction?.destructive}
        confirmLabel={confirmAction?.destructive ? "Eliminar" : "Confirmar"}
        onConfirm={() => confirmAction?.onConfirm()}
        onCancel={() => setConfirmAction(null)}
      />
      <ConfirmModal
        open={!!confirmDeleteSectorId}
        title="Remover setor"
        message="Tem certeza que deseja remover este setor? Imóveis associados não serão afetados."
        confirmLabel="Remover"
        destructive
        onConfirm={confirmDeleteSector}
        onCancel={() => setConfirmDeleteSectorId(null)}
      />

      <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate("/properties")} className="text-gray-400 hover:text-gray-600">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <h1 className="text-xl font-bold text-gray-800">Painel Admin</h1>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-500">{user?.email}</span>
          <button onClick={handleLogout} className="text-sm text-red-600 hover:underline">Sair</button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8">
        {loading && <p className="text-gray-500 text-sm">A carregar utilizadores...</p>}
        {error && <p className="text-red-600 text-sm">{error}</p>}

        {!loading && !error && (
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <div className="px-6 pt-4 pb-3 border-b border-gray-100 space-y-3">
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Buscar por nome ou email"
                className="w-full max-w-sm border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <div className="flex items-center gap-4">
                {(["owner", "agent"] as const).map(t => (
                  <button
                    key={t}
                    onClick={() => setActiveTab(t)}
                    className={`text-sm font-medium pb-1 border-b-2 transition-colors ${
                      activeTab === t
                        ? "border-blue-600 text-blue-600"
                        : "border-transparent text-gray-500 hover:text-gray-700"
                    }`}
                  >
                    {t === "owner"
                      ? `Construtores (${users.filter(u => u.role === "owner").length})`
                      : `Corretores (${users.filter(u => u.role === "agent").length})`}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto w-full">
              <table className="w-full text-sm min-w-[800px]">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Nome</th>
                    <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Email</th>
                    <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Telefone</th>
                    <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Status</th>
                    {activeTab === "owner" && (
                      <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Imóveis</th>
                    )}
                    <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={activeTab === "owner" ? 6 : 5} className="px-6 py-8 text-center text-sm text-gray-400">
                        Nenhum usuário encontrado
                      </td>
                    </tr>
                  ) : null}
                  {filteredUsers.map(u => (
                    <tr key={u.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 font-medium text-gray-800">
                        {editingName === u.id ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={editNameValue}
                              onChange={e => setEditNameValue(e.target.value)}
                              onKeyDown={e => { if (e.key === "Enter") saveName(u.id); if (e.key === "Escape") setEditingName(null); }}
                              autoFocus
                              className="border border-gray-300 rounded px-2 py-1 text-xs w-36 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                            <button onClick={() => saveName(u.id)} className="text-xs text-green-600 hover:text-green-800 font-medium">✓</button>
                            <button onClick={() => setEditingName(null)} className="text-xs text-gray-400 hover:text-gray-600">✕</button>
                          </div>
                        ) : (
                          <button
                            onClick={() => { setEditingName(u.id); setEditNameValue(u.name); }}
                            className="hover:text-blue-600 text-left group"
                          >
                            {u.name}
                            <span className="ml-1 text-xs text-gray-300 group-hover:text-blue-400">✎</span>
                          </button>
                        )}
                      </td>
                      <td className="px-6 py-4 text-gray-600">{u.email}</td>
                      <td className="px-6 py-4">
                        {editingPhone === u.id ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="tel"
                              value={editPhoneValue}
                              onChange={e => setEditPhoneValue(e.target.value)}
                              onKeyDown={e => { if (e.key === "Enter") savePhone(u.id); if (e.key === "Escape") setEditingPhone(null); }}
                              autoFocus
                              className="border border-gray-300 rounded px-2 py-1 text-xs w-32 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                            <button onClick={() => savePhone(u.id)} className="text-xs text-green-600 hover:text-green-800 font-medium">✓</button>
                            <button onClick={() => setEditingPhone(null)} className="text-xs text-gray-400 hover:text-gray-600">✕</button>
                          </div>
                        ) : (
                          <button
                            onClick={() => { setEditingPhone(u.id); setEditPhoneValue(u.phone ?? ""); }}
                            className="text-gray-600 hover:text-blue-600 text-left group"
                          >
                            {u.phone || <span className="text-gray-400">—</span>}
                            <span className="ml-1 text-xs text-gray-300 group-hover:text-blue-400">✎</span>
                          </button>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[u.status] ?? "bg-gray-100 text-gray-600"}`}>
                          {u.status === "active" ? "Ativo" : u.status === "pending" ? "Pendente" : "Bloqueado"}
                        </span>
                      </td>
                      {activeTab === "owner" && (
                        <td className="px-6 py-4 text-gray-700 font-medium">{u.property_count}</td>
                      )}
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2 flex-wrap">
                          {u.status === "pending" && (
                            <button
                              onClick={() => setStatus(u.id, "active")}
                              disabled={pendingStatusId === u.id}
                              className="px-3 py-1 text-xs font-medium bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {pendingStatusId === u.id ? "…" : "Aprovar"}
                            </button>
                          )}
                          {u.status === "active" && u.role !== "admin" && (
                            <button
                              onClick={() => setStatus(u.id, "blocked")}
                              disabled={pendingStatusId === u.id}
                              className="px-3 py-1 text-xs font-medium bg-orange-500 text-white rounded hover:bg-orange-600 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {pendingStatusId === u.id ? "…" : "Bloquear"}
                            </button>
                          )}
                          {u.status === "blocked" && (
                            <button
                              onClick={() => setStatus(u.id, "active")}
                              disabled={pendingStatusId === u.id}
                              className="px-3 py-1 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {pendingStatusId === u.id ? "…" : "Reativar"}
                            </button>
                          )}
                          {u.id !== user?.id && (
                            <button
                              onClick={() => resetPassword(u.id, u.name)}
                              className="px-3 py-1 text-xs font-medium border border-gray-300 text-gray-600 rounded hover:bg-gray-50"
                            >
                              Resetar senha
                            </button>
                          )}
                          {u.id !== user?.id && (
                            <button
                              onClick={() => deleteUser(u.id, u.name)}
                              className="px-3 py-1 text-xs font-medium border border-red-300 text-red-600 rounded hover:bg-red-50"
                            >
                              Eliminar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="bg-white rounded-lg border border-gray-200 mt-8">
          <div className="px-6 py-4 border-b border-gray-100">
            <h2 className="font-semibold text-gray-700">Setores</h2>
          </div>
          <div className="px-6 py-5 space-y-4">
            <form onSubmit={handleAddSector} className="flex gap-2 max-w-sm">
              <input
                type="text"
                value={newSector}
                onChange={e => { setNewSector(e.target.value); setSectorMsg(null); }}
                placeholder="Novo setor"
                className="flex-1 border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={sectorLoading || !newSector.trim()}
                className="bg-blue-600 text-white text-sm px-4 py-2 rounded font-medium hover:bg-blue-700 disabled:opacity-50"
              >
                Adicionar
              </button>
            </form>
            {sectorMsg && (
              <p className={`text-sm ${sectorMsg.type === "error" ? "text-red-600" : "text-green-600"}`}>
                {sectorMsg.text}
              </p>
            )}
            {sectors.length === 0 ? (
              <p className="text-sm text-gray-400">Nenhum setor cadastrado.</p>
            ) : (
              <ul className="divide-y divide-gray-100 max-w-sm border border-gray-200 rounded">
                {sectors.map(s => (
                  <li key={s.id} className="flex items-center justify-between px-3 py-2 text-sm text-gray-700">
                    <span>{s.name}</span>
                    <button
                      onClick={() => handleDeleteSector(s.id)}
                      disabled={deletingSectorId === s.id}
                      className="text-red-500 hover:text-red-700 text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {deletingSectorId === s.id ? "…" : "Eliminar"}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 mt-8">
          <div className="px-6 py-4 border-b border-gray-100">
            <h2 className="font-semibold text-gray-700">Alterar email</h2>
          </div>
          <form onSubmit={handleChangeEmail} className="px-6 py-5 space-y-4 max-w-sm">
            {emailMsg && (
              <div className={`px-4 py-2 rounded text-sm ${emailMsg.type === "success" ? "bg-green-50 border border-green-200 text-green-700" : "bg-red-50 border border-red-200 text-red-700"}`}>
                {emailMsg.text}
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Novo email</label>
              <input
                type="email"
                value={newEmail}
                onChange={e => setNewEmail(e.target.value)}
                required
                placeholder={user?.email}
                className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button
              type="submit"
              disabled={emailLoading}
              className="bg-blue-600 text-white text-sm px-5 py-2 rounded font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {emailLoading ? "A atualizar..." : "Atualizar email"}
            </button>
          </form>
        </div>

        {/* ── Configurações do Site ──────────────────────────────────────── */}
        <div className="bg-white rounded-lg border border-gray-200 mt-8">
          <div className="px-6 py-4 border-b border-gray-100 flex items-center gap-2">
            <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
            <h2 className="font-semibold text-gray-700">Configurações do Site</h2>
          </div>
          <form onSubmit={handleSaveSettings} className="px-6 py-5 space-y-5 max-w-2xl">
            {settingsMsg && (
              <div className={`px-4 py-2 rounded text-sm ${settingsMsg.type === "success" ? "bg-green-50 border border-green-200 text-green-700" : "bg-red-50 border border-red-200 text-red-700"}`}>
                {settingsMsg.text}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Título Principal (Hero)
                </label>
                <input
                  type="text"
                  value={siteSettings.hero_title}
                  onChange={e => setSiteSettings(s => ({ ...s, hero_title: e.target.value }))}
                  placeholder={SETTINGS_DEFAULTS.hero_title}
                  className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-gray-400 mt-1">O texto de destaque no topo da página inicial.</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Texto do Botão (CTA)
                </label>
                <input
                  type="text"
                  value={siteSettings.cta_text}
                  onChange={e => setSiteSettings(s => ({ ...s, cta_text: e.target.value }))}
                  placeholder={SETTINGS_DEFAULTS.cta_text}
                  className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-gray-400 mt-1">Ex: "Ver Imóveis", "Explorar Lançamentos".</p>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Subtítulo (Hero Subtitle)
              </label>
              <input
                type="text"
                value={siteSettings.hero_subtitle}
                onChange={e => setSiteSettings(s => ({ ...s, hero_subtitle: e.target.value }))}
                placeholder={SETTINGS_DEFAULTS.hero_subtitle}
                className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-gray-400 mt-1">A descrição logo abaixo do título principal.</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Seção "Sobre Nós"
              </label>
              <textarea
                value={siteSettings.about_text}
                onChange={e => setSiteSettings(s => ({ ...s, about_text: e.target.value }))}
                placeholder="Conte a história e os valores da empresa (aparece na página inicial se preenchido)."
                rows={5}
                className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
              />
              <p className="text-xs text-gray-400 mt-1">Deixe em branco para ocultar a seção.</p>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={settingsLoading}
                className="bg-blue-600 text-white text-sm px-6 py-2 rounded font-medium hover:bg-blue-700 disabled:opacity-50 transition"
              >
                {settingsLoading ? "Salvando..." : "Salvar configurações"}
              </button>
              <button
                type="button"
                onClick={() => { setSiteSettings(SETTINGS_DEFAULTS); setSettingsMsg(null); }}
                className="text-sm text-gray-500 hover:text-gray-700 underline underline-offset-2"
              >
                Restaurar padrão
              </button>
            </div>
          </form>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 mt-8">
          <div className="px-6 py-4 border-b border-gray-100">
            <h2 className="font-semibold text-gray-700">Alterar senha</h2>
          </div>
          <form onSubmit={handleChangePassword} className="px-6 py-5 space-y-4 max-w-sm">
            {pwdMsg && (
              <div className={`px-4 py-2 rounded text-sm ${pwdMsg.type === "success" ? "bg-green-50 border border-green-200 text-green-700" : "bg-red-50 border border-red-200 text-red-700"}`}>
                {pwdMsg.text}
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Senha atual</label>
              <input
                type="password"
                value={currentPassword}
                onChange={e => setCurrentPassword(e.target.value)}
                required
                className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Nova senha</label>
              <input
                type="password"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                required
                className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Confirmar nova senha</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                required
                className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button
              type="submit"
              disabled={pwdLoading}
              className="bg-blue-600 text-white text-sm px-5 py-2 rounded font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {pwdLoading ? "A atualizar..." : "Atualizar senha"}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
