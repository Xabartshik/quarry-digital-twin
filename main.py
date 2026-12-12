"""
Главная точка входа для запуска серверной платформы Цифровой Двойник Карьера.
Запускает асинхронный ASGI веб-сервер Uvicorn с приложением FastAPI.
"""

import argparse

import uvicorn

from config.settings import DATA_DIR, settings


def main():
    """Точка входа запуска системы."""
    parser = argparse.ArgumentParser(description="Сервер мониторинга техники на макете карьера")
    parser.add_argument("--demo", action="store_true", help="Запустить симулятор на localhost с отдельной базой")
    args = parser.parse_args()
    host = settings.SERVER_HOST
    if args.demo:
        settings.DEMO_MODE = True
        settings.DB_URL = f"sqlite:///{DATA_DIR / 'quarry_demo.db'}"
        host = "127.0.0.1"

    print("=" * 70)
    print("  ЦИФРОВОЙ ДВОЙНИК КАРЬЕРА (ВКР)")
    print("  Платформа трекинга техники на базе компьютерного зрения и ИИ")
    print(f"  Веб-интерфейс: http://localhost:{settings.SERVER_PORT}")
    print(f"  Видеопоток:    http://localhost:{settings.SERVER_PORT}/video_feed")
    print(f"  Режим DEMO:    {settings.DEMO_MODE}")
    print("=" * 70)

    uvicorn.run(
        "server.app:app",
        host=host,
        port=settings.SERVER_PORT,
        reload=False,
        log_level="info",
    )


if __name__ == "__main__":
    main()
