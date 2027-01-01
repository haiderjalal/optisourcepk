# API

Every handler returns the same envelope (`src/types/api.ts`):

```ts
{
  success: boolean;
  message: string;
  data?: T;
  errors?: Record<string, string[]>;   // field name -> messages.
}
```

---

## `POST /api/inquiries`

Accepts a trade inquiry. Public, rate limited, no authentication.

### Request

```jsonc
{
  "contactName": "Ayesha Malik",
  "businessName": "Vision Care Associates",
  "email": "ayesha@example.pk",
  "phone": "0300 1234567",
  "city": "Islamabad",
  "businessType": "practice", // practice | retailer | lab | hospital | distributor | other
  "notes": "Need progressive 1.60 in volume.",
  "lines": [{ "productId": "lns-160-prog", "quantity": 40 }],
  "company": "", // honeypot - must stay empty
}
```

### Validation

Defined once in `src/lib/validations/inquiry.ts` and run by both the form and
this handler.

| Field          | Rule                                                 |
| -------------- | ---------------------------------------------------- |
| `contactName`  | 2-80 characters                                      |
| `businessName` | 2-120 characters                                     |
| `email`        | Valid email, 160 characters max, lowercased          |
| `phone`        | Pakistani format, with or without `+92` / `0` prefix |
| `city`         | 2-60 characters                                      |
| `businessType` | One of the six enum values                           |
| `notes`        | Optional, 2000 characters max                        |
| `lines`        | 40 entries max; unknown `productId`s are dropped     |

### Responses

| Status | Meaning                                                             |
| ------ | ------------------------------------------------------------------- |
| `200`  | Accepted. `data.reference` is the customer-quotable ref.            |
| `400`  | Body was not valid JSON.                                            |
| `413`  | Body larger than 32 KB, declared or measured.                       |
| `415`  | `Content-Type` is not `application/json`.                           |
| `422`  | Validation failed. `errors` is keyed by form field name.            |
| `429`  | Rate limited. `Retry-After` header carries seconds.                 |
| `500`  | Unexpected failure. Nothing internal is exposed.                    |

A submission that trips the honeypot returns `200` with a normal success
message and is never processed — the bot learns nothing from the response.

Delivery to the sales inbox happens after the response is sent, so the
response never waits on the email provider. The `200` message therefore does
not promise delivery; it tells the visitor to call if they do not hear back
within one working day. A failed delivery is logged with the reference.

### Rate limit

5 requests per 10 minutes per client IP, fixed window. Process-local — see
_Known ceilings_ in [`architecture.md`](architecture.md).

---

## `POST /api/voice-assistant/token`

Starts a "Talk to AI" session for one form. Public, rate limited to 6 requests per IP every 10 minutes. No authentication. Details in [voice-assistant.md](voice-assistant.md).

### Request

```json
{ "form": "first-order" }
```

`form` is `first-order` or `trade-inquiry`. Anything else returns `422`.

### Responses

- `200`: `{ "success": true, "message": "...", "data": { "serverUrl", "token", "roomName" } }`. The token is valid for 10 minutes and can only publish the microphone.
- `422`: the form is not one of the two supported values.
- `429`: too many requests. `Retry-After` gives the wait in seconds.
- `503`: LiveKit is not configured or unavailable. The form still works.

## `POST /api/voice-assistant/submissions`

Receives a request the voice agent has captured. **Not for visitors.** Only the voice agent calls it, with the shared secret.

### Headers

`Authorization: Bearer <VOICE_ASSISTANT_SECRET>`. Missing, wrong, or unset secrets return `401`.

### Request

```jsonc
{
  "kind": "first-order", // or "trade-inquiry"
  "fields": {
    "name": "Ayesha Malik",
    "address": "House 12, Street 4, F-7/2, Islamabad",
    "whatsapp": "0300 1234567",
    "prescription": "R: -1.25 -0.50 x 90  PD 62"
  }
}
```

The `fields` object takes the same rules as the typed form for that `kind`. The trade form's `lines` and `voiceNote` do not apply.

### Responses

- `200`: `{ "success": true, "message": "...", "data": { "reference": "OSP-…" } }`. Sent only after the email was accepted by Resend.
- `401`: bad or missing secret. Nothing is sent.
- `413`: body over 16 KB.
- `422`: `errors` maps each incorrect field name to its messages, and `message` names the fields to ask for again.
- `503`: the email was not delivered. The visitor is told to try again or WhatsApp the team.
- `500`: unexpected failure, logged without personal details.

## `GET /api/health`

Liveness probe.

```json
{
  "success": true,
  "message": "Service is healthy.",
  "data": { "status": "ok" }
}
```

Deliberately reports nothing about versions, dependencies or internals.
