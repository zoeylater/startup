import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const guessIcon = L.divIcon({
  className: 'result-map-marker result-map-marker-guess',
  html: '<span>G</span>',
  iconSize: [32, 32],
  iconAnchor: [16, 16],
});

const correctIcon = L.divIcon({
  className: 'result-map-marker result-map-marker-correct',
  html: '<span>✓</span>',
  iconSize: [32, 32],
  iconAnchor: [16, 16],
});

export default function ResultMap({ guess, actual }) {
  const containerRef = useRef(null);

  useEffect(() => {
    const map = L.map(containerRef.current, {
      center: [0, 0],
      zoom: 2,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    const guessPoint = [guess.latitude, guess.longitude];
    const actualPoint = [actual.latitude, actual.longitude];
    L.marker(guessPoint, { icon: guessIcon }).addTo(map);
    L.marker(actualPoint, { icon: correctIcon }).addTo(map);
    const distanceLine = L.polyline([guessPoint, actualPoint], {
      color: '#ffd166',
      weight: 4,
      opacity: 0.95,
      className: 'result-distance-line',
    }).addTo(map);

    const bounds = distanceLine.getBounds();
    const fitMap = () => map.fitBounds(bounds, {
      padding: [40, 40],
      maxZoom: 5,
      animate: false,
    });
    fitMap();

    const path = distanceLine.getElement();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let revealActive = Boolean(path && !reducedMotion);
    let revealTimeout;
    let frameId;

    const clearRevealStyles = () => {
      if (!path) {
        return;
      }
      path.style.transition = '';
      path.style.strokeDasharray = '';
      path.style.strokeDashoffset = '';
    };
    const finishReveal = () => {
      if (!revealActive) {
        return;
      }
      revealActive = false;
      window.clearTimeout(revealTimeout);
      window.cancelAnimationFrame(frameId);
      clearRevealStyles();
    };

    if (revealActive) {
      const length = path.getTotalLength();
      path.style.strokeDasharray = `${length}`;
      path.style.strokeDashoffset = `${length}`;
    }
    map.on('zoomstart', finishReveal);

    frameId = window.requestAnimationFrame(() => {
      map.invalidateSize({ pan: false });
      fitMap();
      if (revealActive) {
        const length = path.getTotalLength();
        path.style.strokeDasharray = `${length}`;
        path.style.strokeDashoffset = `${length}`;
        path.getBoundingClientRect();
        frameId = window.requestAnimationFrame(() => {
          if (!revealActive) {
            return;
          }
          path.style.transition = 'stroke-dashoffset 700ms cubic-bezier(0.2, 0.7, 0.2, 1) 650ms';
          path.style.strokeDashoffset = '0';
          revealTimeout = window.setTimeout(finishReveal, 1450);
        });
      }
    });
    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ pan: false });
      fitMap();
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      map.off('zoomstart', finishReveal);
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(revealTimeout);
      clearRevealStyles();
      resizeObserver.disconnect();
      map.remove();
    };
  }, [guess.latitude, guess.longitude, actual.latitude, actual.longitude]);

  return (
    <section className="result-map-panel" aria-label="Guess comparison">
      <div className="result-map-legend" aria-label="Map legend">
        <span><i className="result-map-legend-guess" />Your guess</span>
        <span><i className="result-map-legend-correct" />Correct location</span>
      </div>
      <div
        ref={containerRef}
        className="result-map"
        role="region"
        aria-label="Interactive map showing your guess and the correct location connected by a distance line. Use touch gestures or zoom controls to explore."
      />
    </section>
  );
}
