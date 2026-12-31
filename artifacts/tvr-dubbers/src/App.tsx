import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { CursorEffects } from '@/components/cursor-effects';
import { IntroSplash, hasSeenIntro } from '@/components/intro-splash';
import { OfflineSplash } from '@/components/offline-splash';
import { OfflinePill, UpdateBanner } from '@/components/pwa';
import NotFound from '@/pages/not-found';
import { Home } from '@/pages/home';
import { AdminPage } from '@/pages/admin';
import { PrivacyPage, TermsPage } from '@/pages/legal';
import { useLangRoot } from '@/lib/i18n';
import { prefersReducedMotion } from '@/lib/motion';
import { hasSavedQueries, hydrateQueries, persistQueries } from '@/lib/query-persist';
import { Route, Switch, Router as WouterRouter } from 'wouter';

const queryClient = new QueryClient();
// Put the last-seen episodes and settings back on screen straight away, then
// let fresh data replace them in the background.
hydrateQueries(queryClient);
persistQueries(queryClient);

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      {/* the same page with an episode's pop-up open */}
      <Route path="/episode/:slug" component={Home} />
      <Route path="/admin" component={AdminPage} />
      <Route path="/privacy" component={PrivacyPage} />
      <Route path="/terms" component={TermsPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

type Phase = 'intro' | 'offline' | 'none';

function isHomePath() {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return window.location.pathname.replace(/\/$/, '') === base;
}

function decidePhase(): Phase {
  if (!navigator.onLine) return 'offline';
  if (isHomePath() && !hasSeenIntro() && !prefersReducedMotion()) return 'intro';
  return 'none';
}

function Shell() {
  useLangRoot();
  const [phase, setPhase] = useState<Phase>(decidePhase);

  // Returning visitors: the page fades in as if it had been waiting for them.
  useEffect(() => {
    if (phase === 'none' && hasSeenIntro() && isHomePath()) {
      const root = document.documentElement;
      root.classList.add('welcome-back');
      const timer = window.setTimeout(() => root.classList.remove('welcome-back'), 1000);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <Router />
      </WouterRouter>
      <Toaster />
      <CursorEffects />
      <OfflinePill />
      <UpdateBanner />
      {phase === 'intro' && <IntroSplash onDone={() => setPhase('none')} />}
      {phase === 'offline' && (
        <OfflineSplash hasSaved={hasSavedQueries()} onContinue={() => setPhase('none')} />
      )}
    </>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Shell />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
