
class HotelBookingEngine {
    constructor() {
        this.apiEndpoint = 'https://airbnb19.p.rapidapi.com/api/v2/searchPropertyByPlaceId?placeId=ChIJ7cv00DwsDogRAMDACa2m4K8&adults=1&guestFavorite=false&ib=false&currency=USD';
        this.rapidApiKey = "8383d3fb4amshd5cdd3e32537359p1d24e4jsn4cf51651e672"; 
        this.rapidApiHost = "airbnb19.p.rapidapi.com";

        this.defaultParams = {
            adults: "1",
            guestFavorite: "false",
            ib: "false",
            currency: "USD"
        };

        
        this.processedHotels = [];
        this.currentMaxPriceFilter = Infinity;
        this.selectedHotel = null;

        
        this.dom = {
            searchForm: document.getElementById("hotelSearchForm"),
            destinationInput: document.getElementById("destination"),
            checkInInput: document.getElementById("checkInDate"),
            checkOutInput: document.getElementById("checkOutDate"),
            guestsInput: document.getElementById("guestsRooms"),
            listingGrid: document.getElementById("hotelListingGrid"),
            resultsCount: document.getElementById("resultsCount"),
            locationBadge: document.getElementById("locationBadge"),
            sortSelect: document.getElementById("sortSelect"),
            priceSlider: document.getElementById("priceRangeSlider"),
            priceMinLabel: document.getElementById("priceRangeMin"),
            priceMaxLabel: document.getElementById("priceRangeMax"),
            priceCurrentLabel: document.getElementById("priceRangeCurrent"),
            amenitiesBox: document.getElementById("amenitiesContainer"),
            clearFiltersBtn: document.getElementById("clearFiltersBtn"),
            alertBox: document.getElementById("statusMessageAlertContainer"),
            modalTitle: document.getElementById("modalHotelTitle"),
            modalBody: document.getElementById("modalMainBodyContent"),
            modalFooterPrice: document.getElementById("modalFinalFooterPrice"),
            modalActionContainer: document.getElementById("modalActionButtonContainer")
        };

        this.initEvents();
        this.renderEmptyListingState(
            "Where to?",
            "Enter a valid destination Place ID, dates context parameters, and click Search."
        );
    }

    initEvents() {
        if (this.dom.searchForm) {
            this.dom.searchForm.addEventListener("submit", (e) => this.handleSearchSubmit(e));
        }
        if (this.dom.sortSelect) {
            this.dom.sortSelect.addEventListener("change", () => this.applyFiltersAndSortRender());
        }
        if (this.dom.priceSlider) {
            this.dom.priceSlider.addEventListener("input", (e) => this.handlePriceSliderAdjustment(e));
        }
        if (this.dom.clearFiltersBtn) {
            this.dom.clearFiltersBtn.addEventListener("click", () => this.resetFiltersMachine());
        }
    }

    async fetchFromLiveApi(customQueryParams = {}) {
        this.renderLoadingSkeletons();
        this.toggleWidgetControlsState(false);
        this.clearAlertBanner();

        const fullyAssembledParams = Object.assign({}, this.defaultParams, customQueryParams);

        try {
            const queryUrlString = `${this.apiEndpoint}?${new URLSearchParams(fullyAssembledParams)}`;
            
            const response = await fetch(queryUrlString, {
                method: "GET",
                headers: {
                    "Accept": "application/json",
                    "Content-Type": "application/json",
                    "X-RapidAPI-Key": this.rapidApiKey,
                    "X-RapidAPI-Host": this.rapidApiHost
                }
            });

            if (!response.ok) {
                throw new Error(`RapidAPI Gateway rejected request query sequence: HTTP status state [${response.status}]`);
            }

            const parsedPayloadPacket = await response.json();
            this.consumeStructuredPayload(parsedPayloadPacket);

        } catch (error) {
            this.showAlert("Live Synchronization Interrupted", error.message, "danger");
            this.renderEmptyListingState("API Error Handler Tripped", "Unable to stream properties matches. Verify credit quotas or code credentials values.");
            this.toggleWidgetControlsState(false);
        }
    }

