import { useEffect, useMemo, useRef, useState } from 'react';
import type { Activity } from '../types';
import { formatPace } from '../hooks/useActivities';
import { useLocale } from '../hooks/useLocale';
import { summarize, summaryChart } from '../utils/summary';

type Stage = 'previous' | 'current' | 'comparison';

const OLD_COLOR = '#858585';
const NEW_COLOR = '#c5ff00';
const TOTAL_MS = 22000;
const STAGE_ENDS = [5000, 10000, TOTAL_MS];

const number = (value: number, digits = 2) =>
  value.toLocaleString(undefined, { maximumFractionDigits: digits });

const duration = (seconds: number) =>
  `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;

const paceSeconds = (speed: number) => (speed > 0 ? 1000 / speed : 0);

function signed(value: number, digits = 1) {
  if (Math.abs(value) < 0.0001) return '0';
  return `${value > 0 ? '+' : '−'}${number(Math.abs(value), digits)}`;
}

function percentChange(oldValue: number, newValue: number) {
  if (!oldValue) return '—';
  const change = ((newValue - oldValue) / oldValue) * 100;
  return `${change > 0 ? '+' : ''}${number(change, 1)}%`;
}

function paceDelta(oldSpeed: number, newSpeed: number) {
  if (!oldSpeed || !newSpeed) return '—';
  const delta = Math.round(paceSeconds(oldSpeed) - paceSeconds(newSpeed));
  if (!delta) return '持平';
  const abs = Math.abs(delta);
  return `${delta > 0 ? '快' : '慢'} ${Math.floor(abs / 60)}′${String(abs % 60).padStart(2, '0')}″/km`;
}

function metricRows(
  oldStats: ReturnType<typeof summarize>,
  newStats: ReturnType<typeof summarize>,
  zh: boolean
) {
  const oldAverage = oldStats.count ? oldStats.distance / oldStats.count : 0;
  const newAverage = newStats.count ? newStats.distance / newStats.count : 0;
  const oldHours = oldStats.seconds / 3600;
  const newHours = newStats.seconds / 3600;
  const oldPace =
    oldStats.speed > 0 ? `${formatPace(oldStats.speed)} /km` : '—';
  const newPace =
    newStats.speed > 0 ? `${formatPace(newStats.speed)} /km` : '—';
  const oldFast =
    oldStats.maxSpeed > 0 ? `${formatPace(oldStats.maxSpeed)} /km` : '—';
  const newFast =
    newStats.maxSpeed > 0 ? `${formatPace(newStats.maxSpeed)} /km` : '—';

  return [
    {
      label: zh ? '活动次数' : 'Activities',
      old: number(oldStats.count, 0),
      current: number(newStats.count, 0),
      delta: signed(newStats.count - oldStats.count, 0),
      change: percentChange(oldStats.count, newStats.count),
    },
    {
      label: zh ? '运动时间' : 'Moving time',
      old: duration(oldStats.seconds),
      current: duration(newStats.seconds),
      delta: signed(newHours - oldHours, 1) + 'h',
      change: percentChange(oldHours, newHours),
    },
    {
      label: zh ? '平均配速' : 'Average pace',
      old: oldPace,
      current: newPace,
      delta: paceDelta(oldStats.speed, newStats.speed),
      change:
        oldStats.speed && newStats.speed
          ? percentChange(
              paceSeconds(oldStats.speed),
              paceSeconds(newStats.speed)
            )
          : '—',
    },
    {
      label: zh ? '平均心率' : 'Average heart rate',
      old: oldStats.heartRate ? `${Math.round(oldStats.heartRate)} bpm` : '—',
      current: newStats.heartRate
        ? `${Math.round(newStats.heartRate)} bpm`
        : '—',
      delta:
        oldStats.heartRate !== null && newStats.heartRate !== null
          ? signed(
              Math.round(newStats.heartRate) - Math.round(oldStats.heartRate),
              0
            ) + ' bpm'
          : '—',
      change: '—',
    },
    {
      label: zh ? '最远距离' : 'Longest activity',
      old: `${number(oldStats.maxDistance / 1000)} km`,
      current: `${number(newStats.maxDistance / 1000)} km`,
      delta:
        signed((newStats.maxDistance - oldStats.maxDistance) / 1000) + ' km',
      change: percentChange(oldStats.maxDistance, newStats.maxDistance),
    },
    {
      label: zh ? '最快配速' : 'Fastest pace',
      old: oldFast,
      current: newFast,
      delta: paceDelta(oldStats.maxSpeed, newStats.maxSpeed),
      change:
        oldStats.maxSpeed && newStats.maxSpeed
          ? percentChange(
              paceSeconds(oldStats.maxSpeed),
              paceSeconds(newStats.maxSpeed)
            )
          : '—',
    },
    {
      label: zh ? '平均距离' : 'Average distance',
      old: oldAverage ? `${number(oldAverage / 1000)} km` : '—',
      current: newAverage ? `${number(newAverage / 1000)} km` : '—',
      delta: signed((newAverage - oldAverage) / 1000) + ' km',
      change: percentChange(oldAverage, newAverage),
    },
    {
      label: zh ? '累计爬升' : 'Elevation gain',
      old: `${number(oldStats.elevation, 0)} m`,
      current: `${number(newStats.elevation, 0)} m`,
      delta: signed(newStats.elevation - oldStats.elevation, 0) + ' m',
      change: percentChange(oldStats.elevation, newStats.elevation),
    },
  ];
}

function MonthlyBars({
  oldChart,
  newChart,
  comparison,
  visible,
}: {
  oldChart: { label: string; km: number }[];
  newChart: { label: string; km: number }[];
  comparison: boolean;
  visible: boolean;
}) {
  const max = Math.max(
    1,
    ...oldChart.map((item) => item.km),
    ...newChart.map((item) => item.km)
  );

  return (
    <div
      className="yr-bars"
      role="img"
      aria-label="Monthly running distance comparison in kilometers"
    >
      <div className="yr-y-axis">
        <span>{number(max, 0)}</span>
        <span>{number(max * 0.5, 0)}</span>
        <span>0</span>
      </div>
      <div className="yr-plot">
        <div className="yr-gridline yr-gridline-top" />
        <div className="yr-gridline yr-gridline-mid" />
        <div className="yr-gridline yr-gridline-bottom" />
        {oldChart.map((old, index) => {
          const current = newChart[index];
          return (
            <div
              className={`yr-month ${comparison ? 'yr-month-pair' : ''}`}
              key={old.label}
            >
              {comparison && (
                <div className="yr-bar-slot">
                  <div className="yr-bar-value yr-old-value">
                    {old.km > 0 ? number(old.km, 0) : ''}
                  </div>
                  <div className="yr-bar-track">
                    <div
                      className="yr-bar yr-old-bar"
                      style={{
                        height: `${(old.km / max) * 100}%`,
                        transform: visible ? 'scaleY(1)' : 'scaleY(0)',
                        animation: visible
                          ? 'yr-grow .7s cubic-bezier(.2,.8,.2,1) both'
                          : 'none',
                        animationDelay: `${index * 55}ms`,
                      }}
                    />
                  </div>
                </div>
              )}
              <div className="yr-bar-slot">
                {comparison && (
                  <div className="yr-bar-value yr-new-value">
                    {current.km > 0 ? number(current.km, 0) : ''}
                  </div>
                )}
                <div className="yr-bar-track">
                  <div
                    className="yr-bar yr-new-bar"
                    style={{
                      height: `${(current.km / max) * 100}%`,
                      transform: visible ? 'scaleY(1)' : 'scaleY(0)',
                      animation: visible
                        ? 'yr-grow .7s cubic-bezier(.2,.8,.2,1) both'
                        : 'none',
                      animationDelay: `${index * 55 + 35}ms`,
                    }}
                  />
                </div>
              </div>
              <span className="yr-month-label">{old.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function YearlyRecapPage({ activities }: { activities: Activity[] }) {
  const [elapsed, setElapsed] = useState(0);
  const elapsedRef = useRef(0);
  const stageRef = useRef<HTMLElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const { locale } = useLocale();
  const zh = locale === 'zh';
  const currentYear = new Date().getFullYear();
  const previousYear = currentYear - 1;

  const yearly = useMemo(() => {
    const runs = activities.filter((activity) => activity.type === 'Run');
    const previous = runs.filter(
      (activity) =>
        activity.start_date_local.slice(0, 4) === String(previousYear)
    );
    const current = runs.filter(
      (activity) =>
        activity.start_date_local.slice(0, 4) === String(currentYear)
    );

    return {
      previous,
      current,
      previousStats: summarize(previous),
      currentStats: summarize(current),
      previousChart: summaryChart(previous, 'year', String(previousYear)),
      currentChart: summaryChart(current, 'year', String(currentYear)),
    };
  }, [activities, currentYear, previousYear]);

  const stage: Stage =
    elapsed < STAGE_ENDS[0]
      ? 'previous'
      : elapsed < STAGE_ENDS[1]
        ? 'current'
        : 'comparison';
  const activeYear = stage === 'previous' ? previousYear : currentYear;
  const activeStats =
    stage === 'previous' ? yearly.previousStats : yearly.currentStats;
  const activeChart =
    stage === 'previous' ? yearly.previousChart : yearly.currentChart;

  const metrics = useMemo(
    () => metricRows(yearly.previousStats, yearly.currentStats, zh),
    [yearly.previousStats, yearly.currentStats, zh]
  );

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      const next = Math.min(TOTAL_MS, elapsedRef.current + 100);
      elapsedRef.current = next;
      setElapsed(next);
      if (next >= TOTAL_MS) setPlaying(false);
    }, 100);
    return () => window.clearInterval(timer);
  }, [playing]);

  useEffect(() => {
    const update = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

  const play = () => {
    if (elapsed >= TOTAL_MS) {
      elapsedRef.current = 0;
      setElapsed(0);
    }
    setPlaying(true);
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await stageRef.current?.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be unavailable in an embedded or restricted browser.
    }
  };

  const oldDistance = yearly.previousStats.distance / 1000;
  const newDistance = yearly.currentStats.distance / 1000;
  const totalDelta = newDistance - oldDistance;
  const totalPercent = percentChange(oldDistance, newDistance);

  return (
    <main className="yr-page">
      <section
        ref={stageRef}
        className="yr-stage"
        aria-label="Yearly running recap"
      >
        <div className="yr-topline">
          <span>
            RUNNING<span className="yr-dot">.</span>PAGE
          </span>
          <span>
            {stage === 'comparison' ? 'ANNUAL PERFORMANCE' : 'YEAR IN RUNNING'}
          </span>
        </div>

        {stage !== 'comparison' ? (
          <div className="yr-year-scene">
            <div className="yr-year-heading">
              <div className="yr-kicker">
                {stage === 'previous' ? 'LAST YEAR' : 'THIS YEAR'}
              </div>
              <div className="yr-year-number">{activeYear}</div>
              <div className="yr-total-distance">
                {number(activeStats.distance / 1000)} <small>km</small>
              </div>
              <div className="yr-year-caption">
                {stage === 'current' ? 'YEAR TO DATE' : 'ANNUAL DISTANCE'}
              </div>
            </div>

            <div className="yr-year-metrics">
              {[
                [zh ? '活动次数' : 'ACTIVITIES', number(activeStats.count, 0)],
                [
                  zh ? '运动时间' : 'MOVING TIME',
                  duration(activeStats.seconds),
                ],
                [
                  zh ? '平均配速' : 'AVERAGE PACE',
                  activeStats.speed
                    ? `${formatPace(activeStats.speed)} /km`
                    : '—',
                ],
                [
                  zh ? '平均心率' : 'AVERAGE HR',
                  activeStats.heartRate
                    ? `${Math.round(activeStats.heartRate)} bpm`
                    : '—',
                ],
                [
                  zh ? '最远距离' : 'LONGEST RUN',
                  `${number(activeStats.maxDistance / 1000)} km`,
                ],
                [
                  zh ? '最快配速' : 'FASTEST PACE',
                  activeStats.maxSpeed
                    ? `${formatPace(activeStats.maxSpeed)} /km`
                    : '—',
                ],
                [
                  zh ? '平均距离' : 'AVG. DISTANCE',
                  activeStats.count
                    ? `${number(activeStats.distance / activeStats.count / 1000)} km`
                    : '—',
                ],
                [
                  zh ? '累计爬升' : 'ELEVATION',
                  `${number(activeStats.elevation, 0)} m`,
                ],
              ].map(([label, value]) => (
                <div className="yr-metric" key={label}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>

            <div className="yr-chart-heading">
              <span>MONTHLY DISTANCE</span>
              <span>KM</span>
            </div>
            <MonthlyBars
              oldChart={activeChart}
              newChart={activeChart}
              comparison={false}
              visible
            />
            <div className="yr-single-legend">
              <i style={{ background: NEW_COLOR }} />
              {activeYear}
            </div>
          </div>
        ) : (
          <div className="yr-comparison-scene">
            <div className="yr-comparison-header">
              <div>
                <div className="yr-kicker">YEAR OVER YEAR</div>
                <h1>
                  {previousYear} <span>vs</span> {currentYear}
                </h1>
              </div>
              <div className="yr-distance-compare">
                <div>
                  <span style={{ color: OLD_COLOR }}>{previousYear}</span>
                  <strong>
                    {number(oldDistance)} <small>km</small>
                  </strong>
                </div>
                <div>
                  <span style={{ color: NEW_COLOR }}>{currentYear} YTD</span>
                  <strong>
                    {number(newDistance)} <small>km</small>
                  </strong>
                </div>
                <div className="yr-total-delta">
                  <b>{signed(totalDelta)} km</b>
                  <span>{totalPercent}</span>
                </div>
              </div>
            </div>

            <div className="yr-chart-heading">
              <span>MONTHLY DISTANCE · KM</span>
              <div className="yr-legend">
                <i style={{ background: OLD_COLOR }} />
                {previousYear}
                <i style={{ background: NEW_COLOR }} />
                {currentYear}
              </div>
            </div>
            <MonthlyBars
              oldChart={yearly.previousChart}
              newChart={yearly.currentChart}
              comparison
              visible={elapsed >= STAGE_ENDS[1]}
            />

            <div className="yr-metric-table-wrap">
              <div className="yr-metric-table-title">
                ANNUAL PERFORMANCE COMPARISON
              </div>
              <table className="yr-metric-table">
                <thead>
                  <tr>
                    <th>METRIC</th>
                    <th>{previousYear}</th>
                    <th>{currentYear} YTD</th>
                    <th>CHANGE</th>
                    <th>DIFF.</th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.map((metric, index) => (
                    <tr
                      key={metric.label}
                      style={{
                        animation: 'yr-fade-in .4s ease both',
                        animationDelay: `${index * 120}ms`,
                      }}
                    >
                      <th>{metric.label}</th>
                      <td>{metric.old}</td>
                      <td>{metric.current}</td>
                      <td>{metric.change}</td>
                      <td>{metric.delta}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="yr-footnote">
              {currentYear} YEAR TO DATE · DATA THROUGH THE LATEST SYNCED
              ACTIVITY
            </div>
          </div>
        )}

        <div className="yr-progress-track">
          <div
            className="yr-progress-fill"
            style={{ width: `${(elapsed / TOTAL_MS) * 100}%` }}
          />
        </div>
      </section>

      <div
        className={`yr-controls ${showControls ? '' : 'yr-controls-hidden'}`}
      >
        <div className="yr-control-row">
          <button
            type="button"
            onClick={playing ? () => setPlaying(false) : play}
          >
            {playing ? '暂停' : elapsed >= TOTAL_MS ? '重新播放' : '播放回顾'}
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              elapsedRef.current = 0;
              setElapsed(0);
            }}
          >
            重新开始
          </button>
          <button type="button" onClick={toggleFullscreen}>
            {fullscreen ? '退出全屏' : '全屏'}
          </button>
          <button type="button" onClick={() => setShowControls(false)}>
            隐藏控制栏
          </button>
        </div>
        <input
          aria-label="回顾播放进度"
          type="range"
          min="0"
          max={TOTAL_MS}
          step="100"
          value={elapsed}
          onChange={(event) => {
            setPlaying(false);
            const next = Number(event.target.value);
            elapsedRef.current = next;
            setElapsed(next);
          }}
        />
        <div className="yr-timeline-labels">
          <span>{previousYear}</span>
          <span>{currentYear}</span>
          <span>年度对比</span>
        </div>
      </div>
      {!showControls && (
        <button
          className="yr-show-controls"
          type="button"
          onClick={() => setShowControls(true)}
        >
          显示控制栏
        </button>
      )}

      <style>{`
        .yr-page { min-height: calc(100vh - 64px); padding: 24px; background: #101010; color: #f5f5f5; }
        .yr-stage { position: relative; width: min(100%, 1440px, calc((100vh - 150px) * 16 / 9)); aspect-ratio: 16 / 9; min-height: 0; max-height: calc(100vh - 150px); margin: 0 auto; overflow: hidden; border: 1px solid #303030; border-radius: 18px; background: radial-gradient(ellipse at 50% 0%, #20251a 0%, #141414 48%, #101010 100%); padding: clamp(22px, 3vw, 48px); display: flex; flex-direction: column; }
        .yr-topline { display: flex; justify-content: space-between; color: #9b9b9b; font-size: 11px; letter-spacing: .18em; font-weight: 700; }
        .yr-dot { color: ${NEW_COLOR}; }
        .yr-year-scene { flex: 1; display: flex; flex-direction: column; min-height: 0; padding-top: 3.5%; animation: yr-fade-in .65s ease both; }
        .yr-year-heading { text-align: center; }
        .yr-kicker { color: ${NEW_COLOR}; font-size: clamp(10px, 1vw, 14px); letter-spacing: .28em; font-weight: 700; }
        .yr-year-number { font-size: clamp(48px, 7vw, 96px); font-weight: 800; letter-spacing: -.06em; line-height: 1.05; margin-top: 8px; }
        .yr-total-distance { color: ${NEW_COLOR}; font-size: clamp(32px, 4vw, 54px); font-weight: 750; letter-spacing: -.04em; margin-top: 8px; }
        .yr-total-distance small, .yr-distance-compare small { font-size: .42em; color: #a5a5a5; font-weight: 500; }
        .yr-year-caption { color: #888; font-size: 10px; letter-spacing: .22em; margin-top: 2px; }
        .yr-year-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px 22px; margin: 28px 0 22px; }
        .yr-metric { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
        .yr-metric span { color: #858585; font-size: clamp(9px, .8vw, 11px); letter-spacing: .08em; }
        .yr-metric strong { color: #f2f2f2; font-size: clamp(13px, 1.25vw, 18px); font-weight: 650; font-variant-numeric: tabular-nums; }
        .yr-chart-heading { display: flex; align-items: center; justify-content: space-between; margin: auto 0 8px; color: #a1a1a1; font-size: 10px; letter-spacing: .16em; font-weight: 700; }
        .yr-bars { display: flex; height: clamp(100px, 17vh, 190px); min-height: 100px; padding: 8px 0 0; }
        .yr-y-axis { display: flex; flex-direction: column; justify-content: space-between; width: 34px; padding: 0 7px 19px 0; color: #777; font-size: 9px; text-align: right; }
        .yr-plot { position: relative; display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); flex: 1; min-width: 0; }
        .yr-gridline { position: absolute; right: 0; left: 0; border-top: 1px dashed #373737; }
        .yr-gridline-top { top: 0; }.yr-gridline-mid { top: 50%; }.yr-gridline-bottom { bottom: 19px; border-top-style: solid; }
        .yr-month { position: relative; z-index: 1; display: flex; justify-content: center; gap: 3px; min-width: 0; }
        .yr-bar-slot { position: relative; display: flex; flex: 1; align-items: stretch; justify-content: center; max-width: 24px; }
        .yr-bar-track { position: absolute; right: 0; bottom: 19px; left: 0; top: 0; display: flex; align-items: flex-end; }
        .yr-bar { width: 100%; border-radius: 3px 3px 0 0; transform-origin: bottom; transition: transform .65s cubic-bezier(.2,.8,.2,1); }
        .yr-old-bar { background: ${OLD_COLOR}; }.yr-new-bar { background: ${NEW_COLOR}; }
        .yr-month-label { position: absolute; bottom: 0; left: 0; right: 0; color: #888; font-size: 9px; text-align: center; }
        .yr-bar-value { position: absolute; top: -15px; left: 50%; transform: translateX(-50%); font-size: 8px; white-space: nowrap; font-variant-numeric: tabular-nums; }
        .yr-old-value { color: #aaa; }.yr-new-value { color: ${NEW_COLOR}; }
        .yr-single-legend { display: flex; align-items: center; justify-content: flex-end; gap: 7px; margin-top: 8px; color: #999; font-size: 10px; }
        .yr-single-legend i, .yr-legend i { display: inline-block; width: 8px; height: 8px; border-radius: 2px; }
        .yr-comparison-scene { flex: 1; display: flex; flex-direction: column; min-height: 0; padding-top: 2.2%; animation: yr-fade-in .65s ease both; }
        .yr-comparison-header { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; margin-bottom: 18px; }
        .yr-comparison-header h1 { margin-top: 6px; font-size: clamp(26px, 3.6vw, 48px); font-weight: 800; letter-spacing: -.05em; }
        .yr-comparison-header h1 span { color: #777; font-weight: 400; font-size: .65em; }
        .yr-distance-compare { display: flex; align-items: flex-end; gap: clamp(12px, 2vw, 30px); }
        .yr-distance-compare > div { display: flex; flex-direction: column; gap: 3px; }
        .yr-distance-compare span { font-size: 9px; letter-spacing: .1em; }
        .yr-distance-compare strong { font-size: clamp(16px, 2vw, 25px); font-variant-numeric: tabular-nums; }
        .yr-total-delta { border-left: 1px solid #444; padding-left: 14px; }
        .yr-total-delta b { color: ${NEW_COLOR}; font-size: 15px; }.yr-total-delta span { color: #999; }
        .yr-legend { display: flex; align-items: center; gap: 7px; letter-spacing: 0; font-weight: 500; }
        .yr-metric-table-wrap { margin-top: 14px; min-height: 0; }
        .yr-metric-table-title { color: #8d8d8d; font-size: 9px; letter-spacing: .16em; margin-bottom: 5px; }
        .yr-metric-table { width: 100%; border-collapse: collapse; font-size: clamp(9px, .9vw, 12px); font-variant-numeric: tabular-nums; }
        .yr-metric-table th, .yr-metric-table td { padding: 7px 9px; border-bottom: 1px solid #303030; text-align: right; white-space: nowrap; }
        .yr-metric-table thead th { color: #858585; font-size: 8px; letter-spacing: .08em; font-weight: 600; }
        .yr-metric-table th:first-child { text-align: left; }.yr-metric-table tbody th { color: #c8c8c8; font-weight: 500; }.yr-metric-table td { color: #e8e8e8; }
        .yr-metric-table td:nth-child(3) { color: ${NEW_COLOR}; }.yr-metric-table td:last-child { color: #bcbcbc; }
        .yr-footnote { margin-top: auto; padding-top: 10px; color: #737373; font-size: 8px; letter-spacing: .14em; text-align: right; }
        .yr-progress-track { position: absolute; right: 0; bottom: 0; left: 0; height: 3px; background: #292929; }.yr-progress-fill { height: 100%; background: ${NEW_COLOR}; transition: width .1s linear; }
        .yr-controls { width: min(100%, 1440px); margin: 14px auto 0; color: #aaa; }.yr-controls-hidden { display: none; }
        .yr-control-row { display: flex; flex-wrap: wrap; gap: 8px; }.yr-control-row button, .yr-show-controls { border: 1px solid #414141; border-radius: 8px; background: #202020; padding: 8px 13px; color: #eee; font-size: 12px; }.yr-control-row button:first-child { border-color: ${NEW_COLOR}; color: ${NEW_COLOR}; }
        .yr-controls input[type=range] { width: 100%; margin-top: 12px; accent-color: ${NEW_COLOR}; }.yr-timeline-labels { display: flex; justify-content: space-between; font-size: 10px; color: #777; }
        .yr-show-controls { position: fixed; right: 18px; bottom: 18px; z-index: 60; }
        @keyframes yr-fade-in { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes yr-grow { from { transform: scaleY(0); } to { transform: scaleY(1); } }
        @media (max-width: 800px) { .yr-page { padding: 10px; }.yr-stage { aspect-ratio: auto; min-height: 720px; max-height: none; padding: 20px; }.yr-year-metrics { gap: 12px; margin: 22px 0; }.yr-comparison-header { align-items: flex-start; flex-direction: column; }.yr-distance-compare { width: 100%; justify-content: space-between; }.yr-metric-table-wrap { overflow-x: auto; }.yr-metric-table { min-width: 600px; }.yr-bars { height: 130px; } }
        @media (max-width: 480px) { .yr-year-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }.yr-year-number { font-size: 56px; }.yr-distance-compare strong { font-size: 16px; } }
        @media (prefers-reduced-motion: reduce) { .yr-bar, .yr-progress-fill { transition: none; }.yr-year-scene, .yr-comparison-scene { animation: none; } }
        .yr-stage:fullscreen { width: 100vw; height: 100vh; min-height: 0; max-height: none; aspect-ratio: auto; border: 0; border-radius: 0; padding: 3vh 3vw; }
        @media (display-mode: fullscreen) { .yr-page { min-height: 100vh; padding: 0; } }
      `}</style>
    </main>
  );
}
