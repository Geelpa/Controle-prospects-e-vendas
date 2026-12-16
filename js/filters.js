const globalSearchTextCache = new WeakMap()
let cachedGlobalSearchQuery = null
let normalizedGlobalSearchQuery = ""
let globalSearchFilterTimeout = null
const dashboardFilterCache = new Map()
let dashboardFilterTimer = null

function populateFilters(data) {
    populateMonthFilter(data)
    populateYearFilter(data)
    populateSellerFilter(data)
}

function matchesGlobalSearch(item, query) {
    const queryText = String(query || "")
    if (queryText !== cachedGlobalSearchQuery) {
        cachedGlobalSearchQuery = queryText
        normalizedGlobalSearchQuery = normalize(queryText)
    }

    const normalizedQuery = normalizedGlobalSearchQuery
    if (!normalizedQuery || normalizedQuery === "todos") return true

    let searchText = item && typeof item === "object"
        ? globalSearchTextCache.get(item)
        : undefined

    if (searchText === undefined) {
        searchText = Object.entries(item || {})
            .map(([key, value]) => normalize(`${key} ${value}`))
            .join("\u0000")
        if (item && typeof item === "object") {
            globalSearchTextCache.set(item, searchText)
        }
    }

    return searchText.includes(normalizedQuery)
}

function scheduleGlobalSearchFilter() {
    if (globalSearchFilterTimeout !== null) {
        clearTimeout(globalSearchFilterTimeout)
    }

    globalSearchFilterTimeout = setTimeout(() => {
        globalSearchFilterTimeout = null
        applyFilters()
    }, 120)
}

function scheduleDashboardFilter() {
    if (dashboardFilterTimer !== null) clearTimeout(dashboardFilterTimer)
    dashboardFilterTimer = setTimeout(() => {
        dashboardFilterTimer = null
        applyFilters()
    }, 80)
}

function getProspectSellerDisplayName(item) {
    const seller = getProspectSellerValue(item) || getSellerValue(item)
    return resolveSellerDisplayName(seller) || seller
}

function populateSellerFilter(data, selectedMonth, selectedYear, preserveSelection = false) {
    const select = document.getElementById("sellerFilter")
    if (!select) return

    const previousSelection = preserveSelection ? select.value : "all"
    const month = selectedMonth ?? document.getElementById("monthFilter")?.value ?? "all"
    const year = selectedYear ?? document.getElementById("yearFilter")?.value ?? "all"
    select.innerHTML = '<option value="all">Todos</option>'

    const salesBySeller = new Map()
    const wonRows = getUniqueWonRows((data || []).filter(isWon))

    wonRows.forEach(item => {
        const activationDate = extractActivationDate(item)
        if (month !== "all" && (!activationDate || activationDate.getMonth() + 1 !== Number(month))) return
        if (year !== "all" && (!activationDate || activationDate.getFullYear() !== Number(year))) return

        const rawSeller = getContractSellerValue(item) || getSellerValue(item)
        const sellerLabel = resolveSellerDisplayName(rawSeller) || rawSeller
        if (!sellerLabel) return

        const sellerKey = normalize(sellerLabel)
        const existing = salesBySeller.get(sellerKey)
        salesBySeller.set(sellerKey, {
            label: existing?.label || sellerLabel,
            count: (existing?.count || 0) + 1
        })
    })

    ;(data || []).forEach(item => {
        const sellerLabel = getProspectSellerDisplayName(item)
        if (!sellerLabel) return

        const registrationDate = extractRegistrationDate(item)
        if (month !== "all" && (!registrationDate || registrationDate.getMonth() + 1 !== Number(month))) return
        if (year !== "all" && (!registrationDate || registrationDate.getFullYear() !== Number(year))) return

        const sellerKey = normalize(sellerLabel)
        if (!sellerKey || salesBySeller.has(sellerKey)) return

        salesBySeller.set(sellerKey, { label: sellerLabel, count: 0 })
    })

    Array.from(salesBySeller.values())
        .sort((first, second) => second.count - first.count || first.label.localeCompare(second.label, "pt-BR"))
        .forEach(({ label }) => {
            const option = document.createElement("option")
            option.value = label
            option.textContent = label
            select.appendChild(option)
        })

    select.value = Array.from(select.options).some(option => option.value === previousSelection)
        ? previousSelection
        : "all"
}

