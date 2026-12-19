import { useState } from 'react';

function App() {
  const [filters, setFilters] = useState({
    location: '',
    listing_type: 'rent',
    bedrooms: '',
    max_price: ''
  });

  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);

  const searchProperties = async () => {
    try {
      setLoading(true)
      setError('')

      const params = new URLSearchParams()

      Object.entries(filters).forEach(([key, value]) => {
        if (value !== '') {
          params.append(key, value)
        }
      })

      const response = await fetch(
        `http://127.0.0.1:8000/properties/search?${params.toString()}`
      )

      if (!response.ok) {
        throw new Error('Failed to fetch properties')
      }

      const data = await response.json()
      setProperties(data)
      setHasSearched(true)

    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <header className="border-b border-slate-800 px-8 py-5">
        <h1 className="text-2xl font-bold text-blue-400">
          SmartHome AI
        </h1>
        <p className="text-sm text-slate-400">
          Your AI Real Estate Assistant
        </p>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-10">
        <div className="mb-10">
          <p className="text-sm font-semibold uppercase tracking-widest text-blue-400">
            Smart property discovery
          </p>

          <h2 className="mt-3 text-3xl font-bold md:text-4xl">
            Find a place you'll love.
          </h2>

          <p className="mt-3 max-w-2xl text-slate-400">
            Discover properties that match your budget, location and lifestyle.
            Search manually or talk to our AI real estate assistant.
          </p>
        </div>
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-3">

          {/* Property Search */}
          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
            <h2 className="mb-4 text-xl font-semibold">
              Find Your Dream Home
            </h2>

            <div className="mb-4 space-y-4">
              <input
                type="text"
                placeholder="Enter location (e.g. Gurgaon)"
                value={filters.location}
                onChange={(e) =>
                  setFilters({ ...filters, location: e.target.value })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-800 p-3"
              />

              <select
                value={filters.listing_type}
                onChange={(e) =>
                  setFilters({ ...filters, listing_type: e.target.value })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-800 p-3"
              >
                <option value="rent">Rent</option>
                <option value="buy">Buy</option>
              </select>

              <input
                type="number"
                placeholder="Number of bedrooms (BHK)"
                value={filters.bedrooms}
                onChange={(e) =>
                  setFilters({ ...filters, bedrooms: e.target.value })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-800 p-3"
              />

              <input
                type="number"
                placeholder="Maximum budget (₹)"
                value={filters.max_price}
                onChange={(e) =>
                  setFilters({ ...filters, max_price: e.target.value })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-800 p-3"
              />

              <button
                onClick={searchProperties}
                disabled={loading}
                className="w-full rounded-xl bg-blue-600 px-5 py-3 font-semibold hover:bg-blue-700 disabled:opacity-50"
              >
                {loading ? 'Searching...' : 'Search Properties'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilters({
                    location: '',
                    listing_type: 'rent',
                    bedrooms: '',
                    max_price: ''
                  })
                  setProperties([])
                  setError('')
                  setHasSearched(false)
                }}
                className="mt-3 w-full rounded-xl border border-slate-700 px-5 py-3 font-medium text-slate-300 hover:bg-slate-800"
              >
                Clear Filters
              </button>
              {loading && (
                <p className="mt-3 text-center text-sm text-blue-400">
                  Finding properties that match your preferences...
                </p>
              )}

              {error && (
                <p className="mt-3 rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
                  {error}
                </p>
              )}
            </div>
            {error && (
                <p className="mt-4 text-red-400">{error}</p>
              )}

              {hasSearched && properties.length === 0 && !loading && (
                <p className="mt-4 text-slate-400">
                  No properties found. Try different search filters.
                </p>
              )}

              <div className="mt-6 space-y-4">
                {hasSearched && properties.length > 0 && (
                  <p className="text-sm font-medium text-slate-400">
                    {properties.length} properties found
                  </p>
                )}
                {properties.map((property) => (
                  <div
                      key={property.id}
                      className="overflow-hidden rounded-xl border border-slate-700 bg-slate-800"
                    >
                      <div className="flex h-36 items-center justify-center bg-slate-700">
                        {property.image_url ? (
                          <img
                            src={property.image_url}
                            alt={property.title}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="text-center text-slate-400">
                            <div className="text-4xl">🏠</div>
                            <p className="mt-2 text-sm">Property image unavailable</p>
                          </div>
                        )}
                      </div>

                      <div className="p-5">
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="text-lg font-semibold">
                            {property.title}
                          </h3>

                          <span className="rounded-full bg-blue-500/20 px-3 py-1 text-xs text-blue-400">
                            {property.listing_type}
                          </span>
                        </div>

                        <p className="mt-2 text-xl font-bold text-blue-400">
                          ₹{Number(property.price).toLocaleString('en-IN')}
                        </p>

                        <p className="mt-2 text-sm text-slate-400">
                          <span>📍 {property.location}</span>
                        </p>

                        <div className="mt-4 flex flex-wrap gap-4 border-t border-slate-700 pt-4 text-sm text-slate-300">
                          <span>🛏️ {property.bedrooms} BHK</span>
                          <span>🚿 {property.bathrooms} Bathrooms</span>
                          <span>📐 {property.area_sqft} sq.ft.</span>
                        </div>
                      </div>
                    </div>
                ))}
              </div>
          </section>

          {/* Voice Assistant */}
          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-8">
            <h2 className="mb-4 text-xl font-semibold">
              AI Voice Assistant
            </h2>

            <p className="mb-6 text-slate-400">
              Talk to our AI assistant in English, Hindi or Hinglish.
            </p>

            <div className="flex justify-center py-8">
              <button
                className="flex h-24 w-24 items-center justify-center rounded-full bg-blue-600 text-4xl shadow-lg shadow-blue-900/40 transition hover:scale-105 hover:bg-blue-700"
                title="Start voice conversation"
              >
                🎙️
              </button>
            </div>
            <div className="mt-4 text-center">
                <p className="font-medium text-white">
                  Ready to assist you
                </p>

                <p className="mt-2 text-xs text-slate-500">
                  English · हिंदी · Hinglish
                </p>

                <span className="mt-4 inline-flex items-center gap-2 rounded-full bg-slate-800 px-3 py-2 text-xs text-slate-400">
                  <span className="h-2 w-2 rounded-full bg-green-500"></span>
                  Voice assistant available
                </span>
              </div>

            <p className="text-center text-sm text-slate-400">
              Start a conversation
            </p>
          </section>

        </div>
      </main>
    </div>
  )
}

export default App;