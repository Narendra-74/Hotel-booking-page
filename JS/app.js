// Global State Management
let liveHotelsList = [];
let activeAmenities = new Set();

// API Configuration Parameters 
const apiHeaders = {
    'X-RapidAPI-Key': '7c361bd0c5mshe8f25f23f928b08p1ea5ccjsn53720fa8f0b8',
    'X-RapidAPI-Host': 'booking-com.p.rapidapi.com'
};

// Target HTML Elements (Mapped directly from your Bootstrap structure)
const hotelSearchForm = document.getElementById("hotelSearchForm");
const hotelListingGrid = document.getElementById("hotelListingGrid");
const resultsCountText = document.getElementById("resultsCount");
const locationBadge = document.getElementById("locationBadge");
const statusMessageAlertContainer = document.getElementById("statusMessageAlertContainer");

// Filter Sidebar Interactive Elements
const sortSelect = document.getElementById("sortSelect");
const priceRangeSlider = document.getElementById("priceRangeSlider");
const priceRangeCurrent = document.getElementById("priceRangeCurrent");
const priceRangeMaxLabel = document.getElementById("priceRangeMax");
const amenitiesContainer = document.getElementById("amenitiesContainer");
const clearFiltersBtn = document.getElementById("clearFiltersBtn");

// Modal Instance Elements 
const detailsModalEl = document.getElementById("hotelDetailsModal");
const modalHotelTitle = document.getElementById("modalHotelTitle");
const modalMainBodyContent = document.getElementById("modalMainBodyContent");
const modalFinalFooterPrice = document.getElementById("modalFinalFooterPrice");
const modalActionButtonContainer = document.getElementById("modalActionButtonContainer");

// Initialize Bootstrap Modal Instance cleanly
let bootstrapDetailsModal = null;
if (detailsModalEl) {
    bootstrapDetailsModal = new bootstrap.Modal(detailsModalEl);
}

// Form Submission Pipeline Handler
if (hotelSearchForm) {
    hotelSearchForm.addEventListener("submit", function(e) {
        e.preventDefault();
        
        const destination = document.getElementById("destination").value.trim();
        const checkInDate = document.getElementById("checkInDate").value;
        const checkOutDate = document.getElementById("checkOutDate").value;
        const guestsRooms = document.getElementById("guestsRooms").value;

        // Destructure guests and rooms count metrics safely
        const customConfig = guestsRooms.split("-");
        const adultsNum = customConfig[0] || 2;
        const roomsNum = customConfig[1] || 1;

        // Direct UI Feedback State Changes
        resultsCountText.innerText = "Searching properties...";
        hotelListingGrid.innerHTML = `
            <div class="col-12 text-center py-5">
                <div class="spinner-border text-accent" role="status"></div>
                <p class="text-muted mt-2">Connecting to travel infrastructure databases...</p>
            </div>`;
        
        // Clear alerts and hide location tag on refresh
        statusMessageAlertContainer.innerHTML = "";
        locationBadge.classList.add("d-none");

        resolveLocationAndFetchStays(destination, checkInDate, checkOutDate, adultsNum, roomsNum);
    });
}

// Step 1: Geolocation Parameter API Resolution Route
function resolveLocationAndFetchStays(city, checkin, checkout, adults, rooms) {
    const url = `https://booking-com.p.rapidapi.com/v1/hotels/locations?name=${encodeURIComponent(city)}&locale=en-gb`;

    fetch(url, { method: 'GET', headers: apiHeaders })
        .then(res => {
            if (!res.ok) throw new Error("Could not resolve tracking parameter limits.");
            return res.json();
        })
        .then(locationData => {
            if (!locationData || locationData.length === 0) {
                showErrorState("No distinct matches found for that specific target destination.");
                return;
            }
            const primaryMatch = locationData.find(loc => loc.dest_type === "city") || locationData[0];
            
            // Render Location Metadata Badge
            locationBadge.innerText = `📍 ${primaryMatch.label || primaryMatch.name}`;
            locationBadge.classList.remove("d-none");

            executeLiveHotelsSearch(primaryMatch.dest_id, primaryMatch.dest_type, checkin, checkout, adults, rooms);
        })
        .catch(err => {
            console.error("Pipeline failure:", err);
            showErrorState("Failed to retrieve coordinates from verification node gateways.");
        });
}

