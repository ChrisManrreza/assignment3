
// Map dimensions
const width = 960;
const height = 580;

// Current visualization settings
let selectedYear = 2023;
let selectedCategory = "overall_price_index";

// State comparison settings
let selectedStates = [];
const maxSelectedStates = 3;

const comparisonColors = [
    "#00796b",
    "#d97706",
    "#7651a6"
];

const stateColors = new Map();

// Data variables
let dataset = [];
let stateFeatures = [];
let yearData = new Map();
let colorScale;

// Metric labels and types
const metrics = {
    overall_price_index: {
        label: "Overall Cost of Living",
        type: "index"
    },
    housing_price_index: {
        label: "Housing Rents",
        type: "index"
    },
    goods_price_index: {
        label: "Goods Prices",
        type: "index"
    },
    utilities_price_index: {
        label: "Utility Prices",
        type: "index"
    },
    services_price_index: {
        label: "Other Service Prices",
        type: "index"
    },
    total_spending: {
        label: "Total Consumer Spending",
        type: "spending"
    },
    groceries: {
        label: "Grocery Spending",
        type: "spending"
    },
    housing_utilities: {
        label: "Housing and Utilities Spending",
        type: "spending"
    },
    healthcare: {
        label: "Healthcare Spending",
        type: "spending"
    },
    transportation_services: {
        label: "Transportation Services Spending",
        type: "spending"
    },
    gasoline: {
        label: "Gasoline Spending",
        type: "spending"
    },
    clothing: {
        label: "Clothing Spending",
        type: "spending"
    },
    food_accommodation: {
        label: "Dining and Accommodation Spending",
        type: "spending"
    },
    recreation: {
        label: "Recreation Spending",
        type: "spending"
    },
    real_per_capita_income: {
        label: "Real Per-Capita Income",
        type: "income"
    }
};

// Categories displayed in the comparison chart
const comparisonCategories = [
    {
        key: "housing_utilities",
        label: "Housing and Utilities"
    },
    {
        key: "healthcare",
        label: "Healthcare"
    },
    {
        key: "groceries",
        label: "Groceries"
    },
    {
        key: "food_accommodation",
        label: "Dining and Accommodation"
    },
    {
        key: "transportation_services",
        label: "Transportation Services"
    },
    {
        key: "gasoline",
        label: "Gasoline"
    },
    {
        key: "clothing",
        label: "Clothing"
    },
    {
        key: "recreation",
        label: "Recreation"
    }
];

// Create map SVG
const svg = d3.select("#map")
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("role", "group")
    .attr("aria-label", "Interactive United States cost-of-living map");

const tooltip = d3.select("#tooltip");

// Geographic projection
const projection = d3.geoAlbersUsa();

const path = d3.geoPath()
    .projection(projection);

// Dataset URLs
const mapURL =
    "https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json";

const dataURL = "data/cost_of_living.csv";

// Normalize state FIPS codes
function normalizeId(id) {
    return String(id).trim().padStart(2, "0");
}

// Format values according to category
function formatValue(value, category = selectedCategory) {

    if (!Number.isFinite(value)) {
        return "No data";
    }

    if (metrics[category].type === "index") {
        return d3.format(".1f")(value);
    }

    return d3.format("$,.0f")(value);
}

// Describe a price index relative to the national average
function describePriceIndex(value) {

    if (!Number.isFinite(value)) {
        return "No data";
    }

    const difference = value - 100;

    if (Math.abs(difference) < 0.05) {
        return "Approximately the national average";
    }

    return `${Math.abs(difference).toFixed(1)}% ` +
        `${difference > 0 ? "above" : "below"} ` +
        "the national average";
}

