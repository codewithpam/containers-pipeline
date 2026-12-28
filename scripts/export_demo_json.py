import json
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
API_PROJECT = ROOT_DIR / "src" / "StavangerContainers.Api"
DEMO_DIR = ROOT_DIR / "src" / "StavangerContainers.Ui" / "public" / "demo-data"
BASE_URL = "http://localhost:5114"


def wait_for_api(timeout_seconds: int = 30) -> None:
    deadline = time.time() + timeout_seconds
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"{BASE_URL}/api/containers", timeout=2) as resp:
                if resp.status == 200:
                    return
        except Exception:
            time.sleep(1)
    raise RuntimeError(f"API did not become ready at {BASE_URL} within {timeout_seconds}s")


def fetch_and_save(endpoint: str, output_file: Path) -> None:
    url = f"{BASE_URL}{endpoint}"
    with urllib.request.urlopen(url, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    output_file.parent.mkdir(parents=True, exist_ok=True)
    with output_file.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    print(f"Saved {len(data)} records -> {output_file.relative_to(ROOT_DIR)}")


def main() -> None:
    print("Starting .NET API to export demo snapshots...")
    api_proc = subprocess.Popen(
        ["dotnet", "run", "--project", str(API_PROJECT), "--urls", BASE_URL],
        cwd=str(ROOT_DIR),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )

    try:
        wait_for_api()
        fetch_and_save("/api/containers", DEMO_DIR / "containers.json")
        fetch_and_save("/api/alerts?includeStale=true", DEMO_DIR / "alerts.json")
    finally:
        api_proc.terminate()
        try:
            api_proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            api_proc.kill()


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"Export failed: {exc}", file=sys.stderr)
        sys.exit(1)