import argparse
import logging
import sys
from datetime import datetime
from pathlib import Path

from .caller import Caller
from .config import load_config
from .contacts import ContactValidationError, load_contacts
from .message import render_text
from .scheduler import parse_run_at, schedule_run


def _setup_logging() -> None:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


def _cmd_send(args: argparse.Namespace) -> int:
    config = load_config()
    try:
        contacts = load_contacts(Path(args.file))
    except (FileNotFoundError, ContactValidationError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    print(f"Loaded {len(contacts)} contact(s) from {args.file}")

    if args.dry_run:
        print("\n--- DRY RUN (no calls placed) ---\n")
        for contact in contacts:
            text = render_text(contact, config.org_name)
            print(f"→ {contact.masked_phone()}")
            print(f"  {text}\n")
        return 0

    caller = Caller(config)
    results = caller.place_calls(contacts)
    success = sum(1 for r in results if r.success)
    print(f"\nResult: {success}/{len(results)} call(s) placed successfully.")
    for r in results:
        if not r.success:
            print(f"  FAILED {r.contact.masked_phone()}: {r.error}")
    return 0 if success == len(results) else 2


def _cmd_schedule(args: argparse.Namespace) -> int:
    config = load_config()
    contacts_path = Path(args.file)
    try:
        load_contacts(contacts_path)
    except (FileNotFoundError, ContactValidationError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    try:
        run_at = parse_run_at(args.at, datetime.now())
    except ValueError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    schedule_run(config, contacts_path, run_at)
    return 0


def _cmd_test(_: argparse.Namespace) -> int:
    config = load_config()
    caller = Caller(config)
    try:
        name = caller.verify_credentials()
    except Exception as exc:
        print(f"Twilio connection FAILED: {exc}", file=sys.stderr)
        return 1
    print(f"Twilio connection OK. Account: {name}")
    print(f"From number: {config.twilio_from_number}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="medical-committee-caller",
        description="Place automated voice calls to update insureds about medical committee appointments.",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_send = sub.add_parser("send", help="Place calls immediately for every contact in the file.")
    p_send.add_argument("--file", required=True, help="Path to contacts CSV or XLSX")
    p_send.add_argument("--dry-run", action="store_true", help="Print messages without calling")
    p_send.set_defaults(func=_cmd_send)

    p_sched = sub.add_parser("schedule", help="Schedule a one-time call run at a given time.")
    p_sched.add_argument("--file", required=True, help="Path to contacts CSV or XLSX")
    p_sched.add_argument("--at", required=True, help="When to run: 'YYYY-MM-DD HH:MM' or '+5 minutes'")
    p_sched.set_defaults(func=_cmd_schedule)

    p_test = sub.add_parser("test", help="Verify Twilio credentials without placing a call.")
    p_test.set_defaults(func=_cmd_test)

    return parser


def main(argv: list[str] | None = None) -> int:
    _setup_logging()
    parser = build_parser()
    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
