/** Shared Zod validation schemas used by both client forms (React Hook Form) and server actions. */
import { z } from 'zod';

export const currencySchema = z.enum(['INR', 'USD', 'EUR', 'GBP']);

export const createTripSchema = z
  .object({
    name: z.string().trim().min(2, 'Trip name must be at least 2 characters').max(100),
    origin: z.string().trim().min(1, 'Origin is required').max(120),
    destination: z.string().trim().min(1, 'Destination is required').max(120),
    startDate: z.string().min(1, 'Start date is required'),
    endDate: z.string().min(1, 'End date is required'),
    baseCurrency: currencySchema,
    estimatedPerPerson: z
      .string()
      .trim()
      .regex(/^(\d+(\.\d{1,2})?)?$/, 'Enter a valid amount, like 15000 or 15000.50')
      .optional(),
  })
  .refine((data) => new Date(data.endDate) >= new Date(data.startDate), {
    message: 'End date must be on or after the start date',
    path: ['endDate'],
  });
export type CreateTripInput = z.infer<typeof createTripSchema>;

export const stopSchema = z.object({
  placeName: z.string().trim().min(1, 'Place name is required').max(120),
  address: z.string().trim().max(240).optional().or(z.literal('')),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  arrivalAt: z.string().optional().or(z.literal('')),
  departureAt: z.string().optional().or(z.literal('')),
  durationMinutes: z.number().int().min(0).optional().nullable(),
  notes: z.string().max(1000).optional().or(z.literal('')),
});
export type StopInput = z.infer<typeof stopSchema>;

export const travelModeSchema = z.enum(['car', 'bus', 'train', 'flight', 'bike', 'walking']);

export const expenseCategorySchema = z.enum(['stay', 'food', 'transport', 'activities', 'shopping', 'other']);

export const equalSplitSchema = z.object({
  splitType: z.literal('equal'),
  participantIds: z.array(z.string().uuid()).min(1, 'Select at least one participant'),
});

export const exactSplitSchema = z.object({
  splitType: z.literal('exact'),
  allocations: z
    .array(z.object({ userId: z.string().uuid(), amount: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Enter a valid amount') }))
    .min(1, 'Add at least one allocation'),
});

export const createExpenseSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(140),
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Enter a valid amount'),
  category: expenseCategorySchema,
  expenseAt: z.string().min(1, 'Date & time is required'),
  paidBy: z.string().uuid('Select who paid'),
  description: z.string().max(1000).optional().or(z.literal('')),
  isFixedCost: z.boolean().default(false),
  split: z.discriminatedUnion('splitType', [equalSplitSchema, exactSplitSchema]),
  historicalIncludeIds: z.array(z.string().uuid()).optional().default([]),
});
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;

export const inviteCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(4, 'Join code is too short')
    .max(20, 'Join code is too long')
    .regex(/^[A-Z0-9-]+$/i, 'Join codes only contain letters and numbers'),
});
