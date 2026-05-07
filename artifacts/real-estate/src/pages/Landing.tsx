import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/context/useAuth";
import { api } from "@/lib/api";

interface SiteSettings {
  hero_title?: string;
  hero_subtitle?: string;
  cta_text?: string;
  about_text?: string;
}

const DEFAULTS: Required<SiteSettings> = {
  hero_title:    "A plataforma do corretor moderno",
  hero_subtitle: "Corretores e construtores — publique imóveis e ágios, e feche negócios mais rápido.",
  cta_text:      "Criar conta grátis",
  about_text:    "",
};

export default function Landing() {
  const [, navigate] = useLocation();
  const { user, loading } = useAuth();
  const [settings, setSettings] = useState<SiteSettings>({});

  useEffect(() => {
    api.getSettings()
      .then((data) => setSettings((data as SiteSettings) ?? {}))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!loading && user) navigate("/properties");
  }, [loading, user]);

  if (loading || user) return null;

  const heroTitle    = settings.hero_title    || DEFAULTS.hero_title;
  const heroSubtitle = settings.hero_subtitle || DEFAULTS.hero_subtitle;
  const ctaText      = settings.cta_text      || DEFAULTS.cta_text;
  const aboutText    = settings.about_text    || DEFAULTS.about_text;

  return (
    <div className="min-h-screen bg-white flex flex-col">

      {/* Header */}
      <header className="px-6 py-4 flex items-center justify-between border-b border-gray-100">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-blue-600 rounded-xl flex items-center justify-center">
            <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2}
                d="M3 9.75L12 3l9 6.75V20a1 1 0 01-1 1H4a1 1 0 01-1-1V9.75z" />
            </svg>
          </div>
          <span className="font-bold text-gray-900 text-base">Conecta Imóveis</span>
        </div>
        <button
          onClick={() => navigate("/login")}
          className="text-sm font-semibold text-blue-600 active:scale-95 transition"
        >
          Entrar
        </button>
      </header>

      <main className="flex-1 flex flex-col">

        {/* Hero */}
        <section className="px-6 pt-12 pb-10 text-center space-y-6 max-w-md mx-auto w-full">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 bg-blue-50 text-blue-700 text-xs font-semibold px-3 py-1.5 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
              Feito para corretores e construtores
            </div>
            <h1 className="text-3xl font-extrabold text-gray-900 leading-tight whitespace-pre-line">
              {heroTitle.includes("corretor moderno") ? (
                <>
                  {heroTitle.split("corretor moderno")[0]}
                  <span className="text-blue-600">corretor moderno</span>
                  {heroTitle.split("corretor moderno")[1]}
                </>
              ) : heroTitle}
            </h1>
            <p className="text-gray-500 text-base leading-relaxed">
              {heroSubtitle}
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <button
              onClick={() => navigate("/register")}
              className="w-full bg-blue-600 text-white py-4 rounded-2xl font-bold text-base active:scale-[0.98] transition shadow-sm shadow-blue-200"
            >
              {ctaText}
            </button>
            <button
              onClick={() => navigate("/login")}
              className="w-full bg-gray-100 text-gray-700 py-4 rounded-2xl font-semibold text-base active:scale-[0.98] transition"
            >
              Já tenho conta
            </button>
          </div>
        </section>

        {/* Feature cards */}
        <section className="px-4 pb-10 space-y-3 max-w-md mx-auto w-full">

          <div className="bg-blue-600 rounded-2xl p-5 text-white space-y-2">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M3 9.75L12 3l9 6.75V20a1 1 0 01-1 1H4a1 1 0 01-1-1V9.75z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 21V12h6v9" />
                </svg>
              </div>
              <p className="font-bold text-base">Gestão de Imóveis</p>
            </div>
            <p className="text-blue-100 text-sm leading-relaxed">
              Catálogo completo com unidades, disponibilidade e contato direto com o construtor via WhatsApp.
            </p>
          </div>

          <div className="bg-amber-500 rounded-2xl p-5 text-white space-y-2">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M7 7h.01M3 3h8l9.293 9.293a1 1 0 010 1.414l-5.586 5.586a1 1 0 01-1.414 0L4 10V3z" />
                </svg>
              </div>
              <p className="font-bold text-base">Marketplace de Ágios</p>
            </div>
            <p className="text-amber-100 text-sm leading-relaxed">
              Corretores publicam e encontram transferências de contrato. Negociação direto pelo WhatsApp, sem intermediários.
            </p>
          </div>

          <div className="bg-gray-900 rounded-2xl p-5 text-white space-y-2">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <p className="font-bold text-base">Agenda de Negócios</p>
            </div>
            <p className="text-gray-400 text-sm leading-relaxed">
              Pipeline leve para acompanhar leads do primeiro contato ao fechamento. Sem complexidade, só o essencial.
            </p>
          </div>
        </section>

        {/* About section — only shown if set */}
        {aboutText && (
          <section className="px-6 pb-10 max-w-md mx-auto w-full">
            <div className="bg-blue-50 border border-blue-100 rounded-2xl p-5 space-y-2">
              <h2 className="font-bold text-gray-900 text-base">Sobre nós</h2>
              <p className="text-gray-600 text-sm leading-relaxed whitespace-pre-line">{aboutText}</p>
            </div>
          </section>
        )}

        {/* Social proof strip */}
        <section className="px-6 pb-10 max-w-md mx-auto w-full">
          <div className="bg-gray-50 rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex -space-x-2">
                {["bg-blue-500", "bg-amber-500", "bg-green-500"].map((c, i) => (
                  <div key={i} className={`w-8 h-8 rounded-full border-2 border-white ${c} flex items-center justify-center`}>
                    <span className="text-white text-xs font-bold">{["C", "V", "M"][i]}</span>
                  </div>
                ))}
              </div>
              <p className="text-sm text-gray-600 font-medium">Corretores de Águas Lindas e região</p>
            </div>
            <div className="grid grid-cols-3 gap-3 text-center">
              {[
                { n: "100%", l: "Mobile first" },
                { n: "0s",   l: "Espera p/ usar" },
                { n: "3",    l: "Módulos integrados" },
              ].map(({ n, l }) => (
                <div key={l}>
                  <p className="text-xl font-extrabold text-gray-900">{n}</p>
                  <p className="text-xs text-gray-500 leading-tight">{l}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="px-6 pb-12 max-w-md mx-auto w-full text-center space-y-4">
          <p className="text-gray-500 text-sm">
            Sem mensalidade por enquanto. Entra, usa e dá feedback.
          </p>
          <button
            onClick={() => navigate("/register")}
            className="w-full bg-blue-600 text-white py-4 rounded-2xl font-bold text-base active:scale-[0.98] transition"
          >
            {ctaText} →
          </button>
        </section>

      </main>

      <footer className="border-t border-gray-100 px-6 py-4 text-center">
        <p className="text-xs text-gray-400">Águas Lindas · GO · 2025</p>
      </footer>

    </div>
  );
}