    consumeStructuredPayload(jsonResponsePacket) {
        if (!jsonResponsePacket || !jsonResponsePacket.status || !jsonResponsePacket.data) {
            this.showAlert("Data Structuring Fault", "Incoming body properties mapping verification dropped.", "danger");
            this.renderEmptyListingState("Structural Incompatibility Error", "Verify destination payload schemas inside data nodes stream loops tracking.");
            return;
        }

        this.processedHotels = this.mapSchemaToApplicationStructure(jsonResponsePacket.data.list || []);
        this.buildDynamicSidebarFilters(jsonResponsePacket.data.filters);
        this.applyFiltersAndSortRender();
        this.toggleWidgetControlsState(true);
    }

    mapSchemaToApplicationStructure(apiListItems) {
        return apiListItems.map(item => {
            const uid = item.listing?.id || Math.random().toString(36).substring(2, 11);
            const title = item.title || "Premium Stay Travel Accommodation";
            const locationCity = item.demandStayListing?.location?.city || item.demandStayListing?.location?.address || "Premium Location";
            
            let ratingValue = 0.0;
            if (item.avgRatingLocalized) {
                const token = parseFloat(item.avgRatingLocalized.split(' ')[0]);
                ratingValue = isNaN(token) ? 5.0 : token;
            }

            let priceInt = 120; 
            try {
                const prRef = item.structuredDisplayPrice;
                if (prRef?.primaryLine?.price) {
                    priceInt = parseInt(prRef.primaryLine.price.replace(/[^0-9]/g, ''), 10);
                } else if (prRef?.primaryLine?.discountedPrice) {
                    priceInt = parseInt(prRef.primaryLine.discountedPrice.replace(/[^0-9]/g, ''), 10);
                } else if (prRef?.explanationData?.priceDetails?.[0]?.items?.[0]?.priceString) {
                    priceInt = parseInt(prRef.explanationData.priceDetails[0].items[0].priceString.replace(/[^0-9]/g, ''), 10);
                }
            } catch { priceInt = 150; }

            let targetImagesList = [];
            if (item.contextualPictures && item.contextualPictures.length > 0) {
                targetImagesList = item.contextualPictures.map(p => p.picture);
            } else {
                targetImagesList = ["https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80"];
            }

            return {
                id: uid,
                hotelName: title,
                cityName: locationCity,
                ratingScore: ratingValue,
                ratingLabelString: item.avgRatingLocalized || "4.8 New Stay",
                totalCostEstimation: priceInt,
                currencyCode: "USD",
                badgeOverlayText: (item.badges && item.badges.length > 0) ? item.badges[0].text : "",
                imagesList: targetImagesList,
                originRef: item
            };
        });
    }

    handleSearchSubmit(event) {
        event.preventDefault();
        const destination = this.dom.destinationInput?.value.trim();

        if (!destination) {
            this.showAlert("Destination Required", "Please enter a valid Place ID.", "warning");
            return;
        }

        const searchParams = {
            placeId: destination,
            adults: this.dom.guestsInput?.value.split("-")[0] || "1",
            guestFavorite: "false",
            ib: "false",
            currency: "USD"
        };

        if (this.dom.locationBadge) {
            this.dom.locationBadge.innerText = `Searching ID: ${destination}`;
            this.dom.locationBadge.classList.remove("d-none");
        }

        this.fetchFromLiveApi(searchParams);
    }

    buildDynamicSidebarFilters(filtersMetadata) {
        if (!filtersMetadata) return;

        if (filtersMetadata.priceR) {
            const min = filtersMetadata.priceR.priceMin || 0;
            const max = filtersMetadata.priceR.priceMax || 5000;
            
            this.currentMaxPriceFilter = max;

            if (this.dom.priceSlider) {
                this.dom.priceSlider.min = min;
                this.dom.priceSlider.max = max;
                this.dom.priceSlider.value = max;
            }

            if (this.dom.priceMinLabel) this.dom.priceMinLabel.innerText = `$${min}`;
            if (this.dom.priceMaxLabel) this.dom.priceMaxLabel.innerText = `$${max}`;
            if (this.dom.priceCurrentLabel) this.dom.priceCurrentLabel.innerText = `$${max.toLocaleString()}`;
        }

        if (this.dom.amenitiesBox && filtersMetadata.amenities) {
            this.dom.amenitiesBox.innerHTML = "";
            filtersMetadata.amenities.slice(0, 8).forEach((amenity, idx) => {
                const div = document.createElement("div");
                div.className = "form-check mb-2";
                div.innerHTML = `
                    <input class="form-check-input" type="checkbox" value="${amenity.title}" id="amenity_${idx}">
                    <label class="form-check-label small user-select-none" for="amenity_${idx}">${amenity.title}</label>
                `;
                this.dom.amenitiesBox.appendChild(div);
            });
        }
    }

