import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import { MapContainer, Marker, TileLayer } from 'react-leaflet'
import type { Ospedale } from '../../dati/modelli'
import { COLORI } from '../../tema'

// Mappa degli ospedali con coordinate (flutter_map in Flutter). File a
// parte, caricato solo quando si apre la vista mappa: Leaflet pesa.

/** Segnaposto rosso come l'icona location_on di Flutter, senza immagini esterne. */
const icona = L.divIcon({
  className: '',
  iconSize: [42, 42],
  iconAnchor: [21, 40],
  html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="42" height="42"><path fill="${COLORI.primario}" d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7m0 9.5a2.5 2.5 0 0 1 0-5 2.5 2.5 0 0 1 0 5"/></svg>`,
})

export default function MappaOspedali({ ospedali, onScelto }: { ospedali: Ospedale[]; onScelto: (o: Ospedale) => void }) {
  const punti = ospedali.filter((o): o is Ospedale & { lat: number; lng: number } => o.lat !== null && o.lng !== null)
  // Centro nella media dei punti, come la versione Flutter.
  const centro: [number, number] = [
    punti.reduce((s, o) => s + o.lat, 0) / punti.length,
    punti.reduce((s, o) => s + o.lng, 0) / punti.length,
  ]
  return (
    <MapContainer center={centro} zoom={12} style={{ flexGrow: 1, minHeight: 300 }}>
      <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© OpenStreetMap contributors" />
      {punti.map((o) => (
        <Marker key={o.id} position={[o.lat, o.lng]} icon={icona} eventHandlers={{ click: () => onScelto(o) }} />
      ))}
    </MapContainer>
  )
}
