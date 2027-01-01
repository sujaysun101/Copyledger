"""Vellum (formerly Copyledger) pre-export Shopify CSV checklist validator."""

from __future__ import annotations

import csv
import io
from dataclasses import dataclass

REQUIRED_COLUMNS = ("sku", "title", "description")


@dataclass(frozen=True)
class CsvGateResult:
    valid: bool
    row_count: int
    missing_columns: list[str]
    blank_cell_errors: list[str]


def validate_shopify_export_csv(csv_text: str) -> CsvGateResult:
    """Confirm required SKU, title, and description columns exist and are populated before download."""
    if not csv_text or not csv_text.strip():
        return CsvGateResult(valid=False, row_count=0, missing_columns=list(REQUIRED_COLUMNS), blank_cell_errors=[])

    reader = csv.DictReader(io.StringIO(csv_text))
    headers = {h.strip().lower() for h in (reader.fieldnames or []) if h}
    missing = [col for col in REQUIRED_COLUMNS if col not in headers]
    if missing:
        return CsvGateResult(valid=False, row_count=0, missing_columns=missing, blank_cell_errors=[])

    errors: list[str] = []
    rows = 0
    for idx, row in enumerate(reader, start=2):
        rows += 1
        norm = {k.strip().lower(): (v or "").strip() for k, v in row.items() if k}
        for col in REQUIRED_COLUMNS:
            if not norm.get(col):
                errors.append(f"row {idx}: missing {col}")

    return CsvGateResult(
        valid=rows > 0 and len(errors) == 0,
        row_count=rows,
        missing_columns=[],
        blank_cell_errors=errors,
    )
