import { useLocation } from "wouter";

export default function About() {
  const [, navigate] = useLocation();

  return (
    <div className="min-h-screen bg-gray-50 flex justify-center">
      <div className="w-full max-w-md">

        <header className="bg-white sticky top-0 z-10 border-b border-gray-100 px-4 py-3 flex items-center gap-3">
          <button
            onClick={() => navigate("/properties")}
            className="text-gray-400 hover:text-gray-600 transition active:scale-95 p-1"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div>
            <h1 className="text-base font-bold text-gray-900 leading-tight">Sobre o App</h1>
            <p className="text-xs text-gray-400">Plataforma para gestão e venda de imóveis</p>
          </div>
        </header>

        <main className="px-4 py-4 space-y-4">

          <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 space-y-2">
            <h2 className="font-semibold text-gray-800">O que é</h2>
            <p className="text-sm text-gray-600">
              Este aplicativo foi criado para facilitar a gestão de imóveis por construtores
              e o trabalho de corretores na venda de unidades disponíveis.
            </p>
          </div>

          <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 space-y-2">
            <h2 className="font-semibold text-gray-800">Como funciona</h2>
            <ul className="text-sm text-gray-600 space-y-1.5">
              <li>• O construtor cadastra imóveis e unidades</li>
              <li>• Define disponibilidade de cada unidade</li>
              <li>• Corretores visualizam e reservam unidades</li>
              <li>• Tudo atualizado em tempo real</li>
            </ul>
          </div>

          <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 space-y-2">
            <h2 className="font-semibold text-gray-800">Diferencial</h2>
            <p className="text-sm text-gray-600">
              Controle por unidade, atualização rápida e visão clara da disponibilidade,
              evitando erros e melhorando o processo de venda.
            </p>
          </div>

          <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 space-y-2">
            <h2 className="font-semibold text-gray-800">Nossa história</h2>
            <p className="text-sm text-gray-600">
              O app surgiu da necessidade real de organizar vendas de imóveis e evitar
              confusões entre unidades disponíveis, reservadas e vendidas.
            </p>
          </div>

          <p className="text-center text-xs text-gray-400 pb-4">
            © 2026 — Todos os direitos reservados
          </p>

        </main>
      </div>
    </div>
  );
}
