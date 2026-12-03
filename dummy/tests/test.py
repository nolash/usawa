import unittest
import logging

from usawa.test.mem import setup as mem_setup

logging.basicConfig(level=logging.DEBUG)


class TestTestSetups(unittest.TestCase):

    def test_mem_setup(self):
        o = mem_setup()


if __name__ == '__main__':
    unittest.main()
