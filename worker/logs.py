"""Logging as one JSON object per line on stdout, which Alloy ships to Loki (infra/alloy/config.alloy).

Each line has level, logger and msg; fields passed with extra={...} are added to it, so
log.info("video ready", extra={"video_id": ...}) is found in Grafana with
{service="ingest"} | json | video_id="...".
"""
import json
import logging
import sys

# Attributes every LogRecord has; anything else on a record came from extra={...}
# (color_message is uvicorn's copy of the message with terminal colours)
_STANDARD = set(vars(logging.LogRecord("", 0, "", 0, "", (), None))) | {"message", "asctime", "color_message"}


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        line = {"level": record.levelname, "logger": record.name, "msg": record.getMessage()}
        if record.name == "uvicorn.access" and len(record.args) == 5:  # (client, method, path, http, status)
            line["client"], line["method"], line["path"], _, line["status"] = record.args
        line |= {key: value for key, value in vars(record).items() if key not in _STANDARD}
        if record.exc_info:
            line["error"] = self.formatException(record.exc_info)
        return json.dumps(line, default=str)


def setup(level: int = logging.INFO):
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonFormatter())
    logging.basicConfig(level=level, handlers=[handler], force=True)
    for name in ("uvicorn", "uvicorn.access"):  # uvicorn has its own text handlers: send its lines here too
        logging.getLogger(name).handlers.clear()
        logging.getLogger(name).propagate = True
