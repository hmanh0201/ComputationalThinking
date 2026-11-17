/**
 * Interactive Leaflet map manager for GeoWeather & Smart Local Explorer.
 */

const CATEGORY_COLORS = {
  cafe: "#b45309",
  restaurant: "#dc2626",
  park: "#16a34a",
  pharmacy: "#0d9488",
  hospital: "#e11d48",
  atm: "#4f46e5",
  default: "#0284c7",
};

const CATEGORY_GLYPHS = {
  cafe: "C",
  restaurant: "R",
  park: "P",
  pharmacy: "+",
  hospital: "H",
  atm: "$",
  default: "•",
};

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text ?? "";
  return div.innerHTML;
}

export class ExplorerMap {
  /**
   * @param {string} containerId
   * @param {{ onMapClick?: (lat: number, lon: number) => void }} callbacks
   */
  constructor(containerId, callbacks = {}) {
    if (typeof window.L === "undefined") {
      throw new Error("Leaflet library failed to load. Check internet connection or CDN availability.");
    }

    this.L = window.L;
    this.callbacks = callbacks;
    this.map = this.L.map(containerId, {
      center: [10.762622, 106.68221],
      zoom: 15,
      zoomControl: true,
    });

    this.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(this.map);

    this.centerMarker = null;
    this.radiusCircle = null;
    this.poiLayer = this.L.layerGroup().addTo(this.map);
    this.poiMarkers = new Map();

    this.map.on("click", (event) => {
      if (typeof this.callbacks.onMapClick === "function") {
        this.callbacks.onMapClick(event.latlng.lat, event.latlng.lng);
      }
    });
  }

  /**
   * Move map view to a coordinate, update center marker and scan radius circle.
   */
  setLocation(lat, lon, label, radiusMeters = 1000) {
    const centerIcon = this.L.divIcon({
      className: "custom-center-pin",
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    });

    if (this.centerMarker) {
      this.centerMarker.setLatLng([lat, lon]);
    } else {
      this.centerMarker = this.L.marker([lat, lon], { icon: centerIcon }).addTo(this.map);
    }

    this.centerMarker.bindPopup(
      `<strong>${escapeHtml(label || "Selected Location")}</strong><br>` +
        `<small>${lat.toFixed(5)}, ${lon.toFixed(5)}</small>`
    );

    if (this.radiusCircle) {
      this.radiusCircle.setLatLng([lat, lon]);
      this.radiusCircle.setRadius(radiusMeters);
    } else {
      this.radiusCircle = this.L.circle([lat, lon], {
        radius: radiusMeters,
        color: "#2563eb",
        weight: 1.5,
        fillColor: "#3b82f6",
        fillOpacity: 0.08,
      }).addTo(this.map);
    }

    const zoom = radiusMeters <= 500 ? 16 : radiusMeters <= 1000 ? 15 : radiusMeters <= 2000 ? 14 : 13;
    this.map.flyTo([lat, lon], zoom, { duration: 0.65 });
  }

  updateRadius(radiusMeters) {
    if (this.radiusCircle) {
      this.radiusCircle.setRadius(radiusMeters);
    }
  }

  /**
   * Render nearby POI markers on the map layer.
   * @param {Array} pois
   * @param {(poi: object) => void} onSelect
   */
  renderPois(pois, onSelect) {
    this.poiLayer.clearLayers();
    this.poiMarkers.clear();

    for (const poi of pois) {
      const color = CATEGORY_COLORS[poi.category] || CATEGORY_COLORS.default;
      const glyph = CATEGORY_GLYPHS[poi.category] || CATEGORY_GLYPHS.default;

      const icon = this.L.divIcon({
        className: "custom-poi-pin",
        html: `<span style="background:${color};width:24px;height:24px;border-radius:50%;display:grid;place-items:center;border:2px solid #fff;">${glyph}</span>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });

      const marker = this.L.marker([poi.lat, poi.lon], { icon });
      const popupHtml =
        `<strong>${escapeHtml(poi.name)}</strong><br>` +
        `<span>${escapeHtml(poi.categoryLabel)} · ${escapeHtml(poi.distanceText)}</span>` +
        (poi.address ? `<br><small>${escapeHtml(poi.address)}</small>` : "");

      marker.bindPopup(popupHtml);
      marker.on("click", () => {
        if (typeof onSelect === "function") {
          onSelect(poi);
        }
      });

      marker.addTo(this.poiLayer);
      this.poiMarkers.set(poi.id, marker);
    }
  }

  focusPoi(poiId) {
    const marker = this.poiMarkers.get(poiId);
    if (!marker) return;
    const latlng = marker.getLatLng();
    this.map.panTo(latlng, { animate: true });
    marker.openPopup();
  }
}
