import logging
from datetime import datetime, timedelta
from pathlib import Path

from apscheduler.schedulers.blocking import BlockingScheduler
from apscheduler.triggers.date import DateTrigger

from .caller import Caller
from .config import Config
from .contacts import load_contacts

logger = logging.getLogger(__name__)


def parse_run_at(value: str, now: datetime) -> datetime:
    value = value.strip()
    if value.startswith("+"):
        rest = value[1:].strip().lower()
        if rest.endswith("minutes") or rest.endswith("minute"):
            mins = int(rest.split()[0])
            return now + timedelta(minutes=mins)
        if rest.endswith("hours") or rest.endswith("hour"):
            hours = int(rest.split()[0])
            return now + timedelta(hours=hours)
        raise ValueError(f"Unsupported relative time: {value}. Use '+5 minutes' or '+2 hours'.")

    for fmt in ("%Y-%m-%d %H:%M", "%Y-%m-%d %H:%M:%S"):
        try:
            return datetime.strptime(value, fmt)
        except ValueError:
            continue
    raise ValueError(f"Could not parse date: {value}. Use 'YYYY-MM-DD HH:MM' or '+N minutes'.")


def schedule_run(config: Config, contacts_path: Path, run_at: datetime) -> None:
    scheduler = BlockingScheduler(timezone=config.timezone)

    def job() -> None:
        contacts = load_contacts(contacts_path)
        caller = Caller(config)
        logger.info("Scheduled run: placing %d call(s)", len(contacts))
        results = caller.place_calls(contacts)
        success = sum(1 for r in results if r.success)
        logger.info("Scheduled run complete: %d/%d succeeded", success, len(results))
        scheduler.shutdown(wait=False)

    scheduler.add_job(job, trigger=DateTrigger(run_date=run_at, timezone=config.timezone))
    logger.info("Job scheduled for %s (%s). Press Ctrl+C to cancel.", run_at, config.timezone)
    try:
        scheduler.start()
    except (KeyboardInterrupt, SystemExit):
        logger.info("Scheduler stopped by user.")
