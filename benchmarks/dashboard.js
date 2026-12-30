
import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  vus: 1,
  iterations: 30,
};

export default function () {
  const url = "http://localhost:3001/api/dashboard";

  const response = http.get(url, {
    headers: {
      Cookie: __ENV.DASHBOARD_COOKIE,
    },
  });

  check(response, {
    "status is 200": (r) => r.status === 200,
    "response is JSON": (r) =>
      r.headers["Content-Type"]?.includes("application/json"),
  });

  sleep(1);
}
