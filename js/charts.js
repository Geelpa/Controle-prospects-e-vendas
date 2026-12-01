const CHART_COLORS = {
    blue: "#bd6a3e",   // chocolate brown (dataset)
    cyan: "#6d4d2e",   // caramel (dataset)
    emerald: "#26ad14", // brighter to contrast on dark background (used for 'vencemos')
    amber: "#C68642",  // toffee (accent)
    rose: "#a02c18",   // warmer red-brown for contrast (dataset)
    gray: "#8a8f98",   // gray for valid prospects without a sale
    grayDark: "#555b64", // darker gray for invalid prospects
    violet: "#73503C", // brownish-violet for subtle contrast
    slate: "#4A2F2B",  // dark slate brown (borders)
    grid: "#efe6df",   // light beige background/grid
    // UI text colors adjusted for dark background: use light/beige tones for better contrast
    text: "#faf4ec",   // primary light text color for labels and percentages
    muted: "#eeeeee"   // secondary muted text for ticks and helper text
}

// Helpers to compute appropriate label color (white or dark) depending on background color luminance
function hexToRgb(hex) {
    if (!hex) return null
    hex = hex.replace('#', '')
    if (hex.length === 3) {
        hex = hex.split('').map(h => h + h).join('')
    }
    const int = parseInt(hex, 16)
    return { r: (int >> 16) & 255, g: (int >> 8) & 255, b: int & 255 }
}

function rgbaStringToRgb(rgba) {
    const m = rgba.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/)
    if (!m) return null
    return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]) }
}

function getRgbFromColorString(color) {
    if (!color) return null
    if (color.startsWith('#')) return hexToRgb(color)
    if (color.startsWith('rgb')) return rgbaStringToRgb(color)
    return null
}

function getContrastingTextColor(backgroundColor) {
    const rgb = getRgbFromColorString(backgroundColor)
    if (!rgb) return '#ffffff'
    // relative luminance formula
    const srgb = [rgb.r, rgb.g, rgb.b].map(v => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
    })
    const lum = 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2]
    // contrast threshold: if background is dark (lum < 0.5) use white, otherwise use dark brown
    return lum < 0.5 ? '#ffffff' : '#2b1e18'
}

const emptyStatePlugin = {
    id: "emptyState",
    beforeDraw(chart) {
        const hasData = chart.data.datasets.some(dataset =>
            dataset.data.some(value => Number(value) > 0)
        )

        if (hasData) return

        const { ctx, chartArea } = chart

        ctx.save()
        ctx.fillStyle = CHART_COLORS.muted
        ctx.font = "600 14px system-ui, -apple-system, Segoe UI, sans-serif"
        ctx.textAlign = "center"
        ctx.textBaseline = "middle"
        ctx.fillText(
            "Sem dados para o filtro selecionado",
            (chartArea.left + chartArea.right) / 2,
            (chartArea.top + chartArea.bottom) / 2
        )
        ctx.restore()
    }
}

const barValueLabelsPlugin = {
    id: "barValueLabels",
    afterDatasetsDraw(chart) {
        const dataset =
            chart.data.datasets[0]

        if (!dataset || chart.config.type !== "bar") return

        const values =
            dataset.data.map(value => Number(value) || 0)

        const total =
            values.reduce((sum, value) => sum + value, 0)

        if (!total) return

        const meta =
            chart.getDatasetMeta(0)

        const { ctx, chartArea } = chart

        ctx.save()
        ctx.font = "700 12px Inter, system-ui, sans-serif"
        ctx.textBaseline = "middle"

        meta.data.forEach((bar, index) => {
            const value = values[index]
            const percent =
                ((value / total) * 100).toFixed(1)
            const label =
                `${value} (${percent}%)`

            ctx.textAlign = "left"
            ctx.fillStyle = CHART_COLORS.text
            ctx.fillText(
                label,
                bar.x + 8,
                bar.y
            )
        })

        ctx.restore()
    }
}

const stackedBarValueLabelsPlugin = {
    id: "stackedBarValueLabels",
    afterDatasetsDraw(chart) {
        if (chart.config.type !== "bar") return

        const datasets =
            chart.data.datasets || []

        if (datasets.length < 2) return

        const { ctx } = chart

        ctx.save()
        ctx.font = "700 12px Inter, system-ui, sans-serif"
        ctx.textBaseline = "middle"

        const totals =
            chart.data.labels.map((_, index) =>
                datasets.reduce(
                    (sum, dataset) => sum + (Number(dataset.data[index]) || 0),
                    0
                )
            )

        datasets.forEach((dataset, datasetIndex) => {
            const meta =
                chart.getDatasetMeta(datasetIndex)

            meta.data.forEach((bar, index) => {
                const value =
                    Number(dataset.data[index]) || 0

                if (!value) return

                const width =
                    Math.abs(bar.x - bar.base)

                if (width < 32) return

                ctx.textAlign = "center"
                // determine the dataset/bar color to pick a readable label color
                const datasetColor = Array.isArray(dataset.backgroundColor)
                    ? dataset.backgroundColor[index]
                    : dataset.backgroundColor || dataset.borderColor
                ctx.fillStyle = getContrastingTextColor(datasetColor)
                ctx.fillText(
                    value,
                    bar.base + ((bar.x - bar.base) / 2),
                    bar.y
                )
            })
        })

        const lastDataset = datasets[datasets.length - 1];
        const lastMeta = chart.getDatasetMeta(datasets.length - 1);
        // Calcula o total geral para obter porcentagens relativas entre as barras
        const grandTotal = totals.reduce((sum, t) => sum + (Number(t) || 0), 0) || 0;

        // Garante que o meta e os dados da barra existem antes de rodar o loop

        if (lastMeta && lastMeta.data) {
            lastMeta.data.forEach((bar, index) => {
                const total = totals ? totals[index] : null;

                // Se não tiver o total ou se a barra ainda não foi calculada pelo Chart.js, ignora e não quebra
                if (!total || !bar || typeof bar.x === 'undefined' || typeof bar.y === 'undefined') return;

                ctx.textAlign = "left";
                ctx.fillStyle = CHART_COLORS.text;

                // Texto com total e porcentagem relativa ao total geral (sem casas decimais)
                const percent = grandTotal ? Math.round((Number(total) / grandTotal) * 100) : 0;
                const labelText = `${total} (${percent}%)`;

                // Desenha o texto com segurança, posicionando após a borda direita da barra
                ctx.fillText(labelText, bar.x + 8, bar.y);
            });
        }

        ctx.restore()
    }
}

const doughnutValueLabelsPlugin = {
    id: "doughnutValueLabels",
    afterDatasetsDraw(chart) {
        if (chart.config.type !== "doughnut") return

        const dataset =
            chart.data.datasets[0]

        if (!dataset) return

        const values =
            dataset.data.map(value => Number(value) || 0)

        const total =
            values.reduce((sum, value) => sum + value, 0)

        if (!total) return

        const meta =
            chart.getDatasetMeta(0)

        const { ctx } = chart

        ctx.save()
        ctx.font = "700 12px Inter, system-ui, sans-serif"
        ctx.textAlign = "center"
        ctx.textBaseline = "middle"

        meta.data.forEach((arc, index) => {
            const value = values[index]
            const percent =
                ((value / total) * 100).toFixed(1)
            const position =
                arc.tooltipPosition()

            // pick contrasting text color based on arc background color
            const arcColor = Array.isArray(dataset.backgroundColor)
                ? dataset.backgroundColor[index]
                : dataset.backgroundColor
            ctx.fillStyle = getContrastingTextColor(arcColor)

            ctx.fillText(
                `${value} (${percent}%)`,
                position.x,
                position.y
            )
        })

        ctx.restore()
    }
}