// Load geographic boundaries and consumer data
Promise.all([

    d3.csv(dataURL, row => {

        const record = {
            state_id: normalizeId(row.state_id),
            state: row.state,
            year: Number(row.year)
        };

        Object.keys(row).forEach(key => {

            if (!(key in record)) {
                record[key] = row[key].trim() === ""
                    ? NaN
                    : Number(row[key]);
            }

        });

        return record;

    }),

    d3.json(mapURL)

]).then(([data, us]) => {

    dataset = data;

    console.log("Dataset loaded:", dataset.length);

    const validIds = new Set(
        dataset.map(d => d.state_id)
    );

    // Keep only the 50 states and Washington, DC
    stateFeatures = topojson.feature(
        us,
        us.objects.states
    ).features.filter(d =>
        validIds.has(normalizeId(d.id))
    );

    console.log("States loaded:", stateFeatures.length);

    // Fit the map inside the SVG
    projection.fitExtent(
        [[15, 15], [width - 15, height - 15]],
        {
            type: "FeatureCollection",
            features: stateFeatures
        }
    );

    // Draw state boundaries
    svg.selectAll(".state")
        .data(stateFeatures)
        .join("path")
        .attr("class", "state")
        .attr("d", path)
        .attr("fill", "#dddddd")
        .attr("tabindex", 0)
        .attr("role", "button")
        .attr("aria-pressed", "false")

        .on("mouseover", showTooltip)

        .on("mousemove", moveTooltip)

        .on("mouseout", hideTooltip)

        .on("focus", function (event, state) {

            showTooltip(event, state);
            positionFocusedTooltip(this);

        })

        .on("blur", hideTooltip)

        .on("click", function (event, state) {
            selectState(state);
        })

        .on("keydown", function (event, state) {

            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                selectState(state);
            }

        });

    // Category dropdown
    d3.select("#category")
        .on("change", function () {

            selectedCategory = this.value;

            hideTooltip();
            updateMap();

        });

    // Year slider
    d3.select("#year")
        .on("input", function () {

            selectedYear = Number(this.value);

            d3.select("#year-value")
                .text(selectedYear);

            hideTooltip();
            updateMap();

        });

    // Initialize state comparison controls
    initializeStateDropdown();

    d3.select("#clear-selection")
        .on("click", clearSelection);

    // Draw initial visualization
    updateMap();

    d3.select("#status").text(
        `Loaded ${dataset.length} records covering ` +
        `${validIds.size} locations from 2008 to 2023.`
    );

}).catch(error => {

    console.error("Error loading visualization:", error);

    d3.select("#status")
        .text("Unable to load visualization: " + error.message);

});

// Update the map
function updateMap() {

    // Filter data by selected year
    const filteredData = dataset.filter(
        d => d.year === selectedYear
    );

    // Create a lookup table using state FIPS codes
    yearData = new Map(
        filteredData.map(d => [d.state_id, d])
    );

    // Use all years to maintain consistent colors over time
    const values = dataset
        .map(d => d[selectedCategory])
        .filter(Number.isFinite);

    const metric = metrics[selectedCategory];

    if (metric.type === "index") {

        // Diverging color scale centered at 100
        const maxDifference = d3.max(
            values,
            d => Math.abs(d - 100)
        ) || 1;

        colorScale = d3.scaleDiverging(
            t => d3.interpolateRdYlGn(1 - t)
        ).domain([
            100 - maxDifference,
            100,
            100 + maxDifference
        ]);

    } else {

        // Sequential color scale for dollar amounts
        colorScale = d3.scaleSequential(
            d3.interpolateGreens
        ).domain([
            0,
            d3.max(values) || 1
        ]);

    }

    // Update state colors and accessibility labels
    svg.selectAll(".state")

        .attr("aria-label", state => {

            const record = yearData.get(
                normalizeId(state.id)
            );

            return `${state.properties.name}: ` +
                formatValue(record?.[selectedCategory]);

        })

        .interrupt()
        .transition()
        .duration(250)

        .attr("fill", state => {

            const record = yearData.get(
                normalizeId(state.id)
            );

            const value = record?.[selectedCategory];

            return Number.isFinite(value)
                ? colorScale(value)
                : "#cccccc";

        });

    // Update map title
    d3.select("#map-title").text(
        `${metric.label}: ${selectedYear}`
    );

    updateDescription();
    updateLegend();
    updateSelection();

}

