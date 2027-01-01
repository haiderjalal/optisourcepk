# Talk to AI: voice assistant

A "Talk to AI" button sits above the first-order form (`/first-order`) and the trade inquiry form (`/inquiry`). A visitor can speak to a receptionist instead of typing. The assistant collects the details, reads them back, and asks for a clear yes. Only then does the site email the team through Resend and show the visitor a reference.

The assistant never sends anything on its own. Nothing is emailed until the visitor has confirmed every detail.

## How it fits together

```
Browser (VoiceAssistantButton → dialog)
  │  POST /api/voice-assistant/token  {form}        rate limited, validated
  ▼
Site ── creates a LiveKit room + agent dispatch (form set on the server)
  │  returns a 10-minute token
  ▼
LiveKit Cloud room ◄──► Voice agent (voice-agent/, runs on LiveKit Cloud)
                          │  submit_request tool
                          │  POST /api/voice-assistant/submissions
                          │  Authorization: Bearer VOICE_ASSISTANT_SECRET
                          ▼
Site ── validates with the form's own zod schemas
     ── sends the email via the existing first-order / inquiry delivery
     ── returns a reference, which the agent publishes back to the browser
```

| Part                              | Location                                                                              |
| --------------------------------- | ------------------------------------------------------------------------------------- |
| Visitor UI (button, dialog, hook) | `src/features/voice-assistant/`                                                       |
| Token route                       | `src/app/api/voice-assistant/token/route.ts`                                          |
| Submission route (agent only)     | `src/app/api/voice-assistant/submissions/route.ts`                                    |
| Session + delivery services       | `src/services/voice-assistant.service.ts`, `src/services/voice-submission.service.ts` |
| Shared validation                 | `src/lib/validations/voice-assistant.ts`                                              |
| Voice agent                       | `voice-agent/src/` (separate package, deployed to LiveKit Cloud)                      |

## Cost and limits

The stack is LiveKit Cloud's **Build plan**, which has no charge. Its limits are hard caps, not overage:

- Inference credit of about $2.50 a month. This is the real limit: it covers roughly 50 minutes of assistant conversation. When it runs out, new conversations fail until the 1st of the next month (UTC).
- 5 concurrent agent sessions, and 1 agent deployment.
- Cold starts take about 10 to 20 seconds. The visitor hears the greeting after that delay.

If the credit runs out, the button shows its failure message and the form still works. Check usage on the LiveKit dashboard's usage page. The per-minute speech costs are listed there; confirm them before relying on the free allowance.

Models (all hosted by LiveKit Inference): speech to text `deepgram/nova-3` in multilingual mode, text to speech `inworld/inworld-tts-2-flash`, language model `google/gemma-4-31b-it`, and turn detection included with LiveKit Cloud.

**Urdu:** speech recognition handles Urdu. Speech output is listed for Urdu but its quality has not been verified, so the assistant replies in English.

## Setup

### 1. LiveKit Cloud

1. Create a project at cloud.livekit.io on the Build plan.
2. Copy the project URL (`wss://…`), API key and API secret from Project Settings.
3. Install the LiveKit CLI and sign in:

```powershell
winget install LiveKit.LiveKitCLI
lk cloud auth
```

### 2. Secrets for the website

Add these to `.env.local` locally and to Vercel's environment variables in production. Never commit them.

```
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=
VOICE_ASSISTANT_SECRET=   # a long random string, e.g. 64 hex characters
```

Without the three `LIVEKIT_*` variables the button is hidden, and the form works as before. `VOICE_ASSISTANT_SECRET` is used by the agent to send requests. With it unset, the submission route refuses every request.

Generate the secret once, and set the same value on the agent (step 4):

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 3. Resend

The assistant uses the same Resend settings as the forms: `RESEND_API_KEY`, `INQUIRY_FROM_EMAIL`, and `INQUIRY_NOTIFICATION_EMAIL`. Without them the submission is not delivered, and the assistant tells the visitor to try again or WhatsApp the team.

### 4. Deploy the agent

From `voice-agent/`:

```powershell
cd voice-agent
npm install
npm run typecheck
lk agent create        # first time only; generates the agent config for this project
lk agent deploy
```

Then set the agent's secrets. Check the exact subcommand with `lk agent --help` in your CLI version, then run the secrets command it lists with:

```
SITE_URL=https://optisourcepk.com
VOICE_ASSISTANT_SECRET=<the same value as on the website>
```

The agent's name, `optisource-receptionist`, is fixed in `voice-agent/src/form-kinds.ts` and in `VOICE_AGENT_NAME` on the website. Both must match, or the agent will not be dispatched.

### 5. Local development

Run the agent against the LiveKit project from your machine:

```powershell
cd voice-agent
npm run dev
```

Run the website with `npm run dev`. Use the `.env.local` values above. The submission route is called at `SITE_URL`, so set `SITE_URL=http://localhost:3000` for local testing.

## Testing

Automated tests cover the schemas, the token route (unsupported form, and the unconfigured fallback), and the submission route (no secret, wrong secret, invalid fields, undelivered email):

```powershell
npm test
```

Manual checks before release:

1. Open `/first-order` and `/inquiry` on desktop and on a phone. Confirm the button shows, the dialog opens, and focus returns to the button when it closes.
2. Allow the microphone. Confirm the greeting plays and the transcript appears.
3. Give the details and confirm the read-back. Confirm the email arrives at `INQUIRY_NOTIFICATION_EMAIL`, and that the reference on screen matches the one in the email.
4. Decline at the read-back. Confirm nothing is sent.
5. Deny the microphone. Confirm the message explains how to allow it and the form is still available.
6. Mute and unmute, then end the conversation. Confirm the microphone light goes off.

## Security notes

- The token route is rate limited per IP (6 sessions per 10 minutes). Each session runs a paid voice agent.
- The submission route accepts only requests carrying the shared secret, compared in constant time. It validates every field with the same schema as the typed forms, and it fails closed when the secret is unset.
- The visitor's token only allows microphone publishing. It cannot publish data, and the form is chosen on the server, not by the visitor.
- Sessions end after 10 minutes, both on the server (token lifetime) and in the browser.
- Recordings are not stored by the site. Transcripts live in the browser only, for the length of the call.

## Known gaps

- Trade inquiries do not capture catalogue lines by voice. The assistant takes the contact details and the notes; the team gets the lines by following up.
- The assistant does not check a prescription or quote prices.
- Voice output in Urdu is not verified (see above).