// Step 2: Extract Accommodation Matrix Inventory Pipeline
function executeLiveHotelsSearch(destId, destType, checkin, checkout, adults, rooms) {
    const searchUrl = `https://booking-com.p.rapidapi.com/v1/hotels/search?dest_id=${destId}&dest_type=${destType}&checkin_date=${checkin}&checkout_date=${checkout}&adults_number=${adults}&room_number=${rooms}&units=metric&order_by=popularity&locale=en-gb&filter_by_currency=INR`;

    fetch(searchUrl, { method: 'GET', headers: apiHeaders })
        .then(res => {
            if (!res.ok) throw new Error("Inventory scan network request rejected.");
            return res.json();
        })
        .then(searchResponse => {
            liveHotelsList = searchResponse.result || [];
            
            // Dynamic allocation helper mapping large numeric currency thresholds
            adjustDynamicPriceSliderLimits(liveHotelsList);
            enableFilterControls();
            extractAndRenderAmenitiesZone(liveHotelsList);
            applyFiltersAndSorting();
        })
        .catch(err => {
            console.error("Data tracking error:", err);
            showErrorState("Could not match runtime metrics against properties within selected timeline window.");
        });
}

// Helper: Safely calculate pricing context object nodes
function getNightlyPriceValue(hotel) {
    if (hotel.composite_price_breakdown?.gross_amount_per_night?.value) {
        return Math.round(hotel.composite_price_breakdown.gross_amount_per_night.value);
    } else if (hotel.min_total_price) {
        return Math.round(hotel.min_total_price);
    }
    return 0;
}

// Dynamic range scale setter protection to support varying hotel cost spreads
function adjustDynamicPriceSliderLimits(hotels) {
    if (!hotels || hotels.length === 0) return;
    
    const maxDetectedPrice = Math.max(...hotels.map(h => getNightlyPriceValue(h)), 10000);
    const ceilingLimit = Math.ceil(maxDetectedPrice / 5000) * 5000;
    
    if (priceRangeSlider) {
        priceRangeSlider.max = ceilingLimit;
        priceRangeSlider.value = ceilingLimit;
    }
    if (priceRangeMaxLabel) {
        priceRangeMaxLabel.innerText = `₹${ceilingLimit.toLocaleString('en-IN')}`;
    }
    if (priceRangeCurrent) {
        priceRangeCurrent.innerText = `₹${ceilingLimit.toLocaleString('en-IN')}`;
    }
}

// Unlock UI Elements upon dataset acquisition completion
function enableFilterControls() {
    if (sortSelect) sortSelect.disabled = false;
    if (priceRangeSlider) priceRangeSlider.disabled = false;
    if (clearFiltersBtn) clearFiltersBtn.disabled = false;
}

