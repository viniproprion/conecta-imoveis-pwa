import { useState } from "react";
import { useLocation, useSearch } from "wouter";
import { api } from "@/lib/api";

type State = "form" | "success" | "expired" | "invalid" | "no_token";

export default function ResetPassword() {
  const [, navigate] = useLocation();
  const search = useSearch();
  const token  = new URLSearchParams(search).get("token") ?? "";

  const [state, setState]       = useState<State>(token ? "form" : "no_token");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm]   = useState("");
  const [error, setError]       = useState("");
  const [loading, setLoading]   = useState(false);

  const inp = "w-full bg-gray-100 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password !== confirm) { setError("As senhas não coincidem"); return; }
    if (password.length < 8)  { setError("A senha deve ter pelo menos 8 caracteres"); return; }

    setLoading(true);
    try {
      await api.resetPassword(token, password);
      setState("success");
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      if (e?.code === "TOKEN_EXPIRED") setState("expired");
      else if (e?.code === "TOKEN_INVALID") setState("invalid");
      else setError(e?.message || "Erro ao redefinir senha");
    } finally {
      setLoading(false);
    }
  };

  const card = "min-h-screen bg-gray-50 flex items-center justify-center px-4";
  const box  = "w-full max-w-sm bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center space-y-4";

  if (state === "success") {
    return (
      <div className={card}>
        <div className={box}>
          <div className="w-14 h-14 bg-green-100 rounded-full flex items-center justify-center mx-auto">
            <svg className="w-7 h-7 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-gray-800">Senha redefinida!</h2>
          <p className="text-gray-500 text-sm">Sua nova senha foi salva. Você já pode entrar.</p>
          <button
            onClick={() => navigate("/login")}
            className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold active:scale-95 transition"
          >
            Ir ao login
          </button>
        </div>
      </div>
    );
  }

  if (state === "expired") {
    return (
      <div className={card}>
        <div className={box}>
          <div className="w-14 h-14 bg-yellow-100 rounded-full flex items-center justify-center mx-auto">
            <svg className="w-7 h-7 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-gray-800">Link expirado</h2>
          <p className="text-gray-500 text-sm">Este link de recuperação expirou (válido por 15 minutos). Solicite um novo.</p>
          <button onClick={() => navigate("/forgot-password")} className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold active:scale-95 transition">
            Solicitar novo link
          </button>
        </div>
      </div>
    );
  }

  if (state === "invalid" || state === "no_token") {
    return (
      <div className={card}>
        <div className={box}>
          <div className="w-14 h-14 bg-red-100 rounded-full flex items-center justify-center mx-auto">
            <svg className="w-7 h-7 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-gray-800">Link inválido</h2>
          <p className="text-gray-500 text-sm">
            {state === "no_token"
              ? "Nenhum token encontrado. Use o link enviado ao seu email."
              : "Este link é inválido ou já foi utilizado."}
          </p>
          <button onClick={() => navigate("/forgot-password")} className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold active:scale-95 transition">
            Solicitar novo link
          </button>
        </div>
      </div>
    );
  }

  // state === "form"
  return (
    <div className={card}>
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-gray-900">Nova senha</h1>
          <p className="text-sm text-gray-500 mt-1">Defina sua nova senha de acesso</p>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
              {error}
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Nova senha</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                minLength={8}
                className={inp}
                placeholder="Mínimo 8 caracteres"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Confirmar senha</label>
              <input
                type="password"
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                required
                className={inp}
                placeholder="Repita a nova senha"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold active:scale-95 transition disabled:opacity-50 mt-2"
            >
              {loading ? "Salvando..." : "Salvar nova senha"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
