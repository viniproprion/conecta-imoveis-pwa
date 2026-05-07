import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/context/useAuth";
import { api } from "@/lib/api";

export default function Register() {
  const { register } = useAuth();
  const [, navigate] = useLocation();
  const [name, setName]       = useState("");
  const [email, setEmail]     = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone]     = useState("");
  const [role, setRole]       = useState<"owner" | "agent">("agent");
  const [error, setError]     = useState("");
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(false);

  // Resend state (shown in pending screen)
  const [resendLoading, setResendLoading] = useState(false);
  const [resendSent, setResendSent]       = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await register(email, password, name, role, phone);
      // register always throws with pending=true (email verification required)
    } catch (err: unknown) {
      const e = err as { pending?: boolean; message?: string };
      if (e?.pending) {
        setPending(true);
      } else {
        setError(e?.message || "Erro ao criar conta");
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

  const inp = "w-full bg-gray-100 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";

  if (pending) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="w-full max-w-sm bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center space-y-4">
          <div className="w-14 h-14 bg-blue-100 rounded-full flex items-center justify-center mx-auto">
            <svg className="w-7 h-7 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-gray-800">Verifique seu email!</h2>
          <p className="text-gray-500 text-sm">
            Enviamos um link de verificação para{" "}
            <span className="font-semibold text-gray-700">{email}</span>.
            <br />Clique no link para ativar sua conta.
          </p>
          <p className="text-gray-400 text-xs">Verifique também sua pasta de spam.</p>

          {resendSent ? (
            <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-xl text-sm">
              Novo link enviado! Verifique sua caixa de entrada.
            </div>
          ) : (
            <button
              onClick={handleResend}
              disabled={resendLoading}
              className="w-full bg-gray-100 text-gray-700 py-3 rounded-xl font-medium text-sm active:scale-95 transition disabled:opacity-50 border border-gray-200"
            >
              {resendLoading ? "Reenviando..." : "Reenviar email de verificação"}
            </button>
          )}

          <button
            onClick={() => navigate("/login")}
            className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold active:scale-95 transition"
          >
            Já verifiquei — Entrar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-gray-900">Criar Conta</h1>
          <p className="text-sm text-gray-500 mt-1">Preencha seus dados para começar</p>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
              {error}
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Nome</label>
              <input type="text" value={name} onChange={e => setName(e.target.value)} required className={inp} placeholder="Seu nome completo" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Email</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} required className={inp} placeholder="seu@email.com" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Senha</label>
              <input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} className={inp} placeholder="Mínimo 8 caracteres" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Telefone</label>
              <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} required placeholder="+55 11 91234-5678" className={inp} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Perfil</label>
              <select value={role} onChange={e => setRole(e.target.value as "owner" | "agent")} className={inp}>
                <option value="agent">Corretor</option>
                <option value="owner">Construtor</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold active:scale-95 transition disabled:opacity-50 mt-2"
            >
              {loading ? "Criando..." : "Criar Conta"}
            </button>
          </form>
        </div>

        <p className="mt-6 text-sm text-gray-600 text-center">
          Já tem conta?{" "}
          <a href="/login" className="text-blue-600 font-medium hover:underline" onClick={e => { e.preventDefault(); navigate("/login"); }}>
            Entrar
          </a>
        </p>
      </div>
    </div>
  );
}