// Update the metric description
function updateDescription() {

    const metric = metrics[selectedCategory];

    let description;

    if (metric.type === "index") {

        description =
            "Relative price level. National average = 100.";

    } else if (metric.type === "income") {

        description =
            "Annual real personal income per capita, adjusted for prices.";

    } else {

        description =
            "Annual consumer spending per person, in current U.S. dollars.";

    }

    d3.select("#metric-description")
        .text(description);

}

// Create the map color legend
function updateLegend() {

    d3.select("#legend")
        .selectAll("*")
        .remove();

    const legendWidth = 360;
    const legendHeight = 70;

    const legendSvg = d3.select("#legend")
        .append("svg")
        .attr(
            "viewBox",
            `0 0 ${legendWidth} ${legendHeight}`
        )
        .attr("width", legendWidth)
        .attr("role", "img")
        .attr("aria-label", "Color scale legend");

    const domain = colorScale.domain();

    const min = d3.min(domain);
    const max = d3.max(domain);

    const legendScale = d3.scaleLinear()
        .domain([min, max])
        .range([20, legendWidth - 20]);

    // Create gradient
    const gradient = legendSvg
        .append("defs")
        .append("linearGradient")
        .attr("id", "legend-gradient");

    const steps = d3.range(0, 1.01, 0.01);

    gradient.selectAll("stop")
        .data(steps)
        .join("stop")
        .attr("offset", d => `${d * 100}%`)
        .attr("stop-color", d =>
            colorScale(min + d * (max - min))
        );

    // Draw gradient rectangle
    legendSvg.append("rect")
        .attr("x", 20)
        .attr("y", 10)
        .attr("width", legendWidth - 40)
        .attr("height", 14)
        .attr("fill", "url(#legend-gradient)");

    const metric = metrics[selectedCategory];

    const tickValues = metric.type === "index"
        ? [min, 100, max]
        : [min, (min + max) / 2, max];

    const axis = d3.axisBottom(legendScale)
        .tickValues(tickValues)
        .tickFormat(d => formatValue(d))
        .tickSize(5);

    legendSvg.append("g")
        .attr("transform", "translate(0, 24)")
        .call(axis)
        .call(g => g.select(".domain").remove());

    legendSvg.append("text")
        .attr("x", legendWidth / 2)
        .attr("y", 65)
        .attr("text-anchor", "middle")
        .attr("font-size", 12)
        .attr("fill", "#667788")
        .text(
            metric.type === "index"
                ? "Lower prices  ←  U.S. average  →  Higher prices"
                : "Lower values  →  Higher values"
        );

}

// Show tooltip when hovering over a state
function showTooltip(event, state) {

    const record = yearData.get(
        normalizeId(state.id)
    );

    if (!record) {
        return;
    }

    const value = record[selectedCategory];
    const metric = metrics[selectedCategory];

    let details = "";

    if (metric.type === "index") {

        details = describePriceIndex(value);

    } else if (metric.type === "spending") {

        details = "Annual spending per person";

    } else if (metric.type === "income") {

        details = "Annual real income per person";

    }

    const selectionHint = selectedStates.includes(record.state_id)
        ? "Click to remove from comparison"
        : "Click to add to comparison";

    tooltip.html(`
        <strong>${record.state}</strong><br>
        ${selectedYear}<br>
        ${metric.label}: ${formatValue(value)}<br>
        ${details}<br>
        <small>${selectionHint}</small>
    `);

    tooltip.style("display", "block");

    if (event.type === "mouseover") {
        moveTooltip(event);
    }

}

// Move tooltip with the mouse
function moveTooltip(event) {

    const bounds = tooltip.node().getBoundingClientRect();

    let x = event.pageX + 15;
    let y = event.pageY + 15;

    if (event.clientX + bounds.width + 15 > window.innerWidth) {
        x = event.pageX - bounds.width - 15;
    }

    if (event.clientY + bounds.height + 15 > window.innerHeight) {
        y = event.pageY - bounds.height - 15;
    }

    tooltip
        .style("left", `${Math.max(window.scrollX, x)}px`)
        .style("top", `${Math.max(window.scrollY, y)}px`);

}

