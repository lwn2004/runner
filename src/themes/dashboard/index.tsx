import './index.css';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { Activity } from '@/types';
import {
  useFilteredActivities,
  getAvailableYears,
  extractProvince,
  extractCity,
  getActivityData,
} from '@/hooks/useActivities';
import { useTheme } from '@/hooks/useTheme';
import { useLocale } from '@/hooks/useLocale';
import { Header } from '@/components/Header';
import { StatsCards } from '@/components/StatsCards';
import { ContributionHeatmap } from '@/components/ContributionHeatmap';
import { ActivityLog } from '@/components/ActivityLog';
import { RouteMap } from '@/components/RouteMap';
import { CalendarWidget } from '@/components/CalendarWidget';
import { ProfileCard } from '@/components/ProfileCard';
import { PersonalBest } from '@/components/PersonalBest';
import { ChinaMap } from '@/components/ChinaMap';

const TracksPage = lazy(() =>
  import('@/components/TracksPage').then((module) => ({
    default: module.TracksPage,
  }))
);
const SummaryPage = lazy(() =>
  import('@/components/SummaryPage').then((module) => ({
    default: module.SummaryPage,
  }))
);
const AIReviewPage = lazy(() =>
  import('@/components/AIReviewPage').then((module) => ({
    default: module.AIReviewPage,
  }))
);
const PredictionPage = lazy(() =>
  import('@/components/PredictionPage').then((module) => ({
    default: module.PredictionPage,
  }))
);

type Page = 'home' | 'tracks' | 'summary' | 'ai-review' | 'prediction';
const pageFromPath = (): Page => {
  const path = window.location.pathname
    .slice(import.meta.env.BASE_URL.length)
    .replace(/\/$/, '');
  if (['tracks', 'summary', 'ai-review', 'prediction'].includes(path))
    return path as Page;
  return 'home';
};

