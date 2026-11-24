import os
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

from node_registrations import observe_nodes


def node(name="old", index=10):
    return dict(Node=name, ID=name, Datacenter="dc1", CreateIndex=index)


class RegistrationTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.env = patch.dict(os.environ, CONSUL_REGISTRATIONS_DB=str(Path(self.tmp.name) / "nodes.db"))
        self.env.start()

    def tearDown(self):
        self.env.stop()
        self.tmp.cleanup()

    def test_baseline_new_nodes_and_restart(self):
        self.assertEqual(observe_nodes([], "dc1"), [])
        old = observe_nodes([node()], "dc1")[0]
        self.assertTrue(old["Registration"]["initial_inventory"])
        observed = observe_nodes([node(), node("new")], "dc1")
        self.assertEqual(old["Registration"], observed[0]["Registration"])
        self.assertFalse(observed[1]["Registration"]["initial_inventory"])
        self.assertEqual(observed, observe_nodes([node(), node("new")], "dc1"))

    def test_reregistration_and_source_isolation(self):
        observe_nodes([node()], "dc1")
        self.assertFalse(observe_nodes([node(index=99)], "dc1")[0]["Registration"]["initial_inventory"])
        self.assertTrue(observe_nodes([node(index=99)], "other-cluster")[0]["Registration"]["initial_inventory"])

    def test_concurrent_workers_keep_one_first_seen(self):
        observe_nodes([node()], "dc1")
        with ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(lambda _: observe_nodes([node("new")], "dc1"), range(8)))
        self.assertTrue(all(result == results[0] for result in results))


if __name__ == "__main__":
    unittest.main()