    applyFiltersAndSortRender() {
        const sortStrategy = this.dom.sortSelect?.value || "default";

        let filteredListBuffer = this.processedHotels.filter(hotel => {
            return hotel.totalCostEstimation <= this.currentMaxPriceFilter;
        });

        if (sortStrategy === "price-asc") {
            filteredListBuffer.sort((a, b) => a.totalCostEstimation - b.totalCostEstimation);
        } else if (sortStrategy === "price-desc") {
            filteredListBuffer.sort((a, b) => b.totalCostEstimation - a.totalCostEstimation);
        } else if (sortStrategy === "rating-desc") {
            filteredListBuffer.sort((a, b) => b.ratingScore - a.ratingScore);
        }

        this.renderInterfaceGridViewCards(filteredListBuffer);
    }

    renderInterfaceGridViewCards(hotelsArray) {
        if (!this.dom.listingGrid) return;
        this.dom.listingGrid.innerHTML = "";

        if (this.dom.resultsCount) {
            this.dom.resultsCount.innerText = `Properties Mapped (${hotelsArray.length})`;
        }

        if (hotelsArray.length === 0) {
            this.renderEmptyListingState("No Budget-Compliant Matches", "Try raising your parameters sliders context upwards.");
            return;
        }

        hotelsArray.forEach(hotel => {
            const cardCol = document.createElement("div");
            cardCol.className = "col-12 col-md-6";

            const badgeTag = hotel.badgeOverlayText ? `<span class="badge-overlay-tag">${hotel.badgeOverlayText}</span>` : '';

            cardCol.innerHTML = `
                <div class="card hotel-card-core hotel-card-wrapper h-100 border-0 shadow-sm">
                    <div class="hotel-img-container">
                        ${badgeTag}
                        <img src="${hotel.imagesList[0]}" class="hotel-img-asset" alt="Property Capture Asset" onerror="this.src='https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80'">
                    </div>
                    <div class="card-body p-4 d-flex flex-column justify-content-between">
                        <div>
                            <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
                                <h5 class="fw-bold mb-0 text-dark text-capitalize fs-6 text-truncate" style="max-width:75%;" title="${hotel.hotelName}">${hotel.hotelName}</h5>
                                <span class="rating-pill d-flex align-items-center gap-1 shrink-0">
                                    <i class="fa-solid fa-star fs-7"></i> ${hotel.ratingLabelString.split(' ')[0]}
                                </span>
                            </div>
                            <p class="text-muted mb-3 small text-truncate">
                                <i class="fa-solid fa-map-location-dot me-2 text-secondary"></i>${hotel.cityName}
                            </p>
                        </div>
                        <div class="d-flex justify-content-between align-items-end pt-3 border-top mt-2">
                            <div>
                                <small class="text-muted font-xs d-block mb-1">Nightly Total</small>
                                <span class="fs-5 fw-bold text-success">$${hotel.totalCostEstimation.toLocaleString()}</span>
                                <small class="fw-bold text-muted font-xs">${hotel.currencyCode}</small>
                            </div>
                            <button class="btn btn-accent btn-sm px-3 fw-bold rounded-3" id="btn_modal_trigger_link_${hotel.id}">
                                Details <i class="fa-solid fa-arrow-right ms-1 font-xs"></i>
                            </button>
                        </div>
                    </div>
                </div>
            `;
            this.dom.listingGrid.appendChild(cardCol);

            document.getElementById(`btn_modal_trigger_link_${hotel.id}`).addEventListener("click", () => this.launchDetailsViewModalWindow(hotel.id));
        });
    }

