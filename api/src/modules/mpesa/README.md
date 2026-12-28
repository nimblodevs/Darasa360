# M-Pesa module

Darasa360 M-Pesa (Safaricom Daraja) integration.

## Structure

- `mpesa.routes.ts` registers Express routes and exports middleware.
- `mpesa.controller.ts` handles HTTP requests and callbacks.
- `mpesa.schema.ts` defines and validates request payloads with Zod.
- `mpesa.service.ts` owns transaction persistence and service-level types.
- `mpesa.daraja.ts` contains the Daraja provider client and utilities.

## Configuration

Set `MPESA_ENVIRONMENT`, `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`,
`MPESA_SHORT_CODE`, `MPESA_PASSKEY`, `MPESA_INITIATOR_NAME`,
`MPESA_SECURITY_CREDENTIAL`, `MPESA_CALLBACK_BASE_URL`,
`MPESA_CALLBACK_TOKEN`, `MPESA_API_KEY`, and `DATABASE_URL`.
