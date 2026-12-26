import sys, unittest
sys.path.insert(0, "tools")
from title_length import title_length, length_status, keyword_coverage, missing_keywords, check_title

TITLE = "Handmade Ceramic Mug - Speckled Glaze Coffee Cup Gift"

class T(unittest.TestCase):
    def test_length(self):
        self.assertEqual(title_length(TITLE), len(TITLE))
        self.assertEqual(length_status(TITLE), "ok")
        self.assertEqual(length_status("Mug"), "too-short")
        self.assertEqual(length_status("x" * 141), "too-long")
        self.assertEqual(length_status(""), "empty")
    def test_coverage(self):
        self.assertEqual(keyword_coverage(TITLE, ["ceramic", "mug", "candle"]), round(2 / 3, 3))
        self.assertEqual(missing_keywords(TITLE, ["ceramic", "candle"]), ["candle"])
        self.assertEqual(keyword_coverage(TITLE, []), 1.0)
    def test_check(self):
        result = check_title(TITLE, ["ceramic", "mug"])
        self.assertEqual(result["status"], "ok")
        self.assertEqual(result["coverage"], 1.0)
        self.assertEqual(result["missing"], [])

if __name__ == "__main__":
    unittest.main()