// Build Checkbox Components dynamically with safe parsing boundaries
function extractAndRenderAmenitiesZone(hotels) {
    if (!amenitiesContainer) return;
    const amenitiesMap = new Map();
    
    hotels.forEach(hotel => {
        if (hotel.hotel_facilities) {
            try {
                let facilitiesList = [];
                if (typeof hotel.hotel_facilities === 'string') {
                    facilitiesList = hotel.hotel_facilities.split(",");
                } else if (Array.isArray(hotel.hotel_facilities)) {
                    facilitiesList = hotel.hotel_facilities;
                }

                facilitiesList.forEach(facilityId => {
                    const cleanId = String(facilityId).trim();
                    if (cleanId) {
                        let readableLabel = cleanId.replace(/_/g, ' ');
                        readableLabel = readableLabel.charAt(0).toUpperCase() + readableLabel.slice(1);
                        amenitiesMap.set(cleanId, readableLabel);
                    }
                });
            } catch(e) {
                console.error("Could not parse hotel facility data row safely:", e);
            }
        }
    });

    if (amenitiesMap.size === 0) {
        amenitiesContainer.innerHTML = `<div class="text-muted small py-2">No unique facility markers reported.</div>`;
        return;
    }

    amenitiesContainer.innerHTML = "";
    Array.from(amenitiesMap.entries()).slice(0, 15).forEach(([key, name]) => {
        const uniqueCheckboxId = `amenity_${key}`;
        const itemWrapper = document.createElement("div");
        itemWrapper.className = "form-check mb-2";
        itemWrapper.innerHTML = `
            <input class="form-check-input custom-checkbox-filter" type="checkbox" value="${key}" id="${uniqueCheckboxId}">
            <label class="form-check-label small text-dark text-capitalize" for="${uniqueCheckboxId}">
                ${name}
            </label>
        `;
        amenitiesContainer.appendChild(itemWrapper);
    });

    document.querySelectorAll(".custom-checkbox-filter").forEach(checkbox => {
        checkbox.addEventListener("change", function() {
            if (this.checked) {
                activeAmenities.add(this.value);
            } else {
                activeAmenities.delete(this.value);
            }
            applyFiltersAndSorting();
        });
    });
}

// Master execution pipeline handler for applying filter transformations
function applyFiltersAndSorting() {
    if (!liveHotelsList || liveHotelsList.length === 0 || !hotelListingGrid) return;

    let modifiedDataSet = [...liveHotelsList];
    const targetMaxBudget = priceRangeSlider ? parseInt(priceRangeSlider.value) : 999999;

    // Filter Routine 1: Variable Budget Analysis Evaluator
    modifiedDataSet = modifiedDataSet.filter(hotel => {
        const rate = getNightlyPriceValue(hotel);
        return rate <= targetMaxBudget;
    });

    // Filter Routine 2: Shared Facility Map Cross Evaluation Matcher (Exception-Safe Edition)
    if (activeAmenities.size > 0) {
        modifiedDataSet = modifiedDataSet.filter(hotel => {
            if (!hotel.hotel_facilities) return false;
            try {
                let itemFacilities = [];
                if (typeof hotel.hotel_facilities === 'string') {
                    itemFacilities = hotel.hotel_facilities.split(",").map(f => f.trim());
                } else if (Array.isArray(hotel.hotel_facilities)) {
                    itemFacilities = hotel.hotel_facilities.map(f => String(f).trim());
                }
                return Array.from(activeAmenities).every(requiredAmenity => itemFacilities.includes(requiredAmenity));
            } catch (err) {
                return false;
            }
        });
    }

    // Sorting Engine Application Block
    const selectedSortProfile = sortSelect ? sortSelect.value : "default";
    if (selectedSortProfile === "price-asc") {
        modifiedDataSet.sort((a, b) => getNightlyPriceValue(a) - getNightlyPriceValue(b));
    } else if (selectedSortProfile === "price-desc") {
        modifiedDataSet.sort((a, b) => getNightlyPriceValue(b) - getNightlyPriceValue(a));
    } else if (selectedSortProfile === "rating-desc") {
        modifiedDataSet.sort((a, b) => (b.review_score || 0) - (a.review_score || 0));
    }

    if (resultsCountText) {
        resultsCountText.innerText = `We found ${modifiedDataSet.length} structural matching options`;
    }
    renderHotelListingCardsGrid(modifiedDataSet);
}

