/*
 Simple API smoke script to probe all documented endpoints and print minimal results.
 Run with: npm run api:smoke
 Base URL reads NEXT_PUBLIC_API_BASE or defaults to http://localhost:8000
*/

const BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000";
const projectId = process.env.PROJECT_ID || "45dd937e-4612-42aa-9dd3-380b608a5dde";
const projectPid = process.env.PROJECT_PID || "PID-12345-2";

async function req(path, init) {
  const url = path.startsWith("http") ? path : `${BASE}${path}`;
  const res = await fetch(url, init);
  const contentType = res.headers.get("content-type") || "";
  let body = null;
  try {
    if (contentType.includes("application/json")) {
      body = await res.json();
    } else {
      body = await res.text();
    }
  } catch {
    body = null;
  }
  return { status: res.status, ok: res.ok, url, body };
}

function log(title, result) {
  const body = result.body;
  const sample = typeof body === "string" ? body.slice(0, 120) : JSON.stringify(body)?.slice(0, 200);
  console.log(`\n--- ${title} -> ${result.status} ${result.ok ? "OK" : "FAIL"}`);
  console.log(result.url);
  if (sample) console.log(sample);
}

async function main() {
  const results = [];
  const writeMode = process.env.SMOKE_WRITE === "1" || process.env.SMOKE_WRITE === "true";

  // Health
  results.push(["GET /", await req("/")]);
  results.push(["GET /health", await req("/health")]);

  // Suggestions
  results.push(["GET /suggest?q=SQL", await req(`/suggest?q=SQL&limit=10`)]);
  results.push(["GET /suggest?q=SSL&type=BB", await req(`/suggest?q=SSL&limit=15&findings_type=BB`)]);
  results.push(["GET /suggest?q=access&category=OWASP", await req(`/suggest?q=access&category=OWASP`)]);

  // Legacy vulnerability by title
  results.push(["GET /vulnerability?title=...", await req(`/vulnerability?title=${encodeURIComponent("SQL Injection in Login Form")}`)]);

  // Stats
  results.push(["GET /stats/top", await req(`/stats/top`)]);
  results.push(["GET /stats/top?findings_type=API&limit=5", await req(`/stats/top?findings_type=API&limit=5`)]);

  // Projects list/get
  results.push(["GET /projects", await req(`/projects`)]);
  results.push(["GET /projects?status=active&limit=10", await req(`/projects?status=active&limit=10`)]);
  results.push(["GET /projects/{uuid}", await req(`/projects/${projectId}`)]);
  results.push(["GET /projects/{pid}", await req(`/projects/${projectPid}`)]);

  // Project vulnerabilities
  results.push(["GET /projects/{uuid}/vulnerabilities", await req(`/projects/${projectId}/vulnerabilities?limit=20`)]);

  // Vulnerabilities list
  results.push(["GET /vulnerabilities?limit=20", await req(`/vulnerabilities?limit=20`)]);
  results.push(["GET /vulnerabilities?findings_type=API&risk_level=High&limit=10", await req(`/vulnerabilities?findings_type=API&risk_level=High&limit=10`)]);
  results.push(["GET /vulnerabilities by project uuid", await req(`/vulnerabilities?project_id=${projectId}&limit=10`)]);
  results.push(["GET /vulnerabilities by project pid", await req(`/vulnerabilities?project_id=${projectPid}&limit=10`)]);

  if (writeMode) {
    console.log("\n=== WRITE MODE ON ===\n");
    const stamp = Date.now();

    // Create Project
    const createProjectBody = {
      pid: `SMOKE-${stamp}`,
      name: `Smoke Test Project ${stamp}`,
      client_name: "Smoke Co",
      test_type: "BB_WEBAPP",
      status: "active",
      start_date: "2025-01-01",
      end_date: "2025-03-31"
    };
    const createProject = await req("/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(createProjectBody)
    });
    log("POST /projects", createProject);
    let createdProjectId = createProject.body && (createProject.body.id || createProject.body.pid);
    if (!createdProjectId) createdProjectId = `SMOKE-${stamp}`;

    // Update Project
    const updateProject = await req(`/projects/${createdProjectId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ status: "active" })
    });
    log("PUT /projects/{id}", updateProject);

    // Create Vulnerability
    const createVulnBody = {
      title: `SQL Injection in Login Form (${stamp})`,
      findings_type: "GB",
      cvss_v4_score: 9.1,
      cwe_owasp: "CWE-89: SQL Injection",
      abstract: "Login form vulnerable to SQL injection.",
      impact: "Bypass authentication and read sensitive data.",
      remediation_recommendation: "Use parameterized queries.",
      remediation_effort: "Medium",
      replication_effort: "Simple",
      risk_level: "Critical",
      dread_score: 9.0,
      status: "open",
      project_id: createdProjectId,
      vulnerable_urls: ["https://example.com/login"],
      affected_assets: ["Login Module"]
    };
    const createVuln = await req("/vulnerabilities", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(createVulnBody)
    });
    log("POST /vulnerabilities", createVuln);
    const createdVulnId = createVuln.body && createVuln.body.id;

    if (createdVulnId) {
      const updateVuln = await req(`/vulnerabilities/${createdVulnId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ status: "fixed", netsentries_comments: "Patched during smoke test" })
      });
      log("PUT /vulnerabilities/{id}", updateVuln);

      const deleteVuln = await req(`/vulnerabilities/${createdVulnId}`, { method: "DELETE" });
      log("DELETE /vulnerabilities/{id}", deleteVuln);
    }

    const deleteProject = await req(`/projects/${createdProjectId}`, { method: "DELETE" });
    log("DELETE /projects/{id}", deleteProject);
  }

  for (const [name, result] of results) {
    log(name, result);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
