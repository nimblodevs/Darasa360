import { z } from "zod";

export const stkPushSchema = z.object({
  amount: z.number().int().min(1).max(250_000),
  phone: z.string().min(9).max(16),
  accountReference: z.string().trim().min(1).max(12),
  transactionDesc: z.string().trim().min(1).max(13).default("School fees"),
});

export const stkQuerySchema = z.object({
  checkoutRequestId: z.string().trim().min(1).max(128),
});

export const darajaResponseCodeSchema = z.union([
  z.string().trim().regex(/^\d+$/),
  z.number().int(),
]);

const acceptedResponseCodeSchema = z.union([z.literal("0"), z.literal(0)]);

export const stkPushAcceptedResponseSchema = z
  .object({
    ResponseCode: acceptedResponseCodeSchema,
    MerchantRequestID: z.string().trim().min(1),
    CheckoutRequestID: z.string().trim().min(1),
  })
  .passthrough();

export const treasuryAcceptedResponseSchema = z
  .object({
    ResponseCode: acceptedResponseCodeSchema,
    ConversationID: z.string().trim().min(1).optional(),
    OriginatorConversationID: z.string().trim().min(1).optional(),
  })
  .passthrough()
  .refine((response) =>
    Boolean(response.ConversationID || response.OriginatorConversationID),
  );

export const stkQueryResponseSchema = z
  .object({
    CheckoutRequestID: z.string().trim().min(1).optional(),
    ResultCode: darajaResponseCodeSchema.optional(),
    ResultDesc: z.string().optional(),
  })
  .passthrough();

export const c2bReferenceSchema = z.string().trim().min(1).max(12);

export const c2bAmountSchema = z
  .union([
    z.number().finite(),
    z
      .string()
      .trim()
      .regex(/^\d+(?:\.\d+)?$/)
      .transform(Number),
  ])
  .pipe(z.number().int().positive());

export const c2bPaymentFieldsSchema = z.object({
  BillRefNumber: c2bReferenceSchema,
  TransAmount: c2bAmountSchema,
});

export const c2bIntentSchema = z.object({
  reference: c2bReferenceSchema,
  amount: z.number().int().min(1).max(250_000),
});

export const b2cSchema = z.object({
  amount: z.number().int().min(1).max(70_000_000),
  phone: z.string().min(9).max(16),
  commandId: z.enum(["BusinessPayment", "SalaryPayment", "PromotionPayment"]),
  remarks: z.string().trim().min(1).max(100),
  occasion: z.string().trim().max(100).default(""),
});

export const statusSchema = z.object({
  transactionId: z
    .string()
    .trim()
    .min(6)
    .max(40)
    .regex(/^[A-Za-z0-9]+$/),
  identifierType: z.enum(["1", "2", "4"]).default("4"),
  remarks: z.string().trim().min(1).max(100).default("Payment status query"),
  occasion: z.string().trim().max(100).default(""),
});

export const reversalSchema = z.object({
  transactionId: z
    .string()
    .trim()
    .min(6)
    .max(40)
    .regex(/^[A-Za-z0-9]+$/),
  amount: z.number().int().min(1).max(70_000_000),
  receiverParty: z.string().trim().min(5).max(12),
  receiverIdentifierType: z.enum(["1", "2", "4"]).default("4"),
  remarks: z.string().trim().min(1).max(100),
  occasion: z.string().trim().max(100).default(""),
});

export const c2bRegisterSchema = z.object({
  responseType: z.enum(["Completed", "Cancelled"]).default("Completed"),
});

export const c2bConfirmationSchema = c2bPaymentFieldsSchema.extend({
  TransID: z.string().trim().min(1).max(40),
  MSISDN: z
    .union([z.string().min(1), z.number().int().positive()])
    .transform(String),
});

export const emptySchema = z.object({});
