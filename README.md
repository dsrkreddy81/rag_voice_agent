# Talk to Paul Graham - YC Advisor Simulator

A RAG-enabled voice agent that lets you pitch your startup to Paul Graham and get advice using "The Mom Test" book.

## The Problem This Solves

Founders struggle with:
- Validating ideas before building
- Talking to customers without getting fake validation
- Knowing what questions to ask potential users

This voice agent simulates talking to Paul Graham, who uses "The Mom Test" book to help founders find truth, not validation.

## Demo

**Two Modes:**
1. **Pitch Mode** - Present your startup idea, get tough questions
2. **Advice Mode** - Ask how to validate ideas, talk to customers, avoid common mistakes

**Features:**
- Real-time voice conversation with PG
- Live transcript of the conversation
- 10-minute countdown timer (like a real YC interview)
- RAG-powered responses from The Mom Test book
- Competitor search tool when you pitch an idea

## Architecture

```
Frontend (Next.js) → LiveKit Cloud → Backend (Python Agent)
                                          ↓
                                    RAG Pipeline (LlamaIndex)
                                          ↓
                                    The Mom Test PDF
```

## Tech Stack

| Component | Technology |
|-----------|------------|
| Voice Agent | LiveKit Agents SDK |
| LLM | GPT-4o |
| STT/TTS | OpenAI Whisper / TTS |
| RAG | LlamaIndex |
| Frontend | Next.js + LiveKit React |

## Setup

### 1. Backend
```bash
cd backend
python -m venv venv
venv\Scripts\activate  # Windows
pip install -r requirements.txt
```

### 2. Environment Variables
Create `backend/.env`:
```
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=your_key
LIVEKIT_API_SECRET=your_secret
OPENAI_API_KEY=sk-your-key
```

### 3. Add PDF
Place `The-Mom-Test.pdf` in `backend/`

### 4. Frontend
```bash
cd frontend
npm install
```

### 5. Run
```bash
# Terminal 1
cd backend && python agent.py dev

# Terminal 2
cd frontend && npm run dev
```

Open http://localhost:3000

## Testing

| Feature | How to Test |
|---------|-------------|
| **RAG** | Ask "What are the rules of The Mom Test?" |
| **Tool** | Pitch a startup → triggers competitor search |
| **Modes** | Pitch to get grilled, ask for advice to get help |
