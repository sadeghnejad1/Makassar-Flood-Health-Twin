// Admission control, not a provider-side billing ceiling. Reserve *before*
// starting work, with no retries or refunds on failed upstream requests.
// Google aggregates usage across projects sharing a billing account. Browser
// keys also need HTTP referrer, API and provider quota restrictions.
//
// D1 migration (run once, not on each request):
// CREATE TABLE IF NOT EXISTS twin_budget (
//   sku TEXT PRIMARY KEY NOT NULL, month TEXT NOT NULL, day TEXT NOT NULL,
//   monthly INTEGER NOT NULL, daily INTEGER NOT NULL, clients TEXT NOT NULL
// );
//
// https://developers.google.com/maps/billing-and-pricing/pricing
// Global pay-as-you-go list, checked 2026-12-20. Right column shows monthly
// free events, then USD per 1,000 additional events in the first paid tier.
// Format: [Pacific day, Pacific month, per IP address per day, units/request].
// Shared across the site. 3D root sessions are distinct from 2D tile requests.
const limits = {
  photo3d:   [ 24,  650,  4],    // Photorealistic 3D Tiles, root only
  maps3d:    [120, 3500, 24],    // Immersive Maps                  5,000 / $7
  city:      [120, 3500, 24],    // Dynamic Maps                   10,000 / $7
  street:    [100, 3000, 20],    // Dynamic Street View             5,000 / $14
  route:     [ 20,  600,  8],    // Routes Enterprise, polyline     1,000 / $15
  weather:   [120, 3500, 24],    // Weather Essentials             10,000 / $0.15
  air:       [120, 3500, 24],    // Air Quality, including tiles   10,000 / $5
  pollen:    [100, 3000, 20],    // Pollen                          5,000 / $10
  solar:     [120, 3500, 24],    // Solar Building Insights        10,000 / $10
  elevation: [100, 3000, 20],    // Elevation                       5,000 / $5
  timezone:  [120, 3500, 24],    // Time Zone                      10,000 / $5
  roads:     [100, 3000, 20],    // Roads, route traveled           5,000 / $10
  geocode:   [120, 3500, 24],    // Geocoding, both directions     10,000 / $5
  places:    [ 20,  600,  8],    // Nearby Pro 5,000/$32, guard Enterprise 1,000/$35
  geolocate: [100, 3000, 20],    // Geolocation                    10,000 / $5
  optimize:  [ 75, 2000, 25, 5], // Single vehicle, <=5 shipments   5,000 / $10
  aerial:    [ 60, 1500, 12],    // Aerial View                     5,000 / $16
  tiles:     [120, 3500, 24],    // One 2D image per request      100,000 / $0.60
}

const pacific = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit'
})

// One SQL write with a conditional update. Concurrent requests from different
// edge locations cannot independently observe the same remaining token.
// Older, delayed requests cannot roll the calendar back. Each SKU owns one
// bounded row. The first admission of the next day replaces its client map.
const charge = `
  INSERT INTO twin_budget (sku, month, day, monthly, daily, clients)
  VALUES (?, ?, ?, ?, ?, json_set('{}', ?, ?))
  ON CONFLICT(sku) DO UPDATE SET
    month = excluded.month, day = excluded.day,
    monthly = CASE WHEN month = excluded.month THEN monthly ELSE 0 END + excluded.monthly,
    daily = CASE WHEN day = excluded.day THEN daily ELSE 0 END + excluded.daily,
    clients = CASE WHEN day = excluded.day THEN
      json_set(clients, ?, coalesce(json_extract(clients, ?), 0) + excluded.daily)
      ELSE excluded.clients END
  WHERE day <= excluded.day AND month <= excluded.month
    AND (month < excluded.month OR monthly + excluded.monthly <= ?)
    AND (day < excluded.day OR daily + excluded.daily <= ?)
    AND (day < excluded.day OR coalesce(json_extract(clients, ?), 0) + excluded.daily <= ?)
`

export async function reserve(db, action, request, now = new Date(), pepper = '') {
  const sku = action === 'airTile' ? 'air' : action === 'reverse' ? 'geocode' : action
  if (typeof sku !== 'string' || !Object.hasOwn(limits, sku)) return false
  const [daily, monthly, perClient, units = 1] = limits[sku]
  const parts = Object.fromEntries(pacific.formatToParts(now).map(p => [p.type, p.value]))
  const month = parts.year + '-' + parts.month
  const day = month + '-' + parts.day

  // Only trust the edge-provided header. Missing IPs share a single bucket.
  // An optional private salt also discourages offline address guessing.
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown'
  const bytes = new TextEncoder().encode(JSON.stringify([pepper, sku, day, ip]))
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes), 0, 12)
  const path = '$.c' + Array.from(digest, b => b.toString(16).padStart(2, '0')).join('')
  const result = await db.prepare(charge).bind(
    sku, month, day, units, units, path, units, path, path, monthly, daily, path, perClient
  ).run()
  if (!result?.success || ![0, 1].includes(result.meta?.changes)) {
    throw Error('Usage accounting unavailable')
  }
  return result.meta.changes === 1
}
