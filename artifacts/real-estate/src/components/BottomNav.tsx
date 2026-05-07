import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/context/useAuth";

export default function BottomNav() {
  const { user } = useAuth();
  const [location, navigate] = useLocation();
  const [urgentCount, setUrgentCount] = useState(0);

  useEffect(() => {
    if (user?.role !== "agent") return;
    const today = new Date().toISOString().split("T")[0];
    fetch("/api/crm/items", { credentials: "include" })
      .then(r => r.json())
      .then(result => {
        const list = result.success && Array.isArray(result.data) ? result.data : [];
        const count = list.filter((i: any) =>
          i.status !== "fechado" && i.status !== "perdido" &&
          i.next_action_date && i.next_action_date <= today
        ).length;
        setUrgentCount(count);
      })
      .catch(() => {});
  }, [user?.id, location]);

  if (user?.role !== "agent") return null;

  const tabs = [
    {
      href: "/properties",
      label: "Imóveis",
      badge: 0,
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
            d="M3 9.75L12 3l9 6.75V20a1 1 0 01-1 1H4a1 1 0 01-1-1V9.75z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
            d="M9 21V12h6v9" />
        </svg>
      ),
    },
    {
      href: "/agios",
      label: "Ágios",
      badge: 0,
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
            d="M7 7h.01M3 3h8l9.293 9.293a1 1 0 010 1.414l-5.586 5.586a1 1 0 01-1.414 0L4 10V3z" />
        </svg>
      ),
    },
    {
      href: "/crm",
      label: "Agenda",
      badge: urgentCount,
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
            d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      ),
    },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-20 bg-white border-t border-gray-100 flex justify-around items-center h-14 safe-bottom">
      {tabs.map(tab => {
        const active =
          tab.href === "/properties"
            ? location === "/properties" || location.startsWith("/properties/")
            : location.startsWith(tab.href);
        return (
          <button
            key={tab.href}
            onClick={() => navigate(tab.href)}
            className={`relative flex flex-col items-center gap-0.5 flex-1 py-2 transition active:scale-95 ${
              active ? "text-blue-600" : "text-gray-400"
            }`}
          >
            <span className="relative">
              {tab.icon}
              {tab.badge > 0 && (
                <span className="absolute -top-1 -right-2 min-w-[16px] h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center px-0.5 leading-none">
                  {tab.badge > 9 ? "9+" : tab.badge}
                </span>
              )}
            </span>
            <span className={`text-[10px] font-semibold ${active ? "text-blue-600" : "text-gray-400"}`}>
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
