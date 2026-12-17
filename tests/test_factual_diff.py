import sys,os; sys.path.insert(0,os.path.join(os.path.dirname(__file__),"..","tools"))
from factual_diff import *
def test_clean_rewrite_is_safe():
    r=check_rewrite("Steel bottle, 750 ml, keeps drinks cold.","A 750 ml steel bottle for cold drinks all day.")
    assert r["safe"] and not r["needs_review"]
def test_invented_spec_blocked():
    r=check_rewrite("Steel bottle, 750 ml.","Steel bottle, 750 ml, weighs only 200 g.")
    assert not r["safe"] and (200.0,"g") in r["added_facts"]
def test_invented_promise_blocked():
    r=check_rewrite("Cotton shirt.","Organic cotton shirt with free shipping.")
    assert set(r["added_promises"])=={"organic","free shipping"} and not r["safe"]
def test_dropped_fact_needs_review_but_not_unsafe():
    r=check_rewrite("Bottle 750 ml, 2 pack.","A great bottle.")
    assert r["safe"] and r["needs_review"] and r["dropped_facts"]
