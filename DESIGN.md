# Design Decisions & Assumptions

## Key Design Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| **RAG Framework** | LlamaIndex | Simple API, good defaults for demo |
| **RAG Method** | Hook-based (not tool-based) | LLM inconsistently called tools; hooks guarantee 100% RAG usage |
| **Chunking** | 512 tokens, 50 overlap | Balance between context and precision |
| **Embedding** | text-embedding-3-small | Best cost/quality ratio |
| **Vector Store** | In-memory | Simple setup; rebuilds on restart (~5-10s) |
| **Voice Stack** | OpenAI (STT, TTS) + Silero VAD | Quality + easy integration |

## Trade-offs

| Trade-off | Accepted Because |
|-----------|------------------|
| RAG queries on every message (even "hello") | Guarantees book content is always available |
| Higher LLM cost (GPT-4o) | Reliability matters more for demo |
| Index rebuilds on restart | No external DB dependencies |
| Single PDF only | Focused scope for demo |