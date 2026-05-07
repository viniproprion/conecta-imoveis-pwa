export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'owner' | 'agent' | 'admin';
}

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  role: string;
  name: string;
  phone: string | null;
  status: string;
  force_password_change: number;
  email_verified: boolean;
  verification_token: string | null;
  verification_expires: string | null;
  reset_token: string | null;
  reset_token_expires: string | null;
  created_at: string;
}

export type PublicUserRow = Omit<UserRow, 'password_hash'>;

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  status: string;
  created_at: string;
  property_count: number;
}

export interface PropertyRow {
  id: string;
  title: string;
  price: string | null;
  city: string;
  phone: string;
  owner_id: string;
  owner_name: string;
  sector: string | null;
  rooms: number | null;
  property_type: string | null;
  condition: string | null;
  status: string | null;
  sale_status: string | null;
  has_balcony: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string | null;
  units_total: number;
  units_available: number;
  units_reserved: number;
  units_sold: number;
  avail_rooms_min: number | null;
  avail_rooms_max: number | null;
  is_sold_out: number;
}

export interface UnitRow {
  id: string;
  property_id: string;
  label: string;
  status: 'available' | 'reserved' | 'sold';
  rooms: number | null;
}

export interface SectorRow {
  id: string;
  name: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PropertyFilters {
  city?: string;
  sector?: string;
  owner_name?: string;
  rooms?: string;
  property_type?: string;
  condition?: string;
  status?: string;
  sale_status?: string;
}

export interface CreateUserInput {
  email: string;
  password: string;
  name: string;
  role: 'owner' | 'agent';
  phone: string;
}

export interface CreatePropertyInput {
  title: string;
  price?: number;
  city: string;
  phone: string;
  owner_name?: string;
  sector?: string;
  rooms?: number;
  property_type?: string;
  condition?: string;
  status?: string;
  sale_status?: string;
  has_balcony?: boolean;
  notes?: string;
}

export interface UpdatePropertyInput {
  title: string;
  price?: number | null;
  city: string;
  phone: string;
  owner_name?: string;
  sector?: string;
  rooms?: number;
  property_type?: string;
  condition?: string;
  status?: string;
  sale_status?: string | null;
  has_balcony?: boolean;
  notes?: string;
}

export type CrmStatus = 'lead' | 'contato' | 'negociacao' | 'condicionado' | 'reprovado' | 'aprovado' | 'fechado' | 'perdido';

export interface CrmItemRow {
  id: string;
  agent_id: string;
  title: string;
  notes: string | null;
  status: CrmStatus;
  property_id: string | null;
  property_title: string | null;
  imovel_tipo: string | null;
  imovel_condicao: string | null;
  correspondent: string | null;
  next_action_date: string | null;
  visit_time: string | null;
  reason_flags: string | null;
  approved_value: string | null;
  negotiated_value: string | null;
  commission: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateCrmItemInput {
  title: string;
  notes?: string;
  status?: CrmStatus;
  property_id?: string;
  correspondent?: string;
  next_action_date?: string;
  imovel_tipo?: string | null;
  imovel_condicao?: string | null;
  reason_flags?: string;
  approved_value?: number;
  negotiated_value?: number;
  commission?: number;
}

export interface UpdateCrmItemInput {
  title?: string;
  notes?: string;
  status?: CrmStatus;
  property_id?: string | null;
  imovel_tipo?: string | null;
  imovel_condicao?: string | null;
  correspondent?: string;
  next_action_date?: string | null;
  visit_time?: string | null;
  reason_flags?: string | null;
  approved_value?: number | null;
  negotiated_value?: number | null;
  commission?: number | null;
}

export interface AgioRow {
  id: string;
  agent_id: string;
  agent_name: string;
  agent_phone: string | null;
  title: string;
  price: string;
  sector: string | null;
  bedrooms: number | null;
  has_balcony: boolean;
  property_type: string | null;
  description: string | null;
  image_url: string | null;
  created_at: string;
  updated_at: string | null;
}

export interface CreateAgioInput {
  title: string;
  price: number;
  sector?: string;
  bedrooms?: number;
  has_balcony?: boolean;
  property_type?: string;
  description?: string;
  image_url?: string;
}

export interface UpdateAgioInput {
  title?: string;
  price?: number;
  sector?: string | null;
  bedrooms?: number | null;
  has_balcony?: boolean;
  property_type?: string | null;
  description?: string | null;
  image_url?: string | null;
}

export interface CreateUnitInput {
  label: string;
  status: string;
  rooms?: number;
}

export interface UpdateUnitInput {
  label?: string;
  status?: string;
  rooms?: number;
}
