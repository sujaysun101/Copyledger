import unittest

from tools.shopify_csv_gate import validate_shopify_export_csv


class TestVellumShopifyCsvGate(unittest.TestCase):
    def test_valid_csv_passes_gate(self) -> None:
        raw = "sku,title,description\nSKU-1,Linen Shirt,Breathable organic linen shirt\n"
        res = validate_shopify_export_csv(raw)
        self.assertTrue(res.valid)
        self.assertEqual(res.row_count, 1)
        self.assertEqual(res.missing_columns, [])
        self.assertEqual(res.blank_cell_errors, [])

    def test_missing_required_column_fails(self) -> None:
        res = validate_shopify_export_csv("sku,title\nSKU-1,Mug\n")
        self.assertFalse(res.valid)
        self.assertEqual(res.missing_columns, ["description"])

    def test_blank_required_cell_flagged(self) -> None:
        res = validate_shopify_export_csv("sku,title,description\nSKU-1,,Nice mug\n")
        self.assertFalse(res.valid)
        self.assertEqual(res.blank_cell_errors, ["row 2: missing title"])


if __name__ == "__main__":
    unittest.main()
