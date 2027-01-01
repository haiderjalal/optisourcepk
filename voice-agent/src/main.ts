import {
  ServerOptions,
  cli,
  defineAgent,
  inference,
  voice,
} from "@livekit/agents";
import { fileURLToPath } from "node:url";

import { GREETINGS, createAgent } from "./agent.ts";
import { AGENT_NAME, readFormKind } from "./form-kinds.ts";

/**
 * The voice receptionist. Each session is one visitor on one form. The form
 * arrives in the dispatch metadata that the website sets on the server.
 */
export default defineAgent({
  entry: async (ctx) => {
    const form = readFormKind(ctx.job.metadata);

    const session = new voice.AgentSession({
      // Speech to text. Nova-3 in multilingual mode copes with mixed English and Urdu.
      stt: new inference.STT({ model: "deepgram/nova-3", language: "multi" }),

      // Text to speech. Flash is the cheapest Inworld model, which keeps the free credit going further.
      tts: new inference.TTS({
        model: "inworld/inworld-tts-2-flash",
        voice: "Ashley",
        language: "en",
      }),

      turnHandling: {
        // Detects when the visitor has finished speaking. Included on LiveKit Cloud.
        turnDetection: new inference.TurnDetector(),
        preemptiveGeneration: { enabled: true },
      },
    });

    await session.start({
      agent: createAgent(form),
      room: ctx.room,
    });

    await ctx.connect();

    // Speak first, so the visitor hears the greeting as soon as the call connects.
    session.say(GREETINGS[form]);
  },
});

cli.runApp(
  new ServerOptions({
    agent: fileURLToPath(import.meta.url),
    agentName: AGENT_NAME,
  }),
);
