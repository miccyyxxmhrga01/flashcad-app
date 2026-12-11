import { z } from "zod";

export const OutlineSectionSchema = z.object({
  title: z.string().min(1),
  startPage: z.number().int().min(1),
  endPage: z.number().int().min(1),
  summary: z.string(),
});

export const OutlineResponseSchema = z.object({
  suggestedTitle: z.string().min(1),
  detectedLens: z.enum(["general", "stem", "visual", "language"]),
  estimatedPages: z.number().int().min(1),
  sections: z.array(OutlineSectionSchema).min(1),
});

export type OutlineResponse = z.infer<typeof OutlineResponseSchema>;

export const OcclusionBoxRawSchema = z.object({
  label: z.string().min(1),
  box_2d: z
    .tuple([
      z.number().min(0).max(1000),
      z.number().min(0).max(1000),
      z.number().min(0).max(1000),
      z.number().min(0).max(1000),
    ]),
});

export const GeneratedCardSchema = z.object({
  cardType: z.enum(["basic", "cloze", "image_occlusion"]),
  front: z.string().min(1),
  back: z.string().min(1),
  clozeText: z.string().nullable().optional(),
  hint: z.string().nullable().optional(),
  sourceRef: z.string().nullable().optional(),
  tags: z.array(z.string()).default([]),
  occlusionBoxes: z.array(OcclusionBoxRawSchema).optional(),
});

export const GenerateCardsResponseSchema = z.object({
  deckTitle: z.string().min(1),
  detectedLens: z.enum(["general", "stem", "visual", "language"]),
  cards: z.array(GeneratedCardSchema),
});

export type GenerateCardsResponse = z.infer<typeof GenerateCardsResponseSchema>;

export const CoachResponseSchema = z.object({
  result: z.string().min(1),
  suggestionFront: z.string().nullable().optional(),
  suggestionBack: z.string().nullable().optional(),
  clozeText: z.string().nullable().optional(),
});

export type CoachResponse = z.infer<typeof CoachResponseSchema>;

export const outlineJsonSchema = {
  type: "object",
  properties: {
    suggestedTitle: { type: "string" },
    detectedLens: {
      type: "string",
      enum: ["general", "stem", "visual", "language"],
    },
    estimatedPages: { type: "integer" },
    sections: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          startPage: { type: "integer" },
          endPage: { type: "integer" },
          summary: { type: "string" },
        },
        required: ["title", "startPage", "endPage", "summary"],
      },
    },
  },
  required: ["suggestedTitle", "detectedLens", "estimatedPages", "sections"],
};

export const generateCardsJsonSchema = {
  type: "object",
  properties: {
    deckTitle: { type: "string" },
    detectedLens: {
      type: "string",
      enum: ["general", "stem", "visual", "language"],
    },
    cards: {
      type: "array",
      items: {
        type: "object",
        properties: {
          cardType: {
            type: "string",
            enum: ["basic", "cloze", "image_occlusion"],
          },
          front: { type: "string" },
          back: { type: "string" },
          clozeText: { type: "string" },
          hint: { type: "string" },
          sourceRef: { type: "string" },
          tags: {
            type: "array",
            items: { type: "string" },
          },
          occlusionBoxes: {
            type: "array",
            items: {
              type: "object",
              properties: {
                label: { type: "string" },
                box_2d: {
                  type: "array",
                  items: { type: "integer" },
                  minItems: 4,
                  maxItems: 4,
                },
              },
              required: ["label", "box_2d"],
            },
          },
        },
        required: ["cardType", "front", "back", "tags"],
      },
    },
  },
  required: ["deckTitle", "detectedLens", "cards"],
};

export const coachJsonSchema = {
  type: "object",
  properties: {
    result: { type: "string" },
    suggestionFront: { type: "string" },
    suggestionBack: { type: "string" },
    clozeText: { type: "string" },
  },
  required: ["result"],
};
