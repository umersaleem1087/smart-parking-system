import { Car, Map, Settings, History } from 'lucide-react';
import type { TabType } from '@/types';

interface HeaderProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
}

export function Header({ activeTab, onTabChange }: HeaderProps) {
  const tabs: { id: TabType; label: string; description: string; icon: React.ElementType }[] = [
    { id: 'parking-map', label: 'Parking Map', description: 'Visual overview', icon: Map },
    { id: 'zone-manager', label: 'Zone Manager', description: 'Create & manage zones', icon: Settings },
    { id: 'history', label: 'History', description: 'Logs & undo', icon: History },
  ];

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/50 bg-background/80 backdrop-blur-xl">
      <div className="container mx-auto px-4 py-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-500 to-teal-600 flex items-center justify-center shadow-glow">
              <Car className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground">Smart Parking</h1>
              <p className="text-xs text-muted-foreground">Single Source of Truth</p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="flex items-center gap-2">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              
              return (
                <button
                  key={tab.id}
                  onClick={() => onTabChange(tab.id)}
                  className={`
                    tab-button flex items-center gap-2 min-w-[140px]
                    ${isActive ? 'active' : ''}
                  `}
                >
                  <Icon className="w-4 h-4" />
                  <div className="text-left">
                    <div className="text-sm font-medium">{tab.label}</div>
                    <div className="text-[10px] opacity-70">{tab.description}</div>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </header>
  );
}
