import io

from server import app


def test_analyze_requires_log_content() -> None:
    client = app.test_client()

    response = client.post("/api/analyze", json={})
    payload = response.get_json()

    assert response.status_code == 400
    assert payload is not None
    assert payload["success"] is False


def test_analyze_returns_class_not_found_issue() -> None:
    client = app.test_client()
    log_content = "java.lang.ClassNotFoundException: com.example.missing.DependencyClass"

    response = client.post("/api/analyze", json={"log_content": log_content})
    payload = response.get_json()

    assert response.status_code == 200
    assert payload is not None
    assert payload["success"] is True
    assert any(issue["error_type"] == "class_not_found" for issue in payload["issues"])


def test_scan_mods_returns_400_without_jar_files() -> None:
    client = app.test_client()

    response = client.post("/api/scan-mods", data={}, content_type="multipart/form-data")
    payload = response.get_json()

    assert response.status_code == 400
    assert payload is not None
    assert payload["success"] is False


def test_scan_mods_handles_suspicious_filename_safely() -> None:
    client = app.test_client()

    response = client.post(
        "/api/scan-mods",
        data={"mods": (io.BytesIO(b"not-a-real-jar"), "../../malicious.jar")},
        content_type="multipart/form-data",
    )
    payload = response.get_json()

    assert response.status_code == 200
    assert payload is not None
    assert payload["success"] is True
