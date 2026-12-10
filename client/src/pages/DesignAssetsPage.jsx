import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Image as ImageIcon,
  RotateCcw,
  Ruler,
  Upload,
} from 'lucide-react';
import { useHunter } from '../context/HunterContext.jsx';
import { api } from '../services/apiClient.js';
import {
  DecryptedText,
  ScrollReveal,
  ShimmerButton,
  SpotlightCard,
  StaggerGrid,
  StaggerItem,
} from '../components/fx/index.js';

function readImageDimensions(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth || 0, height: img.naturalHeight || 0, previewUrl: url });
    };
    img.onerror = () => {
      resolve({ width: 0, height: 0, previewUrl: url });
    };
    img.src = url;
  });
}

export function DesignAssetsPage() {
  const { designAssets, refreshAssets, pushToast } = useHunter();
  const [slots, setSlots] = useState([]);
  const [selectedKey, setSelectedKey] = useState('hq_monarch');

  const [pendingFile, setPendingFile] = useState(null);
  const [measured, setMeasured] = useState(null); // { width, height, previewUrl }
  const [validationMsg, setValidationMsg] = useState(null); // { ok, text, isWarning }
  const [uploading, setUploading] = useState(false);

  const loadSlots = async () => {
    const list = await refreshAssets();
    setSlots(list || []);
  };

  useEffect(() => {
    if (designAssets?.length) {
      setSlots(designAssets);
    } else {
      loadSlots();
    }
  }, [designAssets]);

  useEffect(() => {
    return () => {
      if (measured?.previewUrl) URL.revokeObjectURL(measured.previewUrl);
    };
  }, [measured]);

  const selectedSlot = slots.find((s) => s.key === selectedKey) || slots[0];

  const handleSelectSlot = (key) => {
    setSelectedKey(key);
    setPendingFile(null);
    if (measured?.previewUrl) URL.revokeObjectURL(measured.previewUrl);
    setMeasured(null);
    setValidationMsg(null);
  };

  const handleFileChosen = async (file) => {
    if (!file || !selectedSlot) return;
    if (measured?.previewUrl) URL.revokeObjectURL(measured.previewUrl);

    const dims = await readImageDimensions(file);
    setPendingFile(file);
    setMeasured(dims);

    if (dims.width && dims.height) {
      if (dims.width < selectedSlot.minWidth || dims.height < selectedSlot.minHeight) {
        setValidationMsg({
          ok: false,
          isWarning: false,
          text: `Dimensions too small (${dims.width} × ${dims.height} px). ${selectedSlot.label} requires at least ${selectedSlot.minWidth} × ${selectedSlot.minHeight} px (recommended ${selectedSlot.recommendedWidth} × ${selectedSlot.recommendedHeight} px).`,
        });
        return;
      }

      const targetRatio = selectedSlot.recommendedWidth / selectedSlot.recommendedHeight;
      const actualRatio = dims.width / dims.height;
      const ratioDiff = Math.abs(targetRatio - actualRatio) / targetRatio;

      if (ratioDiff > 0.32) {
        setValidationMsg({
          ok: true,
          isWarning: true,
          text: `Measured ${dims.width} × ${dims.height} px. Minimum size passed, though ${selectedSlot.aspectLabel} (${selectedSlot.recommendedWidth} × ${selectedSlot.recommendedHeight} px) fits best without cropping.`,
        });
      } else {
        setValidationMsg({
          ok: true,
          isWarning: false,
          text: `Verified ${dims.width} × ${dims.height} px — ideal match for ${selectedSlot.label}.`,
        });
      }
    } else {
      setValidationMsg({
        ok: true,
        isWarning: false,
        text: `Vector/Image ready (${file.name}). Recommended ${selectedSlot.recommendedWidth} × ${selectedSlot.recommendedHeight} px.`,
      });
    }
  };

  const uploadSelected = async () => {
    if (!pendingFile || !selectedSlot) return;
    if (validationMsg && !validationMsg.ok) return;

    setUploading(true);
    try {
      const fd = new FormData();
      if (measured?.width) fd.append('width', String(measured.width));
      if (measured?.height) fd.append('height', String(measured.height));
      fd.append('file', pendingFile);

      await api.post(`/assets/${selectedSlot.key}`, fd);
      await loadSlots();
      setPendingFile(null);
      setMeasured(null);
      setValidationMsg(null);
      pushToast({
        tone: 'gold',
        title: 'Theme Asset Updated',
        message: `${selectedSlot.label} now uses your uploaded image.`,
      });
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Upload Rejected', message: err.message });
    } finally {
      setUploading(false);
    }
  };

  const resetSlot = async (slotKey) => {
    try {
      await api.delete(`/assets/${slotKey}`);
      await loadSlots();
      pushToast({
        tone: 'blue',
        title: 'Restored Default Artwork',
        message: 'Slot reverted to built-in Shadow System illustration.',
      });
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Reset Failed', message: err.message });
    }
  };

  const customCount = slots.filter((s) => s.isCustom).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
      <ScrollReveal preset="chromatic">
        <SpotlightCard variant="glow" beam>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <div className="system-eyebrow">
                <DecryptedText text="Design Theme Asset Studio" />
              </div>
              <h1 className="system-title" style={{ margin: '4px 0 6px', fontSize: 'clamp(1.5rem, 3vw, 2.2rem)' }}>
                Custom Theme Images &amp; Dimension Studio
              </h1>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.88rem', maxWidth: '720px' }}>
                Select any design slot below—Headquarters throne, Hunter loadout, Dungeon gate, Boss arena, World map, or Shadow Army—to inspect its exact pixel requirements and upload your own artwork.
              </p>
            </div>
            <span className="sys-badge sys-badge--gold">
              {customCount} / {slots.length} Custom Active
            </span>
          </div>
        </SpotlightCard>
      </ScrollReveal>

      {/* Main Upload Workbench for Selected Slot */}
      {selectedSlot && (
        <div className="pm-asymmetric-row" style={{ alignItems: 'stretch' }}>
          {/* Left: Slot Selector List */}
          <SpotlightCard style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div className="system-eyebrow" style={{ marginBottom: '6px' }}>
              01 / Select What To Upload
            </div>
            {slots.map((slot, idx) => {
              const active = slot.key === selectedSlot.key;
              return (
                <button
                  key={slot.key}
                  type="button"
                  onClick={() => handleSelectSlot(slot.key)}
                  style={{
                    textAlign: 'left',
                    padding: '11px 12px',
                    background: active ? 'var(--pm-yellow)' : 'rgba(14, 21, 29, 0.72)',
                    color: active ? 'var(--pm-ink)' : '#ffffff',
                    border: `1px solid ${active ? 'var(--pm-yellow)' : 'var(--border-subtle)'}`,
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', opacity: active ? 0.75 : 0.6 }}>
                      {String(idx + 1).padStart(2, '0')} • {slot.category.toUpperCase()}
                    </div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{slot.label}</div>
                  </div>
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.68rem',
                      padding: '2px 7px',
                      borderRadius: '999px',
                      border: `1px solid ${active ? 'rgba(14,21,29,0.4)' : 'rgba(255,255,255,0.22)'}`,
                    }}
                  >
                    {slot.isCustom ? 'CUSTOM' : 'DEFAULT'}
                  </span>
                </button>
              );
            })}
          </SpotlightCard>

          {/* Right: Upload & Dimension Inspector */}
          <SpotlightCard variant="glow" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <div className="system-eyebrow">02 / Selected Slot Specification</div>
                <h2 className="system-title" style={{ margin: '4px 0', fontSize: '1.4rem' }}>
                  {selectedSlot.label}
                </h2>
                <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
                  {selectedSlot.description}
                </p>
              </div>
              {selectedSlot.isCustom && (
                <button
                  type="button"
                  className="sys-btn sys-btn--ghost"
                  onClick={() => resetSlot(selectedSlot.key)}
                  style={{ padding: '7px 14px', fontSize: '0.78rem' }}
                >
                  <RotateCcw size={14} /> Reset Default
                </button>
              )}
            </div>

            {/* Required Dimension Spec Box */}
            <div
              style={{
                padding: '14px 16px',
                border: '1px solid rgba(255, 255, 31, 0.45)',
                background: 'rgba(255, 255, 31, 0.05)',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: '12px',
              }}
            >
              <div>
                <div className="system-eyebrow" style={{ color: 'var(--pm-yellow)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <Ruler size={12} /> Recommended Size
                </div>
                <div style={{ fontWeight: 700, fontSize: '1.05rem', marginTop: '3px' }}>
                  {selectedSlot.recommendedWidth} × {selectedSlot.recommendedHeight} px
                </div>
              </div>
              <div>
                <div className="system-eyebrow">Minimum Required</div>
                <div style={{ fontWeight: 600, fontSize: '0.96rem', marginTop: '3px' }}>
                  {selectedSlot.minWidth} × {selectedSlot.minHeight} px
                </div>
              </div>
              <div>
                <div className="system-eyebrow">Aspect &amp; Format</div>
                <div style={{ fontSize: '0.84rem', marginTop: '3px' }}>
                  {selectedSlot.aspectLabel} • {selectedSlot.acceptedFormats}
                </div>
              </div>
            </div>

            {/* Current Active Preview vs Pending Upload Preview */}
            <div className="grid-2" style={{ gap: '14px' }}>
              <div>
                <div className="system-eyebrow" style={{ marginBottom: '6px' }}>
                  Active In Theme ({selectedSlot.isCustom ? 'Custom Upload' : 'Built-In Default'})
                </div>
                <div
                  style={{
                    height: 210,
                    background: '#0a1016',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                  }}
                >
                  {selectedSlot.activeUrl ? (
                    <img
                      src={selectedSlot.activeUrl}
                      alt={selectedSlot.label}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                      Optional — No custom image set
                    </span>
                  )}
                </div>
              </div>

              <div>
                <div className="system-eyebrow" style={{ marginBottom: '6px' }}>
                  New Upload Preview {measured ? `(${measured.width} × ${measured.height} px)` : ''}
                </div>
                <label
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleFileChosen(e.dataTransfer.files?.[0]);
                  }}
                  style={{
                    height: 210,
                    border: '1px dashed rgba(255, 255, 255, 0.38)',
                    background: 'rgba(10, 16, 22, 0.8)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    overflow: 'hidden',
                    position: 'relative',
                    textAlign: 'center',
                    padding: '12px',
                  }}
                >
                  {measured?.previewUrl ? (
                    <img
                      src={measured.previewUrl}
                      alt="Upload Preview"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <>
                      <Upload size={26} color="var(--pm-yellow)" style={{ marginBottom: '8px' }} />
                      <span style={{ fontWeight: 600, fontSize: '0.88rem' }}>
                        Click or Drop Image Here
                      </span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                        Must be ≥ {selectedSlot.minWidth} × {selectedSlot.minHeight} px
                      </span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    style={{ display: 'none' }}
                    onChange={(e) => handleFileChosen(e.target.files?.[0])}
                  />
                </label>
              </div>
            </div>

            {validationMsg && (
              <div
                style={{
                  padding: '10px 14px',
                  border: `1px solid ${
                    !validationMsg.ok
                      ? 'var(--danger)'
                      : validationMsg.isWarning
                      ? 'var(--warning)'
                      : 'var(--success)'
                  }`,
                  background: 'rgba(14, 21, 29, 0.9)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  fontSize: '0.84rem',
                  color: !validationMsg.ok
                    ? '#ff98a5'
                    : validationMsg.isWarning
                    ? 'var(--warning)'
                    : 'var(--success)',
                }}
              >
                {validationMsg.ok ? <CheckCircle2 size={17} /> : <AlertTriangle size={17} />}
                <span>{validationMsg.text}</span>
              </div>
            )}

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <label className="pm-pill-btn" style={{ cursor: 'pointer' }}>
                <ImageIcon size={15} />
                <span>Choose File</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  style={{ display: 'none' }}
                  onChange={(e) => handleFileChosen(e.target.files?.[0])}
                />
              </label>
              <ShimmerButton
                disabled={!pendingFile || uploading || (validationMsg && !validationMsg.ok)}
                onClick={uploadSelected}
              >
                <Upload size={15} />
                <span>{uploading ? 'Uploading...' : 'Upload & Apply to Theme'}</span>
              </ShimmerButton>
            </div>
          </SpotlightCard>
        </div>
      )}

      {/* Full Slot Gallery */}
      <ScrollReveal preset="chromatic">
        <div className="system-eyebrow" style={{ marginBottom: '14px' }}>
          03 / All Design Theme Slots
        </div>
        <StaggerGrid className="grid-4">
          {slots.map((slot) => (
            <StaggerItem key={slot.key}>
              <SpotlightCard
                viewCursor
                onClick={() => handleSelectSlot(slot.key)}
                style={{
                  padding: '12px',
                  cursor: 'pointer',
                  borderColor: selectedSlot?.key === slot.key ? 'var(--pm-yellow)' : undefined,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  height: '100%',
                }}
              >
                <div
                  style={{
                    height: 120,
                    background: '#0a1016',
                    border: '1px solid var(--border-subtle)',
                    overflow: 'hidden',
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  {slot.activeUrl ? (
                    <img
                      src={slot.activeUrl}
                      alt={slot.label}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>No custom image</span>
                  )}
                </div>
                <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{slot.label}</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                  {slot.recommendedWidth} × {slot.recommendedHeight} px • {slot.isCustom ? 'Custom' : 'Default'}
                </div>
              </SpotlightCard>
            </StaggerItem>
          ))}
        </StaggerGrid>
      </ScrollReveal>
    </div>
  );
}
