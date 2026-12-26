
import unittest,sys; sys.path.insert(0,"tools")
from listing_diff import numbers, factual_changes, changed_words
class T(unittest.TestCase):
 def test_numbers(self):
  self.assertEqual(numbers("Fits 12 inch pans, 2 pack"),["12","2"])
  self.assertTrue(factual_changes("Fits 12 inch pans","Fits 14 inch pans"))
  self.assertFalse(factual_changes("Fits 12 inch pans","Pans that fit 12 inch"))
 def test_words(self):
  out=changed_words("soft cotton shirt","soft cotton tee"); self.assertEqual(out["added"],["tee"])
if __name__=="__main__": unittest.main()