// Grid Card Element Construction Engine Node
function renderHotelListingCardsGrid(hotels) {
    if (!hotelListingGrid) return;
    hotelListingGrid.innerHTML = "";

    if (hotels.length === 0) {
        hotelListingGrid.innerHTML = `
            <div class="col-12 text-center py-5">
                <i class="fa-solid fa-circle-info text-muted fs-2 mb-3"></i>
                <h5 class="fw-bold">No stays match your criteria</h5>
                <p class="text-muted small">Try increasing your price ceiling budget parameters.</p>
            </div>`;
        return;
    }

    hotels.forEach(hotel => {
        const photoUrl = hotel.max_photo_url || hotel.main_photo_url || 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80';
        const ratingScore = hotel.review_score ? `${hotel.review_score} / 10` : 'Unrated';
        const rawNightlyRate = getNightlyPriceValue(hotel);

        const cardColumn = document.createElement("div");
        cardColumn.className = "col-md-6 col-xl-4";
        cardColumn.innerHTML = `
            <div class="card h-100 shadow-sm border-0 position-relative overflow-hidden group-hover-card">
                <span class="badge bg-dark position-absolute top-0 start-0 m-3" style="z-index: 10;">
                    ${hotel.accommodation_type_name || "Hotel"}
                </span>
                <img src="${photoUrl}" class="card-img-top img-fluid" style="height: 200px; object-fit: cover;" alt="${hotel.hotel_name}">
                <div class="card-body d-flex flex-column p-3">
                    <div class="d-flex justify-content-between align-items-start mb-2 gap-2">
                        <h6 class="fw-bold text-dark mb-0 text-truncate" style="max-width: 75%;" title="${hotel.hotel_name}">
                            ${hotel.hotel_name}
                        </h6>
                        <span class="badge bg-light text-primary border border-primary-subtle font-xs">
                            <i class="fa-solid fa-star text-warning me-1"></i>${ratingScore}
                        </span>
                    </div>
                    <p class="text-muted font-xs mb-2">
                        <i class="fa-solid fa-location-dot text-danger me-1"></i>${hotel.city_trans || hotel.city}, India
                    </p>
                    <small class="text-success fw-medium mb-3 d-block">
                        <i class="fa-solid fa-award me-1"></i>Class Tier: ${hotel.class || 'Standard'} Stars
                    </small>
                    
                    <div class="mt-auto pt-2 border-top d-flex justify-content-between align-items-center">
                        <div>
                            <span class="fs-5 fw-bold text-dark">₹${rawNightlyRate.toLocaleString('en-IN')}</span>
                            <span class="text-muted font-xs"> / night</span>
                        </div>
                        <button class="btn btn-outline-dark btn-sm px-3 dynamic-details-trigger" data-hotel-id="${hotel.hotel_id}">
                            View Details
                        </button>
                    </div>
                </div>
            </div>`;
        
        hotelListingGrid.appendChild(cardColumn);
    });

    document.querySelectorAll(".dynamic-details-trigger").forEach(btn => {
        btn.addEventListener("click", function() {
            const idRef = this.getAttribute("data-hotel-id");
            openHotelDetailsModal(idRef);
        });
    });
}

