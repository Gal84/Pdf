from xml.sax.saxutils import escape

from twilio.twiml.voice_response import VoiceResponse

from .contacts import Contact

DEFAULT_TEMPLATE = (
    "שלום {name}. זוהי הודעה מטעם {org}. "
    "ברצוננו לעדכן אותך על זימון לוועדה רפואית בתאריך {date} בשעה {time}, "
    "במיקום {location}. "
    "נא להגיע חמש עשרה דקות לפני המועד. "
    "אנו חוזרים על ההודעה. "
    "זימון לוועדה רפואית בתאריך {date} בשעה {time}, במיקום {location}. "
    "תודה ויום טוב."
)


def render_text(contact: Contact, org_name: str, template: str = DEFAULT_TEMPLATE) -> str:
    return template.format(
        name=contact.name,
        org=org_name,
        date=contact.appointment_date,
        time=contact.appointment_time,
        location=contact.location,
    )


def build_twiml(contact: Contact, org_name: str, template: str = DEFAULT_TEMPLATE) -> str:
    text = render_text(contact, org_name, template)
    response = VoiceResponse()
    response.pause(length=1)
    response.say(text, voice="Polly.Carmit", language="he-IL")
    response.pause(length=1)
    return str(response)


def build_twiml_xml_safe(contact: Contact, org_name: str, template: str = DEFAULT_TEMPLATE) -> str:
    text = escape(render_text(contact, org_name, template))
    return (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<Response>'
        '<Pause length="1"/>'
        f'<Say voice="Polly.Carmit" language="he-IL">{text}</Say>'
        '<Pause length="1"/>'
        '</Response>'
    )