const expandedCharts = {}

function getTopEntries(grouped, limit = 10) {
    return Object.entries(grouped)
        .filter(([label]) => label && normalize(label) !== "undefined")
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
}

function getChartEntriesWithExpansion(chartKey, entries, limit, containerId, onToggle) {
    const button = document.getElementById(`${chartKey}ChartShowMore`)
    const container = document.getElementById(containerId)
    const isExpanded = expandedCharts[chartKey] === true

    if (container) {
        const chartHeight = isExpanded
            ? Math.max(320, entries.length * 42 + 90)
            : 320
        container.style.height = `${chartHeight}px`
    }

    if (button) {
        const hasMore = entries.length > limit
        button.classList.toggle("hidden", !hasMore)
        button.textContent = isExpanded
            ? "Ver menos"
            : `Ver mais (${Math.max(entries.length - limit, 0)})`
        button.setAttribute("aria-expanded", String(isExpanded && hasMore))
        button.onclick = () => {
            expandedCharts[chartKey] = !expandedCharts[chartKey]
            onToggle()
        }
    }

    return isExpanded ? entries : entries.slice(0, limit)
}

function wrapLabel(label, maxLength = 24) {
    const words = String(label).split(" ")
    const lines = []
    let currentLine = ""

    words.forEach(word => {
        const nextLine = currentLine
            ? `${currentLine} ${word}`
            : word

        if (nextLine.length > maxLength && currentLine) {
            lines.push(currentLine)
            currentLine = word
        } else {
            currentLine = nextLine
        }
    })

    if (currentLine) {
        lines.push(currentLine)
    }

    return lines
}

function baseOptions() {
    return {
        responsive: true,
        maintainAspectRatio: false,
        animation: {
            duration: 350
        },
        plugins: {
            legend: {
                display: false
            },
            tooltip: {
                backgroundColor: "#1f1a17",
                titleColor: "#ffffff",
                bodyColor: CHART_COLORS.text,
                padding: 12,
                cornerRadius: 6,
                displayColors: false,
                callbacks: {
                    label(context) {
                        return `${context.dataset.label}: ${context.parsed.x ?? context.parsed.y}`
                    }
                }
            }
        }
    }
}

function horizontalBarOptions() {
    return {
        ...baseOptions(),
        indexAxis: "y",
        scales: {
            x: {
                beginAtZero: true,
                suggestedMax: 0,
                ticks: {
                    precision: 0,
                    color: CHART_COLORS.muted
                },
                grid: {
                    color: CHART_COLORS.cyan,
                    drawBorder: false
                },
                border: {
                    display: false
                }
            },
            y: {
                ticks: {
                    autoSkip: false,
                    color: CHART_COLORS.text,
                    font: {
                        size: 12,
                        weight: "600"
                    }
                },
                grid: {
                    display: false
                },
                border: {
                    display: false
                }
            }
        }
    }
}

function createHorizontalBarChart(canvasId, label, entries, color, onSelectEntry) {
    const values =
        entries.map(([_, value]) => value)
    const maxValue =
        Math.max(...values, 0)
    const options =
        horizontalBarOptions()

    options.scales.x.suggestedMax =
        maxValue ? Math.ceil(maxValue * 1.24) : 0

    if (typeof onSelectEntry === "function") {
        options.onClick = (event, elements) => {
            if (!elements.length) return

            const entry =
                entries[elements[0].index]

            if (entry) {
                onSelectEntry(entry[0])
            }
        }

        options.onHover = (event, elements) => {
            event.native.target.style.cursor =
                elements.length ? "pointer" : "default"
        }
    }

    return new Chart(
        document.getElementById(canvasId),
        {
            type: "bar",
            data: {
                labels: entries.map(([itemLabel]) => wrapLabel(itemLabel)),
                datasets: [{
                    label,
                    data: values,
                    backgroundColor: color,
                    barPercentage: 0.72,
                    categoryPercentage: 0.72
                }]
            },
            options,
            plugins: [emptyStatePlugin, barValueLabelsPlugin]
        }
    )
}

function createSplitStatusBarChart(canvasId, entries, onSelectEntry) {
    const maxValue =
        Math.max(...entries.map(entry => entry.total), 0)
    const options =
        horizontalBarOptions()

    options.scales.x.stacked = true
    options.scales.y.stacked = true
    options.scales.x.suggestedMax =
        maxValue ? Math.ceil(maxValue * 1.28) : 0
    options.scales.x.ticks.display = false
    options.scales.x.grid.display = false

    options.plugins.legend = {
        display: true,
        position: "top",
        align: "end",
        labels: {
            color: CHART_COLORS.text,
            usePointStyle: true,
            pointStyle: "circle",
            boxWidth: 8,
            boxHeight: 8,
            padding: 12,
            font: {
                size: 12,
                weight: "600"
            }
        }
    }

    options.plugins.tooltip = {
        ...baseOptions().plugins.tooltip,
        displayColors: true,
        callbacks: {
            title(context) {
                return entries[context[0].dataIndex]?.label || ""
            },
            label(context) {
                const value =
                    Number(context.parsed.x) || 0
                const entry =
                    entries[context.dataIndex]
                const percent =
                    entry?.total
                        ? ((value / entry.total) * 100).toFixed(1)
                        : "0.0"

                return `${context.dataset.label}: ${value} (${percent}%)`
            },
            afterBody(context) {
                const entry =
                    entries[context[0].dataIndex]

                return entry
                    ? [`Total: ${entry.total}`]
                    : []
            }
        }
    }

    if (typeof onSelectEntry === "function") {
        options.onClick = (event, elements) => {
            if (!elements.length) return

            const element =
                elements[0]
            const entry =
                entries[element.index]
            const dataset = ["won", "lost", "noViability"][element.datasetIndex]

            if (entry) {
                onSelectEntry(entry.label, dataset)
            }
        }

        options.onHover = (event, elements) => {
            event.native.target.style.cursor =
                elements.length ? "pointer" : "default"
        }
    }

    return new Chart(
        document.getElementById(canvasId),
        {
            type: "bar",
            data: {
                labels: entries.map(entry => wrapLabel(entry.label)),
                datasets: [
                    {
                        label: "Vencemos",
                        data: entries.map(entry => entry.won),
                        backgroundColor: CHART_COLORS.emerald,
                        barPercentage: 0.64,
                        categoryPercentage: 0.76
                    },
                    {
                        label: "Perdemos",
                        data: entries.map(entry => entry.lost),
                        backgroundColor: CHART_COLORS.rose,
                        barPercentage: 0.64,
                        categoryPercentage: 0.76
                    },
                    {
                        label: "Sem viabilidade",
                        data: entries.map(entry => entry.noViability),
                        backgroundColor: CHART_COLORS.gray,
                        barPercentage: 0.64,
                        categoryPercentage: 0.76
                    }
                ]
            },
            options,
            plugins: [emptyStatePlugin, stackedBarValueLabelsPlugin]
        }
    )
}

