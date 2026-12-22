"""Deterministic listing optimisation rules.

Pure functions, no I/O: the same input always yields the same proposed
change, which is what makes the batch pipeline testable and its diffs
reviewable. An LLM-backed optimiser can sit behind this same interface
later; nothing here pretends a rule-based pass is more than it is.
"""
import re

MAX_TITLE_LEN = 140


def collapse_whitespace(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def dedupe_words(text: str) -> str:
    seen: set[str] = set()
    out: list[str] = []
    for word in text.split(" "):
        key = word.lower()
        if key and key not in seen:
            seen.add(key)
            out.append(word)
    return " ".join(out)


def cap_title(text: str, limit: int = MAX_TITLE_LEN) -> str:
    if len(text) <= limit:
        return text
    cut = text[:limit].rsplit(" ", 1)[0]
    return cut if cut else text[:limit]


def optimise_title(title: str) -> tuple[str, list[str]]:
    """Return (proposed_title, rule_names_applied)."""
    rules: list[str] = []
    out = collapse_whitespace(title)
    if out != title:
        rules.append("collapse_whitespace")
    deduped = dedupe_words(out)
    if deduped != out:
        rules.append("dedupe_words")
        out = deduped
    capped = cap_title(out)
    if capped != out:
        rules.append("cap_title_140")
        out = capped
    return out, rules
