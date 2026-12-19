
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
    STTContextOptions,
    TurnHandlingOptions,
    cli,
    function_tool,
    get_job_context,
    inference,
    room_io,
)

from livekit.plugins import ai_coustics


logger = logging.getLogger("agent")

load_dotenv(".env.local")


class Assistant(Agent):
    def __init__(self) -> None:
        super().__init__(
            llm=inference.LLM(model="google/gemma-4-31b-it"),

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
            return (
                "No available properties matched those preferences. "
                "Ask the customer whether they would like to change "
                "their location, budget, or BHK requirement."
            )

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

    ctx.log_context_fields = {
        "room": ctx.room.name,
    }

    session = AgentSession(
        stt=inference.STT(
            model="assemblyai/assemblyai-stt-3-7-realtime-agent"
        ),

        stt_context_options=STTContextOptions(
            keyterms=["LiveKit"],
            keyterm_detection={"enabled": True},
        ),

        tts=inference.TTS(
            model="fishaudio/s2.1-pro",
            voice="fa4c9eb3dccc4806b382b40d61c6b10a",
        ),

        turn_handling=TurnHandlingOptions(
            turn_detection=inference.TurnDetector(),
            preemptive_generation={"enabled": True},
        ),

        expressive=True,
    )

    # Start the voice session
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

    # Greet the user first
    await session.generate_reply(
        instructions="Enthusiastically greet the user and offer to help."
    )


if __name__ == "__main__":
    cli.run_app(server)
