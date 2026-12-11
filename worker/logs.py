"""Logging as one JSON object per line on stdout, which Alloy ships to Loki (infra/alloy/config.alloy).

Each line has level, logger and msg; fields passed with extra={...} are added to it, so
log.info("video ready", extra={"video_id": ...}) is found in Grafana with
{service="ingest"} | json | video_id="...".
"""
import json
import logging
import sys

# Attributes every LogRecord has; anything else on a record came from extra={...}
_STANDARD = set(vars(logging.LogRecord("", 0, "", 0, "", (), None))) | {"message", "asctime"}


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        line = {"level": record.levelname, "logger": record.name, "msg": record.getMessage()}
        line |= {key: value for key, value in vars(record).items() if key not in _STANDARD}
        if record.exc_info:
            line["error"] = self.formatException(record.exc_info)
        return json.dumps(line, default=str)


def setup(level: int = logging.INFO):
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonFormatter())
    logging.basicConfig(level=level, handlers=[handler], force=True)
