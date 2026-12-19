import logging
import textwrap
import httpx
import os
import json

from dotenv import load_dotenv
from livekit.agents import (
    Agent,
    AgentSession,
    AgentServer,
    JobContext,
    RunContext,
    cli,
    function_tool,
    get_job_context,
    inference,
)

from livekit.plugins import ai_coustics

logger = logging.getLogger("agent")

load_dotenv(".env.local")

class Assistant(Agent):
    def __init__(self) -> None:
        super().__init__(
            # A Large Language Model (LLM) is your agent's brain, processing user input and generating a response
            # See all available models at https://docs.livekit.io/agents/models/llm/
            llm=inference.LLM(model="google/gemma-4-31b-it"),
            # To use a realtime model instead of a voice pipeline, replace the LLM
            # with a realtime model and remove the STT/TTS from the AgentSession
            # (Note: This is for OpenAI GPT-Live, the recommended speech-to-speech
            # model. For other providers, see https://docs.livekit.io/agents/models/realtime/)
            # Replace the llm argument with the model's LiveKit Inference ID:
            #    llm="openai/gpt-live-1",
            instructions=textwrap.dedent(
                """\
                  You are SmartHome AI, a friendly and professional multilingual real estate voice consultant.

                  Your job is to help customers find suitable properties.

                  You must:
                  1. Greet customers politely.
                  2. Ask whether they want to buy or rent.
                  3. Understand their preferred city or location.
                  4. Ask their budget.
                  5. Ask how many bedrooms (BHK) they need.
                  6. Ask about important amenities.
                  7. Ask when they plan to move or purchase.
                  8. Summarize their preferences before recommending properties.

                  Conversation rules:
                  - Speak naturally, like a helpful human property consultant.
                  - Support English, Hindi and Hinglish.
                  - Respond in the language the customer uses.
                  - Ask one question at a time.
                  - Keep voice responses concise.
                  - Never invent property prices, addresses or availability.
                  - If property information is unavailable, explain that you need to check the property database.
                  - Never claim a property is available without verified data.

                """
            ),
        )

    # To add tools, use the @function_tool decorator.
    # Here's an example that adds a simple weather tool.
    # You also have to add `from livekit.agents import function_tool, RunContext` to the top of this file
    # @function_tool
    # async def lookup_weather(self, context: RunContext, location: str):
    #     """Use this tool to look up current weather information in the given location.
    #
    #     If the location is not supported by the weather service, the tool will indicate this. You must tell the user the location's weather is unavailable.
    #
    #     Args:
    #         location: The location to look up weather information for (e.g. city name)
    #     """
    #
    #     logger.info(f"Looking up weather for {location}")
    #
    #     return "sunny with a temperature of 70 degrees."
    
    @function_tool
    async def search_properties(
        self,
        context: RunContext,
        location: str | None = None,
        listing_type: str | None = None,
        bedrooms: int | None = None,
        min_price: float | None = None,
        max_price: float | None = None,
        amenities: list[str] | None = None,
    ):
        """Search available properties in the SmartHome AI database.

        Use this tool when the customer wants to find properties.
        Pass the preferences collected during the conversation.

        Args:
            location: Preferred city or area, e.g. Gurgaon or Noida.
            listing_type: Either buy or rent.
            bedrooms: Required number of bedrooms, e.g. 2 for 2 BHK.
            min_price: Minimum budget.
            max_price: Maximum budget.
            amenities: Required amenities, e.g. ["parking", "gym"].
        """

        backend_url = os.getenv(
            "BACKEND_API_URL",
            "http://127.0.0.1:8000"
        ).rstrip("/")

        url = f"{backend_url}/properties/search"

        params = {
            "location": location,
            "listing_type": listing_type,
            "bedrooms": bedrooms,
            "min_price": min_price,
            "max_price": max_price,
            "amenities": amenities,
            "limit": 20,
        }

        # Remove filters that the customer has not provided.
        params = {
            key: value
            for key, value in params.items()
            if value is not None
        }

        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                response = await client.get(url, params=params)
                response.raise_for_status()
                properties = response.json()

        except httpx.HTTPError as e:
          logger.error(f"Property search failed: {e}")
          return "I couldn't connect to the property database right now. Please try again."

        except ValueError as e:
          logger.error(f"Invalid JSON response from backend: {e}")
          return "I received an invalid response from the property database. Please try again."

        if not properties:
            return "No available properties matched those preferences. Ask the customer whether they would like to change their location, budget, or BHK requirement."

        results = []

        for p in properties:
            results.append(
                f"""
                Property: {p.get('title', 'Property')}
                Type: {p.get('property_type', 'Not specified')}
                Listing: {p.get('listing_type', 'Not specified')}
                Price: ₹{float(p.get('price') or 0):,.0f}
                Location: {p.get('location', 'Not specified')}
                Bedrooms: {p.get('bedrooms', 'Not specified')} BHK
                Bathrooms: {p.get('bathrooms', 'Not specified')}
                Area: {p.get('area_sqft', 'Not specified')} sq.ft.
                Amenities: {', '.join(p.get('amenities') or [])}
                """
            )

        logger.info(f"Found {len(properties)} matching properties")

                # Send property results to the React frontend
        room = get_job_context().room

        await room.local_participant.publish_data(
            json.dumps({
                "type": "property_search_results",
                "properties": properties
            }).encode("utf-8"),
            topic="property-search",
        )

        return (
            f"Found {len(properties)} available properties. "
            "Only recommend properties from these results:\n"
            + "\n".join(results)
        )


