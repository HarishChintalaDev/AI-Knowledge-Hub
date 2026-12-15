import uuid
from fastapi.testclient import TestClient

from app.main import app


def test_workspace_management_and_deletion():
    suffix = uuid.uuid4().hex[:8]
    with TestClient(app) as client:
        # 1. Register Owner (Lead Admin)
        owner_res = client.post(
            "/api/auth/register",
            json={
                "name": "Google Lead Admin",
                "email": f"lead-{suffix}@google.com",
                "password": "Password123!",
            },
        )
        assert owner_res.status_code == 201
        owner_token = owner_res.json()["access_token"]
        owner_headers = {"Authorization": f"Bearer {owner_token}"}

        # Check owner's personal workspace
        initial_workspaces = client.get("/api/workspaces", headers=owner_headers).json()
        assert len(initial_workspaces) == 1
        personal_ws = initial_workspaces[0]
        assert personal_ws["is_personal"] is True

        # Personal workspace cannot be deleted
        del_personal = client.delete(f"/api/workspaces/{personal_ws['id']}", headers=owner_headers)
        assert del_personal.status_code == 400
        assert "Personal workspaces cannot be deleted" in del_personal.json()["detail"]

        # 2. Register Employee
        emp_res = client.post(
            "/api/auth/register",
            json={
                "name": "Google Employee",
                "email": f"emp-{suffix}@google.com",
                "password": "Password123!",
            },
        )
        assert emp_res.status_code == 201
        emp_token = emp_res.json()["access_token"]
        emp_headers = {"Authorization": f"Bearer {emp_token}"}

        # 3. Create Google Organization Workspace
        create_org = client.post(
            "/api/workspaces",
            headers=owner_headers,
            json={"name": "Google Inc", "allowed_domain": "google.com"},
        )
        assert create_org.status_code == 201
        org_id = create_org.json()["id"]

        # 4. Add Employee to the organization
        add_emp = client.post(
            f"/api/workspaces/{org_id}/members",
            headers=owner_headers,
            json={"email": f"emp-{suffix}@google.com", "role": "member"},
        )
        assert add_emp.status_code == 201
        membership_id = add_emp.json()["id"]

        # 5. Regular member cannot delete the workspace (403)
        emp_del = client.delete(f"/api/workspaces/{org_id}", headers=emp_headers)
        assert emp_del.status_code == 403

        # 6. Change Employee role to admin
        role_patch = client.patch(
            f"/api/workspaces/{org_id}/members/{membership_id}",
            headers=owner_headers,
            json={"role": "admin"},
        )
        assert role_patch.status_code == 200
        assert role_patch.json()["role"] == "admin"

        # 7. Admin CAN delete the organization workspace
        admin_del = client.delete(f"/api/workspaces/{org_id}", headers=emp_headers)
        assert admin_del.status_code == 204

        # Verify organization is gone from workspaces list
        workspaces_after = client.get("/api/workspaces", headers=owner_headers).json()
        assert len(workspaces_after) == 1
        assert workspaces_after[0]["id"] == personal_ws["id"]