function getChartDisplayValue(item, columnName) {
    let key = item[columnName]

    if (columnName === COLUMN_MAP.plano) {
        return resolvePlanDisplayName(key) || "Sem plano"
    }

    if (columnName === COLUMN_MAP.campanha) {
        return key || "Sem campanha"
    }

    if (columnName === COLUMN_MAP.canal) {
        return key || "Sem canal"
    }

    if (columnName === COLUMN_MAP.vendedor) {
        const sellerValue = getSellerValue(item)
        return resolveSellerDisplayName(sellerValue) || sellerValue || "Sem vendedor"
    }

    return key || "Sem registro"
}

function getChannelChartDisplayValue(item) {
    const channel = getChartDisplayValue(item, COLUMN_MAP.canal)
    const normalizedChannel = String(channel)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()

    return ["facebook", "instagram"].includes(normalizedChannel)
        ? "Redes Sociais"
        : channel
}

function isOwnershipTransferChartRow(item) {
    const isOwnershipTransfer = value => String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim() === "troca de titularidade"

    return isOwnershipTransfer(item?.[COLUMN_MAP.canal]) ||
        isOwnershipTransfer(item?.[COLUMN_MAP.campanha])
}

function getChartDedupKey(item) {
    if (typeof isWon === "function" && isWon(item) && typeof getWinDedupKey === "function") {
        return getWinDedupKey(item)
    }

    const candidates = [
        item?.[COLUMN_MAP.id],
        item?.["ID Prospect"],
        item?.["ID do prospect"],
        item?.[COLUMN_MAP.contrato],
        item?.["Contrato Gerado"],
        item?.Contrato,
        item?.["Razão"],
        item?.Razao,
        item?.["Nome do cliente"],
        item?.Cliente,
        item?.[COLUMN_MAP.telefone],
        item?.Telefone,
        item?.Celular,
        getSellerValue(item)
    ]

    const firstTruthy = candidates
        .map(value => normalize(String(value || "")))
        .find(value => value && value !== "undefined" && value !== "null")

    if (firstTruthy) return firstTruthy

    return JSON.stringify({
        status: item?.[COLUMN_MAP.status],
        contrato: item?.[COLUMN_MAP.contrato],
        valor: item?.[COLUMN_MAP.valorContrato],
        vendedor: getSellerValue(item),
        campanha: item?.[COLUMN_MAP.campanha],
        canal: item?.[COLUMN_MAP.canal]
    })
}

function getDeduplicatedChartRows(data) {
    const unique = new Map()

    ;(data || []).forEach(item => {
        if (!item) return

        const key = getChartDedupKey(item)
        if (!unique.has(key)) {
            unique.set(key, item)
        }
    })

    return Array.from(unique.values())
}

function rowsMatchingChartValue(data, columnName, label, rowFilter) {
    return data.filter(item => {
        if (typeof rowFilter === "function" && !rowFilter(item)) {
            return false
        }

        const displayValue = columnName === COLUMN_MAP.canal
            ? getChannelChartDisplayValue(item)
            : getChartDisplayValue(item, columnName)
        return normalize(displayValue) === normalize(label)
    })
}

function openChartRows(title, rows) {
    if (typeof openProspectListForRows === "function") {
        openProspectListForRows(title, rows)
    }
}

function isWonStatus(item) {
    return isWon(item)
}

function isLostStatus(item) {
    return typeof getProspectStatusCategory === "function"
        ? getProspectStatusCategory(item) === "lost"
        : STATUS.lost.includes(normalize(item[COLUMN_MAP.status]))
}

function isNoViabilityStatus(item) {
    return STATUS.noViability.includes(
        normalize(item[COLUMN_MAP.status])
    )
}

function isLossStatus(item) {
    return isLostStatus(item) || isNoViabilityStatus(item)
}

function getSplitStatusEntries(data, columnName) {
    const grouped = {}

    data.forEach(item => {
        if (!isWonStatus(item) && !isLossStatus(item)) return

        const rawLabel = columnName === COLUMN_MAP.canal
            ? getChannelChartDisplayValue(item)
            : getChartDisplayValue(item, columnName)
        const normalizedLabel = normalize(rawLabel)

        if (!normalizedLabel || normalizedLabel === "undefined") return

        if (!grouped[normalizedLabel]) {
            grouped[normalizedLabel] = {
                label: rawLabel,
                won: 0,
                lost: 0,
                noViability: 0,
                total: 0
            }
        }

        if (isWonStatus(item)) {
            grouped[normalizedLabel].won++
        }

        if (isLostStatus(item)) {
            grouped[normalizedLabel].lost++
        }

        if (isNoViabilityStatus(item)) {
            grouped[normalizedLabel].noViability++
        }

        grouped[normalizedLabel].total++
    })

    return Object.values(grouped)
        .sort((a, b) => b.total - a.total)
}

function hasSplitComparisonData(entries) {
    return entries.filter(entry =>
        Number(entry.total) > 0
    ).length >= 2
}

function rowsMatchingChartStatus(data, columnName, label, statusType) {
    return rowsMatchingChartValue(
        data,
        columnName,
        label,
        item => statusType === "won"
            ? isWonStatus(item)
            : statusType === "noViability"
                ? isNoViabilityStatus(item)
                : isLostStatus(item)
    )
}

function getTaxStatusEntries(data, columnName) {
    const grouped = new Map()

    data.forEach(item => {
        const label = getChartDisplayValue(item, columnName) || ""
        const normalizedLabel = normalize(label)
        if (!normalizedLabel || normalizedLabel === "undefined") return

        if (!grouped.has(normalizedLabel)) {
            grouped.set(normalizedLabel, {
                label,
                paid: 0,
                exempt: 0,
                total: 0
            })
        }

        const entry = grouped.get(normalizedLabel)
        if (parseCurrencyNumber(item?.[COLUMN_MAP.taxaAtivacao]) > 0) {
            entry.paid++
        } else {
            entry.exempt++
        }
        entry.total++
    })

    return [...grouped.values()]
        .sort((first, second) =>
            second.total - first.total ||
            first.label.localeCompare(second.label, "pt-BR")
        )
}

function getSellerProspectChartLabel(item) {
    const seller = getProspectSellerValue(item) || getSellerValue(item)
    return resolveSellerDisplayName(seller) || seller || "Sem vendedor"
}

function getSellerChartEntries(activations, nonClosedProspects, invalidProspects) {
    const grouped = new Map()
    getTaxStatusEntries(activations, COLUMN_MAP.vendedor).forEach(entry => {
        grouped.set(normalize(entry.label), {
            ...entry,
            notClosed: 0,
            invalidProspects: 0
        })
    })

    const addProspects = (rows, countKey) => {
        rows.forEach(item => {
            const label = getSellerProspectChartLabel(item)
            const key = normalize(label)
            if (!key || key === "undefined") return

            if (!grouped.has(key)) {
                grouped.set(key, {
                    label,
                    paid: 0,
                    exempt: 0,
                    notClosed: 0,
                    invalidProspects: 0,
                    total: 0
                })
            }

            const entry = grouped.get(key)
            entry[countKey]++
            entry.total++
        })
    }

    addProspects(nonClosedProspects, "notClosed")
    addProspects(invalidProspects, "invalidProspects")

    return [...grouped.values()].sort((first, second) =>
        second.total - first.total ||
        first.label.localeCompare(second.label, "pt-BR")
    )
}

