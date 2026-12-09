import json
import os
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import requests

from consul_client import ConsulClient
from node_history import missing_nodes, record_snapshot


START = 1_800_000_000


def node(name="host-01", address="10.0.0.1"):
    return dict(Node=name, Address=address, Datacenter="dc1", Meta={"system_name": "ERP"})


def epoch(value):
    return datetime.fromisoformat(value).timestamp()


class NodeHistoryTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        env = patch.dict(os.environ, CONSUL_NODE_HISTORY_DB=str(Path(tmp.name) / "history.db"),
                         CONSUL_REGISTRATIONS_DB=str(Path(tmp.name) / "registrations.db"))
        env.start()
        self.addCleanup(env.stop)
        self.now = START
        clock = patch("node_history.time", SimpleNamespace(time=lambda: self.now))
        clock.start()
        self.addCleanup(clock.stop)

    def test_loss_return_repeat_and_expiration(self):
        record_snapshot("a", "Alpha", [node()], START)
        record_snapshot("a", "Alpha", [node(address="10.0.0.2")], START + 15)
        self.assertEqual(missing_nodes(), [])
        record_snapshot("a", "Alpha", [], START + 60)
        record_snapshot("a", "Alpha", [], START + 120)
        event, = missing_nodes()
        self.assertEqual(event["Address"], "10.0.0.2")
        self.assertEqual(epoch(event["last_seen_at"]), START + 15)
        self.assertEqual(epoch(event["missing_at"]), START + 60)
        self.assertIsNone(event["returned_at"])

        record_snapshot("a", "Alpha", [node()], START + 180)
        record_snapshot("a", "Alpha", [], START + 240)
        latest, earlier = missing_nodes()
        self.assertIsNone(latest["returned_at"])
        self.assertEqual(epoch(earlier["returned_at"]), START + 180)
        self.now = START + 72 * 3600 + 61
        self.assertEqual(missing_nodes(), [latest])
        self.now += 180
        self.assertEqual(missing_nodes(), [])

    def test_concurrent_checks_keep_one_event_and_ignore_an_older_scan(self):
        record_snapshot("a", "Alpha", [node()], START)
        record_snapshot("b", "Beta", [node()], START)
        with ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(lambda _: record_snapshot("a", "Alpha", [], START + 60), range(8)))

        record_snapshot("a", "Alpha", [node()], START + 30)
        record_snapshot("b", "Beta", [node()], START + 120)
        event, = missing_nodes()
        self.assertEqual(event["cluster"], "Alpha")
        self.assertIsNone(event["returned_at"])

    def test_client_ignores_failed_acl_filtered_and_invalid_responses(self):
        client = ConsulClient("consul.test", dc_name="dc1", history_cluster=("a", "Alpha"))

        def response(data, headers=None):
            result = requests.Response()
            result.status_code = 200
            result.headers.update(headers or {})
            result._content = json.dumps(data).encode()
            return result

        with patch("consul_client.requests.get", side_effect=[
            response([node()]), requests.exceptions.Timeout(),
            response([], {"X-Consul-Results-Filtered-By-ACLs": "true"}), response({}), response([]),
        ]), patch("consul_client.time", SimpleNamespace(time=lambda: self.now)):
            for attempt in range(4):
                self.now = START + attempt * 60
                client.get_nodes()
                self.assertEqual(missing_nodes(), [])
            self.now += 60
            client.get_nodes()

        event, = missing_nodes()
        self.assertEqual(epoch(event["last_seen_at"]), START)
        self.assertEqual(epoch(event["missing_at"]), self.now)


if __name__ == "__main__":
    unittest.main()
