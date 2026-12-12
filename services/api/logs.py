"""Logging as one JSON object per line on stdout, which Alloy ships to Loki (infra/alloy/config.alloy).

Each line has level, logger and msg; fields passed with extra={...} are added to it, so
log.info("video ready", extra={"video_id": ...}) is found in Grafana with
{service="ingest"} | json | video_id="...".

What is logged, so a question about the past can be answered from the logs:
- `audit`: who did what. Every change a user makes (sign-in, accounts, courses, enrollments, videos, cases)
  and every first time someone streams a lecture, with the acting user as user_id and the ids it touched.
  Find them with {service="api"} | json | logger="audit".
- the jobs: each upload and investigation, stage by stage, with what Modal measured and what was decided.
- levels: INFO a change that happened; WARNING something refused that may matter (a wrong password, a
  forbidden request, a job that failed); ERROR a bug or a broken dependency, with its traceback.
Ids, not names or e-mails, identify people (except a failed sign-in, where the e-mail is all there is).
"""
import json
import logging
import sys

audit = logging.getLogger("audit")  # who did what (see above)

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
