import { useState } from "react";
import { useLocation } from "wouter";
import { api } from "@/lib/api";

export default function ForgotPassword() {
  const [, navigate] = useLocation();
  const [email, setEmail]   = useState("");
  const [sent, setSent]     = useState(false);
  const [loading, setLoading] = useState(false);

  const inp = "w-full bg-gray-100 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.forgotPassword(email);
    } catch {
      // intentionally ignored — always show success for security
    } finally {
      setSent(true);
      setLoading(false);
    }
  };

  if (sent) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="w-full max-w-sm bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center space-y-4">
          <div className="w-14 h-14 bg-blue-100 rounded-full flex items-center justify-center mx-auto">
            <svg className="w-7 h-7 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-gray-800">Email enviado!</h2>
          <p className="text-gray-500 text-sm">
            Se <strong>{email}</strong> estiver cadastrado, você receberá as instruções de recuperação em breve.
          </p>
          <p className="text-gray-400 text-xs">Verifique também sua pasta de spam.</p>
          <button
            onClick={() => navigate("/login")}
            className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold active:scale-95 transition"
          >
            Voltar ao login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-gray-900">Esqueci minha senha</h1>
          <p className="text-sm text-gray-500 mt-1">Informe seu email e enviaremos um link de recuperação</p>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-4">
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
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold active:scale-95 transition disabled:opacity-50 mt-2"
            >
              {loading ? "Enviando..." : "Enviar link de recuperação"}
            </button>
          </form>
        </div>

        <p className="mt-6 text-sm text-gray-600 text-center">
          Lembrou a senha?{" "}
          <a
            href="/login"
            className="text-blue-600 font-medium hover:underline"
            onClick={e => { e.preventDefault(); navigate("/login"); }}
          >
            Entrar
          </a>
        </p>
      </div>
    </div>
  );
}
