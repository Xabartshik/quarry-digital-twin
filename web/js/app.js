/**
 * Клиентский модуль интерфейса цифрового двойника карьера.
 * Обрабатывает WebSocket телеметрию, отрисовывает 2D/3D проекцию карьера
 * и машинки в координатном пространстве (X, Y, Z).
 */

const canvas = document.getElementById("quarry-canvas");
const ctx = canvas.getContext("2d");

const wsStatusDot = document.getElementById("ws-status-dot");
const wsStatusText = document.getElementById("ws-status-text");
const activeVehiclesCountEl = document.getElementById("active-vehicles-count");
const telemetryTableBody = document.getElementById("telemetry-table-body");

// Параметры текущего карьера (в мм)
const quarryWidthMm = 2000.0;
const quarryLengthMm = 3000.0;

const currentQuarryId = "lab_model_1";
let socket = null;

// Хранилище истории траекторий для отрисовки шлейфа: vehicleId -> Array<{x, y}>
const trajectoryHistory = {};
const MAX_TRAIL_POINTS = 30;

// Цвета для разных единиц техники (согласно паспорту меток макета)
const vehicleColors = {
    "marker_0": "#38bdf8", // Самосвал БелАЗ (голубой)
    "marker_1": "#22c55e", // Экскаватор ЭКГ (зеленый)
    "marker_2": "#eab308", // Буровой станок СБШ (желтый)
    "marker_3": "#f97316", // Бульдозер ЧЕТРА (оранжевый)
    "marker_4": "#a855f7", // Погрузчик БелАЗ (фиолетовый)
    "marker_5": "#ec4899", // Сервисный автомобиль (розовый)
    "truck_01": "#38bdf8",
    "excavator_01": "#22c55e",
    "default": "#e2e8f0"
};

/**
 * Инициализация WebSocket соединения с сервером.
 */
