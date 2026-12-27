import json
import sys
import unittest

sys.path.insert(0, "tools")
from listing_validator import parse_llm_json, validate_listing_input


class TestListingValidator(unittest.TestCase):
    def test_valid_payload(self):
        errors = validate_listing_input(
            {
                "productName": "Handmade Ceramic Mug",
                "currentDescription": "Speckled glaze stoneware cup.",
                "price": "$24.99",
                "category": "Home & Kitchen",
            }
        )
        self.assertEqual(errors, [])

    def test_rejects_missing_or_blank_title(self):
        self.assertTrue(any("productName" in e for e in validate_listing_input({})))
        self.assertTrue(any("productName" in e for e in validate_listing_input({"productName": "   "})))

    def test_rejects_negative_or_invalid_price(self):
        self.assertTrue(any("price" in e for e in validate_listing_input({"productName": "Mug", "price": -5})))
        self.assertTrue(any("price" in e for e in validate_listing_input({"productName": "Mug", "price": "abc"})))

    def test_rejects_oversized_title(self):
        self.assertTrue(any("max length" in e for e in validate_listing_input({"productName": "x" * 141})))

    def test_parse_llm_json_strips_markdown_fences(self):
        sample = {
            "optimizedTitle": "Handmade Ceramic Mug 12oz",
            "bulletPoints": ["Lead-free glaze"],
            "fullDescription": "Durable everyday coffee mug.",
            "seoKeywords": ["ceramic mug", "coffee cup"],
            "metaDescription": "Shop our handmade speckled ceramic mug.",
        }
        wrapped = f"```json\n{json.dumps(sample)}\n```"
        self.assertEqual(parse_llm_json(wrapped)["optimizedTitle"], sample["optimizedTitle"])

    def test_parse_llm_json_rejects_missing_keys(self):
        with self.assertRaises(ValueError):
            parse_llm_json('{"optimizedTitle": "Only title"}')


if __name__ == "__main__":
    unittest.main()
