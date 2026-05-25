from src.contacts import Contact
from src.message import build_twiml, render_text


def _contact() -> Contact:
    return Contact(
        name="ישראל ישראלי",
        phone="+972501234567",
        appointment_date="2026-06-15",
        appointment_time="10:30",
        location="רחוב הרצל 1 תל אביב",
    )


def test_render_text_substitutes_all_fields():
    text = render_text(_contact(), org_name="המוסד לביטוח לאומי")
    assert "ישראל ישראלי" in text
    assert "המוסד לביטוח לאומי" in text
    assert "2026-06-15" in text
    assert "10:30" in text
    assert "רחוב הרצל 1 תל אביב" in text


def test_build_twiml_uses_hebrew_voice():
    twiml = build_twiml(_contact(), org_name="המוסד")
    assert 'voice="Polly.Carmit"' in twiml
    assert 'language="he-IL"' in twiml
    assert "ישראל ישראלי" in twiml
    assert "<Pause" in twiml
