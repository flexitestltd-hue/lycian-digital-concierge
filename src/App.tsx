import { useState, useEffect, useMemo } from "react";
import { RotateCcw } from "lucide-react";
import { SecureLanding } from "@/components/SecureLanding";
import { VillaGuide } from "@/components/VillaGuide";
import { PinGate } from "@/components/PinGate";
import { Toast } from "@/components/Toast";
import { AdminDashboard } from "@/components/AdminDashboard";
import { DepartureView } from "@/components/DepartureView";
import { LanguageProvider, useLanguage } from "@/lib/i18n";
import {
  subscribeToVillas,
  subscribeToRecommendations,
  subscribeToCollections,
  subscribeToSettings,
  subscribeToBooking,
  subscribeToBookings,
  updateVilla,
  updateCollection,
  updateSettings,
  updateConciergePartner,
  verifyBooking,
  updateBookingStatus,
  seedVillasIfEmpty,
  seedRecommendationsIfEmpty,
  seedDirectoryIfEmpty,
  getAdminPin,
  resetAllBookingsToPreArrival,
} from "@/lib/database";
import { subscribeToConciergePartners } from "@/lib/conciergePartners";
import type {
  Villa,
  Recommendation,
  ConciergePartner,
  CollectionMeta,
  ConciergeSettings,
  Booking,
  VillaUpdate,
  CollectionUpdate,
  SettingsUpdate,
  ConciergePartnerUpdate,
} from "@/lib/types";

type AppView = "login" | "villa" | "departed" | "admin";