function initWebSocket(quarryId) {
    if (socket) {
        socket.close();
    }

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws/telemetry/${quarryId}`;

    wsStatusText.textContent = "Подключение…";
    wsStatusDot.className = "status-dot";

    socket = new WebSocket(wsUrl);

    socket.onopen = () => {
        console.log(`[WS] Успешно подключено к карьеру: ${quarryId}`);
        wsStatusText.textContent = "Телеметрия подключена";
        wsStatusDot.className = "status-dot connected";
    };

    socket.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);
            handleTelemetry(data);
        } catch (e) {
            console.error("Ошибка парсинга телеметрии:", e);
        }
    };

    socket.onclose = () => {
        console.warn("[WS] Соединение разорвано. Повторное подключение через 2с...");
        wsStatusText.textContent = "Связь потеряна";
        wsStatusDot.className = "status-dot disconnected";
        setTimeout(() => initWebSocket(currentQuarryId), 2000);
    };

    socket.onerror = (err) => {
        console.error("[WS] Ошибка сокета:", err);
    };
}

/**
 * Обработка пакета телеметрии.
 */
function handleTelemetry(data) {
    const vehicles = data.vehicles || [];
    activeVehiclesCountEl.textContent = vehicles.filter(v => v.is_visible !== false).length;

    // Обновляем историю перемещений
    vehicles.forEach(v => {
        if (!trajectoryHistory[v.id]) {
            trajectoryHistory[v.id] = [];
        }
        trajectoryHistory[v.id].push({ x: v.position.x, y: v.position.y });
        if (trajectoryHistory[v.id].length > MAX_TRAIL_POINTS) {
            trajectoryHistory[v.id].shift();
        }
    });

    // Перерисовываем координатное пространство
    drawQuarrySpace(vehicles);

    // Обновляем сводную таблицу
    updateTable(vehicles);
}

/**
 * Отрисовка координатного пространства карьера и машинок на Canvas.
 */
function drawQuarrySpace(vehicles) {
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = "#20251f";
    ctx.fillRect(0, 0, w, h);

    const scale = Math.min((w - 110) / quarryLengthMm, (h - 90) / quarryWidthMm);
    const plotWidth = quarryLengthMm * scale;
    const plotHeight = quarryWidthMm * scale;
    const left = (w - plotWidth) / 2;
    const top = (h - plotHeight) / 2;

    ctx.save();
    ctx.translate(left, top);
    ctx.strokeStyle = "#3e483b";
    ctx.fillStyle = "#b5bca9";
    ctx.lineWidth = 1;
    ctx.font = "14px monospace";

    for (let x = 0; x <= quarryLengthMm; x += 500) {
        const px = x * scale;
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, plotHeight);
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.fillText(x, px, plotHeight + 23);
    }

    for (let y = 0; y <= quarryWidthMm; y += 500) {
        const py = y * scale;
        ctx.beginPath();
        ctx.moveTo(0, py);
        ctx.lineTo(plotWidth, py);
        ctx.stroke();
        ctx.textAlign = "right";
        ctx.fillText(y, -9, py + 4);
    }

    ctx.textAlign = "left";
    ctx.fillText("Y, мм", -28, -15);
    ctx.textAlign = "right";
    ctx.fillText("X, мм", plotWidth, plotHeight + 42);
    ctx.strokeStyle = "#64705e";
    ctx.strokeRect(0, 0, plotWidth, plotHeight);

    const cx = plotWidth / 2;
    const cy = plotHeight / 2;
    ctx.textAlign = "left";
    ctx.lineWidth = 1.5;
    for (let i = 4; i >= 1; i--) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, plotWidth * 0.108 * i, plotHeight * 0.108 * i, 0, 0, 2 * Math.PI);
        ctx.fillStyle = "rgba(201, 140, 101, .06)";
        ctx.fill();
        ctx.strokeStyle = "#9c6c51";
        ctx.stroke();

        ctx.fillStyle = "#dcbba5";
        ctx.fillText(`−${(5 - i) * 100}`, cx + 7, cy - plotHeight * 0.108 * i + 17);
    }

    // 3. Отрисовка шлейфов траекторий
    for (const [vId, points] of Object.entries(trajectoryHistory)) {
        if (points.length < 2) continue;
        const color = vehicleColors[vId] || vehicleColors.default;

        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.3;
        ctx.beginPath();
        ctx.moveTo(points[0].x * scale, points[0].y * scale);
        for (let i = 1; i < points.length; i++) {
            ctx.lineTo(points[i].x * scale, points[i].y * scale);
        }
        ctx.stroke();
        ctx.globalAlpha = 1.0;
    }

    // 4. Отрисовка машинок
    vehicles.forEach(v => {
        const px = v.position.x * scale;
        const py = v.position.y * scale;
        const color = vehicleColors[v.id] || vehicleColors.default;
        const isVisible = v.is_visible !== false;

        // Если объект вне поля зрения камеры (повернули камеру), делаем его полупрозрачным
        ctx.save();
        if (!isVisible) {
            ctx.globalAlpha = 0.45;
        }

        // Внешнее кольцо подсветки
        ctx.beginPath();
        ctx.arc(px, py, 14, 0, 2 * Math.PI);
        ctx.fillStyle = isVisible ? "rgba(255, 255, 255, 0.08)" : "rgba(255, 255, 255, 0.02)";
        ctx.fill();

        // Точка-маркер машинки
        ctx.beginPath();
        ctx.arc(px, py, 8, 0, 2 * Math.PI);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = isVisible ? "#ffffff" : "#94a3b8";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Отрисовка вектора направления движения (Yaw)
        const yawRad = (v.rotation.yaw * Math.PI) / 180.0;
        const arrowLen = 22;
        const endX = px + arrowLen * Math.cos(yawRad);
        const endY = py + arrowLen * Math.sin(yawRad);

        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(endX, endY);
        ctx.strokeStyle = isVisible ? "#ffffff" : "#94a3b8";
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.font = "bold 15px sans-serif";
        const label = v.id;
        const labelWidth = ctx.measureText(label).width + 16;
        const labelX = px + 33 + labelWidth <= plotWidth ? px + 31 : px - 25 - labelWidth;
        const labelY = Math.max(0, Math.min(plotHeight - 22, py - 11));
        ctx.fillStyle = "#171b17";
        ctx.fillRect(labelX, labelY, labelWidth, 22);
        ctx.fillStyle = "#f4f3e8";
        ctx.fillText(label, labelX + 8, labelY + 16);
        ctx.restore();
    });
    ctx.restore();
}

/**
 * Обновление таблицы с параметрами техники.
 */
const vehicleTypes = {
    dump_truck: "Самосвал",
    excavator: "Экскаватор",
    drill_rig: "Буровой станок",
    bulldozer: "Бульдозер",
    loader: "Погрузчик",
    vehicle: "Автомобиль",
    unknown: "Не определён"
};

function updateTable(vehicles) {
    if (vehicles.length === 0) {
        telemetryTableBody.innerHTML = '<tr><td colspan="9" class="no-data">Техника не обнаружена на макете</td></tr>';
        return;
    }

    const rows = document.createDocumentFragment();
    for (const v of vehicles) {
        const row = rows.appendChild(document.createElement("tr"));
        const identity = row.insertCell();
        const name = identity.appendChild(document.createElement("span"));
        name.className = "vehicle-name";
        name.textContent = v.name;
        const id = identity.appendChild(document.createElement("span"));
        id.className = "vehicle-id";
        id.textContent = v.id;

        row.insertCell().textContent = vehicleTypes[v.vehicle_type.toLowerCase()] ?? v.vehicle_type;
        const numbers = [v.position.x, v.position.y, v.position.z, v.rotation.yaw, v.speed_mm_s];
        for (const value of numbers) {
            const cell = row.insertCell();
            cell.className = "numeric";
            cell.textContent = value.toFixed(1);
        }

        const visible = v.is_visible !== false;
        const status = row.insertCell().appendChild(document.createElement("span"));
        status.className = visible ? "visibility" : "visibility remembered";
        status.textContent = visible ? "В поле зрения" : "Последняя позиция";
        const confidence = row.insertCell();
        confidence.className = "numeric";
        confidence.textContent = `${(v.confidence * 100).toFixed(0)}%`;
    }
    telemetryTableBody.replaceChildren(rows);
}

const cameraSelect = document.getElementById("camera-select");
const btnCustomCamera = document.getElementById("btn-custom-camera");
const cameraFeedback = document.getElementById("camera-feedback");
let selectedCamera = "";

function showCameraFeedback(message) {
    cameraFeedback.textContent = message;
    cameraFeedback.hidden = !message;
}

/**
 * Загрузка доступных камер и источников с бэкенда.
 */
async function loadAvailableCameras() {
    try {
        const res = await fetch("/api/cameras");
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        cameraSelect.innerHTML = "";

        // Опция симулятора DEMO
        const demoOpt = document.createElement("option");
        demoOpt.value = "demo";
        demoOpt.textContent = "Демонстрационный режим";
        if (data.is_demo_mode) demoOpt.selected = true;
        cameraSelect.appendChild(demoOpt);

        // Опция IP-камеры смартфона (по умолчанию)
        const ipCamOpt = document.createElement("option");
        ipCamOpt.value = "http://192.168.0.103:8080/video";
        ipCamOpt.textContent = "IP-камера смартфона";
        if (!data.is_demo_mode && data.current_source === "http://192.168.0.103:8080/video") {
            ipCamOpt.selected = true;
        }
        cameraSelect.appendChild(ipCamOpt);

        // Опция Android телефона через scrcpy по USB кабелю (без приложений)
        const scrcpyOpt = document.createElement("option");
        scrcpyOpt.value = "scrcpy";
        scrcpyOpt.textContent = "Камера Android по USB (scrcpy)";
        if (!data.is_demo_mode && data.current_source === "scrcpy") {
            scrcpyOpt.selected = true;
        }
        cameraSelect.appendChild(scrcpyOpt);

        // Физически обнаруженные USB-камеры
        if (data.usb_cameras && data.usb_cameras.length > 0) {
            data.usb_cameras.forEach(cam => {
                const opt = document.createElement("option");
                opt.value = cam.id;
                opt.textContent = cam.name;
                if (!data.is_demo_mode && data.current_source === cam.id) {
                    opt.selected = true;
                }
                cameraSelect.appendChild(opt);
            });
        }

        // Если текущий источник - произвольный URL (RTSP или видеофайл)
        const source = String(data.current_source);
        if (!data.is_demo_mode && !Array.from(cameraSelect.options).some(option => option.value === source)) {
            const customOpt = document.createElement("option");
            customOpt.value = data.current_source;
            customOpt.textContent = `Поток: ${data.current_source}`;
            customOpt.selected = true;
            cameraSelect.appendChild(customOpt);
        }
        selectedCamera = cameraSelect.value;
    } catch (err) {
        console.error("Ошибка загрузки списка камер:", err);
        showCameraFeedback("Не удалось загрузить список камер.");
    }
}

async function switchCamera(value, refreshOptions = false) {
    cameraSelect.disabled = true;
    btnCustomCamera.disabled = true;
    showCameraFeedback("Подключаем источник видео…");

    try {
        const response = await fetch("/api/cameras/select", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(value === "demo" ? { demo_mode: true } : { source: value, demo_mode: false })
        });
        if (!response.ok || (await response.json()).status !== "success") {
            throw new Error("Сервер отклонил переключение источника");
        }

        showCameraFeedback("");
        if (refreshOptions) await loadAvailableCameras();
        else selectedCamera = value;
        document.getElementById("video-stream").src = `/video_feed?t=${Date.now()}`;
    } catch (err) {
        console.error("Ошибка переключения камеры:", err);
        cameraSelect.value = selectedCamera;
        showCameraFeedback("Не удалось переключить источник видео.");
    } finally {
        cameraSelect.disabled = false;
        btnCustomCamera.disabled = false;
    }
}

cameraSelect.addEventListener("change", () => switchCamera(cameraSelect.value));

btnCustomCamera.addEventListener("click", () => {
    const source = prompt("Введите RTSP- или HTTP-адрес потока либо индекс камеры:")?.trim();
    if (source) switchCamera(source, true);
});

drawQuarrySpace([]);
initWebSocket(currentQuarryId);
loadAvailableCameras();
