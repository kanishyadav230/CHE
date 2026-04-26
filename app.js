const loadingScreen = document.getElementById("loadingScreen");
const alertsContainer = document.getElementById("alertsContainer");
const predictionInsights = document.getElementById("predictionInsights");

let temperatureChart;
let rainfallChart;
let predictionChart;

const TEMPERATURE_THRESHOLD = 4.5;
const RAINFALL_THRESHOLD = 35;
const PREDICTION_WINDOW = 3;

const chartTextColor = "#edf5ff";
const chartGridColor = "rgba(140, 163, 189, 0.12)";

function buildChartOptions() {
    return {
        responsive: true,
        maintainAspectRatio: false,
        animation: {
            duration: 900,
            easing: "easeOutQuart",
        },
        plugins: {
            legend: {
                labels: {
                    color: chartTextColor,
                },
            },
        },
        scales: {
            x: {
                ticks: { color: chartTextColor },
                grid: { color: chartGridColor },
            },
            y: {
                ticks: { color: chartTextColor },
                grid: { color: chartGridColor },
            },
        },
    };
}

function average(values) {
    return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function parseCsv(text) {
    const [headerLine, ...rows] = text.trim().split(/\r?\n/);
    const headers = headerLine.split(",");

    return rows.filter(Boolean).map((row) => {
        const values = row.split(",");
        return headers.reduce((item, header, index) => {
            const rawValue = values[index]?.trim() ?? "";
            item[header] = header === "date" ? rawValue : Number.parseFloat(rawValue);
            return item;
        }, {});
    });
}

function calculatePrediction(values, periods = 4) {
    if (values.length < 2) {
        return Array(periods).fill(values.at(-1) ?? 0);
    }

    const recentWindow = values.slice(-PREDICTION_WINDOW);
    const deltas = recentWindow.slice(1).map((value, index) => value - recentWindow[index]);
    const avgStep = average(deltas);
    const rollingAvg = average(recentWindow);
    let currentValue = (values.at(-1) + rollingAvg) / 2;

    return Array.from({ length: periods }, () => {
        currentValue += avgStep;
        return Number(currentValue.toFixed(2));
    });
}

function analyzeWeather(rows) {
    const temperatures = rows.map((row) => row.temperature);
    const rainfallValues = rows.map((row) => row.rainfall);
    const avgTemperature = Number(average(temperatures).toFixed(2));
    const avgRainfall = Number(average(rainfallValues).toFixed(2));
    const alerts = [];

    const data = rows.map((row) => {
        const temperatureDeviation = Number((row.temperature - avgTemperature).toFixed(2));
        const rainfallDeviation = Number((row.rainfall - avgRainfall).toFixed(2));
        const temperatureAnomaly = Math.abs(temperatureDeviation) > TEMPERATURE_THRESHOLD;
        const rainfallAnomaly = Math.abs(rainfallDeviation) > RAINFALL_THRESHOLD;

        if (temperatureAnomaly) {
            alerts.push({
                date: row.date,
                type: "temperature",
                severity: temperatureDeviation > 0 ? "high" : "moderate",
                message:
                    temperatureDeviation > 0
                        ? "High Temperature Anomaly Detected"
                        : "Low Temperature Anomaly Detected",
            });
        }

        if (rainfallAnomaly) {
            alerts.push({
                date: row.date,
                type: "rainfall",
                severity: rainfallDeviation > 0 ? "high" : "moderate",
                message:
                    rainfallDeviation > 0
                        ? "Heavy Rainfall Warning"
                        : "Low Rainfall Irregularity",
            });
        }

        return {
            ...row,
            temperatureDeviation,
            rainfallDeviation,
            temperatureAnomaly,
            rainfallAnomaly,
        };
    });

    const latest = data.at(-1);

    return {
        summary: {
            avgTemperature,
            avgRainfall,
            latestTemperature: latest.temperature,
            latestRainfall: latest.rainfall,
            temperatureStatus: latest.temperatureAnomaly ? "Anomaly" : "Normal",
            rainfallStatus: latest.rainfallAnomaly ? "Anomaly" : "Normal",
            anomalyCount: data.filter((row) => row.temperatureAnomaly || row.rainfallAnomaly).length,
            alertCount: alerts.length,
        },
        data,
        alerts,
        predictions: {
            labels: ["Next +1", "Next +2", "Next +3", "Next +4"],
            temperature: calculatePrediction(temperatures),
            rainfall: calculatePrediction(rainfallValues),
        },
    };
}

function setText(id, value) {
    document.getElementById(id).textContent = value;
}

function setStatus(id, status) {
    const element = document.getElementById(id);
    element.textContent = `Status: ${status}`;
    element.classList.remove("status-anomaly", "status-normal");
    element.classList.add(status === "Anomaly" ? "status-anomaly" : "status-normal");
}

function renderSummary(summary) {
    const riskScore = Math.min(100, summary.anomalyCount * 12 + summary.alertCount * 8);

    setText("riskScore", `${riskScore}%`);
    setText("liveAlertCount", summary.alertCount);
    setText("heroAvgTemp", `${summary.avgTemperature.toFixed(1)}°C`);
    setText("heroAvgRain", `${summary.avgRainfall.toFixed(1)} mm`);
    setText("currentTemp", `${summary.latestTemperature.toFixed(1)}°C`);
    setText("currentRain", `${summary.latestRainfall.toFixed(1)} mm`);
    setText("anomalyCount", summary.anomalyCount);
    setText("averageSnapshot", `${summary.avgTemperature.toFixed(1)}°C | ${summary.avgRainfall.toFixed(1)} mm`);

    setStatus("tempStatus", summary.temperatureStatus);
    setStatus("rainStatus", summary.rainfallStatus);
}

function renderAlerts(alerts) {
    if (!alerts.length) {
        alertsContainer.innerHTML = `
            <div class="alert-item moderate">
                <h4>No active anomaly alerts</h4>
                <p>The current dataset is within the expected operating range.</p>
            </div>
        `;
        return;
    }

    alertsContainer.innerHTML = alerts.map((alert) => `
        <article class="alert-item ${alert.severity}">
            <div class="alert-meta">${alert.date} • ${alert.type.toUpperCase()}</div>
            <h4>${alert.message}</h4>
            <p>Severity: ${alert.severity}</p>
        </article>
    `).join("");
}

function renderInsights(result) {
    const latestPredictionTemp = result.predictions.temperature.at(-1);
    const latestPredictionRain = result.predictions.rainfall.at(-1);
    const lastObserved = result.data.at(-1);
    const insights = [
        `Projected temperature may reach ${latestPredictionTemp.toFixed(1)}°C in the next forecast window.`,
        `Projected rainfall may move toward ${latestPredictionRain.toFixed(1)} mm based on the latest trend.`,
        `Latest reading on ${lastObserved.date} recorded ${lastObserved.temperature.toFixed(1)}°C and ${lastObserved.rainfall.toFixed(1)} mm.`,
    ];

    predictionInsights.innerHTML = insights.map((text, index) => `
        <article class="insight-item">
            <h5>Insight ${index + 1}</h5>
            <p>${text}</p>
        </article>
    `).join("");
}

function anomalyPointColors(data, key) {
    return data.map((item) => item[key] ? "#ff5d73" : "#45d7ff");
}

function createTemperatureChart(data, averageTemperature) {
    const labels = data.map((item) => item.date);
    const temperatureValues = data.map((item) => item.temperature);

    if (temperatureChart) {
        temperatureChart.destroy();
    }

    temperatureChart = new Chart(document.getElementById("temperatureChart"), {
        type: "line",
        data: {
            labels,
            datasets: [
                {
                    label: "Temperature (°C)",
                    data: temperatureValues,
                    borderColor: "#45d7ff",
                    backgroundColor: "rgba(69, 215, 255, 0.15)",
                    tension: 0.34,
                    fill: true,
                    pointBackgroundColor: anomalyPointColors(data, "temperatureAnomaly"),
                    pointRadius: 5,
                },
                {
                    label: "Average Temperature",
                    data: labels.map(() => averageTemperature),
                    borderColor: "#ff5d73",
                    borderDash: [6, 6],
                    pointRadius: 0,
                },
            ],
        },
        options: buildChartOptions(),
    });
}

function createRainfallChart(data, averageRainfall) {
    const labels = data.map((item) => item.date);
    const rainfallValues = data.map((item) => item.rainfall);

    if (rainfallChart) {
        rainfallChart.destroy();
    }

    rainfallChart = new Chart(document.getElementById("rainfallChart"), {
        type: "bar",
        data: {
            labels,
            datasets: [
                {
                    label: "Rainfall (mm)",
                    data: rainfallValues,
                    backgroundColor: anomalyPointColors(data, "rainfallAnomaly"),
                    borderRadius: 10,
                },
                {
                    type: "line",
                    label: "Average Rainfall",
                    data: labels.map(() => averageRainfall),
                    borderColor: "#f5c76d",
                    borderDash: [6, 6],
                    pointRadius: 0,
                },
            ],
        },
        options: buildChartOptions(),
    });
}

function createPredictionChart(result) {
    const observedLabels = result.data.map((item) => item.date);
    const forecastLabels = result.predictions.labels;
    const combinedLabels = [...observedLabels, ...forecastLabels];

    const observedTemperature = result.data.map((item) => item.temperature);
    const forecastTemperature = [
        ...Array(observedTemperature.length - 1).fill(null),
        observedTemperature.at(-1),
        ...result.predictions.temperature,
    ];

    const observedRainfall = result.data.map((item) => item.rainfall);
    const forecastRainfall = [
        ...Array(observedRainfall.length - 1).fill(null),
        observedRainfall.at(-1),
        ...result.predictions.rainfall,
    ];

    if (predictionChart) {
        predictionChart.destroy();
    }

    predictionChart = new Chart(document.getElementById("predictionChart"), {
        data: {
            labels: combinedLabels,
            datasets: [
                {
                    type: "line",
                    label: "Observed Temperature",
                    data: [...observedTemperature, ...Array(forecastLabels.length).fill(null)],
                    borderColor: "#45d7ff",
                    tension: 0.3,
                },
                {
                    type: "line",
                    label: "Predicted Temperature",
                    data: forecastTemperature,
                    borderColor: "#ff5d73",
                    borderDash: [8, 5],
                    tension: 0.3,
                },
                {
                    type: "bar",
                    label: "Observed Rainfall",
                    data: [...observedRainfall, ...Array(forecastLabels.length).fill(null)],
                    backgroundColor: "rgba(245, 199, 109, 0.35)",
                    borderRadius: 8,
                },
                {
                    type: "line",
                    label: "Predicted Rainfall",
                    data: forecastRainfall,
                    borderColor: "#5af0b6",
                    borderDash: [8, 5],
                    tension: 0.3,
                },
            ],
        },
        options: buildChartOptions(),
    });
}

function simulateRealtime(summary) {
    const tempElement = document.getElementById("currentTemp");
    const rainElement = document.getElementById("currentRain");
    let tick = 0;

    setInterval(() => {
        tick += 1;
        const tempOffset = Math.sin(tick / 2) * 0.5;
        const rainOffset = Math.cos(tick / 2) * 1.4;
        tempElement.textContent = `${(summary.latestTemperature + tempOffset).toFixed(1)}°C`;
        rainElement.textContent = `${(summary.latestRainfall + rainOffset).toFixed(1)} mm`;
    }, 3000);
}

async function initializeDashboard() {
    try {
        const csvResponse = await fetch("./data/weather_data.csv");
        const csvText = await csvResponse.text();
        const rows = parseCsv(csvText);
        const result = analyzeWeather(rows);

        renderSummary(result.summary);
        renderAlerts(result.alerts);
        renderInsights(result);
        createTemperatureChart(result.data, result.summary.avgTemperature);
        createRainfallChart(result.data, result.summary.avgRainfall);
        createPredictionChart(result);
        simulateRealtime(result.summary);
    } catch (error) {
        alertsContainer.innerHTML = `
            <div class="alert-item high">
                <h4>Data loading failed</h4>
                <p>Run the project with a local server so the CSV file can be loaded.</p>
            </div>
        `;
        console.error(error);
    } finally {
        setTimeout(() => loadingScreen.classList.add("hidden"), 900);
    }
}

window.addEventListener("load", initializeDashboard);