function AppContent() {
  const { t } = useLanguage();
  const [view, setView] = useState<AppView>("login");
  const [villas, setVillas] = useState<Villa[]>([]);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [conciergePartners, setConciergePartners] = useState<ConciergePartner[]>([]);
  const [collections, setCollections] = useState<CollectionMeta[]>([]);
  const [settings, setSettings] = useState<ConciergeSettings | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [allBookings, setAllBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showPinGate, setShowPinGate] = useState(false);
  const [showAdminDashboard, setShowAdminDashboard] = useState(false);
  const [adminPin, setAdminPin] = useState("1234");
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await seedVillasIfEmpty();
        await seedRecommendationsIfEmpty();
        await seedDirectoryIfEmpty();
        const pin = await getAdminPin();
        if (!cancelled) setAdminPin(pin);
      } catch (err) {
        console.error("Seeding error:", err);
      } finally {
        if (!cancelled) setSeeding(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (seeding) return;

    const unsubVillas = subscribeToVillas(
      (data) => { setVillas(data); setLoading(false); setError(null); },
      (err) => { setError(err.message); setLoading(false); }
    );
    const unsubRecs = subscribeToRecommendations(
      (data) => setRecommendations(data),
      (err) => console.error("Recommendations error:", err)
    );
    const unsubPartners = subscribeToConciergePartners(
      (data) => setConciergePartners(data),
      (err) => console.error("Concierge partners error:", err)
    );
    const unsubCols = subscribeToCollections(
      (data) => setCollections(data),
      (err) => console.error("Collections error:", err)
    );
    const unsubSettings = subscribeToSettings(
      (data) => setSettings(data),
      (err) => console.error("Settings error:", err)
    );
    const unsubBookings = subscribeToBookings(
      (data) => setAllBookings(data),
      (err) => console.error("Bookings error:", err)
    );

    return () => {
      unsubVillas();
      unsubRecs();
      unsubPartners();
      unsubCols();
      unsubSettings();
      unsubBookings();
    };
  }, [seeding]);

  useEffect(() => {
    if (!booking) return;
    const unsub = subscribeToBooking(
      booking.id,
      (data) => {
        setBooking(data);
        if (data?.status === "departed" && view === "villa") {
          setView("departed");
        }
      },
      (err) => console.error("Booking subscription error:", err)
    );
    return unsub;
  }, [booking?.id]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [view]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  const selectedVilla = useMemo(() => {
    if (!booking) return null;
    return villas.find((v) => v.id === booking.villa_id) || null;
  }, [booking, villas]);

  async function handleLogin(bookingRef: string, securityPin: string): Promise<boolean> {
    const result = await verifyBooking(bookingRef, securityPin);
    if (!result) return false;
    setBooking(result);
    setView(result.status === "departed" ? "departed" : "villa");
    return true;
  }

  function handleLogout() {
    setBooking(null);
    setView("login");
  }

  function handleAdminClick() {
    if (isAdmin) {
      setIsAdmin(false);
      setShowAdminDashboard(false);
      setToast("Admin mode disabled");
    } else {
      setShowPinGate(true);
    }
  }

  function handlePinSuccess() {
    setShowPinGate(false);
    setIsAdmin(true);
    setShowAdminDashboard(true);
    setToast("Admin mode enabled");
  }

  async function handleUpdateVilla(id: string, updates: VillaUpdate) {
    await updateVilla(id, updates);
    setToast(t.admin.updated);
  }

  async function handleUpdateCollection(id: string, updates: CollectionUpdate) {
    await updateCollection(id, updates);
    setToast(t.admin.updated);
  }

  async function handleUpdateSettings(updates: SettingsUpdate) {
    await updateSettings(updates);
    setToast(t.admin.updated);
  }

  async function handleUpdatePartner(id: string, updates: ConciergePartnerUpdate) {
    await updateConciergePartner(id, updates);
    setToast(t.admin.updated);
  }

  async function handleArrival() {
    if (!booking) return;
    await updateBookingStatus(booking.id, "arrived");
    setToast(t.arrival.arrived);
  }

  async function handleDeparture() {
    if (!booking) return;
    await updateBookingStatus(booking.id, "departed");
    setToast(t.arrival.departed);
  }

  function handleDemoReset() {
    try {
      resetAllBookingsToPreArrival();
    } catch {
      /* database reset is best-effort during demo */
    }

    ["guest_session", "arrival_status", "booking_ref", "checkout_state"].forEach((key) => {
      localStorage.removeItem(key);
    });
    Object.keys(localStorage).forEach((key) => {
      if (key.startsWith("arrived_") || key.startsWith("guest_phone_")) {
        localStorage.removeItem(key);
      }
    });

    window.location.reload();
  }

  if (seeding || (loading && view !== "login")) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-sand-50">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-teal-200 border-t-teal-700 rounded-full animate-spin mx-auto" />
          <p className="mt-4 text-sand-600 font-serif text-lg">{t.brand}</p>
        </div>
      </div>
    );
  }

  if (error && view !== "login") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-sand-50">
        <div className="text-center max-w-md px-4">
          <p className="text-red-600 font-medium">Unable to load the portal</p>
          <p className="text-sand-600 text-sm mt-2">{error}</p>
          <button onClick={handleLogout} className="mt-4 text-teal-700 font-medium hover:underline text-sm">
            Return to login
          </button>
        </div>
      </div>
    );
  }

  const defaultSettings: ConciergeSettings = {
    id: "global",
    admin_pin: "1234",
    brand_name: "The Lycian Collection",
    default_host_phone: "",
    default_emergency_contact: "",
    hero_image: "",
  };

  return (
    <div className="min-h-screen bg-sand-50">
      {view === "login" && (
        <SecureLanding
          onLogin={handleLogin}
          onAdminClick={handleAdminClick}
          heroImage={settings?.hero_image || ""}
        />
      )}

      {view === "villa" && selectedVilla && booking && (
        <VillaGuide
          villa={selectedVilla}
          recommendations={recommendations}
          conciergePartners={conciergePartners}
          booking={booking}
          onBack={handleLogout}
          isAdmin={isAdmin}
          onUpdateVilla={handleUpdateVilla}
          onArrival={handleArrival}
          onDeparture={handleDeparture}
          onExitAdmin={() => setIsAdmin(false)}
          collections={collections}
          settings={settings || defaultSettings}
          onUpdateCollection={handleUpdateCollection}
          onUpdateSettings={handleUpdateSettings}
          onUpdatePartner={handleUpdatePartner}
          allVillas={villas}
        />
      )}

      {view === "villa" && !selectedVilla && booking && (
        <div className="min-h-screen flex items-center justify-center bg-sand-50 px-4 text-center">
          <div>
            <p className="text-sand-600">This villa could not be found.</p>
            <button onClick={handleLogout} className="mt-4 text-teal-700 font-medium hover:underline text-sm">
              Return to login
            </button>
          </div>
        </div>
      )}

      {view === "departed" && selectedVilla && (
        <DepartureView villa={selectedVilla} onReturnHome={handleLogout} />
      )}

      {view === "departed" && !selectedVilla && (
        <DepartureView
          villa={{ id: "", name: "", collection: "patara", collection_name: "", hero_image: "", address: "", plus_code: "", w3w: "", lat: 0, lng: 0, wifi_name: "", wifi_password: "", keybox_code: "", house_rules: "", house_rules_de: null, house_rules_tr: null, arrival_instructions: "", arrival_instructions_de: null, arrival_instructions_tr: null, emergency_contact: "", manual_pdf_url: null, host_phone: "", departure_checklist: [], created_at: "", updated_at: "" }}
          onReturnHome={handleLogout}
        />
      )}

      <Toast message={toast} />

      {showPinGate && (
        <PinGate
          expectedPin={adminPin}
          onSuccess={handlePinSuccess}
          onCancel={() => setShowPinGate(false)}
        />
      )}

      {showAdminDashboard && isAdmin && (
        <AdminDashboard
          villas={villas}
          collections={collections}
          settings={settings || defaultSettings}
          partners={conciergePartners}
          bookings={allBookings}
          recommendations={recommendations}
          onUpdateVilla={handleUpdateVilla}
          onUpdateCollection={handleUpdateCollection}
          onUpdateSettings={handleUpdateSettings}
          onUpdatePartner={handleUpdatePartner}
          onClose={() => setShowAdminDashboard(false)}
        />
      )}

      {view !== "login" && !showAdminDashboard && (
        <div className="fixed bottom-5 right-5 z-[60] flex items-center gap-2">
          <button
            onClick={handleDemoReset}
            className="flex items-center gap-1.5 bg-slate-800 text-amber-300 border border-amber-500/60 px-3.5 py-2 rounded-lg text-xs font-semibold hover:bg-slate-700 hover:border-amber-400 transition-all shadow-lg"
            aria-label="Reset demo session"
          >
            <RotateCcw className="w-4 h-4" />
            Reset Demo
          </button>
          {isAdmin && (
            <button
              onClick={handleAdminClick}
              className="flex items-center gap-1.5 bg-teal-700 text-sand-50 px-3 py-2 rounded-lg text-xs font-medium hover:bg-teal-800 transition-colors shadow-lg"
            >
              {t.admin.exitAdmin}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function App() {
  return (
    <LanguageProvider>
      <AppContent />
    </LanguageProvider>
  );
}

export default App;
