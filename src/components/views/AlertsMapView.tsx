import React, { useEffect, useState } from 'react';
import {
  MapPin,
  Sun,
  Moon,
  ShieldAlert,
  CheckCircle2,
  X,
  AlertTriangle,
  ExternalLink
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useApp } from '../../context/AppContext';
import { useTheme } from '../../context/ThemeContext';
import { LiveTrafficWaterlogging } from '../common/LiveTrafficWaterlogging';
import { apiUrl } from '../../lib/apiUrl';
import { DisasterAlertRecord } from '../../types/cityUpgrade';

export const AlertsMapView: React.FC = () => {
  const { navigate } = useNav();
  const { localAlerts, confirmLocalAlert } = useApp();
  const { isDarkMode, toggleTheme } = useTheme();

  const [activeFilter, setActiveFilter] = useState<'ALL' | 'TRAFFIC' | 'WATERLOGGING' | 'NOTICES'>('ALL');
  const [selectedNotice, setSelectedNotice] = useState<any | null>(null);
  const [disasterAlerts, setDisasterAlerts] = useState<DisasterAlertRecord[]>([]);
  const [disasterSource, setDisasterSource] = useState<{ available: boolean; checkedAt?: string | null; capFetchFailures?: number; error?: string | null } | null>(null);
  const [earthquakeFeed, setEarthquakeFeed] = useState<{ available: boolean; checkedAt?: string; fetchedAt?: string | null; error?: string; items: any[] } | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => fetch(apiUrl('/api/city/alerts/disaster'))
        .then((res) => (res.ok ? res.json() : { items: [] }))
        .then((data) => {
          if (active) {
            setDisasterAlerts(Array.isArray(data?.items) ? data.items : []);
            const source = Array.isArray(data?.sources) ? data.sources.find((item: any) => item.id === 'ndma-sachet') : null;
            setDisasterSource(source || null);
          }
        })
        .catch(() => {
          if (active) {
            setDisasterAlerts([]);
            setDisasterSource({ available: false, error: 'MYJPG could not reach the alert service.' });
          }
        });
    void load();
    const refresh = window.setInterval(load, 10_000);
    return () => {
      active = false;
      window.clearInterval(refresh);
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch(apiUrl('/api/city/hazards/earthquakes'))
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('USGS feed request failed'))))
      .then((data) => { if (active) setEarthquakeFeed(data); })
      .catch((error) => { if (active) setEarthquakeFeed({ available: false, items: [], error: error.message }); });
    return () => { active = false; };
  }, []);

  return (
    <div className="w-full relative min-h-screen bg-[#FAF8F5] dark:bg-[#020617] text-[#0F172A] dark:text-[#E2E8F0] pb-28 select-none transition-colors duration-200">
      {/* Sticky Header */}
      <header className="w-full sticky top-0 z-40 bg-[#FAF8F5]/95 dark:bg-[#020617]/95 backdrop-blur-md border-b border-[#E8E4DA] dark:border-white/10">
        <div className="max-w-4xl mx-auto px-4 pt-5 pb-3 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-extrabold tracking-tight text-[#0F172A] dark:text-white">
                City Safety
              </h1>
            </div>
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
              <MapPin className="w-3 h-3 text-[#007AFF] dark:text-[#60A5FA]" />
              <span>Jalpaiguri Municipal &amp; District Region</span>
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Dark Mode Toggle */}
            <button
              onClick={toggleTheme}
              className="w-8 h-8 rounded-xl bg-white dark:bg-[#1E293B] border border-[#E8E4DA] dark:border-white/10 flex items-center justify-center text-slate-500 dark:text-slate-400 shadow-xs hover:bg-[#F2EFE9] dark:hover:bg-white/5 transition-colors cursor-pointer"
              title="Toggle theme"
            >
              {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-[#007AFF]" />}
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
          {[
            { id: 'ALL', label: 'All Overlays' },
            { id: 'TRAFFIC', label: 'Live Traffic' },
            { id: 'WATERLOGGING', label: 'Waterlogging' },
            { id: 'NOTICES', label: 'Advisories & Reports' }
          ].map((tab) => {
            const isActive = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveFilter(tab.id as any)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#007AFF] dark:bg-[#60A5FA] text-white dark:text-[#0F172A] shadow-xs'
                    : 'bg-white dark:bg-[#1E293B] text-slate-500 dark:text-slate-400 border border-[#E8E4DA] dark:border-white/10 hover:bg-[#FAF8F5] dark:hover:bg-white/5'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="max-w-4xl mx-auto p-4 space-y-4">
        {/* Real-time Google Maps Traffic & Waterlogging Component */}
        {(activeFilter === 'ALL' || activeFilter === 'TRAFFIC' || activeFilter === 'WATERLOGGING') && (
          <LiveTrafficWaterlogging
            height="46vh"
            showControls={true}
            showCorridorShortcuts={true}
            showTelemetryCard={activeFilter !== 'TRAFFIC'}
          />
        )}

        {/* Official Disaster & Weather Advisories */}
        {(activeFilter === 'ALL' || activeFilter === 'NOTICES') && (
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-[#007AFF] dark:text-[#60A5FA]" />
                <span>Official Weather &amp; Disaster Advisories</span>
              </h2>
              <a
                href="https://sachet.ndma.gov.in/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-bold text-[#007AFF] dark:text-sky-400 inline-flex items-center gap-1 hover:underline"
              >
                <span>NDMA SACHET Portal</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            {disasterSource && (
              <p className={`text-[11px] rounded-xl px-3 py-2 ${disasterSource.available ? 'text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-900/70' : 'text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40'}`}>
                {!disasterSource.checkedAt
                  ? 'Checking NDMA SACHET CAP feed…'
                  : disasterSource.available
                  ? `NDMA SACHET feed checked ${disasterSource.checkedAt ? new Date(disasterSource.checkedAt).toLocaleString() : 'recently'}${disasterSource.capFetchFailures ? `; ${disasterSource.capFetchFailures} linked CAP item(s) could not be checked` : ''}. No matching alert does not confirm that conditions are safe.`
                  : `NDMA SACHET status unavailable${disasterSource.error ? `: ${disasterSource.error}` : ''}. Check the official portal for current warnings.`}
              </p>
            )}
            {disasterAlerts.length === 0 ? (
              <div className="p-4 rounded-2xl bg-white dark:bg-[#1E293B] border border-[#E8E4DA] dark:border-white/10 flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-extrabold text-[#0F172A] dark:text-white">
                    {!disasterSource?.checkedAt ? 'Checking the official alert source' : disasterSource.available ? 'No matching active SACHET alert found' : 'Current official alert status could not be confirmed'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Check NDMA SACHET and district administration channels for the latest warnings and instructions.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('city-pulse')}
                  className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-[#007AFF] dark:text-sky-300 text-[11px] font-bold shrink-0 cursor-pointer"
                >
                  City Pulse
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {disasterAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className="p-4 rounded-3xl bg-white dark:bg-[#1E293B] border border-rose-200 dark:border-rose-900/50 shadow-xs space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-extrabold uppercase">
                        {alert.severity} · {alert.alertType}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-400">
                        {alert.affectedLocality} · {alert.sourceName}
                      </span>
                    </div>
                    <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-white whitespace-normal break-words">
                      {alert.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-normal break-words">
                      {alert.description}
                    </p>
                    {alert.officialInstructions && <p className="text-[11px] font-bold text-[#0F172A] dark:text-sky-200 bg-sky-50 dark:bg-sky-950/40 rounded-xl px-3 py-2">{alert.officialInstructions}</p>}
                    <a href={alert.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] font-bold text-[#007AFF] dark:text-sky-400 hover:underline">
                      Source: {alert.sourceName} <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {(activeFilter === 'ALL' || activeFilter === 'NOTICES') && (
          <section className="rounded-2xl bg-white dark:bg-[#1E293B] border border-[#E8E4DA] dark:border-white/10 p-4 space-y-2" aria-label="Regional earthquake monitoring">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">Regional earthquakes · USGS</h2>
              <a href="https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson" target="_blank" rel="noopener noreferrer" className="text-[11px] font-bold text-[#007AFF] dark:text-sky-400 inline-flex items-center gap-1">Source <ExternalLink className="w-3 h-3" /></a>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {!earthquakeFeed ? 'Checking the public USGS feed…' : earthquakeFeed.available
                ? `USGS checked ${earthquakeFeed.checkedAt ? new Date(earthquakeFeed.checkedAt).toLocaleString() : 'recently'} · events within 1,000 km of Jalpaiguri. No listed events do not confirm local shaking.`
                : `USGS feed unavailable${earthquakeFeed.error ? `: ${earthquakeFeed.error}` : ''}.`}
            </p>
            {earthquakeFeed?.items?.slice(0, 3).map((event) => (
              <a key={event.id} href={event.url} target="_blank" rel="noopener noreferrer" className="block rounded-xl bg-slate-50 dark:bg-slate-900/60 px-3 py-2 hover:ring-1 hover:ring-sky-400">
                <p className="text-xs font-bold text-slate-800 dark:text-white">M{event.magnitude ?? '—'} · {event.place}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{event.distanceKm} km away · {event.depthKm ?? '—'} km depth · {new Date(event.occurredAt).toLocaleString()} · {event.status || 'status not supplied'}</p>
              </a>
            ))}
          </section>
        )}

        {/* Community-Reported Road & Civic Notices */}
        {(activeFilter === 'ALL' || activeFilter === 'NOTICES') && (
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-[#007AFF] dark:text-[#60A5FA]" />
                <span>Community Road Reports (Unverified Citizen Notices)</span>
              </h2>
            </div>

            {localAlerts.length === 0 ? (
              <div className="p-6 rounded-3xl bg-white dark:bg-[#1E293B] border border-[#E8E4DA] dark:border-white/10 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-blue-500 mx-auto" />
                <h3 className="text-xs font-extrabold text-[#0F172A] dark:text-white">
                  No Active Road Notices
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  No citizen traffic or waterlogging obstructions are currently flagged in Jalpaiguri.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {localAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    onClick={() => setSelectedNotice(alert)}
                    className="p-4 rounded-3xl bg-white dark:bg-[#1E293B] border border-[#E8E4DA] dark:border-white/10 shadow-xs space-y-2.5 cursor-pointer hover:border-[#007AFF] dark:hover:border-[#60A5FA] transition-all"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-full bg-[#007AFF]/10 dark:bg-[#60A5FA]/10 text-[#007AFF] dark:text-[#60A5FA] text-[10px] font-extrabold uppercase">
                            {alert.category}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 text-[10px] font-bold">
                            Unverified Community Report
                          </span>
                        </div>
                        <h3 className="text-xs font-extrabold text-[#0F172A] dark:text-white mt-1 whitespace-normal break-words">
                          {alert.title}
                        </h3>
                      </div>
                      <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                        {alert.timeAgo}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400 whitespace-normal break-words">
                      {alert.description}
                    </p>

                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400 pt-1 border-t border-[#F0ECE1] dark:border-white/5">
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#007AFF] dark:text-[#60A5FA]" />
                        {alert.area}
                      </span>
                      <span className="text-[#007AFF] dark:text-[#60A5FA]">
                        {alert.confirmedCount} citizens noted
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Selected Notice Detail Modal */}
      {selectedNotice && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#1E293B] rounded-3xl p-5 w-full max-w-sm shadow-2xl border border-[#E8E4DA] dark:border-white/10 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#007AFF]/10 dark:bg-[#60A5FA]/10 text-[#007AFF] dark:text-[#60A5FA] text-[10px] font-extrabold uppercase">
                    {selectedNotice.category}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 text-[10px] font-bold">
                    Unverified Community Report
                  </span>
                </div>
                <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-white mt-1.5 whitespace-normal break-words">
                  {selectedNotice.title}
                </h3>
              </div>
              <button
                onClick={() => setSelectedNotice(null)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed whitespace-normal break-words">
              {selectedNotice.description}
            </p>

            <div className="p-3 rounded-2xl bg-[#FAF8F5] dark:bg-[#020617] border border-[#E8E4DA] dark:border-white/10 space-y-1">
              <p className="text-[11px] font-bold text-[#0F172A] dark:text-white flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#007AFF] dark:text-[#60A5FA]" />
                <span>{selectedNotice.area}</span>
              </p>
              <p className="text-[10px] text-slate-400">
                Reported {selectedNotice.timeAgo} · Citizen submission ({selectedNotice.confirmedCount} confirmations)
              </p>
            </div>

            <button
              onClick={() => {
                confirmLocalAlert(selectedNotice.id);
                setSelectedNotice(null);
              }}
              className="w-full min-h-[44px] py-3 rounded-2xl bg-[#007AFF] dark:bg-[#60A5FA] text-white dark:text-[#0F172A] text-xs font-bold shadow-md active:scale-95 transition-all cursor-pointer"
            >
              Confirm Citizen Report
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