// Position tooltip for keyboard navigation
function positionFocusedTooltip(element) {

    const bounds = element.getBoundingClientRect();
    const tooltipBounds = tooltip.node().getBoundingClientRect();

    const x = Math.max(
        0,
        Math.min(bounds.left, window.innerWidth - tooltipBounds.width)
    );

    let y = bounds.bottom + 10;

    if (y + tooltipBounds.height > window.innerHeight) {
        y = bounds.top - tooltipBounds.height - 10;
    }

    tooltip
        .style("left", `${x + window.scrollX}px`)
        .style("top", `${Math.max(0, y) + window.scrollY}px`);

}

// Hide tooltip
function hideTooltip() {

    tooltip.style("display", "none");

}

// Initialize state dropdown
function initializeStateDropdown() {

    const states = Array.from(
        new Map(
            dataset.map(d => [d.state_id, d.state])
        ),
        ([id, name]) => ({ id, name })
    ).sort((a, b) => d3.ascending(a.name, b.name));

    const dropdown = d3.select("#state-select");

    dropdown.selectAll("option.state-option")
        .data(states)
        .join("option")
        .attr("class", "state-option")
        .attr("value", d => d.id)
        .text(d => d.name);

    dropdown
        .property("disabled", false)
        .on("change", function () {

            if (this.value !== "") {
                toggleState(this.value);
            }

            this.value = "";

        });

}

// Select or deselect a state from the map
function selectState(state) {

    toggleState(normalizeId(state.id));

}

// Add or remove a state
function toggleState(id) {

    if (selectedStates.includes(id)) {

        removeState(id);
        return;

    }

    if (selectedStates.length >= maxSelectedStates) {

        const message =
            "You can compare up to three states. " +
            "Remove a state before adding another.";

        d3.select("#selection-message").text(message);
        d3.select("#selected-state").text(message);

        return;

    }

    if (!yearData.has(id)) {
        return;
    }

    // Find an unused comparison color
    const usedColors = Array.from(stateColors.values());

    const availableColor = comparisonColors.find(
        color => !usedColors.includes(color)
    );

    selectedStates.push(id);
    stateColors.set(id, availableColor);

    hideTooltip();
    updateSelection();

}

// Remove a state
function removeState(id) {

    selectedStates = selectedStates.filter(
        stateId => stateId !== id
    );

    stateColors.delete(id);

    hideTooltip();
    updateSelection();

}

// Clear all selected states
function clearSelection() {

    selectedStates = [];
    stateColors.clear();

    hideTooltip();
    updateSelection();

}

// Update all linked selection components
function updateSelection() {

    updateMapSelection();
    updateSelectedState();
    updateSelectionControls();
    updateStateSummary();
    updateComparisonChart();

}

// Highlight selected states on the map
function updateMapSelection() {

    svg.selectAll(".state")
        .classed("selected", d =>
            selectedStates.includes(normalizeId(d.id))
        )
        .style("--selection-color", d =>
            stateColors.get(normalizeId(d.id)) || null
        )
        .attr("aria-pressed", d =>
            selectedStates.includes(normalizeId(d.id))
                ? "true"
                : "false"
        );

    // Bring selected state borders to the foreground
    svg.selectAll(".state")
        .filter(d =>
            selectedStates.includes(normalizeId(d.id))
        )
        .raise();

}

// Update information panel below the map
function updateSelectedState() {

    const panel = d3.select("#selected-state");

    if (selectedStates.length === 0) {

        panel.text(
            "Click up to three states to compare their data."
        );

        return;

    }

    panel.selectAll("*").remove();

    panel.append("strong")
        .text(`Selected States: ${selectedYear}`);

    selectedStates.forEach(id => {

        const record = yearData.get(id);

        if (!record) {
            return;
        }

        panel.append("div")
            .style("border-left", `4px solid ${stateColors.get(id)}`)
            .style("padding-left", "10px")
            .style("margin-top", "10px")
            .text(
                `${record.state}: ` +
                `${metrics[selectedCategory].label} = ` +
                formatValue(record[selectedCategory])
            );

    });

}

