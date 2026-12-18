import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMapCanvas,
  Pin,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, where, deleteDoc } from 'firebase/firestore';
import {
  Clock,
  Compass,
  ExternalLink,
  Heart,
  MapPin,
  Navigation,
  Search,
  Star,
  Store,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { db, generateId, handleFirestoreError, isFirebaseConfigured, OperationType } from '../../lib/firebase';
import { navigateTo } from '../../lib/router';
import type { ReviewRecord, Shop } from '../../types/qrprint';

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function ShopMarker({
  shop,
  selected,
  onSelect,
  onClose,
}: {
  shop: Shop;
  selected: boolean;
  onSelect: () => void;
  onClose: () => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  if (typeof shop.lat !== 'number' || typeof shop.lng !== 'number') return null;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: shop.lat, lng: shop.lng }}
        onClick={onSelect}
        title={shop.shopName}
      >
        <Pin
          background={selected ? '#064E3B' : '#059669'}
          borderColor="#FFFFFF"
          glyphColor="#FFFFFF"
        />
      </AdvancedMarker>
      {selected && marker && (
        <InfoWindow anchor={marker} onCloseClick={onClose}>
          <div className="max-w-xs space-y-2 p-1">
            <div>
              <h3 className="text-sm font-bold text-slate-900">{shop.shopName}</h3>
              <p className="text-xs text-slate-600">
                {shop.city}
                {shop.pinCode ? ` · ${shop.pinCode}` : ''}
              </p>
            </div>
            {shop.address && <p className="text-xs text-slate-500">{shop.address}</p>}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => navigateTo(`/shop/${shop.slug}`)}
                className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
              >
                Send Files
              </button>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <span>Directions</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export function FindShopsPage() {
  const { firebaseUser, profile, signInWithGoogle } = useAuth();
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  const [shops, setShops] = useState<Shop[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locationMsg, setLocationMsg] = useState<string | null>(null);
  const [selectedShop, setSelectedShop] = useState<Shop | null>(null);
  const [viewMode, setViewMode] = useState<'SPLIT' | 'LIST'>('SPLIT');

  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  const loadShops = useCallback(async () => {
    if (!isFirebaseConfigured || !db) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const q = query(
        collection(db, 'shops'),
        where('approvalStatus', '==', 'APPROVED'),
        where('status', '==', 'ACTIVE'),
        where('isPublic', '==', true)
      );
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => d.data() as Shop);
      setShops(list);
      if (list.length > 0 && !selectedShop) {
        setSelectedShop(list[0]);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'shops');
    } finally {
      setLoading(false);
    }
  }, [selectedShop]);

  useEffect(() => {
    void loadShops();
  }, [loadShops]);

  useEffect(() => {
    if (!firebaseUser) {
      setFollowingIds(new Set());
      return;
    }
    const fetchFollowers = async () => {
      try {
        const snap = await getDocs(
          query(collection(db, 'shopFollowers'), where('customerId', '==', firebaseUser.uid))
        );
        setFollowingIds(new Set(snap.docs.map((d) => d.data().shopId as string)));
      } catch {
        // Ignore follower read error
      }
    };
    void fetchFollowers();
  }, [firebaseUser]);

  useEffect(() => {
    if (!selectedShop) {
      setReviews([]);
      return;
    }
    const loadReviews = async () => {
      try {
        const snap = await getDocs(query(collection(db, 'reviews'), where('shopId', '==', selectedShop.id)));
        setReviews(snap.docs.map((d) => d.data() as ReviewRecord));
      } catch {
        setReviews([]);
      }
    };
    void loadReviews();
  }, [selectedShop]);

  const requestUserGps = () => {
    if (!navigator.geolocation) {
      setLocationMsg('Geolocation is unavailable in this browser. Search by city or PIN code.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocationMsg('Showing distance from your current location.');
      },
      () => {
        setLocationMsg('Location permission declined. Enter your city, area, or PIN code instead.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const categories = useMemo(() => {
    const set = new Set<string>(['ALL']);
    shops.forEach((s) => {
      if (s.category) set.add(s.category);
    });
    return Array.from(set);
  }, [shops]);

  const filteredShops = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = shops
      .filter((s) => {
        if (onlyOpen && s.isOpen === false) return false;
        if (selectedCategory !== 'ALL' && s.category !== selectedCategory) return false;
        if (!q) return true;
        return (
          s.shopName.toLowerCase().includes(q) ||
          s.city.toLowerCase().includes(q) ||
          (s.pinCode || '').toLowerCase().includes(q) ||
          (s.address || '').toLowerCase().includes(q)
        );
      })
      .map((s) => ({
        shop: s,
        distanceKm:
          userLocation && typeof s.lat === 'number' && typeof s.lng === 'number'
            ? haversineKm(userLocation.lat, userLocation.lng, s.lat, s.lng)
            : null,
      }));

    if (userLocation) {
      list.sort((a, b) => (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999));
    }
    return list;
  }, [shops, searchTerm, onlyOpen, selectedCategory, userLocation]);

  const toggleFollow = async (shop: Shop) => {
    if (!firebaseUser) {
      await signInWithGoogle('CUSTOMER');
      return;
    }
    const followId = `${shop.id}_${firebaseUser.uid}`;
    const ref = doc(db, 'shopFollowers', followId);
    try {
      if (followingIds.has(shop.id)) {
        await deleteDoc(ref);
        setFollowingIds((prev) => {
          const next = new Set(prev);
          next.delete(shop.id);
          return next;
        });
      } else {
        await setDoc(ref, {
          id: followId,
          shopId: shop.id,
          shopName: shop.shopName,
          shopSlug: shop.slug,
          customerId: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setFollowingIds((prev) => new Set(prev).add(shop.id));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `shopFollowers/${followId}`);
    }
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedShop) return;
    if (!firebaseUser) {
      await signInWithGoogle('CUSTOMER');
      return;
    }
    setSavingReview(true);
    const revId = generateId('rev');
    try {
      const revData: Omit<ReviewRecord, 'createdAt' | 'updatedAt'> = {
        id: revId,
        shopId: selectedShop.id,
        customerId: firebaseUser.uid,
        customerName: profile?.fullName || firebaseUser.displayName || 'Customer',
        rating: reviewRating,
        comment: reviewComment.trim(),
      };
      await setDoc(doc(db, 'reviews', revId), {
        ...revData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setReviews((prev) => [revData, ...prev]);
      setReviewComment('');

      // Refresh shop rating average cleanly
      const shopRef = doc(db, 'shops', selectedShop.id);
      const shopSnap = await getDoc(shopRef);
      if (shopSnap.exists()) {
        const current = shopSnap.data() as Shop;
        const oldCount = current.ratingCount || 0;
        const oldAvg = current.ratingAvg || 5;
        const newCount = oldCount + 1;
        const newAvg = Math.round(((oldAvg * oldCount + reviewRating) / newCount) * 10) / 10;
        await setDoc(
          shopRef,
          { ratingAvg: newAvg, ratingCount: newCount, updatedAt: serverTimestamp() },
          { merge: true }
        );
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `reviews/${revId}`);
    } finally {
      setSavingReview(false);
    }
  };

  const mapCenter = useMemo(() => {
    if (selectedShop && typeof selectedShop.lat === 'number' && typeof selectedShop.lng === 'number') {
      return { lat: selectedShop.lat, lng: selectedShop.lng };
    }
    if (userLocation) return userLocation;
    const firstWithCoords = filteredShops.find(
      (item) => typeof item.shop.lat === 'number' && typeof item.shop.lng === 'number'
    );
    if (firstWithCoords) {
      return { lat: firstWithCoords.shop.lat!, lng: firstWithCoords.shop.lng! };
    }
    return { lat: 19.076, lng: 72.8777 }; // Mumbai default center
  }, [selectedShop, userLocation, filteredShops]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      {/* Header + Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Shop Discovery</p>
          <h1 className="mt-1 text-3xl font-extrabold text-slate-900">Find Nearby Printing Shops</h1>
          <p className="text-sm text-slate-600 mt-1">
            Search verified QRPrint counters by city, area, or PIN code and upload files before you even arrive.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={requestUserGps}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
          >
            <Compass className="h-3.5 w-3.5" />
            <span>Near My GPS</span>
          </button>
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('SPLIT')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                viewMode === 'SPLIT' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              Map + List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('LIST')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                viewMode === 'LIST' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              List Only
            </button>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search shop name, city (e.g. Pune, Bengaluru), or 6-digit PIN code..."
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
          />
        </div>
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c === 'ALL' ? 'All Categories' : c}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setOnlyOpen((p) => !p)}
          className={`rounded-lg border px-3.5 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer ${
            onlyOpen
              ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          {onlyOpen ? 'Showing Open Now' : 'Open Now Only'}
        </button>
      </div>

      {locationMsg && <p className="text-xs text-slate-600">{locationMsg}</p>}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
          Loading verified QRPrint shops...
        </div>
      ) : filteredShops.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center space-y-3">
          <Store className="h-10 w-10 text-slate-400 mx-auto" />
          <h2 className="text-lg font-bold text-slate-900">No matching shops found</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {shops.length === 0
              ? 'Be the first printing shop in your city to join QRPrint!'
              : 'Try clearing your search filter or searching another city or PIN code.'}
          </p>
          <button
            type="button"
            onClick={() => navigateTo('/register-shop')}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            Register Your Print Shop
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Shop List */}
          <div className={`${viewMode === 'SPLIT' ? 'lg:col-span-5' : 'lg:col-span-7'} space-y-3 max-h-[640px] overflow-y-auto pr-1`}>
            {filteredShops.map(({ shop, distanceKm }) => {
              const isSelected = selectedShop?.id === shop.id;
              const isFollowing = followingIds.has(shop.id);
              return (
                <div
                  key={shop.id}
                  onClick={() => setSelectedShop(shop)}
                  className={`rounded-xl border p-4 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-emerald-600 bg-emerald-50/40'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">{shop.shopName}</h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {shop.category || 'Print Shop'} · {shop.city}
                        {shop.pinCode ? ` ${shop.pinCode}` : ''}
                        {distanceKm !== null ? ` · ${distanceKm.toFixed(1)} km away` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void toggleFollow(shop);
                      }}
                      className={`p-1.5 rounded-lg border cursor-pointer ${
                        isFollowing
                          ? 'border-rose-200 bg-rose-50 text-rose-600'
                          : 'border-slate-200 text-slate-400 hover:text-slate-600'
                      }`}
                      title={isFollowing ? 'Unfollow shop' : 'Follow shop'}
                    >
                      <Heart className={`h-4 w-4 ${isFollowing ? 'fill-rose-500' : ''}`} />
                    </button>
                  </div>

                  {shop.address && <p className="mt-2 text-xs text-slate-500 line-clamp-2">{shop.address}</p>}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Clock className="h-3.5 w-3.5 text-emerald-600" />
                        {shop.isOpen === false ? 'Closed' : 'Open'}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium tabular-nums">
                        <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-400" />
                        {(shop.ratingAvg ?? 5).toFixed(1)} ({shop.ratingCount ?? 0})
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {typeof shop.lat === 'number' && typeof shop.lng === 'number' && (
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Navigation className="h-3 w-3" />
                          <span>Directions</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigateTo(`/shop/${shop.slug}`);
                        }}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-3 py-1 font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        <Upload className="h-3 w-3" />
                        <span>Send Files</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Interactive Google Map + Selected Shop Preview */}
          <div className={`${viewMode === 'SPLIT' ? 'lg:col-span-7' : 'lg:col-span-5'} space-y-5`}>
            {viewMode === 'SPLIT' && (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 h-[380px]">
                {mapsApiKey ? (
                  <APIProvider apiKey={mapsApiKey}>
                    <GoogleMapCanvas
                      style={{ width: '100%', height: '100%' }}
                      defaultCenter={mapCenter}
                      center={mapCenter}
                      defaultZoom={12}
                      mapId="DEMO_MAP_ID"
                      internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                      gestureHandling="greedy"
                    >
                      {filteredShops.map(({ shop }) => (
                        <ShopMarker
                          key={shop.id}
                          shop={shop}
                          selected={selectedShop?.id === shop.id}
                          onSelect={() => setSelectedShop(shop)}
                          onClose={() => setSelectedShop(null)}
                        />
                      ))}
                    </GoogleMapCanvas>
                  </APIProvider>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center p-6 text-center text-sm text-slate-600">
                    <MapPin className="h-8 w-8 text-emerald-600 mb-2" />
                    <p className="font-semibold text-slate-900">Google Maps API Key Required for Interactive Map</p>
                    <p className="text-xs text-slate-500 mt-1">
                      You can still browse all verified print shops and open external directions from the list.
                    </p>
                  </div>
                )}
              </div>
            )}

            {selectedShop && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">{selectedShop.shopName}</h2>
                    <p className="text-xs text-slate-600">
                      {selectedShop.address || selectedShop.city} · Hours: {selectedShop.openingHours || '9 AM – 9 PM'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo(`/shop/${selectedShop.slug}`)}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 shrink-0 cursor-pointer"
                  >
                    Open Upload Portal
                  </button>
                </div>

                {/* Reviews Section */}
                <div className="border-t border-slate-100 pt-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Customer Reviews</h3>
                  {reviews.length === 0 ? (
                    <p className="text-xs text-slate-500">No reviews yet. Be the first to review after printing!</p>
                  ) : (
                    <div className="space-y-2 max-h-40 overflow-y-auto">
                      {reviews.slice(0, 5).map((r) => (
                        <div key={r.id} className="rounded-lg bg-slate-50 px-3 py-2 text-xs">
                          <div className="flex items-center justify-between font-semibold text-slate-800">
                            <span>{r.customerName}</span>
                            <span className="text-amber-600">★ {r.rating}/5</span>
                          </div>
                          {r.comment && <p className="text-slate-600 mt-1">{r.comment}</p>}
                        </div>
                      ))}
                    </div>
                  )}

                  <form onSubmit={submitReview} className="flex flex-col sm:flex-row gap-2 pt-1">
                    <select
                      value={reviewRating}
                      onChange={(e) => setReviewRating(Number(e.target.value))}
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    >
                      <option value={5}>5 Stars</option>
                      <option value={4}>4 Stars</option>
                      <option value={3}>3 Stars</option>
                      <option value={2}>2 Stars</option>
                      <option value={1}>1 Star</option>
                    </select>
                    <input
                      type="text"
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder={firebaseUser ? 'Write a quick review...' : 'Sign in with Google to leave a review'}
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-emerald-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={savingReview}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      {firebaseUser ? (savingReview ? 'Saving...' : 'Post Review') : 'Sign In & Rate'}
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
