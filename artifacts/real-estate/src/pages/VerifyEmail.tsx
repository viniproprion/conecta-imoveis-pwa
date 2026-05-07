import { useEffect, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { api } from "@/lib/api";

type State = "loading" | "ok" | "already" | "expired" | "invalid" | "no_token";

export default function VerifyEmail() {
  const [, navigate] = useLocation();
  const search = useSearch();
  const token = new URLSearchParams(search).get("token") ?? "";

  const [state, setState] = useState<State>(token ? "loading" : "no_token");
  const [resendEmail, setResendEmail] = useState("");
  const [resendSent, setResendSent] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);

  useEffect(() => {
    if (!token) return;
    api.verifyEmail(token)
      .then((data: unknown) => {
        const d = data as { alreadyVerified?: boolean };
        setState(d?.alreadyVerified ? "already" : "ok");
      })
      .catch((err: unknown) => {
        const e = err as { code?: string };
        setState(e?.code === "TOKEN_EXPIRED" ? "expired" : "invalid");
      });
  }, [token]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    setResendLoading(true);
    try {
      await api.resendVerification(resendEmail);
      setResendSent(true);
    } catch {
      setResendSent(true); // always show success (security)
    } finally {
      setResendLoading(false);
    }
  };

  const card = "min-h-screen bg-gray-50 flex items-center justify-center px-4";
  const box  = "w-full max-w-sm bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center space-y-4";

  if (state === "loading") {
    return (
      <div className={card}>
        <div className={box}>
          <div className="w-14 h-14 bg-blue-50 rounded-full flex items-center justify-center mx-auto animate-pulse">
            <svg className="w-7 h-7 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <p className="text-gray-500 text-sm">Verificando seu email...</p>
        </div>
      </div>
    );
  }

  if (state === "ok" || state === "already") {
    return (
      <div className={card}>
        <div className={box}>
          <div className="w-14 h-14 bg-green-100 rounded-full flex items-center justify-center mx-auto">
            <svg className="w-7 h-7 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-gray-800">
            {state === "already" ? "Email já verificado!" : "Email verificado!"}
          </h2>
          <p className="text-gray-500 text-sm">
            {state === "already"
              ? "Sua conta já estava ativa. Acesse agora."
              : "Sua conta está ativa. Bem-vindo!"}
          </p>
          <button
            onClick={() => navigate("/login")}
            className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold active:scale-95 transition"
          >
            Entrar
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
          <p className="text-gray-500 text-sm">Este link de verificação expirou. Solicite um novo abaixo.</p>
          {resendSent ? (
            <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-xl text-sm">
              Novo link enviado! Verifique sua caixa de entrada.
            </div>
          ) : (
            <form onSubmit={handleResend} className="space-y-3 text-left">
              <input
                type="email"
                value={resendEmail}
                onChange={e => setResendEmail(e.target.value)}
                required
                placeholder="Seu email de cadastro"
                className="w-full bg-gray-100 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={resendLoading}
                className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold active:scale-95 transition disabled:opacity-50"
              >
                {resendLoading ? "Enviando..." : "Reenviar link de verificação"}
              </button>
            </form>
          )}
          <button onClick={() => navigate("/login")} className="text-sm text-gray-400 hover:text-gray-600">
            Voltar ao login
          </button>
        </div>
      </div>
    );
  }

  // invalid or no_token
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
            ? "Nenhum token de verificação encontrado no link."
            : "Este link de verificação é inválido ou já foi utilizado."}
        </p>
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
