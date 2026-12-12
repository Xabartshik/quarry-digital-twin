import sys
from pathlib import Path
from tempfile import TemporaryDirectory

from pytest import MonkeyPatch

from config.settings import settings


def pytest_configure(config):
    # Configure the application before test collection imports the server.
    directory = TemporaryDirectory(prefix="quarry-tests-")
    patch = MonkeyPatch()
    patch.setattr(settings, "DEMO_MODE", True)
    patch.setattr(settings, "DB_URL", f"sqlite:///{Path(directory.name).as_posix()}/tests.db")

    def cleanup():
        database = sys.modules.get("database.database")
        if database is not None:
            database.engine.dispose()
        patch.undo()
        directory.cleanup()

    config.add_cleanup(cleanup)
