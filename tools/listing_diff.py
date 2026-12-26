
"""Factual diff guard for listing rewrites: numbers must not change."""
import re
def numbers(text): return re.findall(r"\d+(?:\.\d+)?", text or "")
def factual_changes(original, rewrite):
    return numbers(original)!=numbers(rewrite)
def changed_words(original, rewrite):
    a=set((original or "").lower().split()); b=set((rewrite or "").lower().split())
    return {"added": sorted(b-a), "removed": sorted(a-b)}
