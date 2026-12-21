import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { apiUrl } from '../../lib/apiUrl';
import { logAdminAction } from '../../utils/adminAudit';
import { MenuItem, Restaurant } from '../../types';
import { DINING_CATEGORIES, matchesDiningCategory } from '../../utils/diningCategories';
import {
  DiningEditorialOverride,
  DiningGalleryPhoto,
  DiningMenuPage,
  DiningPhotoTag,
  EDITORIAL_FEATURED_SECTIONS,
  applyDiningOverride,
  fileToDataUrl,
  uploadDiningMediaToStorage,
  validateDiningMediaFile
} from '../../utils/diningOverrides';
import { fetchDiscoveredDining } from '../../utils/diningDiscoveryClient';
import { DiningPhoto } from '../dining/DiningPhoto';
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Flag,
  ImagePlus,
  LayoutGrid,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Tag,
  Trash2,
  Upload,
  X,
  XCircle,
  Archive,
  History,
  GitMerge
} from 'lucide-react';

type AdminDiningTab =
  | 'overview'
  | 'all'
  | 'add'
  | 'missing-photos'
  | 'missing-menus'
  | 'photos'
  | 'menus'
  | 'registrations'
  | 'claims'
  | 'featured'
  | 'reports'
  | 'offers'
  | 'categories'
  | 'logs';

interface AdminDiningModerationPanelProps {
  adminUser: any;
}

const SIDE_TABS: Array<{ id: AdminDiningTab; label: string; icon: any }> = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'all', label: 'All Establishments', icon: Store },
  { id: 'add', label: 'Add New', icon: Plus },
  { id: 'missing-photos', label: 'Missing Photos', icon: ImagePlus },
  { id: 'missing-menus', label: 'Missing Menus', icon: BookOpen },
  { id: 'photos', label: 'Photo & Gallery', icon: LayoutGrid },
  { id: 'menus', label: 'Menu Manager', icon: FileText },
  { id: 'registrations', label: 'Owner Registrations', icon: ShieldCheck },
  { id: 'claims', label: 'Claim Requests', icon: CheckCircle2 },
  { id: 'featured', label: 'Featured', icon: Star },
  { id: 'reports', label: 'Reports', icon: Flag },
  { id: 'offers', label: 'Offers & Promos', icon: Tag },
  { id: 'categories', label: 'Categories', icon: LayoutGrid },
  { id: 'logs', label: 'Activity Logs', icon: History }
];

