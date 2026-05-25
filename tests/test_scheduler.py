from datetime import datetime, timedelta

import pytest

from src.scheduler import parse_run_at


def test_parse_relative_minutes():
    now = datetime(2026, 5, 25, 12, 0, 0)
    assert parse_run_at("+5 minutes", now) == now + timedelta(minutes=5)
    assert parse_run_at("+1 minute", now) == now + timedelta(minutes=1)


def test_parse_relative_hours():
    now = datetime(2026, 5, 25, 12, 0, 0)
    assert parse_run_at("+2 hours", now) == now + timedelta(hours=2)


def test_parse_absolute_datetime():
    now = datetime(2026, 5, 25, 12, 0, 0)
    assert parse_run_at("2026-06-15 10:30", now) == datetime(2026, 6, 15, 10, 30)
    assert parse_run_at("2026-06-15 10:30:45", now) == datetime(2026, 6, 15, 10, 30, 45)


def test_parse_invalid_raises():
    with pytest.raises(ValueError):
        parse_run_at("tomorrow", datetime.now())
    with pytest.raises(ValueError):
        parse_run_at("+5 days", datetime.now())
