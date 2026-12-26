"""Listing SEO score checker."""
import re

def _words(text):
    return re.findall(r"[a-z0-9]+", (text or "").lower())

def title_score(title, keyword):
    words = _words(title)
    if not words:
        return 0
    score = 0
    if keyword.lower() in (title or "").lower():
        score += 50
    if 5 <= len(words) <= 12:
        score += 30
    elif len(words) < 5:
        score += 15
    if words[0] == keyword.lower().split()[0]:
        score += 20
    return min(score, 100)

def description_score(description, keyword):
    words = _words(description)
    if not words:
        return 0
    score = 0
    hits = sum(1 for w in words if w == keyword.lower().split()[0])
    if hits >= 1:
        score += 40
    if len(words) >= 50:
        score += 40
    elif len(words) >= 25:
        score += 20
    if hits <= max(1, len(words) // 20):
        score += 20
    return min(score, 100)

def listing_score(title, description, keyword, tags=None):
    parts = {"title": title_score(title, keyword),
             "description": description_score(description, keyword),
             "tags": 100 if tags and keyword.lower() in [t.lower() for t in tags] else 0}
    total = round(0.5 * parts["title"] + 0.4 * parts["description"] + 0.1 * parts["tags"])
    parts["total"] = total
    parts["grade"] = "strong" if total >= 80 else "ok" if total >= 50 else "weak"
    return parts