function createTaxStatusBarChart(
    canvasId,
    entries,
    columnName,
    data,
    colors,
    nonClosedProspects = null,
    invalidProspects = null
) {
    const maxTotal = Math.max(...entries.map(entry => entry.total), 0)
    const options = horizontalBarOptions()

    options.scales.x.stacked = true
    options.scales.y.stacked = true
    options.scales.x.suggestedMax = maxTotal ? Math.ceil(maxTotal * 1.28) : 0
    options.scales.x.ticks.display = false
    options.scales.x.grid.display = false
    options.plugins.legend = {
        display: true,
        position: "top",
        align: "end",
        labels: {
            color: CHART_COLORS.text,
            usePointStyle: true,
            pointStyle: "circle",
            boxWidth: 8,
            boxHeight: 8,
            padding: 12,
            font: {
                size: 12,
                weight: "600"
            }
        }
    }
    options.plugins.tooltip = {
        ...baseOptions().plugins.tooltip,
        displayColors: true,
        callbacks: {
            title(context) {
                return entries[context[0].dataIndex]?.label || ""
            },
            label(context) {
                const entry = entries[context.dataIndex]
                const value = Number(context.parsed.x) || 0
                const percent = entry?.total
                    ? ((value / entry.total) * 100).toFixed(1)
                    : "0.0"

                return `${context.dataset.label}: ${value} (${percent}%)`
            },
            afterBody(context) {
                const entry = entries[context[0].dataIndex]
                return entry ? [`Total: ${entry.total}`] : []
            }
        }
    }
    options.onClick = (event, elements) => {
        if (!elements.length) return

        const element = elements[0]
        const entry = entries[element.index]
        if (!entry) return

        const prospectRows = element.datasetIndex === 2
            ? nonClosedProspects
            : element.datasetIndex === 3
                ? invalidProspects
                : null
        if (Array.isArray(prospectRows)) {
            const rows = prospectRows.filter(item =>
                normalize(getSellerProspectChartLabel(item)) === normalize(entry.label)
            )
            const prospectGroup = element.datasetIndex === 2
                ? "Prospects válidos não fechados"
                : "Prospects inválidos"
            openChartRows(`Vendedor: ${entry.label} - ${prospectGroup}`, rows)
            return
        }

        const isPaid = element.datasetIndex === 0
        const rows = rowsMatchingChartValue(
            data,
            columnName,
            entry.label,
            item => (parseCurrencyNumber(item?.[COLUMN_MAP.taxaAtivacao]) > 0) === isPaid
        )
        openChartRows(
            `${columnName === COLUMN_MAP.plano ? "Plano" : "Vendedor"}: ${entry.label} - ${isPaid ? "Taxa paga" : "Taxa isenta"}`,
            rows
        )
    }
    options.onHover = (event, elements) => {
        event.native.target.style.cursor =
            elements.length ? "pointer" : "default"
    }

    const datasets = [
        {
            label: "Taxa paga",
            data: entries.map(entry => entry.paid),
            backgroundColor: colors.paid,
            barPercentage: 0.64,
            categoryPercentage: 0.76
        },
        {
            label: "Taxa isenta",
            data: entries.map(entry => entry.exempt),
            backgroundColor: colors.exempt,
            barPercentage: 0.64,
            categoryPercentage: 0.76
        }
    ]

    if (Array.isArray(nonClosedProspects)) {
        datasets.push({
            label: "Prospects válidos não fechados",
            data: entries.map(entry => entry.notClosed),
            backgroundColor: CHART_COLORS.gray,
            barPercentage: 0.64,
            categoryPercentage: 0.76
        })
    }

    if (Array.isArray(invalidProspects)) {
        datasets.push({
            label: "Prospects inválidos",
            data: entries.map(entry => entry.invalidProspects),
            backgroundColor: CHART_COLORS.grayDark,
            barPercentage: 0.64,
            categoryPercentage: 0.76
        })
    }

    return new Chart(
        document.getElementById(canvasId),
        {
            type: "bar",
            data: {
                labels: entries.map(entry => wrapLabel(entry.label)),
                datasets
            },
            options,
            plugins: [emptyStatePlugin, stackedBarValueLabelsPlugin]
        }
    )
}

function getChartStatusLabel(statusType) {
    if (statusType === "won") return "Vencemos"
    if (statusType === "noViability") return "Sem viabilidade"
    return "Perdemos"
}

function toggleChartCard(cardId, shouldShow) {
    const card =
        document.getElementById(cardId)

    if (!card) return

    card.classList.toggle("hidden", !shouldShow)
}

function hasComparisonData(entries) {
    return entries.filter(([_, value]) =>
        Number(value) > 0
    ).length >= 2
}

function mainDateFiltersSelected() {
    const month =
        document.getElementById("monthFilter")?.value

    const year =
        document.getElementById("yearFilter")?.value

    return month && year && month !== "all" && year !== "all"
}

function getSalesChartState(prefix = "sales") {
    const salesViewFilter =
        document.getElementById(`${prefix}ViewFilter`)

    const weekFilter =
        document.getElementById(
            prefix === "sales" ? "weekFilter" : `${prefix}WeekFilter`
        )

    return {
        view: salesViewFilter?.value || "month",
        period: weekFilter?.value || ""
    }
}

function getWeekStart(date) {
    const startDay = Math.floor((date.getDate() - 1) / 7) * 7 + 1
    return new Date(date.getFullYear(), date.getMonth(), startDay)
}

function getWeekEnd(date) {
    const weekStart = getWeekStart(date)
    const weekEnd = new Date(
        weekStart.getFullYear(),
        weekStart.getMonth(),
        weekStart.getDate() + 6
    )
    const monthEnd = new Date(
        weekStart.getFullYear(),
        weekStart.getMonth() + 1,
        0
    )

    return weekEnd > monthEnd ? monthEnd : weekEnd
}

function getSelectedMonthPeriodKeys(state) {
    const month = document.getElementById("monthFilter")?.value
    const year = document.getElementById("yearFilter")?.value
    const hasMonthAndYear =
        month && year && month !== "all" && year !== "all"
    const keys = []

    if (state.view === "week") {
        if (!state.period) return keys

        const weekStart = parseDateKey(state.period)
        if (
            hasMonthAndYear &&
            (weekStart.getFullYear() !== Number(year) ||
                weekStart.getMonth() !== Number(month) - 1)
        ) return keys

        const weekEnd = getWeekEnd(weekStart)

        for (let day = weekStart.getDate(); day <= weekEnd.getDate(); day++) {
            keys.push(formatDateKey(new Date(
                weekStart.getFullYear(),
                weekStart.getMonth(),
                day
            )))
        }
        return keys
    }

    if (state.view !== "month" || !hasMonthAndYear) return keys

    const today = new Date()
    const monthNumber = Number(month)
    const yearNumber = Number(year)
    const isCurrentMonth =
        monthNumber === today.getMonth() + 1 &&
        yearNumber === today.getFullYear()
    const lastDay = Math.min(
        new Date(yearNumber, monthNumber, 0).getDate(),
        isCurrentMonth ? today.getDate() : Infinity
    )

    for (let day = 1; day <= lastDay; day++) {
        const date = new Date(yearNumber, monthNumber - 1, day)
        keys.push(formatDateKey(date))
    }

    return keys
}

