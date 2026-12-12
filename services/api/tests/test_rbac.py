"""Who may call what: every endpoint, called as each kind of person, must give the expected status.

The people (tests/conftest.py): an admin; the teacher who owns the course; another teacher; a student
enrolled in the course; a student who is not ("outsider"); and someone not signed in ("anon").

How to read the codes:
  401  not signed in
  403  the role may never do this (require_role)
  404  the role may, but not on this course or lecture: someone else's course looks like it does not exist,
       so ids cannot be probed
  400  permission passed and the request reached the handler, which then refused the empty upload
       (no file is sent, so nothing goes to the bucket or to RabbitMQ)
  2xx  allowed; the change is rolled back after the test
"""
from datetime import datetime, timedelta, timezone

import jwt
import pytest

from config import JWT_SECRET

ROLES = ("admin", "teacher", "other_teacher", "student", "outsider", "anon")

NEW_USER = {"name": "New", "email": "new@test.local", "role": "teacher", "password": "password1"}

# (method, path, JSON body, expected status for each of ROLES). {course}, {ready}, ... are ids from conftest.
TABLE = [
    # Profile: anyone signed in
    ("GET", "/me", None, (200, 200, 200, 200, 200, 401)),
    # User admin: admins only
    ("GET", "/users", None, (200, 403, 403, 403, 403, 401)),
    ("POST", "/users", NEW_USER, (201, 403, 403, 403, 403, 401)),
    ("PATCH", "/users/{student}", {"name": "Renamed"}, (200, 403, 403, 403, 403, 401)),
    ("DELETE", "/users/{outsider}", None, (204, 403, 403, 403, 403, 401)),
    # Courses: staff create and manage their own, students join with the code
    ("GET", "/courses", None, (200, 200, 200, 200, 200, 401)),
    ("POST", "/courses", {"title": "New", "teacherId": "{teacher}"}, (201, 201, 201, 403, 403, 401)),
    ("GET", "/courses/{course}", None, (200, 200, 404, 200, 404, 401)),
    ("PATCH", "/courses/{course}", {"title": "Renamed"}, (200, 200, 404, 403, 403, 401)),
    ("DELETE", "/courses/{course}", None, (204, 204, 404, 403, 403, 401)),
    ("POST", "/courses/{course}/invite-code", None, (200, 200, 404, 403, 403, 401)),
    ("POST", "/courses/join", {"code": "TEST-CDE2"}, (403, 403, 403, 200, 200, 401)),
    # Roster: the course's staff only
    ("GET", "/courses/{course}/students", None, (200, 200, 404, 403, 403, 401)),
    ("POST", "/courses/{course}/students", {"email": "outsider@test.local"}, (201, 201, 404, 403, 403, 401)),
    ("DELETE", "/courses/{course}/enrollments/{student}", None, (204, 204, 404, 403, 403, 401)),
    # Lectures: staff manage, enrolled students watch finished ones
    ("GET", "/courses/{course}/videos", None, (200, 200, 404, 200, 404, 401)),
    ("POST", "/courses/{course}/videos", None, (400, 400, 404, 403, 403, 401)),
    ("GET", "/videos/{ready}", None, (200, 200, 404, 200, 404, 401)),
    ("GET", "/videos/{processing}", None, (200, 200, 404, 404, 404, 401)),
    ("GET", "/videos/{ready}/viewers", None, (200, 200, 404, 404, 404, 401)),
    ("PATCH", "/courses/{course}/videos/{ready}", {"title": "Renamed"}, (200, 200, 404, 403, 403, 401)),
    ("DELETE", "/courses/{course}/videos/{ready}", None, (204, 204, 404, 403, 403, 401)),
    # Playback (segments go through the same access check as the playlist)
    ("GET", "/videos/{ready}/720p.m3u8", None, (200, 200, 404, 200, 404, 401)),
    # Leak investigations: the course's staff only
    ("GET", "/courses/{course}/cases", None, (200, 200, 404, 403, 403, 401)),
    ("POST", "/courses/{course}/cases", None, (400, 400, 404, 403, 403, 401)),
    ("GET", "/cases", None, (200, 200, 200, 403, 403, 401)),
    # On-screen codes: whoever may watch gets one; only the session's viewer reports tampering on it; the
    # course's staff look a code up (lowercase and dashes are fine, as typed from a recording)
    ("POST", "/videos/{ready}/sessions", None, (201, 201, 404, 201, 404, 401)),
    ("POST", "/viewing-sessions/TESTVW2/tampering", {"reason": "covered"}, (404, 404, 404, 204, 404, 401)),
    ("GET", "/viewing-sessions/tes-tvw2", None, (200, 200, 404, 403, 403, 401)),
]