// Update selected state chips and dropdown
function updateSelectionControls() {

    d3.select("#selection-message")
        .text(
            `${selectedStates.length} of ` +
            `${maxSelectedStates} states selected`
        );

    d3.select("#clear-selection")
        .property("disabled", selectedStates.length === 0);

    d3.select("#state-select")
        .property(
            "disabled",
            selectedStates.length >= maxSelectedStates
        )
        .property("value", "");

    d3.select("#state-select")
        .selectAll("option.state-option")
        .property("disabled", d =>
            selectedStates.includes(d.id)
        );

    const container = d3.select("#selected-states");

    container.selectAll("*").remove();

    selectedStates.forEach(id => {

        const record = yearData.get(id);

        if (!record) {
            return;
        }

        const chip = container.append("div")
            .attr("class", "state-chip");

        chip.append("span")
            .attr("class", "state-color")
            .style("background-color", stateColors.get(id));

        chip.append("span")
            .text(record.state);

        chip.append("button")
            .attr("class", "remove-state")
            .attr("type", "button")
            .attr("aria-label", `Remove ${record.state}`)
            .text("×")
            .on("click", () => removeState(id));

    });

}

// Display summary cards for selected states
function updateStateSummary() {

    const container = d3.select("#state-summary");

    container.selectAll("*").remove();

    selectedStates.forEach(id => {

        const record = yearData.get(id);

        if (!record) {
            return;
        }

        const card = container.append("div")
            .attr("class", "summary-card")
            .style("border-top-color", stateColors.get(id));

        card.append("h3")
            .text(record.state);

        addSummaryMetric(
            card,
            "Cost of Living Index",
            formatValue(
                record.overall_price_index,
                "overall_price_index"
            ),
            describePriceIndex(record.overall_price_index)
        );

        addSummaryMetric(
            card,
            "Annual Consumer Spending",
            formatValue(
                record.total_spending,
                "total_spending"
            ),
            "Per person, current dollars"
        );

        addSummaryMetric(
            card,
            "Real Per-Capita Income",
            formatValue(
                record.real_per_capita_income,
                "real_per_capita_income"
            ),
            "Annual income adjusted for prices"
        );

    });

}

// Helper function for summary card metrics
function addSummaryMetric(card, label, value, detail) {

    const metric = card.append("div")
        .attr("class", "summary-metric");

    metric.append("span")
        .attr("class", "summary-label")
        .text(label);

    metric.append("span")
        .attr("class", "summary-value")
        .text(value);

    metric.append("span")
        .attr("class", "summary-detail")
        .text(detail);

}

