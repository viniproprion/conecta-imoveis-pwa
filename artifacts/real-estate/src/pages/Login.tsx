import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/context/useAuth";
import { api } from "@/lib/api";

export default function Login() {
  const { login } = useAuth();
  const [, navigate] = useLocation();
  const [email, setEmail]     = useState("");
  const [password, setPassword] = useState("");
  const [error, setError]     = useState("");
  const [loading, setLoading] = useState(false);

  // Email-not-verified state
  const [needsVerification, setNeedsVerification] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendSent, setResendSent]       = useState(false);

  const inp = "w-full bg-gray-100 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNeedsVerification(false);
    setResendSent(false);
    setLoading(true);
    try {
      const userData = await login(email, password);
      if ((userData as unknown as { forcePasswordChange?: boolean })?.forcePasswordChange) {
        navigate("/change-password");
      } else {
        navigate("/properties");
      }
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      if (e?.code === "EMAIL_NOT_VERIFIED") {
        setNeedsVerification(true);
      } else {
        setError(e?.message || "Erro ao entrar");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setResendLoading(true);
    try {
      await api.resendVerification(email);
    } catch {
      // always show success for security
    } finally {
      setResendSent(true);
      setResendLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-gray-900">Bem-vindo</h1>
          <p className="text-sm text-gray-500 mt-1">Entre na sua conta</p>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
              {error}
            </div>
          )}

          {needsVerification && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 space-y-3">
              <p className="text-yellow-800 text-sm font-medium">
                Email não verificado
              </p>
              <p className="text-yellow-700 text-sm">
                Verifique sua caixa de entrada e clique no link que enviamos para <strong>{email}</strong>.
              </p>
              {resendSent ? (
                <p className="text-green-700 text-sm font-medium">
                  Novo link enviado! Verifique sua caixa de entrada.
                </p>
              ) : (
                <button
                  onClick={handleResend}
                  disabled={resendLoading}
                  className="w-full bg-yellow-100 text-yellow-800 py-2 rounded-lg text-sm font-medium border border-yellow-300 active:scale-95 transition disabled:opacity-50"
                >
                  {resendLoading ? "Enviando..." : "Reenviar email de verificação"}
                </button>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Email</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                className={inp}
                placeholder="seu@email.com"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Senha</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                className={inp}
                placeholder="••••••••"
              />
            </div>
            <div className="text-right">
              <a
                href="/forgot-password"
                className="text-sm text-blue-600 hover:underline"
                onClick={e => { e.preventDefault(); navigate("/forgot-password"); }}
              >
                Esqueci minha senha
              </a>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold active:scale-95 transition disabled:opacity-50 mt-2"
            >
              {loading ? "Entrando..." : "Entrar"}
            </button>
          </form>
        </div>

        <p className="mt-6 text-sm text-gray-600 text-center">
          Não tem conta?{" "}
          <a href="/register" className="text-blue-600 font-medium hover:underline" onClick={e => { e.preventDefault(); navigate("/register"); }}>
            Cadastrar-se
          </a>
        </p>
      </div>
    </div>
  );
}