// Step 3: Populate and Display Native Bootstrap Target HTML Modal Layout Matrix
function openHotelDetailsModal(hotelId) {
    const selectedHotel = liveHotelsList.find(h => String(h.hotel_id) === String(hotelId));
    if (!selectedHotel) return;

    const photoUrl = selectedHotel.max_photo_url || selectedHotel.main_photo_url || 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80';
    const cleanRate = getNightlyPriceValue(selectedHotel);

    modalHotelTitle.innerText = selectedHotel.hotel_name;
    modalFinalFooterPrice.innerText = `₹${cleanRate.toLocaleString('en-IN')}.00`;

    modalMainBodyContent.innerHTML = `
        <div class="position-relative">
            <img src="${photoUrl}" class="w-100 img-fluid" style="max-height: 360px; object-fit: cover;" alt="Feature Display Room Hero">
        </div>
        <div class="p-4">
            <div class="row g-3">
                <div class="col-12">
                    <span class="badge bg-dark mb-2 text-capitalize text-white">${selectedHotel.accommodation_type_name || 'Premium Property Space'}</span>
                    <h4 class="fw-bold text-dark mb-2">${selectedHotel.hotel_name}</h4>
                    <p class="text-muted small mb-3">
                        <i class="fa-solid fa-location-crosshairs text-danger me-2"></i><strong>Address Destination:</strong> ${selectedHotel.address || 'Central Sector'}, ${selectedHotel.city}
                    </p>
                    <hr class="text-muted opacity-25">
                </div>
                <div class="col-md-6">
                    <h6 class="fw-bold text-dark"><i class="fa-solid fa-chart-line text-primary me-2"></i>Performance Score Profile</h6>
                    <ul class="list-unstyled space-y-1 small text-muted pt-1">
                        <li><strong>Review Verdict Grade:</strong> ${selectedHotel.review_score_word || 'Verified Assessment Needed'}</li>
                        <li><strong>Normalized Rating Multiplier:</strong> ${selectedHotel.review_score || '0'} / 10 total distributed metrics</li>
                    </ul>
                </div>
                <div class="col-md-6">
                    <h6 class="fw-bold text-dark"><i class="fa-solid fa-bell text-success me-2"></i>Operator Rules Policy</h6>
                    <p class="text-muted small pt-1 mb-0">
                        Absolute structural timing frameworks selected inside checkout parameters bounds are forwarded directly into localized destination hub arrays.
                    </p>
                </div>
            </div>
        </div>`;

    modalActionButtonContainer.innerHTML = `
        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close Window</button>
        <button type="button" class="btn btn-primary text-white px-4" id="goToPassengerPageBtn">
            <i class="fa-solid fa-arrow-right me-2"></i>Book Securely
        </button>`;

    // Listens for checkout click, registers memory metrics to session storage and shifts pages
    document.getElementById("goToPassengerPageBtn").addEventListener("click", function() {
        const guestsRoomsElement = document.getElementById("guestsRooms");
        const guestsRoomsVal = guestsRoomsElement ? guestsRoomsElement.value : "2-1";
        const configSplit = guestsRoomsVal.split("-");
        const adultsCount = configSplit[0] || 2;
        const roomsCount = configSplit[1] || 1;

        // Stash search parameters securely in browser state variables
        sessionStorage.setItem("selectedHotelName", selectedHotel.hotel_name);
        sessionStorage.setItem("selectedHotelPrice", cleanRate);
        sessionStorage.setItem("bookingAdultsCount", adultsCount);
        sessionStorage.setItem("bookingRoomsCount", roomsCount);

        if (bootstrapDetailsModal) {
            bootstrapDetailsModal.hide();
        }

        // Direct, non-hardcoded redirection rule mapping to your separate page asset
        window.location.href = "passenger.html";
    });

    if (bootstrapDetailsModal) {
        bootstrapDetailsModal.show();
    }
}

// Side Control Slider Updates Tracking Bindings
if (priceRangeSlider) {
    priceRangeSlider.addEventListener("input", function() {
        if (priceRangeCurrent) {
            priceRangeCurrent.innerText = `₹${parseInt(this.value).toLocaleString('en-IN')}`;
        }
        applyFiltersAndSorting();
    });
}

if (sortSelect) {
    sortSelect.addEventListener("change", applyFiltersAndSorting);
}

if (clearFiltersBtn) {
    clearFiltersBtn.addEventListener("click", function() {
        activeAmenities.clear();
        const currentMaxConfig = priceRangeSlider ? (parseInt(priceRangeSlider.max) || 50000) : 50000;
        if (priceRangeSlider) priceRangeSlider.value = currentMaxConfig; 
        if (priceRangeCurrent) priceRangeCurrent.innerText = `₹${currentMaxConfig.toLocaleString('en-IN')}`;
        if (sortSelect) sortSelect.value = "default";

        document.querySelectorAll(".custom-checkbox-filter").forEach(box => box.checked = false);
        applyFiltersAndSorting();
    });
}

function showErrorState(msg) {
    if (!resultsCountText || !hotelListingGrid) return;
    resultsCountText.innerText = "Operation Aborted";
    if (locationBadge) locationBadge.classList.add("d-none");
    
    hotelListingGrid.innerHTML = `
        <div class="col-12 text-center py-5">
            <div class="alert alert-warning border-0 p-4 shadow-sm" role="alert">
                <i class="fa-solid fa-triangle-exclamation fs-3 d-block mb-2 text-warning"></i>
                <h6 class="fw-bold mb-1">Data Transmission Warning</h6>
                <p class="small text-muted mb-0">${msg}</p>
            </div>
        </div>`;
}