    launchDetailsViewModalWindow(hotelIdKey) {
        const hotel = this.processedHotels.find(h => h.id === hotelIdKey);
        if (!hotel) return;
        this.selectedHotel = hotel;

        if (this.dom.modalTitle) this.dom.modalTitle.innerText = hotel.hotelName;
        if (this.dom.modalFooterPrice) this.dom.modalFooterPrice.innerText = `$${hotel.totalCostEstimation.toLocaleString()} ${hotel.currencyCode}`;

        let itemizedDetailsHTML = "";
        if (hotel.originRef.structuredDisplayPrice?.explanationData?.priceDetails) {
            hotel.originRef.structuredDisplayPrice.explanationData.priceDetails.forEach(grp => {
                if (grp.items) {
                    grp.items.forEach(lineItem => {
                        itemizedDetailsHTML += `
                            <div class="d-flex justify-content-between align-items-center mb-2 small border-bottom pb-1">
                                <span class="text-muted text-sm"><i class="fa-solid fa-circle-info text-primary me-2 font-xs"></i>${lineItem.description}</span>
                                <span class="fw-bold text-dark">${lineItem.priceString}</span>
                            </div>
                        `;
                    });
                }
            });
        }

        let inlineThumbnailsStripHTML = "";
        hotel.imagesList.slice(0, 6).forEach((src) => {
            inlineThumbnailsStripHTML += `
                <div class="col-4 col-sm-2">
                    <img src="${src}" class="img-fluid gallery-thumb-item border" alt="Thumb" onclick="document.getElementById('modalMainHeroImg').src='${src}'">
                </div>
            `;
        });

        if (this.dom.modalBody) {
            this.dom.modalBody.innerHTML = `
                <div class="bg-secondary position-relative" style="height: 260px; overflow: hidden;">
                    <img id="modalMainHeroImg" src="${hotel.imagesList[0]}" class="w-100 h-100 object-fit-cover" alt="Hero Preview">
                </div>
                <div class="p-4">
                    <div class="row g-2 mb-4 justify-content-start">${inlineThumbnailsStripHTML}</div>
                    <div class="row g-4">
                        <div class="col-md-7">
                            <h6 class="fw-bold text-uppercase text-muted small mb-2">Verification Profile Parameters Data</h6>
                            <p class="text-secondary small lh-lg mb-4">
                                This property unit references live validation vectors from integrated travel cluster nodes matching standard validation framework definition parameters metrics.
                            </p>
                            <div class="p-3 bg-light rounded-3 border">
                                <span class="d-block small text-muted mb-2 fw-semibold">Internal System Identity Token String</span>
                                <code class="text-xs text-break p-1 rounded text-danger bg-white border d-block">${hotel.id}</code>
                            </div>
                        </div>
                        <div class="col-md-5">
                            <div class="card bg-light border-0 p-3 rounded-3">
                                <h6 class="fw-bold mb-3 text-dark d-flex align-items-center gap-2"><i class="fa-solid fa-receipt text-muted"></i>Invoice Breakdown</h6>
                                <div class="mb-3">${itemizedDetailsHTML || '<div class="text-muted small">No independent line items provided by origin server.</div>'}</div>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }

        if (this.dom.modalActionContainer) {
            this.dom.modalActionContainer.innerHTML = `
                <button type="button" class="btn btn-accent px-4 fw-bold text-uppercase shadow-sm" id="btnContinueToFormAction">
                    Book Accommodation Now
                </button>
            `;
            document.getElementById("btnContinueToFormAction").addEventListener("click", () => this.showBookingForm());
        }

        const modalWidgetBootstrapInstance = bootstrap.Modal.getOrCreateInstance(document.getElementById('hotelDetailsModal'));
        modalWidgetBootstrapInstance.show();
    }

    showBookingForm() {
        if (this.dom.modalTitle) this.dom.modalTitle.innerText = "Guest Details Configuration";
        
        this.dom.modalBody.innerHTML = `
            <div class="container p-4">
                <h5 class="mb-3 fw-bold">Primary Guest Information</h5>
                <form id="modalEmbeddedGuestForm" class="row g-3">
                    <div class="col-md-6">
                        <label class="form-label font-xs fw-bold text-muted uppercase">Full Name</label>
                        <input type="text" class="form-control form-control-custom" id="guestName" required>
                    </div>
                    <div class="col-md-6">
                        <label class="form-label font-xs fw-bold text-muted uppercase">Email Address</label>
                        <input type="email" class="form-control form-control-custom" id="guestEmail" required>
                    </div>
                    <div class="col-md-6">
                        <label class="form-label font-xs fw-bold text-muted uppercase">Phone Reference</label>
                        <input type="tel" class="form-control form-control-custom" id="guestPhone" required>
                    </div>
                    <div class="col-md-6">
                        <label class="form-label font-xs fw-bold text-muted uppercase">Residential Address</label>
                        <input type="text" class="form-control form-control-custom" id="guestAddress">
                    </div>
                </form>
            </div>
        `;

        if (this.dom.modalActionContainer) {
            this.dom.modalActionContainer.innerHTML = `
                <button class="btn btn-accent px-4 fw-bold" id="btnSubmitGuestDataPipeline">
                    Continue To Payment
                </button>
            `;
            document.getElementById("btnSubmitGuestDataPipeline").addEventListener("click", () => this.showPaymentForm());
        }
    }

    showPaymentForm() {
        const nameEl = document.getElementById("guestName");
        const emailEl = document.getElementById("guestEmail");
        const phoneEl = document.getElementById("guestPhone");
        const addressEl = document.getElementById("guestAddress");

        if (!nameEl?.value || !emailEl?.value || !phoneEl?.value) {
            alert("Please complete all required fields safely.");
            return;
        }

        const guestData = {
            name: nameEl.value.trim(),
            email: emailEl.value.trim(),
            phone: phoneEl.value.trim(),
            address: addressEl?.value.trim() || ""
        };

        localStorage.setItem("guestData", JSON.stringify(guestData));

        if (this.dom.modalTitle) this.dom.modalTitle.innerText = "Secure Gateway Transaction";

        this.dom.modalBody.innerHTML = `
            <div class="container p-4">
                <h5 class="mb-3 fw-bold">Card Processing parameters</h5>
                <div class="mb-3">
                    <label class="form-label font-xs fw-bold text-muted uppercase">Cardholder Name</label>
                    <input type="text" class="form-control form-control-custom" id="cardName" required>
                </div>
                <div class="mb-3">
                    <label class="form-label font-xs fw-bold text-muted uppercase">Card Number</label>
                    <input type="text" class="form-control form-control-custom" id="cardNumber" placeholder="•••• •••• •••• ••••" maxlength="16" required>
                </div>
                <div class="row g-3">
                    <div class="col-6">
                        <label class="form-label font-xs fw-bold text-muted uppercase">Expiry Month</label>
                        <input type="month" class="form-control form-control-custom" id="expiry" required>
                    </div>
                    <div class="col-6">
                        <label class="form-label font-xs fw-bold text-muted uppercase">CVV Security Code</label>
                        <input type="password" class="form-control form-control-custom" id="cvv" placeholder="•••" maxlength="3" required>
                    </div>
                </div>
            </div>
        `;

        if (this.dom.modalActionContainer) {
            this.dom.modalActionContainer.innerHTML = `
                <button class="btn btn-success px-4 fw-bold" id="btnTriggerFinalConfirmTransaction">
                    Authorize Payment <i class="fa-solid fa-lock ms-1 font-xs"></i>
                </button>
            `;
            document.getElementById("btnTriggerFinalConfirmTransaction").addEventListener("click", () => this.confirmBooking());
        }
    }

    confirmBooking() {
        const cName = document.getElementById("cardName")?.value;
        const cNum = document.getElementById("cardNumber")?.value;
        if (!cName || !cNum) {
            alert("Please complete payment configurations metrics verification.");
            return;
        }

        const bookingId = "BK" + Math.floor(Math.random() * 1000000);
        const guest = JSON.parse(localStorage.getItem("guestData")) || {};
        const hotel = this.selectedHotel;

        if (this.dom.modalTitle) this.dom.modalTitle.innerText = "Transaction Complete";
        if (this.dom.modalFooterPrice) this.dom.modalFooterPrice.innerText = "SETTLED";

        this.dom.modalBody.innerHTML = `
            <div class="container p-5 text-center">
                <div class="mb-3 text-success display-3">
                    <i class="fa-solid fa-circle-check"></i>
                </div>
                <h3 class="fw-bold mb-1">Booking Confirmed</h3>
                <p class="text-muted small">Your itinerary file packet data stream has been finalized.</p>
                <div class="my-4 p-3 bg-light rounded-3 border">
                    <small class="text-muted d-block uppercase fw-bold tracking-wider font-xs mb-1">Locator Code Identifier</small>
                    <span class="fs-4 fw-bold text-primary">${bookingId}</span>
                </div>
                <div class="card border text-start p-3 bg-white">
                    <h6 class="fw-bold border-bottom pb-2 font-xs uppercase text-muted tracking-wider">Summary Node Log Matrix</h6>
                    <div class="small text-secondary mb-1"><strong>Guest:</strong> ${guest.name || "N/A"}</div>
                    <div class="small text-secondary mb-1"><strong>Contact:</strong> ${guest.email || "N/A"}</div>
                    <div class="small text-secondary mb-1"><strong>Stay:</strong> ${hotel?.hotelName || "Premium Luxury Accomodation"}</div>
                    <div class="small text-secondary"><strong>Location:</strong> ${hotel?.cityName || "N/A"}</div>
                </div>
            </div>
        `;

        if (this.dom.modalActionContainer) {
            this.dom.modalActionContainer.innerHTML = `
                <button class="btn btn-dark px-4 fw-bold" data-bs-dismiss="modal">Close Dashboard</button>
            `;
        }
    }

    handlePriceSliderAdjustment(e) {
        const val = parseInt(e.target.value, 10);
        this.currentMaxPriceFilter = val;
        if (this.dom.priceCurrentLabel) this.dom.priceCurrentLabel.innerText = `$${val.toLocaleString()}`;
        this.applyFiltersAndSortRender();
    }

    resetFiltersMachine() {
        if (this.dom.sortSelect) this.dom.sortSelect.value = "default";
        if (this.dom.priceSlider) {
            const maximumLimit = parseInt(this.dom.priceSlider.max, 10) || 5000;
            this.currentMaxPriceFilter = maximumLimit;
            this.dom.priceSlider.value = maximumLimit;
            if (this.dom.priceCurrentLabel) this.dom.priceCurrentLabel.innerText = `$${maximumLimit.toLocaleString()}`;
        }
        this.applyFiltersAndSortRender();
    }

    toggleWidgetControlsState(isEnabled = false) {
        if (this.dom.sortSelect) this.dom.sortSelect.disabled = !isEnabled;
        if (this.dom.priceSlider) {
            this.dom.priceSlider.disabled = !isEnabled;
        }
        if (this.dom.clearFiltersBtn) this.dom.clearFiltersBtn.disabled = !isEnabled;
    }

    showAlert(title, message, theme = "danger") {
        if (!this.dom.alertBox) return;
        this.dom.alertBox.innerHTML = `
            <div class="alert alert-${theme} alert-dismissible shadow-sm fade show" role="alert" style="border-radius:var(--input-radius);">
                <i class="fa-solid fa-circle-exclamation me-2"></i><strong>${title}:</strong> ${message}
                <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
            </div>
        `;
    }

    clearAlertBanner() { if (this.dom.alertBox) this.dom.alertBox.innerHTML = ""; }

    renderEmptyListingState(title, message) {
        if (!this.dom.listingGrid) return;
        this.dom.listingGrid.innerHTML = `
            <div class="col-12 text-center py-5 bg-white border rounded shadow-sm text-muted" style="border-radius:var(--card-radius) !important;">
                <i class="fa-solid fa-folder-open display-6 mb-3 text-secondary opacity-25"></i>
                <h6 class="fw-bold text-dark">${title}</h6>
                <p class="small text-muted mb-0 mx-auto" style="max-width:320px;">${message}</p>
            </div>
        `;
    }

    renderLoadingSkeletons() {
        if (!this.dom.listingGrid) return;
        this.dom.listingGrid.innerHTML = "";
        for (let i = 0; i < 2; i++) {
            const div = document.createElement("div");
            div.className = "col-12 col-md-6";
            div.innerHTML = `
                <div class="card border-0 shadow-sm placeholder-glow" style="border-radius:var(--card-radius); overflow:hidden;">
                    <div class="bg-secondary placeholder opacity-25" style="width:100%; aspect-ratio:4/3;"></div>
                    <div class="card-body p-4">
                        <span class="placeholder col-8 bg-secondary opacity-25 mb-3 d-block rounded-1"></span>
                        <span class="placeholder col-4 bg-secondary opacity-25 mb-4 d-block rounded-1"></span>
                        <div class="d-flex justify-content-between pt-2 border-top">
                            <span class="placeholder col-3 bg-secondary opacity-25 rounded-1 h-25"></span>
                            <span class="placeholder col-3 bg-secondary opacity-50 rounded-1 h-25"></span>
                        </div>
                    </div>
                </div>
            `;
            this.dom.listingGrid.appendChild(div);
        }
    }
}


document.addEventListener("DOMContentLoaded", () => {
    window.StayBookerAppInstance = new HotelBookingEngine();
});