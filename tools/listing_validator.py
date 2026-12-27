"""Validation guards for listing rewrite inputs and AI JSON responses."""
from __future__ import annotations

import json
import re
from typing import Any

MAX_TITLE_LEN = 140
MAX_DESCRIPTION_LEN = 10_000
REQUIRED_RESPONSE_KEYS = (
    "optimizedTitle",
    "bulletPoints",
    "fullDescription",
    "seoKeywords",
    "metaDescription",
)
_FENCE_RE = re.compile(r"^\s*```(?:json)?\s*(.*?)\s*```\s*$", re.DOTALL | re.IGNORECASE)


def validate_listing_input(payload: dict[str, Any]) -> list[str]:
    """Return a list of validation error messages for a listing rewrite request."""
    errors: list[str] = []
    if not isinstance(payload, dict):
        return ["payload must be a JSON object"]

    title = payload.get("productName")
    if not isinstance(title, str) or not title.strip():
        errors.append("productName is required and must be a non-empty string")
    elif len(title.strip()) > MAX_TITLE_LEN:
        errors.append(f"productName exceeds max length of {MAX_TITLE_LEN} characters")

    desc = payload.get("currentDescription")
    if desc is not None:
        if not isinstance(desc, str):
            errors.append("currentDescription must be a string")
        elif len(desc) > MAX_DESCRIPTION_LEN:
            errors.append(f"currentDescription exceeds max length of {MAX_DESCRIPTION_LEN} characters")

    price = payload.get("price")
    if price is not None and price != "":
        try:
            numeric_price = float(str(price).replace("$", "").replace(",", "").strip())
            if numeric_price < 0:
                errors.append("price must be non-negative")
        except ValueError:
            errors.append("price must be a valid number")

    category = payload.get("category")
    if category is not None and not isinstance(category, str):
        errors.append("category must be a string")

    return errors


def parse_llm_json(raw_text: str) -> dict[str, Any]:
    """Strip optional markdown code fences and validate required listing keys."""
    if not isinstance(raw_text, str) or not raw_text.strip():
        raise ValueError("LLM response text is empty")

    cleaned = raw_text.strip()
    match = _FENCE_RE.match(cleaned)
    if match:
        cleaned = match.group(1).strip()

    data = json.loads(cleaned)
    if not isinstance(data, dict):
        raise ValueError("Parsed LLM response must be a JSON object")

    missing = [key for key in REQUIRED_RESPONSE_KEYS if key not in data]
    if missing:
        raise ValueError(f"LLM response missing required keys: {', '.join(missing)}")

    return data
