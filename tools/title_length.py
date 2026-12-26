"""Listing title length and keyword coverage checker."""

MAX_LEN = 140

def title_length(title):
    return len(title)

def length_status(title, max_len=MAX_LEN):
    n = len(title)
    if n == 0:
        return "empty"
    if n > max_len:
        return "too-long"
    if n < 30:
        return "too-short"
    return "ok"

def keyword_coverage(title, keywords):
    """Fraction of keywords present in the title (case-insensitive)."""
    if not keywords:
        return 1.0
    lowered = title.lower()
    hits = sum(1 for k in keywords if k.lower() in lowered)
    return round(hits / len(keywords), 3)

def missing_keywords(title, keywords):
    lowered = title.lower()
    return [k for k in keywords if k.lower() not in lowered]

def check_title(title, keywords, max_len=MAX_LEN):
    return {
        "length": title_length(title),
        "status": length_status(title, max_len),
        "coverage": keyword_coverage(title, keywords),
        "missing": missing_keywords(title, keywords),
    }
