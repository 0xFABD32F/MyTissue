import unittest
from solver import solve


class TestSolver(unittest.TestCase):
    def test_pdf_example(self):
        orders = [(120, 200), (90, 220), (85, 177), (80, 189)]
        res = solve(orders, W=300)
        self.assertEqual(res["rouleaux"], 262)
        self.assertEqual(res["perte_totale_cm"], 4635)
        self.assertTrue(res["optimal_prouve"])
        self.assertEqual(res["surplus"], {120: 0, 90: 0, 85: 0, 80: 0})
        self.assertEqual(sum(p["rouleaux"] for p in res["plan"]), 262)


if __name__ == "__main__":
    unittest.main()
