import time
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import gateway


class GatewayValidationTests(unittest.TestCase):
    def test_valid_full_reading(self) -> None:
        parsed = gateway.parse_and_validate_reading(
            '{"moisture":44,"temp":22.5,"humidity":55}'
        )
        self.assertEqual(parsed, {"moisture": 44, "temp": 22.5, "humidity": 55})

    def test_null_fields_preserved(self) -> None:
        parsed = gateway.parse_and_validate_reading(
            '{"moisture":null,"temp":22.5,"humidity":null}'
        )
        self.assertEqual(parsed, {"moisture": None, "temp": 22.5, "humidity": None})

    def test_out_of_range_values_coerced_to_none(self) -> None:
        parsed = gateway.parse_and_validate_reading(
            '{"moisture":150,"temp":-99,"humidity":-5}'
        )
        self.assertEqual(parsed, {"moisture": None, "temp": None, "humidity": None})

    def test_malformed_json_returns_none(self) -> None:
        self.assertIsNone(gateway.parse_and_validate_reading("not-json"))
        self.assertIsNone(gateway.parse_and_validate_reading("[]"))
        self.assertIsNone(gateway.parse_and_validate_reading('{"foo":1}'))


class GatewayWriteAndPushPolicyTests(unittest.TestCase):
    def test_should_write_on_change_or_heartbeat(self) -> None:
        r1 = {"moisture": 50, "temp": 22.0, "humidity": 55}
        r2 = {"moisture": 49, "temp": 22.0, "humidity": 55}
        self.assertTrue(gateway.should_write_reading(None, r1, 0, 100, 60))
        self.assertFalse(gateway.should_write_reading(r1, r1, 100, 130, 60))
        self.assertTrue(gateway.should_write_reading(r1, r2, 100, 110, 60))
        self.assertTrue(gateway.should_write_reading(r1, r1, 100, 160, 60))

    def test_disconnected_sensor_never_triggers_push(self) -> None:
        now = time.time()
        self.assertFalse(gateway.should_send_push(None, 30, None, now))

    def test_push_respects_threshold_and_12h_cooldown(self) -> None:
        now = 1_700_000_000.0
        self.assertFalse(gateway.should_send_push(35, 30, None, now))
        self.assertTrue(gateway.should_send_push(25, 30, None, now))
        # 6 hours later -> still in cooldown
        self.assertFalse(gateway.should_send_push(20, 30, now, now + 6 * 3600))
        # 12 hours later -> allowed again
        self.assertTrue(gateway.should_send_push(20, 30, now, now + 12 * 3600))

    def test_push_state_persistence(self) -> None:
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "state.json"
            gateway.save_push_state({"plant-1": 12345.0}, path)
            loaded = gateway.load_push_state(path)
            self.assertEqual(loaded, {"plant-1": 12345.0})


class _FakeRef:
    def __init__(self, store: dict[str, object], path: str) -> None:
        self.store = store
        self.path = path

    def set(self, value: object) -> None:
        self.store[self.path] = value

    def delete(self) -> None:
        self.store.pop(self.path, None)


class _FakeDb:
    def __init__(self, initial: dict[str, object] | None = None) -> None:
        self.store: dict[str, object] = dict(initial or {})

    def reference(self, path: str) -> _FakeRef:
        return _FakeRef(self.store, path)


class GatewayLeafAnalysisTests(unittest.TestCase):
    def test_daily_ai_quota_enforced_and_resets_next_day(self) -> None:
        with TemporaryDirectory() as tmp:
            usage_path = Path(tmp) / "ai_usage.json"
            self.assertTrue(gateway.check_and_increment_ai_quota("u1", 2, "2026-12-23", usage_path))
            self.assertTrue(gateway.check_and_increment_ai_quota("u1", 2, "2026-12-23", usage_path))
            self.assertFalse(gateway.check_and_increment_ai_quota("u1", 2, "2026-12-23", usage_path))
            # Next day resets quota
            self.assertTrue(gateway.check_and_increment_ai_quota("u1", 2, "2026-12-24", usage_path))

    def test_process_ai_request_deletes_raw_and_writes_disclaimer(self) -> None:
        with TemporaryDirectory() as tmp:
            usage_path = Path(tmp) / "ai_usage.json"
            db = _FakeDb({"aiRequests/u1/req1": {"image": "abc123", "speciesId": "monstera", "nickname": "Paşa"}})
            res = gateway.process_ai_request(
                db,
                "u1",
                "req1",
                db.store["aiRequests/u1/req1"],
                ai_mode="mock",
                daily_limit=5,
                usage_path=usage_path,
            )
            self.assertNotIn("aiRequests/u1/req1", db.store)
            self.assertIn("aiResults/u1/req1", db.store)
            self.assertTrue(res["isDemo"])
            self.assertEqual(res["healthStatus"], "healthy")
            self.assertIsInstance(res["diseaseFindings"], list)
            self.assertTrue(res["needsLeafCloseUp"])
            self.assertIn("kesin teşhis değildir", res["disclaimer"].lower())


if __name__ == "__main__":
    unittest.main()
