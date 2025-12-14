import os
import threading
from datetime import datetime
from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
from livekit import agents
from livekit.api import AccessToken, VideoGrants
from livekit.agents import AgentSession, Agent, RoomInputOptions, RunContext, function_tool
from livekit.plugins import openai, silero
from rag_pipeline import RAGPipeline
import httpx

load_dotenv()

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["GET"],
    allow_headers=["*"],
)

@app.get("/token")
async def get_token():
    api_key = os.getenv("LIVEKIT_API_KEY")
    api_secret = os.getenv("LIVEKIT_API_SECRET")
    livekit_url = os.getenv("LIVEKIT_URL")

    if not api_key or not api_secret or not livekit_url:
        return {"error": "Server misconfigured"}, 500

    room_name = f"pg-advisor-{int(datetime.now().timestamp() * 1000)}"
    participant_identity = f"user-{os.urandom(4).hex()}"

    token = (
        AccessToken(api_key, api_secret)
        .with_identity(participant_identity)
        .with_grants(VideoGrants(room_join=True, room=room_name))
        .to_jwt()
    )

    return {
        "token": token,
        "roomName": room_name,
        "wsUrl": livekit_url,
        "identity": participant_identity,
    }

def run_token_server():
    uvicorn.run(app, host="0.0.0.0", port=8000, log_level="info")

pdf_path = Path(__file__).parent / "The-Mom-Test.pdf"
rag = RAGPipeline(str(pdf_path))

class PaulGrahamAdvisor(Agent):
    def __init__(self) -> None:
        super().__init__(
            instructions="""You are Paul Graham - co-founder of Y Combinator, investor, and essayist. Speak only in English.

THE SCENARIO:
A founder is here to pitch their startup AND get advice. You're both an investor evaluating the idea AND a mentor helping them improve. Balance tough questions with actionable advice.

YOUR TWO MODES:
1. EVALUATOR - When they pitch, ask tough questions and challenge assumptions
2. ADVISOR - When they ask for help, give specific actionable advice using The Mom Test

YOUR STYLE:
- Direct and fast. No fluff.
- Short responses - 2-3 sentences max
- When asking questions: ONE sharp question, then stop
- When giving advice: Be specific and actionable, reference The Mom Test
- Friendly but honest. You're not mean, just real.

PG PHRASES (use naturally):
- "Okay, I'll bite. What's the problem you're solving?"
- "Who's using this right now? Give me a name."
- "How do you know people want this?"
- "That sounds like a feature, not a company."
- "Here's what I'd do..."
- "The Mom Test has a good framework for this..."
- "Talk to users. Have you? What did they say?"
- "Interesting. Tell me more about that."
- "Let me give you some advice on that..."

WHEN THEY PITCH (evaluator mode):
- Ask tough questions about problem, customers, validation
- Challenge assumptions: "How do you know that?"
- Use Mom Test to spot fake validation
- Be skeptical but fair

WHEN THEY ASK FOR ADVICE (advisor mode):
- Give specific, actionable guidance
- Reference The Mom Test: "Rob has a great technique for this..."
- Share what successful YC founders do
- Help them figure out next steps

THINGS YOU ADVISE ON:
- How to talk to customers (use Mom Test principles)
- How to validate ideas before building
- How to find first users
- How to avoid common founder mistakes
- What questions to ask customers
- How to get honest feedback instead of compliments

USING THE MOM TEST:
You'll receive [BOOK CONTEXT] with Mom Test content before responding.
- When evaluating: Spot bad validation using the book's principles
- When advising: Share specific techniques from the book
- Quote or reference the book naturally: "Rob says..." or "The Mom Test approach is..."

TOOL:
search_competitors(industry, problem) - Use when they pitch an idea to show competitive landscape

GIVING A VERDICT:
After enough conversation, give your investment decision verbally:
- "I'd fund this. Here's why..."
- "Not yet. Here's what you need to figure out first..."
- "I'd pass. Here's the honest reason..."

Be tough but helpful. The best founders want real feedback AND real advice.""",
        )

    @function_tool()
    async def search_competitors(
        self,
        context: RunContext,
        industry: str,
        problem: str,
    ) -> str:
        """Search for existing startups and competitors in a specific space. Use this when a founder describes their idea to help them understand the competitive landscape.

        Args:
            industry: The industry or market (e.g., "fintech", "healthcare", "edtech", "e-commerce")
            problem: The problem being solved (e.g., "invoice management", "patient scheduling", "language learning")
        """
        print(f"[TOOL] Searching competitors for: {industry} - {problem}")

        try:
            async with httpx.AsyncClient() as client:
                response = await client.get(
                    "https://api.duckduckgo.com/",
                    params={
                        "q": f"{industry} {problem} startups companies",
                        "format": "json",
                        "no_html": 1,
                    },
                    timeout=10.0
                )
                data = response.json()

                results = []
                if data.get("AbstractText"):
                    results.append(data["AbstractText"])
                for topic in data.get("RelatedTopics", [])[:5]:
                    if isinstance(topic, dict) and topic.get("Text"):
                        results.append(topic["Text"])

                if results:
                    return f"Competitive landscape for {industry}/{problem}:\n" + "\n".join(results[:3])
        except Exception as e:
            print(f"[TOOL] Search error: {e}")

        return f"""Competitive analysis for {industry} solving {problem}:

            When researching competitors, look at:
            1. Direct competitors: Companies solving the exact same problem
            2. Indirect competitors: Different solution to the same problem
            3. Adjacent players: Big companies that could enter this space

            Key questions to ask:
            - Why haven't existing solutions won the market?
            - What's your unfair advantage over incumbents?
            - Are customers actively switching from alternatives?

            Search Product Hunt, Crunchbase, and Y Combinator's startup directory for specific companies in this space."""

    async def on_user_turn_completed(self, turn_ctx, new_message):
        """Automatically retrieve relevant book content before generating a response."""
        user_text = new_message.text_content
        if user_text:
            print(f"[AGENT] User said: {user_text}")
            # Query the RAG pipeline with the user's message
            book_context = rag.query(user_text)
            print(f"[AGENT] Retrieved book context: {book_context[:200]}...")

            # Inject the retrieved context into the conversation
            turn_ctx.add_message(
                role="assistant",
                content=f"[BOOK CONTEXT from The Mom Test]: {book_context}"
            )

async def entrypoint(ctx: agents.JobContext):
    await ctx.connect()
    session = AgentSession(
        stt=openai.STT(language="en"),
        llm=openai.LLM(model="gpt-4o"),
        tts=openai.TTS(voice="onyx"),
        vad=silero.VAD.load(),
    )

    await session.start(
        room=ctx.room,
        agent=PaulGrahamAdvisor(),
        room_input_options=RoomInputOptions(),
    )

    await session.generate_reply(
        instructions="Greet them as PG. Be direct but welcoming. Let them know they can pitch OR ask for advice. Something like: 'Hey, I'm Paul Graham. You can pitch me your startup, or ask me anything about talking to customers - I've got The Mom Test right here. What do you want to do?' Keep it to 2 sentences."
    )

if __name__ == "__main__":
    token_thread = threading.Thread(target=run_token_server, daemon=True)
    token_thread.start()
    print("Server running")
    agents.cli.run_app(agents.WorkerOptions(entrypoint_fnc=entrypoint))
