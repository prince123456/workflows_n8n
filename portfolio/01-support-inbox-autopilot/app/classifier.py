"""Intent classifier: TF-IDF (word + char n-grams) + logistic regression.

Why not send everything to an LLM? Cost and latency. A small classical model
handles the bulk of traffic in ~1 ms per ticket for free, and reports a
calibrated confidence. Only low-confidence tickets need an LLM or a human.
"""
from __future__ import annotations

import csv
from dataclasses import dataclass
from pathlib import Path

from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import FeatureUnion, Pipeline
from sklearn.feature_extraction.text import TfidfVectorizer

DATA = Path(__file__).resolve().parents[1] / "data" / "tickets.csv"


@dataclass
class Prediction:
    intent: str
    confidence: float


def load_rows(path: Path = DATA) -> tuple[list[str], list[str]]:
    with path.open(encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    return [r["text"] for r in rows], [r["intent"] for r in rows]


def build_pipeline() -> Pipeline:
    features = FeatureUnion([
        ("word", TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, min_df=1)),
        # char n-grams make the model robust to typos ("refnud", "cancle")
        ("char", TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True)),
    ])
    return Pipeline([("features", features), ("clf", LogisticRegression(max_iter=2000, C=4.0))])


class IntentClassifier:
    def __init__(self) -> None:
        self.pipe = build_pipeline()
        texts, labels = load_rows()
        self.pipe.fit(texts, labels)

    def predict(self, text: str) -> Prediction:
        proba = self.pipe.predict_proba([text])[0]
        best = int(proba.argmax())
        return Prediction(self.pipe.classes_[best], float(proba[best]))
