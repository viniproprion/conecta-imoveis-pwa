import { z } from 'zod';

export const CRM_STATUSES = [
  'lead', 'contato', 'negociacao', 'condicionado',
  'reprovado', 'aprovado', 'fechado', 'perdido',
] as const;

export const REASON_FLAGS = ['rating', 'scr', 'idade', 'prazo', 'compromissos'] as const;

export const TIPO_IMOVEL = [
  'Apartamento', 'Casa', 'Duplex', 'Lote',
] as const;

export const CONDICAO_IMOVEL = ['Novo', 'Usado'] as const;

const dateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato YYYY-MM-DD');

const timeStr = z
  .string()
  .regex(/^\d{2}:\d{2}$/, 'Horário deve estar no formato HH:MM');

const nonNeg = z.number().finite().nonnegative('Valor deve ser ≥ 0');

const reasonFlagsJson = z
  .string()
  .nullable()
  .optional()
  .refine(
    (val) => {
      if (val === null || val === undefined) return true;
      try {
        const arr = JSON.parse(val) as unknown;
        return (
          Array.isArray(arr) &&
          (arr as unknown[]).every(
            (f) => typeof f === 'string' && (REASON_FLAGS as readonly string[]).includes(f),
          )
        );
      } catch {
        return false;
      }
    },
    { message: `reason_flags deve ser JSON array de: ${REASON_FLAGS.join(', ')}` },
  );

export const CreateCrmItemSchema = z
  .object({
    title:             z.string().trim().min(1, 'Título é obrigatório').max(255, 'Título muito longo (máx 255)'),
    notes:             z.string().trim().optional(),
    status:            z.enum(CRM_STATUSES).optional(),
    property_id:       z.string().optional(),
    correspondent:     z.string().trim().max(255, 'Correspondente muito longo (máx 255)').optional(),
    next_action_date:  dateStr.nullable().optional(),
    imovel_tipo:       z.enum(TIPO_IMOVEL).nullable().optional(),
    imovel_condicao:   z.enum(CONDICAO_IMOVEL).nullable().optional(),
  })
  .strict();

export const PatchCrmItemSchema = z
  .object({
    title:             z.string().trim().min(1, 'Título não pode estar vazio').max(255, 'Título muito longo (máx 255)').optional(),
    notes:             z.string().trim().nullable().optional(),
    status:            z.enum(CRM_STATUSES).optional(),
    property_id:       z.string().nullable().optional(),
    correspondent:     z.string().trim().max(255, 'Correspondente muito longo (máx 255)').optional(),
    next_action_date:  dateStr.nullable().optional(),
    visit_time:        timeStr.nullable().optional(),
    imovel_tipo:       z.enum(TIPO_IMOVEL).nullable().optional(),
    imovel_condicao:   z.enum(CONDICAO_IMOVEL).nullable().optional(),
    reason_flags:      reasonFlagsJson,
    approved_value:    nonNeg.nullable().optional(),
    negotiated_value:  nonNeg.nullable().optional(),
    commission:        nonNeg.nullable().optional(),
  })
  .strict();

export type CreateCrmItemData = z.infer<typeof CreateCrmItemSchema>;
export type PatchCrmItemData  = z.infer<typeof PatchCrmItemSchema>;
