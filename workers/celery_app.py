"""
Celery Application Configuration for CryptoPulse.
Uses Redis as broker and result backend.
"""

import os
from celery import Celery

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")

celery_app = Celery(
    "cryptopulse",
    broker=REDIS_URL,
    backend=REDIS_URL,
    include=["workers.scan_tasks"],
)

# Configuration
celery_app.conf.update(
    # Serialization
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",

    # Timezone
    timezone="UTC",
    enable_utc=True,

    # Task settings
    task_track_started=True,
    task_time_limit=600,           # 10 minutes hard limit
    task_soft_time_limit=540,      # 9 minutes soft limit
    task_acks_late=True,
    worker_prefetch_multiplier=1,  # Fair scheduling

    # Result settings
    result_expires=3600,           # 1 hour
    result_persistent=True,

    # Retry settings
    task_default_retry_delay=30,
    task_max_retries=3,

    # Worker settings
    worker_max_tasks_per_child=50,
    worker_concurrency=4,
)

# Queue routing
# "enrichment" queue replaced the old "osint" queue —
# all enrichment now uses local inventory + connectors (no external OSINT APIs).
celery_app.conf.task_routes = {
    "workers.scan_tasks.run_full_scan": {"queue": "scans"},
    "workers.scan_tasks.run_quick_scan": {"queue": "quick_scans"},
    "workers.scan_tasks.run_inventory_enrichment": {"queue": "enrichment"},
}
