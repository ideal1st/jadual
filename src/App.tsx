import { useEffect } from 'react';
import { useStore, ViewName } from './store';
import Dashboard from './views/Dashboard';
import MasterData from './views/MasterData';
import Struktur from './views/Struktur';
import Formasi from './views/Formasi';
import Beban from './views/Beban';
import Pengampu from './views/Pengampu';
import Scheduler from './views/Scheduler';
import Print from './views/Print';
import Settings from './views/Settings';

const VIEWS: { key: ViewName; label: string; el: () => JSX.Element | null }[] = [
  { key: 'dashboard', label: 'Semester', el: Dashboard },
  { key: 'master', label: 'Data Master', el: MasterData },
  { key: 'struktur', label: 'Struktur Kurikulum', el: Struktur },
  { key: 'formasi', label: 'Formasi Guru', el: Formasi },
  { key: 'beban', label: 'Beban & Distribusi', el: Beban },
  { key: 'pengampu', label: 'Pengampu', el: Pengampu },
  { key: 'scheduler', label: 'Scheduler', el: Scheduler },
  { key: 'print', label: 'Cetak Jadwal', el: Print },
  { key: 'settings', label: 'Pengaturan', el: Settings },
];

export default function App() {
  const { data, view, setView, init } = useStore();
  useEffect(() => { init(); }, [init]);
  if (!data) return <main style={{ padding: 40 }}>Memuat…</main>;
  const Active = VIEWS.find(v => v.key === view)!.el;
  return (
    <>
      <nav className="side">
        <h1>KS Scheduler<small>SMP-TDP Kampung Santri</small></h1>
        {VIEWS.map(v => (
          <button key={v.key} className={view === v.key ? 'on' : ''} onClick={() => setView(v.key)}>
            {v.label}
          </button>
        ))}
      </nav>
      <main><Active /></main>
    </>
  );
}
