import { z } from 'zod'
import {
  FLUX_31_IMAGE_BOXES_MAX,
  FLUX_31_IMAGE_BOX_DESCRIPTION_MAX_LENGTH,
  FLUX_31_IMAGE_BOX_LABEL_MAX_LENGTH,
  FLUX_31_IMAGE_BOX_LABEL_PATTERN,
} from './flux-3-1-image-fal-limits.js'

const fraction = z.number().min(0).max(1)

export const Flux31ImageBoxSchema = z
  .object({
    x_min: fraction,
    y_min: fraction,
    x_max: fraction,
    y_max: fraction,
  })
  .superRefine((box, ctx) => {
    if (box.x_min >= box.x_max || box.y_min >= box.y_max) {
      ctx.addIssue({ code: 'custom', message: 'A layout box must have a positive width and height' })
    }
  })
export type Flux31ImageBox = z.infer<typeof Flux31ImageBoxSchema>

const labelSchema = z
  .string()
  .max(FLUX_31_IMAGE_BOX_LABEL_MAX_LENGTH)
  .regex(FLUX_31_IMAGE_BOX_LABEL_PATTERN)
  .nullable()
  .optional()

export const Flux31ImageLayoutBoxSchema = z.object({
  description: z.string().min(1).max(FLUX_31_IMAGE_BOX_DESCRIPTION_MAX_LENGTH),
  label: labelSchema,
  box: Flux31ImageBoxSchema.nullable().optional(),
  source_image_index: z.number().int().min(0).nullable().optional(),
  source_box: Flux31ImageBoxSchema.nullable().optional(),
  target_box: Flux31ImageBoxSchema.nullable().optional(),
})
export type Flux31ImageLayoutBox = z.infer<typeof Flux31ImageLayoutBoxSchema>

export const Flux31ImageLayoutBoxesSchema = z.array(Flux31ImageLayoutBoxSchema).max(FLUX_31_IMAGE_BOXES_MAX)

export function parseFlux31ImageLayoutBoxes(value: unknown): unknown {
  if (value == null || value === '') return undefined
  if (typeof value !== 'string') return value
  try {
    return JSON.parse(value) as unknown
  } catch {
    return value
  }
}

export function flux31ImageLayoutPayload(
  boxes: Flux31ImageLayoutBox[] | undefined,
  editing: boolean,
): Record<string, unknown>[] | undefined {
  if (!boxes || boxes.length === 0) return undefined
  return boxes.map((item) => {
    const next: Record<string, unknown> = { description: item.description }
    if (item.label) next.label = item.label
    if (!editing) {
      next.box = item.box
      return next
    }
    if (item.box) next.box = item.box
    if (item.source_image_index != null) next.source_image_index = item.source_image_index
    if (item.source_box) next.source_box = item.source_box
    if (item.target_box) next.target_box = item.target_box
    return next
  })
}
