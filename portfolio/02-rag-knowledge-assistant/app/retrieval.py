"""Hybrid retrieval: BM25 (exact terms, numbers, product names) + dense
semantic vectors (paraphrases), fused with Reciprocal Rank Fusion.

The dense encoder here is LSA (TF-IDF + SVD) so the project runs offline with
no API keys. In production `DenseIndex.encode` is swapped for an embedding
model (OpenAI, Voyage, bge-m3) and the matrix for pgvector / Qdrant; the
fusion, filtering and evaluation code stays the same.
"""
from __future__ import annotations

import math
import re
from collections import Counter

import numpy as np
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer

from .ingest import Chunk

TOKEN = re.compile(r"[a-z0-9]+")
STOP = set("a an the is are was of to in on for and or with by be can do does did i my me we our us you your what how "
           "when where which who why will would should could it its at from that this as if after before have has get "
           "got need make many much long happens happen came come go goes use s t something anything there any".split())

# Small domain synonym map: the kind of thing you learn from a client's real queries.
SYNONYMS = {"return": "refund", "money": "refund", "ship": "shipping", "shipp": "shipping",
            "deliver": "delivery", "deliv": "delivery", "holiday": "leave", "vacation": "leave", "otps": "otp",
            "guarantee": "warranty", "broken": "damag", "damaged": "damag", "cost": "charge", "fee": "charge",
            "company": "partner", "chatbot": "chat", "bot": "chat", "extraction": "extract", "reach": "contact",
            "email": "contact", "begin": "start", "kick": "start"}


def stem(t: str) -> str:
    """Deliberately tiny stemmer: plurals and -ed/-able, enough for policy text."""
    for suf, rep in (("ies", "y"), ("able", ""), ("ed", ""), ("s", "")):
        if len(t) > 4 and t.endswith(suf):
            return t[: -len(suf)] + rep
    return t


def tokenize(text: str) -> list[str]:
    toks = [t for t in TOKEN.findall(text.lower()) if t not in STOP]
    return [SYNONYMS.get(stem(t), stem(t)) for t in toks]


class BM25:
    def __init__(self, docs: list[list[str]], k1: float = 1.5, b: float = 0.75) -> None:
        self.docs, self.k1, self.b = docs, k1, b
        self.avgdl = sum(map(len, docs)) / max(len(docs), 1)
        df = Counter(t for d in docs for t in set(d))
        n = len(docs)
        self.idf = {t: math.log(1 + (n - f + 0.5) / (f + 0.5)) for t, f in df.items()}
        self.tf = [Counter(d) for d in docs]

    def scores(self, query: list[str]) -> np.ndarray:
        out = np.zeros(len(self.docs))
        for i, (tf, d) in enumerate(zip(self.tf, self.docs)):
            norm = self.k1 * (1 - self.b + self.b * len(d) / self.avgdl)
            out[i] = sum(self.idf.get(t, 0) * tf[t] * (self.k1 + 1) / (tf[t] + norm) for t in query if t in tf)
        return out


    def coverage(self, query: list[str], text_tokens: set[str]) -> float:
        """Share of the query's information (IDF mass) found in a chunk. Words the
        corpus has never seen get the maximum IDF: if a user asks about 'bitcoin'
        and no document mentions it, that is strong evidence the answer isn't here."""
        if not query:
            return 0.0
        top = max(self.idf.values())
        w = [self.idf.get(t, top) for t in query]
        return sum(wi for wi, t in zip(w, query) if t in text_tokens) / sum(w)


class DenseIndex:
    def __init__(self, texts: list[str], dims: int = 48) -> None:
        self.vec = TfidfVectorizer(tokenizer=tokenize, lowercase=False, token_pattern=None, ngram_range=(1, 2))
        x = self.vec.fit_transform(texts)
        self.svd = TruncatedSVD(n_components=min(dims, x.shape[1] - 1, x.shape[0] - 1), random_state=0)
        self.matrix = self._norm(self.svd.fit_transform(x))

    @staticmethod
    def _norm(m: np.ndarray) -> np.ndarray:
        return m / (np.linalg.norm(m, axis=1, keepdims=True) + 1e-9)

    def encode(self, text: str) -> np.ndarray:
        return self._norm(self.svd.transform(self.vec.transform([text])))[0]

    def scores(self, query: str) -> np.ndarray:
        return self.matrix @ self.encode(query)


class HybridRetriever:
    def __init__(self, chunks: list[Chunk]) -> None:
        self.chunks = chunks
        self.texts = texts = [f"{c.title} {c.section} {c.text}" for c in chunks]
        self.bm25 = BM25([tokenize(t) for t in texts])
        self.dense = DenseIndex(texts)

    def search(self, query: str, roles: set[str], k: int = 4, rrf_k: int = 60) -> list[tuple[Chunk, float, float]]:
        """Return (chunk, fused_score, query_coverage). Access control is applied
        *before* ranking, so restricted text can never reach the answer."""
        allowed = np.array([c.access == "all" or c.access in roles for c in self.chunks])
        bm = np.where(allowed, self.bm25.scores(tokenize(query)), -np.inf)
        de = np.where(allowed, self.dense.scores(query), -np.inf)
        fused = np.zeros(len(self.chunks))
        for s in (bm, de):
            order = np.argsort(-s)
            for rank, idx in enumerate(order):
                if np.isfinite(s[idx]):
                    fused[idx] += 1.0 / (rrf_k + rank + 1)
        # field boost: a query that names a section ("WhatsApp", "cookies", "contact")
        # should prefer that section over passages that only mention the word
        q_set = set(tokenize(query))
        if q_set:
            fused = fused + 0.012 * np.array([len(q_set & set(tokenize(f"{c.title} {c.section}"))) / len(q_set)
                                              for c in self.chunks])
        # current policy beats superseded policy when both match
        fused = fused * np.array([0.8 if c.superseded else 1.0 for c in self.chunks])
        fused[~allowed] = -1
        top = np.argsort(-fused)[:k]
        q = tokenize(query)
        return [(self.chunks[i], float(fused[i]), self.bm25.coverage(q, set(tokenize(self.texts[i]))))
                for i in top if fused[i] > 0]