function formatDateKey(date) {
    const day =
        String(date.getDate())
            .padStart(2, "0")

    const month =
        String(date.getMonth() + 1)
            .padStart(2, "0")

    const year =
        date.getFullYear()

    return `${year}-${month}-${day}`
}

function parseDateKey(key) {
    const [year, month, day] =
        key.split("-").map(Number)

    return new Date(year, month - 1, day)
}

function isWithinSelectedMonthRange(date) {
    const month = document.getElementById("monthFilter")?.value
    const year = document.getElementById("yearFilter")?.value
    if (!month || !year || month === "all" || year === "all") return true
    if (
        date.getMonth() + 1 !== Number(month) ||
        date.getFullYear() !== Number(year)
    ) return false

    const today = new Date()
    return date.getFullYear() !== today.getFullYear() ||
        date.getMonth() !== today.getMonth() ||
        date.getDate() <= today.getDate()
}

function getSalesDateKey(date, state = getSalesChartState()) {
    if (!isWithinSelectedMonthRange(date)) return null

    if (state.view === "month") {
        const selectedMonth = document.getElementById("monthFilter")?.value
        const selectedYear = document.getElementById("yearFilter")?.value
        if (
            selectedMonth &&
            selectedYear &&
            selectedMonth !== "all" &&
            selectedYear !== "all"
        ) {
            return formatDateKey(date)
        }

        const monthKey =
            String(date.getMonth() + 1)
                .padStart(2, "0")

        return `${date.getFullYear()}-${monthKey}`
    }

    if (state.view === "week") {
        if (state.period !== formatDateKey(getWeekStart(date))) {
            return null
        }

        return formatDateKey(date)
    }

    return formatDateKey(date)
}

function sortSalesDateKeys(first, second) {
    if (first === "sem-data") return second === "sem-data" ? 0 : 1
    if (second === "sem-data") return -1

    if (first.length === 7 && second.length === 7) {
        return first.localeCompare(second)
    }

    return parseDateKey(first) - parseDateKey(second)
}

function formatSalesDateLabel(key, state = getSalesChartState()) {
    if (key === "sem-data") return "Sem data"

    if (key.length === 7) {
        const [year, month] = key.split("-")

        return `${MONTH_MAP[Number(month)]}/${year}`
    }

    const [year, month, day] = key.split("-")
    return `${day}/${month}/${year}`
}