function populateMonthFilter(data) {
    const monthFilters = [
        document.getElementById("monthFilter"),
        document.getElementById("goalMonthFilter")
    ].filter(Boolean)
    const months = Array.from({ length: 12 }, (_, index) => index + 1)

    monthFilters.forEach(monthFilter => {
        monthFilter.innerHTML = `<option value="all">Todos</option>`

        months.forEach(month => {
            const option = document.createElement("option")
            option.value = month
            option.textContent = MONTH_MAP[month]
            monthFilter.appendChild(option)
        })
    })

    const latestDate = (data || [])
        .map(item => getBusinessDateForRow(item))
        .filter(Boolean)
        .reduce((latest, date) => !latest || date > latest ? date : latest, null)
    const currentMonth = latestDate
        ? latestDate.getMonth() + 1
        : new Date().getMonth() + 1
    monthFilters.forEach(monthFilter => {
        monthFilter.value = String(currentMonth)
    })
}

function populateYearFilter(data) {

    const yearFilter =
        document.getElementById("yearFilter")

    yearFilter.innerHTML =
        `<option value="all">Todos</option>`

    const years = [

        ...new Set(

            data
                .map(item => {

                    const parsedDate =
                        getBusinessDateForRow(item)

                    // IGNORA DATAS INVÁLIDAS
                    if (!parsedDate) return null

                    return parsedDate.getFullYear()
                })

                .filter(Boolean)
        )

    ].sort((a, b) => b - a)

    years.forEach(year => {

        const option =
            document.createElement("option")

        option.value = year
        option.textContent = year

        yearFilter.appendChild(option)
    })

    yearFilter.value = years.length ? String(years[0]) : "all"
}

function applyFilters() {
    if (globalSearchFilterTimeout !== null) {
        clearTimeout(globalSearchFilterTimeout)
        globalSearchFilterTimeout = null
    }

    const month =
        document.getElementById("monthFilter").value

    const year =
        document.getElementById("yearFilter").value
    populateSellerFilter(rawData, month, year, true)
    const seller = document.getElementById("sellerFilter").value
    const globalSearch =
        document.getElementById("globalSearch")?.value || ""
    const normalizedSearch = normalize(globalSearch)
    const searchFilteredData = normalizedSearch && normalizedSearch !== "todos"
        ? rawData.filter(item => matchesGlobalSearch(item, normalizedSearch))
        : rawData

    const filterCacheKey = JSON.stringify([month, year, seller, normalizedSearch])
    const cachedFilter = dashboardFilterCache.get(filterCacheKey)
    if (cachedFilter) {
        dashboardFilterCache.delete(filterCacheKey)
        dashboardFilterCache.set(filterCacheKey, cachedFilter)
        updateSalesChartFilters([ ...cachedFilter.salesFilteredData, ...cachedFilter.prospectFilteredData ], month)
        processData(cachedFilter.prospectFilteredData, cachedFilter.salesFilteredData)
        return
    }

    // Build two filtered datasets:
    // 1) prospectFilteredData: used for prospect KPIs (based on registration date)
    // 2) salesFilteredData: used for wins/activations/charts (based on business/activation date)

    const prospectFilteredData = searchFilteredData.filter(item => {
        const sellerMatch =
            seller === "all" ||
            normalize(getProspectSellerDisplayName(item)) === normalize(String(seller))

        if (!sellerMatch) return false

        if (month === "all" && year === "all") return true

        const regDate = extractRegistrationDate(item)
        if (!regDate) return false

        const itemMonth = regDate.getMonth() + 1
        const itemYear = regDate.getFullYear()

        const monthMatch = month === "all" || itemMonth === Number(month)
        const yearMatch = year === "all" || itemYear === Number(year)

        return monthMatch && yearMatch
    })

    const salesFilteredData = searchFilteredData.filter(item => {
        const sellerName = isWon(item)
            ? resolveSellerDisplayName(getContractSellerValue(item) || getSellerValue(item))
            : getProspectSellerDisplayName(item)
        const sellerMatch =
            seller === "all" ||
            normalize(sellerName) === normalize(String(seller))

        if (!sellerMatch) return false

        if (month === "all" && year === "all") return true

        const parsedDate = getBusinessDateForRow(item)
        if (!parsedDate) return false

        const itemMonth = parsedDate.getMonth() + 1
        const itemYear = parsedDate.getFullYear()

        const monthMatch = month === "all" || itemMonth === Number(month)
        const yearMatch = year === "all" || itemYear === Number(year)

        return monthMatch && yearMatch
    })

    updateSalesChartFilters([
        ...salesFilteredData,
        ...prospectFilteredData
    ], month)

    dashboardFilterCache.delete(filterCacheKey)
    dashboardFilterCache.set(filterCacheKey, { prospectFilteredData, salesFilteredData })
    if (dashboardFilterCache.size > 12) {
        dashboardFilterCache.delete(dashboardFilterCache.keys().next().value)
    }

    processData(prospectFilteredData, salesFilteredData)
}

