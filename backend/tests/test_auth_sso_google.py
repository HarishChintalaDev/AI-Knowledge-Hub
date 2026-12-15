import uuid
from fastapi.testclient import TestClient

from app.main import app


def test_google_auth_and_sso_login():
    suffix = uuid.uuid4().hex[:8]
    org_domain = f"corp-{suffix}.io"

    with TestClient(app) as client:
        # 1. Create an admin and an organization workspace with allowed_domain
        admin_res = client.post(
            "/api/auth/register",
            json={
                "name": "Acme Admin",
                "email": f"admin@{org_domain}",
                "password": "Password123!",
            },
        )
        assert admin_res.status_code == 201
        admin_token = admin_res.json()["access_token"]
        admin_headers = {"Authorization": f"Bearer {admin_token}"}

        create_org = client.post(
            "/api/workspaces",
            headers=admin_headers,
            json={"name": f"Acme Corp {suffix}", "allowed_domain": org_domain},
        )
        assert create_org.status_code == 201
        org_id = create_org.json()["id"]

        # 2. Test SSO Lookup:
        # Non-existent domain
        lookup_none = client.post(
            "/api/auth/sso/lookup",
            json={"domain_or_email": f"user@unknown-{suffix}.com"},
        )
        assert lookup_none.status_code == 200
        assert lookup_none.json()["exists"] is False

        # Existent domain
        lookup_ok = client.post(
            "/api/auth/sso/lookup",
            json={"domain_or_email": f"alice@{org_domain}"},
        )
        assert lookup_ok.status_code == 200
        data = lookup_ok.json()
        assert data["exists"] is True
        assert data["domain"] == org_domain
        assert data["organization_name"] == f"Acme Corp {suffix}"

        # 3. Test SSO Login:
        # Fails for non-configured domain
        sso_bad = client.post(
            "/api/auth/sso/login",
            json={"email": f"random@nonexistent-{suffix}.com"},
        )
        assert sso_bad.status_code == 404

        # Succeeds for valid company domain and auto-provisions user
        sso_good = client.post(
            "/api/auth/sso/login",
            json={"email": f"alice@{org_domain}", "name": "Alice Engineer"},
        )
        assert sso_good.status_code == 200
        alice_token = sso_good.json()["access_token"]
        alice_headers = {"Authorization": f"Bearer {alice_token}"}

        # Verify Alice is automatically a member of the organization workspace
        alice_workspaces = client.get("/api/workspaces", headers=alice_headers).json()
        org_ws = next((w for w in alice_workspaces if w["id"] == org_id), None)
        assert org_ws is not None
        assert org_ws["name"] == f"Acme Corp {suffix}"

        # 4. Test Google Authentication:
        # New Google user with standard @gmail.com
        google_res = client.post(
            "/api/auth/google",
            json={
                "email": f"googleuser-{suffix}@gmail.com",
                "name": "Google Techie",
            },
        )
        assert google_res.status_code == 200
        google_data = google_res.json()
        assert google_data["user"]["email"] == f"googleuser-{suffix}@gmail.com"
        assert google_data["user"]["name"] == "Google Techie"
        g_token = google_data["access_token"]

        # User can access their workspaces
        g_ws = client.get("/api/workspaces", headers={"Authorization": f"Bearer {g_token}"}).json()
        assert len(g_ws) >= 1
        assert g_ws[0]["is_personal"] is True

        # Existing Google user logging in again returns success and same user
        google_repeat = client.post(
            "/api/auth/google",
            json={"email": f"googleuser-{suffix}@gmail.com"},
        )
        assert google_repeat.status_code == 200
        assert google_repeat.json()["user"]["id"] == google_data["user"]["id"]

        # Google login with company domain auto-joins the organization workspace
        google_org = client.post(
            "/api/auth/google",
            json={
                "email": f"bob@{org_domain}",
                "name": "Bob Enterprise",
            },
        )
        assert google_org.status_code == 200
        bob_token = google_org.json()["access_token"]
        bob_ws = client.get("/api/workspaces", headers={"Authorization": f"Bearer {bob_token}"}).json()
        bob_org_ws = next((w for w in bob_ws if w["id"] == org_id), None)
        assert bob_org_ws is not None
