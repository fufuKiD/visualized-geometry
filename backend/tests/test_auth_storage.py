import json
import asyncio
from app.config import settings
from app.security import decode_token
from app.session_store import global_refresh_token_store


def _login(client):
    res = client.post(
        "/auth/login",
        json={"username": "demo", "password": "demo"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["ok"] is True
    access = data["data"]["accessToken"]
    csrf = res.headers.get("X-CSRF-Token")
    cookies = res.cookies
    client.cookies.update(cookies)
    return access, csrf, cookies


def test_auth_refresh_invalid_csrf(client):
    access, csrf, cookies = _login(client)
    res = client.post(
        "/auth/refresh",
        headers={"X-CSRF-Token": "wrong"},
    )
    assert res.status_code == 403
    assert res.json()["code"] == "CSRF_INVALID"


def test_auth_refresh_revoked_jti(client):
    access, csrf, cookies = _login(client)
    refresh_token = cookies.get("refresh_token")
    payload = decode_token(refresh_token)
    jti = payload["jti"]
    asyncio.run(global_refresh_token_store.revoke(jti))

    res = client.post(
        "/auth/refresh",
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 401
    assert res.json()["code"] == "AUTH_EXPIRED"


def test_auth_login_rate_limited(client):
    # 5 次失败后第 6 次命中限流
    for _ in range(5):
        res = client.post("/auth/login", json={"username": "demo", "password": "wrong"})
        assert res.status_code == 401

    res6 = client.post("/auth/login", json={"username": "demo", "password": "wrong"})
    assert res6.status_code == 429
    assert res6.json()["code"] == "RATE_LIMITED"


def test_auth_register_and_login(client):
    username = "newuser"
    password = "secret123"

    res = client.post(
        "/auth/register",
        json={"username": username, "password": password, "name": "New User"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["ok"] is True
    assert data["data"]["user"]["name"] == "New User"

    # login with the new user
    res_login = client.post(
        "/auth/login",
        json={"username": username, "password": password},
    )
    assert res_login.status_code == 200
    assert res_login.json()["ok"] is True


def test_auth_register_conflict(client):
    res = client.post(
        "/auth/register",
        json={"username": "demo", "password": "secret123"},
    )
    assert res.status_code == 409
    assert res.json()["code"] == "USER_EXISTS"


def test_auth_register_weak_password(client):
    res = client.post(
        "/auth/register",
        json={"username": "weakuser", "password": "123"},
    )
    assert res.status_code == 400
    assert res.json()["code"] == "PASSWORD_WEAK"


def test_auth_flow_login_refresh_me(client):
    access, csrf, cookies = _login(client)

    # refresh
    res = client.post(
        "/auth/refresh",
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["ok"] is True
    new_access = data["data"]["accessToken"]

    # me with latest token
    res = client.get(
        "/auth/me",
        headers={"Authorization": f"Bearer {new_access}"},
    )
    assert res.status_code == 200
    me = res.json()["data"]
    assert me["id"] == "user-1"


def test_storage_crud(client):
    access, csrf, cookies = _login(client)
    headers = {
        "Authorization": f"Bearer {access}",
        "Idempotency-Key": "ikey-1",
        "Content-Type": "application/json",
    }

    scene = {
        "version": "VG_SCENE_V1",
        "points": [
            {"id": "P1", "label": "A", "xExpr": "0", "yExpr": "0", "xValue": 0, "yValue": 0},
            {"id": "P2", "label": "B", "xExpr": "1", "yExpr": "0", "xValue": 1, "yValue": 0},
        ],
        "segments": [{"id": "S1", "p1Id": "P1", "p2Id": "P2", "label": "AB"}],
        "circles": [],
        "relations": [
            {"id": "R1", "type": "collinear", "entities": ["point:P1", "point:P2"]}
        ],
        "composites": [],
    }

    # create
    res = client.post(
        "/storage/saves",
        headers=headers,
        json={"name": "case1", "sceneJson": scene, "version": 0, "clientId": "cid-1"},
    )
    assert res.status_code == 200
    save_id = res.json()["data"]["id"]

    # list
    res = client.get("/storage/saves", headers={"Authorization": f"Bearer {access}"})
    assert res.status_code == 200
    items = res.json()["data"]["items"]
    assert any(i["id"] == save_id for i in items)

    # get detail
    res = client.get(f"/storage/saves/{save_id}", headers={"Authorization": f"Bearer {access}"})
    assert res.status_code == 200
    detail = res.json()["data"]
    assert detail["name"] == "case1"

    # update
    headers_update = {
        "Authorization": f"Bearer {access}",
        "Idempotency-Key": "ikey-2",
        "Content-Type": "application/json",
    }
    res = client.put(
        f"/storage/saves/{save_id}",
        headers=headers_update,
        json={"name": "case1-upd", "sceneJson": scene, "version": 1, "clientId": "cid-1", "expectedVersion": 0},
    )
    assert res.status_code == 200

    # delete
    res = client.delete(
        f"/storage/saves/{save_id}",
        headers={"Authorization": f"Bearer {access}", "Idempotency-Key": "ikey-3"},
    )
    assert res.status_code == 200


def test_storage_idempotent_replay(client):
    access, csrf, cookies = _login(client)
    headers = {
        "Authorization": f"Bearer {access}",
        "Idempotency-Key": "ikey-replay",
        "Content-Type": "application/json",
    }

    scene = {
        "version": "VG_SCENE_V1",
        "points": [
            {"id": "P1", "label": "A", "xExpr": "0", "yExpr": "0", "xValue": 0, "yValue": 0},
        ],
        "segments": [],
        "circles": [],
        "relations": [],
        "composites": [],
    }

    res1 = client.post(
        "/storage/saves",
        headers=headers,
        json={"name": "case-replay", "sceneJson": scene, "version": 0, "clientId": "cid-r"},
    )
    assert res1.status_code == 200
    save_id = res1.json()["data"]["id"]

    res2 = client.post(
        "/storage/saves",
        headers=headers,
        json={"name": "case-replay", "sceneJson": scene, "version": 0, "clientId": "cid-r"},
    )
    assert res2.status_code == 200
    assert res2.json()["data"]["id"] == save_id

    res_list = client.get("/storage/saves", headers={"Authorization": f"Bearer {access}"})
    items = res_list.json()["data"]["items"]
    assert sum(1 for i in items if i["id"] == save_id) == 1

    client.delete(
        f"/storage/saves/{save_id}",
        headers={"Authorization": f"Bearer {access}", "Idempotency-Key": "ikey-replay-del"},
    )


def test_storage_idempotent_conflict(client):
    access, csrf, cookies = _login(client)
    headers = {
        "Authorization": f"Bearer {access}",
        "Idempotency-Key": "ikey-conflict",
        "Content-Type": "application/json",
    }

    scene1 = {
        "version": "VG_SCENE_V1",
        "points": [
            {"id": "P1", "label": "A", "xExpr": "0", "yExpr": "0", "xValue": 0, "yValue": 0},
        ],
        "segments": [],
        "circles": [],
        "relations": [],
        "composites": [],
    }
    scene2 = {
        "version": "VG_SCENE_V1",
        "points": [
            {"id": "P1", "label": "A", "xExpr": "0", "yExpr": "0", "xValue": 0, "yValue": 0},
            {"id": "P2", "label": "B", "xExpr": "1", "yExpr": "0", "xValue": 1, "yValue": 0},
        ],
        "segments": [],
        "circles": [],
        "relations": [],
        "composites": [],
    }

    res1 = client.post(
        "/storage/saves",
        headers=headers,
        json={"name": "case-conflict", "sceneJson": scene1, "version": 0, "clientId": "cid-c"},
    )
    assert res1.status_code == 200
    save_id = res1.json()["data"]["id"]

    res2 = client.post(
        "/storage/saves",
        headers=headers,
        json={"name": "case-conflict-2", "sceneJson": scene2, "version": 0, "clientId": "cid-c"},
    )
    assert res2.status_code == 409

    client.delete(
        f"/storage/saves/{save_id}",
        headers={"Authorization": f"Bearer {access}", "Idempotency-Key": "ikey-conflict-del"},
    )


def test_storage_pagination_stable_cursor(client):
    access, csrf, cookies = _login(client)
    headers = {
        "Authorization": f"Bearer {access}",
        "Content-Type": "application/json",
    }

    created_ids = []
    for idx in range(3):
        res = client.post(
            "/storage/saves",
            headers={**headers, "Idempotency-Key": f"ikey-page-{idx}"},
            json={
                "name": f"case-page-{idx}",
                "sceneJson": {
                    "version": "VG_SCENE_V1",
                    "points": [
                        {"id": "P1", "label": "A", "xExpr": "0", "yExpr": "0", "xValue": 0, "yValue": 0},
                    ],
                    "segments": [],
                    "circles": [],
                    "relations": [],
                    "composites": [],
                },
                "version": 0,
                "clientId": "cid-page",
            },
        )
        assert res.status_code == 200
        created_ids.append(res.json()["data"]["id"])

    # first page
    res1 = client.get("/storage/saves?pageSize=2", headers={"Authorization": f"Bearer {access}"})
    assert res1.status_code == 200
    data1 = res1.json()["data"]
    assert len(data1["items"]) == 2
    assert data1["nextCursor"]

    # second page
    res2 = client.get(
        f"/storage/saves?pageSize=2&cursor={data1['nextCursor']}",
        headers={"Authorization": f"Bearer {access}"},
    )
    assert res2.status_code == 200
    data2 = res2.json()["data"]
    assert len(data2["items"]) == 1
    # ensure no duplicates across pages
    ids_paged = {i["id"] for i in data1["items"]} | {i["id"] for i in data2["items"]}
    assert ids_paged.issuperset(created_ids)

    # cleanup
    for sid in created_ids:
        client.delete(
            f"/storage/saves/{sid}",
            headers={"Authorization": f"Bearer {access}", "Idempotency-Key": f"ikey-page-del-{sid}"},
        )


def test_auth_refresh_missing_csrf(client):
    access, csrf, cookies = _login(client)
    res = client.post(
        "/auth/refresh",
    )
    assert res.status_code == 403
    assert res.json()["code"] == "CSRF_MISSING"


def test_auth_refresh_missing_cookie(client):
    res = client.post(
        "/auth/refresh",
        headers={"X-CSRF-Token": "dummy"},
    )
    assert res.status_code == 401
    assert res.json()["code"] == "AUTH_INVALID"


def test_storage_missing_idempotency(client):
    access, csrf, cookies = _login(client)
    scene = {
        "version": "VG_SCENE_V1",
        "points": [
            {"id": "P1", "label": "A", "xExpr": "0", "yExpr": "0", "xValue": 0, "yValue": 0},
        ],
        "segments": [],
        "circles": [],
        "relations": [],
        "composites": [],
    }
    res = client.post(
        "/storage/saves",
        headers={"Authorization": f"Bearer {access}"},
        json={"name": "case-missing", "sceneJson": scene, "version": 0, "clientId": "cid-m"},
    )
    assert res.status_code == 400
    assert res.json()["code"] == "VALIDATION_FAILED"


def test_storage_checksum_mismatch(client):
    access, csrf, cookies = _login(client)
    scene = {
        "version": "VG_SCENE_V1",
        "points": [
            {"id": "P1", "label": "A", "xExpr": "0", "yExpr": "0", "xValue": 0, "yValue": 0},
        ],
        "segments": [],
        "circles": [],
        "relations": [],
        "composites": [],
    }
    res = client.post(
        "/storage/saves",
        headers={"Authorization": f"Bearer {access}", "Idempotency-Key": "ikey-bad-check"},
        json={
            "name": "case-bad-check",
            "sceneJson": scene,
            "version": 0,
            "clientId": "cid-b",
            "checksum": "deadbeef",
        },
    )
    assert res.status_code == 400
    assert res.json()["code"] == "VALIDATION_FAILED"


def test_storage_payload_too_large(client):
    access, csrf, cookies = _login(client)
    big_str = "x" * (settings.max_scene_bytes + 1)
    scene = {
        "version": "VG_SCENE_V1",
        "points": [
            {"id": "P1", "label": big_str, "xExpr": "0", "yExpr": "0", "xValue": 0, "yValue": 0},
        ],
        "segments": [],
        "circles": [],
        "relations": [],
        "composites": [],
    }
    res = client.post(
        "/storage/saves",
        headers={"Authorization": f"Bearer {access}", "Idempotency-Key": "ikey-big"},
        json={"name": "case-big", "sceneJson": scene, "version": 0, "clientId": "cid-big"},
    )
    assert res.status_code == 413
    assert res.json()["code"] == "PAYLOAD_TOO_LARGE"
