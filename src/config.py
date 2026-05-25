import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv


@dataclass(frozen=True)
class Config:
    twilio_account_sid: str
    twilio_auth_token: str
    twilio_from_number: str
    org_name: str
    timezone: str


def load_config(env_path: Path | None = None) -> Config:
    if env_path is not None:
        load_dotenv(env_path)
    else:
        load_dotenv()

    required = {
        "TWILIO_ACCOUNT_SID": os.getenv("TWILIO_ACCOUNT_SID"),
        "TWILIO_AUTH_TOKEN": os.getenv("TWILIO_AUTH_TOKEN"),
        "TWILIO_FROM_NUMBER": os.getenv("TWILIO_FROM_NUMBER"),
    }
    missing = [key for key, value in required.items() if not value]
    if missing:
        raise RuntimeError(
            f"Missing required environment variables: {', '.join(missing)}. "
            f"Copy .env.example to .env and fill in the values."
        )

    return Config(
        twilio_account_sid=required["TWILIO_ACCOUNT_SID"],
        twilio_auth_token=required["TWILIO_AUTH_TOKEN"],
        twilio_from_number=required["TWILIO_FROM_NUMBER"],
        org_name=os.getenv("ORG_NAME", "המוסד"),
        timezone=os.getenv("TIMEZONE", "Asia/Jerusalem"),
    )