function applyDateFilters() {
    const goalMonthFilter = document.getElementById("goalMonthFilter")
    if (goalMonthFilter) {
        goalMonthFilter.value = document.getElementById("monthFilter").value
    }

    populateSellerFilter(
        rawData,
        document.getElementById("monthFilter").value,
        document.getElementById("yearFilter").value,
        true
    )
    scheduleDashboardFilter()
}

function updateSalesChartFilters(data, selectedMonth) {
    const viewFilter = document.getElementById("salesViewFilter")
    const weekFilter = document.getElementById("weekFilter")
    const title = document.getElementById("salesChartTitle")
    if (!viewFilter || !weekFilter) return

    viewFilter.disabled = false

    if (viewFilter.value === "month") {
        weekFilter.classList.add("hidden")
        if (title) title.textContent = "Resultados por Dia do Mês"
        return
    }

    if (viewFilter.value === "week") {
        populateWeekFilter(data)
        weekFilter.classList.remove("hidden")
        if (title) title.textContent = "Resultados por Dia da Semana"
        return
    }

    weekFilter.classList.add("hidden")
    if (title) title.textContent = "Resultados por Dia do Mês"
}

function populateWeekFilter(data) {
    const weekFilter =
        document.getElementById("weekFilter")

    const currentValue =
        weekFilter.value

    weekFilter.innerHTML = ""
    const month = document.getElementById("monthFilter")?.value
    const year = document.getElementById("yearFilter")?.value
    const today = new Date()
    const selectedMonth = month && month !== "all" && year && year !== "all"
    const periodValues = new Set()

    if (selectedMonth) {
        const monthNumber = Number(month)
        const yearNumber = Number(year)
        const lastDay = new Date(yearNumber, monthNumber, 0).getDate()

        for (let day = 1; day <= lastDay; day += 7) {
            periodValues.add(formatDateKey(new Date(yearNumber, monthNumber - 1, day)))
        }
    } else {
        data.forEach(item => {
            const parsedDate = isWon(item)
                ? extractActivationDate(item)
                : extractRegistrationDate(item)

            if (!parsedDate) return

            periodValues.add(formatDateKey(getWeekStart(parsedDate)))
        })
    }

    const sortedValues = [...periodValues]
        .sort((a, b) => parseDateKey(a) - parseDateKey(b))

    sortedValues.forEach(value => {
        const startDate = parseDateKey(value)
        const endDate = getWeekEnd(startDate)
        const label = `${formatShortDate(startDate)} a ${formatShortDate(endDate)}`

        const option =
            document.createElement("option")

        option.value = formatDateKey(getWeekStart(startDate))
        option.textContent = label

        weekFilter.appendChild(option)
    })

    if ([...weekFilter.options].some(option => option.value === currentValue)) {
        weekFilter.value = currentValue
    } else {
        const preferredDate = formatDateKey(today)
        const preferredValue = formatDateKey(getWeekStart(today))
        weekFilter.value = [...weekFilter.options].some(option => option.value === preferredValue)
            ? preferredValue
            : weekFilter.options[0]?.value || ""
    }
}

function formatShortDate(date) {
    const day =
        String(date.getDate())
            .padStart(2, "0")

    const month =
        String(date.getMonth() + 1)
            .padStart(2, "0")

    return `${day}/${month}`
}

document
    .getElementById("sellerFilter")
    .addEventListener("change", scheduleDashboardFilter)

document
    .getElementById("monthFilter")
    .addEventListener("change", applyDateFilters)

document
    .getElementById("goalMonthFilter")
    .addEventListener("change", event => {
        document.getElementById("monthFilter").value = event.target.value
        applyDateFilters()
    })

document
    .getElementById("yearFilter")
    .addEventListener("change", applyDateFilters)

document
    .getElementById("salesViewFilter")
    .addEventListener("change", scheduleDashboardFilter)

document
    .getElementById("weekFilter")
    .addEventListener("change", scheduleDashboardFilter)

document
    .getElementById("globalSearch")
    .addEventListener("input", scheduleGlobalSearchFilter)