function Dashboard() {
  const activities = getActivityData() as Activity[];
  const { dark } = useTheme();
  const { t } = useLocale();
  const [filter] = useState('all' as const);
  const [year, setYear] = useState<number | null>(null);
  const [selectedActivity, setSelectedActivity] = useState<Activity | null>(
    null
  );
  const [selectedProvince, setSelectedProvince] = useState<string | null>(null);
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const [page, setPage] = useState<Page>(pageFromPath);

  useEffect(() => {
    const onPopState = () => setPage(pageFromPath());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (next: Page) => {
    window.history.pushState(
      null,
      '',
      `${import.meta.env.BASE_URL}${next === 'home' ? '' : next}`
    );
    setPage(next);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const selectProvince = useCallback((province: string | null) => {
    setSelectedProvince(province);
    setSelectedCity(null);
    setSelectedActivity(null);
  }, []);

  const selectCity = useCallback((city: string | null) => {
    setSelectedCity(city);
    setSelectedProvince(null);
    setSelectedActivity(null);
  }, []);

  const [currentYear] = useState(() => new Date().getFullYear());
  const years = useMemo(() => getAvailableYears(activities), [activities]);
  const filtered = useFilteredActivities(activities, filter, year);
  const heatmapYear = year ?? years[0] ?? currentYear;

  const locationFiltered = useMemo(() => {
    if (selectedCity) {
      return filtered.filter(
        (activity) => extractCity(activity.location_country) === selectedCity
      );
    }
    if (selectedProvince) {
      return filtered.filter(
        (activity) =>
          extractProvince(activity.location_country) === selectedProvince
      );
    }
    return filtered;
  }, [filtered, selectedCity, selectedProvince]);

  const selectActivity = useCallback(
    (activity: Activity | null) => {
      setSelectedActivity(activity);
      if (activity) {
        setSelectedProvince(null);
        setSelectedCity(null);
        if (
          year !== null &&
          new Date(activity.start_date_local).getFullYear() !== year
        ) {
          setYear(new Date(activity.start_date_local).getFullYear());
        }
      }
    },
    [year]
  );

  return (
    <div
      className="dashboard min-h-screen bg-[var(--color-bg)]"
      data-filter={filter}
    >
      <Header page={page} onNavigate={navigate} mobileHome />
      <Suspense
        fallback={
          <main
            className="mx-auto flex min-h-[60vh] max-w-[1400px] items-center justify-center p-6 text-sm text-[var(--color-muted)]"
            role="status"
          >
            {t('loading')}
          </main>
        }
      >
        {page === 'summary' ? (
          <SummaryPage
            activities={activities}
            onSelectActivity={(activity) => {
              navigate('home');
              setYear(null);
              selectActivity(activity);
            }}
          />
        ) : page === 'ai-review' ? (
          <AIReviewPage />
        ) : page === 'prediction' ? (
          <PredictionPage activities={activities} />
        ) : page === 'tracks' ? (
          <TracksPage
            activities={activities}
            dark={dark}
            filter={filter}
            onSelectActivity={selectActivity}
            onBack={() => navigate('home')}
          />
        ) : (
          <main className="mobile-home-main mx-auto max-w-[1400px] px-4 py-5 sm:px-6 sm:py-6">
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_360px] xl:grid-cols-[1fr_380px]">
              <div className="contents lg:block lg:min-w-0 lg:space-y-6 lg:overflow-hidden">
                <div className="hidden lg:block">
                  <StatsCards
                    activities={filtered}
                    allActivities={activities}
                    year={year}
                    filter={filter}
                    onSelectActivity={selectActivity}
                  />
                </div>
                <div className="hidden lg:block">
                  <ContributionHeatmap
                    activities={activities}
                    year={heatmapYear}
                    filter={filter}
                    onSelectActivity={selectActivity}
                  />
                </div>
                <div className="order-4 lg:order-none">
                  <ActivityLog
                    activities={filtered}
                    years={years}
                    year={year}
                    setYear={(value) => {
                      setYear(value);
                      setSelectedActivity(null);
                      setSelectedProvince(null);
                      setSelectedCity(null);
                    }}
                    selectedActivity={selectedActivity}
                    onSelectActivity={selectActivity}
                    filter={filter}
                    mobileCollapsible
                  />
                </div>
              </div>
              <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6 lg:overflow-hidden">
                <div className="mobile-home-profile-card order-1 lg:order-none">
                  <ProfileCard activities={activities} filter={filter} />
                </div>
                <div className="hidden lg:block">
                  <ChinaMap
                    activities={filtered}
                    filter={filter}
                    selectedProvince={selectedProvince}
                    onSelectProvince={selectProvince}
                    selectedCity={selectedCity}
                    onSelectCity={selectCity}
                  />
                </div>
                {!selectedActivity && (
                  <div className="mobile-home-route-map mobile-home-city-map order-2 lg:hidden">
                    <ChinaMap activities={filtered} filter={filter} cityOnly />
                  </div>
                )}
                <div
                  className={
                    selectedActivity
                      ? 'mobile-home-route-map order-2 lg:order-none'
                      : 'hidden lg:block'
                  }
                >
                  <RouteMap
                    activities={locationFiltered}
                    allActivities={activities}
                    selectedActivity={selectedActivity}
                    dark={dark}
                    onClearSelection={() => setSelectedActivity(null)}
                  />
                </div>
                <div className="hidden lg:block">
                  <PersonalBest
                    activities={activities}
                    onSelectActivity={selectActivity}
                  />
                </div>
                <div className="order-3 lg:order-none">
                  <CalendarWidget
                    key={year ?? 'all'}
                    selectedActivity={selectedActivity}
                    activities={filtered}
                    onSelectActivity={selectActivity}
                  />
                </div>
              </div>
            </div>
          </main>
        )}
      </Suspense>
      <footer className="border-t border-[var(--color-border)] py-6 text-center text-sm text-[var(--color-muted)]">
        &copy; {currentYear} Running Page 3.0
      </footer>
    </div>
  );
}

export default Dashboard;
