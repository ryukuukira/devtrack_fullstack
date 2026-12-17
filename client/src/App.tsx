import { Routes, Route } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import Dashboard from '@/pages/Dashboard';
import Roadmap from '@/pages/Roadmap';
import Journal from '@/pages/Journal';
import Sessions from '@/pages/Sessions';
import Files from '@/pages/Files';
import Projects from '@/pages/Projects';
import Library from '@/pages/Library';
import Settings from '@/pages/Settings';

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/roadmap" element={<Roadmap />} />
        <Route path="/diario" element={<Journal />} />
        <Route path="/sessoes" element={<Sessions />} />
        <Route path="/arquivos" element={<Files />} />
        <Route path="/projetos" element={<Projects />} />
        <Route path="/biblioteca" element={<Library />} />
        <Route path="/configuracoes" element={<Settings />} />
        <Route path="*" element={<Dashboard />} />
      </Routes>
    </Layout>
  );
}
