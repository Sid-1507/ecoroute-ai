import React, { useState, useEffect, useRef } from 'react';
import { APIProvider, Map, useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { Route as RouteIcon, Leaf, Info, Loader2, Zap, Activity, Truck, AlertTriangle, Package, BatteryMedium } from 'lucide-react';

// --- Local Asset Imports ---
import vanImg from './assets/van.png';
import heavyImg from './assets/heavy.png';
import reeferImg from './assets/reefer.png';
import dieselImg from './assets/diesel.png';
import tnMap from './assets/tn-map.png';
import gjMap from './assets/gj-map.png';

// --- Enterprise Data Structure ---
const HUB_DATA = {
  "Chennai (VIT Zone)": {
    mapImage: tnMap,
    depot: { lat: 12.8406, lng: 80.1534, name: "VIT Chennai Base" },
    stops: [
      { id: 'c1', name: "Vandalur Zoo", lat: 12.8792, lng: 80.0811 },
      { id: 'c2', name: "Tambaram Station", lat: 12.9249, lng: 80.1100 },
      { id: 'c3', name: "Chromepet", lat: 12.9516, lng: 80.1408 },
      { id: 'c4', name: "Pallavaram", lat: 12.9675, lng: 80.1491 },
      { id: 'c5', name: "Kelambakkam", lat: 12.7901, lng: 80.2185 },
      { id: 'c6', name: "Siruseri IT Park", lat: 12.8290, lng: 80.2180 },
      { id: 'c7', name: "Sholinganallur", lat: 12.9010, lng: 80.2279 },
      { id: 'c8', name: "Medavakkam", lat: 12.9171, lng: 80.1923 },
      { id: 'c9', name: "Velachery", lat: 12.9806, lng: 80.2231 },
      { id: 'c10', name: "Guindy Hub", lat: 13.0067, lng: 80.2206 },
      { id: 'c11', name: "OMR Food Street", lat: 12.9344, lng: 80.2307 },
      { id: 'c12', name: "Perumbakkam", lat: 12.9048, lng: 80.1983 },
      { id: 'c13', name: "Guduvanchery", lat: 12.8449, lng: 80.0494 },
      { id: 'c14', name: "Maraimalai Nagar", lat: 12.7885, lng: 80.0223 },
      { id: 'c15', name: "Navalur", lat: 12.8459, lng: 80.2265 },
    ]
  },
  "Surat (Diamond Bourse)": {
    mapImage: gjMap,
    depot: { lat: 21.1702, lng: 72.8311, name: "Surat Central Depot" },
    stops: [
      { id: 's1', name: "Adajan", lat: 21.1959, lng: 72.7933 },
      { id: 's2', name: "Vesu", lat: 21.1418, lng: 72.7709 },
      { id: 's3', name: "Piplod", lat: 21.1592, lng: 72.7684 },
      { id: 's4', name: "Udhna", lat: 21.1636, lng: 72.8402 },
      { id: 's5', name: "Varachha", lat: 21.2035, lng: 72.8670 },
      { id: 's6', name: "Katargam", lat: 21.2266, lng: 72.8153 },
      { id: 's7', name: "Bhatar", lat: 21.1691, lng: 72.8055 },
      { id: 's8', name: "Althan", lat: 21.1511, lng: 72.8030 },
      { id: 's9', name: "Sachin GIDC", lat: 21.0965, lng: 72.8524 },
      { id: 's10', name: "Pandesara", lat: 21.1447, lng: 72.8277 },
      { id: 's11', name: "Amroli", lat: 21.2384, lng: 72.8368 },
      { id: 's12', name: "Dindoli", lat: 21.1652, lng: 72.8732 },
      { id: 's13', name: "Puna Kumbharia", lat: 21.1963, lng: 72.8856 },
      { id: 's14', name: "Pal", lat: 21.1895, lng: 72.7744 },
      { id: 's15', name: "Athwa Gate", lat: 21.1828, lng: 72.8078 },
    ]
  }
};

const FLEET = {
  "ev-light": { id: "ev-light", name: "Light EV Van", type: "Electric", capacity: 1500, costPerKm: 12, co2PerKm: 0.05, image: vanImg, icon: <BatteryMedium className="w-5 h-5 text-slate-400" /> },
  "ev-heavy": { id: "ev-heavy", name: "Heavy Duty EV", type: "Electric", capacity: 4500, costPerKm: 28, co2PerKm: 0.12, image: heavyImg, icon: <Truck className="w-5 h-5 text-slate-400" /> },
  "ev-reefer": { id: "ev-reefer", name: "Refrigerated EV", type: "Electric", capacity: 2500, costPerKm: 35, co2PerKm: 0.18, image: reeferImg, icon: <Leaf className="w-5 h-5 text-slate-400" /> },
  "diesel-legacy": { id: "diesel-legacy", name: "Legacy Diesel", type: "Combustion", capacity: 3500, costPerKm: 18, co2PerKm: 0.55, image: dieselImg, icon: <AlertTriangle className="w-5 h-5 text-slate-400" /> },
};

const PAYLOAD_PER_STOP = 350; 

const enterpriseMapStyle = [
  { elementType: "geometry", stylers: [{ color: "#f8fafc" }] }, 
  { elementType: "labels.text.fill", stylers: [{ color: "#64748b" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#ffffff", weight: 3 }] },
  { featureType: "administrative.locality", elementType: "labels.text.fill", stylers: [{ color: "#0f172a", weight: 600 }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#e2e8f0" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#cbd5e1", weight: 1 }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#f1f5f9" }] }
];

const MapController = ({ activeCityData }) => {
  const map = useMap();
  const hasAnimatedIn = useRef(false);

  useEffect(() => {
    if (!map) return;

    // Default zoomed-out India view if no city is selected
    if (!activeCityData) {
      map.setCenter({ lat: 21.1458, lng: 79.0882 }); 
      map.setZoom(5);
      hasAnimatedIn.current = false;
      return;
    }

    // Swoop in animation when first city is clicked
    if (!hasAnimatedIn.current) {
      setTimeout(() => {
        map.panTo(activeCityData.depot);
        setTimeout(() => {
          let currentZoom = map.getZoom();
          const targetZoom = 12;
          const zoomInterval = setInterval(() => {
            if (currentZoom >= targetZoom) {
              clearInterval(zoomInterval);
            } else {
              currentZoom++;
              map.setZoom(currentZoom);
            }
          }, 120); 
        }, 600);
      }, 300);
      hasAnimatedIn.current = true;
    } else {
      // Normal city-to-city panning animation
      let currentZoom = map.getZoom();
      const zoomOutInterval = setInterval(() => {
        if (currentZoom <= 6) {
          clearInterval(zoomOutInterval);
          map.panTo(activeCityData.depot);
          setTimeout(() => {
            let z = map.getZoom();
            const targetZoom = 12;
            const zoomInInterval = setInterval(() => {
              if (z >= targetZoom) {
                clearInterval(zoomInInterval);
              } else {
                z++;
                map.setZoom(z);
              }
            }, 120);
          }, 1000);
        } else {
          currentZoom--;
          map.setZoom(currentZoom);
        }
      }, 80);
    }
  }, [map, activeCityData]);

  return null;
};

const DualRoutingEngine = ({ activeCityData, selectedStopIds, selectedVehicle, isCalculating, setMetrics, setHasCalculated }) => {
  const map = useMap();
  const routesLibrary = useMapsLibrary('routes');
  const markerLibrary = useMapsLibrary('marker');
  
  const [directionsService, setDirectionsService] = useState(null);
  const [naiveRenderer, setNaiveRenderer] = useState(null);
  const [optimizedRenderer, setOptimizedRenderer] = useState(null);
  
  const markerRef = useRef([]);
  const animatedLineRef = useRef(null);
  const infoWindowRef = useRef(null);

  useEffect(() => {
    if (!routesLibrary || !map) return;
    setDirectionsService(new routesLibrary.DirectionsService());
    infoWindowRef.current = new window.google.maps.InfoWindow();
    
    setNaiveRenderer(new routesLibrary.DirectionsRenderer({
      map,
      suppressMarkers: true, 
      polylineOptions: { strokeOpacity: 0, zIndex: 10, icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: '#94a3b8', strokeWeight: 3, scale: 1 }, offset: '0', repeat: '15px' }] }
    }));

    setOptimizedRenderer(new routesLibrary.DirectionsRenderer({
      map,
      suppressMarkers: true, 
      polylineOptions: { strokeOpacity: 0, zIndex: -1 } 
    }));
  }, [routesLibrary, map]);

  useEffect(() => {
    if (!directionsService || !naiveRenderer || !optimizedRenderer || !markerLibrary) return;

    // Safety checks for blank state
    if (isCalculating || !activeCityData || !selectedVehicle || selectedStopIds.length < 2) {
      naiveRenderer.setDirections({routes: []});
      optimizedRenderer.setDirections({routes: []});
      if (animatedLineRef.current) animatedLineRef.current.setMap(null);
      markerRef.current.forEach(m => m.setMap(null));
      return;
    }

    const waypoints = selectedStopIds.map(id => ({
      location: activeCityData.stops.find(s => s.id === id),
      stopover: true
    }));

    const requestTemplate = { origin: activeCityData.depot, destination: activeCityData.depot, waypoints: waypoints, travelMode: 'DRIVING' };

    Promise.all([
      directionsService.route({ ...requestTemplate, optimizeWaypoints: false }),
      directionsService.route({ ...requestTemplate, optimizeWaypoints: true })
    ]).then(([naiveResponse, optResponse]) => {
      
      naiveRenderer.setDirections(naiveResponse);
      optimizedRenderer.setDirections(optResponse); 

      markerRef.current.forEach(m => m.setMap(null));
      markerRef.current = [];

      if (optResponse && optResponse.routes.length > 0) {
        const legs = optResponse.routes[0].legs;
        const order = optResponse.routes[0].waypoint_order; 

        const depotMarker = new markerLibrary.Marker({
          position: legs[0].start_location,
          map: map,
          label: { text: "1", color: "white", fontSize: "14px", fontWeight: "700", fontFamily: "Outfit" },
          icon: { path: 0, fillColor: "#0f172a", fillOpacity: 1, strokeWeight: 2, strokeColor: "#ffffff", scale: 14 },
          zIndex: 100
        });
        depotMarker.addListener('click', () => {
          infoWindowRef.current.setContent(`<div style="padding:6px; font-family:'Outfit', sans-serif; color:#0f172a; font-weight:700; font-size:14px;">${activeCityData.depot.name} <br/><span style="font-size:12px; color:#64748b; font-weight:normal;">Base Station</span></div>`);
          infoWindowRef.current.open(map, depotMarker);
        });
        markerRef.current.push(depotMarker);

        for (let i = 0; i < legs.length - 1; i++) {
          const originalIndex = order[i];
          const stopData = waypoints[originalIndex].location; 

          const marker = new markerLibrary.Marker({
            position: legs[i].end_location,
            map: map,
            label: { text: String(i + 2), color: "white", fontSize: "12px", fontWeight: "600", fontFamily: "Outfit" },
            icon: { path: 0, fillColor: "#3b82f6", fillOpacity: 1, strokeWeight: 2, strokeColor: "#ffffff", scale: 12 },
            zIndex: 90 - i
          });

          marker.addListener('click', () => {
            infoWindowRef.current.setContent(`
              <div style="padding:8px; font-family:'Outfit', sans-serif; min-width: 140px;">
                <div style="font-weight:700; font-size:15px; color:#0f172a; margin-bottom:4px;">${stopData.name}</div>
                <div style="font-size:12px; color:#64748b; display: flex; justify-content: space-between;">
                  <span>Sequence: #${i + 2}</span>
                  <span style="font-weight:700; color:#0f172a;">${PAYLOAD_PER_STOP} kg</span>
                </div>
              </div>
            `);
            infoWindowRef.current.open(map, marker);
          });
          markerRef.current.push(marker);
        }
      }

      if (animatedLineRef.current) animatedLineRef.current.setMap(null);
      
      animatedLineRef.current = new window.google.maps.Polyline({
        map: map, strokeColor: '#0f172a', strokeWeight: 5, strokeOpacity: 0.85, zIndex: 50, path: [] 
      });

      const fullPath = [];
      optResponse.routes[0].legs.forEach(leg => leg.steps.forEach(step => step.path.forEach(p => fullPath.push(p))));

      let currentStep = 0;
      const animationSpeed = Math.max(2, Math.floor(fullPath.length / 45)); 

      const drawPathFrame = () => {
        currentStep += animationSpeed;
        if (currentStep < fullPath.length) {
          animatedLineRef.current.setPath(fullPath.slice(0, currentStep));
          requestAnimationFrame(drawPathFrame);
        } else {
          animatedLineRef.current.setPath(fullPath); 
        }
      };
      requestAnimationFrame(drawPathFrame);

      const calcMetrics = (res) => {
        if (!res || !res.routes || res.routes.length === 0) return { distance: 0, time: 0 };
        let dist = 0; let time = 0;
        res.routes[0].legs.forEach(leg => { dist += leg.distance.value; time += leg.duration.value; });
        const distKm = dist / 1000;
        
        return { 
          dist: distKm.toFixed(1), 
          time: Math.floor(time / 60),
          cost: Math.floor(distKm * FLEET[selectedVehicle].costPerKm),
          co2: (distKm * FLEET[selectedVehicle].co2PerKm).toFixed(1)
        };
      };

      setMetrics({ naive: calcMetrics(naiveResponse), optimized: calcMetrics(optResponse) });
      setHasCalculated(true);

    }).catch(e => console.error("Routing Error:", e));

  }, [directionsService, naiveRenderer, optimizedRenderer, markerLibrary, selectedStopIds, activeCityData, selectedVehicle, isCalculating, map]);

  return null;
};

export default function App() {
  // STARTING STATES ALL SET TO NULL/EMPTY
  const [activeCity, setActiveCity] = useState(null);
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [selectedStops, setSelectedStops] = useState([]); 
  const [isCalculating, setIsCalculating] = useState(false); 
  const [hasCalculated, setHasCalculated] = useState(false);
  const [metrics, setMetrics] = useState(null);

  // Safely grab current data (Returns null if nothing is selected)
  const currentData = activeCity ? HUB_DATA[activeCity] : null;
  const activeFleet = selectedVehicle ? FLEET[selectedVehicle] : null;
  
  const currentPayload = selectedStops.length * PAYLOAD_PER_STOP;
  const payloadExceeded = activeFleet ? currentPayload > activeFleet.capacity : false;

  useEffect(() => {
    // Only trigger calculations if user has chosen a Hub, a Vehicle, AND at least 2 stops
    if (selectedStops.length >= 2 && activeCity && selectedVehicle) {
      setIsCalculating(true);
      setHasCalculated(false);
      const timer = setTimeout(() => setIsCalculating(false), 800); 
      return () => clearTimeout(timer);
    } else {
      setHasCalculated(false);
      setMetrics(null);
    }
  }, [selectedStops, activeCity, selectedVehicle]);

  const handleCityChange = (city) => {
    setActiveCity(city);
    // Erase stops completely when changing cities instead of pre-selecting
    setSelectedStops([]);
  };

  const toggleStop = (id) => {
    setSelectedStops(prev => prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id]);
  };

  return (
    <>
      {/* Injecting Dual Premium Fonts */}
      <style>
        {`
          @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Outfit:wght@300;400;500;600;700;800&display=swap');
        `}
      </style>

      <div 
        className="h-screen w-screen bg-slate-50 flex overflow-hidden text-slate-900 selection:bg-slate-200" 
        style={{ fontFamily: "'Outfit', sans-serif" }}
      >
        
        {/* LEFT SIDEBAR */}
        <div className="w-115 bg-white border-r border-slate-200 flex flex-col z-20 shadow-[4px_0_30px_-10px_rgba(0,0,0,0.1)] relative shrink-0">
          
          <div className="px-8 py-6 border-b border-slate-200 bg-white">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 bg-slate-900 rounded-lg text-white">
                <RouteIcon className="w-6 h-6" strokeWidth={2.5} />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                EcoRoute AI
              </h1>
            </div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-slate-100 border border-slate-200 text-slate-600 rounded text-xs font-semibold tracking-widest uppercase">
              <div className={`w-2 h-2 rounded-full ${activeCity && selectedVehicle ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]' : 'bg-slate-400'}`}></div>
              {activeCity && selectedVehicle ? 'Active Fleet Telemetry' : 'Awaiting Configuration'}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-8 py-6 space-y-10 custom-scrollbar">
            
            {/* Visual Hub Cards */}
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-widest mb-3">
                Logistics Hub
              </label>
              <div className="grid grid-cols-2 gap-4">
                {Object.keys(HUB_DATA).map(city => {
                  const isSelected = activeCity === city;
                  return (
                    <button
                      key={city}
                      onClick={() => handleCityChange(city)}
                      className={`group flex items-center justify-between h-24 rounded-xl border overflow-hidden text-left transition-all duration-200 ease-in-out ${isSelected ? 'border-slate-900 ring-2 ring-slate-900 shadow-md bg-slate-50' : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'}`}
                    >
                      <div className="relative z-10 p-4 h-full flex flex-col justify-center flex-1">
                        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-widest leading-none mb-1.5">Zone</span>
                        <span className={`text-base font-bold tracking-tight ${isSelected ? 'text-slate-900' : 'text-slate-700'}`}>{city.split(' ')[0]}</span>
                      </div>
                      <div className={`h-full w-28 p-1 flex items-center justify-center border-l transition-colors duration-200 ${isSelected ? 'border-slate-200 bg-white' : 'border-slate-100 bg-slate-50 group-hover:bg-white'}`}>
                         <img 
                            src={HUB_DATA[city].mapImage} 
                            alt={`${city} map`} 
                            className={`w-full h-full object-contain opacity-90 transition-transform duration-300 ease-out ${isSelected ? 'scale-[1.3] opacity-100' : 'scale-110 group-hover:scale-125 group-hover:opacity-100'}`} 
                         />
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Visual Fleet Cards */}
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-widest mb-3">
                Assign Vehicle
              </label>
              <div className="grid grid-cols-2 gap-4">
                {Object.values(FLEET).map(vehicle => {
                  const isSelected = selectedVehicle === vehicle.id;
                  return (
                    <button
                      key={vehicle.id}
                      onClick={() => setSelectedVehicle(vehicle.id)}
                      className={`group flex flex-col rounded-xl border overflow-hidden text-left transition-all duration-200 ease-in-out ${isSelected ? 'border-slate-900 ring-2 ring-slate-900 shadow-md' : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'}`}
                    >
                      <div className="h-20 w-full overflow-hidden bg-slate-100 relative border-b border-slate-100">
                         <img src={vehicle.image} alt={vehicle.name} className={`w-full h-full object-cover transition-transform duration-500 ease-out ${isSelected ? 'scale-105' : 'scale-100 group-hover:scale-105'}`} />
                         <div className="absolute inset-0 bg-slate-900/5 mix-blend-multiply"></div>
                      </div>
                      <div className={`p-3.5 transition-colors duration-200 ${isSelected ? 'bg-slate-50' : 'bg-white'}`}>
                        <div className="flex justify-between items-center mb-1.5">
                          <span className={`text-sm font-bold tracking-tight ${isSelected ? 'text-slate-900' : 'text-slate-700'}`}>{vehicle.name}</span>
                          {vehicle.icon}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-500 flex justify-between uppercase tracking-widest">
                          <span className={payloadExceeded && isSelected ? 'text-rose-600 font-bold' : ''} style={{ fontFamily: "'JetBrains Mono', monospace" }}>{vehicle.capacity}kg</span>
                          <span style={{ fontFamily: "'JetBrains Mono', monospace" }}>₹{vehicle.costPerKm}/km</span>
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Dynamic Payload Monitor - Hides if no vehicle is selected */}
            <div className={`transition-opacity duration-300 ${activeFleet ? 'opacity-100' : 'opacity-40 pointer-events-none'}`}>
              <div className="flex justify-between items-center mb-3">
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-widest">
                  Manifest Payload
                </label>
                <span className={`text-xs font-bold px-3 py-1 rounded-md border ${payloadExceeded ? 'bg-rose-50 border-rose-200 text-rose-700' : 'bg-slate-100 border-slate-200 text-slate-800'}`} style={{ fontFamily: "'JetBrains Mono', monospace" }}>
                  {currentPayload} / {activeFleet?.capacity || 0} kg
                </span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden shadow-inner">
                <div className={`h-2 rounded-full transition-all duration-500 ease-out ${payloadExceeded ? 'bg-rose-500' : 'bg-slate-800'}`} style={{ width: `${Math.min((currentPayload / (activeFleet?.capacity || 1)) * 100, 100)}%` }}></div>
              </div>
              {payloadExceeded && <p className="text-xs text-rose-600 font-semibold mt-3 flex items-center gap-2"><AlertTriangle className="w-4 h-4"/> Capacity exceeded. Select a larger vehicle.</p>}
            </div>

            {/* Dynamic Stop Toggles - Hides if no city is selected */}
            <div className={`transition-opacity duration-300 ${currentData ? 'opacity-100' : 'opacity-40 pointer-events-none'}`}>
              <div className="flex justify-between items-end mb-3">
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-widest">
                  Active Nodes
                </label>
                <span className="text-xs text-slate-500 font-semibold uppercase tracking-widest bg-slate-100 px-2.5 py-1 rounded-md">{selectedStops.length} Selected</span>
              </div>
              <div className="border border-slate-200 rounded-xl max-h-56 overflow-y-auto bg-white p-2 space-y-1 shadow-inner custom-scrollbar">
                {(currentData?.stops || []).map(stop => (
                  <label key={stop.id} className={`group flex items-center justify-between p-3 rounded-lg cursor-pointer transition-colors duration-150 ${selectedStops.includes(stop.id) ? 'bg-slate-50' : 'hover:bg-slate-50'}`}>
                    <div className="flex items-center gap-4">
                      <input type="checkbox" checked={selectedStops.includes(stop.id)} onChange={() => toggleStop(stop.id)} className="w-5 h-5 rounded border-slate-300 text-slate-900 focus:ring-slate-900 cursor-pointer"/>
                      <span className={`text-[15px] tracking-tight ${selectedStops.includes(stop.id) ? 'text-slate-900 font-bold' : 'text-slate-600 font-medium group-hover:text-slate-900'}`}>{stop.name}</span>
                    </div>
                    <span className="text-xs text-slate-400" style={{ fontFamily: "'JetBrains Mono', monospace" }}>{PAYLOAD_PER_STOP}kg</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Real-time Comparison Metrics */}
            {hasCalculated && metrics && !isCalculating && (
              <div className="space-y-4 pt-8 border-t border-slate-200 animate-in fade-in duration-500">
                
                {/* NAIVE CARD */}
                <div className="p-5 rounded-xl border border-slate-200 bg-white relative shadow-sm hover:shadow-md transition-shadow">
                  <div className="flex justify-between items-center mb-4">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">Naive Route</span>
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-widest bg-slate-100 px-3 py-1 rounded-full border border-slate-200 shadow-inner" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
                      Dotted
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-4 text-center divide-x divide-slate-100">
                    <div>
                      <p className="text-[11px] text-slate-400 uppercase tracking-widest mb-1 font-bold">Dist</p>
                      <p className="font-bold text-slate-700 text-lg" style={{ fontFamily: "'JetBrains Mono', monospace" }}>{metrics.naive.dist} <span className="text-xs font-normal text-slate-400">km</span></p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-400 uppercase tracking-widest mb-1 font-bold">Cost</p>
                      <p className="font-bold text-slate-700 text-lg" style={{ fontFamily: "'JetBrains Mono', monospace" }}>₹{metrics.naive.cost}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-400 uppercase tracking-widest mb-1 font-bold">CO₂</p>
                      <p className="font-bold text-slate-700 text-lg" style={{ fontFamily: "'JetBrains Mono', monospace" }}>{metrics.naive.co2} <span className="text-xs font-normal text-slate-400">kg</span></p>
                    </div>
                  </div>
                </div>

                {/* AI CARD */}
                <div className="p-5 rounded-xl border border-slate-900 bg-slate-900 text-white relative shadow-xl transform transition-transform hover:-translate-y-1">
                  <div className="flex justify-between items-center mb-4">
                    <span className="text-xs font-bold text-slate-300 uppercase tracking-widest flex items-center gap-2"><Zap className="w-4 h-4 text-amber-400"/> AI Optimized</span>
                    <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-widest bg-emerald-900/30 px-3 py-1 rounded-full border border-emerald-800/50" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
                      Solid
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-4 text-center divide-x divide-slate-700">
                    <div>
                      <p className="text-[11px] text-slate-400 uppercase tracking-widest mb-1 font-bold">Dist</p>
                      <p className="font-bold text-white text-xl leading-none" style={{ fontFamily: "'JetBrains Mono', monospace" }}>{metrics.optimized.dist} <span className="text-xs font-normal text-slate-400">km</span></p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-400 uppercase tracking-widest mb-1 font-bold">Cost</p>
                      <p className="font-bold text-white text-xl leading-none" style={{ fontFamily: "'JetBrains Mono', monospace" }}>₹{metrics.optimized.cost}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-400 uppercase tracking-widest mb-1 font-bold">CO₂</p>
                      <p className="font-bold text-emerald-400 text-xl leading-none" style={{ fontFamily: "'JetBrains Mono', monospace" }}>{metrics.optimized.co2} <span className="text-xs font-normal text-emerald-600/70">kg</span></p>
                    </div>
                  </div>
                </div>

              </div>
            )}

          </div>

          <div className="px-8 py-5 border-t border-slate-200 bg-slate-50 flex items-center justify-between z-10">
             <div className="flex items-center gap-3">
                {isCalculating ? <Loader2 className="w-5 h-5 animate-spin text-slate-500" /> : <Activity className={`w-5 h-5 ${activeCity && selectedVehicle ? 'text-emerald-500' : 'text-slate-400'}`} />}
                <span className={`text-xs font-bold uppercase tracking-widest ${isCalculating ? 'text-slate-500' : (activeCity && selectedVehicle ? 'text-slate-900' : 'text-slate-400')}`}>
                   {isCalculating ? 'Computing Matrix...' : (activeCity && selectedVehicle ? 'System Ready' : 'System Standby')}
                </span>
             </div>
          </div>

        </div>

        {/* RIGHT SIDE: Map View */}
        <div className="flex-1 relative bg-slate-100">
          
          {isCalculating && (
            <div className="absolute inset-0 z-30 bg-slate-100/50 backdrop-blur-sm flex items-center justify-center transition-all duration-300">
               <div className="flex flex-col items-center gap-4 bg-white px-8 py-6 rounded-2xl shadow-xl border border-slate-200">
                  <Loader2 className="w-8 h-8 text-slate-900 animate-spin" />
                  <span className="font-bold text-slate-600 tracking-widest uppercase text-xs">Processing Topology</span>
               </div>
            </div>
          )}

          <APIProvider apiKey={import.meta.env.VITE_GOOGLE_MAPS_API_KEY}>
            <Map defaultCenter={{ lat: 21.1458, lng: 79.0882 }} defaultZoom={5} disableDefaultUI={true} zoomControl={true} gestureHandling="greedy" styles={enterpriseMapStyle}>
              <MapController activeCityData={currentData} />
              <DualRoutingEngine activeCityData={currentData} selectedStopIds={selectedStops} selectedVehicle={selectedVehicle} isCalculating={isCalculating} setMetrics={setMetrics} setHasCalculated={setHasCalculated}/>
            </Map>
          </APIProvider>
        </div>

      </div>
    </>
  );
} 