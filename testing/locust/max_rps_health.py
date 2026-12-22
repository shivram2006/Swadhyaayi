"""
Isolated headless max-RPS Locust benchmark against local stateless /api/health.
Zero MongoDB Atlas load.
"""
from locust import HttpUser, task, constant


class HealthBenchUser(HttpUser):
    wait_time = constant(0)

    @task
    def health(self):
        self.client.get("/api/health", name="GET /api/health")
