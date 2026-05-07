export type CrmStatus =
  | "lead"
  | "contato"
  | "negociacao"
  | "condicionado"
  | "reprovado"
  | "aprovado"
  | "fechado"
  | "perdido";

export type TabKey = "clientes" | "agenda" | "condicionados" | "reprovados" | "aprovados";

export interface CrmItem {
  id: string;
  title: string;
  status: CrmStatus;
  correspondent: string | null;
  next_action_date: string | null;
  visit_time: string | null;
  notes: string | null;
  reason_flags: string | null;
  property_id: string | null;
  property_title: string | null;
  imovel_tipo: string | null;
  imovel_condicao: string | null;
  approved_value: string | null;
  negotiated_value: string | null;
  commission: string | null;
  created_at: string;
  updated_at: string | null;
}

export const AGENDA_CYCLE: CrmStatus[] = ["lead", "contato", "negociacao"];

export const STATUS_LABEL: Record<CrmStatus, string> = {
  lead:         "Lead",
  contato:      "Contato",
  negociacao:   "Negociação",
  condicionado: "Condicionado",
  reprovado:    "Reprovado",
  aprovado:     "Aprovado",
  fechado:      "Fechado",
  perdido:      "Perdido",
};

export const STATUS_COLOR: Record<CrmStatus, string> = {
  lead:         "bg-gray-100 text-gray-600",
  contato:      "bg-blue-100 text-blue-700",
  negociacao:   "bg-amber-100 text-amber-700",
  condicionado: "bg-orange-100 text-orange-700",
  reprovado:    "bg-red-100 text-red-700",
  aprovado:     "bg-green-100 text-green-700",
  fechado:      "bg-emerald-100 text-emerald-800",
  perdido:      "bg-gray-100 text-gray-400",
};

export const STATUS_DOT: Record<CrmStatus, string> = {
  lead:         "bg-gray-400",
  contato:      "bg-blue-500",
  negociacao:   "bg-amber-500",
  condicionado: "bg-orange-500",
  reprovado:    "bg-red-500",
  aprovado:     "bg-green-500",
  fechado:      "bg-emerald-600",
  perdido:      "bg-gray-300",
};

export const MOTIVOS = ["rating", "scr", "idade", "prazo", "compromissos"] as const;
export type Motivo = typeof MOTIVOS[number];
export const MOTIVO_LABEL: Record<Motivo, string> = {
  rating:       "Rating",
  scr:          "SCR",
  idade:        "Idade",
  prazo:        "Prazo",
  compromissos: "Compromissos",
};

export const TIPO_IMOVEL = [
  "Apartamento", "Casa", "Duplex", "Lote",
];

export const CONDICAO_IMOVEL = ["Novo", "Usado"] as const;

export function parseFlags(raw: string | null): Motivo[] {
  if (!raw) return [];
  try { return JSON.parse(raw) as Motivo[]; } catch { return []; }
}

export function normDate(raw: string): string {
  return raw.slice(0, 10);
}

export function formatActionDate(dateStr: string | null): { label: string; urgent: boolean } | null {
  if (!dateStr) return null;
  const date = new Date(normDate(dateStr) + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((date.getTime() - today.getTime()) / 86400000);
  if (diff < 0)   return { label: `Vencido há ${Math.abs(diff)}d`, urgent: true };
  if (diff === 0) return { label: "Hoje", urgent: true };
  if (diff === 1) return { label: "Amanhã", urgent: false };
  return { label: date.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }), urgent: false };
}
