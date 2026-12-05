
// Map dimensions
const width = 960;
const height = 580;

// Current visualization settings
let selectedYear = 2023;
let selectedCategory = "overall_price_index";
let selectedState = null;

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

// Create SVG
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

// Format values according to the selected category
function formatValue(value, category = selectedCategory) {

    if (!Number.isFinite(value)) {
        return "No data";
    }

    if (metrics[category].type === "index") {
        return d3.format(".1f")(value);
    }

    return d3.format("$,.0f")(value);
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

            const bounds = this.getBoundingClientRect();

            tooltip
                .style(
                    "left",
                    `${bounds.left + window.scrollX}px`
                )
                .style(
                    "top",
                    `${bounds.bottom + window.scrollY}px`
                );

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

    // Draw the initial visualization
    updateMap();

    // Update loading status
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

    // Diverging color scale for relative price indices
    if (metric.type === "index") {

        const maxDifference = d3.max(
            values,
            d => Math.abs(d - 100)
        ) || 1;

        colorScale = d3.scaleDiverging(
            t => d3.interpolateRdBu(1 - t)
        ).domain([
            100 - maxDifference,
            100,
            100 + maxDifference
        ]);

    } else {

        // Sequential color scale for dollar amounts
        colorScale = d3.scaleSequential(
            d3.interpolateBlues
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

    // Update the map title
    d3.select("#map-title").text(
        `${metric.label}: ${selectedYear}`
    );

    updateDescription();
    updateLegend();
    updateSelectedState();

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

// Create the color legend
function updateLegend() {

    // Remove the previous legend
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

    // Create legend axis
    const axis = d3.axisBottom(legendScale)
        .tickValues(tickValues)
        .tickFormat(d => formatValue(d))
        .tickSize(5);

    legendSvg.append("g")
        .attr("transform", "translate(0, 24)")
        .call(axis)
        .call(g => g.select(".domain").remove());

    // Add legend explanation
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

    if (metric.type === "index" && Number.isFinite(value)) {

        const difference = value - 100;

        details = difference === 0
            ? "Equal to the national average"
            : `${Math.abs(difference).toFixed(1)}% ` +
            `${difference > 0 ? "above" : "below"} ` +
            "the national average";

    } else if (metric.type === "spending") {

        details = "Annual spending per person";

    } else if (metric.type === "income") {

        details = "Annual real income per person";

    }

    tooltip.html(`
        <strong>${record.state}</strong><br>
        ${selectedYear}<br>
        ${metric.label}: ${formatValue(value)}<br>
        ${details}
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

    // Prevent tooltip from extending past the screen
    if (event.clientX + bounds.width + 15 > window.innerWidth) {
        x = event.pageX - bounds.width - 15;
    }

    if (event.clientY + bounds.height + 15 > window.innerHeight) {
        y = event.pageY - bounds.height - 15;
    }

    tooltip
        .style("left", `${x}px`)
        .style("top", `${y}px`);

}

// Hide tooltip
function hideTooltip() {

    tooltip.style("display", "none");

}

// Select or deselect a state
function selectState(state) {

    const id = normalizeId(state.id);

    selectedState = selectedState === id
        ? null
        : id;

    // Highlight selected state
    svg.selectAll(".state")
        .classed("selected", d =>
            normalizeId(d.id) === selectedState
        )
        .attr("aria-pressed", d =>
            normalizeId(d.id) === selectedState
                ? "true"
                : "false"
        );

    // Bring selected state border to the front
    svg.selectAll(".state")
        .filter(d =>
            normalizeId(d.id) === selectedState
        )
        .raise();

    updateSelectedState();

}

// Update selected state information panel
function updateSelectedState() {

    const panel = d3.select("#selected-state");

    if (selectedState === null) {

        panel.text("Click a state to explore its data.");

        return;

    }

    const record = yearData.get(selectedState);

    if (!record) {

        panel.text("No data available for this state.");

        return;

    }

    panel.html(`
        <strong>${record.state}: ${selectedYear}</strong>
        <br>
        ${metrics[selectedCategory].label}:
        ${formatValue(record[selectedCategory])}
        <br>
        Overall Cost of Living Index:
        ${formatValue(
        record.overall_price_index,
        "overall_price_index"
    )}
        <br>
        Total Annual Consumer Spending:
        ${formatValue(
        record.total_spending,
        "total_spending"
    )}
        <br>
        Real Per-Capita Income:
        ${formatValue(
        record.real_per_capita_income,
        "real_per_capita_income"
    )}
    `);

}