export const AdminDiningModerationPanel: React.FC<AdminDiningModerationPanelProps> = ({ adminUser }) => {
  const [activeTab, setActiveTab] = useState<AdminDiningTab>('overview');
  const [firestoreRestaurants, setFirestoreRestaurants] = useState<Restaurant[]>([]);
  const [discovered, setDiscovered] = useState<Restaurant[]>([]);
  const [overridesMap, setOverridesMap] = useState<Record<string, DiningEditorialOverride>>({});
  const [claims, setClaims] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [menuRequests, setMenuRequests] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [syncInfo, setSyncInfo] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filters & bulk selection
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All Dining');
  const [localityFilter, setLocalityFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'verified' | 'missing-photo' | 'missing-menu' | 'hidden' | 'closed' | 'featured'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Editor modal state
  const [editingItem, setEditingItem] = useState<Restaurant | null>(null);
  const [editorTab, setEditorTab] = useState<'info' | 'photos' | 'menu' | 'featured' | 'preview'>('info');
  const [previewDark, setPreviewDark] = useState(false);
  const [draft, setDraft] = useState<DiningEditorialOverride>({ id: '' });
  const [saving, setSaving] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [extractingMenu, setExtractingMenu] = useState(false);
  const [extractedDraftItems, setExtractedDraftItems] = useState<MenuItem[]>([]);
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [newMenuItem, setNewMenuItem] = useState({ name: '', category: 'General', price: '', description: '', isVeg: true, isEgg: false });
  const dragPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const menuUploadInputRef = useRef<HTMLInputElement | null>(null);

  // Manual Add New form
  const [newForm, setNewForm] = useState({
    name: '',
    category: 'Restaurants',
    locality: 'Kadamtala',
    address: '',
    lat: '26.5228',
    lng: '88.7245',
    phone: '',
    whatsappNumber: '',
    website: '',
    instagramUrl: '',
    facebookUrl: '',
    open: '09:00 AM',
    close: '10:00 PM',
    priceRangeText: '₹₹',
    description: '',
    cuisineTypes: '',
    dineIn: true,
    takeaway: true,
    delivery: false,
    parking: false,
    ac: false,
    outdoorSeating: false,
    vegOptions: true
  });
  const [addingNew, setAddingNew] = useState(false);

  const notify = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    const u1 = onSnapshot(collection(db, 'restaurants'), (s) => {
      setFirestoreRestaurants(s.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
    }, () => {});
    const u2 = onSnapshot(collection(db, 'dining_overrides'), (s) => {
      const next: Record<string, DiningEditorialOverride> = {};
      s.docs.forEach((d) => {
        next[d.id] = { id: d.id, ...(d.data() as any) };
      });
      setOverridesMap(next);
    }, () => {});
    const u3 = onSnapshot(collection(db, 'restaurantClaims'), (s) => {
      setClaims(s.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
    }, () => {});
    const u4 = onSnapshot(collection(db, 'restaurantReports'), (s) => {
      setReports(s.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
    }, () => {});
    const u5 = onSnapshot(collection(db, 'menuRequests'), (s) => {
      setMenuRequests(s.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
    }, () => {});
    const u6 = onSnapshot(
      query(collection(db, 'admin_audit_logs'), where('section', '==', 'Cafés & Dining'), orderBy('createdAt', 'desc')),
      (s) => setAuditLogs(s.docs.map((d) => ({ id: d.id, ...(d.data() as any) }))),
      () => {}
    );

    fetchDiscoveredDining({ force: false })
      .then((res) => {
        setDiscovered(res.businesses || []);
        setSyncInfo(res.syncState);
      })
      .catch(() => {});

    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
    };
  }, []);

  // Unified directory merging Firestore + Discovery cache + Editorial Overrides
  const allEstablishments = useMemo(() => {
    const map = new Map<string, ReturnType<typeof applyDiningOverride>>();
    discovered.forEach((d) => {
      map.set(d.id, applyDiningOverride(d, overridesMap[d.id]));
    });
    firestoreRestaurants.forEach((r) => {
      map.set(r.id, applyDiningOverride({ ...r, source: r.source || 'myjpg' }, overridesMap[r.id]));
    });
    return Array.from(map.values());
  }, [discovered, firestoreRestaurants, overridesMap]);

  const localities = useMemo(() => {
    const set = new Set<string>();
    allEstablishments.forEach((e) => { if (e.locality) set.add(e.locality); });
    return ['All', ...Array.from(set).sort()];
  }, [allEstablishments]);

  const stats = useMemo(() => {
    const total = allEstablishments.length;
    const missingPhotos = allEstablishments.filter((e) => !e._hasVerifiedCover && !e._isArchived).length;
    const missingMenus = allEstablishments.filter((e) => !e._hasPublishedMenu && !e._isArchived).length;
    const verified = allEstablishments.filter((e) => e.isVerified && !e._isArchived).length;
    const pendingSubs = firestoreRestaurants.filter((r) => r.status === 'pending').length;
    const pendingClaims = claims.filter((c) => c.status === 'pending').length;
    const openReports = reports.filter((r) => r.status === 'open').length;
    const featured = allEstablishments.filter((e) => e.isFeatured && !e._isArchived).length;
    const hiddenOrClosed = allEstablishments.filter((e) => e._isHidden || e._isArchived || e.isClosed).length;
    return { total, missingPhotos, missingMenus, verified, pendingSubs, pendingClaims, openReports, featured, hiddenOrClosed };
  }, [allEstablishments, firestoreRestaurants, claims, reports]);

  const filteredList = useMemo(() => {
    const q = search.toLowerCase().trim();
    return allEstablishments.filter((e) => {
      if (activeTab === 'missing-photos' && (e._hasVerifiedCover || e._isArchived)) return false;
      if (activeTab === 'missing-menus' && (e._hasPublishedMenu || e._isArchived)) return false;
      if (activeTab === 'featured' && !e.isFeatured) return false;
      if (activeTab === 'offers' && !e.specialOffer) return false;
      if (!matchesDiningCategory(e, catFilter)) return false;
      if (localityFilter !== 'All' && e.locality !== localityFilter) return false;
      if (statusFilter === 'verified' && !e.isVerified) return false;
      if (statusFilter === 'missing-photo' && e._hasVerifiedCover) return false;
      if (statusFilter === 'missing-menu' && e._hasPublishedMenu) return false;
      if (statusFilter === 'hidden' && !e._isHidden && !e._isArchived) return false;
      if (statusFilter === 'closed' && !e.isClosed) return false;
      if (statusFilter === 'featured' && !e.isFeatured) return false;
      if (q) {
        const hay = `${e.name} ${e.category} ${e.locality} ${e.address}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allEstablishments, activeTab, search, catFilter, localityFilter, statusFilter]);

  const handleBackendRefresh = async () => {
    setRefreshing(true);
    try {
      const token = await adminUser?.getIdToken?.();
      const resp = await fetch(apiUrl('/api/dining/admin/refresh'), {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (resp.ok) {
        const data = await resp.json();
        setDiscovered(data.businesses || []);
        setSyncInfo(data.syncState);
        await logAdminAction({
          action: 'refresh_discovery_cache',
          section: 'Cafés & Dining',
          targetCollection: 'dining_discovery_cache',
          summary: `Refreshed ${data.businesses?.length ?? 0} establishments without touching editorial overrides.`
        });
        notify('success', `Refreshed ${data.businesses?.length ?? 0} places. Admin overrides preserved.`);
      } else {
        notify('error', 'Refresh failed. Check server logs or admin permissions.');
      }
    } catch {
      notify('error', 'Network error while refreshing discovery cache.');
    } finally {
      setRefreshing(false);
    }
  };

  const openEditor = async (item: Restaurant, startTab: 'info' | 'photos' | 'menu' | 'featured' | 'preview' = 'info') => {
    setEditingItem(item);
    setEditorTab(startTab);
    setExtractedDraftItems([]);
    setMergeTargetId('');

    // Prefer existing private draft if present, otherwise published override, otherwise base data
    let initial: DiningEditorialOverride = overridesMap[item.id]
      ? { ...overridesMap[item.id] }
      : {
          id: item.id,
          name: item.name,
          category: item.category,
          categories: item.categories || [item.category],
          description: item.description || '',
          address: item.address || '',
          locality: item.locality || 'Jalpaiguri',
          lat: item.lat,
          lng: item.lng,
          phone: item.phone || '',
          whatsappNumber: item.whatsappNumber || '',
          website: item.website || '',
          instagramUrl: item.instagramUrl || '',
          facebookUrl: item.facebookUrl || '',
          cuisineTypes: item.cuisineTypes || [],
          priceRangeText: item.priceRangeText || '',
          openingHours: item.openingHours || { open: '', close: '' },
          facilities: item.facilities || {},
          galleryPhotos: [],
          menuPages: [],
          menuItems: item.menuItems || [],
          isVerified: item.isVerified,
          isFeatured: item.isFeatured,
          featuredSections: [],
          featuredOrder: 10,
          specialOffer: item.specialOffer || '',
          isClosed: Boolean(item.isClosed)
        };

    try {
      const draftSnap = await getDoc(doc(db, 'dining_override_drafts', item.id));
      if (draftSnap.exists()) {
        initial = { ...initial, ...(draftSnap.data() as any), id: item.id };
      }
    } catch {}

    setDraft(initial);
  };

  const handleUploadPhotos = async (files: FileList | null, tag: DiningPhotoTag = 'gallery') => {
    if (!files || !editingItem) return;
    const list = Array.from(files);
    for (const file of list) {
      const err = validateDiningMediaFile(file, false);
      if (err) {
        notify('error', `${file.name}: ${err}`);
        continue;
      }
      try {
        setUploadPct(5);
        const url = await uploadDiningMediaToStorage(editingItem.id, 'photos', file, (pct) => setUploadPct(pct));
        const newPhoto: DiningGalleryPhoto = {
          id: `ph_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          url,
          tag,
          caption: '',
          attribution: 'MYJPG Admin Upload',
          uploadedByUid: adminUser?.uid || '',
          uploadedAt: new Date().toISOString()
        };
        setDraft((prev) => {
          const nextGallery = [...(prev.galleryPhotos || []), newPhoto];
          return {
            ...prev,
            galleryPhotos: nextGallery,
            coverPhotoUrl: tag === 'cover' || !prev.coverPhotoUrl ? url : prev.coverPhotoUrl,
            logoUrl: tag === 'logo' ? url : prev.logoUrl
          };
        });
        notify('success', `Uploaded ${file.name}`);
      } catch (e: any) {
        notify('error', e?.message || `Failed to upload ${file.name}`);
      } finally {
        setUploadPct(null);
      }
    }
  };

  const handleUploadMenuFiles = async (files: FileList | null) => {
    if (!files || !editingItem) return;
    const list = Array.from(files);
    for (const file of list) {
      const err = validateDiningMediaFile(file, true);
      if (err) {
        notify('error', `${file.name}: ${err}`);
        continue;
      }
      const isPdf = file.type.toLowerCase() === 'application/pdf';
      try {
        setUploadPct(5);
        const url = await uploadDiningMediaToStorage(editingItem.id, 'menus', file, (pct) => setUploadPct(pct));
        const page: DiningMenuPage = {
          id: `mp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          url,
          label: file.name,
          type: isPdf ? 'pdf' : 'image',
          menuGroup: 'general',
          uploadedAt: new Date().toISOString()
        };
        setDraft((prev) => ({
          ...prev,
          menuPages: [...(prev.menuPages || []), page],
          menuPdfUrl: isPdf ? url : prev.menuPdfUrl
        }));
        notify('success', `Uploaded menu file: ${file.name}`);
      } catch (e: any) {
        notify('error', e?.message || `Failed to upload ${file.name}`);
      } finally {
        setUploadPct(null);
      }
    }
  };

  const handleExtractMenuWithGemini = async (file: File) => {
    if (!editingItem) return;
    const err = validateDiningMediaFile(file, false);
    if (err) {
      notify('error', err);
      return;
    }
    setExtractingMenu(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const token = await adminUser?.getIdToken?.();
      const resp = await fetch(apiUrl('/api/dining/extract-menu'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ imageBase64: dataUrl, mimeType: file.type })
      });
      if (!resp.ok) {
        notify('error', 'Gemini menu extraction failed.');
        return;
      }
      const data = await resp.json();
      const nowIso = new Date().toISOString();
      const parsed: MenuItem[] = (data.items || []).map((it: any, idx: number) => ({
        id: `ext_${Date.now()}_${idx}`,
        restaurantId: editingItem.id,
        ownerId: adminUser?.uid || 'admin',
        name: it.name,
        category: it.category || 'General',
        price: Number(it.price || 0),
        isVeg: Boolean(it.isVeg),
        isEgg: Boolean(it.isEgg),
        inStock: true,
        description: it.description || '',
        needsOwnerConfirmation: true,
        source: 'menu_image',
        createdAt: nowIso,
        updatedAt: nowIso
      }));
      setExtractedDraftItems(parsed);
      notify('success', `Extracted ${parsed.length} draft items. Review & approve before publishing.`);
    } catch {
      notify('error', 'Could not extract menu items right now.');
    } finally {
      setExtractingMenu(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!editingItem) return;
    setSaving(true);
    try {
      await setDoc(doc(db, 'dining_override_drafts', editingItem.id), {
        ...draft,
        id: editingItem.id,
        updatedByUid: adminUser?.uid || '',
        updatedAt: new Date().toISOString()
      });
      await logAdminAction({
        action: 'save_dining_draft',
        section: 'Cafés & Dining',
        targetCollection: 'dining_override_drafts',
        targetId: editingItem.id,
        summary: `Saved private draft for ${draft.name || editingItem.name}`
      });
      notify('success', 'Draft saved privately (not yet visible to citizens).');
    } catch (e: any) {
      notify('error', e?.message || 'Failed to save draft.');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!editingItem) return;
    setSaving(true);
    try {
      const existing = overridesMap[editingItem.id] || null;
      const snapshot = existing ? { ...existing, previousPublished: null } : null;
      const nowIso = new Date().toISOString();
      const payload: DiningEditorialOverride = {
        ...draft,
        id: editingItem.id,
        previousPublished: snapshot,
        menuLastVerifiedAt: draft.menuPublished ? nowIso : draft.menuLastVerifiedAt,
        updatedByUid: adminUser?.uid || '',
        updatedAt: nowIso,
        publishedAt: nowIso
      };
      await setDoc(doc(db, 'dining_overrides', editingItem.id), payload);
      // Clean private draft once published
      await deleteDoc(doc(db, 'dining_override_drafts', editingItem.id)).catch(() => {});
      await logAdminAction({
        action: 'publish_dining_override',
        section: 'Cafés & Dining',
        targetCollection: 'dining_overrides',
        targetId: editingItem.id,
        summary: `Published updates for ${payload.name || editingItem.name}`
      });
      notify('success', 'Published live! Public cards, details, and map updated in real time.');
      setEditingItem(null);
    } catch (e: any) {
      notify('error', e?.message || 'Publish failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleRestorePrevious = async () => {
    if (!editingItem) return;
    const prev = overridesMap[editingItem.id]?.previousPublished;
    if (!prev) {
      notify('error', 'No previous published snapshot available.');
      return;
    }
    setSaving(true);
    try {
      await setDoc(doc(db, 'dining_overrides', editingItem.id), {
        ...prev,
        id: editingItem.id,
        updatedAt: new Date().toISOString(),
        updatedByUid: adminUser?.uid || ''
      });
      await logAdminAction({
        action: 'restore_previous_published',
        section: 'Cafés & Dining',
        targetCollection: 'dining_overrides',
        targetId: editingItem.id,
        summary: `Restored previous published version of ${editingItem.name}`
      });
      notify('success', 'Restored previous published version.');
      setEditingItem(null);
    } catch {
      notify('error', 'Failed to restore previous snapshot.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetToOriginal = async (item: Restaurant) => {
    if (!confirm(`Reset "${item.name}" to original source data? All admin overrides will be removed.`)) return;
    try {
      await deleteDoc(doc(db, 'dining_overrides', item.id));
      await deleteDoc(doc(db, 'dining_override_drafts', item.id)).catch(() => {});
      await logAdminAction({
        action: 'reset_to_original_source',
        section: 'Cafés & Dining',
        targetCollection: 'dining_overrides',
        targetId: item.id,
        summary: `Reset ${item.name} back to original provider data.`
      });
      notify('success', 'Reset to original source.');
      if (editingItem?.id === item.id) setEditingItem(null);
    } catch {
      notify('error', 'Failed to reset.');
    }
  };

  const handleMergeDuplicate = async () => {
    if (!editingItem || !mergeTargetId.trim()) return;
    try {
      await setDoc(
        doc(db, 'dining_overrides', editingItem.id),
        {
          id: editingItem.id,
          mergedIntoId: mergeTargetId.trim(),
          isArchived: true,
          updatedByUid: adminUser?.uid || '',
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );
      await logAdminAction({
        action: 'merge_duplicate',
        section: 'Cafés & Dining',
        targetCollection: 'dining_overrides',
        targetId: editingItem.id,
        summary: `Merged duplicate ${editingItem.id} into ${mergeTargetId.trim()}`
      });
      notify('success', 'Duplicate archived & merged.');
      setEditingItem(null);
    } catch {
      notify('error', 'Merge failed.');
    }
  };

  const handleBulkAction = async (action: 'verify' | 'hide' | 'restore' | 'archive') => {
    if (selectedIds.length === 0) return;
    const nowIso = new Date().toISOString();
    try {
      await Promise.all(
        selectedIds.map((id) =>
          setDoc(
            doc(db, 'dining_overrides', id),
            {
              id,
              ...(action === 'verify' ? { isVerified: true } : {}),
              ...(action === 'hide' ? { isHidden: true } : {}),
              ...(action === 'restore' ? { isHidden: false, isArchived: false } : {}),
              ...(action === 'archive' ? { isArchived: true } : {}),
              updatedByUid: adminUser?.uid || '',
              updatedAt: nowIso
            },
            { merge: true }
          )
        )
      );
      await logAdminAction({
        action: `bulk_${action}`,
        section: 'Cafés & Dining',
        targetCollection: 'dining_overrides',
        summary: `Bulk ${action} on ${selectedIds.length} establishments`
      });
      notify('success', `Applied "${action}" to ${selectedIds.length} listings.`);
      setSelectedIds([]);
    } catch {
      notify('error', 'Bulk action failed.');
    }
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newForm.name.trim() || !newForm.locality.trim()) {
      notify('error', 'Business name and locality are required.');
      return;
    }
    // Duplicate check
    const dup = allEstablishments.find(
      (x) =>
        x.name.toLowerCase().trim() === newForm.name.toLowerCase().trim() &&
        x.locality.toLowerCase().trim() === newForm.locality.toLowerCase().trim()
    );
    if (dup && !confirm(`A similar listing "${dup.name}" in ${dup.locality} already exists. Continue anyway?`)) {
      return;
    }
    setAddingNew(true);
    try {
      const nowIso = new Date().toISOString();
      const id = `manual_food_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const record: Restaurant = {
        id,
        ownerId: adminUser?.uid || 'admin',
        ownerName: 'MYJPG Admin',
        ownerPhone: newForm.phone.trim(),
        phone: newForm.phone.trim() || undefined,
        whatsappNumber: newForm.whatsappNumber.trim() || undefined,
        website: newForm.website.trim() || undefined,
        instagramUrl: newForm.instagramUrl.trim() || undefined,
        facebookUrl: newForm.facebookUrl.trim() || undefined,
        name: newForm.name.trim(),
        category: newForm.category,
        categories: [newForm.category],
        cuisineTypes: newForm.cuisineTypes.split(',').map((s) => s.trim()).filter(Boolean),
        description: newForm.description.trim() || `${newForm.category} in ${newForm.locality}, Jalpaiguri.`,
        locality: newForm.locality.trim(),
        address: newForm.address.trim() || `${newForm.locality.trim()}, Jalpaiguri`,
        pincode: '735101',
        lat: Number(newForm.lat) || 26.5228,
        lng: Number(newForm.lng) || 88.7245,
        openingHours: { open: newForm.open, close: newForm.close },
        priceRangeText: newForm.priceRangeText || undefined,
        facilities: {
          dineIn: newForm.dineIn,
          takeaway: newForm.takeaway,
          delivery: newForm.delivery,
          parking: newForm.parking,
          ac: newForm.ac,
          outdoorSeating: newForm.outdoorSeating,
          vegOptions: newForm.vegOptions
        },
        paymentMethods: [],
        isVerified: true,
        status: 'verified',
        verificationStatus: 'verified',
        source: 'myjpg',
        sourceAttribution: 'MYJPG Admin Added',
        lastVerifiedAt: nowIso,
        isOpen: true,
        rating: 0,
        reviewCount: 0,
        subscriptionPlan: 'free',
        createdAt: nowIso,
        updatedAt: nowIso
      };
      await setDoc(doc(db, 'restaurants', id), record);
      await logAdminAction({
        action: 'create_manual_establishment',
        section: 'Cafés & Dining',
        targetCollection: 'restaurants',
        targetId: id,
        summary: `Manually added ${record.name} (${record.locality})`
      });
      notify('success', `Added ${record.name}! You can now upload its cover photo & menu.`);
      setNewForm({ ...newForm, name: '', address: '', phone: '', whatsappNumber: '', website: '', instagramUrl: '', facebookUrl: '', description: '', cuisineTypes: '' });
      void openEditor(record, 'photos');
    } catch (e: any) {
      notify('error', e?.message || 'Failed to add establishment.');
    } finally {
      setAddingNew(false);
    }
  };

  const previewMerged = editingItem ? applyDiningOverride(editingItem, draft) : null;

  return (
    <div className="space-y-4">
      {/* Top Status Bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap bg-gradient-to-r from-sky-50 via-blue-50 to-white dark:from-[#0F1E3A] dark:to-[#0B1426] border border-sky-200 dark:border-sky-800/50 rounded-2xl p-4">
        <div>
          <h2 className="text-base font-black text-slate-900 dark:text-white">Cafés & Dining Management System</h2>
          <p className="text-xs font-semibold text-slate-600 dark:text-sky-200/75">
            {stats.total} establishments • {stats.missingPhotos} missing photos • {stats.missingMenus} missing menus
            {syncInfo?.lastRefreshedAt ? ` • Cache synced ${new Date(syncInfo.lastRefreshedAt).toLocaleString()}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('add')}
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#132342] border border-sky-200 dark:border-sky-700 text-sky-700 dark:text-sky-200 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Establishment
          </button>
          <button
            type="button"
            onClick={handleBackendRefresh}
            disabled={refreshing}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing...' : 'Refresh Cache'}
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between ${
            toast.type === 'success'
              ? 'bg-sky-600 text-white'
              : 'bg-rose-600 text-white'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* 14-Section Scrollable Navigation */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {SIDE_TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => { setActiveTab(t.id); setSelectedIds([]); }}
              className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border transition-all cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white border-transparent shadow-sm'
                  : 'bg-white dark:bg-[#0F172A] text-slate-700 dark:text-slate-200 border-sky-200/70 dark:border-white/10 hover:border-sky-400'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[
              { label: 'Total Establishments', value: stats.total, color: 'text-sky-700 dark:text-sky-300', target: 'all' as AdminDiningTab },
              { label: 'Missing Photos', value: stats.missingPhotos, color: 'text-amber-600 dark:text-amber-400', target: 'missing-photos' as AdminDiningTab },
              { label: 'Missing Menus', value: stats.missingMenus, color: 'text-rose-600 dark:text-rose-400', target: 'missing-menus' as AdminDiningTab },
              { label: 'Verified Listings', value: stats.verified, color: 'text-emerald-600 dark:text-emerald-400', target: 'all' as AdminDiningTab },
              { label: 'Pending Submissions', value: stats.pendingSubs, color: 'text-indigo-600 dark:text-indigo-400', target: 'registrations' as AdminDiningTab },
              { label: 'Claim Requests', value: stats.pendingClaims, color: 'text-blue-600 dark:text-blue-400', target: 'claims' as AdminDiningTab },
              { label: 'Open Reports', value: stats.openReports, color: 'text-rose-600 dark:text-rose-400', target: 'reports' as AdminDiningTab },
              { label: 'Featured', value: stats.featured, color: 'text-amber-600 dark:text-amber-400', target: 'featured' as AdminDiningTab },
              { label: 'Hidden / Closed', value: stats.hiddenOrClosed, color: 'text-slate-600 dark:text-slate-300', target: 'all' as AdminDiningTab },
              { label: 'Menu Requests', value: menuRequests.filter((m) => m.status === 'open').length, color: 'text-sky-600 dark:text-sky-400', target: 'missing-menus' as AdminDiningTab }
            ].map((k) => (
              <button
                key={k.label}
                type="button"
                onClick={() => setActiveTab(k.target)}
                className="text-left p-3.5 rounded-2xl bg-white dark:bg-[#0F172A] border border-sky-200/70 dark:border-white/10 hover:border-sky-400 transition-all cursor-pointer"
              >
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{k.label}</p>
                <p className={`text-2xl font-black mt-1 ${k.color}`}>{k.value}</p>
              </button>
            ))}
          </div>
          <div className="p-4 rounded-2xl bg-sky-50/70 dark:bg-[#0F1C36] border border-sky-200/70 dark:border-sky-800/50 text-xs font-semibold text-slate-700 dark:text-sky-200">
            <strong>Content Priority Enforced:</strong> Administrator-uploaded cover photographs, galleries, and published menus stored in <code>dining_overrides</code> always take priority over owner submissions and Google Places data, and are never overwritten by automatic refreshes.
          </div>
        </div>
      )}

      {/* DIRECTORY / MISSING PHOTOS / MISSING MENUS / PHOTOS / MENUS / FEATURED / OFFERS */}
      {(['all', 'missing-photos', 'missing-menus', 'photos', 'menus', 'featured', 'offers'] as AdminDiningTab[]).includes(activeTab) && (
        <div className="space-y-3">
          {/* Search & Filters */}
          <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-[#0F172A] p-3 rounded-2xl border border-sky-200/70 dark:border-white/10">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-sky-600 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search any restaurant, café, bakery, sweet shop..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-sky-50/60 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 text-xs font-semibold text-slate-900 dark:text-white"
              />
            </div>
            <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="px-3 py-2 rounded-xl bg-sky-50/60 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 text-xs font-bold text-slate-800 dark:text-white">
              {DINING_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.labelEn}</option>)}
            </select>
            <select value={localityFilter} onChange={(e) => setLocalityFilter(e.target.value)} className="px-3 py-2 rounded-xl bg-sky-50/60 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 text-xs font-bold text-slate-800 dark:text-white">
              {localities.map((loc) => <option key={loc} value={loc}>{loc}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)} className="px-3 py-2 rounded-xl bg-sky-50/60 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 text-xs font-bold text-slate-800 dark:text-white">
              <option value="all">All Status</option>
              <option value="verified">Verified</option>
              <option value="featured">Featured</option>
              <option value="missing-photo">Missing Photo</option>
              <option value="missing-menu">Missing Menu</option>
              <option value="hidden">Hidden / Archived</option>
              <option value="closed">Permanently Closed</option>
            </select>
          </div>

          {selectedIds.length > 0 && (
            <div className="flex items-center justify-between flex-wrap gap-2 bg-slate-900 text-white px-4 py-2.5 rounded-xl text-xs font-bold">
              <span>{selectedIds.length} selected</span>
              <div className="flex gap-1.5 flex-wrap">
                <button type="button" onClick={() => handleBulkAction('verify')} className="px-2.5 py-1 rounded-lg bg-sky-600 cursor-pointer">Verify</button>
                <button type="button" onClick={() => handleBulkAction('hide')} className="px-2.5 py-1 rounded-lg bg-amber-600 cursor-pointer">Hide</button>
                <button type="button" onClick={() => handleBulkAction('restore')} className="px-2.5 py-1 rounded-lg bg-emerald-600 cursor-pointer">Restore</button>
                <button type="button" onClick={() => handleBulkAction('archive')} className="px-2.5 py-1 rounded-lg bg-rose-600 cursor-pointer">Archive</button>
                <button type="button" onClick={() => setSelectedIds([])} className="px-2.5 py-1 rounded-lg bg-slate-700 cursor-pointer">Clear</button>
              </div>
            </div>
          )}

          <p className="text-xs font-bold text-slate-500 dark:text-slate-400 px-1">
            Showing {filteredList.length} establishments
          </p>

          <div className="space-y-2.5">
            {filteredList.slice(0, 80).map((item) => {
              const checked = selectedIds.includes(item.id);
              return (
                <div
                  key={item.id}
                  className="p-3 rounded-2xl bg-white dark:bg-[#0F172A] border border-sky-200/70 dark:border-white/10 flex flex-col sm:flex-row sm:items-center gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedIds((prev) =>
                          prev.includes(item.id) ? prev.filter((x) => x !== item.id) : [...prev, item.id]
                        )
                      }
                      className="w-4 h-4 accent-sky-600 shrink-0 cursor-pointer"
                    />
                    <div className="w-20 h-14 rounded-xl overflow-hidden shrink-0 bg-sky-50 border border-sky-200/60">
                      <DiningPhoto
                        src={item.photoUrl}
                        placeId={item.placeId}
                        photoRef={item.photoRef}
                        category={item.category}
                        alt={item.name}
                        width={240}
                        height={160}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-sm font-black text-slate-900 dark:text-white">{item.name}</p>
                        {item._hasAdminOverride && (
                          <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-sky-100 text-sky-700">Admin Edited</span>
                        )}
                        {item.isFeatured && (
                          <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">Featured</span>
                        )}
                        {item._isHidden && (
                          <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-slate-200 text-slate-700">Hidden</span>
                        )}
                        {item.isClosed && (
                          <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700">Closed</span>
                        )}
                      </div>
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {item.category} • {item.locality} • {item.source === 'myjpg' ? 'Owner/Admin' : 'Google Places'}
                      </p>
                      <div className="flex gap-2 mt-1 text-[10px] font-bold">
                        <span className={item._hasVerifiedCover ? 'text-emerald-600' : 'text-amber-600'}>
                          {item._hasVerifiedCover ? '✓ Photo' : '⚠ Missing Photo'}
                        </span>
                        <span className={item._hasPublishedMenu ? 'text-emerald-600' : 'text-rose-600'}>
                          {item._hasPublishedMenu ? '✓ Menu' : '⚠ Missing Menu'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditor(item, 'info')}
                      className="px-2.5 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-900/40 text-sky-700 dark:text-sky-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditor(item, 'photos')}
                      className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" /> Photo
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditor(item, 'menu')}
                      className="px-2.5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" /> Menu
                    </button>
                    {item._hasAdminOverride && (
                      <button
                        type="button"
                        onClick={() => handleResetToOriginal(item)}
                        className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                        title="Reset to Original Source"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ADD NEW ESTABLISHMENT */}
      {activeTab === 'add' && (
        <form onSubmit={handleCreateManual} className="bg-white dark:bg-[#0F172A] border border-sky-200/80 dark:border-white/10 rounded-2xl p-5 space-y-3 max-w-2xl">
          <h3 className="text-base font-black text-slate-900 dark:text-white">Add New Food Establishment</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <input required placeholder="Business name *" value={newForm.name} onChange={(e) => setNewForm({ ...newForm, name: e.target.value })} className="px-3 py-2.5 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" />
            <select value={newForm.category} onChange={(e) => setNewForm({ ...newForm, category: e.target.value })} className="px-3 py-2.5 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white">
              {DINING_CATEGORIES.filter((c) => c.key !== 'All Dining').map((c) => <option key={c.key} value={c.key}>{c.labelEn}</option>)}
            </select>
            <input required placeholder="Locality (e.g. Kadamtala) *" value={newForm.locality} onChange={(e) => setNewForm({ ...newForm, locality: e.target.value })} className="px-3 py-2.5 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" />
            <input placeholder="Full address" value={newForm.address} onChange={(e) => setNewForm({ ...newForm, address: e.target.value })} className="px-3 py-2.5 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" />
            <input placeholder="Latitude" value={newForm.lat} onChange={(e) => setNewForm({ ...newForm, lat: e.target.value })} className="px-3 py-2.5 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" />
            <input placeholder="Longitude" value={newForm.lng} onChange={(e) => setNewForm({ ...newForm, lng: e.target.value })} className="px-3 py-2.5 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" />
            <input placeholder="Phone" value={newForm.phone} onChange={(e) => setNewForm({ ...newForm, phone: e.target.value })} className="px-3 py-2.5 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" />
            <input placeholder="WhatsApp" value={newForm.whatsappNumber} onChange={(e) => setNewForm({ ...newForm, whatsappNumber: e.target.value })} className="px-3 py-2.5 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" />
            <input placeholder="Website URL" value={newForm.website} onChange={(e) => setNewForm({ ...newForm, website: e.target.value })} className="px-3 py-2.5 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" />
            <input placeholder="Instagram URL" value={newForm.instagramUrl} onChange={(e) => setNewForm({ ...newForm, instagramUrl: e.target.value })} className="px-3 py-2.5 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" />
            <input placeholder="Open time (e.g. 09:00 AM)" value={newForm.open} onChange={(e) => setNewForm({ ...newForm, open: e.target.value })} className="px-3 py-2.5 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" />
            <input placeholder="Close time (e.g. 10:00 PM)" value={newForm.close} onChange={(e) => setNewForm({ ...newForm, close: e.target.value })} className="px-3 py-2.5 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" />
            <input placeholder="Price range (₹, ₹₹, ₹₹₹)" value={newForm.priceRangeText} onChange={(e) => setNewForm({ ...newForm, priceRangeText: e.target.value })} className="px-3 py-2.5 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" />
            <input placeholder="Cuisines (comma separated)" value={newForm.cuisineTypes} onChange={(e) => setNewForm({ ...newForm, cuisineTypes: e.target.value })} className="px-3 py-2.5 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" />
          </div>
          <textarea rows={2} placeholder="Description" value={newForm.description} onChange={(e) => setNewForm({ ...newForm, description: e.target.value })} className="w-full px-3 py-2.5 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 text-xs font-semibold text-slate-900 dark:text-white" />
          <div className="flex flex-wrap gap-2 text-xs font-bold">
            {(['dineIn', 'takeaway', 'delivery', 'parking', 'ac', 'outdoorSeating', 'vegOptions'] as const).map((k) => (
              <label key={k} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-sky-50 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 cursor-pointer">
                <input type="checkbox" checked={newForm[k]} onChange={(e) => setNewForm({ ...newForm, [k]: e.target.checked })} className="accent-sky-600" />
                {k}
              </label>
            ))}
          </div>
          <button type="submit" disabled={addingNew} className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black cursor-pointer disabled:opacity-60">
            {addingNew ? 'Creating...' : 'Create & Upload Photos/Menu'}
          </button>
        </form>
      )}

      {/* OWNER REGISTRATIONS */}
      {activeTab === 'registrations' && (
        <div className="space-y-2.5">
          {firestoreRestaurants.length === 0 ? (
            <p className="text-xs font-semibold text-slate-500 p-4 bg-white dark:bg-[#0F172A] rounded-2xl">No owner/community submissions yet.</p>
          ) : firestoreRestaurants.map((r) => (
            <div key={r.id} className="p-3.5 rounded-2xl bg-white dark:bg-[#0F172A] border border-sky-200/70 dark:border-white/10 flex items-center justify-between gap-3 flex-wrap">
              <div>
                <p className="text-sm font-black text-slate-900 dark:text-white">{r.name}</p>
                <p className="text-xs font-semibold text-slate-500">{r.category} • {r.locality} • Status: {r.status}</p>
              </div>
              <div className="flex gap-1.5">
                <button type="button" onClick={async () => { await updateDoc(doc(db, 'restaurants', r.id), { status: 'verified', isVerified: true, lastVerifiedAt: new Date().toISOString() }); await logAdminAction({ action: 'approve_registration', section: 'Cafés & Dining', targetCollection: 'restaurants', targetId: r.id, summary: `Approved ${r.name}` }); notify('success', `Approved ${r.name}`); }} className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold cursor-pointer">Approve</button>
                <button type="button" onClick={async () => { await updateDoc(doc(db, 'restaurants', r.id), { status: 'rejected', isVerified: false }); notify('success', `Rejected ${r.name}`); }} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer">Reject</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CLAIMS */}
      {activeTab === 'claims' && (
        <div className="space-y-2.5">
          {claims.length === 0 ? <p className="text-xs font-semibold text-slate-500 p-4 bg-white dark:bg-[#0F172A] rounded-2xl">No business claim requests yet.</p> : claims.map((c) => (
            <div key={c.id} className="p-3.5 rounded-2xl bg-white dark:bg-[#0F172A] border border-sky-200/70 dark:border-white/10 flex items-center justify-between gap-3 flex-wrap">
              <div>
                <p className="text-sm font-black text-slate-900 dark:text-white">{c.restaurantName}</p>
                <p className="text-xs font-semibold text-slate-500">{c.claimantName} ({c.claimantPhone}) • {c.status}</p>
                {c.notes && <p className="text-xs text-slate-600 dark:text-slate-300">{c.notes}</p>}
              </div>
              {c.status === 'pending' && (
                <div className="flex gap-1.5">
                  <button type="button" onClick={async () => { await updateDoc(doc(db, 'restaurantClaims', c.id), { status: 'approved', reviewedAt: new Date().toISOString() }); await logAdminAction({ action: 'approve_claim', section: 'Cafés & Dining', targetCollection: 'restaurantClaims', targetId: c.id, summary: `Approved claim for ${c.restaurantName}` }); notify('success', 'Claim approved.'); }} className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold cursor-pointer">Approve</button>
                  <button type="button" onClick={async () => { await updateDoc(doc(db, 'restaurantClaims', c.id), { status: 'rejected', reviewedAt: new Date().toISOString() }); notify('success', 'Claim rejected.'); }} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer">Reject</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* REPORTS */}
      {activeTab === 'reports' && (
        <div className="space-y-2.5">
          {reports.length === 0 ? <p className="text-xs font-semibold text-slate-500 p-4 bg-white dark:bg-[#0F172A] rounded-2xl">No reported listings yet.</p> : reports.map((rep) => (
            <div key={rep.id} className="p-3.5 rounded-2xl bg-white dark:bg-[#0F172A] border border-sky-200/70 dark:border-white/10 flex items-center justify-between gap-3 flex-wrap">
              <div>
                <p className="text-sm font-black text-slate-900 dark:text-white">{rep.restaurantName} — {rep.reason}</p>
                <p className="text-xs font-semibold text-slate-500">{rep.details} • {rep.status}</p>
              </div>
              {rep.status === 'open' && (
                <div className="flex gap-1.5">
                  <button type="button" onClick={async () => { await updateDoc(doc(db, 'restaurantReports', rep.id), { status: 'resolved', reviewedAt: new Date().toISOString() }); await logAdminAction({ action: 'resolve_report', section: 'Cafés & Dining', targetCollection: 'restaurantReports', targetId: rep.id }); notify('success', 'Report resolved.'); }} className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold cursor-pointer">Resolve</button>
                  <button type="button" onClick={async () => { await updateDoc(doc(db, 'restaurantReports', rep.id), { status: 'dismissed', reviewedAt: new Date().toISOString() }); notify('success', 'Report dismissed.'); }} className="px-3 py-1.5 rounded-lg bg-slate-500 text-white text-xs font-bold cursor-pointer">Dismiss</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* CATEGORIES */}
      {activeTab === 'categories' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {DINING_CATEGORIES.map((c) => {
            const count = allEstablishments.filter((e) => matchesDiningCategory(e, c.key)).length;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => { setCatFilter(c.key); setActiveTab('all'); }}
                className="text-left p-3.5 rounded-2xl bg-white dark:bg-[#0F172A] border border-sky-200/70 dark:border-white/10 hover:border-sky-400 cursor-pointer"
              >
                <p className="text-xs font-black text-slate-900 dark:text-white">{c.labelEn}</p>
                <p className="text-[11px] font-semibold text-sky-600 dark:text-sky-300 mt-0.5">{count} establishments</p>
              </button>
            );
          })}
        </div>
      )}

      {/* ACTIVITY LOGS */}
      {activeTab === 'logs' && (
        <div className="space-y-2">
          {auditLogs.length === 0 ? (
            <p className="text-xs font-semibold text-slate-500 p-4 bg-white dark:bg-[#0F172A] rounded-2xl">No editorial activity logged yet.</p>
          ) : auditLogs.map((log) => (
            <div key={log.id} className="p-3 rounded-xl bg-white dark:bg-[#0F172A] border border-sky-200/60 dark:border-white/10 text-xs">
              <p className="font-black text-slate-900 dark:text-white">{log.action} {log.targetId ? `• ${log.targetId}` : ''}</p>
              <p className="text-slate-500 dark:text-slate-400">{log.summary}</p>
              <p className="text-[10px] text-slate-400 mt-0.5">By UID {log.actorUid} • {log.createdAt ? new Date(log.createdAt).toLocaleString() : ''}</p>
            </div>
          ))}
        </div>
      )}

      {/* FULL ESTABLISHMENT EDITOR MODAL (with Photos, Menu, Featured, Live Mobile Preview) */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
          <div className="w-full max-w-4xl max-h-[92vh] bg-white dark:bg-[#0B1528] rounded-3xl border border-sky-200 dark:border-sky-800/60 flex flex-col overflow-hidden shadow-2xl">
            {/* Modal Header */}
            <div className="px-5 py-3.5 bg-gradient-to-r from-sky-50 to-blue-50 dark:from-[#0F203E] dark:to-[#0B1528] border-b border-sky-200/80 dark:border-sky-800/50 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">{draft.name || editingItem.name}</h3>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-sky-300/75">
                  ID: {editingItem.id} • Provider rating: {editingItem.rating > 0 ? `${editingItem.rating.toFixed(1)}★ (${editingItem.reviewCount})` : 'none'}
                </p>
              </div>
              <button type="button" onClick={() => setEditingItem(null)} className="p-2 rounded-full bg-white dark:bg-[#132342] cursor-pointer"><X className="w-4 h-4 text-slate-700 dark:text-white" /></button>
            </div>

            {/* Editor Sub-tabs */}
            <div className="flex gap-1.5 px-4 pt-3 pb-2 border-b border-sky-100 dark:border-sky-800/40 overflow-x-auto no-scrollbar">
              {[
                { id: 'info', label: 'Details' },
                { id: 'photos', label: `Photos (${(draft.galleryPhotos || []).length})` },
                { id: 'menu', label: `Menu (${(draft.menuItems || []).length} items, ${(draft.menuPages || []).length} pages)` },
                { id: 'featured', label: 'Featured & Offers' },
                { id: 'preview', label: 'Public Preview' }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setEditorTab(t.id as any)}
                  className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                    editorTab === t.id
                      ? 'bg-sky-600 text-white'
                      : 'bg-sky-50 dark:bg-[#132342] text-slate-700 dark:text-sky-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {uploadPct !== null && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-bold text-sky-700"><span>Uploading media...</span><span>{uploadPct}%</span></div>
                  <div className="h-2 rounded-full bg-sky-100 overflow-hidden"><div className="h-full bg-sky-600 transition-all" style={{ width: `${uploadPct}%` }} /></div>
                </div>
              )}

              {editorTab === 'info' && (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1"><span className="font-bold text-slate-600 dark:text-sky-200">Business Name</span><input value={draft.name || ''} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" /></label>
                    <label className="space-y-1"><span className="font-bold text-slate-600 dark:text-sky-200">Primary Category</span><select value={draft.category || 'Restaurants'} onChange={(e) => setDraft({ ...draft, category: e.target.value, categories: Array.from(new Set([e.target.value, ...(draft.categories || []).filter((c) => c !== draft.category)])) })} className="w-full px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white">{DINING_CATEGORIES.filter((c) => c.key !== 'All Dining').map((c) => <option key={c.key} value={c.key}>{c.labelEn}</option>)}</select></label>
                    <label className="space-y-1"><span className="font-bold text-slate-600 dark:text-sky-200">Locality</span><input value={draft.locality || ''} onChange={(e) => setDraft({ ...draft, locality: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" /></label>
                    <label className="space-y-1"><span className="font-bold text-slate-600 dark:text-sky-200">Address</span><input value={draft.address || ''} onChange={(e) => setDraft({ ...draft, address: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" /></label>
                    <label className="space-y-1"><span className="font-bold text-slate-600 dark:text-sky-200">Latitude</span><input type="number" step="any" value={draft.lat ?? ''} onChange={(e) => setDraft({ ...draft, lat: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" /></label>
                    <label className="space-y-1"><span className="font-bold text-slate-600 dark:text-sky-200">Longitude</span><input type="number" step="any" value={draft.lng ?? ''} onChange={(e) => setDraft({ ...draft, lng: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" /></label>
                    <label className="space-y-1"><span className="font-bold text-slate-600 dark:text-sky-200">Phone</span><input value={draft.phone || ''} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" /></label>
                    <label className="space-y-1"><span className="font-bold text-slate-600 dark:text-sky-200">WhatsApp</span><input value={draft.whatsappNumber || ''} onChange={(e) => setDraft({ ...draft, whatsappNumber: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" /></label>
                    <label className="space-y-1"><span className="font-bold text-slate-600 dark:text-sky-200">Website</span><input value={draft.website || ''} onChange={(e) => setDraft({ ...draft, website: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" /></label>
                    <label className="space-y-1"><span className="font-bold text-slate-600 dark:text-sky-200">Instagram URL</span><input value={draft.instagramUrl || ''} onChange={(e) => setDraft({ ...draft, instagramUrl: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" /></label>
                    <label className="space-y-1"><span className="font-bold text-slate-600 dark:text-sky-200">Facebook URL</span><input value={draft.facebookUrl || ''} onChange={(e) => setDraft({ ...draft, facebookUrl: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" /></label>
                    <label className="space-y-1"><span className="font-bold text-slate-600 dark:text-sky-200">Price Range</span><input placeholder="₹, ₹₹, ₹₹₹" value={draft.priceRangeText || ''} onChange={(e) => setDraft({ ...draft, priceRangeText: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" /></label>
                    <label className="space-y-1"><span className="font-bold text-slate-600 dark:text-sky-200">Open Time</span><input value={draft.openingHours?.open || ''} onChange={(e) => setDraft({ ...draft, openingHours: { open: e.target.value, close: draft.openingHours?.close || '' } })} className="w-full px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" /></label>
                    <label className="space-y-1"><span className="font-bold text-slate-600 dark:text-sky-200">Close Time</span><input value={draft.openingHours?.close || ''} onChange={(e) => setDraft({ ...draft, openingHours: { open: draft.openingHours?.open || '', close: e.target.value } })} className="w-full px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" /></label>
                  </div>
                  <label className="block space-y-1"><span className="font-bold text-slate-600 dark:text-sky-200">Description</span><textarea rows={2} value={draft.description || ''} onChange={(e) => setDraft({ ...draft, description: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" /></label>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {(['dineIn', 'takeaway', 'delivery', 'parking', 'ac', 'outdoorSeating', 'vegOptions'] as const).map((k) => (
                      <label key={k} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-sky-50 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-bold cursor-pointer">
                        <input type="checkbox" checked={Boolean(draft.facilities?.[k])} onChange={(e) => setDraft({ ...draft, facilities: { ...(draft.facilities || {}), [k]: e.target.checked } })} className="accent-sky-600" />
                        {k}
                      </label>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-sky-100 dark:border-sky-800/40">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 font-bold cursor-pointer"><input type="checkbox" checked={Boolean(draft.isVerified)} onChange={(e) => setDraft({ ...draft, isVerified: e.target.checked })} /> Verified</label>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer"><input type="checkbox" checked={Boolean(draft.isHidden)} onChange={(e) => setDraft({ ...draft, isHidden: e.target.checked })} /> Hidden</label>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 font-bold cursor-pointer"><input type="checkbox" checked={Boolean(draft.isClosed)} onChange={(e) => setDraft({ ...draft, isClosed: e.target.checked })} /> Permanently Closed</label>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 font-bold cursor-pointer"><input type="checkbox" checked={Boolean(draft.isArchived)} onChange={(e) => setDraft({ ...draft, isArchived: e.target.checked })} /> Archived</label>
                  </div>
                  <div className="flex items-center gap-2 pt-2">
                    <input value={mergeTargetId} onChange={(e) => setMergeTargetId(e.target.value)} placeholder="Merge into existing establishment ID (optional)" className="flex-1 px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-800 font-semibold text-slate-900 dark:text-white" />
                    <button type="button" onClick={handleMergeDuplicate} disabled={!mergeTargetId.trim()} className="px-3 py-2 rounded-xl bg-slate-800 text-white font-bold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"><GitMerge className="w-3.5 h-3.5" /> Merge</button>
                  </div>
                </div>
              )}

              {editorTab === 'photos' && (
                <div className="space-y-4">
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => { e.preventDefault(); void handleUploadPhotos(e.dataTransfer.files, 'gallery'); }}
                    className="border-2 border-dashed border-sky-300 dark:border-sky-700 rounded-2xl p-6 text-center bg-sky-50/50 dark:bg-[#132342]/60 space-y-2"
                  >
                    <Upload className="w-8 h-8 text-sky-600 mx-auto" />
                    <p className="text-xs font-black text-slate-800 dark:text-white">Drag & drop authentic photos here (JPG, PNG, WebP)</p>
                    <p className="text-[11px] font-semibold text-slate-500">Auto-compressed for fast mobile loading. Stored in Firebase Storage.</p>
                    <input ref={dragPhotoInputRef} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void handleUploadPhotos(e.target.files, 'gallery')} />
                    <div className="flex justify-center gap-2 flex-wrap pt-1">
                      <button type="button" onClick={() => dragPhotoInputRef.current?.click()} className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-black cursor-pointer">Select Gallery Photos</button>
                      <label className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-black cursor-pointer">
                        Upload Cover Photo
                        <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void handleUploadPhotos(e.target.files, 'cover')} />
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(draft.galleryPhotos || []).map((ph, idx) => {
                      const isCover = draft.coverPhotoUrl === ph.url;
                      return (
                        <div key={ph.id} className={`rounded-2xl border overflow-hidden ${isCover ? 'border-sky-500 ring-2 ring-sky-400/40' : 'border-sky-200 dark:border-sky-800'}`}>
                          <div className="aspect-video relative bg-slate-100">
                            <img src={ph.url} alt={ph.caption || ph.tag} className="w-full h-full object-cover" />
                            {isCover && <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-sky-600 text-white text-[10px] font-black">Main Cover</span>}
                          </div>
                          <div className="p-2.5 space-y-2 text-xs bg-white dark:bg-[#0F1C36]">
                            <div className="flex gap-1.5">
                              <select value={ph.tag} onChange={(e) => setDraft((p) => ({ ...p, galleryPhotos: (p.galleryPhotos || []).map((x) => x.id === ph.id ? { ...x, tag: e.target.value as DiningPhotoTag } : x) }))} className="px-2 py-1 rounded-lg bg-sky-50 dark:bg-[#132342] border border-sky-200 text-[11px] font-bold">
                                <option value="cover">Cover</option><option value="exterior">Exterior</option><option value="interior">Interior</option><option value="food">Food</option><option value="seating">Seating</option><option value="logo">Logo</option><option value="gallery">Gallery</option>
                              </select>
                              <button type="button" onClick={() => setDraft((p) => ({ ...p, coverPhotoUrl: ph.url }))} className="px-2 py-1 rounded-lg bg-sky-600 text-white text-[10px] font-bold cursor-pointer">Set Cover</button>
                              <button type="button" disabled={idx === 0} onClick={() => setDraft((p) => { const arr = [...(p.galleryPhotos || [])]; [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]]; return { ...p, galleryPhotos: arr }; })} className="p-1 rounded-lg bg-slate-100 disabled:opacity-40 cursor-pointer"><ChevronUp className="w-3.5 h-3.5" /></button>
                              <button type="button" disabled={idx === (draft.galleryPhotos || []).length - 1} onClick={() => setDraft((p) => { const arr = [...(p.galleryPhotos || [])]; [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]]; return { ...p, galleryPhotos: arr }; })} className="p-1 rounded-lg bg-slate-100 disabled:opacity-40 cursor-pointer"><ChevronDown className="w-3.5 h-3.5" /></button>
                              <button type="button" onClick={() => setDraft((p) => ({ ...p, galleryPhotos: (p.galleryPhotos || []).filter((x) => x.id !== ph.id), coverPhotoUrl: p.coverPhotoUrl === ph.url ? undefined : p.coverPhotoUrl }))} className="p-1 rounded-lg bg-rose-100 text-rose-700 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                            </div>
                            <input placeholder="Caption" value={ph.caption || ''} onChange={(e) => setDraft((p) => ({ ...p, galleryPhotos: (p.galleryPhotos || []).map((x) => x.id === ph.id ? { ...x, caption: e.target.value } : x) }))} className="w-full px-2.5 py-1 rounded-lg bg-sky-50/70 dark:bg-[#132342] border border-sky-200 text-[11px]" />
                            <input placeholder="Source attribution" value={ph.attribution || ''} onChange={(e) => setDraft((p) => ({ ...p, galleryPhotos: (p.galleryPhotos || []).map((x) => x.id === ph.id ? { ...x, attribution: e.target.value } : x) }))} className="w-full px-2.5 py-1 rounded-lg bg-sky-50/70 dark:bg-[#132342] border border-sky-200 text-[11px]" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {editorTab === 'menu' && (
                <div className="space-y-4 text-xs">
                  <div className="flex items-center justify-between flex-wrap gap-2 p-3 rounded-2xl bg-sky-50 dark:bg-[#132342] border border-sky-200 dark:border-sky-800">
                    <label className="inline-flex items-center gap-2 font-black text-slate-900 dark:text-white cursor-pointer">
                      <input type="checkbox" checked={Boolean(draft.menuPublished)} onChange={(e) => setDraft({ ...draft, menuPublished: e.target.checked })} className="w-4 h-4 accent-sky-600" />
                      Publish this Menu to Public Listing
                    </label>
                    <div className="flex gap-2 flex-wrap">
                      <input ref={menuUploadInputRef} type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={(e) => void handleUploadMenuFiles(e.target.files)} />
                      <button type="button" onClick={() => menuUploadInputRef.current?.click()} className="px-3 py-1.5 rounded-xl bg-sky-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"><Upload className="w-3.5 h-3.5" /> Upload Menu Pages / PDF</button>
                      <label className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer">
                        {extractingMenu ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                        Gemini Draft Extract
                        <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleExtractMenuWithGemini(f); }} />
                      </label>
                    </div>
                  </div>

                  {extractedDraftItems.length > 0 && (
                    <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="font-black text-amber-900 dark:text-amber-200">Gemini Extracted Draft ({extractedDraftItems.length} items) — Review before approving</p>
                        <button type="button" onClick={() => { setDraft((p) => ({ ...p, menuItems: [...(p.menuItems || []), ...extractedDraftItems] })); setExtractedDraftItems([]); notify('success', 'Approved into menu draft.'); }} className="px-3 py-1 rounded-lg bg-amber-600 text-white font-bold cursor-pointer">Approve All</button>
                      </div>
                      <div className="max-h-40 overflow-y-auto space-y-1">
                        {extractedDraftItems.map((it) => (
                          <div key={it.id} className="flex justify-between text-[11px] font-semibold"><span>{it.name} ({it.category})</span><span>₹{it.price}</span></div>
                        ))}
                      </div>
                    </div>
                  )}

                  {(draft.menuPages || []).length > 0 && (
                    <div className="flex gap-2.5 overflow-x-auto pb-1">
                      {(draft.menuPages || []).map((mp, idx) => (
                        <div key={mp.id} className="shrink-0 w-32 rounded-xl border border-sky-200 overflow-hidden bg-white dark:bg-[#0F1C36]">
                          {mp.type === 'pdf' ? (
                            <div className="h-32 flex flex-col items-center justify-center bg-sky-50 text-sky-700 font-bold"><FileText className="w-7 h-7" /><span className="text-[10px]">PDF</span></div>
                          ) : (
                            <img src={mp.url} alt={mp.label} className="w-full h-32 object-cover" />
                          )}
                          <div className="p-1.5 flex justify-between items-center">
                            <button type="button" disabled={idx === 0} onClick={() => setDraft((p) => { const arr = [...(p.menuPages || [])]; [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]]; return { ...p, menuPages: arr }; })} className="p-1 cursor-pointer"><ChevronUp className="w-3 h-3" /></button>
                            <button type="button" onClick={() => setDraft((p) => ({ ...p, menuPages: (p.menuPages || []).filter((x) => x.id !== mp.id) }))} className="p-1 text-rose-600 cursor-pointer"><Trash2 className="w-3 h-3" /></button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Add structured digital menu item */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-3 rounded-2xl border border-sky-200 dark:border-sky-800">
                    <input placeholder="Item name *" value={newMenuItem.name} onChange={(e) => setNewMenuItem({ ...newMenuItem, name: e.target.value })} className="px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-[#132342] border border-sky-200 col-span-2" />
                    <input placeholder="Category" value={newMenuItem.category} onChange={(e) => setNewMenuItem({ ...newMenuItem, category: e.target.value })} className="px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-[#132342] border border-sky-200" />
                    <input type="number" placeholder="Price ₹" value={newMenuItem.price} onChange={(e) => setNewMenuItem({ ...newMenuItem, price: e.target.value })} className="px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-[#132342] border border-sky-200" />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newMenuItem.name.trim()) return;
                        const nowIso = new Date().toISOString();
                        const item: MenuItem = {
                          id: `mi_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                          restaurantId: editingItem.id,
                          ownerId: adminUser?.uid || 'admin',
                          name: newMenuItem.name.trim(),
                          category: newMenuItem.category.trim() || 'General',
                          price: Number(newMenuItem.price || 0),
                          description: newMenuItem.description.trim(),
                          isVeg: newMenuItem.isVeg,
                          isEgg: newMenuItem.isEgg,
                          inStock: true,
                          source: 'owner',
                          createdAt: nowIso,
                          updatedAt: nowIso
                        };
                        setDraft((p) => ({ ...p, menuItems: [...(p.menuItems || []), item] }));
                        setNewMenuItem({ name: '', category: newMenuItem.category, price: '', description: '', isVeg: true, isEgg: false });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-bold cursor-pointer"
                    >
                      + Add Item
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {(draft.menuItems || []).map((it) => (
                      <div key={it.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-[#0F1C36] border border-sky-200/70">
                        <span className="font-bold">{it.name} <span className="text-slate-400">({it.category})</span></span>
                        <div className="flex items-center gap-2">
                          <span className="font-black text-sky-700">₹{it.price}</span>
                          <button type="button" onClick={() => setDraft((p) => ({ ...p, menuItems: (p.menuItems || []).map((x) => x.id === it.id ? { ...x, inStock: !x.inStock } : x) }))} className={`px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${it.inStock ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{it.inStock ? 'In Stock' : 'Out'}</button>
                          <button type="button" onClick={() => setDraft((p) => ({ ...p, menuItems: (p.menuItems || []).filter((x) => x.id !== it.id) }))} className="text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {editorTab === 'featured' && (
                <div className="space-y-3 text-xs">
                  <label className="inline-flex items-center gap-2 font-black text-slate-900 dark:text-white cursor-pointer">
                    <input type="checkbox" checked={Boolean(draft.isFeatured)} onChange={(e) => setDraft({ ...draft, isFeatured: e.target.checked })} className="w-4 h-4 accent-sky-600" />
                    Feature this Establishment (MYJPG Editorial Pick)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {EDITORIAL_FEATURED_SECTIONS.map((sec) => {
                      const active = (draft.featuredSections || []).includes(sec);
                      return (
                        <button
                          key={sec}
                          type="button"
                          onClick={() =>
                            setDraft((p) => {
                              const prev = p.featuredSections || [];
                              return { ...p, featuredSections: active ? prev.filter((x) => x !== sec) : [...prev, sec] };
                            })
                          }
                          className={`px-3 py-1.5 rounded-full border font-bold cursor-pointer ${
                            active ? 'bg-sky-600 text-white border-sky-600' : 'bg-sky-50 dark:bg-[#132342] text-slate-700 dark:text-sky-200 border-sky-200'
                          }`}
                        >
                          {sec}
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1"><span className="font-bold text-slate-600">Display Order</span><input type="number" value={draft.featuredOrder ?? 10} onChange={(e) => setDraft({ ...draft, featuredOrder: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl bg-sky-50 dark:bg-[#132342] border border-sky-200 font-semibold" /></label>
                    <label className="space-y-1"><span className="font-bold text-slate-600">Promotion Expiry Date</span><input type="date" value={draft.promotionExpiresAt || ''} onChange={(e) => setDraft({ ...draft, promotionExpiresAt: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-sky-50 dark:bg-[#132342] border border-sky-200 font-semibold" /></label>
                  </div>
                  <label className="block space-y-1"><span className="font-bold text-slate-600">Special Offer Text</span><input placeholder="e.g. 10% off family combo on weekends" value={draft.specialOffer || ''} onChange={(e) => setDraft({ ...draft, specialOffer: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-sky-50 dark:bg-[#132342] border border-sky-200 font-semibold" /></label>
                </div>
              )}

              {editorTab === 'preview' && previewMerged && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-black text-slate-800 dark:text-white">Live Mobile Public Card Preview</p>
                    <button type="button" onClick={() => setPreviewDark(!previewDark)} className="px-3 py-1 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold cursor-pointer">
                      {previewDark ? 'Switch to Light' : 'Switch to Dark'}
                    </button>
                  </div>
                  <div className={`mx-auto max-w-[360px] p-4 rounded-3xl border ${previewDark ? 'bg-[#091224] border-sky-800 text-white' : 'bg-[#EFF6FF] border-sky-200 text-slate-900'}`}>
                    <div className={`rounded-3xl overflow-hidden border ${previewDark ? 'bg-[#0F1C36] border-sky-800' : 'bg-white border-sky-200'}`}>
                      <div className="aspect-video relative bg-sky-100">
                        <DiningPhoto src={previewMerged.photoUrl} placeId={previewMerged.placeId} photoRef={previewMerged.photoRef} category={previewMerged.category} alt={previewMerged.name} />
                      </div>
                      <div className="p-4 space-y-1.5">
                        <h4 className="text-base font-black">{previewMerged.name}</h4>
                        <p className="text-xs opacity-75 flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {previewMerged.locality}, Jalpaiguri</p>
                        {previewMerged.specialOffer && <p className="text-xs font-bold text-amber-500">Offer: {previewMerged.specialOffer}</p>}
                        <p className="text-[11px] opacity-70">{(previewMerged._menuPages || []).length} menu pages • {(previewMerged.menuItems || []).length} digital items</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Action Bar */}
            <div className="px-5 py-3.5 bg-sky-50/70 dark:bg-[#0F1E3A] border-t border-sky-200 dark:border-sky-800/50 flex items-center justify-between flex-wrap gap-2">
              <div className="flex gap-2">
                {overridesMap[editingItem.id]?.previousPublished && (
                  <button type="button" onClick={handleRestorePrevious} disabled={saving} className="px-3 py-2 rounded-xl bg-amber-100 text-amber-900 text-xs font-bold cursor-pointer">Restore Previous</button>
                )}
                {overridesMap[editingItem.id] && (
                  <button type="button" onClick={() => handleResetToOriginal(editingItem)} className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-white text-xs font-bold cursor-pointer">Reset to Original</button>
                )}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={handleSaveDraft} disabled={saving} className="px-4 py-2 rounded-xl bg-white dark:bg-[#132342] border border-sky-300 text-sky-700 dark:text-sky-200 text-xs font-black inline-flex items-center gap-1 cursor-pointer"><Save className="w-3.5 h-3.5" /> Save Draft</button>
                <button type="button" onClick={handlePublish} disabled={saving} className="px-4 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-60">
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />} Publish Live
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
