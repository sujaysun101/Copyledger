"""Guard the factual layer when AI rewrites a listing: numbers, units, promises."""
import re
NUM=re.compile(r"(\d+(?:\.\d+)?)\s*(kg|g|lb|oz|cm|mm|in|inch|inches|ml|l|%|pack|pcs?)?",re.I)
PROMISES=["free shipping","lifetime warranty","waterproof","organic","certified","guaranteed","same-day","fda approved"]
def facts(text):
    return {(float(n), (u or "").lower()) for n,u in NUM.findall(text)}
def promises(text):
    low=text.lower(); return {p for p in PROMISES if p in low}
def check_rewrite(original, rewritten):
    added_facts=sorted(facts(rewritten)-facts(original))
    dropped_facts=sorted(facts(original)-facts(rewritten))
    added_promises=sorted(promises(rewritten)-promises(original))
    return {"added_facts":added_facts,"dropped_facts":dropped_facts,
            "added_promises":added_promises,
            "safe":not added_facts and not added_promises,
            "needs_review":bool(added_facts or dropped_facts or added_promises)}
