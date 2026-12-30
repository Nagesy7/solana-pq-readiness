import unittest
from unittest.mock import patch

from scripts import verify_snapshot


class SnapshotReceipts(unittest.TestCase):
    def test_receipt_links_include_components_and_deduplicate(self):
        src = ('<EdgenetTx tx="new1" /> <EdgenetTx tx="new1">label</EdgenetTx>'
               ' https://explorer.solana.com/tx/old2?cluster=custom')
        with patch("pathlib.Path.read_text", return_value=src), patch.object(
            verify_snapshot, "rpc", side_effect=[
                {"solana-core": "fixture"}, {"meta": {"err": None}}, {"meta": {"err": None}},
            ]
        ) as rpc:
            verify_snapshot.verify_receipts()
        self.assertEqual([c.args[2][0] for c in rpc.call_args_list[1:]], ["new1", "old2"])

    def test_empty_receipt_set_fails_before_network(self):
        with patch("pathlib.Path.read_text", return_value=""), patch.object(
            verify_snapshot, "rpc"
        ) as rpc, self.assertRaisesRegex(ValueError, "No receipts"):
            verify_snapshot.verify_receipts()
        rpc.assert_not_called()
