import { memo, useEffect, useMemo, useState } from 'react';
import type { Activity, SportFilter } from '../types';
import { useLocale } from '../hooks/useLocale';
import { extractCity, extractProvince } from '../hooks/useActivities';

interface ChinaMapProps {
  activities: Activity[];
  filter: SportFilter;
  onSelectProvince?: (province: string | null) => void;
  selectedProvince?: string | null;
  onSelectCity?: (city: string | null) => void;
  selectedCity?: string | null;
  cityOnly?: boolean;
}

type GeoFeature = {
  type: 'Feature';
  properties: { name: string; adcode: number };
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: number[][][][] | number[][][];
  };
};

type MapProjector = (lng: number, lat: number) => [number, number];

type MapPath = {
  name: string;
  adcode: number;
  path: string;
};

const PROVINCE_BOUNDS = {
  minLng: 73,
  maxLng: 136,
  minLat: 15,
  maxLat: 54,
};
const PROVINCE_W = 260;
const PROVINCE_H = 190;
const CITY_W = 320;
const CITY_H = 240;
const CITY_PADDING = 8;

function projectProvince(
  lng: number,
  lat: number,
  w: number,
  h: number
): [number, number] {
  const x =
    ((lng - PROVINCE_BOUNDS.minLng) /
      (PROVINCE_BOUNDS.maxLng - PROVINCE_BOUNDS.minLng)) *
    w;
  const y =
    h -
    ((lat - PROVINCE_BOUNDS.minLat) /
      (PROVINCE_BOUNDS.maxLat - PROVINCE_BOUNDS.minLat)) *
      h;
  return [x, y];
}

function getRings(feature: GeoFeature): number[][][] {
  if (feature.geometry.type === 'Polygon') {
    return feature.geometry.coordinates as number[][][];
  }
  return (feature.geometry.coordinates as number[][][][]).flat();
}

function ringToPath(ring: number[][], project: MapProjector): string {
  return (
    ring
      .map(([lng, lat], index) => {
        const [x, y] = project(lng, lat);
        return (index === 0 ? 'M' : 'L') + x.toFixed(1) + ',' + y.toFixed(1);
      })
      .join(' ') + ' Z'
  );
}

function featureToPath(feature: GeoFeature, project: MapProjector): string {
  return getRings(feature)
    .map((ring) => ringToPath(ring, project))
    .join(' ');
}

function getFeatureBounds(features: GeoFeature[]) {
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;

  for (const feature of features) {
    for (const ring of getRings(feature)) {
      for (const [lng, lat] of ring) {
        if (Number.isFinite(lng) && Number.isFinite(lat)) {
          minLng = Math.min(minLng, lng);
          maxLng = Math.max(maxLng, lng);
          minLat = Math.min(minLat, lat);
          maxLat = Math.max(maxLat, lat);
        }
      }
    }
  }

  if (
    !Number.isFinite(minLng) ||
    !Number.isFinite(maxLng) ||
    !Number.isFinite(minLat) ||
    !Number.isFinite(maxLat)
  ) {
    return null;
  }

  return { minLng, maxLng, minLat, maxLat };
}

function createCityProjector(
  bounds: NonNullable<ReturnType<typeof getFeatureBounds>>
): MapProjector {
  // Correct the longitude scale at Guangdong's latitude before fitting the map.
  const longitudeScale = Math.cos(
    (((bounds.minLat + bounds.maxLat) / 2) * Math.PI) / 180
  );
  const minX = bounds.minLng * longitudeScale;
  const maxX = bounds.maxLng * longitudeScale;
  const xRange = Math.max(maxX - minX, 0.001);
  const yRange = Math.max(bounds.maxLat - bounds.minLat, 0.001);
  const scale = Math.min(
    (CITY_W - CITY_PADDING * 2) / xRange,
    (CITY_H - CITY_PADDING * 2) / yRange
  );
  const offsetX = (CITY_W - xRange * scale) / 2;
  const offsetY = (CITY_H - yRange * scale) / 2;

  return (lng, lat) => {
    const x = (lng * longitudeScale - minX) * scale + offsetX;
    const y = CITY_H - ((lat - bounds.minLat) * scale + offsetY);
    return [x, y];
  };
}

