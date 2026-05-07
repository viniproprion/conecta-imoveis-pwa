import { z } from 'zod';

export const PROPERTY_TYPES    = ['Apartamento', 'Casa', 'Sobrado', 'Duplex', 'Lote', 'Comercial', 'Cobertura'] as const;
export const PROPERTY_CONDITIONS = ['Novo', 'Em construção', 'Usado'] as const;
export const PROPERTY_STATUSES = ['Lançamento', 'Em obras', 'Pronto', 'Entregue'] as const;
export const SALE_STATUSES     = ['Disponível', 'Parcialmente vendido', 'Vendido'] as const;
export const UNIT_STATUSES     = ['available', 'reserved', 'sold'] as const;

const phone = z
  .string()
  .trim()
  .min(8, 'Telefone muito curto')
  .max(20, 'Telefone muito longo');

const nonNeg = z.number().finite().nonnegative('Valor deve ser ≥ 0');

export const CreatePropertySchema = z
  .object({
    title:         z.string().trim().min(1, 'Título é obrigatório').max(255),
    city:          z.string().trim().min(1, 'Cidade é obrigatória').max(100),
    phone:         phone,
    price:         nonNeg.optional(),
    owner_name:    z.string().trim().max(255).optional(),
    sector:        z.string().trim().max(100).optional(),
    rooms:         z.number().int().positive().optional(),
    property_type: z.string().trim().max(50).optional(),
    condition:     z.string().trim().max(50).optional(),
    status:        z.string().trim().max(50).optional(),
    sale_status:   z.string().trim().max(50).optional(),
    has_balcony:   z.boolean().optional(),
    notes:         z.string().trim().max(2000).optional(),
  })
  .strict();

export const UpdatePropertySchema = z
  .object({
    title:         z.string().trim().min(1, 'Título é obrigatório').max(255),
    city:          z.string().trim().min(1, 'Cidade é obrigatória').max(100),
    phone:         phone,
    price:         nonNeg.nullable().optional(),
    owner_name:    z.string().trim().max(255).optional(),
    sector:        z.string().trim().max(100).optional(),
    rooms:         z.number().int().positive().optional(),
    property_type: z.string().trim().max(50).optional(),
    condition:     z.string().trim().max(50).optional(),
    status:        z.string().trim().max(50).optional(),
    sale_status:   z.string().trim().max(50).nullable().optional(),
    has_balcony:   z.boolean().optional(),
    notes:         z.string().trim().max(2000).optional(),
  })
  .strict();

export const CreateUnitSchema = z
  .object({
    label:  z.string().trim().min(1, 'Label é obrigatório').max(100),
    status: z.enum(UNIT_STATUSES, { message: 'Status inválido' }),
    rooms:  z.number().int().positive().optional(),
  })
  .strict();

export const UpdateUnitSchema = z
  .object({
    label:  z.string().trim().min(1).max(100).optional(),
    status: z.enum(UNIT_STATUSES, { message: 'Status inválido' }).optional(),
    rooms:  z.number().int().positive().optional(),
  })
  .strict();

export const DeletePropertySchema = z
  .object({ password: z.string().min(1, 'Senha obrigatória') })
  .strict();

export type CreatePropertyData = z.infer<typeof CreatePropertySchema>;
export type UpdatePropertyData = z.infer<typeof UpdatePropertySchema>;
export type CreateUnitData     = z.infer<typeof CreateUnitSchema>;
export type UpdateUnitData     = z.infer<typeof UpdateUnitSchema>;
