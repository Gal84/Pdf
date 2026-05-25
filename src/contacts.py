import re
from dataclasses import dataclass
from pathlib import Path

import pandas as pd

REQUIRED_COLUMNS = ["name", "phone", "appointment_date", "appointment_time", "location"]
PHONE_PATTERN = re.compile(r"^\+972[235489]\d{7}$|^\+9725\d{8}$")


@dataclass(frozen=True)
class Contact:
    name: str
    phone: str
    appointment_date: str
    appointment_time: str
    location: str

    def masked_phone(self) -> str:
        return f"***{self.phone[-4:]}"


class ContactValidationError(ValueError):
    pass


def _normalize_phone(raw: str) -> str:
    digits = re.sub(r"[\s\-()]", "", str(raw).strip())
    if digits.startswith("00972"):
        digits = "+" + digits[2:]
    elif digits.startswith("972"):
        digits = "+" + digits
    elif digits.startswith("0"):
        digits = "+972" + digits[1:]
    return digits


def load_contacts(path: Path) -> list[Contact]:
    if not path.exists():
        raise FileNotFoundError(f"Contacts file not found: {path}")

    suffix = path.suffix.lower()
    if suffix == ".csv":
        df = pd.read_csv(path, dtype=str, keep_default_na=False)
    elif suffix in (".xlsx", ".xls"):
        df = pd.read_excel(path, dtype=str, keep_default_na=False)
    else:
        raise ContactValidationError(f"Unsupported file type: {suffix}. Use .csv or .xlsx")

    missing = [col for col in REQUIRED_COLUMNS if col not in df.columns]
    if missing:
        raise ContactValidationError(
            f"Missing required columns: {', '.join(missing)}. "
            f"Required: {', '.join(REQUIRED_COLUMNS)}"
        )

    contacts: list[Contact] = []
    errors: list[str] = []
    for idx, row in df.iterrows():
        line = idx + 2
        name = str(row["name"]).strip()
        phone = _normalize_phone(row["phone"])
        date = str(row["appointment_date"]).strip()
        time = str(row["appointment_time"]).strip()
        location = str(row["location"]).strip()

        if not name:
            errors.append(f"Line {line}: missing name")
            continue
        if not PHONE_PATTERN.match(phone):
            errors.append(f"Line {line}: invalid Israeli phone ({phone})")
            continue
        if not date or not time:
            errors.append(f"Line {line}: missing appointment_date or appointment_time")
            continue

        contacts.append(
            Contact(
                name=name,
                phone=phone,
                appointment_date=date,
                appointment_time=time,
                location=location,
            )
        )

    if errors:
        raise ContactValidationError(
            "Validation errors:\n  - " + "\n  - ".join(errors)
        )

    return contacts
