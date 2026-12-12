import subprocess
import sys
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import select

from config.settings import settings
from core.models import DetectionSource, TelemetryFrame


def test_demo_pipeline(tmp_path):
    # A fresh process isolates global server state and bounds WebSocket waits.
    probe = Path(__file__).resolve()
    result = subprocess.run(
        [sys.executable, "-c", "import runpy, sys; runpy.run_path(sys.argv.pop(1), run_name='__main__')",
         str(probe), str(tmp_path / "pipeline.db")],
        cwd=probe.parents[1],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=30,
        check=False,
    )
    assert result.returncode == 0, f"{result.stdout}\n{result.stderr}"


def check_demo_pipeline(db_path: Path):
    settings.DEMO_MODE = True
    settings.DB_URL = f"sqlite:///{db_path.as_posix()}"

    from database.database import SessionLocal, engine
    from database.models import TelemetryLogModel
    from server.app import app

    try:
        with TestClient(app) as client, client.websocket_connect("/ws/telemetry/lab_model_1") as socket:
            while True:
                frame = TelemetryFrame.model_validate(socket.receive_json())
                assert frame.quarry_id == "lab_model_1"
                vehicle = next(
                    (item for item in frame.vehicles if item.id == "marker_0" and item.is_visible),
                    None,
                )
                if vehicle is not None:
                    break

            assert vehicle.source == DetectionSource.ARUCO
            assert vehicle.position.z > 0
            query = select(TelemetryLogModel).where(
                TelemetryLogModel.vehicle_id == vehicle.id,
                TelemetryLogModel.source == DetectionSource.ARUCO.value,
            ).limit(1)
            while True:
                with SessionLocal() as session:
                    entry = session.scalar(query)
                    if entry is not None:
                        assert entry.pos_z > 0
                        break
                socket.receive_json()
    finally:
        engine.dispose()


if __name__ == "__main__":
    check_demo_pipeline(Path(sys.argv[1]))
