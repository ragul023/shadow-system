import React, { useCallback, useEffect, useState } from 'react';
import { Coins, ShoppingBag, Sparkles } from 'lucide-react';
import { api } from '../services/apiClient.js';
import { useHunter } from '../context/HunterContext.jsx';
import { HoloPanel } from '../components/common/HoloPanel.jsx';
import { StoreCatalog } from '../components/inventory/StoreCatalog.jsx';
import { ZanpakutoDetail } from '../components/inventory/ZanpakutoDetail.jsx';
import { ZanpakutoReveal } from '../components/inventory/ZanpakutoReveal.jsx';

export function StorePage() {
  const { hunterData, refreshHunter, pushToast } = useHunter();
  const [inventory, setInventory] = useState({ owned: [], catalog: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedItem, setSelectedItem] = useState(null);
  const [revealedItem, setRevealedItem] = useState(null);

  const loadStore = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get('/inventory');
      setInventory(data || { owned: [], catalog: [] });
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Could not load the store catalog.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadStore(); void refreshHunter(); }, [loadStore, refreshHunter]);

  const acquireItem = async (item) => {
    try {
      const result = await api.post(`/inventory/acquire/${item.id}`, {});
      await Promise.all([refreshHunter(), loadStore()]);
      setSelectedItem(null);
      setRevealedItem({ ...result.item, userInventoryId: result.inventoryItem?.id });
    } catch (purchaseError) {
      pushToast({ tone: 'warn', title: 'Cannot Acquire', message: purchaseError.message });
    }
  };

  const hunter = hunterData?.hunter;
  const ownedZanpakuto = inventory.owned.filter((item) => item.slot_code === 'zanpakuto').length;
  const zanpakutoCount = inventory.catalog.filter((item) => item.slot_code === 'zanpakuto').length;

  return (
    <div className="store-page">
      <header className="zan-store-hero store-page__hero">
        <div className="system-eyebrow">SOUL SOCIETY · SEALED ARSENAL</div>
        <h1>The Soul Society Store</h1>
        <p>Browse sealed Zanpakuto, reiatsu disciplines, Kidō, and combat arts. Progression opens each seal; Gold acquires most releases.</p>
        <div className="store-page__stats">
          <span className="sys-badge sys-badge--gold"><Sparkles size={14} /> {ownedZanpakuto} / {zanpakutoCount} blades collected</span>
          <span className="sys-badge"><ShoppingBag size={14} /> {inventory.catalog.length} artifacts</span>
          <span className="sys-badge sys-badge--gold"><Coins size={14} /> {Number(hunter?.gold || 0).toLocaleString()} Gold</span>
        </div>
      </header>
      <HoloPanel className="store-page__note">
        <strong>Release by release.</strong> Rank-gated items remain visible with their rarity effects. A few canon-defining blades are earned through progression and cannot be bought with Gold.
      </HoloPanel>
      <StoreCatalog catalog={inventory.catalog} loading={loading} error={error} onRetry={loadStore} onAcquire={acquireItem} onOpen={setSelectedItem} />
      <ZanpakutoReveal item={revealedItem} onClose={() => setRevealedItem(null)} />
      <ZanpakutoDetail item={selectedItem} onClose={() => setSelectedItem(null)} onAcquire={acquireItem} currentRankOrder={hunter?.rank_order || 1} />
    </div>
  );
}
