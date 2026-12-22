from app.optimiser import cap_title, dedupe_words, optimise_title


def test_collapse_and_dedupe():
    new, rules = optimise_title("Organic  Cotton   T-Shirt T-Shirt - Blue")
    assert new == "Organic Cotton T-Shirt - Blue"
    assert rules == ["collapse_whitespace", "dedupe_words"]


def test_clean_title_unchanged():
    new, rules = optimise_title("Plain Mug")
    assert new == "Plain Mug"
    assert rules == []


def test_cap_title_word_boundary():
    long = "word " * 60
    out = cap_title(long.strip())
    assert len(out) <= 140
    assert not out.endswith(" ")


def test_dedupe_words_case_insensitive():
    assert dedupe_words("Red red Blue") == "Red Blue"