function getChartDateTime(item, isWonRow = false) {
    const dateColumns = isWonRow
        ? [
            COLUMN_MAP.dataAtivacao,
            "Data ativação",
            "Data de ativação",
            "Data ativacao",
            "Data de ativacao",
            "Data Ativação",
            "Data Ativacao"
        ]
        : [
            COLUMN_MAP.data,
            "Data do cadastro",
            "Data cadastro"
        ]

    for (const column of dateColumns) {
        const value = getField(item, column)
        if (value == null || String(value).trim() === "") continue

        const parsedDate = parseDate(value)
        if (!parsedDate) continue

        const date = new Date(parsedDate)
        if (value instanceof Date) return date

        const timeMatch = String(value).match(
            /(?:T|\s)(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i
        )
        if (!timeMatch) return date

        let hour = Number(timeMatch[1])
        const minute = Number(timeMatch[2])
        const second = Number(timeMatch[3] || 0)
        const meridiem = timeMatch[4]?.toUpperCase()

        if (meridiem) {
            if (hour < 1 || hour > 12) return date
            hour = hour % 12 + (meridiem === "PM" ? 12 : 0)
        }
        if (hour > 23 || minute > 59 || second > 59) return date

        date.setHours(hour, minute, second, 0)
        return date
    }

    return isWonRow ? getChartDateTime(item) : null
}

function createChannelsChart(data) {

    destroyChart(channelsChart)

    const uniqueData = getDeduplicatedChartRows(data)

    const filteredData = getAcquisitionRankingRows(uniqueData)
        .filter(item => !isOwnershipTransferChartRow(item))

    const allEntries =
        getSplitStatusEntries(filteredData, COLUMN_MAP.canal)

    if (!hasSplitComparisonData(allEntries)) {
        toggleChartCard("channelsChartCard", false)
        return
    }

    toggleChartCard("channelsChartCard", true)

    const entries = getChartEntriesWithExpansion(
        "channels",
        allEntries,
        8,
        "channelsChartContainer",
        () => createChannelsChart(data)
    )

    channelsChart = createSplitStatusBarChart(
        "channelsChart",
        entries,
        (label, statusType) => openChartRows(
            `Canal: ${label} - ${getChartStatusLabel(statusType)}`,
            rowsMatchingChartStatus(filteredData, COLUMN_MAP.canal, label, statusType)
        )
    )
    channelsChart.summaryEntries = allEntries
}

function createCampaignsChart(data) {

    destroyChart(campaignsChart)

    const uniqueData = getCampaignRankingRows(getDeduplicatedChartRows(data))
        .filter(item => !isOwnershipTransferChartRow(item))
    const allEntries =
        getSplitStatusEntries(uniqueData, COLUMN_MAP.campanha)

    if (!hasSplitComparisonData(allEntries)) {
        toggleChartCard("campaignsChartCard", false)
        return
    }

    toggleChartCard("campaignsChartCard", true)

    const entries = getChartEntriesWithExpansion(
        "campaigns",
        allEntries,
        8,
        "campaignsChartContainer",
        () => createCampaignsChart(data)
    )

    campaignsChart = createSplitStatusBarChart(
        "campaignsChart",
        entries,
        (label, statusType) => openChartRows(
            `Campanha: ${label} - ${getChartStatusLabel(statusType)}`,
            rowsMatchingChartStatus(uniqueData, COLUMN_MAP.campanha, label, statusType)
        )
    )
    campaignsChart.summaryEntries = allEntries
}

function createLossReasonsChart(data) {

    destroyChart(treatedLossReasonsChart)
    destroyChart(invalidLossReasonsChart)

    const lossRows = getDeduplicatedChartRows(data).filter(isGeneralLossProspect)
    const treatedLossRows = lossRows.filter(isTreatedLossProspect)
    const invalidLossRows = lossRows.filter(item => !isValidProspect(item))

    treatedLossReasonsChart = createLossReasonChart(
        "treatedLossReasons",
        "Perdemos tratados",
        treatedLossRows,
        CHART_COLORS.rose,
        data
    )
    invalidLossReasonsChart = createLossReasonChart(
        "invalidLossReasons",
        "Perdemos inválidos",
        invalidLossRows,
        CHART_COLORS.grayDark,
        data
    )
}

function createLossReasonChart(chartKey, chartLabel, rows, color, sourceData) {
    const grouped = Object.create(null)
    rows.forEach(item => {
        const reason = getLossReason(item)
        grouped[reason] = (grouped[reason] || 0) + 1
    })
    const allEntries = getTopEntries(grouped, Infinity)
    const cardId = `${chartKey}ChartCard`

    toggleChartCard(cardId, allEntries.length > 0)
    if (!allEntries.length) return null

    const entries = getChartEntriesWithExpansion(
        chartKey,
        allEntries,
        8,
        `${chartKey}ChartContainer`,
        () => createLossReasonsChart(sourceData)
    )

    const chart = createHorizontalBarChart(
        `${chartKey}Chart`,
        chartLabel,
        entries,
        color,
        label => openChartRows(
            `${chartLabel}: ${label}`,
            rows.filter(item =>
                normalize(getLossReason(item)) === normalize(label)
            )
        )
    )
    chart.summaryEntries = allEntries
    return chart
}

function getLossReason(item) {
    const reason = String(item?.[COLUMN_MAP.motivoPerda] ?? "").trim()
    return reason || String(item?.[COLUMN_MAP.descricao] ?? "").trim()
}

function createLegacySalesPerDayChart(data) {

    destroyChart(salesPerDayChart)

    if (!mainDateFiltersSelected()) {
        toggleChartCard("salesPerDayChartCard", false)
        return
    }

    const wonOnly = data.filter(item => isWon(item))

    const grouped = {}

    wonOnly.forEach(item => {

        const parsedDate =
            extractActivationDate(item)

        if (!parsedDate) return

        const key =
            getSalesDateKey(parsedDate)

        if (!key) return

        grouped[key] =
            (grouped[key] || 0) + 1
    })

    const sortedEntries =
        Object.entries(grouped)
            .sort((a, b) => sortSalesDateKeys(a[0], b[0]))

    if (!hasComparisonData(sortedEntries)) {
        toggleChartCard("salesPerDayChartCard", false)
        return
    }

    toggleChartCard("salesPerDayChartCard", true)

    const labels =
        sortedEntries.map(([date]) => formatSalesDateLabel(date))

    const values =
        sortedEntries.map(([_, value]) => value)

    salesPerDayChart = new Chart(
        document.getElementById("salesPerDayChart"),
        {
            type: "line",

            data: {
                labels,

                datasets: [{
                    label: "Ativações",
                    data: values,
                    tension: 0.35,
                    fill: true,
                    borderColor: CHART_COLORS.emerald,
                    backgroundColor: "rgba(5, 150, 105, 0.14)",
                    pointBackgroundColor: "#ffffff",
                    pointBorderColor: CHART_COLORS.emerald,
                    pointBorderWidth: 2,
                    pointRadius: 4,
                    pointHoverRadius: 6,
                    borderWidth: 3
                }]
            },

            options: {
                ...baseOptions(),
                onClick(event, elements) {
                    if (!elements.length) return

                    const key =
                        sortedEntries[elements[0].index]?.[0]

                    if (!key) return

                    const rows = wonOnly.filter(item => {
                        const parsedDate =
                            extractActivationDate(item)

                        return parsedDate && getSalesDateKey(parsedDate) === key
                    })

                    openChartRows(
                        `Ativações em ${formatSalesDateLabel(key)}`,
                        rows
                    )
                },
                onHover(event, elements) {
                    event.native.target.style.cursor =
                        elements.length ? "pointer" : "default"
                },

                plugins: {
                    ...baseOptions().plugins,
                    tooltip: {
                        ...baseOptions().plugins.tooltip,
                        callbacks: {
                            label(context) {
                                return `Ativações: ${context.parsed.y}`
                            }
                        }
                    }
                },

                scales: {
                    x: {
                        ticks: {
                            color: CHART_COLORS.muted,
                            maxRotation: 0,
                            autoSkip: true,
                            maxTicksLimit: 7
                        },
                        grid: {
                            display: false
                        },
                        border: {
                            display: false
                        }
                    },

                    y: {
                        beginAtZero: true,
                        ticks: {
                            precision: 0,
                            color: CHART_COLORS.muted
                        },
                        grid: {
                            color: CHART_COLORS.grid,
                            drawBorder: false
                        },
                        border: {
                            display: false
                        }
                    }
                }
            },
            plugins: [emptyStatePlugin, doughnutValueLabelsPlugin]
        }
    )
}

function createLegacyLossesPerDayChart(data) {

    destroyChart(lossesPerDayChart)

    const chartState = getSalesChartState("losses")

    if (!mainDateFiltersSelected()) {
        toggleChartCard("lossesPerDayChartCard", false)
        return
    }

    const lossRows = data.filter(item => isLossStatus(item))
    const grouped = {}

    lossRows.forEach(item => {
        const parsedDate = extractRegistrationDate(item)

        if (!parsedDate) return

        const key = getSalesDateKey(parsedDate, chartState)

        if (!key) return

        if (!grouped[key]) {
            grouped[key] = {
                lost: 0,
                noViability: 0
            }
        }

        if (isNoViabilityStatus(item)) {
            grouped[key].noViability++
        } else {
            grouped[key].lost++
        }
    })

    const sortedEntries = Object.entries(grouped)
        .sort((a, b) => sortSalesDateKeys(a[0], b[0]))

    if (sortedEntries.length < 2) {
        toggleChartCard("lossesPerDayChartCard", false)
        return
    }

    toggleChartCard("lossesPerDayChartCard", true)

    const labels = sortedEntries.map(([date]) => formatSalesDateLabel(date, chartState))

    lossesPerDayChart = new Chart(
        document.getElementById("lossesPerDayChart"),
        {
            type: "line",
            data: {
                labels,
                datasets: [
                    {
                        label: "Perdemos",
                        data: sortedEntries.map(([_, values]) => values.lost),
                        tension: 0.35,
                        fill: false,
                        borderColor: CHART_COLORS.rose,
                        backgroundColor: CHART_COLORS.rose,
                        pointBackgroundColor: CHART_COLORS.rose,
                        pointBorderColor: CHART_COLORS.rose,
                        pointRadius: 4,
                        pointHoverRadius: 6,
                        borderWidth: 3
                    },
                    {
                        label: "Sem viabilidade",
                        data: sortedEntries.map(([_, values]) => values.noViability),
                        tension: 0.35,
                        fill: false,
                        borderColor: CHART_COLORS.gray,
                        backgroundColor: CHART_COLORS.gray,
                        pointBackgroundColor: CHART_COLORS.gray,
                        pointBorderColor: CHART_COLORS.gray,
                        pointRadius: 4,
                        pointHoverRadius: 6,
                        borderWidth: 3
                    }
                ]
            },
            options: {
                ...baseOptions(),
                onClick(event, elements) {
                    if (!elements.length) return

                    const key = sortedEntries[elements[0].index]?.[0]

                    if (!key) return

                    const rows = lossRows.filter(item => {
                        const parsedDate = extractRegistrationDate(item)
                        return parsedDate && getSalesDateKey(parsedDate, chartState) === key
                    })

                    openChartRows(
                        `Perdas em ${formatSalesDateLabel(key, chartState)}`,
                        rows
                    )
                },
                onHover(event, elements) {
                    event.native.target.style.cursor =
                        elements.length ? "pointer" : "default"
                },
                plugins: {
                    ...baseOptions().plugins,
                    legend: {
                        display: true,
                        position: "top",
                        align: "end",
                        labels: {
                            color: CHART_COLORS.text,
                            usePointStyle: true,
                            pointStyle: "circle",
                            boxWidth: 8,
                            boxHeight: 8,
                            padding: 12,
                            font: {
                                size: 12,
                                weight: "600"
                            }
                        }
                    },
                    tooltip: {
                        ...baseOptions().plugins.tooltip,
                        callbacks: {
                            label(context) {
                                return `${context.dataset.label}: ${context.parsed.y}`
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        ticks: {
                            color: CHART_COLORS.muted,
                            maxRotation: 0,
                            autoSkip: true,
                            maxTicksLimit: 7
                        },
                        grid: {
                            display: false
                        },
                        border: {
                            display: false
                        }
                    },
                    y: {
                        beginAtZero: true,
                        ticks: {
                            precision: 0,
                            color: CHART_COLORS.muted
                        },
                        grid: {
                            color: CHART_COLORS.grid,
                            drawBorder: false
                        },
                        border: {
                            display: false
                        }
                    }
                }
            },
            plugins: [emptyStatePlugin]
        }
    )
}

function createSalesPerDayChart(data, prospectRows = [], metrics = currentDashboardMetrics) {

    destroyChart(salesPerDayChart)

    const chartState = getSalesChartState()

    const uniqueData = []
    const uniqueKeys = new Set()

    data.forEach(item => {
        const isWonRow = isWon(item)
        if (isWonRow) {
            const uniqueKey = `won:${getWinDedupKey(item)}`
            if (uniqueKeys.has(uniqueKey)) return

            uniqueKeys.add(uniqueKey)
            uniqueData.push(item)
            return
        }

        const status = normalize(item?.[COLUMN_MAP.status])
        const statusKey = isNoViabilityStatus(item)
                ? "noViability"
                : isLostStatus(item)
                    ? "lost"
                    : status
        const uniqueKey = `${statusKey}:${getChartDedupKey(item)}`

        if (uniqueKeys.has(uniqueKey)) return

        uniqueKeys.add(uniqueKey)
        uniqueData.push(item)
    })
    const grouped = {}
    const rowsByPeriod = {}
    const rowKeysByPeriod = {}

    getSelectedMonthPeriodKeys(chartState).forEach(key => {
        grouped[key] = {
            prospects: 0,
            won: 0,
            lost: 0
        }
        rowsByPeriod[key] = []
        rowKeysByPeriod[key] = new Set()
    })

    const addRowToPeriod = (key, item) => {
        if (!rowsByPeriod[key]) {
            rowsByPeriod[key] = []
            rowKeysByPeriod[key] = new Set()
        }

        const rowKey = getChartDedupKey(item)
        if (rowKeysByPeriod[key].has(rowKey)) return

        rowKeysByPeriod[key].add(rowKey)
        rowsByPeriod[key].push(item)
    }

    const uniqueProspects = metrics?.prospects || getDeduplicatedChartRows(prospectRows)

    uniqueProspects.forEach(item => {
        const parsedDate = getChartDateTime(item)
        if (!parsedDate) return

        const key = getSalesDateKey(parsedDate, chartState)
        if (!key) return

        if (!grouped[key]) {
            grouped[key] = {
                prospects: 0,
                won: 0,
                lost: 0
            }
            rowsByPeriod[key] = []
            rowKeysByPeriod[key] = new Set()
        }

        grouped[key].prospects++
        addRowToPeriod(key, item)
    })

    uniqueData.forEach(item => {
        const isWonRow = isWon(item)
        const isLostRow = isLossStatus(item)

        if (!isWonRow && !isLostRow) return

        const parsedDate = getChartDateTime(item, isWonRow)

        const key = parsedDate
            ? getSalesDateKey(parsedDate, chartState)
            : isWonRow
                ? "sem-data"
                : null
        if (!key) return

        if (!grouped[key]) {
            grouped[key] = {
                prospects: 0,
                won: 0,
                lost: 0
            }
            rowsByPeriod[key] = []
            rowKeysByPeriod[key] = new Set()
        }

        if (isWonRow) {
            grouped[key].won++
        } else if (!isNoViabilityStatus(item)) {
            grouped[key].lost++
        }

        addRowToPeriod(key, item)
    })

    const sortedEntries = Object.entries(grouped)
        .sort((a, b) => sortSalesDateKeys(a[0], b[0]))

    if (!sortedEntries.length) {
        toggleChartCard("salesPerDayChartCard", false)
        return
    }

    toggleChartCard("salesPerDayChartCard", true)

    const labels = sortedEntries.map(([date]) =>
        formatSalesDateLabel(date, chartState)
    )

    salesPerDayChart = new Chart(
        document.getElementById("salesPerDayChart"),
        {
            type: "line",
            data: {
                labels,
                datasets: [
                    {
                        label: "Prospectados",
                        data: sortedEntries.map(([_, values]) => values.prospects),
                        tension: 0.35,
                        fill: false,
                        borderColor: CHART_COLORS.blue,
                        backgroundColor: CHART_COLORS.blue,
                        pointBackgroundColor: CHART_COLORS.blue,
                        pointBorderColor: CHART_COLORS.blue,
                        pointRadius: 4,
                        pointHoverRadius: 6,
                        borderWidth: 3
                    },
                    {
                        label: "Vencemos",
                        data: sortedEntries.map(([_, values]) => values.won),
                        tension: 0.35,
                        fill: false,
                        borderColor: CHART_COLORS.emerald,
                        backgroundColor: CHART_COLORS.emerald,
                        pointBackgroundColor: CHART_COLORS.emerald,
                        pointBorderColor: CHART_COLORS.emerald,
                        pointRadius: 4,
                        pointHoverRadius: 6,
                        borderWidth: 3
                    },
                    {
                        label: "Perdemos",
                        data: sortedEntries.map(([_, values]) => values.lost),
                        tension: 0.35,
                        fill: false,
                        borderColor: CHART_COLORS.rose,
                        backgroundColor: CHART_COLORS.rose,
                        pointBackgroundColor: CHART_COLORS.rose,
                        pointBorderColor: CHART_COLORS.rose,
                        pointRadius: 4,
                        pointHoverRadius: 6,
                        borderWidth: 3
                    }
                ]
            },
            options: {
                ...baseOptions(),
                onClick(event, elements) {
                    if (!elements.length) return

                    const key = sortedEntries[elements[0].index]?.[0]
                    if (!key) return

                    openChartRows(
                        `Resultados em ${formatSalesDateLabel(key, chartState)}`,
                        rowsByPeriod[key] || []
                    )
                },
                onHover(event, elements) {
                    event.native.target.style.cursor =
                        elements.length ? "pointer" : "default"
                },
                plugins: {
                    ...baseOptions().plugins,
                    legend: {
                        display: true,
                        position: "top",
                        align: "end",
                        labels: {
                            color: CHART_COLORS.text,
                            usePointStyle: true,
                            pointStyle: "circle",
                            boxWidth: 8,
                            boxHeight: 8,
                            padding: 12,
                            font: {
                                size: 12,
                                weight: "600"
                            }
                        }
                    },
                    tooltip: {
                        ...baseOptions().plugins.tooltip,
                        callbacks: {
                            label(context) {
                                return `${context.dataset.label}: ${context.parsed.y}`
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        ticks: {
                            color: CHART_COLORS.muted,
                            maxRotation: 0,
                            autoSkip: true,
                            maxTicksLimit: 7
                        },
                        grid: { display: false },
                        border: { display: false }
                    },
                    y: {
                        beginAtZero: true,
                        ticks: {
                            precision: 0,
                            color: CHART_COLORS.muted
                        },
                        grid: {
                            color: CHART_COLORS.grid,
                            drawBorder: false
                        },
                        border: { display: false }
                    }
                }
            },
            plugins: [emptyStatePlugin]
        }
    )
}

function createSellersChart(data, prospects = []) {

    destroyChart(sellersChart)

    const card =
        document.getElementById("sellersChartCard")

    const sellerFilter =
        document.getElementById("sellerFilter")

    if (sellerFilter && sellerFilter.value !== "all") {
        if (card) {
            card.classList.add("hidden")
        }

        return
    }

    if (card) {
        card.classList.remove("hidden")
    }

    const taxEligibleRows = data.filter(item => isWon(item))
    const nonClosedProspects = (prospects || []).filter(item =>
        !isWon(item) && isValidProspect(item)
    )
    const invalidProspects = (prospects || []).filter(item =>
        !isWon(item) && !isValidProspect(item)
    )
    const allEntries = getSellerChartEntries(
        taxEligibleRows,
        nonClosedProspects,
        invalidProspects
    )

    if (!allEntries.length) {
        toggleChartCard("sellersChartCard", false)
        return
    }

    toggleChartCard("sellersChartCard", true)

    const entries = getChartEntriesWithExpansion(
        "sellers",
        allEntries,
        8,
        "sellersChartContainer",
        () => createSellersChart(data, prospects)
    )

    sellersChart = createTaxStatusBarChart(
        "sellersChart",
        entries,
        COLUMN_MAP.vendedor,
        taxEligibleRows,
        {
            paid: "#4ADE80",
            exempt: "#166534"
        },
        nonClosedProspects,
        invalidProspects
    )
    sellersChart.summaryEntries = allEntries
}

function createInstallationChart(data) {

    destroyChart(installationChart)

    const wonOnly = data.filter(item => isWon(item))
    const installationLabels = ["Taxa paga", "Taxa isenta"]

    let paid = 0
    let free = 0

    wonOnly.forEach(item => {

        if (parseCurrencyNumber(item[COLUMN_MAP.taxaAtivacao]) > 0) {
            paid++;
        } else {
            free++;
        }
    })

    if (!wonOnly.length) {
        toggleChartCard("installationChartCard", false)
        return
    }

    toggleChartCard("installationChartCard", true)

    installationChart = new Chart(
        document.getElementById("installationChart"),
        {
            type: "doughnut",

            data: {
                labels: installationLabels,

                datasets: [{
                    data: [paid, free],
                    backgroundColor: [
                        CHART_COLORS.emerald,
                        CHART_COLORS.amber,
                    ],
                    borderColor: "#ffffff",
                    borderWidth: 4,
                    hoverOffset: 6
                }]
            },

            options: {
                ...baseOptions(),
                cutout: "68%",
                onClick(event, elements) {
                    if (!elements.length) return

                    const index = elements[0].index

                    const rows = wonOnly.filter(item => {
                        const hasTax = parseCurrencyNumber(item[COLUMN_MAP.taxaAtivacao]) > 0
                        return index === 0 ? hasTax : !hasTax
                    })

                    // Abre o modal passando explicitamente para esconder o campo de motivo
                    if (typeof openProspectListForRows === "function") {
                        openProspectListForRows(
                            index === 0 ? "Taxa paga" : "Taxa isenta",
                            rows,
                            { hiddenColumns: [COLUMN_MAP.motivoPerda, "Motivo", "Motivo de Perda"] }
                        )
                    } else {
                        openChartRows(
                            index === 0 ? "Taxa paga" : "Taxa isenta",
                            rows
                        )
                    }
                },

                onHover(event, elements) {
                    event.native.target.style.cursor =
                        elements.length ? "pointer" : "default"
                },
                plugins: {
                    ...baseOptions().plugins,
                    legend: {
                        display: true,
                        position: "bottom",
                        labels: {
                            color: CHART_COLORS.text,
                            usePointStyle: true,
                            pointStyle: "circle",
                            padding: 18,
                            generateLabels(chart) {
                                const generatedLabels =
                                    Chart.defaults.plugins.legend.labels.generateLabels(chart)
                                const total = paid + free

                                return generatedLabels.map((label, index) => {
                                    const value = index === 0 ? paid : free
                                    const percent = total
                                        ? ((value / total) * 100).toFixed(1)
                                        : "0.0"

                                    return {
                                        ...label,
                                        text: `${chart.data.labels[index] || installationLabels[index]}: ${value} (${percent}%)`
                                    }
                                })
                            },
                            font: {
                                size: 12,
                                weight: "600"
                            }
                        }
                    },
                    tooltip: {
                        ...baseOptions().plugins.tooltip,
                        callbacks: {
                            label(context) {
                                const total = context.dataset.data.reduce(
                                    (sum, value) => sum + value,
                                    0
                                )
                                const value = context.parsed
                                const label = context.label ||
                                    context.chart.data.labels[context.dataIndex] ||
                                    installationLabels[context.dataIndex]
                                const percent = total
                                    ? ((value / total) * 100).toFixed(1)
                                    : "0.0"

                                return `${label}: ${value} (${percent}%)`
                            }
                        }
                    }
                }
            },
            plugins: [emptyStatePlugin]
        }
    )
}

function createPlansChart(data) {

    destroyChart(plansChart)

    const card =
        document.getElementById("plansChartCard")

    const wonOnly = data
        .filter(item => isWon(item))
        .filter(item => !isExcludedRankingPlan(getChartDisplayValue(item, COLUMN_MAP.plano)))

    const wonWithPlan = wonOnly
        .filter(item => {
        const planId = item[COLUMN_MAP.plano]

        return String(planId || "").trim() !== ""
    })

    if (!wonWithPlan.length) {
        if (card) {
            card.classList.add("hidden")
        }

        return
    }

    if (card) {
        card.classList.remove("hidden")
    }

    const allEntries = getTaxStatusEntries(wonWithPlan, COLUMN_MAP.plano)

    const entries = getChartEntriesWithExpansion(
        "plans",
        allEntries,
        10,
        "plansChartContainer",
        () => createPlansChart(data)
    )

    plansChart = createTaxStatusBarChart(
        "plansChart",
        entries,
        COLUMN_MAP.plano,
        wonWithPlan,
        {
            paid: "#4ADE80",
            exempt: "#166534"
        }
    )
    plansChart.summaryEntries = allEntries
}
