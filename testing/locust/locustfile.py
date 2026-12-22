"""
Swadhyayi Realistic Load Testing Scenarios (Locust)
Safe defaults target local stateless & read-only endpoints only.
Do NOT point at production or third-party systems without explicit approval.

Launch Web Dashboard (default http://localhost:8089):
    testing\\locust\\.venv\\Scripts\\locust.exe -f testing/locust/locustfile.py --host http://localhost:5000
"""

import os
import random
from locust import HttpUser, task, between


TEST_EMAIL = os.getenv("LOCUST_TEST_EMAIL", "student1@nit.ac.in")
TEST_PASSWORD = os.getenv("LOCUST_TEST_PASSWORD", "Password@123")
ENABLE_AUTH_FLOW = os.getenv("LOCUST_ENABLE_AUTH", "false").lower() == "true"


class PublicHealthUser(HttpUser):
    """Lightweight stateless health & public catalog traffic (safe for high RPS)."""
    wait_time = between(0.2, 1.0)
    weight = 3

    @task(5)
    def health_check(self):
        with self.client.get("/api/health", name="GET /api/health", catch_response=True) as res:
            if res.status_code == 200:
                res.success()
            elif res.status_code == 429:
                res.failure("429 Rate Limited")
            else:
                res.failure(f"Unexpected status {res.status_code}")

    @task(2)
    def public_roadmaps(self):
        self.client.get("/api/v1/roadmaps", name="GET /api/v1/roadmaps")

    @task(2)
    def public_leaderboard(self):
        metric = random.choice(["OVERALL", "CODING", "APTITUDE", "STREAK"])
        self.client.get(
            f"/api/v1/leaderboards?scope=GLOBAL&metric={metric}&page=1&limit=25",
            name="GET /api/v1/leaderboards",
        )


class StudentJourneyUser(HttpUser):
    """
    Authenticated read-only student journey (enabled only when LOCUST_ENABLE_AUTH=true
    so auth rate limits are not unintentionally hit during quick smoke tests).
    """
    wait_time = between(1.0, 3.0)
    weight = 1
    token = None

    def on_start(self):
        if not ENABLE_AUTH_FLOW:
            return
        res = self.client.post(
            "/api/v1/auth/login",
            json={"email": TEST_EMAIL, "password": TEST_PASSWORD},
            name="POST /api/v1/auth/login",
        )
        if res.status_code == 200:
            try:
                self.token = res.json()["data"]["tokens"]["accessToken"]
            except Exception:
                self.token = None

    def _headers(self):
        return {"Authorization": f"Bearer {self.token}"} if self.token else {}

    @task(3)
    def browse_coding_problems(self):
        if not self.token:
            return self.client.get("/api/health", name="GET /api/health (unauth fallback)")
        self.client.get("/api/v1/coding?page=1&limit=25", headers=self._headers(), name="GET /api/v1/coding")

    @task(2)
    def browse_aptitude(self):
        if not self.token:
            return
        self.client.get("/api/v1/aptitude/categories", headers=self._headers(), name="GET /api/v1/aptitude/categories")

    @task(2)
    def browse_opportunities(self):
        if not self.token:
            return
        self.client.get("/api/v1/opportunities", headers=self._headers(), name="GET /api/v1/opportunities")

    @task(1)
    def check_assessments(self):
        if not self.token:
            return
        self.client.get("/api/v1/assessments", headers=self._headers(), name="GET /api/v1/assessments")