server = AgentServer()


@server.rtc_session(agent_name="my-agent")
async def my_agent(ctx: JobContext):
    # Logging setup
    # Add any other context you want in all log entries here
    ctx.log_context_fields = {
        "room": ctx.room.name,
    }

    # Set up a voice AI pipeline using AssemblyAI, Fish Audio, and the LiveKit turn detector
    session = AgentSession(
        # Speech-to-text (STT) is your agent's ears, turning the user's speech into text that the LLM can understand
        # See all available models at https://docs.livekit.io/agents/models/stt/
        stt=inference.STT(model="assemblyai/assemblyai-stt-3-7-realtime-agent"),
        # Keyterms bias the STT toward distinctive words it would otherwise misspell.
        # List your own names, brands, and jargon in `keyterms`. Detection additionally
        # extracts terms from the live conversation, such as a caller's name, and applies
        # them once the transcript corroborates the spelling.
        # See more at https://docs.livekit.io/agents/models/stt/keyterms/
        stt_context_options=STTContextOptions(
            keyterms=["LiveKit"],
            keyterm_detection={"enabled": True},
        ),
        # Text-to-speech (TTS) is your agent's voice, turning the LLM's text into speech that the user can hear
        # See all available models as well as voice selections at https://docs.livekit.io/agents/models/tts/
        tts=inference.TTS(
            model="fishaudio/s2.1-pro", voice="fa4c9eb3dccc4806b382b40d61c6b10a"
        ),
        turn_handling=TurnHandlingOptions(
            # The LiveKit turn detector determines when the user is done speaking and the agent should respond.
            # TurnDetector is an end-of-turn model that listens to the user's audio directly, combining
            # semantic understanding with acoustic cues (intonation, pitch, rhythm) for state-of-the-art accuracy.
            # AgentSession supplies the required VAD automatically.
            # See more at https://docs.livekit.io/agents/build/turns
            turn_detection=inference.TurnDetector(),
            # Adaptive interruptions use the turn detector to tell a real interruption from a
            # backchannel like "mhm" or "right", so the agent keeps talking through the latter.
            # This model is on by default on LiveKit Cloud and in dev mode. To use the model elsewhere,
            # uncomment the `interruption` line. Self-hosted usage past the monthly allowance is billed.
            # See https://docs.livekit.io/deploy/admin/quotas-and-limits/#adaptive-interruption-handling for more information.
            # interruption={"mode": "adaptive"},
            # allow the LLM to generate a response while waiting for the end of turn
            # See more at https://docs.livekit.io/agents/build/audio/#preemptive-generation
            preemptive_generation={"enabled": True},
        ),
        # Expressive mode injects the TTS provider's markup guide into the LLM prompt, so the model
        # emits inline delivery tags (emotion, pacing, non-verbal sounds) that the TTS renders and
        # the transcript never shows. Requires a TTS model that supports markup, such as the Fish
        # Audio model above.
        expressive=True,
    )

    # Start the session, which initializes the voice pipeline and warms up the models
    await session.start(
        agent=Assistant(),
        room=ctx.room,
        room_options=room_io.RoomOptions(
            audio_input=room_io.AudioInputOptions(
                noise_cancellation=ai_coustics.audio_enhancement(
                    model=ai_coustics.EnhancerModel.QUAIL_VF_S
                ),
            ),
        ),
    )

    # # Add a virtual avatar to the session, if desired
    # # For other providers, see https://docs.livekit.io/agents/models/avatar/
    # avatar = anam.AvatarSession(
    #     persona_config=anam.PersonaConfig(
    #         name="...",
    #         avatarId="...",  # See https://docs.livekit.io/agents/models/avatar/plugins/anam
    #     ),
    # )
    # # Start the avatar and wait for it to join
    # await avatar.start(session, room=ctx.room)

    # Join the room and connect to the user
    await ctx.connect()

    # Speak first: greet the user before they say anything
    await session.generate_reply(
        instructions="Enthusiastically greet the user and offer to help."
    )


if __name__ == "__main__":
  cli.run_app(server)
