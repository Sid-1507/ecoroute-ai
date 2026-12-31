import vanImg from '../assets/van.png'
import heavyImg from '../assets/heavy.png'
import reeferImg from '../assets/reefer.png'
import dieselImg from '../assets/diesel.png'
import tnMap from '../assets/tn-map.png'
import gjMap from '../assets/gj-map.png'
import type { HubData, Vehicle, VehicleKey } from '../types'

export const PAYLOAD_PER_STOP = 350

export const HUB_DATA: Record<string, HubData> = {
  'Chennai (VIT Zone)': {
    mapImage: tnMap,
    depot: { lat: 12.8406, lng: 80.1534, name: 'VIT Chennai Base' },
    stops: [
      { id: 'c1', name: 'Vandalur Zoo', lat: 12.8792, lng: 80.0811 },
      { id: 'c2', name: 'Tambaram Station', lat: 12.9249, lng: 80.11 },
      { id: 'c3', name: 'Chromepet', lat: 12.9516, lng: 80.1408 },
      { id: 'c4', name: 'Pallavaram', lat: 12.9675, lng: 80.1491 },
      { id: 'c5', name: 'Kelambakkam', lat: 12.7901, lng: 80.2185 },
      { id: 'c6', name: 'Siruseri IT Park', lat: 12.829, lng: 80.218 },
      { id: 'c7', name: 'Sholinganallur', lat: 12.901, lng: 80.2279 },
      { id: 'c8', name: 'Medavakkam', lat: 12.9171, lng: 80.1923 },
      { id: 'c9', name: 'Velachery', lat: 12.9806, lng: 80.2231 },
      { id: 'c10', name: 'Guindy Hub', lat: 13.0067, lng: 80.2206 },
      { id: 'c11', name: 'OMR Food Street', lat: 12.9344, lng: 80.2307 },
      { id: 'c12', name: 'Perumbakkam', lat: 12.9048, lng: 80.1983 },
      { id: 'c13', name: 'Guduvanchery', lat: 12.8449, lng: 80.0494 },
      { id: 'c14', name: 'Maraimalai Nagar', lat: 12.7885, lng: 80.0223 },
      { id: 'c15', name: 'Navalur', lat: 12.8459, lng: 80.2265 },
    ],
  },
  'Surat (Diamond Bourse)': {
    mapImage: gjMap,
    depot: { lat: 21.1702, lng: 72.8311, name: 'Surat Central Depot' },
    stops: [
      { id: 's1', name: 'Adajan', lat: 21.1959, lng: 72.7933 },
      { id: 's2', name: 'Vesu', lat: 21.1418, lng: 72.7709 },
      { id: 's3', name: 'Piplod', lat: 21.1592, lng: 72.7684 },
      { id: 's4', name: 'Udhna', lat: 21.1636, lng: 72.8402 },
      { id: 's5', name: 'Varachha', lat: 21.2035, lng: 72.867 },
      { id: 's6', name: 'Katargam', lat: 21.2266, lng: 72.8153 },
      { id: 's7', name: 'Bhatar', lat: 21.1691, lng: 72.8055 },
      { id: 's8', name: 'Althan', lat: 21.1511, lng: 72.803 },
      { id: 's9', name: 'Sachin GIDC', lat: 21.0965, lng: 72.8524 },
      { id: 's10', name: 'Pandesara', lat: 21.1447, lng: 72.8277 },
      { id: 's11', name: 'Amroli', lat: 21.2384, lng: 72.8368 },
      { id: 's12', name: 'Dindoli', lat: 21.1652, lng: 72.8732 },
      { id: 's13', name: 'Puna Kumbharia', lat: 21.1963, lng: 72.8856 },
      { id: 's14', name: 'Pal', lat: 21.1895, lng: 72.7744 },
      { id: 's15', name: 'Athwa Gate', lat: 21.1828, lng: 72.8078 },
    ],
  },
}

export const FLEET: Record<VehicleKey, Vehicle> = {
  'ev-light': {
    id: 'ev-light',
    name: 'Light EV Van',
    type: 'Electric',
    capacity: 1500,
    costPerKm: 12,
    co2PerKm: 0.05,
    image: vanImg,
  },
  'ev-heavy': {
    id: 'ev-heavy',
    name: 'Heavy Duty EV',
    type: 'Electric',
    capacity: 4500,
    costPerKm: 28,
    co2PerKm: 0.12,
    image: heavyImg,
  },
  'ev-reefer': {
    id: 'ev-reefer',
    name: 'Refrigerated EV',
    type: 'Electric',
    capacity: 2500,
    costPerKm: 35,
    co2PerKm: 0.18,
    image: reeferImg,
  },
  'diesel-legacy': {
    id: 'diesel-legacy',
    name: 'Legacy Diesel',
    type: 'Combustion',
    capacity: 3500,
    costPerKm: 18,
    co2PerKm: 0.55,
    image: dieselImg,
  },
}

export const ENTERPRISE_MAP_STYLE: google.maps.MapTypeStyle[] = [
  { elementType: 'geometry', stylers: [{ color: '#f8fafc' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#64748b' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#ffffff' }, { weight: 3 }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#0f172a' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#e2e8f0' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#cbd5e1' }, { weight: 1 }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#f1f5f9' }] },
]