export const ChinaMap = memo(function ChinaMap({
  activities,
  filter,
  onSelectProvince,
  selectedProvince,
  onSelectCity,
  selectedCity,
  cityOnly = false,
}: ChinaMapProps) {
  const { locale } = useLocale();
  const zh = locale === 'zh';
  const [activeTab, setActiveTab] = useState<'city' | 'province'>('city');
  const [hoveredFeature, setHoveredFeature] = useState<string | null>(null);
  const [localSelectedCity, setLocalSelectedCity] = useState<string | null>(
    null
  );
  const [provinceFeatures, setProvinceFeatures] = useState<GeoFeature[]>([]);
  const [cityFeatures, setCityFeatures] = useState<GeoFeature[]>([]);

  const currentTab = cityOnly ? 'city' : activeTab;
  const selectedCityName = onSelectCity
    ? (selectedCity ?? null)
    : localSelectedCity;
  const selectedName =
    currentTab === 'city' ? selectedCityName : (selectedProvince ?? null);

  useEffect(() => {
    let cancelled = false;
    import('../assets/guangdong-cities.json').then((cityData) => {
      if (!cancelled) {
        setCityFeatures(
          (cityData.default as { features: GeoFeature[] }).features
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load the larger national boundary file only when the province tab is opened.
  useEffect(() => {
    if (currentTab !== 'province') return;
    let cancelled = false;
    import('../assets/china-provinces.json').then((provinceData) => {
      if (!cancelled) {
        setProvinceFeatures(
          (provinceData.default as { features: GeoFeature[] }).features
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [currentTab]);

  const provincePaths = useMemo<MapPath[]>(
    () =>
      provinceFeatures.map((feature) => ({
        ...feature.properties,
        path: featureToPath(feature, (lng, lat) =>
          projectProvince(lng, lat, PROVINCE_W, PROVINCE_H)
        ),
      })),
    [provinceFeatures]
  );

  const cityBounds = useMemo(
    () => getFeatureBounds(cityFeatures),
    [cityFeatures]
  );
  const cityProjector = useMemo(
    () => (cityBounds ? createCityProjector(cityBounds) : null),
    [cityBounds]
  );
  const cityPaths = useMemo<MapPath[]>(
    () =>
      cityProjector
        ? cityFeatures.map((feature) => ({
            ...feature.properties,
            path: featureToPath(feature, cityProjector),
          }))
        : [],
    [cityFeatures, cityProjector]
  );

  const provinceCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const activity of activities) {
      const province = extractProvince(activity.location_country);
      if (province) {
        map.set(province, (map.get(province) ?? 0) + 1);
      }
    }
    return map;
  }, [activities]);

  const cityCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const activity of activities) {
      const city = extractCity(activity.location_country);
      if (city) {
        map.set(city, (map.get(city) ?? 0) + 1);
      }
    }
    return map;
  }, [activities]);

  const paths = currentTab === 'city' ? cityPaths : provincePaths;
  const counts = currentTab === 'city' ? cityCount : provinceCount;
  const visitedCount = counts.size;
  const totalCount = currentTab === 'city' ? 21 : provinceFeatures.length || 35;
  const mapWidth = currentTab === 'city' ? CITY_W : PROVINCE_W;
  const mapHeight = currentTab === 'city' ? CITY_H : PROVINCE_H;
  const displayName = hoveredFeature ?? selectedName;
  const displayCount = displayName ? (counts.get(displayName) ?? 0) : 0;
  const canFilter = currentTab === 'city' ? !!onSelectCity : !!onSelectProvince;

  const clearSelection = () => {
    if (currentTab === 'city') {
      if (onSelectCity) onSelectCity(null);
      else setLocalSelectedCity(null);
    } else {
      onSelectProvince?.(null);
    }
  };

  const handleClick = (name: string) => {
    if ((counts.get(name) ?? 0) <= 0) return;

    if (currentTab === 'city') {
      if (onSelectCity) {
        onSelectCity(selectedCityName === name ? null : name);
      } else {
        setLocalSelectedCity(localSelectedCity === name ? null : name);
      }
      return;
    }

    onSelectProvince?.(selectedProvince === name ? null : name);
  };

  return (
    <div
      role="region"
      aria-label={zh ? '足迹地图' : 'Footprint map'}
      className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">
          {zh ? '足迹地图' : 'Footprint Map'}
        </h2>

        {!cityOnly && (
          <div
            role="tablist"
            aria-label={zh ? '足迹地图类型' : 'Footprint map type'}
            className="flex shrink-0 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={currentTab === 'city'}
              onClick={() => {
                if (activeTab !== 'city') onSelectProvince?.(null);
                setActiveTab('city');
                setHoveredFeature(null);
              }}
              className={
                'rounded-md px-2.5 py-1 text-xs transition-colors ' +
                (currentTab === 'city'
                  ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-text)]')
              }
            >
              {zh ? '广东地级市' : 'Guangdong Cities'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={currentTab === 'province'}
              onClick={() => {
                if (activeTab !== 'province') onSelectCity?.(null);
                setActiveTab('province');
                setHoveredFeature(null);
              }}
              className={
                'rounded-md px-2.5 py-1 text-xs transition-colors ' +
                (currentTab === 'province'
                  ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-text)]')
              }
            >
              {zh ? '全国省份' : 'China Provinces'}
            </button>
          </div>
        )}

        <div className="flex items-center gap-2 text-xs text-[var(--color-muted)]">
          {selectedName ? (
            <button
              type="button"
              onClick={clearSelection}
              className="flex items-center gap-1 text-[var(--color-accent)] transition-opacity hover:opacity-70"
            >
              <svg
                className="h-3 w-3"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
              {zh ? '清除选择' : 'Clear selection'}
            </button>
          ) : (
            <>
              <span className="font-mono font-bold text-[var(--color-accent)]">
                {visitedCount}
              </span>
              <span>
                / {totalCount}{' '}
                {currentTab === 'city'
                  ? zh
                    ? '地级市'
                    : 'cities'
                  : zh
                    ? '省份'
                    : 'provinces'}
              </span>
            </>
          )}
        </div>
      </div>

      <div
        className="relative"
        style={{ aspectRatio: mapWidth + ' / ' + mapHeight }}
      >
        {paths.length === 0 ? (
          <div
            role="status"
            className="absolute inset-0 flex items-center justify-center text-xs text-[var(--color-muted)]"
          >
            {zh ? '正在加载地图…' : 'Loading map…'}
          </div>
        ) : (
          <svg
            key={filter + '-' + currentTab}
            role="group"
            aria-label={
              currentTab === 'city'
                ? zh
                  ? '广东省地级市足迹地图'
                  : 'Guangdong city footprint map'
                : zh
                  ? '按省份筛选路线'
                  : 'Filter routes by province'
            }
            viewBox={'0 0 ' + mapWidth + ' ' + mapHeight}
            preserveAspectRatio="xMidYMid meet"
            width="100%"
            height="100%"
            style={{ display: 'block', position: 'absolute', inset: 0 }}
          >
            {paths.map((feature) => {
              const name = feature.name;
              const count = counts.get(name) ?? 0;
              const visited = count > 0;
              const isHovered = hoveredFeature === name;
              const isSelected = selectedName === name;

              let fill: string;
              if (visited) {
                if (isSelected) {
                  fill = 'var(--color-accent)';
                } else if (isHovered) {
                  fill =
                    'color-mix(in srgb, var(--color-accent) 80%, transparent)';
                } else if (selectedName) {
                  fill =
                    'color-mix(in srgb, var(--color-accent) 25%, transparent)';
                } else {
                  fill =
                    'color-mix(in srgb, var(--color-accent) 55%, transparent)';
                }
              } else {
                fill = 'var(--color-border)';
              }

              return (
                <path
                  key={feature.adcode}
                  d={feature.path}
                  fill={fill}
                  fillRule="evenodd"
                  stroke="var(--color-bg)"
                  strokeWidth={currentTab === 'city' ? 0.8 : 0.5}
                  className={
                    'transition-all duration-150 ' +
                    (visited
                      ? 'cursor-pointer focus:outline-2 focus:outline-[var(--color-accent)]'
                      : 'cursor-default')
                  }
                  onMouseEnter={() => setHoveredFeature(name)}
                  onMouseLeave={() => setHoveredFeature(null)}
                  role={visited ? 'button' : undefined}
                  tabIndex={visited ? 0 : undefined}
                  aria-label={
                    name + ' · ' + count + ' ' + (zh ? '次活动' : 'activities')
                  }
                  aria-pressed={visited ? isSelected : undefined}
                  onFocus={() => setHoveredFeature(name)}
                  onBlur={() => setHoveredFeature(null)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      handleClick(name);
                    }
                  }}
                  onClick={() => handleClick(name)}
                />
              );
            })}
          </svg>
        )}
      </div>

      <div className="mt-1.5 h-4 text-xs text-[var(--color-muted)]">
        {displayName && (
          <>
            <span className="font-medium text-[var(--color-text)]">
              {displayName}
            </span>
            {displayCount > 0 && (
              <span className="ml-1.5">
                {displayCount} {zh ? '次' : 'activities'}
              </span>
            )}
            {canFilter && selectedName === displayName && !hoveredFeature && (
              <span className="ml-1.5 text-[var(--color-accent)]">
                {zh ? '（已筛选）' : '(filtered)'}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
});
