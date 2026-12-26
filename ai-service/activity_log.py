import json
import os
from datetime import datetime, timezone
from uuid import uuid4


LOG_DIRECTORY = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "data", "activity-logs")
)


def write_activity_log(
    category,
    source,
    actor,
    action,
    target,
    status,
    details,
    metadata=None,
):
    timestamp = datetime.now(timezone.utc).isoformat()
    event_id = f"LOG-{int(datetime.now(timezone.utc).timestamp() * 1000)}-{uuid4()}"
    entry = {
        "id": event_id,
        "timestamp": timestamp,
        "category": category,
        "source": source,
        "actor": actor,
        "action": action,
        "target": target,
        "status": status,
        "details": details,
        "metadata": metadata or {},
    }

    temporary_path = os.path.join(LOG_DIRECTORY, f"{event_id}.tmp")
    final_path = os.path.join(LOG_DIRECTORY, f"{event_id}.json")
    try:
        os.makedirs(LOG_DIRECTORY, exist_ok=True)
        with open(temporary_path, "x", encoding="utf-8") as log_file:
            json.dump(entry, log_file, ensure_ascii=False, indent=2)
        os.replace(temporary_path, final_path)
    except OSError as error:
        print(f"[Activity Log Error] Could not write local audit event: {error}")
        if os.path.exists(temporary_path):
            try:
                os.remove(temporary_path)
            except OSError as cleanup_error:
                print(f"[Activity Log Error] Could not clean up an incomplete event: {cleanup_error}")
