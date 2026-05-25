import textwrap
from pathlib import Path

import pytest

from src.contacts import ContactValidationError, load_contacts


def _write(tmp_path: Path, body: str, suffix: str = ".csv") -> Path:
    path = tmp_path / f"contacts{suffix}"
    path.write_text(textwrap.dedent(body), encoding="utf-8")
    return path


def test_load_valid_csv(tmp_path: Path):
    path = _write(
        tmp_path,
        """\
        name,phone,appointment_date,appointment_time,location
        ישראל ישראלי,+972501234567,2026-06-15,10:30,רחוב הרצל 1 תל אביב
        שרה כהן,0527654321,2026-06-15,11:00,רחוב הרצל 1 תל אביב
        """,
    )
    contacts = load_contacts(path)
    assert len(contacts) == 2
    assert contacts[0].name == "ישראל ישראלי"
    assert contacts[0].phone == "+972501234567"
    assert contacts[1].phone == "+972527654321"
    assert contacts[0].masked_phone() == "***4567"


def test_normalize_various_phone_formats(tmp_path: Path):
    path = _write(
        tmp_path,
        """\
        name,phone,appointment_date,appointment_time,location
        A,050-123-4567,2026-06-15,10:30,X
        B,+972 50 123 4568,2026-06-15,10:30,X
        C,00972501234569,2026-06-15,10:30,X
        D,972501234560,2026-06-15,10:30,X
        """,
    )
    contacts = load_contacts(path)
    assert [c.phone for c in contacts] == [
        "+972501234567",
        "+972501234568",
        "+972501234569",
        "+972501234560",
    ]


def test_missing_columns_raises(tmp_path: Path):
    path = _write(
        tmp_path,
        """\
        name,phone
        A,+972501234567
        """,
    )
    with pytest.raises(ContactValidationError) as exc:
        load_contacts(path)
    assert "Missing required columns" in str(exc.value)


def test_invalid_phone_raises(tmp_path: Path):
    path = _write(
        tmp_path,
        """\
        name,phone,appointment_date,appointment_time,location
        A,+1234567890,2026-06-15,10:30,X
        """,
    )
    with pytest.raises(ContactValidationError) as exc:
        load_contacts(path)
    assert "invalid Israeli phone" in str(exc.value)


def test_missing_name_or_datetime_raises(tmp_path: Path):
    path = _write(
        tmp_path,
        """\
        name,phone,appointment_date,appointment_time,location
        ,+972501234567,2026-06-15,10:30,X
        """,
    )
    with pytest.raises(ContactValidationError):
        load_contacts(path)


def test_unsupported_file_type_raises(tmp_path: Path):
    path = tmp_path / "contacts.txt"
    path.write_text("name,phone\n", encoding="utf-8")
    with pytest.raises(ContactValidationError) as exc:
        load_contacts(path)
    assert "Unsupported file type" in str(exc.value)


def test_missing_file_raises(tmp_path: Path):
    with pytest.raises(FileNotFoundError):
        load_contacts(tmp_path / "nope.csv")
