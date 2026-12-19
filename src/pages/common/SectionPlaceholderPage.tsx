import { ArrowLeft, Layers } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/layout/TopBar';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Chip } from '../../components/ui/Chip';
import { useAuth } from '../../hooks/useAuth';

interface SectionPlaceholderPageProps {
  title: string;
  subtitle: string;
  description: string;
  backTo: string;
  backLabel: string;
}

export function SectionPlaceholderPage({
  title,
  subtitle,
  description,
  backTo,
  backLabel,
}: SectionPlaceholderPageProps) {
  const { logout } = useAuth();
  const navigate = useNavigate();

  return (
    <AppShell>
      <div className="flex flex-col gap-5">
        <TopBar
          greeting={title}
          subtitle={subtitle}
          onLogout={() => void logout().then(() => navigate('/masuk'))}
        />

        <Card tone="surface" padding="lg" className="max-w-2xl flex flex-col items-start gap-4">
          <div className="w-12 h-12 rounded-[18px] clay-cyan flex items-center justify-center">
            <Layers className="w-6 h-6 text-[#06323F]" aria-hidden="true" />
          </div>
          <Chip tone="yellow">Tahap Lanjutan</Chip>
          <h2 className="font-display text-2xl font-bold text-[#0A3D4D]">{title}</h2>
          <p className="text-sm font-semibold text-[#3F6B78] leading-relaxed">{description}</p>
          <Button
            variant="cyan"
            onClick={() => navigate(backTo)}
            leftIcon={<ArrowLeft className="w-4 h-4" aria-hidden="true" />}
          >
            {backLabel}
          </Button>
        </Card>
      </div>
    </AppShell>
  );
}
