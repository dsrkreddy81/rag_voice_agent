import os
from dotenv import load_dotenv
from llama_index.core import VectorStoreIndex, SimpleDirectoryReader, Settings
from llama_index.embeddings.openai import OpenAIEmbedding
from llama_index.llms.openai import OpenAI
from llama_index.core.node_parser import SentenceSplitter

load_dotenv()

class RAGPipeline:
    def __init__(self, pdf_path: str):
        print(f"[RAG] Initializing with PDF: {pdf_path}")
        Settings.embed_model = OpenAIEmbedding(model="text-embedding-3-small")
        Settings.llm = OpenAI(model="gpt-4o-mini")
        documents = SimpleDirectoryReader(input_files=[pdf_path]).load_data()
        print(f"[RAG] Loaded {len(documents)} document(s)")
        parser = SentenceSplitter(chunk_size=512, chunk_overlap=50)
        nodes = parser.get_nodes_from_documents(documents)
        print(f"[RAG] Created {len(nodes)} chunks")

        self.index = VectorStoreIndex(nodes)
        self.query_engine = self.index.as_query_engine(
            similarity_top_k=3,
            response_mode="compact"
        )
        print("[RAG] Pipeline ready")

    def query(self, question: str) -> str:
        print(f"[RAG] >>> QUERYING: {question}")
        response = self.query_engine.query(question)
        result = str(response)
        print(f"[RAG] <<< RESPONSE: {result[:200]}...")
        return result