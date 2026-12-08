/** Shared Zod validation schemas, used by the forms and re-checked by the server actions. */
import { z } from 'zod';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True when the value is a UUID string (all database ids are UUIDs). */
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

/** Largest single amount accepted: 1,00,00,000 in the trip currency, in minor units. */
export const MAX_AMOUNT_MINOR = BigInt(1000000000);

export const currencySchema = z.enum(['INR', 'USD', 'EUR', 'GBP']);
export const travelModeSchema = z.enum(['car', 'bus', 'train', 'flight', 'bike', 'walking']);
export const expenseCategorySchema = z.enum(['stay', 'food', 'transport', 'activities', 'shopping', 'other']);

const AMOUNT_RE = /^\d{1,10}(\.\d{1,2})?$/;
const OPTIONAL_AMOUNT_RE = /^(\d{1,10}(\.\d{1,2})?)?$/;

const amount = (label: string) =>
  z.string().trim().regex(AMOUNT_RE, `Enter ${label} as a number, like 1200 or 1200.50`);

const optionalAmount = (label: string) =>
  z.string().trim().regex(OPTIONAL_AMOUNT_RE, `Enter ${label} as a number, like 1200 or 1200.50`).optional();

/** A real calendar date (YYYY-MM-DD) between the years 2000 and 2100. */
const calendarDate = (label: string) =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, `Pick a ${label}`)
    .refine((v) => {
      const ms = Date.parse(`${v}T00:00:00Z`);
      return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === v;
    }, `Pick a valid ${label}`)
    .refine((v) => v >= '2000-01-01' && v <= '2100-12-31', `Pick a ${label} between 2000 and 2100`);

function daysBetween(start: string, end: string): number {
  return (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000;
}

const timestamp = z.string().datetime({ offset: true, message: 'Pick a valid date and time' });

export const createTripSchema = z
  .object({
    name: z.string().trim().min(2, 'Trip name must be at least 2 characters').max(100, 'Trip name is too long'),
    origin: z.string().trim().min(1, 'Origin is required').max(120, 'Origin is too long'),
    destination: z.string().trim().min(1, 'Destination is required').max(120, 'Destination is too long'),
    startDate: calendarDate('start date'),
    endDate: calendarDate('end date'),
    baseCurrency: currencySchema,
    estimatedPerPerson: optionalAmount('the estimate'),
    firstLegMode: travelModeSchema.default('train'),
  })
  .refine((d) => d.endDate >= d.startDate, {
    message: 'End date must be on or after the start date',
    path: ['endDate'],
  })
  .refine((d) => daysBetween(d.startDate, d.endDate) <= 366, {
    message: 'A trip can be at most one year long',
    path: ['endDate'],
  });
export type CreateTripInput = z.infer<typeof createTripSchema>;

export const tripSettingsSchema = z.object({
  name: z.string().trim().min(2, 'Trip name must be at least 2 characters').max(100, 'Trip name is too long'),
  budget: optionalAmount('the budget'),
  estimatedPerPerson: optionalAmount('the estimate'),
});

export const stopInputSchema = z
  .object({
    placeName: z.string().trim().min(1, 'Enter a place name').max(120, 'Place name is too long'),
    address: z.string().trim().max(240, 'Address is too long').optional().default(''),
    latitude: z.number().min(-90, 'Latitude must be between -90 and 90').max(90, 'Latitude must be between -90 and 90').nullable().optional(),
    longitude: z.number().min(-180, 'Longitude must be between -180 and 180').max(180, 'Longitude must be between -180 and 180').nullable().optional(),
    arrivalAt: timestamp.nullable().optional(),
    departureAt: timestamp.nullable().optional(),
    notes: z.string().trim().max(1000, 'Notes are too long').optional().default(''),
  })
  .refine((d) => (d.latitude == null) === (d.longitude == null), {
    message: 'Enter both latitude and longitude, or leave both empty',
    path: ['longitude'],
  })
  .refine((d) => !d.arrivalAt || !d.departureAt || Date.parse(d.departureAt) >= Date.parse(d.arrivalAt), {
    message: 'Departure cannot be before arrival',
    path: ['departureAt'],
  });
export type StopInput = z.infer<typeof stopInputSchema>;

export const expenseInputSchema = z.object({
  title: z.string().trim().min(1, 'Enter a title').max(140, 'Title is too long'),
  amount: amount('the amount'),
  category: expenseCategorySchema,
  expenseAt: timestamp,
  paidBy: z.string().uuid('Choose who paid'),
  description: z.string().trim().max(1000, 'Description is too long').optional().default(''),
  isFixedCost: z.boolean().default(false),
  splitType: z.enum(['equal', 'exact']),
  participantIds: z.array(z.string().uuid()).max(100).default([]),
  allocations: z
    .array(z.object({ userId: z.string().uuid(), amount: amount('each amount') }))
    .max(100)
    .default([]),
});
export type ExpenseInput = z.infer<typeof expenseInputSchema>;

export const paymentSchema = z
  .object({
    fromUserId: z.string().uuid(),
    toUserId: z.string().uuid(),
    amount: amount('the amount'),
    paidOn: calendarDate('payment date'),
    note: z.string().trim().max(300, 'Note is too long').optional().default(''),
  })
  .refine((d) => d.fromUserId !== d.toUserId, {
    message: 'Choose two different people',
    path: ['toUserId'],
  });

export const inviteCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(4, 'Join code is too short')
    .max(20, 'Join code is too long')
    .regex(/^[A-Z0-9-]+$/i, 'Join codes only contain letters, numbers and a dash'),
});
