import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, usePathname } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { resolveAppAccess, shouldPromptFeedback } from '../lib/engagement';
import { dismissFeedback } from '../services/engagement';
import { useAppConfigStore } from '../stores/appConfigStore';
import { useAuthStore } from '../stores/authStore';
import { useProfileStore } from '../stores/profileStore';
import { FeedbackModal } from './FeedbackModal';

const TICK_MS = 5_000;
const TAB_ROOTS = new Set(['/', '/expenses', '/splits', '/subscriptions', '/insights']);
const activeKey = (uid: string) => `pockit.activeMs.${uid}`;

/**
 * Mounted once in the tabs layout:
 * 1. Right after onboarding, opens the invite screen once (share-and-earn).
 * 2. After ~90s of active use, shows the feedback sheet, only on a main tab so it
 *    never interrupts adding an expense or scanning a bill.
 */
export function EngagementLayer() {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);
  const paused = useAppConfigStore((s) => s.paused);
  const isAdmin = useAppConfigStore((s) => s.isAdmin);
  const adminChecked = useAppConfigStore((s) => s.adminChecked);

  const uid = user?.uid;
  const blocked =
    resolveAppAccess({ signedIn: !!user, paused, isAdmin, adminChecked }) === 'paused';
  const onTabRoot = TAB_ROOTS.has(pathname);

  /* 1 ── invite intro, once ── */
  const introOpened = useRef(false);
  useEffect(() => {
    if (!uid || !profile?.onboardingCompleted || profile.referralIntroSeen) return;
    if (introOpened.current || blocked || !onTabRoot) return;
    introOpened.current = true;
    // Let the tabs finish their own entrance before sliding the invite up.
    const t = setTimeout(() => router.push('/invite'), 700);
    return () => clearTimeout(t);
  }, [uid, profile?.onboardingCompleted, profile?.referralIntroSeen, blocked, onTabRoot]);

  /* 2 ── feedback sheet after enough active use ── */
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const shownThisSession = useRef(false);

  // Latest values for the timer callback (which outlives renders).
  const latest = useRef({ profile, blocked, onTabRoot });
  useEffect(() => {
    latest.current = { profile, blocked, onTabRoot };
  }, [profile, blocked, onTabRoot]);

  // Active-time counter, persisted so short sessions add up. Checked on each tick.
  useEffect(() => {
    if (!uid) return;
    let alive = true;
    let activeMs = 0;
    let timer: ReturnType<typeof setInterval> | null = null;

    const tick = () => {
      activeMs += TICK_MS;
      void AsyncStorage.setItem(activeKey(uid), String(activeMs)).catch(() => {});
      const { profile: p, blocked: isBlocked, onTabRoot: onRoot } = latest.current;
      if (shownThisSession.current || isBlocked || !onRoot) return;
      if (!p?.onboardingCompleted || !p.referralIntroSeen) return;
      if (shouldPromptFeedback({ activeMs, nowMs: Date.now(), state: p.feedbackPrompt })) {
        shownThisSession.current = true;
        setFeedbackOpen(true);
      }
    };
    const start = () => {
      if (!timer) timer = setInterval(tick, TICK_MS);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };

    void AsyncStorage.getItem(activeKey(uid)).then((v) => {
      if (!alive) return;
      activeMs = Number(v) || 0;
      if (AppState.currentState === 'active') start();
    });
    const sub = AppState.addEventListener('change', (st) => (st === 'active' ? start() : stop()));
    return () => {
      alive = false;
      stop();
      sub.remove();
    };
  }, [uid]);

  // Mounted only while open, so every prompt starts with a fresh form.
  if (!uid || !profile || !feedbackOpen) return null;

  return (
    <FeedbackModal
      visible={!blocked}
      uid={uid}
      email={user?.email ?? profile.email}
      displayName={profile.displayName}
      onDismiss={() => {
        setFeedbackOpen(false);
        void dismissFeedback(uid, profile.feedbackPrompt?.dismissCount ?? 0).catch(() => {});
      }}
      onDone={() => setFeedbackOpen(false)}
      onInvite={() => {
        setFeedbackOpen(false);
        router.push('/invite');
      }}
    />
  );
}
