import sys; sys.path.insert(0, "tools")
from seo_score import title_score, description_score, listing_score

DESC = " ".join(["trail"] + ["durable lightweight shoe for daily runs"] * 9)

def test_title_score():
    assert title_score("Trail running shoes for men", "trail") == 100
    assert title_score("", "trail") == 0
    assert title_score("Nice shoes", "trail") == 15

def test_description_score():
    assert description_score(DESC, "trail") == 100
    assert description_score("", "trail") == 0

def test_listing_score_grade():
    out = listing_score("Trail running shoes for men", DESC, "trail", tags=["Trail", "run"])
    assert out["total"] == 100 and out["grade"] == "strong"
    weak = listing_score("Shoes", "nice", "trail")
    assert weak["grade"] == "weak"
