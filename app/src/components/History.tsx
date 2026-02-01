import { useState } from 'react';
import { History as HistoryIcon, Undo2, Clock, CheckCircle2, MapPin, Calendar } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { HistoryItem } from '@/types';

interface HistoryProps {
  history: HistoryItem[];
  onUndo: () => Promise<void>;
}

export function History({ history, onUndo }: HistoryProps) {
  const [isUndoing, setIsUndoing] = useState(false);

  const handleUndo = async () => {
    setIsUndoing(true);
    try {
      await onUndo();
    } finally {
      setIsUndoing(false);
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="space-y-6">
      {/* Header with Undo */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-teal-500/20 flex items-center justify-center">
            <HistoryIcon className="w-5 h-5 text-teal-400" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-foreground">Parking History & Logs</h3>
            <p className="text-sm text-muted-foreground">
              {history.length} total records
            </p>
          </div>
        </div>
        <Button
          onClick={handleUndo}
          disabled={isUndoing || history.length === 0}
          className="btn-secondary"
        >
          {isUndoing ? (
            <span className="animate-spin">
              <Undo2 className="w-4 h-4" />
            </span>
          ) : (
            <>
              <Undo2 className="w-4 h-4" />
              Undo Last Action
            </>
          )}
        </Button>
      </div>

      {/* History List */}
      {history.length === 0 ? (
        <div className="bg-card/40 border border-border/50 rounded-xl p-12 flex flex-col items-center justify-center text-center">
          <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mb-4">
            <HistoryIcon className="w-8 h-8 text-muted-foreground" />
          </div>
          <h3 className="text-lg font-semibold text-foreground mb-2">No History Yet</h3>
          <p className="text-sm text-muted-foreground max-w-sm">
            Vehicle entries and releases will appear here
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {history.map((item, index) => (
            <div
              key={item.id}
              className="history-item animate-slide-in"
              style={{ animationDelay: `${index * 0.03}s` }}
            >
              <div className="flex items-center gap-4">
                {/* Status Icon */}
                <div
                  className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                    item.status === 'active'
                      ? 'bg-teal-500/20'
                      : 'bg-muted'
                  }`}
                >
                  {item.status === 'active' ? (
                    <Clock className="w-5 h-5 text-teal-400" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 text-muted-foreground" />
                  )}
                </div>

                {/* Vehicle Info */}
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-foreground text-lg">
                      {item.licensePlate}
                    </span>
                    <span
                      className={`badge ${
                        item.status === 'active' ? 'badge-active' : 'badge-completed'
                      }`}
                    >
                      {item.status === 'active' ? 'Active' : 'Completed'}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 mt-1 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      {item.zoneName}
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {formatDate(item.entryTime)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Exit Time for Completed */}
              {item.status === 'completed' && item.exitTime && (
                <div className="text-right">
                  <p className="text-sm text-muted-foreground">Exited</p>
                  <p className="text-sm font-medium text-foreground">
                    {formatDate(item.exitTime)}
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
