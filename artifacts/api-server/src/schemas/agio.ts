import { z } from 'zod';

const nonNeg = z.number().finite().nonnegative('Valor deve ser ≥ 0');

export const CreateAgioSchema = z
  .object({
    title:        z.string().trim().min(1, 'Título é obrigatório').max(255),
    price:        nonNeg,
    sector:       z.string().trim().max(100).optional(),
    bedrooms:     z.number().int().nonnegative().optional(),
    has_balcony:  z.boolean().optional(),
    property_type: z.string().trim().max(50).optional(),
    description:  z.string().trim().max(2000).optional(),
    image_url:    z.string().url('URL de imagem inválida').optional(),
  })
  .strict();

export const UpdateAgioSchema = z
  .object({
    title:         z.string().trim().min(1).max(255).optional(),
    price:         nonNeg.optional(),
    sector:        z.string().trim().max(100).nullable().optional(),
    bedrooms:      z.number().int().nonnegative().nullable().optional(),
    has_balcony:   z.boolean().optional(),
    property_type: z.string().trim().max(50).nullable().optional(),
    description:   z.string().trim().max(2000).nullable().optional(),
    image_url:     z.string().url('URL de imagem inválida').nullable().optional(),
  })
  .strict();

export type CreateAgioData = z.infer<typeof CreateAgioSchema>;
export type UpdateAgioData = z.infer<typeof UpdateAgioSchema>;
