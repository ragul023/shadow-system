import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Flame, Flag, Trophy } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine.js';
import { STAT_META } from '../config/constants.js';
import { GlowProgressBar } from '../components/common/GlowProgressBar.jsx';
import { RankEmblem } from '../components/hunter/RankEmblem.jsx';
import { StatRadarChart } from '../components/hunter/StatRadarChart.jsx';
import { NextFormPreview } from '../components/hunter/NextFormPreview.jsx';
import { WeeklyStreakCalendar } from '../components/hunter/WeeklyStreakCalendar.jsx';
import {
  AnimatedNumber,
  DecryptedText,
  GsapScrollSection,
  ScrollReveal,
  ShimmerButton,
  SpotlightCard,
  StaggerGrid,
  StaggerItem,
} from '../components/fx/index.js';
import { useHunter } from '../context/HunterContext.jsx';
import { useSync } from '../context/SyncContext.jsx';
import { enqueueOfflineMutation, loadLocalCache, saveLocalCache } from '../db/indexedDb.js';
import { api } from '../services/apiClient.js';
import { DEFAULT_PROFILE_ICON, progressionIconFor, progressionRewardAssets } from '../config/progressionRewards.js';

export function HeadquartersPage() {
  const { hunterData, refreshHunter, handleRewardFeedback, pushToast } = useHunter();
  const { refreshQueueCount } = useSync();

  const [board, setBoard] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [achievements, setAchievements] = useState([]);
  const [completingId, setCompletingId] = useState(null);
  const [profileIcon, setProfileIcon] = useState(DEFAULT_PROFILE_ICON);
  const [dataReady, setDataReady] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [b, c, a] = await Promise.all([
        api.get('/quests/daily-board'),
        api.get('/campaigns'),
        api.get('/achievements'),
      ]);
      setBoard(b);
      setCampaigns(c || []);
      setAchievements((a || []).filter((x) => x.unlocked).slice(0, 4));
      await saveLocalCache('dailyBoard', b);
    } catch {
      const cached = await loadLocalCache('dailyBoard');
      if (cached) setBoard(cached);
    } finally {
      setDataReady(true);
    }
  }, []);

  useEffect(() => {
    soundEngine.setSceneAmbience('headquarters');
    refreshHunter();
    loadData();
  }, [refreshHunter, loadData]);

  useEffect(() => {
    let mounted = true;
    const loadProfileIcon = async () => {
      try {
        const data = await api.get('/ranks');
        if (mounted) setProfileIcon(progressionIconFor(data.activeBadgeRankCode));
      } catch { /* keep the default profile image available offline */ }
    };
    const onProfileIconChanged = (event) => setProfileIcon(progressionIconFor(event.detail));
    void loadProfileIcon();
    window.addEventListener('profile-badge-updated', onProfileIconChanged);
    return () => {
      mounted = false;
      window.removeEventListener('profile-badge-updated', onProfileIconChanged);
    };
  }, []);

  const completeQuest = async (quest) => {
    setCompletingId(quest.id);
    try {
      if (!navigator.onLine) {
        await enqueueOfflineMutation({
          entityType: 'quest',
          entityId: quest.id,
          action: 'complete_quest',
          payload: { actualMinutes: quest.estimated_minutes || 30 },
        });
        await refreshQueueCount();
        pushToast({
          tone: 'warn',
          title: 'Queued Offline Completion',
          message: `"${quest.name}" will sync automatically when online.`,
        });
        return;
      }
      const res = await api.post(`/quests/${quest.id}/complete`, {
        actualMinutes: quest.actual_minutes || quest.estimated_minutes,
        qualityRating: 4,
      });
      handleRewardFeedback(res.reward);
      await Promise.all([refreshHunter(), loadData()]);
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Action Notice', message: err.message });
    } finally {
      setCompletingId(null);
    }
  };

  const hunter = hunterData?.hunter;
  const progressionArt = progressionRewardAssets(hunter?.rank_code || 'E').image || progressionRewardAssets('E').image;
  const stats = hunterData?.stats || {};
  const todaysQuests = [
    ...(board?.mainMission || []),
    ...(board?.recoveryMissions || []),
    ...(board?.secondaryMissions || []),
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '64px' }}>
      {/* Editorial Playmaker Hero Section */}
      <section style={{ paddingTop: '18px' }}>
        <div style={{ textAlign: 'center', marginBottom: '48px' }}>
          <div className="pm-wordmark-xl" style={{ fontSize: 'clamp(3.8rem, 12vw, 9.2rem)' }}>
            MONARCH
          </div>
          <div
            className="pm-script-accent"
            style={{ fontSize: 'clamp(2.5rem, 6vw, 4.4rem)', marginTop: '-16px' }}
          >
            {hunter?.hunter_name || 'Awakened'}
          </div>
          <div className="system-eyebrow" style={{ marginTop: '14px', letterSpacing: '0.18em' }}>
            {hunter?.rank_name || 'UNSEATED SOUL REAPER'} — LEVEL {hunter?.level || 1} — RELEASE {hunter?.evolution_stage || 1}
          </div>
        </div>

        {/* Playmaker Intro Statement + Pill Button */}
        <ScrollReveal preset="chromatic" animationKey={hunterData ? 'loaded' : 'loading'}>
          <div style={{ maxWidth: '880px' }}>
            <div className="system-eyebrow" style={{ marginBottom: '12px' }}>
              SOUL SOCIETY — {board?.loadMode?.toUpperCase() || 'BALANCED'} TRAINING
            </div>
            <h1
              className="system-title"
              style={{
                fontSize: 'clamp(1.7rem, 3.6vw, 2.85rem)',
                margin: '0 0 24px',
                color: 'var(--text-primary)',
              }}
            >
              Daily discipline forged into spiritual pressure, sharpening your Zanpakutō from first release to Bankai.
            </h1>
            <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
              <Link to="/quests" className="pm-pill-btn">
                <span>Open Quest Board</span>
                <span className="pm-arrow-line" />
              </Link>
              <Link to="/profile" className="pm-pill-btn">
                <span>Soul Reaper Status</span>
                <span className="pm-arrow-line" />
              </Link>
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* Asymmetric Showcase: 3D Throne Room + Status Panel */}
      <GsapScrollSection animationKey={hunterData && dataReady ? 'loaded' : 'loading'}>
        <div className="pm-asymmetric-row" style={{ alignItems: 'stretch' }}>
          <SpotlightCard className="soul-reaper-id-card" viewCursor style={{ padding: 0, overflow: 'hidden' }}>
            <div className="soul-reaper-id-card__art">
              <img src={progressionArt} alt={`${hunter?.rank_name || 'Soul Reaper'} rank progression artwork`} onError={(event) => { event.currentTarget.src = progressionRewardAssets('E').image; }} />
              <div className="soul-reaper-id-card__art-label">CURRENT FORM · {hunter?.rank_code || 'E'}</div>
            </div>
            <div className="soul-reaper-id-card__details">
              <div className="system-eyebrow">SOUL SOCIETY · PERSONNEL RECORD</div>
              <h2>{hunter?.hunter_name || 'Awakened Soul Reaper'}</h2>
              <div className="soul-reaper-id-card__rank">{hunter?.rank_name || 'Unseated Soul Reaper'}</div>
              <p>{hunter?.rank_title || 'Substitute Soul Reaper'} · Release {hunter?.evolution_stage || 1}</p>
              <div className="soul-reaper-id-card__stats">
                <div><span>LEVEL</span><strong>{hunter?.level || 1}</strong></div>
                <div><span>POWER</span><strong>{Number(hunter?.overall_power || 0).toLocaleString()}</strong></div>
                <div><span>STREAK</span><strong>{hunter?.current_streak || 0}d</strong></div>
              </div>
              <Link to="/profile" className="sys-btn sys-btn--ghost soul-reaper-id-card__link">Open Soul Reaper Profile <span aria-hidden="true">→</span></Link>
            </div>
          </SpotlightCard>

          <SpotlightCard style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div style={{ position: 'relative', flex: '0 0 58px', width: 58, height: 58 }}>
                <img
                  src={profileIcon}
                  alt="Equipped player profile icon"
                  onError={() => setProfileIcon(DEFAULT_PROFILE_ICON)}
                  style={{ width: 54, height: 54, borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--pm-yellow)', boxShadow: '0 0 16px rgba(225,6,0,.24)' }}
                />
                <div style={{ position: 'absolute', right: -3, bottom: -3, borderRadius: '50%', background: 'var(--bg-primary)', lineHeight: 0 }}>
                  <RankEmblem code={hunter?.rank_code || 'E'} size={25} />
                </div>
              </div>
              <div style={{ flex: 1 }}>
                <div className="system-eyebrow">{hunter?.active_title || 'Awakened Weakest'}</div>
                <div className="system-title" style={{ fontSize: '1.45rem', marginTop: '2px' }}>
                  <DecryptedText text={hunter?.rank_name || 'Unseated Soul Reaper'} />
                </div>
              </div>
              <span className="sys-badge sys-badge--gold">{hunter?.current_streak || 0}D STREAK</span>
            </div>

            <GlowProgressBar
              value={hunter?.current_xp || 0}
              max={hunter?.xpToNextLevel || 150}
              label="Level Progression"
              sublabel={`${hunter?.current_xp || 0} / ${hunter?.xpToNextLevel || 150} XP`}
            />

            <div className="grid-3" style={{ gap: '10px' }}>
              <div style={{ padding: '12px', border: '1px solid var(--border-subtle)' }}>
                <div className="system-eyebrow">Power</div>
                <div className="system-title" style={{ fontSize: '1.35rem', color: 'var(--pm-yellow)', marginTop: '4px' }}>
                  <AnimatedNumber value={hunter?.overall_power || 100} />
                </div>
              </div>
              <div style={{ padding: '12px', border: '1px solid var(--border-subtle)' }}>
                <div className="system-eyebrow">Cleared</div>
                <div className="system-title" style={{ fontSize: '1.35rem', marginTop: '4px' }}>
                  <AnimatedNumber value={hunter?.total_quests_completed || 0} />
                </div>
              </div>
              <div style={{ padding: '12px', border: '1px solid var(--border-subtle)' }}>
                <div className="system-eyebrow">Points</div>
                <div className="system-title" style={{ fontSize: '1.35rem', color: 'var(--success)', marginTop: '4px' }}>
                  <AnimatedNumber value={hunter?.stat_points || 0} />
                </div>
              </div>
            </div>

            <StatRadarChart stats={stats} height={210} />
          </SpotlightCard>
        </div>
      </GsapScrollSection>

      <NextFormPreview data={hunterData} />

      <WeeklyStreakCalendar currentStreak={hunter?.current_streak || 0} />

      {/* Playmaker Services-Style Inline Stat Matrix */}
      <ScrollReveal preset="chromatic" animationKey={dataReady ? 'loaded' : 'loading'}>
        <section>
          <div className="system-eyebrow" style={{ marginBottom: '14px' }}>
            02 / Eight Spiritual Attributes
          </div>
          <div
            style={{
              fontSize: 'clamp(1.4rem, 3vw, 2.35rem)',
              fontWeight: 500,
              letterSpacing: '-0.025em',
              lineHeight: 1.4,
            }}
          >
            {STAT_META.map((m, idx) => (
              <React.Fragment key={m.key}>
                <Link
                  to="/profile"
                  style={{
                    color: 'var(--text-primary)',
                    transition: 'color 0.2s ease',
                  }}
                >
                  {m.label} <small style={{ fontSize: '.68em', color: 'var(--text-secondary)' }}>({m.meaning})</small>
                </Link>
                <sup
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.68rem',
                    color: 'var(--pm-yellow)',
                    marginLeft: '4px',
                  }}
                >
                  {Number(stats[m.key] || 10).toFixed(0)}
                </sup>
                {idx < STAT_META.length - 1 && (
                  <span style={{ color: 'var(--text-muted)', margin: '0 12px' }}>/</span>
                )}
              </React.Fragment>
            ))}
          </div>
        </section>
      </ScrollReveal>

      {/* Adaptive Priority Quests Grid */}
      <section>
        <ScrollReveal preset="chromatic" animationKey={dataReady ? 'loaded' : 'loading'}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              flexWrap: 'wrap',
              gap: '16px',
              marginBottom: '22px',
            }}
          >
            <div>
              <div className="system-eyebrow">03 / Adaptive Daily Missions</div>
              <h2 className="system-title" style={{ fontSize: 'clamp(1.5rem, 3vw, 2.2rem)', margin: '6px 0 4px' }}>
                Today&apos;s Active Operations
              </h2>
              {board?.advisoryMessage && (
                <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                  {board.advisoryMessage}
                </div>
              )}
            </div>
            <Link to="/quests" className="pm-pill-btn">
              <span>View all quests</span>
              <span className="pm-arrow-line" />
            </Link>
          </div>
        </ScrollReveal>

        {todaysQuests.length === 0 ? (
          <SpotlightCard style={{ textAlign: 'center', padding: '32px' }}>
            All daily missions cleared. Open <Link to="/quests" style={{ color: 'var(--pm-yellow)' }}>Quest Board</Link> or <Link to="/mentor" style={{ color: 'var(--pm-yellow)' }}>AI Mentor</Link>.
          </SpotlightCard>
        ) : (
          <StaggerGrid className="grid-2" animationKey={dataReady ? 'loaded' : 'loading'}>
            {todaysQuests.map((q, idx) => (
              <StaggerItem key={q.id}>
                <SpotlightCard
                  viewCursor
                  beam={q.quest_type === 'daily_main'}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '18px',
                    height: '100%',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '12px' }}>
                      <span className="system-eyebrow">
                        0{idx + 1} / {q.quest_type === 'daily_main' ? 'MAIN QUEST' : q.quest_type.replace('_', ' ')}
                      </span>
                      <span className="sys-badge sys-badge--gold">+{q.xp_reward} XP</span>
                    </div>
                    <h3 className="system-title" style={{ fontSize: '1.22rem', margin: '0 0 6px' }}>
                      {q.name}
                    </h3>
                    <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                      {q.estimated_minutes}m est • {q.difficulty} {q.category_name ? `• ${q.category_name}` : ''}
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="pm-arrow-line" />
                    <ShimmerButton
                      disabled={completingId === q.id}
                      onClick={() => completeQuest(q)}
                      style={{ padding: '8px 16px', fontSize: '0.82rem' }}
                    >
                      <CheckCircle2 size={15} />
                      <span>{completingId === q.id ? '...' : 'Complete'}</span>
                    </ShimmerButton>
                  </div>
                </SpotlightCard>
              </StaggerItem>
            ))}
          </StaggerGrid>
        )}
      </section>

      {/* Campaigns & Achievements Asymmetric Footer Row */}
      <ScrollReveal preset="chromatic" animationKey={dataReady ? 'loaded' : 'loading'}>
        <div className="pm-asymmetric-row--reverse">
          <SpotlightCard variant="gold">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <span className="system-eyebrow" style={{ color: 'var(--pm-yellow)' }}>
                04 / Milestones
              </span>
              <span className="sys-badge sys-badge--gold">
                <Flame size={12} /> Best {hunter?.longest_streak || 0}d
              </span>
            </div>
            <h3 className="system-title" style={{ fontSize: '1.25rem', margin: '0 0 14px' }}>
              Unlocked Honors
            </h3>
            {achievements.length === 0 ? (
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
                Complete trackable activities to reveal achievements in your Gallery.
              </div>
            ) : (
              achievements.slice(0, 3).map((a) => (
                <div
                  key={a.id}
                  style={{
                    padding: '10px 0',
                    borderBottom: '1px solid var(--border-subtle)',
                  }}
                >
                  <div style={{ fontWeight: 600, color: 'var(--pm-yellow)', fontSize: '0.92rem' }}>
                    <Trophy size={13} style={{ marginRight: '6px', verticalAlign: '-1px' }} />
                    {a.name}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    {a.description}
                  </div>
                </div>
              ))
            )}
          </SpotlightCard>

          <SpotlightCard>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <span className="system-eyebrow">05 / Active Campaigns</span>
              <Link to="/campaigns" className="pm-arrow-link">
                <span>All</span>
                <span className="pm-arrow-line" />
              </Link>
            </div>
            <h3 className="system-title" style={{ fontSize: '1.25rem', margin: '0 0 16px' }}>
              <Flag size={17} style={{ marginRight: '8px', verticalAlign: '-2px' }} />
              Strategic Arcs
            </h3>
            {campaigns.slice(0, 3).map((c) => (
              <div key={c.id} style={{ marginBottom: '16px' }}>
                <GlowProgressBar
                  value={Number(c.progress_pct || 0)}
                  max={100}
                  label={c.title}
                  sublabel={`${Math.round(Number(c.progress_pct || 0))}%`}
                />
              </div>
            ))}
            {campaigns.length === 0 && (
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
                No campaigns active. Start a campaign to structure your long-term arc.
              </div>
            )}
          </SpotlightCard>
        </div>
      </ScrollReveal>
    </div>
  );
}