// Draw grouped horizontal bar chart
function updateComparisonChart() {

    const container = d3.select("#comparison-chart");

    container.selectAll("*").remove();

    d3.select("#comparison-title")
        .text(`Annual Consumer Spending: ${selectedYear}`);

    // Show instructions if no states are selected
    if (selectedStates.length === 0) {

        d3.select("#comparison-empty")
            .style("display", "block");

        return;

    }

    d3.select("#comparison-empty")
        .style("display", "none");

    // Get records for the selected states
    const selectedRecords = selectedStates
        .map(id => yearData.get(id))
        .filter(Boolean);

    // Create chart data for each expense category
    const chartData = comparisonCategories.map(category => ({

        category: category.label,

        values: selectedRecords.map(record => ({

            state: record.state,
            state_id: record.state_id,
            category: category.label,
            value: record[category.key]

        }))

    }));

    // Chart dimensions
    const chartWidth = 960;

    const groupHeight = Math.max(
        65,
        selectedStates.length * 28 + 20
    );

    const chartHeight =
        comparisonCategories.length * groupHeight + 70;

    const margin = {
        top: 15,
        right: 100,
        bottom: 55,
        left: 205
    };

    const innerWidth =
        chartWidth - margin.left - margin.right;

    const innerHeight =
        chartHeight - margin.top - margin.bottom;

    const chartSvg = container.append("svg")
        .attr(
            "viewBox",
            `0 0 ${chartWidth} ${chartHeight}`
        )
        .attr("role", "group")
        .attr(
            "aria-label",
            `Consumer spending comparison for ${selectedYear}`
        );

    const chart = chartSvg.append("g")
        .attr(
            "transform",
            `translate(${margin.left}, ${margin.top})`
        );

    // Use a consistent dollar scale across all states and years
    const maxValue = d3.max(dataset, record =>
        d3.max(comparisonCategories, category =>
            record[category.key]
        )
    ) || 1;

    // Horizontal dollar scale
    const x = d3.scaleLinear()
        .domain([0, maxValue])
        .nice()
        .range([0, innerWidth]);

    // Outer scale for expense categories
    const yCategory = d3.scaleBand()
        .domain(comparisonCategories.map(d => d.label))
        .range([0, innerHeight])
        .paddingInner(0.25)
        .paddingOuter(0.1);

    // Inner scale for states within each category
    const yState = d3.scaleBand()
        .domain(selectedStates)
        .range([0, yCategory.bandwidth()])
        .padding(0.15);

    // Draw vertical grid lines
    chart.append("g")
        .attr("class", "chart-grid")
        .attr("transform", `translate(0, ${innerHeight})`)
        .call(
            d3.axisBottom(x)
                .ticks(6)
                .tickSize(-innerHeight)
                .tickFormat("")
        );

    // Create a group for each spending category
    const groups = chart.selectAll(".category-group")
        .data(chartData)
        .join("g")
        .attr("class", "category-group")
        .attr(
            "transform",
            d => `translate(0, ${yCategory(d.category)})`
        );

    // Draw spending bars
    groups.selectAll(".comparison-bar")
        .data(d => d.values)
        .join("rect")
        .attr("class", "comparison-bar")
        .attr("x", 0)
        .attr("y", d => yState(d.state_id))
        .attr("height", yState.bandwidth())
        .attr("width", d => x(d.value))
        .attr("fill", d => stateColors.get(d.state_id))
        .attr("tabindex", 0)
        .attr("role", "img")
        .attr("aria-label", d =>
            `${d.state}, ${d.category}: ` +
            d3.format("$,.0f")(d.value)
        )

        .on("mouseover", showBarTooltip)

        .on("mousemove", moveTooltip)

        .on("mouseout", hideTooltip)

        .on("focus", function (event, d) {

            showBarTooltip(event, d);
            positionFocusedTooltip(this);

        })

        .on("blur", hideTooltip);

    // Add exact dollar labels at the end of each bar
    groups.selectAll(".bar-label")
        .data(d => d.values)
        .join("text")
        .attr("class", "bar-label")
        .attr("x", d => x(d.value) + 7)
        .attr("y", d =>
            yState(d.state_id) + yState.bandwidth() / 2
        )
        .attr("dominant-baseline", "middle")
        .attr("font-size", 12)
        .attr("fill", "#243447")
        .text(d => d3.format("$,.0f")(d.value));

    // Draw expense category labels
    chart.append("g")
        .attr("class", "chart-axis")
        .call(
            d3.axisLeft(yCategory)
                .tickSize(0)
                .tickPadding(10)
        )
        .call(g => g.select(".domain").remove());

    // Draw horizontal dollar axis
    chart.append("g")
        .attr("class", "chart-axis")
        .attr(
            "transform",
            `translate(0, ${innerHeight})`
        )
        .call(
            d3.axisBottom(x)
                .ticks(6)
                .tickFormat(d => d3.format("$,.0f")(d))
        );

    // Add axis label
    chart.append("text")
        .attr("x", innerWidth / 2)
        .attr("y", innerHeight + 43)
        .attr("text-anchor", "middle")
        .attr("font-size", 13)
        .attr("fill", "#667788")
        .text("Annual Spending per Person (USD)");

}

// Show tooltip for comparison bars
function showBarTooltip(event, d) {

    tooltip.html(`
        <strong>${d.state}</strong><br>
        ${selectedYear}<br>
        ${d.category}<br>
        ${d3.format("$,.0f")(d.value)} per person annually
    `);

    tooltip.style("display", "block");

    if (event.type === "mouseover") {
        moveTooltip(event);
    }

}
