import logging
from uuid import UUID

import numpy as np
from sqlalchemy import func, select, update

from codebook import code_for
from db import Session
from models import Case, Enrollment, User, Video, VideoView
from routes.videos import video_tag
from verdict import verdict

log = logging.getLogger("cases")

# What the "case decided" line carries: the verdict and everything it rests on (decide below, verdict.py)
LOGGED = ("verdict", "reason", "tag", "videos", "candidates", "posterior", "match", "distinct", "clock",
          "detection")


async def decide(db, course_id, evidence: dict) -> dict:
    """Modal only measured the leak. The API decides: it holds the seed, enrollments and viewing records.

    The tag narrows the videos (16 values, so two videos can share one); the codes of the people who
    streamed those videos then say who. No match is an INCONCLUSIVE verdict with a reason, not a failure.
    """
    if evidence.get("watermark") is False:  # Modal found nothing that stands out from chance
        return {"verdict": "INCONCLUSIVE", "reason": "No watermark was found in this recording. It was not "
                "streamed from Vanta, or too little of the picture and sound survived."}
    tag = evidence["tag"]
    videos = [v for v in await db.scalars(select(Video).where(Video.course_id == course_id))
              if video_tag(v.id) == tag]
    if not videos:
        return {"verdict": "INCONCLUSIVE", "reason": "The recording is watermarked, but from a lecture "
                f"that is not in this course (video tag {tag})."}

    # people with a code in this course who streamed one of those videos, and when they first did
    first = func.min(VideoView.first_seen).label("first_seen")
    ids = [v.id for v in videos]
    # ALL enrollments count, students and staff, removed or not: removing a student must not hide a
    # leak from them.
    people = (await db.execute(
        select(User.id, User.name, User.email, User.role, Enrollment.code_index, first)
        .join(User, Enrollment.user_id == User.id)
        .join(VideoView, VideoView.user_id == User.id)
        .where(Enrollment.course_id == course_id, VideoView.video_id.in_(ids))
        .group_by(User.id, User.name, User.email, User.role, Enrollment.code_index))).all()
    if not people:
        return {"verdict": "INCONCLUSIVE", "reason": "Nobody in this course has streamed the lecture this "
                f"recording comes from ({', '.join(v.title for v in videos)})."}

    codes = np.array([code_for(course_id, p.code_index) for p in people])
    names = [f"{p.email} ({p.role})" for p in people]  # the role goes into the name: "a@b.c (teacher)"
    result = verdict(evidence["llr"], evidence["observed"], codes, names)
    best = people[names.index(result["student"])]
    result["first_seen"] = best.first_seen.isoformat()
    result["person"] = {"id": str(best.id), "name": best.name, "email": best.email, "role": best.role}
    result["videos"] = [v.title for v in videos]
    result["tag"] = tag
    result["clock"] = evidence["clock"]
    result["candidates"] = len(people)  # how many people's codes were compared
    return result


# the progress bar is only for a running case: once it ends, the columns are emptied
NO_PROGRESS = {"progress_stage": None, "progress_done": None, "progress_total": None}


async def handle_case_event(message: dict):
    """Applies the forensic worker's events to the cases table (same idea as video_events.py).

    Safe to run twice: a case that is already done is left alone.
    """
    kind, data = message["type"], message["data"]
    if not kind.startswith("case."):  # api.events also carries video.* events, which have no case_id
        return
    case_id = UUID(data["case_id"])
    async with Session() as db:
        if kind == "case.progress":
            changes = {
                "status": "processing",
                "progress_stage": data["stage"],
                "progress_done": data["done"],
                "progress_total": data["total"],
            }
        elif kind == "case.done":
            course_id = await db.scalar(select(Case.course_id).where(Case.id == case_id))
            decision = await decide(db, course_id, data["evidence"])
            # what Modal read (windows, checksums, tag vote) is kept with the verdict, so the case itself
            # says why it came out this way, also after the logs are gone
            decision["detection"] = data["evidence"].get("detection")
            changes = {"status": "done", "verdict": decision, "timings": data.get("timings"),
                       "finished_at": func.now()} | NO_PROGRESS
        elif kind == "case.failed":
            changes = {"status": "failed", "error": data["error"], "finished_at": func.now()} | NO_PROGRESS
        else:
            return

        not_done = (Case.id == case_id) & (Case.status != "done")
        result = await db.execute(update(Case).where(not_done).values(**changes))
        await db.commit()

    fields = {"case_id": str(case_id), "type": kind}
    if kind == "case.progress":
        return  # several a second: the worker logs each stage once
    if not result.rowcount:  # already done (a redelivered event) or deleted meanwhile
        log.info("event ignored: case already done or deleted", extra=fields)
    elif kind == "case.done":
        fields |= {"course_id": str(course_id)} | {key: decision[key] for key in LOGGED if key in decision}
        if "person" in decision:  # the best match, named or not; by id (the e-mail stays in the database)
            fields["user_id"] = decision["person"]["id"]
        log.info("case decided", extra=fields)
    else:
        log.warning("case failed", extra=fields | {"error": data["error"]})