CASES = [
    pytest.param(method, path, body, role, status, id=f"{method} {path} as {role}")
    for method, path, body, expected in TABLE
    for role, status in zip(ROLES, expected)
]


def fill(value, ids):
    """Puts the real ids into a path or a body."""
    if isinstance(value, str):
        return value.format(**ids)
    if isinstance(value, dict):
        return {key: fill(item, ids) for key, item in value.items()}
    return value


@pytest.mark.parametrize("method, path, body, role, status", CASES)
async def test_permissions(call, data, method, path, body, role, status):
    response = await call(role, method, fill(path, data), fill(body, data))
    assert response.status_code == status, response.text


@pytest.mark.parametrize("role, sees_course", [
    ("admin", True), ("teacher", True), ("other_teacher", False), ("student", True), ("outsider", False),
])
async def test_course_list_shows_only_your_courses(call, data, role, sees_course):
    courses = (await call(role, "GET", "/courses")).json()["courses"]
    assert (str(data["course"]) in [c["id"] for c in courses]) == sees_course


async def test_students_do_not_see_the_invitation_code(call, data):
    assert "inviteCode" in (await call("teacher", "GET", f"/courses/{data['course']}")).json()["course"]
    assert "inviteCode" not in (await call("student", "GET", f"/courses/{data['course']}")).json()["course"]


async def test_a_forged_session_is_rejected(call, data):
    """A student who makes their own token saying role=admin cannot sign it with the server's secret."""
    claims = {"sub": str(data["student"]), "email": "student@test.local", "role": "admin",
              "exp": datetime.now(timezone.utc) + timedelta(hours=1)}
    forged = jwt.encode(claims, "not-the-server-secret-but-just-as-long", algorithm="HS256")
    assert (await call("student", "GET", "/users", token=forged)).status_code == 401


async def test_an_expired_session_is_rejected(call, data):
    claims = {"sub": str(data["admin"]), "email": "admin@test.local", "role": "admin",
              "exp": datetime.now(timezone.utc) - timedelta(minutes=1)}
    expired = jwt.encode(claims, JWT_SECRET, algorithm="HS256")
    assert (await call("admin", "GET", "/users", token=expired)).status_code == 401


async def test_a_code_leads_back_to_its_viewer(call, data):
    """The student's player gets a code; the course's teacher types it in and finds the student."""
    code = (await call("student", "POST", f"/videos/{data['ready']}/sessions")).json()["code"]
    assert len(code) == 7
    typed = f"{code[:3]}-{code[3:].lower()}"
    found = (await call("teacher", "GET", f"/viewing-sessions/{typed}")).json()["session"]
    assert found["viewer"]["id"] == str(data["student"]) and found["video"]["id"] == str(data["ready"])
    assert found["tampering"] == 0


async def test_staff_who_stream_get_a_code_but_stay_off_the_roster(call, data):
    """Streaming gives the admin and the teacher an enrollment (their watermark code), but the roster,
    the student count and the remove button still only see students."""
    for who in ("admin", "teacher"):
        assert (await call(who, "GET", f"/videos/{data['ready']}/720p.m3u8")).status_code == 200
    students = (await call("teacher", "GET", f"/courses/{data['course']}/students")).json()["students"]
    assert [s["id"] for s in students] == [str(data["student"])]
    course = (await call("teacher", "GET", f"/courses/{data['course']}")).json()["course"]
    assert course["studentCount"] == 1
    await call("teacher", "DELETE", f"/courses/{data['course']}/enrollments/{data['admin']}")
    assert (await call("admin", "GET", f"/videos/{data['ready']}/720p.m3u8")).status_code == 200
