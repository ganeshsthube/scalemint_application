import { useState } from 'react';
import type { ChecklistItem } from '../types/checklist';
import { ChecklistStepDetailPage } from '../pages/ChecklistStepDetailPage';

interface ChecklistFlowProps {
  items: ChecklistItem[];
  workspaceId: string;
}

const partyLabel: Record<ChecklistItem['responsibleParty'], string> = {
  ADMIN: 'ScaleMint admin',
  EMPLOYEE: 'Assigned team',
  CLIENT: 'Client',
};

export function ChecklistFlow({ items, workspaceId }: ChecklistFlowProps) {
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const completedCount = items.filter((item) => item.status === 'DONE').length;
  const currentIndex = items.findIndex((item) => item.status !== 'DONE');

  return (
    <>
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Onboarding checklist</h3>
            <p className="mt-0.5 text-sm text-slate-500">Select a step to view details or update it.</p>
          </div>
          <span className="text-sm text-slate-600"><strong className="font-semibold text-slate-900">{completedCount}</strong> of {items.length} complete</span>
        </header>

        <ol className="divide-y divide-slate-100">
          {items.map((item, index) => {
            const isDone = item.status === 'DONE';
            const isNext = !isDone && index === currentIndex;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setSelectedItemId(item.id)}
                  className="group flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-slate-50"
                  aria-label={`Open checklist step ${index + 1}: ${item.itemName}`}
                >
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm font-semibold ${isDone ? 'border-emerald-600 bg-emerald-600 text-white' : isNext ? 'border-emerald-600 bg-white text-emerald-700' : 'border-slate-300 bg-white text-slate-500'}`}>
                    {isDone ? '✓' : index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-sm font-medium text-slate-900 group-hover:text-emerald-800">{item.itemName}</span>
                      <span className={`text-xs ${isDone ? 'text-emerald-700' : isNext ? 'text-emerald-700' : 'text-slate-400'}`}>
                        {isDone ? 'Complete' : isNext ? 'Next' : 'Upcoming'}
                      </span>
                    </span>
                    <span className="mt-1 block truncate text-xs text-slate-500">
                      {isDone && item.completedAt
                        ? `Completed ${new Date(item.completedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`
                        : partyLabel[item.responsibleParty]}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm text-slate-400 group-hover:text-emerald-700">View <span aria-hidden="true">→</span></span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      {selectedItemId && <ChecklistStepDetailPage workspaceId={workspaceId} itemId={selectedItemId} onClose={() => setSelectedItemId(null)} />}
    </>
  );
}
