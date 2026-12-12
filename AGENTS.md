# Работа с проектом

Цифровой двойник карьера — прототип мониторинга техники на лабораторном макете. Основной рабочий конвейер использует ArUco. YOLO находится на стадии интеграции, а контуры уступов на карте условные.

## Запуск и проверка

Выполняй команды из корня репозитория. На Windows `install.bat` создаёт `.venv` и устанавливает зависимости.

```powershell
.\.venv\Scripts\python.exe main.py --demo
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m ruff check --no-cache .
node --check web/js/app.js
```

- Для ручной проверки открой `http://localhost:8000/`. Демо использует симулятор и отдельную базу `data/quarry_demo.db`. Проверки с реальной камерой проводи, когда она доступна и нужна для задачи.
- Для изменений интерфейса проверь стартовое состояние, поступление телеметрии и узкую ширину экрана. API-тесты не проверяют отрисовку в браузере.
- `data/`, `logs/` и `.venv/` содержат локальное состояние. Существующие `test_rec.*` отслеживаются Git.

## Где искать код

| Задача | Файлы |
| --- | --- |
| Запуск и настройки | `main.py`, `config/settings.py` |
| Захват видео и смена источника | `vision/`, маршруты камер в `server/app.py` |
| Детекция и синтетические кадры | `ai/` |
| Фильтрация и учёт техники | `core/fusion.py`, `core/state_manager.py`, `core/models.py` |
| Хранение телеметрии | `database/` |
| REST, MJPEG и WebSocket | `server/app.py`, `server/websocket_manager.py` |
| Интерфейс | `web/index.html`, `web/css/style.css`, `web/js/app.js`. Сборка фронтенда не требуется |

При изменении формата телеметрии сверь [контракт телеметрии](docs/telemetry.md), модели, формирование пакета в сервере и его обработку в `web/js/app.js`.

GitHub Actions запускает проверки на Windows при push и в PR. Команда `python -m pytest -q tests/test_demo_pipeline.py` отдельно проверяет путь от синтетического кадра через ArUco до WebSocket и временной SQLite.
