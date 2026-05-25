import logging
import time
from dataclasses import dataclass

from twilio.base.exceptions import TwilioRestException
from twilio.rest import Client

from .config import Config
from .contacts import Contact
from .message import build_twiml

logger = logging.getLogger(__name__)


@dataclass
class CallResult:
    contact: Contact
    success: bool
    sid: str | None
    error: str | None


class Caller:
    def __init__(self, config: Config, client: Client | None = None):
        self.config = config
        self.client = client or Client(config.twilio_account_sid, config.twilio_auth_token)

    def place_call(self, contact: Contact) -> CallResult:
        twiml = build_twiml(contact, self.config.org_name)
        try:
            call = self.client.calls.create(
                to=contact.phone,
                from_=self.config.twilio_from_number,
                twiml=twiml,
            )
            logger.info("Call placed to %s (sid=%s)", contact.masked_phone(), call.sid)
            return CallResult(contact=contact, success=True, sid=call.sid, error=None)
        except TwilioRestException as exc:
            logger.error("Call to %s failed: %s", contact.masked_phone(), exc.msg)
            return CallResult(contact=contact, success=False, sid=None, error=str(exc.msg))

    def place_calls(self, contacts: list[Contact], delay_seconds: float = 1.0) -> list[CallResult]:
        results: list[CallResult] = []
        for i, contact in enumerate(contacts):
            results.append(self.place_call(contact))
            if i < len(contacts) - 1 and delay_seconds > 0:
                time.sleep(delay_seconds)
        return results

    def verify_credentials(self) -> str:
        account = self.client.api.accounts(self.config.twilio_account_sid).fetch()
        return account.friendly_name
