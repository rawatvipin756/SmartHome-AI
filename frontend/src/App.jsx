import { useState, useEffect } from 'react';
import { RoomEvent } from 'livekit-client';
import {
  LiveKitRoom,
  RoomAudioRenderer,
  useRoomContext
} from '@livekit/components-react';

function PropertyResultsListener({ onPropertiesReceived }) {
  const room = useRoomContext();

  useEffect(() => {
    const handleData = (payload, participant, kind, topic) => {
      if (topic !== 'property-search') return;

      try {
        const message = JSON.parse(
          new TextDecoder().decode(payload)
        );

        if (
          message.type === 'property_search_results' &&
          Array.isArray(message.properties)
        ) {
          onPropertiesReceived(message.properties);
          console.log('Voice search results:', message.properties);
        }
      } catch (error) {
        console.error('Failed to read property results:', error);
      }
    };

    room.on(RoomEvent.DataReceived, handleData);

    return () => {
      room.off(RoomEvent.DataReceived, handleData);
    };
  }, [room, onPropertiesReceived]);

  return null;
}

function App() {
  const [filters, setFilters] = useState({
    location: '',
    listing_type: 'rent',
    bedrooms: '',
    max_price: ''
  });

  const [properties, setProperties] = useState([]);
  const [selectedProperty, setSelectedProperty] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [token, setToken] = useState('');
  const [serverUrl, setServerUrl] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const [voiceStatus, setVoiceStatus] = useState('Ready to assist you');
  const [connecting, setConnecting] = useState(false);
  const [leadForm, setLeadForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    preferred_language: 'hindi',
    listing_type: 'rent',
    preferred_location: '',
    min_budget: '',
    max_budget: '',
    preferred_bedrooms: '',
    purchase_timeline: ''
  });

  const [leadLoading, setLeadLoading] = useState(false);
  const [leadMessage, setLeadMessage] = useState('');
  const [leadError, setLeadError] = useState('');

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


  const submitLead = async (e) => {
    e.preventDefault();

    try {
      setLeadLoading(true);
      setLeadMessage('');
      setLeadError('');

      const response = await fetch('http://127.0.0.1:8000/leads', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...leadForm,
          min_budget: leadForm.min_budget ? Number(leadForm.min_budget) : null,
          max_budget: leadForm.max_budget ? Number(leadForm.max_budget) : null,
          preferred_bedrooms: leadForm.preferred_bedrooms
            ? Number(leadForm.preferred_bedrooms)
            : null,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || 'Failed to submit lead');
      }

      setLeadMessage('Your details have been submitted successfully!');

      setLeadForm({
        full_name: '',
        phone: '',
        email: '',
        preferred_language: 'hindi',
        listing_type: 'rent',
        preferred_location: '',
        min_budget: '',
        max_budget: '',
        preferred_bedrooms: '',
        purchase_timeline: '',
      });

    } catch (err) {
      setLeadError(err.message);
    } finally {
      setLeadLoading(false);
    }
  };


  const connectVoiceAssistant = async () => {
    try {
      setConnecting(true);
      setVoiceError('');
      setVoiceStatus('Connecting...');

      const response = await fetch(
        'http://127.0.0.1:8000/livekit/token',
        { method: 'POST' }
      );

      if (!response.ok) {
        throw new Error('Could not generate LiveKit token');
      }

      const data = await response.json();

      setServerUrl(data.server_url);
      setToken(data.participant_token);
      setVoiceStatus('Joining voice conversation...');
    } catch (err) {
      setVoiceError(err.message);
      setVoiceStatus('Connection failed');
    } finally {
      setConnecting(false);
    }
  };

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
                    className="group overflow-hidden rounded-2xl border border-slate-700 bg-slate-800 shadow-lg transition duration-300 hover:-translate-y-1 hover:border-blue-500/60 hover:shadow-blue-500/10"
                  >
                    {/* Property Image */}
                    <div className="relative h-52 overflow-hidden bg-slate-700">
                      <img
                        src={property.image_url || ""}
                        alt={property.title}
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />

                      <span className="absolute left-3 top-3 rounded-full bg-blue-600 px-3 py-1 text-xs font-semibold uppercase text-white shadow">
                        {property.listing_type}
                      </span>

                      <span className="absolute bottom-3 right-3 rounded-lg bg-slate-950/80 px-3 py-1 text-xs text-white">
                        {property.property_type}
                      </span>
                    </div>

                    {/* Property Information */}
                    <div className="p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="text-lg font-bold text-white">
                            {property.title}
                          </h3>

                          <p className="mt-2 text-sm text-slate-400">
                            📍 {property.location}
                          </p>
                        </div>
                      </div>

                      {/* Price */}
                      <div className="mt-4">
                        <p className="text-2xl font-bold text-blue-400">
                          ₹{Number(property.price).toLocaleString("en-IN")}
                        </p>
                        <p className="text-xs text-slate-500">
                          {property.listing_type === "rent"
                            ? "Monthly rent"
                            : "Property price"}
                        </p>
                      </div>

                      {/* Property Features */}
                      <div className="mt-5 grid grid-cols-3 gap-2 border-y border-slate-700 py-4">
                        <div className="text-center">
                          <p className="text-lg">🛏️</p>
                          <p className="mt-1 text-sm font-semibold text-white">
                            {property.bedrooms} BHK
                          </p>
                        </div>

                        <div className="text-center">
                          <p className="text-lg">🚿</p>
                          <p className="mt-1 text-sm font-semibold text-white">
                            {property.bathrooms}
                          </p>
                          <p className="text-xs text-slate-500">Bathrooms</p>
                        </div>

                        <div className="text-center">
                          <p className="text-lg">📐</p>
                          <p className="mt-1 text-sm font-semibold text-white">
                            {property.area_sqft}
                          </p>
                          <p className="text-xs text-slate-500">Sq.ft.</p>
                        </div>
                      </div>

                      {/* Amenities */}
                      <div className="mt-4">
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                          Amenities
                        </p>

                        <div className="flex flex-wrap gap-2">
                          {(property.amenities || []).slice(0, 3).map((amenity, index) => (
                            <span
                              key={index}
                              className="rounded-full bg-slate-700 px-3 py-1 text-xs text-slate-300"
                            >
                              {amenity}
                            </span>
                          ))}

                          {(property.amenities || []).length === 0 && (
                            <span className="text-xs text-slate-500">
                              No amenities listed
                            </span>
                          )}
                        </div>
                      </div>

                      {/* View Details */}
                      <button
                        onClick={() => setSelectedProperty(property)}
                        className="mt-5 w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white transition hover:bg-blue-500"
                      >
                        View Details →
                      </button>
                    </div>
                  </div>
                ))}
                </div>
                </section>
                
          {selectedProperty && (
            <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/95 p-4 sm:p-8">
              <div className="mx-auto max-w-5xl rounded-2xl border border-slate-700 bg-slate-900 p-5 sm:p-8">

                {/* Header */}
                <div className="mb-6 flex items-center justify-between">
                  <h2 className="text-2xl font-bold text-white">
                    Property Details
                  </h2>

                  <button
                    onClick={() => setSelectedProperty(null)}
                    className="rounded-lg bg-slate-700 px-4 py-2 text-white hover:bg-slate-600"
                  >
                    ✕ Close
                  </button>
                </div>

                {/* Image */}
                <div className="h-64 overflow-hidden rounded-xl bg-slate-800 sm:h-96">
                  <img
                    src={selectedProperty.image_url}
                    alt={selectedProperty.title}
                    className="h-full w-full object-cover"
                  />
                </div>

                {/* Property Information */}
                <div className="mt-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-2xl font-bold text-white">
                      {selectedProperty.title}
                    </h3>

                    <span className="rounded-full bg-blue-500/20 px-4 py-2 text-sm font-semibold uppercase text-blue-400">
                      {selectedProperty.listing_type}
                    </span>
                  </div>

                  <p className="mt-3 text-slate-400">
                    📍 {selectedProperty.location}
                  </p>

                  <p className="mt-5 text-3xl font-bold text-blue-400">
                    ₹{Number(selectedProperty.price).toLocaleString("en-IN")}
                  </p>

                  {/* Features */}
                  <div className="mt-6 grid grid-cols-2 gap-4 border-y border-slate-700 py-6 sm:grid-cols-3">
                    <div>
                      <p className="text-sm text-slate-400">Bedrooms</p>
                      <p className="mt-1 font-semibold text-white">
                        {selectedProperty.bedrooms} BHK
                      </p>
                    </div>

                    <div>
                      <p className="text-sm text-slate-400">Bathrooms</p>
                      <p className="mt-1 font-semibold text-white">
                        {selectedProperty.bathrooms}
                      </p>
                    </div>

                    <div>
                      <p className="text-sm text-slate-400">Area</p>
                      <p className="mt-1 font-semibold text-white">
                        {selectedProperty.area_sqft} sq.ft.
                      </p>
                    </div>

                    <div>
                      <p className="text-sm text-slate-400">Property Type</p>
                      <p className="mt-1 font-semibold text-white">
                        {selectedProperty.property_type}
                      </p>
                    </div>
                  </div>

                  {/* Amenities */}
                  <div className="mt-6">
                    <h4 className="text-lg font-semibold text-white">
                      Amenities
                    </h4>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {(selectedProperty.amenities || []).map((amenity, index) => (
                        <span
                          key={index}
                          className="rounded-full bg-slate-800 px-4 py-2 text-sm text-slate-300"
                        >
                          {amenity}
                        </span>
                      ))}
                    </div>
                  </div>

                </div>
              </div>
            </div>
          )}


          {/* Lead Capture Form */}
          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
            <h2 className="mb-2 text-xl font-semibold">
              Get Your Dream Property
            </h2>

            <p className="mb-5 text-sm text-slate-400">
              Share your preferences and our team will contact you.
            </p>

            <form onSubmit={submitLead} className="space-y-4">

              <input
                type="text"
                placeholder="Full Name"
                required
                value={leadForm.full_name}
                onChange={(e) =>
                  setLeadForm({ ...leadForm, full_name: e.target.value })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-800 p-3"
              />

              <input
                type="tel"
                placeholder="Phone Number"
                required
                value={leadForm.phone}
                onChange={(e) =>
                  setLeadForm({ ...leadForm, phone: e.target.value })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-800 p-3"
              />

              <input
                type="email"
                placeholder="Email Address"
                value={leadForm.email}
                onChange={(e) =>
                  setLeadForm({ ...leadForm, email: e.target.value })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-800 p-3"
              />

              <select
                value={leadForm.preferred_language}
                onChange={(e) =>
                  setLeadForm({ ...leadForm, preferred_language: e.target.value })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-800 p-3"
              >
                <option value="hindi">Hindi</option>
                <option value="english">English</option>
                <option value="hinglish">Hinglish</option>
              </select>

              <select
                value={leadForm.listing_type}
                onChange={(e) =>
                  setLeadForm({ ...leadForm, listing_type: e.target.value })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-800 p-3"
              >
                <option value="rent">Looking to Rent</option>
                <option value="buy">Looking to Buy</option>
              </select>

              <input
                type="text"
                placeholder="Preferred Location"
                required
                value={leadForm.preferred_location}
                onChange={(e) =>
                  setLeadForm({ ...leadForm, preferred_location: e.target.value })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-800 p-3"
              />

              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  placeholder="Min Budget ₹"
                  value={leadForm.min_budget}
                  onChange={(e) =>
                    setLeadForm({ ...leadForm, min_budget: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-700 bg-slate-800 p-3"
                />

                <input
                  type="number"
                  placeholder="Max Budget ₹"
                  value={leadForm.max_budget}
                  onChange={(e) =>
                    setLeadForm({ ...leadForm, max_budget: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-700 bg-slate-800 p-3"
                />
              </div>

              <input
                type="number"
                placeholder="Preferred Bedrooms (BHK)"
                value={leadForm.preferred_bedrooms}
                onChange={(e) =>
                  setLeadForm({ ...leadForm, preferred_bedrooms: e.target.value })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-800 p-3"
              />

              <input
                type="text"
                placeholder="Purchase Timeline (e.g. Within 1 month)"
                value={leadForm.purchase_timeline}
                onChange={(e) =>
                  setLeadForm({ ...leadForm, purchase_timeline: e.target.value })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-800 p-3"
              />

              <button
                type="submit"
                disabled={leadLoading}
                className="w-full rounded-xl bg-blue-600 px-5 py-3 font-semibold hover:bg-blue-700 disabled:opacity-50"
              >
                {leadLoading ? 'Submitting...' : 'Submit Your Details'}
              </button>

              {leadMessage && (
                <p className="text-sm text-green-400">{leadMessage}</p>
              )}

              {leadError && (
                <p className="text-sm text-red-400">{leadError}</p>
              )}

            </form>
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
                onClick={connectVoiceAssistant}
                disabled={connecting || !!token}
                className="flex h-24 w-24 items-center justify-center rounded-full bg-blue-600 text-4xl shadow-lg shadow-blue-900/40 transition hover:scale-105 hover:bg-blue-700 disabled:opacity-50"
                title="Start voice conversation"
              >
                🎙️
              </button>
            </div>

            <div className="mt-4 text-center">
              <p className="font-medium text-white">
                {voiceStatus}
              </p>

              <p className="mt-2 text-xs text-slate-500">
                English · हिंदी · Hinglish
              </p>

              {voiceError && (
                <p className="mt-3 text-sm text-red-400">
                  {voiceError}
                </p>
              )}

              {token && (
                <button
                  onClick={() => {
                    setToken('');
                    setServerUrl('');
                    setVoiceStatus('Ready to assist you');
                  }}
                  className="mt-5 rounded-xl border border-red-500/40 px-5 py-2 text-sm text-red-400 hover:bg-red-500/10"
                >
                  Disconnect
                </button>
              )}
            </div>

            <p className="mt-6 text-center text-sm text-slate-400">
              {token ? 'Voice session connected' : 'Start a conversation'}
            </p>

            {token && (
              <LiveKitRoom
                serverUrl={serverUrl}
                token={token}
                connect={true}
                audio={true}
                video={false}
                onConnected={() => setVoiceStatus('Connected — speak now!')}
                onDisconnected={() => {
                  setToken('');
                  setServerUrl('');
                  setVoiceStatus('Disconnected');
                }}
                onError={(error) => setVoiceError(error.message)}
              >
                <RoomAudioRenderer />
                <PropertyResultsListener onPropertiesReceived={setProperties} />
              </LiveKitRoom>
            )}
          </section>

        </div>
      </main>
    </div>
  )
}

export default App;